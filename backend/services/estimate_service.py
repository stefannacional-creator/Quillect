"""A rough forecast of the tokens a generation will use (QUI-036). Always shown as an estimate."""

from __future__ import annotations

from statistics import median
from typing import Any, Final

from services.supabase_client import get_client

# Typical total tokens (in and out) for one document of each type, before counting the user's own
# input. shortcut: round figures to be replaced by the median of real production runs once there are some.
BASE_TOKENS: Final[dict[str, int]] = {
    "Business Report": 14_000, "Technical Document": 16_000, "Research Paper": 18_000,
    "Project Proposal": 13_000, "User Guide / Tutorial": 16_000, "Business Plan": 20_000,
    "White Paper": 18_000, "Case Study": 11_000, "Executive Summary": 7_000,
    "Meeting Minutes": 6_000, "Marketing Strategy": 16_000, "Product Specification": 17_000,
    "Resume (ATS)": 6_000,
}
DEFAULT_BASE: Final[int] = 14_000
# The brief and any reference text are sent again with every model call (about eight in a run),
# and a token is about four characters of English.
CHARS_PER_TOKEN: Final[int] = 4
CALLS_PER_RUN: Final[int] = 8
LOW: Final[float] = 0.7
HIGH: Final[float] = 1.5
MIN_HISTORY: Final[int] = 3
HISTORY_WINDOW: Final[int] = 10
MAX_INPUT_CHARS: Final[int] = 2_000_000


def _own_history(user_id: str, document_type: str) -> list[int]:
    """Token totals of this user's most recent generations of this type."""
    db = get_client()
    docs = (
        db.table("documents").select("id, created_at").eq("user_id", user_id).eq("document_type", document_type)
        .order("created_at", desc=True).limit(HISTORY_WINDOW).execute().data
    )
    if not docs:
        return []
    rows = (
        db.table("usage_logs").select("document_id, total_tokens").eq("user_id", user_id)
        .in_("document_id", [d["id"] for d in docs]).execute().data
    )
    return [int(r["total_tokens"]) for r in rows if int(r.get("total_tokens") or 0) > 0]


def estimate(user_id: str, document_type: str, input_chars: int, remaining: int) -> dict[str, Any]:
    history = _own_history(user_id, document_type)
    typical = len(history) >= MIN_HISTORY
    base = int(median(history)) if typical else BASE_TOKENS.get(document_type, DEFAULT_BASE)
    expected = base + (min(input_chars, MAX_INPUT_CHARS) // CHARS_PER_TOKEN) * CALLS_PER_RUN
    return {
        "low": int(expected * LOW),
        "high": int(expected * HIGH),
        "remaining": max(0, remaining),
        "share_of_remaining": round(expected / remaining, 3) if remaining > 0 else None,
        "confidence": "typical" if typical else "rough",
    }
