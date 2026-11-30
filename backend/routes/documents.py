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

import os
import re
import uuid

from fastapi import APIRouter, HTTPException, Query, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from middleware.auth import CurrentUser
from routes import pdf_common
from services import ratelimit, rewrite_service, share_service, storage_service
from services.billing_service import BillingService
from services.docx_service import markdown_to_docx
from services.pdf_service import markdown_to_pdf
from services.markdown_sections import replace_body, section_body, split_sections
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
billing: BillingService = BillingService()

REWRITES_PER_MINUTE: int = 10
PDF_PREVIEWS_PER_MINUTE: int = 10
PDF_TIMEOUT_SECONDS: int = 20
DOCX_TYPE: str = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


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
    pdf_template: str | None = None
    favorite: bool = False
    tags: list[str] = []


class DocumentWithContent(DocumentOut):
    content: str


class DocumentList(BaseModel):
    items: list[DocumentOut]
    next_cursor: str | None


class UpdateRequest(BaseModel):
    """Rename and/or choose the PDF template. An explicit null template means "automatic"."""

    title: str | None = None
    pdf_template: str | None = None
    favorite: bool | None = None
    tags: list[str] | None = None

    @field_validator("title")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not 1 <= len(value) <= 200:
            raise ValueError("Title must be 1 to 200 characters.")
        return value


    @field_validator("tags")
    @classmethod
    def _tags(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else storage_service.clean_tags(value)


class PreviewRequest(BaseModel):
    template: str | None = None


class ContentRequest(BaseModel):
    content: str
    base_version: int = Field(ge=1)
    note: str | None = Field(default=None, max_length=200)
    source: str = Field(default="edit", pattern="^(edit|ai_rewrite)$")


class RewriteRequest(BaseModel):
    heading_index: int = Field(ge=0)
    preset: str | None = None
    instruction: str | None = Field(default=None, max_length=rewrite_service.MAX_INSTRUCTION)
    base_version: int = Field(ge=1)

    @field_validator("preset")
    @classmethod
    def _preset(cls, value: str | None) -> str | None:
        if value is not None and value not in rewrite_service.PRESETS:
            raise ValueError("Unknown preset.")
        return value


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
    favorite: bool = False,
    tag: list[str] = Query(default=[]),
    type: str | None = Query(default=None, max_length=100),  # noqa: A002  (the query parameter is called "type")
    sort: str = Query(default="newest", pattern="^(newest|oldest|edited|title)$"),
) -> dict:
    try:
        items, next_cursor = storage_service.list_documents(
            str(user.id), limit, cursor, q, favorite=favorite, tags=tag[:storage_service.MAX_TAGS],
            document_type=type, sort=sort,
        )
    except ValueError as exc:  # bad cursor or bad tag
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"items": items, "next_cursor": next_cursor}


@router.get("/tags")
def list_my_tags(user: CurrentUser) -> list[dict]:
    """The tags in use, for the filter bar. Declared before /{document_id} so "tags" is not read as an id."""
    return storage_service.list_tags(str(user.id))


@router.post("/{document_id}/duplicate", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
def duplicate_my_document(document_id: uuid.UUID, user: CurrentUser) -> dict:
    try:
        return storage_service.duplicate_document(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except StorageQuotaExceeded as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc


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
    file_format: str = Query(default="md", alias="format", pattern="^(md|pdf|docx)$"),
    template: str | None = Query(default=None, max_length=30),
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
        pdf_common.check_template(template)
        body = markdown_to_pdf(
            document["content"], document.get("style"), document.get("document_type"),
            template or document.get("pdf_template"),
        )
        media_type = "application/pdf"
    elif file_format == "docx":
        body = markdown_to_docx(document["content"], document.get("style"), document.get("document_type"))
        media_type = DOCX_TYPE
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
            str(user.id), str(document_id), body.content, body.base_version, body.source, body.note
        )
    except _SAVE_ERRORS as exc:
        return _save_failure(exc)


@router.post("/{document_id}/preview-pdf")
async def preview_my_document_pdf(document_id: uuid.UUID, body: PreviewRequest, user: CurrentUser) -> Response:
    """The real PDF as it would download, with the chosen template (default: the stored or automatic one)."""
    try:
        document = storage_service.get_document(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc
    pdf = await pdf_common.render(
        str(user.id), document["content"], document.get("style"), document.get("document_type"),
        body.template or document.get("pdf_template"), bucket="pdf-preview",
    )
    return Response(content=pdf, media_type="application/pdf", headers={"Cache-Control": "private, no-store"})


@router.post("/{document_id}/rewrite")
async def rewrite_my_document_section(
    document_id: uuid.UUID, body: RewriteRequest, request: Request, user: CurrentUser
) -> dict:
    """Propose a rewrite of one section. Nothing is saved: the client applies it with PUT /content."""
    user_id = str(user.id)
    if not body.preset and not (body.instruction and body.instruction.strip()):
        raise HTTPException(status_code=422, detail="Choose a preset or write an instruction.")
    if not ratelimit.allow("rewrite", user_id, REWRITES_PER_MINUTE):
        raise HTTPException(status_code=429, detail="Too many rewrites. Wait a minute and try again.")
    billing.check_quota(user_id)  # HTTP 402 when the month's tokens are used up

    try:
        document = storage_service.get_document(user_id, str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except StorageError as exc:
        raise _storage_unavailable() from exc
    if int(document["version"]) != body.base_version:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": "version_conflict", "current_version": int(document["version"])},
        )

    content: str = document["content"]
    sections = split_sections(content)
    if body.heading_index >= len(sections):
        raise HTTPException(status_code=422, detail="That section no longer exists.")
    section = sections[body.heading_index]
    original = section_body(content, section)
    if not original.strip():
        raise HTTPException(status_code=422, detail="That section has no text to rewrite.")

    def record(input_tokens: int, output_tokens: int) -> None:
        if input_tokens or output_tokens:
            billing.record_usage(user_id=user_id, input_tokens=input_tokens, output_tokens=output_tokens,
                                 document_id=str(document_id))

    try:
        result = await rewrite_service.rewrite_section(
            request.app.state.llm, section, original, body.preset, body.instruction
        )
    except rewrite_service.RewriteRejected as exc:
        record(*getattr(exc, "usage", (0, 0)))
        raise HTTPException(status_code=502, detail="The model's answer could not be used. Try again.") from exc
    except rewrite_service.RewriteFailed as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    record(result.input_tokens, result.output_tokens)
    return {
        "heading": section.heading,
        "heading_index": section.index,
        "original": original.strip("\n"),
        "replacement": result.replacement,
        "full_text": replace_body(content, section, result.replacement),
        "tokens": result.input_tokens + result.output_tokens,
    }


class ShareRequest(BaseModel):
    expires_in_days: int | None = None

    @field_validator("expires_in_days")
    @classmethod
    def _choice(cls, value: int | None) -> int | None:
        if value not in share_service.EXPIRY_CHOICES:
            raise ValueError("Choose 7 days, 30 days, or no expiry.")
        return value


@router.post("/{document_id}/shares", status_code=status.HTTP_201_CREATED)
def create_my_share(document_id: uuid.UUID, body: ShareRequest, user: CurrentUser) -> dict:
    """Make a read-only link. The address is returned once and cannot be shown again."""
    try:
        share, token = share_service.create_share(str(user.id), str(document_id), body.expires_in_days)
    except DocumentNotFound as exc:
        raise _not_found() from exc
    except share_service.TooManyShares as exc:
        raise HTTPException(
            status_code=409, detail=f"A document can have at most {share_service.MAX_ACTIVE_PER_DOCUMENT} active links. Revoke one first."
        ) from exc
    path = f"/s/{token}"
    return {**share, "path": path, "url": f"{os.getenv('FRONTEND_URL', '').rstrip('/')}{path}"}


@router.get("/{document_id}/shares")
def list_my_shares(document_id: uuid.UUID, user: CurrentUser) -> list[dict]:
    try:
        return share_service.list_shares(str(user.id), str(document_id))
    except DocumentNotFound as exc:
        raise _not_found() from exc


@router.delete("/{document_id}/shares/{share_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_my_share(document_id: uuid.UUID, share_id: uuid.UUID, user: CurrentUser) -> Response:
    try:
        share_service.revoke_share(str(user.id), str(document_id), str(share_id))
    except share_service.ShareNotFound as exc:
        raise _not_found() from exc
    return Response(status_code=status.HTTP_204_NO_CONTENT)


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
def update_my_document(document_id: uuid.UUID, body: UpdateRequest, user: CurrentUser) -> dict:
    fields: dict = {}
    if body.title is not None:
        fields["title"] = body.title
    if "pdf_template" in body.model_fields_set:
        pdf_common.check_template(body.pdf_template)
        fields["pdf_template"] = body.pdf_template
    if body.favorite is not None:
        fields["favorite"] = body.favorite
    if body.tags is not None:
        fields["tags"] = body.tags
    if not fields:
        raise HTTPException(status_code=422, detail="Nothing to change.")
    try:
        return storage_service.update_fields(str(user.id), str(document_id), fields)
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
