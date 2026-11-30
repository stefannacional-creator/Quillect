"""
middleware/auth.py
-----------------
FastAPI dependency that verifies a Supabase JWT supplied in the
Authorization: Bearer <token> header and returns the authenticated user.

Usage:
    from middleware.auth import CurrentUser, verify_token

    @router.post("/protected")
    async def endpoint(user: CurrentUser = Depends(verify_token)):
        user_id: str = str(user.id)
"""

from __future__ import annotations

import base64
import json
import os
from datetime import datetime, timezone
from typing import Annotated, Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client

# ---------------------------------------------------------------------------
# Module-level constants
# ---------------------------------------------------------------------------

_bearer_scheme: HTTPBearer = HTTPBearer()

# ---------------------------------------------------------------------------
# Module-level Supabase singleton — built once at import time
# ---------------------------------------------------------------------------

_supabase_url: str = str(os.getenv("SUPABASE_URL", ""))
_supabase_key: str = str(os.getenv("SUPABASE_SERVICE_KEY", ""))

if not _supabase_url or not _supabase_key:
    raise EnvironmentError(
        "SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in the environment."
    )

_supabase_client: Client = create_client(_supabase_url, _supabase_key)

# ---------------------------------------------------------------------------
# Public dependency
# ---------------------------------------------------------------------------


async def verify_token(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer_scheme),
) -> Any:
    """
    Verify a Supabase JWT and return the authenticated user object.

    Raises HTTP 401 if the token is missing, invalid, or expired.
    """
    token: str = str(credentials.credentials)

    try:
        response = _supabase_client.auth.get_user(token)

        if response.user is None:
            raise ValueError("Token resolved to no user.")

        return response.user

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str("Invalid or expired authentication token."),
            headers={"WWW-Authenticate": str("Bearer")},
        ) from exc


# ---------------------------------------------------------------------------
# Type alias — use in endpoint signatures for clean annotations
# ---------------------------------------------------------------------------

CurrentUser = Annotated[Any, Depends(verify_token)]


def last_sign_in(token: str) -> datetime | None:
    """When the user last signed in, read from the claims of their access token.

    Only call this with a token that verify_token has already accepted: the signature is not
    checked again here. Prefers `amr` (the time each sign-in method was used, which survives
    token refreshes) and falls back to `iat` (when this token was issued, which a refresh
    renews, so it is a weaker signal). Returns None if the token has neither.
    """
    try:
        payload_part: str = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload_part + "=" * (-len(payload_part) % 4)))
    except Exception:
        return None
    stamps = [
        entry.get("timestamp")
        for entry in claims.get("amr", [])
        if isinstance(entry, dict) and isinstance(entry.get("timestamp"), (int, float))
    ]
    seconds = max(stamps) if stamps else claims.get("iat")
    if not isinstance(seconds, (int, float)):
        return None
    return datetime.fromtimestamp(seconds, tz=timezone.utc)
