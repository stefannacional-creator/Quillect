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
from datetime import datetime, timezone
from typing import Any

from services.billing_service import BillingService
from services.plans import Entitlements
from services.supabase_client import get_client as _get_client

logger: logging.Logger = logging.getLogger(__name__)

BUCKET_NAME: str = os.getenv("SUPABASE_STORAGE_BUCKET", "documents")
TABLE_NAME: str = "documents"
VERSIONS_TABLE: str = "document_versions"
MAX_CONTENT_BYTES: int = 200 * 1024
MAX_VERSIONS: int = 30

LIST_COLUMNS: str = (
    "id, title, document_type, topic, style, file_size, created_at, version, updated_at, pdf_template, favorite, tags"
)
PUBLIC_FIELDS: tuple[str, ...] = tuple(c.strip() for c in LIST_COLUMNS.split(","))
MAX_PAGE_SIZE: int = 50

_billing: BillingService = BillingService()


class DocumentNotFound(Exception):
    """No document with this id belongs to this user."""


class StorageError(Exception):
    """The storage bucket could not be read or written."""


class VersionConflict(Exception):
    """The caller edited an older version than the one stored."""

    def __init__(self, current_version: int) -> None:
        super().__init__(f"current version is {current_version}")
        self.current_version = current_version


class VersionNotFound(Exception):
    pass


class ContentTooLarge(Exception):
    pass


class EmptyContent(Exception):
    pass


class StorageQuotaExceeded(Exception):
    """Saving would pass the plan's document or storage limit. `reason` is "documents" or "bytes"."""

    def __init__(self, reason: str, message: str) -> None:
        super().__init__(message)
        self.reason = reason


def _slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_-]+", "-", text)
    return text[:50].strip("-")


def _public(row: dict[str, Any]) -> dict[str, Any]:
    """The fields the API exposes. Never the storage path or the owner's id."""
    out = {field: row.get(field) for field in PUBLIC_FIELDS}
    out["version"] = int(out.get("version") or 1)  # rows from before 0008 are version 1
    out["updated_at"] = out.get("updated_at") or out.get("created_at")
    out["favorite"] = bool(out.get("favorite"))
    out["tags"] = list(out.get("tags") or [])
    return out


def object_path(row: dict[str, Any]) -> str:
    # Rows saved before QUI-017 have no storage_path; their object sits at the bucket root.
    return str(row.get("storage_path") or row["file_name"])


MAX_TAGS: int = 10
MAX_TAG_LENGTH: int = 30
_TAG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9 -]*$")
SORTS: dict[str, tuple[str, bool]] = {
    "newest": ("created_at", True),
    "oldest": ("created_at", False),
    "edited": ("updated_at", True),
    "title": ("title", False),
}


def clean_tags(tags: list[str]) -> list[str]:
    """Trim and lower-case tags, drop repeats, and refuse anything that is not a plain word or phrase."""
    out: list[str] = []
    for raw in tags:
        tag = re.sub(r"\s+", " ", str(raw).strip().lower())
        if not tag:
            continue
        if len(tag) > MAX_TAG_LENGTH or not _TAG_PATTERN.match(tag):
            raise ValueError(f"Tags are 1 to {MAX_TAG_LENGTH} letters, digits, spaces or hyphens: {raw!r}")
        if tag not in out:
            out.append(tag)
    if len(out) > MAX_TAGS:
        raise ValueError(f"A document can have at most {MAX_TAGS} tags.")
    return out


def encode_offset(offset: int) -> str:
    return base64.urlsafe_b64encode(f"o:{offset}".encode()).decode("ascii")


def decode_offset(cursor: str) -> int:
    """The offset inside a cursor from encode_offset. Raises ValueError for anything else."""
    try:
        raw = base64.b64decode(cursor.replace("-", "+").replace("_", "/").encode("ascii"), validate=True).decode()
        if not raw.startswith("o:"):
            raise ValueError
        value = int(raw[2:])
        if value < 0:
            raise ValueError
    except Exception as exc:
        raise ValueError("Invalid cursor") from exc
    return value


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


def get_document_row(user_id: str, document_id: str) -> dict[str, Any]:
    """Raise DocumentNotFound unless this user owns the document. For features that hang off a document."""
    return _get_row(user_id, document_id)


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
    user_id: str,
    limit: int = 20,
    cursor: str | None = None,
    q: str | None = None,
    *,
    favorite: bool = False,
    tags: list[str] | None = None,
    document_type: str | None = None,
    sort: str = "newest",
) -> tuple[list[dict[str, Any]], str | None]:
    """Return one page of the user's documents and the cursor for the next page.

    Newest first pages by created_at. The other orders page by offset, which is exact for a list
    nobody is changing and good enough for a library; a delete between pages can skip one row.
    """
    size = max(1, min(int(limit), MAX_PAGE_SIZE))
    column, descending = SORTS[sort]
    query = _get_client().table(TABLE_NAME).select(LIST_COLUMNS).eq("user_id", str(user_id))
    if q and q.strip():
        query = query.ilike("title", f"%{_escape_like(q.strip())}%")
    if favorite:
        query = query.eq("favorite", True)
    if document_type:
        query = query.eq("document_type", document_type)
    if tags:
        query = query.contains("tags", clean_tags(tags))

    if sort == "newest":
        if cursor:
            # shortcut: the cursor is the last row's created_at, so two rows with an identical
            # timestamp could be split across pages. Fine at this volume; add the id if it matters.
            query = query.lt("created_at", decode_cursor(cursor))
        rows = query.order("created_at", desc=True).limit(size + 1).execute().data or []
        page = rows[:size]
        next_cursor = encode_cursor(str(page[-1]["created_at"])) if len(rows) > size else None
        return [_public(r) for r in page], next_cursor

    offset = decode_offset(cursor) if cursor else 0
    rows = (
        query.order(column, desc=descending).order("id").range(offset, offset + size).execute().data or []
    )
    page = rows[:size]
    return [_public(r) for r in page], encode_offset(offset + size) if len(rows) > size else None


def list_tags(user_id: str) -> list[dict[str, Any]]:
    """The tags this user has in use, with how many documents carry each."""
    rows = _get_client().table(TABLE_NAME).select("tags").eq("user_id", str(user_id)).execute().data or []
    counts: dict[str, int] = {}
    for row in rows:
        for tag in row.get("tags") or []:
            counts[tag] = counts.get(tag, 0) + 1
    return [{"tag": t, "count": n} for t, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))]


def duplicate_document(user_id: str, document_id: str) -> dict[str, Any]:
    """Copy a document's current text, type, style, tags and PDF look as a new document.

    It goes through save_document, so the plan's document and storage limits apply, and the copy
    has no history and is not a favourite.
    """
    row = _get_row(user_id, document_id)
    copy = save_document(
        f"Copy of {row['title']}"[:200], row["document_type"], row["topic"], row["style"], read_content(row), user_id
    )
    carry = {k: row[k] for k in ("tags", "pdf_template") if row.get(k)}
    return update_fields(user_id, copy["id"], carry) if carry else copy


def get_document(user_id: str, document_id: str) -> dict[str, Any]:
    """Return one document with its markdown `content`."""
    row = _get_row(user_id, document_id)
    return {**_public(row), "content": read_content(row)}


def read_content(row: dict[str, Any]) -> str:
    try:
        data = _get_client().storage.from_(BUCKET_NAME).download(object_path(row))
    except Exception as exc:
        logger.exception("Could not read object %s", object_path(row))
        raise StorageError("Could not read the document from storage.") from exc
    return bytes(data).decode("utf-8")


def rename_document(user_id: str, document_id: str, title: str) -> dict[str, Any]:
    """Change the title only. The stored file keeps its name."""
    return update_fields(user_id, document_id, {"title": title})


def update_fields(user_id: str, document_id: str, fields: dict[str, Any]) -> dict[str, Any]:
    """Change title and/or pdf_template. The stored file keeps its name and content."""
    rows = (
        _get_client()
        .table(TABLE_NAME)
        .update(fields)
        .eq("user_id", str(user_id))
        .eq("id", str(document_id))
        .execute()
        .data
        or []
    )
    if not rows:
        raise DocumentNotFound(str(document_id))
    return _public(rows[0])


def update_content(
    user_id: str,
    document_id: str,
    content: str,
    base_version: int,
    source: str = "edit",
    note: str | None = None,
) -> dict[str, Any]:
    """Replace a document's content, keeping the old content as a version (QUI-029).

    Order matters: snapshot, then overwrite the object, then bump the row. If the overwrite
    fails the snapshot is removed again, so a retry can take the same version number.
    """
    row = _get_row(user_id, document_id)
    current = int(row.get("version") or 1)
    if base_version != current:
        raise VersionConflict(current)
    if not content.strip():
        raise EmptyContent()
    data = content.encode("utf-8")
    if len(data) > MAX_CONTENT_BYTES:
        raise ContentTooLarge()

    old = read_content(row)
    if old == content:
        return {**_public(row), "content": old}

    growth = len(data) - int(row.get("file_size") or 0)
    if growth > 0:
        limits = _billing.get_entitlements(user_id)
        if get_storage_usage(user_id)["used_bytes"] + growth > limits.max_storage_bytes:
            raise StorageQuotaExceeded(
                "bytes",
                f"This edit would pass your {limits.max_storage_bytes // (1024 * 1024)} MB storage "
                "limit. Delete a document or upgrade your plan to save more.",
            )

    client = _get_client()
    snapshot = (
        client.table(VERSIONS_TABLE)
        .insert(
            {
                "document_id": str(document_id),
                "user_id": str(user_id),
                "version": current,
                "content": old,
                "size": len(old.encode("utf-8")),
                "source": row.get("version_source") or "generated",
                "note": row.get("version_note"),
                "created_at": row.get("updated_at") or row.get("created_at"),
            }
        )
        .execute()
        .data[0]
    )

    def drop_snapshot() -> None:
        try:
            client.table(VERSIONS_TABLE).delete().eq("id", snapshot["id"]).execute()
        except Exception:
            logger.exception("Could not remove snapshot %s", snapshot["id"])

    bucket = client.storage.from_(BUCKET_NAME)
    try:
        bucket.upload(
            path=object_path(row),
            file=data,
            file_options={"content-type": "text/markdown; charset=utf-8", "upsert": "true"},
        )
    except Exception as exc:
        drop_snapshot()
        logger.exception("Could not overwrite object %s", object_path(row))
        raise StorageError("Could not save the document to storage.") from exc

    try:
        updated = (
            client.table(TABLE_NAME)
            .update(
                {
                    "version": current + 1,
                    "file_size": len(data),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                    "version_source": source,
                    "version_note": note,
                }
            )
            .eq("id", str(document_id))
            .eq("user_id", str(user_id))
            .eq("version", current)
            .execute()
            .data
        )
    except Exception as exc:
        updated = []
        logger.exception("Could not update document %s", document_id)
        failure: Exception | None = exc
    else:
        failure = None
    if not updated:
        # Someone else saved first, or the row could not be updated: put the old text back.
        try:
            bucket.upload(path=object_path(row), file=old.encode("utf-8"),
                          file_options={"content-type": "text/markdown; charset=utf-8", "upsert": "true"})
        except Exception:
            logger.exception("Could not restore object %s", object_path(row))
        drop_snapshot()
        if failure is not None:
            raise StorageError("Could not save the document.") from failure
        raise VersionConflict(int(_get_row(user_id, document_id).get("version") or current))

    _prune_versions(str(document_id))
    return {**_public(updated[0]), "content": content}


def _prune_versions(document_id: str) -> None:
    rows = (
        _get_client().table(VERSIONS_TABLE).select("id, version").eq("document_id", document_id)
        .order("version", desc=True).execute().data
        or []
    )
    for old in rows[MAX_VERSIONS:]:
        _get_client().table(VERSIONS_TABLE).delete().eq("id", old["id"]).execute()


def list_versions(user_id: str, document_id: str) -> list[dict[str, Any]]:
    """The current version first, then the saved ones, newest first."""
    row = _get_row(user_id, document_id)
    snapshots = (
        _get_client().table(VERSIONS_TABLE)
        .select("version, size, source, note, created_at")
        .eq("document_id", str(document_id)).eq("user_id", str(user_id))
        .order("version", desc=True).execute().data
        or []
    )
    current = {
        "version": int(row.get("version") or 1),
        "created_at": row.get("updated_at") or row.get("created_at"),
        "source": row.get("version_source") or "generated",
        "size": int(row.get("file_size") or 0),
        "note": row.get("version_note"),
        "current": True,
    }
    return [current] + [{**{k: s.get(k) for k in ("version", "created_at", "source", "size", "note")}, "current": False} for s in snapshots]


def get_version(user_id: str, document_id: str, version: int) -> dict[str, Any]:
    row = _get_row(user_id, document_id)
    if version == int(row.get("version") or 1):
        meta = list_versions(user_id, document_id)[0]
        return {**meta, "content": read_content(row)}
    rows = (
        _get_client().table(VERSIONS_TABLE).select("*")
        .eq("document_id", str(document_id)).eq("user_id", str(user_id)).eq("version", version)
        .execute().data
        or []
    )
    if not rows:
        raise VersionNotFound(str(version))
    snap = rows[0]
    return {"version": version, "created_at": snap["created_at"], "source": snap["source"], "size": snap["size"],
            "note": snap.get("note"), "current": False, "content": snap["content"]}


def restore_version(user_id: str, document_id: str, version: int, base_version: int) -> dict[str, Any]:
    target = get_version(user_id, document_id, version)
    return update_content(user_id, document_id, target["content"], base_version,
                          source="restore", note=f"Restored version {version}")


def delete_document(user_id: str, document_id: str) -> None:
    """Delete the stored file first, then the row. If the file cannot be deleted the row stays."""
    row = _get_row(user_id, document_id)
    try:
        _get_client().storage.from_(BUCKET_NAME).remove([object_path(row)])
    except Exception as exc:
        logger.exception("Could not delete object %s", object_path(row))
        raise StorageError("Could not delete the document from storage.") from exc
    _get_client().table(VERSIONS_TABLE).delete().eq("document_id", str(document_id)).execute()
    _get_client().table("document_shares").delete().eq("document_id", str(document_id)).execute()
    _get_client().table(TABLE_NAME).delete().eq("user_id", str(user_id)).eq(
        "id", str(document_id)
    ).execute()
