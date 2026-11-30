"""
routes/settings.py
------------------
GET /api/settings — the signed-in user's saved preferences (all null if none are saved).
PUT /api/settings — change them. Send only the fields to change; null (or blank) clears one.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, field_validator

from constants import DOCUMENT_TYPES, STYLES
from middleware.auth import CurrentUser
from services.supabase_client import get_client

router: APIRouter = APIRouter()

FIELDS: tuple[str, ...] = (
    "display_name",
    "default_document_type",
    "default_style",
    "default_instructions",
)
_MAX_LENGTH: dict[str, int] = {"display_name": 80, "default_instructions": 2000}
_CHOICES: dict[str, tuple[str, ...]] = {
    "default_document_type": DOCUMENT_TYPES,
    "default_style": STYLES,
}


class SettingsOut(BaseModel):
    display_name: str | None = None
    default_document_type: str | None = None
    default_style: str | None = None
    default_instructions: str | None = None


class SettingsIn(BaseModel):
    """Every field is optional. A field that is left out keeps its value; null clears it."""

    model_config = ConfigDict(extra="forbid")

    display_name: str | None = None
    default_document_type: str | None = None
    default_style: str | None = None
    default_instructions: str | None = None

    @field_validator(*FIELDS)
    @classmethod
    def _clean(cls, value: str | None, info) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None  # a blank box clears the setting
        limit = _MAX_LENGTH.get(info.field_name)
        if limit and len(value) > limit:
            raise ValueError(f"Use at most {limit} characters.")
        choices = _CHOICES.get(info.field_name)
        if choices and value not in choices:
            raise ValueError("Not one of the available options.")
        return value


def _load(user_id: str) -> dict:
    rows = (
        get_client()
        .table("user_settings")
        .select(", ".join(FIELDS))
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    return rows[0] if rows else {}


@router.get("", response_model=SettingsOut)
def get_settings(user: CurrentUser) -> dict:
    return _load(str(user.id))


@router.put("", response_model=SettingsOut)
def update_settings(body: SettingsIn, user: CurrentUser) -> dict:
    user_id = str(user.id)  # always from the verified token, never from the body
    changes = {name: getattr(body, name) for name in body.model_fields_set}
    if changes:
        get_client().table("user_settings").upsert(
            {"user_id": user_id, **changes, "updated_at": datetime.now(timezone.utc).isoformat()},
            on_conflict="user_id",
        ).execute()
    return _load(user_id)
