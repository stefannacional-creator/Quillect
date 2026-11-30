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
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from middleware.auth import CurrentUser
from services import storage_service
from services.pdf_service import markdown_to_pdf
from services.storage_service import (
    ContentTooLarge,
    DocumentNotFound,
    EmptyContent,
    StorageError,
    StorageQuotaExceeded,
    VersionConflict,
    VersionNotFound,
)

router: APIRouter = APIRouter()


class DocumentOut(BaseModel):
    id: str
    title: str
    document_type: str
    topic: str
    style: str
    file_size: int
    created_at: str
    version: int = 1
    updated_at: str | None = None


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


class ContentRequest(BaseModel):
    content: str
    base_version: int = Field(ge=1)
    note: str | None = Field(default=None, max_length=200)


class RestoreRequest(BaseModel):
    base_version: int = Field(ge=1)


class VersionOut(BaseModel):
    version: int
    created_at: str | None
    source: str
    size: int
    note: str | None = None
    current: bool


class VersionWithContent(VersionOut):
    content: str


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


def _save_failure(exc: Exception) -> Response:
    """The shared answer for the ways saving content can fail."""
    if isinstance(exc, VersionConflict):
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": "version_conflict", "current_version": exc.current_version},
        )
    if isinstance(exc, DocumentNotFound | VersionNotFound):
        raise _not_found() from exc
    if isinstance(exc, ContentTooLarge):
        raise HTTPException(status_code=413, detail="A document can be at most 200 KB.") from exc
    if isinstance(exc, EmptyContent):
        raise HTTPException(status_code=422, detail="The document cannot be empty.") from exc
    if isinstance(exc, StorageQuotaExceeded):
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    raise _storage_unavailable() from exc


_SAVE_ERRORS = (VersionConflict, DocumentNotFound, VersionNotFound, ContentTooLarge, EmptyContent,
                StorageQuotaExceeded, StorageError)


@router.put("/{document_id}/content", response_model=DocumentWithContent)
def save_my_document_content(document_id: uuid.UUID, body: ContentRequest, user: CurrentUser):
    try:
        return storage_service.update_content(
            str(user.id), str(document_id), body.content, body.base_version, "edit", body.note
        )
    except _SAVE_ERRORS as exc:
        return _save_failure(exc)


@router.get("/{document_id}/versions", response_model=list[VersionOut])
def list_my_document_versions(document_id: uuid.UUID, user: CurrentUser) -> list[dict]:
    try:
        return storage_service.list_versions(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc


@router.get("/{document_id}/versions/{version}", response_model=VersionWithContent)
def get_my_document_version(document_id: uuid.UUID, version: int, user: CurrentUser) -> dict:
    try:
        return storage_service.get_version(str(user.id), str(document_id), version)
    except (DocumentNotFound, VersionNotFound) as exc:
        raise _not_found() from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc


@router.post("/{document_id}/versions/{version}/restore", response_model=DocumentWithContent)
def restore_my_document_version(document_id: uuid.UUID, version: int, body: RestoreRequest, user: CurrentUser):
    try:
        return storage_service.restore_version(str(user.id), str(document_id), version, body.base_version)
    except _SAVE_ERRORS as exc:
        return _save_failure(exc)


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
