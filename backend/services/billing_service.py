"""
billing_service.py
------------------
Tracks LLM token consumption per generation run, enforces monthly quotas,
and persists usage rows to Supabase for cost reporting.
"""

from __future__ import annotations

import logging
import os
from datetime import date, datetime, timedelta, timezone
from typing import Final

from fastapi import HTTPException, status
from supabase import Client, create_client

from services.plans import Entitlements, resolve_entitlements

logger: logging.Logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Cost table — (provider, model) → (input_usd_per_1k, output_usd_per_1k)
# Update these rates when provider pricing changes.
# ---------------------------------------------------------------------------

COST_PER_1K_TOKENS: Final[dict[tuple[str, str], tuple[float, float]]] = {
    ("groq", "llama-3.3-70b-versatile"): (float(0.00059), float(0.00079)),
    ("groq", "llama-3.1-70b-versatile"): (float(0.00059), float(0.00079)),
    ("groq", "llama3-70b-8192"):          (float(0.00059), float(0.00079)),
    ("xai",  "grok-3-mini"):              (float(0.00030), float(0.00050)),
    ("xai",  "grok-3"):                   (float(0.00300), float(0.01500)),
}

_DEFAULT_RATE: Final[tuple[float, float]] = (float(0.00059), float(0.00079))

# ---------------------------------------------------------------------------
# Module-level Supabase singleton — built once at import time
# ---------------------------------------------------------------------------

_supabase_url: str = str(os.getenv("SUPABASE_URL", ""))
_supabase_key: str = str(os.getenv("SUPABASE_SERVICE_KEY", ""))

if not _supabase_url or not _supabase_key:
    raise EnvironmentError(
        "SUPABASE_URL and SUPABASE_SERVICE_KEY must be set in the environment."
    )

_supabase_client: Client = create_client(_supabase_url, _supabase_key)


# ---------------------------------------------------------------------------
# Small pure helpers (unit-tested without a database)
# ---------------------------------------------------------------------------


def next_month_start(now: datetime) -> datetime:
    """00:00 UTC on the first day of the month after `now`: when the monthly quota resets."""
    year, month = (now.year + 1, 1) if now.month == 12 else (now.year, now.month + 1)
    return datetime(year, month, 1, tzinfo=timezone.utc)


def zero_fill_days(rows: list[dict], start: date, days: int) -> list[dict]:
    """One point per day from `start`, oldest first. Days with no usage become zeros."""
    by_day: dict[str, dict] = {str(row["day"]): row for row in rows}
    points: list[dict] = []
    for offset in range(days):
        day: str = (start + timedelta(days=offset)).isoformat()
        row = by_day.get(day)
        points.append(
            {
                "date": day,
                "total_tokens": int(row["total_tokens"]) if row else 0,
                "estimated_cost_usd": round(float(row["estimated_cost_usd"]), 6) if row else 0.0,
                "generations": int(row["generations"]) if row else 0,
            }
        )
    return points


# ---------------------------------------------------------------------------
# Service class
# ---------------------------------------------------------------------------


class BillingService:
    """Quota enforcement and usage persistence for LLM token consumption."""

    def __init__(self) -> None:
        """Initialise from environment variables."""
        self._provider: str = str(os.getenv("LLM_PROVIDER", "groq")).lower()
        self._model: str = str(os.getenv("LLM_MODEL", "llama-3.3-70b-versatile"))

    # --- public ---

    def get_monthly_usage(self, user_id: str) -> int:
        """Return total tokens consumed by user in the current calendar month."""
        month_start: str = str(
            datetime.now(timezone.utc).strftime("%Y-%m-01T00:00:00+00:00")
        )
        client: Client = _supabase_client
        result = (
            client.table("usage_logs")
            .select("total_tokens")
            .eq("user_id", str(user_id))
            .gte("created_at", month_start)
            .execute()
        )
        total: int = int(sum(row["total_tokens"] for row in (result.data or [])))
        return total

    def get_entitlements(self, user_id: str) -> Entitlements:
        """Return what the user may do: plan, status and token / document / storage limits.

        This is the only place that reads user_plans for limits. A user without a row (an
        account created before the sign-up trigger existed) gets the free plan and a row.
        """
        client: Client = _supabase_client
        result = (
            client.table("user_plans")
            .select("plan, status, monthly_token_quota, current_period_end")
            .eq("user_id", str(user_id))
            .limit(1)
            .execute()
        )
        rows: list[dict] = list(result.data or [])
        if not rows:
            self._create_free_plan(user_id)
        return resolve_entitlements(rows[0] if rows else None)

    def get_quota(self, user_id: str) -> int:
        """Return the user's monthly token quota (plan default, or their override)."""
        return int(self.get_entitlements(user_id).monthly_tokens)

    def get_daily_usage(self, user_id: str) -> int:
        """Return total tokens consumed by the user since 00:00 UTC today."""
        day_start: str = str(datetime.now(timezone.utc).strftime("%Y-%m-%dT00:00:00+00:00"))
        rows = (
            _supabase_client.table("usage_logs")
            .select("total_tokens")
            .eq("user_id", str(user_id))
            .gte("created_at", day_start)
            .execute()
            .data
            or []
        )
        return int(sum(int(r.get("total_tokens") or 0) for r in rows))

    def check_quota(self, user_id: str) -> None:
        """Raise HTTP 402 if the monthly quota is used up, or 429 if today's ceiling is reached."""
        used: int = int(self.get_monthly_usage(user_id))
        quota: int = int(self.get_quota(user_id))
        if used >= quota:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=str(
                    f"Monthly token quota exceeded "
                    f"({used:,} / {quota:,} tokens used). "
                    "Upgrade your plan to continue generating documents."
                ),
            )
        # A ceiling per day, on top of the month, so one runaway day cannot spend the whole month
        # (or the provider bill). DAILY_TOKEN_CEILING=0 turns it off.
        ceiling: int = int(os.getenv("DAILY_TOKEN_CEILING", "150000"))
        if ceiling > 0 and int(self.get_daily_usage(user_id)) >= ceiling:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=str("You have reached today's limit. It resets at midnight UTC, so you can carry on tomorrow."),
            )

    def record_usage(
        self,
        user_id: str,
        input_tokens: int,
        output_tokens: int,
        document_id: str | None = None,
    ) -> None:
        """Insert a usage_logs row with the calculated estimated cost."""
        total: int = int(input_tokens + output_tokens)
        cost: float = float(self._calculate_cost(input_tokens, output_tokens))

        row: dict = {
            "user_id": str(user_id),
            "document_id": document_id,
            "provider": str(self._provider),
            "model": str(self._model),
            "input_tokens": int(input_tokens),
            "output_tokens": int(output_tokens),
            "total_tokens": int(total),
            "estimated_cost_usd": cost,
        }

        client: Client = _supabase_client
        client.table("usage_logs").insert(row).execute()

    def get_monthly_summary(
        self, user_id: str, entitlements: Entitlements | None = None
    ) -> dict:
        """Return {used, quota, cost_usd, plan} for the current calendar month.

        Pass `entitlements` when the caller already has them, to skip a second lookup.
        """
        month_start: str = str(
            datetime.now(timezone.utc).strftime("%Y-%m-01T00:00:00+00:00")
        )
        client: Client = _supabase_client
        result = (
            client.table("usage_logs")
            .select("total_tokens, estimated_cost_usd")
            .eq("user_id", str(user_id))
            .gte("created_at", month_start)
            .execute()
        )

        rows: list[dict] = list(result.data or [])
        used: int = int(sum(row["total_tokens"] for row in rows))
        cost: float = float(sum(float(row["estimated_cost_usd"]) for row in rows))
        entitlements = entitlements or self.get_entitlements(user_id)

        return {
            "used": int(used),
            "quota": int(entitlements.monthly_tokens),
            "cost_usd": round(float(cost), 6),
            "plan": {"id": entitlements.plan_id, "name": entitlements.plan_name},
        }

    def get_usage_history(self, user_id: str, days: int) -> list[dict]:
        """Tokens, cost and generations per UTC day for the last `days` days, oldest first."""
        today: date = datetime.now(timezone.utc).date()
        start: date = today - timedelta(days=days - 1)
        rows = (
            _supabase_client.table("user_daily_usage")
            .select("day, total_tokens, estimated_cost_usd, generations")
            .eq("user_id", str(user_id))
            .gte("day", start.isoformat())
            .execute()
            .data
            or []
        )
        return zero_fill_days(list(rows), start, days)

    # --- private ---

    def _create_free_plan(self, user_id: str) -> None:
        """Insert a free plan row for a user who has none. Never fails the request."""
        try:
            _supabase_client.table("user_plans").upsert(
                {"user_id": str(user_id)}, on_conflict="user_id", ignore_duplicates=True
            ).execute()
        except Exception:
            logger.exception("Could not create a free plan row for user %s", user_id)

    def _cost_rate(self) -> tuple[float, float]:
        """Look up the per-1k-token cost for the configured provider/model."""
        key: tuple[str, str] = (self._provider, self._model)
        return COST_PER_1K_TOKENS.get(key, _DEFAULT_RATE)

    def _calculate_cost(self, input_tokens: int, output_tokens: int) -> float:
        """Return total estimated cost in USD for the given token counts."""
        rate: tuple[float, float] = self._cost_rate()
        input_cost: float = float(input_tokens) / float(1000) * rate[0]
        output_cost: float = float(output_tokens) / float(1000) * rate[1]
        return round(input_cost + output_cost, 6)
