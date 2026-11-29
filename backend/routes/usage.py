"""
routes/usage.py
---------------
GET /api/usage/me — returns the authenticated user's current-month
token consumption, quota, and estimated cost.
"""

from fastapi import APIRouter

from middleware.auth import CurrentUser
from services.billing_service import BillingService

router: APIRouter = APIRouter()

billing: BillingService = BillingService()


@router.get("/me")
def get_my_usage(user: CurrentUser) -> dict:
    """Return the current user's monthly usage summary: used, quota, cost_usd."""
    user_id: str = str(user.id)
    summary: dict = billing.get_monthly_summary(user_id)
    return summary
