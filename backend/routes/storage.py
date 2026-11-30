"""
routes/storage.py
-----------------
GET /api/storage/usage — how many documents and bytes the user has saved, with the limits of
their plan.
"""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from middleware.auth import CurrentUser
from services import storage_service

router: APIRouter = APIRouter()


class StorageUsageOut(BaseModel):
    used_bytes: int
    document_count: int
    max_storage_bytes: int
    max_documents: int


@router.get("/usage", response_model=StorageUsageOut)
def my_storage_usage(user: CurrentUser) -> dict:
    return storage_service.get_storage_summary(str(user.id))
