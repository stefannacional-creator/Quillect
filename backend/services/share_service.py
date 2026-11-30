"""Private share links (QUI-038).

A link is 32 random bytes in the URL. Only its SHA-256 is stored. A link shows the document's
CURRENT text until it expires or is revoked. Unknown, revoked and expired links are
indistinguishable to the person holding them.
"""

from __future__ import annotations

import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from services import storage_service
from services.supabase_client import get_client

TABLE = "document_shares"
MAX_ACTIVE_PER_DOCUMENT = 5
TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{32,64}$")
EXPIRY_CHOICES = (7, 30, None)  # days; None never expires


class TooManyShares(Exception):
    pass


class ShareNotFound(Exception):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _active(row: dict[str, Any]) -> bool:
    if row.get("revoked_at"):
        return False
    expires = row.get("expires_at")
    return not expires or datetime.fromisoformat(str(expires).replace("Z", "+00:00")) > _now()


def _rows(user_id: str, document_id: str) -> list[dict[str, Any]]:
    return (
        get_client().table(TABLE).select("*").eq("document_id", document_id).eq("user_id", user_id)
        .order("created_at", desc=True).execute().data
    )


def list_shares(user_id: str, document_id: str) -> list[dict[str, Any]]:
    storage_service.get_document_row(user_id, document_id)  # 404 for someone else's document
    return [
        {k: r.get(k) for k in ("id", "created_at", "expires_at", "last_viewed_at", "views")}
        for r in _rows(user_id, document_id) if _active(r)
    ]


def create_share(user_id: str, document_id: str, expires_in_days: int | None) -> tuple[dict[str, Any], str]:
    """Make a link. Returns the row and the token, which is never available again."""
    storage_service.get_document_row(user_id, document_id)
    if sum(1 for r in _rows(user_id, document_id) if _active(r)) >= MAX_ACTIVE_PER_DOCUMENT:
        raise TooManyShares()
    token = secrets.token_urlsafe(32)
    row = {
        "document_id": document_id,
        "user_id": user_id,
        "token_hash": hash_token(token),
        "expires_at": (_now() + timedelta(days=expires_in_days)).isoformat() if expires_in_days else None,
    }
    saved = get_client().table(TABLE).insert(row).execute().data[0]
    return {k: saved.get(k) for k in ("id", "created_at", "expires_at")}, token


def revoke_share(user_id: str, document_id: str, share_id: str) -> None:
    rows = (
        get_client().table(TABLE).update({"revoked_at": _now().isoformat()})
        .eq("id", share_id).eq("document_id", document_id).eq("user_id", user_id).execute().data
    )
    if not rows:
        raise ShareNotFound(share_id)


def resolve(token: str) -> dict[str, Any] | None:
    """The shared document for a token, or None. Counts the view. Never says why a link failed."""
    if not TOKEN_PATTERN.match(token):
        return None
    rows = get_client().table(TABLE).select("*").eq("token_hash", hash_token(token)).execute().data
    if not rows or not _active(rows[0]):
        return None
    share = rows[0]
    try:
        document = storage_service.get_document(share["user_id"], share["document_id"])
    except (storage_service.DocumentNotFound, storage_service.StorageError):
        return None
    get_client().table(TABLE).update({"views": int(share.get("views") or 0) + 1, "last_viewed_at": _now().isoformat()}).eq(
        "id", share["id"]
    ).execute()
    return {"title": document["title"], "content": document["content"], "updated_at": document["updated_at"]}
