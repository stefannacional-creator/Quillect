from __future__ import annotations

import os
from functools import lru_cache

from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()


class Settings(BaseModel):
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    supabase_jwt_secret: str
    supabase_storage_bucket: str = "documents"
    cors_origins: list[str] = ["http://localhost:3000"]


def _csv(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    cors = _csv(os.getenv("CORS_ORIGINS", ""))
    frontend_url = os.getenv("FRONTEND_URL", "").strip()
    if frontend_url:
        cors.append(frontend_url)
    if "http://localhost:3000" not in cors:
        cors.insert(0, "http://localhost:3000")

    return Settings(
        supabase_url=os.getenv("SUPABASE_URL", ""),
        supabase_anon_key=os.getenv("SUPABASE_ANON_KEY", ""),
        supabase_service_role_key=(
            os.getenv("SUPABASE_SERVICE_ROLE_KEY")
            or os.getenv("SUPABASE_SERVICE_KEY", "")
        ),
        supabase_jwt_secret=os.getenv("SUPABASE_JWT_SECRET", ""),
        supabase_storage_bucket=os.getenv("SUPABASE_STORAGE_BUCKET", "documents"),
        cors_origins=cors,
    )


settings = get_settings()
