"""
services/storage_service.py
---------------------------
Documents are markdown files in a private Supabase Storage bucket plus a row in the
`documents` table. The browser never sees a storage URL: the backend reads the file and
streams it.

Every function takes the owner's `user_id` and filters by it. The service-role key bypasses
row-level security, so this filter is the only thing stopping one user reading another's
documents (QUI-017).
"""

from __future__ import annotations

import base64
import logging
import os
import re
import uuid
from datetime import datetime
from functools import lru_cache
from typing import Any

from supabase import Client, create_client

from services.billing_service import BillingService
from services.plans import Entitlements

logger: logging.Logger = logging.getLogger(__name__)

BUCKET_NAME: str = os.getenv("SUPABASE_STORAGE_BUCKET", "documents")
TABLE_NAME: str = "documents"

LIST_COLUMNS: str = "id, title, document_type, topic, style, file_size, created_at"
PUBLIC_FIELDS: tuple[str, ...] = tuple(c.strip() for c in LIST_COLUMNS.split(","))
MAX_PAGE_SIZE: int = 50

_billing: BillingService = BillingService()


class DocumentNotFound(Exception):
    """No document with this id belongs to this user."""


class StorageError(Exception):
    """The storage bucket could not be read or written."""


class StorageQuotaExceeded(Exception):
    """Saving would pass the plan's document or storage limit. `reason` is "documents" or "bytes"."""

    def __init__(self, reason: str, message: str) -> None:
        super().__init__(message)
        self.reason = reason


@lru_cache(maxsize=1)
def _get_client() -> Client:
    """One client per process, built on first use (not per call: QUI-003, QUI-006)."""
    return create_client(
        os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_SERVICE_KEY", "")
    )


def _slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_-]+", "-", text)
    return text[:50].strip("-")


def _public(row: dict[str, Any]) -> dict[str, Any]:
    """The fields the API exposes. Never the storage path or the owner's id."""
    return {field: row.get(field) for field in PUBLIC_FIELDS}


def _object_path(row: dict[str, Any]) -> str:
    # Rows saved before QUI-017 have no storage_path; their object sits at the bucket root.
    return str(row.get("storage_path") or row["file_name"])


def _escape_like(text: str) -> str:
    """Make %, _ and \\ match themselves in a LIKE / ILIKE pattern."""
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def encode_cursor(created_at: str) -> str:
    return base64.urlsafe_b64encode(created_at.encode("utf-8")).decode("ascii")


def decode_cursor(cursor: str) -> str:
    """Return the created_at inside a cursor. Raises ValueError for anything we did not issue.

    Decoding is strict (b64decode silently drops bad characters otherwise) and the result must
    be a timestamp, so arbitrary text never reaches the database query.
    """
    try:
        raw = base64.b64decode(
            cursor.replace("-", "+").replace("_", "/").encode("ascii"), validate=True
        )
        value = raw.decode("utf-8")
        datetime.fromisoformat(value)
    except Exception as exc:
        raise ValueError("Invalid cursor") from exc
    return value


def _get_row(user_id: str, document_id: str) -> dict[str, Any]:
    rows = (
        _get_client()
        .table(TABLE_NAME)
        .select("*")
        .eq("user_id", str(user_id))
        .eq("id", str(document_id))
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise DocumentNotFound(str(document_id))
    return rows[0]


def get_storage_usage(user_id: str) -> dict[str, int]:
    """How many documents the user has saved and how many bytes they take."""
    rows = (
        _get_client()
        .table("user_storage_usage")
        .select("document_count, used_bytes")
        .eq("user_id", str(user_id))
        .limit(1)
        .execute()
        .data
        or []
    )
    row = rows[0] if rows else {}
    return {
        "document_count": int(row.get("document_count") or 0),
        "used_bytes": int(row.get("used_bytes") or 0),
    }


def count_documents_since(user_id: str, since_iso: str) -> int:
    """How many documents the user saved at or after `since_iso`."""
    rows = (
        _get_client()
        .table(TABLE_NAME)
        .select("id")
        .eq("user_id", str(user_id))
        .gte("created_at", since_iso)
        .execute()
        .data
        or []
    )
    return len(rows)


def get_storage_summary(user_id: str, limits: Entitlements | None = None) -> dict[str, int]:
    """Usage plus the limits of the user's plan, as returned by GET /api/storage/usage."""
    limits = limits or _billing.get_entitlements(user_id)
    usage = get_storage_usage(user_id)
    return {
        "used_bytes": usage["used_bytes"],
        "document_count": usage["document_count"],
        "max_storage_bytes": limits.max_storage_bytes,
        "max_documents": limits.max_documents,
    }


def _enforce_quota(user_id: str, new_size: int) -> None:
    """Raise StorageQuotaExceeded if saving `new_size` more bytes would pass a limit.

    Only saving is blocked. A user who is over the limit (after a downgrade) can still read,
    download and delete. shortcut: two saves at the same instant can both pass this check and
    exceed the limit by one document; move the check into a database function if limits become hard.
    """
    limits = _billing.get_entitlements(user_id)
    usage = get_storage_usage(user_id)
    if usage["document_count"] >= limits.max_documents:
        raise StorageQuotaExceeded(
            "documents",
            f"You have reached your limit of {limits.max_documents:,} saved documents. "
            "Delete a document or upgrade your plan to save more.",
        )
    if usage["used_bytes"] + new_size > limits.max_storage_bytes:
        raise StorageQuotaExceeded(
            "bytes",
            f"Saving this document would pass your {limits.max_storage_bytes // (1024 * 1024)} MB "
            "storage limit. Delete a document or upgrade your plan to save more.",
        )


def save_document(
    title: str,
    document_type: str,
    topic: str,
    style: str,
    content: str,
    user_id: str,
) -> dict[str, Any]:
    """Store the markdown under the user's own folder and record it. Returns the new document."""
    client = _get_client()
    file_name = f"{_slugify(title) or 'document'}_{uuid.uuid4().hex[:8]}.md"
    path = f"{user_id}/{file_name}"
    file_bytes = content.encode("utf-8")

    _enforce_quota(str(user_id), len(file_bytes))  # before anything is uploaded

    client.storage.from_(BUCKET_NAME).upload(
        path=path,
        file=file_bytes,
        file_options={"content-type": "text/markdown; charset=utf-8"},
    )

    record = {
        "user_id": str(user_id),
        "title": title,
        "document_type": document_type,
        "topic": topic,
        "style": style,
        "file_name": file_name,
        "storage_path": path,
        "file_size": len(file_bytes),
    }
    try:
        result = client.table(TABLE_NAME).insert(record).execute()
    except Exception:
        # Do not leave a file behind that no row points to.
        try:
            client.storage.from_(BUCKET_NAME).remove([path])
        except Exception:
            logger.exception("Could not remove orphaned object %s", path)
        raise
    return _public(result.data[0])


def list_documents(
    user_id: str, limit: int = 20, cursor: str | None = None, q: str | None = None
) -> tuple[list[dict[str, Any]], str | None]:
    """Return one page of the user's documents, newest first, and the cursor for the next page."""
    size = max(1, min(int(limit), MAX_PAGE_SIZE))
    query = _get_client().table(TABLE_NAME).select(LIST_COLUMNS).eq("user_id", str(user_id))
    if q and q.strip():
        query = query.ilike("title", f"%{_escape_like(q.strip())}%")
    if cursor:
        # shortcut: the cursor is the last row's created_at, so two rows with an identical
        # timestamp could be split across pages. Fine at this volume; add the id if it matters.
        query = query.lt("created_at", decode_cursor(cursor))
    rows = query.order("created_at", desc=True).limit(size + 1).execute().data or []

    page = rows[:size]
    next_cursor = encode_cursor(str(page[-1]["created_at"])) if len(rows) > size else None
    return [_public(r) for r in page], next_cursor


def get_document(user_id: str, document_id: str) -> dict[str, Any]:
    """Return one document with its markdown `content`."""
    row = _get_row(user_id, document_id)
    return {**_public(row), "content": read_content(row)}


def read_content(row: dict[str, Any]) -> str:
    try:
        data = _get_client().storage.from_(BUCKET_NAME).download(_object_path(row))
    except Exception as exc:
        logger.exception("Could not read object %s", _object_path(row))
        raise StorageError("Could not read the document from storage.") from exc
    return bytes(data).decode("utf-8")


def rename_document(user_id: str, document_id: str, title: str) -> dict[str, Any]:
    """Change the title only. The stored file keeps its name."""
    rows = (
        _get_client()
        .table(TABLE_NAME)
        .update({"title": title})
        .eq("user_id", str(user_id))
        .eq("id", str(document_id))
        .execute()
        .data
        or []
    )
    if not rows:
        raise DocumentNotFound(str(document_id))
    return _public(rows[0])


def delete_document(user_id: str, document_id: str) -> None:
    """Delete the stored file first, then the row. If the file cannot be deleted the row stays."""
    row = _get_row(user_id, document_id)
    try:
        _get_client().storage.from_(BUCKET_NAME).remove([_object_path(row)])
    except Exception as exc:
        logger.exception("Could not delete object %s", _object_path(row))
        raise StorageError("Could not delete the document from storage.") from exc
    _get_client().table(TABLE_NAME).delete().eq("user_id", str(user_id)).eq(
        "id", str(document_id)
    ).execute()
