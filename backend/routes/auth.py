from __future__ import annotations

from fastapi import APIRouter, Depends

from dependencies import CurrentUser, get_current_user
from models.user import ProfileUpdate
from services.supabase_client import get_service_client

router = APIRouter()


def _profile_payload(current_user: CurrentUser) -> dict:
    metadata = current_user.claims.get("user_metadata") or {}
    if not isinstance(metadata, dict):
        metadata = {}

    display_name = (
        metadata.get("display_name")
        or metadata.get("full_name")
        or metadata.get("name")
        or (current_user.email.split("@")[0] if current_user.email else None)
        or "Quillect User"
    )

    return {
        "id": current_user.id,
        "display_name": display_name,
        "avatar_url": metadata.get("avatar_url"),
    }


def _get_profile(user_id: str) -> dict | None:
    result = (
        get_service_client()
        .table("profiles")
        .select("id,display_name,avatar_url,created_at")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )
    rows = result.data or []
    return rows[0] if rows else None


@router.post("/sync-profile")
async def sync_profile(current_user: CurrentUser = Depends(get_current_user)):
    # Create the profile only if it is missing so a later sign-in never
    # overwrites a display name or avatar the user has since changed.
    payload = _profile_payload(current_user)
    (
        get_service_client()
        .table("profiles")
        .upsert(payload, on_conflict="id", ignore_duplicates=True)
        .execute()
    )
    return _get_profile(current_user.id) or payload


@router.get("/me")
async def me(current_user: CurrentUser = Depends(get_current_user)):
    profile = _get_profile(current_user.id)
    if profile:
        return profile
    return await sync_profile(current_user)


@router.patch("/me")
def update_me(payload: ProfileUpdate, current_user: CurrentUser = Depends(get_current_user)):
    """Change the signed-in user's display name. Creates the profile if it is missing."""
    (
        get_service_client()
        .table("profiles")
        .upsert({"id": current_user.id, "display_name": payload.display_name}, on_conflict="id")
        .execute()
    )
    return _get_profile(current_user.id) or {"id": current_user.id, "display_name": payload.display_name}
