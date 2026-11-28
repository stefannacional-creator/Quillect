from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

DocumentStatus = Literal["draft", "published", "archived"]


def _normalize_tags(value: list[str]) -> list[str]:
    seen: set[str] = set()
    tags: list[str] = []
    for tag in value:
        normalized = tag.strip().lower()
        if normalized and normalized not in seen:
            seen.add(normalized)
            tags.append(normalized)
    return tags


class DocumentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=240)
    content: str = ""
    tags: list[str] = Field(default_factory=list)
    status: DocumentStatus = "draft"

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Title is required.")
        return title

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, value: list[str]) -> list[str]:
        return _normalize_tags(value)


class DocumentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    content: str | None = None
    tags: list[str] | None = None
    status: DocumentStatus | None = None

    @field_validator("title")
    @classmethod
    def optional_title_must_not_be_blank(cls, value: str | None) -> str | None:
        if value is None:
            return value
        title = value.strip()
        if not title:
            raise ValueError("Title cannot be blank.")
        return title

    @field_validator("tags")
    @classmethod
    def optional_normalize_tags(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return value
        return _normalize_tags(value)


class DocumentListResponse(BaseModel):
    items: list[dict]
    total: int
    page: int
    per_page: int
