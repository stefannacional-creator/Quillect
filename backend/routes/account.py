"""
routes/account.py
-----------------
GET    /api/account/export   download everything we hold about the user as a zip
DELETE /api/account          delete the account and all its data
"""

from __future__ import annotations

import logging
import math
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Request, Response, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from middleware.auth import CurrentUser, last_sign_in
from services import account_service
from services.account_service import AccountDeletionBlocked, AccountDeletionError

logger: logging.Logger = logging.getLogger(__name__)

router: APIRouter = APIRouter()

EXPORT_COOLDOWN_SECONDS: int = 60
RECENT_SIGN_IN: timedelta = timedelta(minutes=10)

# shortcut: remembered per process, so with several instances the limit is per instance.
_last_export: dict[str, float] = {}


class DeleteRequest(BaseModel):
    confirm_email: str


@router.get("/export")
def export_my_data(user: CurrentUser) -> StreamingResponse:
    user_id = str(user.id)
    now = time.monotonic()
    for other, started in list(_last_export.items()):  # forget users whose wait is over
        if now - started >= EXPORT_COOLDOWN_SECONDS:
            del _last_export[other]
    if user_id in _last_export:
        wait = math.ceil(EXPORT_COOLDOWN_SECONDS - (now - _last_export[user_id]))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {wait} seconds before exporting again.",
            headers={"Retry-After": str(wait)},
        )
    _last_export[user_id] = now

    try:
        archive = account_service.build_export(
            user_id, str(getattr(user, "email", "") or ""), str(getattr(user, "created_at", "") or "") or None
        )
    except Exception as exc:
        _last_export.pop(user_id, None)  # a failed export should not cost the user a minute
        logger.exception("Could not build the export for user %s", user_id)
        raise HTTPException(status_code=502, detail="Could not build your export. Try again.") from exc

    def chunks():
        try:
            while block := archive.read(64 * 1024):
                yield block
        finally:
            archive.close()

    return StreamingResponse(
        chunks(),
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="quillect-export.zip"'},
    )


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_account(body: DeleteRequest, user: CurrentUser, request: Request) -> Response:
    email = str(getattr(user, "email", "") or "")
    if not email or body.confirm_email.strip().lower() != email.lower():
        raise HTTPException(status_code=400, detail="The email does not match your account.")

    token = request.headers.get("authorization", "").removeprefix("Bearer ").strip()
    signed_in = last_sign_in(token)
    if signed_in is None or datetime.now(timezone.utc) - signed_in > RECENT_SIGN_IN:
        # Stops a borrowed or stolen session from deleting the account: sign in again first.
        raise HTTPException(status_code=403, detail="reauth_required")

    try:
        account_service.delete_account(str(user.id))
    except AccountDeletionBlocked as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except AccountDeletionError as exc:
        raise HTTPException(
            status_code=502, detail="Could not finish deleting the account. Please try again."
        ) from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
