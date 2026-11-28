from __future__ import annotations

from pydantic import BaseModel, Field, field_validator


class ProfileResponse(BaseModel):
    id: str
    display_name: str | None = None
    avatar_url: str | None = None
    created_at: str | None = None


class ProfileUpdate(BaseModel):
    display_name: str = Field(min_length=1, max_length=80)

    @field_validator("display_name")
    @classmethod
    def _not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Display name can't be blank.")
        return value
