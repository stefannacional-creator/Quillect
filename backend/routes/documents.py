"""
routes/documents.py
-------------------
GET    /api/documents                 list (search, pagination)
GET    /api/documents/{id}            one document with its markdown content
GET    /api/documents/{id}/download   file download, ?format=md|pdf
PATCH  /api/documents/{id}            rename
DELETE /api/documents/{id}            delete

All routes require a signed-in user and only ever touch that user's documents. An unknown id
and someone else's id both return the same 404.
"""

from __future__ import annotations

import re
import uuid

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, field_validator

from middleware.auth import CurrentUser
from services import storage_service
from services.pdf_service import markdown_to_pdf
from services.storage_service import DocumentNotFound, StorageError

router: APIRouter = APIRouter()


class DocumentOut(BaseModel):
    id: str
    title: str
    document_type: str
    topic: str
    style: str
    file_size: int
    created_at: str


class DocumentWithContent(DocumentOut):
    content: str


class DocumentList(BaseModel):
    items: list[DocumentOut]
    next_cursor: str | None


class RenameRequest(BaseModel):
    title: str

    @field_validator("title")
    @classmethod
    def _clean(cls, value: str) -> str:
        value = value.strip()
        if not 1 <= len(value) <= 200:
            raise ValueError("Title must be 1 to 200 characters.")
        return value


def _not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")


def _storage_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY, detail="Document storage is unavailable."
    )


@router.get("", response_model=DocumentList)
def list_my_documents(
    user: CurrentUser,
    limit: int = 20,
    cursor: str | None = None,
    q: str | None = Query(default=None, max_length=200),
) -> dict:
    try:
        items, next_cursor = storage_service.list_documents(str(user.id), limit, cursor, q)
    except ValueError as exc:  # bad cursor
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{document_id}", response_model=DocumentWithContent)
def get_my_document(document_id: uuid.UUID, user: CurrentUser) -> dict:
    try:
        return storage_service.get_document(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc


@router.get("/{document_id}/download")
def download_my_document(
    document_id: uuid.UUID,
    user: CurrentUser,
    file_format: str = Query(default="md", alias="format", pattern="^(md|pdf)$"),
) -> Response:
    try:
        document = storage_service.get_document(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc

    # ASCII only: header values are latin-1, so a title in another script would crash the response.
    name = re.sub(r"[^A-Za-z0-9 _-]", "", document["title"]).strip() or "document"
    if file_format == "pdf":
        body, media_type = markdown_to_pdf(document["content"], document.get("style"), document.get("document_type")), "application/pdf"
    else:
        body, media_type = document["content"].encode("utf-8"), "text/markdown; charset=utf-8"
    return Response(
        content=body,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{name}.{file_format}"'},
    )


@router.patch("/{document_id}", response_model=DocumentOut)
def rename_my_document(document_id: uuid.UUID, body: RenameRequest, user: CurrentUser) -> dict:
    try:
        return storage_service.rename_document(str(user.id), str(document_id), body.title)
    except DocumentNotFound as exc:
        raise _not_found() from exc


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_document(document_id: uuid.UUID, user: CurrentUser) -> Response:
    try:
        storage_service.delete_document(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)
