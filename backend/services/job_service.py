"""Generation jobs: the record of a document being written (QUI-035).

A job outlives the HTTP request that started it. It holds the request, the outline and every
section finished so far, so a dropped connection or a restart does not lose work, and a stopped
run can be resumed or kept as a partial document.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from services.supabase_client import get_client

TABLE = "generation_jobs"
STALE_AFTER = timedelta(seconds=90)  # no heartbeat for this long: the run is gone
KEEP_FOR = timedelta(days=7)
ACTIVE_WINDOW = timedelta(hours=24)


class JobNotFound(Exception):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _parse(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(str(value).replace("Z", "+00:00"))


def create_job(user_id: str, request: dict[str, Any]) -> dict[str, Any]:
    row = {
        "user_id": user_id,
        "status": "running",
        "request": request,
        "outline": [],
        "sections": {},
        "input_tokens": 0,
        "output_tokens": 0,
        "heartbeat_at": _now().isoformat(),
    }
    return get_client().table(TABLE).insert(row).execute().data[0]


def get_job(user_id: str, job_id: str) -> dict[str, Any]:
    rows = get_client().table(TABLE).select("*").eq("id", job_id).eq("user_id", user_id).execute().data
    if not rows:
        raise JobNotFound(job_id)
    return rows[0]


def update_job(user_id: str, job_id: str, **fields: Any) -> dict[str, Any]:
    rows = get_client().table(TABLE).update(fields).eq("id", job_id).eq("user_id", user_id).execute().data
    return rows[0] if rows else {}


def heartbeat(user_id: str, job_id: str, **fields: Any) -> None:
    update_job(user_id, job_id, heartbeat_at=_now().isoformat(), **fields)


def is_stale(job: dict[str, Any], has_live_run: bool) -> bool:
    """A job still marked running whose process is gone (a restart) or that stopped reporting."""
    if job.get("status") != "running" or has_live_run:
        return False
    beat = _parse(job.get("heartbeat_at")) or _parse(job.get("created_at"))
    return beat is None or _now() - beat > STALE_AFTER


def settle(job: dict[str, Any], has_live_run: bool) -> dict[str, Any]:
    """Return the job, first marking it interrupted if its run is gone."""
    if is_stale(job, has_live_run):
        return {**job, **update_job(job["user_id"], job["id"], status="interrupted", error="The run was interrupted.")} or job
    return job


def active_job(user_id: str) -> dict[str, Any] | None:
    """The newest job that is running or interrupted, if it is recent."""
    since = (_now() - ACTIVE_WINDOW).isoformat()
    rows = (
        get_client().table(TABLE).select("*").eq("user_id", user_id).gte("created_at", since)
        .order("created_at", desc=True).execute().data
    )
    return next((r for r in rows if r.get("status") in ("running", "interrupted")), None)


def purge_old(user_id: str) -> None:
    """Delete this user's jobs older than a week. Done when a new job starts, so no scheduler is needed."""
    cutoff = (_now() - KEEP_FOR).isoformat()
    get_client().table(TABLE).delete().eq("user_id", user_id).lt("created_at", cutoff).execute()


def view(job: dict[str, Any]) -> dict[str, Any]:
    """What the API returns: progress, never the stored request or the written text."""
    sections = job.get("sections") or {}
    return {
        "id": job["id"],
        "status": job["status"],
        "outline": [{"id": s.get("id"), "heading": s.get("heading")} for s in (job.get("outline") or [])],
        "written": [{"id": sid, "heading": sec.get("heading")} for sid, sec in sections.items()],
        "document_id": job.get("document_id"),
        "title": (job.get("request") or {}).get("title"),
        "error": job.get("error"),
        "created_at": job.get("created_at"),
    }
