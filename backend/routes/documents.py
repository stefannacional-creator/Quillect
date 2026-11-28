from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status

from dependencies import CurrentUser, get_current_user
from models.document import (
    DocumentCreate,
    DocumentListResponse,
    DocumentStatus,
    DocumentUpdate,
)
from services.document_service import (
    create_document,
    delete_document,
    get_document,
    list_documents,
    update_document,
)

router = APIRouter()


@router.get("", response_model=DocumentListResponse)
async def documents_index(
    status_filter: DocumentStatus | None = Query(default=None, alias="status"),
    tag: str | None = None,
    search: str | None = None,
    page: int = 1,
    per_page: int = 20,
    current_user: CurrentUser = Depends(get_current_user),
):
    return list_documents(
        user_id=current_user.id,
        status_filter=status_filter,
        tag=tag,
        search=search,
        page=page,
        per_page=per_page,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def documents_create(
    payload: DocumentCreate,
    current_user: CurrentUser = Depends(get_current_user),
):
    return create_document(current_user.id, payload)


@router.get("/{document_id}")
async def documents_show(
    document_id: str,
    current_user: CurrentUser = Depends(get_current_user),
):
    return get_document(current_user.id, document_id)


@router.put("/{document_id}")
async def documents_update(
    document_id: str,
    payload: DocumentUpdate,
    current_user: CurrentUser = Depends(get_current_user),
):
    return update_document(current_user.id, document_id, payload)


@router.delete("/{document_id}")
async def documents_delete(
    document_id: str,
    permanent: bool = False,
    current_user: CurrentUser = Depends(get_current_user),
):
    return delete_document(current_user.id, document_id, permanent=permanent)
