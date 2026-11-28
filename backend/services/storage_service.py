from __future__ import annotations

from models.document import DocumentCreate, DocumentStatus
from services.document_service import create_document


def save_document(
    title: str,
    document_type: str,
    topic: str,
    style: str,
    content: str,
    user_id: str | None = None,
    tags: list[str] | None = None,
    status: DocumentStatus = "draft",
) -> dict:
    """Compatibility wrapper for the old generator save service.

    The authoritative persistence model is now the `documents` table plus
    `{user_id}/{document_id}.md` storage paths. Generation metadata remains in
    the Markdown body rather than a separate `stored_documents` row.
    """
    if not user_id:
        raise ValueError("user_id is required to save a document.")
    return create_document(
        user_id,
        DocumentCreate(
            title=title,
            content=content,
            tags=tags or [],
            status=status,
        ),
    )
