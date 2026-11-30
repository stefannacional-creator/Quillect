"""
routes/usage.py
---------------
GET /api/usage/me — returns the authenticated user's current-month
token consumption, quota, and estimated cost.
"""

from fastapi import APIRouter, Query
from pydantic import BaseModel

from middleware.auth import CurrentUser
from services.billing_service import BillingService

router: APIRouter = APIRouter()

billing: BillingService = BillingService()


class UsagePoint(BaseModel):
    date: str
    total_tokens: int
    estimated_cost_usd: float
    generations: int


class UsageHistory(BaseModel):
    range: str
    points: list[UsagePoint]


@router.get("/me")
def get_my_usage(user: CurrentUser) -> dict:
    """Return the current user's monthly usage summary: used, quota, cost_usd."""
    user_id: str = str(user.id)
    summary: dict = billing.get_monthly_summary(user_id)
    return summary


@router.get("/history", response_model=UsageHistory)
def get_my_usage_history(
    user: CurrentUser, period: str = Query("30d", alias="range", pattern="^(30d|90d)$")
) -> dict:
    """One point per UTC day for the last 30 or 90 days, oldest first, zero-filled."""
    days: int = 30 if period == "30d" else 90
    return {"range": period, "points": billing.get_usage_history(str(user.id), days)}
