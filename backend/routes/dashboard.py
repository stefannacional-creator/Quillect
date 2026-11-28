from __future__ import annotations

from fastapi import APIRouter, Depends

from dependencies import CurrentUser, get_current_user
from services.document_service import dashboard_stats

router = APIRouter()


@router.get("/stats")
async def stats(current_user: CurrentUser = Depends(get_current_user)):
    return dashboard_stats(current_user.id)
