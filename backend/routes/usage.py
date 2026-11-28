"""
routes/usage.py
---------------
GET /api/usage/me — returns the authenticated user's current-month
token consumption, quota, and estimated cost.
"""

from fastapi import APIRouter, Depends

from middleware.auth import CurrentUser, verify_token
from services.billing_service import BillingService

router: APIRouter = APIRouter()

billing: BillingService = BillingService()


@router.get("/me")
def get_my_usage(user: CurrentUser = Depends(verify_token)) -> dict:
    """Return the current user's monthly usage summary: used, quota, cost_usd."""
    user_id: str = str(user.id)
    summary: dict = billing.get_monthly_summary(user_id)
    return summary
