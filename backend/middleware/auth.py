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

import os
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
