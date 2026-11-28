from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
import re
import uuid

from fastapi import HTTPException, status

from config import settings
from models.document import DocumentCreate, DocumentUpdate
from services.supabase_client import get_service_client

SUMMARY_FIELDS = "id,title,slug,tags,status,created_at,updated_at"
FULL_FIELDS = "id,user_id,title,slug,content,tags,status,created_at,updated_at"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def slugify(text: str) -> str:
    slug = text.lower().strip()
    slug = re.sub(r"[^\w\s-]", "", slug)
    slug = re.sub(r"[\s_-]+", "-", slug)
    return slug[:80].strip("-") or "document"


def _storage_path(user_id: str, document_id: str) -> str:
    return f"{user_id}/{document_id}.md"


def _client():
    return get_service_client()


def _ensure_unique_slug(user_id: str, title: str, document_id: str | None = None) -> str:
    base = slugify(title)
    candidate = base
    suffix = 2
    while True:
        result = (
            _client()
            .table("documents")
            .select("id")
            .eq("user_id", user_id)
            .eq("slug", candidate)
            .limit(1)
            .execute()
        )
        existing = result.data or []
        if not existing or existing[0]["id"] == document_id:
            return candidate
        candidate = f"{base}-{suffix}"
        suffix += 1


def _upload_markdown(user_id: str, document_id: str, content: str) -> None:
    path = _storage_path(user_id, document_id)
    _client().storage.from_(settings.supabase_storage_bucket).upload(
        path=path,
        file=content.encode("utf-8"),
        file_options={
            "content-type": "text/markdown; charset=utf-8",
            "upsert": "true",
        },
    )


def _delete_markdown(user_id: str, document_id: str) -> None:
    path = _storage_path(user_id, document_id)
    try:
        _client().storage.from_(settings.supabase_storage_bucket).remove([path])
    except Exception:
        # A missing blob should not block deletion of the authoritative DB row.
        pass


def _get_owned_document(user_id: str, document_id: str) -> dict:
    result = (
        _client()
        .table("documents")
        .select(FULL_FIELDS)
        .eq("user_id", user_id)
        .eq("id", document_id)
        .limit(1)
        .execute()
    )
    rows = result.data or []
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return rows[0]


def list_documents(
    user_id: str,
    status_filter: str | None = None,
    tag: str | None = None,
    search: str | None = None,
    page: int = 1,
    per_page: int = 20,
) -> dict:
    page = max(1, page)
    per_page = min(max(1, per_page), 100)
    start = (page - 1) * per_page
    end = start + per_page - 1

    query = (
        _client()
        .table("documents")
        .select(SUMMARY_FIELDS, count="exact")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
    )
    if status_filter:
        query = query.eq("status", status_filter)
    if tag:
        query = query.contains("tags", [tag.lower()])
    if search:
        query = query.ilike("title", f"%{search}%")

    result = query.range(start, end).execute()
    items = result.data or []
    return {
        "items": items,
        "total": result.count if result.count is not None else len(items),
        "page": page,
        "per_page": per_page,
    }


def create_document(user_id: str, payload: DocumentCreate) -> dict:
    document_id = str(uuid.uuid4())
    slug = _ensure_unique_slug(user_id, payload.title)
    now = _now()

    _upload_markdown(user_id, document_id, payload.content)

    record = {
        "id": document_id,
        "user_id": user_id,
        "title": payload.title,
        "slug": slug,
        "content": payload.content,
        "tags": payload.tags,
        "status": payload.status,
        "created_at": now,
        "updated_at": now,
    }

    try:
        result = _client().table("documents").insert(record).execute()
    except Exception:
        _delete_markdown(user_id, document_id)
        raise

    if not result.data:
        _delete_markdown(user_id, document_id)
        raise RuntimeError("Supabase insert returned no document.")
    return result.data[0]


def get_document(user_id: str, document_id: str) -> dict:
    return _get_owned_document(user_id, document_id)


def update_document(user_id: str, document_id: str, payload: DocumentUpdate) -> dict:
    existing = _get_owned_document(user_id, document_id)
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return existing

    if "title" in updates and updates["title"] != existing["title"]:
        updates["slug"] = _ensure_unique_slug(user_id, updates["title"], document_id)
    if "content" in updates:
        _upload_markdown(user_id, document_id, updates["content"])
    updates["updated_at"] = _now()

    result = (
        _client()
        .table("documents")
        .update(updates)
        .eq("user_id", user_id)
        .eq("id", document_id)
        .execute()
    )
    rows = result.data or []
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return rows[0]


def delete_document(user_id: str, document_id: str, permanent: bool = False) -> dict:
    existing = _get_owned_document(user_id, document_id)
    if permanent:
        result = (
            _client()
            .table("documents")
            .delete()
            .eq("user_id", user_id)
            .eq("id", document_id)
            .execute()
        )
        _delete_markdown(user_id, document_id)
        return {"deleted": True, "document": (result.data or [existing])[0]}

    result = (
        _client()
        .table("documents")
        .update({"status": "archived", "updated_at": _now()})
        .eq("user_id", user_id)
        .eq("id", document_id)
        .execute()
    )
    return {"deleted": False, "document": (result.data or [existing])[0]}


def dashboard_stats(user_id: str) -> dict:
    result = (
        _client()
        .table("documents")
        .select(SUMMARY_FIELDS)
        .eq("user_id", user_id)
        .execute()
    )
    documents = result.data or []
    by_status = {"draft": 0, "published": 0, "archived": 0}
    tags: Counter[str] = Counter()

    for document in documents:
        status_value = document.get("status")
        if status_value in by_status:
            by_status[status_value] += 1
        for tag in document.get("tags") or []:
            if tag:
                tags[str(tag)] += 1

    recent_documents = sorted(
        documents,
        key=lambda item: item.get("updated_at") or item.get("created_at") or "",
        reverse=True,
    )[:5]

    return {
        "total_documents": len(documents),
        "by_status": by_status,
        "recent_documents": recent_documents,
        "top_tags": [
            {"tag": tag, "count": count}
            for tag, count in tags.most_common(10)
        ],
    }
