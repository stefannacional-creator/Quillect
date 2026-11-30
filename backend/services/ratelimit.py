"""A small per-user sliding-window limit for the costly endpoints (rewrite, PDF preview).

shortcut: counts are kept in this process, so with several backend instances the limit is per
instance. Move it to the database or a cache if the backend is scaled out.
"""

from __future__ import annotations

import time

_events: dict[tuple[str, str], list[float]] = {}


def allow(bucket: str, user_id: str, limit: int, window_seconds: float = 60.0) -> bool:
    """Record one use and return True, or return False if `limit` uses already happened in the window."""
    now = time.monotonic()
    key = (bucket, user_id)
    recent = [t for t in _events.get(key, []) if now - t < window_seconds]
    if len(recent) >= limit:
        _events[key] = recent
        return False
    _events[key] = [*recent, now]
    return True


def reset() -> None:
    _events.clear()
