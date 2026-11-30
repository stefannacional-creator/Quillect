"""
routes/dashboard.py
-------------------
GET /api/dashboard — everything the dashboard page shows, in one round trip: plan, this
month's token use, storage, how many documents were saved this month, and the latest five.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter
from pydantic import BaseModel

from middleware.auth import CurrentUser
from routes.documents import DocumentOut
from routes.usage import billing
from services import storage_service
from services.billing_service import next_month_start

router: APIRouter = APIRouter()


class PlanOut(BaseModel):
    id: str
    name: str
    status: str


class TokensOut(BaseModel):
    used: int
    quota: int
    cost_usd: float
    resets_at: str


class StorageOut(BaseModel):
    used_bytes: int
    max_storage_bytes: int
    document_count: int
    max_documents: int


class DashboardOut(BaseModel):
    plan: PlanOut
    tokens: TokensOut
    storage: StorageOut
    documents_this_month: int
    recent_documents: list[DocumentOut]


@router.get("", response_model=DashboardOut)
def my_dashboard(user: CurrentUser) -> dict:
    user_id: str = str(user.id)
    now: datetime = datetime.now(timezone.utc)

    # Five queries however much data the user has; each helper takes what is already known.
    entitlements = billing.get_entitlements(user_id)
    tokens = billing.get_monthly_summary(user_id, entitlements)
    storage = storage_service.get_storage_summary(user_id, entitlements)
    recent, _ = storage_service.list_documents(user_id, limit=5)
    this_month = storage_service.count_documents_since(
        user_id, now.strftime("%Y-%m-01T00:00:00+00:00")
    )

    return {
        "plan": {
            "id": entitlements.plan_id,
            "name": entitlements.plan_name,
            "status": entitlements.status,
        },
        "tokens": {
            "used": tokens["used"],
            "quota": tokens["quota"],
            "cost_usd": tokens["cost_usd"],
            "resets_at": next_month_start(now).isoformat(),
        },
        "storage": storage,
        "documents_this_month": this_month,
        "recent_documents": recent,
    }
