from __future__ import annotations

import logging
import time
from typing import Any

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import jwk, jwt
from jose.exceptions import JOSEError
from pydantic import BaseModel

from config import settings

logger = logging.getLogger(__name__)

# This is a plain `def` (not async) on purpose: FastAPI then runs it in a worker
# thread, so the blocking key fetch in `_fetch_jwks` can't freeze the event loop.
# auto_error=False so a missing header is a 401 (not FastAPI's version-dependent 403).
security = HTTPBearer(auto_error=False)

JWT_AUDIENCE = "authenticated"
JWKS_TTL_SECONDS = 600
# A token with an unknown `kid` may force a refresh, but never more than this often,
# so forged tokens can't turn every request into a call to Supabase.
JWKS_FORCED_REFRESH_SECONDS = 60
ASYMMETRIC_ALGORITHMS = {"ES256", "RS256"}

_jwks_cache: dict[str, Any] = {"keys": {}, "fetched_at": 0.0}


class CurrentUser(BaseModel):
    id: str
    email: str | None = None
    token: str
    claims: dict[str, Any]


def _unauthorized(detail: str = "Invalid authentication credentials") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _issuer() -> str:
    return f"{settings.supabase_url.rstrip('/')}/auth/v1"


def _fetch_jwks(force: bool = False) -> dict[str, Any]:
    """Return the project's public signing keys by `kid`, cached for a few minutes."""
    max_age = JWKS_FORCED_REFRESH_SECONDS if force else JWKS_TTL_SECONDS
    if _jwks_cache["keys"] and time.monotonic() - _jwks_cache["fetched_at"] < max_age:
        return _jwks_cache["keys"]

    try:
        response = httpx.get(f"{_issuer()}/.well-known/jwks.json", timeout=5.0)
        response.raise_for_status()
        keys = {
            key["kid"]: key for key in response.json().get("keys", []) if "kid" in key
        }
    except (httpx.HTTPError, ValueError) as exc:
        logger.error("Could not fetch Supabase signing keys: %s", exc)
        if _jwks_cache["keys"]:
            return _jwks_cache["keys"]  # keep serving the last known keys
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is unavailable.",
        ) from exc

    _jwks_cache["keys"] = keys
    _jwks_cache["fetched_at"] = time.monotonic()
    return keys


def _verification_key(token: str, algorithm: str) -> Any:
    if algorithm == "HS256":
        if not settings.supabase_jwt_secret:
            # Projects on public-key signing don't set this. Treat an HS256 token as
            # invalid rather than a server error, since anyone can send one.
            logger.warning("HS256 token rejected: SUPABASE_JWT_SECRET is not set.")
            raise _unauthorized()
        return settings.supabase_jwt_secret

    if algorithm in ASYMMETRIC_ALGORITHMS:
        kid = jwt.get_unverified_header(token).get("kid")
        keys = _fetch_jwks()
        if kid not in keys:
            keys = _fetch_jwks(force=True)  # the project may have rotated its keys
        if kid not in keys:
            raise _unauthorized()
        return jwk.construct(keys[kid], algorithm=algorithm)

    raise _unauthorized()


def decode_token(token: str) -> dict[str, Any]:
    """Verify signature, expiry, audience and issuer; return the claims."""
    try:
        algorithm = jwt.get_unverified_header(token).get("alg", "")
        key = _verification_key(token, algorithm)
        payload = jwt.decode(
            token,
            key,
            algorithms=[algorithm],
            audience=JWT_AUDIENCE,
            issuer=_issuer(),
            options={"require_exp": True, "require_sub": True},
        )
    except JOSEError as exc:
        logger.warning("Rejected access token: %s", exc)
        raise _unauthorized() from exc

    if payload.get("role") != JWT_AUDIENCE:
        raise _unauthorized()
    return payload


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> CurrentUser:
    if credentials is None or not credentials.credentials:
        raise _unauthorized("Not authenticated")

    payload = decode_token(credentials.credentials)

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise _unauthorized("Token is missing a user id.")

    email = payload.get("email")
    return CurrentUser(
        id=user_id,
        email=email if isinstance(email, str) else None,
        token=credentials.credentials,
        claims=payload,
    )
