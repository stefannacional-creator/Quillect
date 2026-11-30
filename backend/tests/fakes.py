"""In-memory stand-in for the Supabase client, covering only what the backend calls.

The query builder really applies its filters, so a test fails when the code forgets a
`.eq("user_id", ...)`. That is what the "user B cannot see user A's data" tests rely on.
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

TABLES_WITH_ID = {"documents", "usage_logs", "document_versions", "generation_jobs", "document_shares"}


class Result:
    """Mimics the response object of postgrest: only `.data` is used."""

    def __init__(self, data: list[dict]) -> None:
        self.data = data


def _like_to_regex(pattern: str) -> re.Pattern[str]:
    """Translate a SQL LIKE pattern (backslash escapes, % and _) to a regex."""
    out: list[str] = []
    i = 0
    while i < len(pattern):
        ch = pattern[i]
        if ch == "\\" and i + 1 < len(pattern):
            out.append(re.escape(pattern[i + 1]))
            i += 2
            continue
        out.append(".*" if ch == "%" else "." if ch == "_" else re.escape(ch))
        i += 1
    return re.compile("".join(out), re.IGNORECASE | re.DOTALL)


class FakeTable:
    """One use of the query builder: build it, call execute()."""

    def __init__(self, db: "FakeSupabase", name: str) -> None:
        self._db = db
        self._name = name
        # views are computed on every use; tables live in db.tables
        self._store = db.views[name](db) if name in db.views else db.tables.setdefault(name, [])
        self._op = "select"
        self._payload: Any = None
        self._filters: list[Callable[[dict], bool]] = []
        self._orders: list[tuple[str, bool]] = []
        self._limit: int | None = None
        self._range: tuple[int, int] | None = None
        self._on_conflict: str | None = None
        self._ignore_duplicates = False

    # --- operations ---

    def select(self, *_args: Any, **_kwargs: Any) -> "FakeTable":
        self._op = "select"
        return self

    def insert(self, row: dict) -> "FakeTable":
        self._op, self._payload = "insert", row
        return self

    def upsert(
        self, row: dict, on_conflict: str | None = None, ignore_duplicates: bool = False
    ) -> "FakeTable":
        self._op, self._payload = "upsert", row
        self._on_conflict, self._ignore_duplicates = on_conflict, ignore_duplicates
        return self

    def update(self, values: dict) -> "FakeTable":
        self._op, self._payload = "update", values
        return self

    def delete(self) -> "FakeTable":
        self._op = "delete"
        return self

    # --- filters ---

    def eq(self, column: str, value: Any) -> "FakeTable":
        self._filters.append(lambda r: r.get(column) == value)
        return self

    def gte(self, column: str, value: Any) -> "FakeTable":
        self._filters.append(lambda r: r.get(column) is not None and r.get(column) >= value)
        return self

    def lt(self, column: str, value: Any) -> "FakeTable":
        self._filters.append(lambda r: r.get(column) is not None and r.get(column) < value)
        return self

    def in_(self, column: str, values: list) -> "FakeTable":
        self._filters.append(lambda r: r.get(column) in values)
        return self

    def contains(self, column: str, values: list) -> "FakeTable":
        """PostgREST `cs` on an array column: the row's array holds every given value."""
        self._filters.append(lambda r: all(v in (r.get(column) or []) for v in values))
        return self

    def ilike(self, column: str, pattern: str) -> "FakeTable":
        regex = _like_to_regex(pattern)
        self._filters.append(lambda r: bool(regex.fullmatch(str(r.get(column, "")))))
        return self

    def is_(self, column: str, value: str) -> "FakeTable":
        """PostgREST `is`: only the 'null' form is supported."""
        assert value == "null"
        self._filters.append(lambda r: r.get(column) is None)
        return self

    def order(self, column: str, desc: bool = False) -> "FakeTable":
        self._orders.append((column, desc))
        return self

    def range(self, start: int, end: int) -> "FakeTable":
        """Rows start..end inclusive, after ordering (PostgREST offset paging)."""
        self._range = (start, end)
        return self

    def limit(self, count: int) -> "FakeTable":
        self._limit = count
        return self

    # --- run ---

    def execute(self) -> Result:
        if self._name in self._db.fail_tables:
            raise RuntimeError(f"simulated database failure on {self._name}")
        matched = [r for r in self._store if all(f(r) for f in self._filters)]

        if self._op == "select":
            for column, desc in reversed(self._orders):  # stable sorts: last key first
                matched.sort(key=lambda r: (r.get(column) is None, r.get(column)), reverse=desc)
            if self._range is not None:
                matched = matched[self._range[0] : self._range[1] + 1]
            if self._limit is not None:
                matched = matched[: self._limit]
            return Result([dict(r) for r in matched])

        if self._op == "insert":
            return Result([self._insert(self._payload)])

        if self._op == "upsert":
            key = self._on_conflict
            existing = [r for r in self._store if key and r.get(key) == self._payload.get(key)]
            if existing and self._ignore_duplicates:
                return Result([])
            if existing:
                existing[0].update(self._payload)
                return Result([dict(existing[0])])
            return Result([self._insert(self._payload)])

        if self._op == "update":
            for row in matched:
                row.update(self._payload)
            return Result([dict(r) for r in matched])

        if self._op == "delete":
            for row in matched:
                self._store.remove(row)
            return Result([dict(r) for r in matched])

        raise AssertionError(f"unsupported operation {self._op}")

    def _insert(self, payload: dict) -> dict:
        row = dict(payload)
        if self._name in TABLES_WITH_ID:
            row.setdefault("id", str(uuid.uuid4()))
        row.setdefault("created_at", datetime.now(timezone.utc).isoformat())
        if self._name == "documents":  # the column defaults of 0008_document_versions.sql
            row.setdefault("version", 1)
            row.setdefault("version_source", "generated")
            row.setdefault("updated_at", row["created_at"])
        self._store.append(row)
        return dict(row)


class FakeBucket:
    """Storage bucket kept in a dict. Add a method name to `fail` to make it raise."""

    def __init__(self, objects: dict[str, bytes], fail: set[str]) -> None:
        self.objects = objects
        self.fail = fail

    def _check(self, method: str) -> None:
        if method in self.fail:
            raise RuntimeError(f"simulated storage failure in {method}")

    def upload(self, path: str, file: bytes, file_options: dict | None = None) -> None:
        self._check("upload")
        if path in self.objects and str((file_options or {}).get("upsert", "")).lower() != "true":
            raise RuntimeError("The resource already exists")
        self.objects[path] = bytes(file)

    def download(self, path: str) -> bytes:
        self._check("download")
        if path not in self.objects:
            raise RuntimeError("Object not found")
        return self.objects[path]

    def remove(self, paths: list[str]) -> list[dict]:
        self._check("remove")
        for path in paths:
            self.objects.pop(path, None)
        return [{"name": p} for p in paths]

    def move(self, source: str, destination: str) -> None:
        self._check("move")
        self.objects[destination] = self.objects.pop(source)

    def list(self, path: str = "", options: dict | None = None) -> list[dict]:
        self._check("list")
        prefix = path.rstrip("/") + "/" if path else ""
        names = [
            {"name": name[len(prefix):]}
            for name in sorted(self.objects)
            if name.startswith(prefix) and "/" not in name[len(prefix):]
        ]
        options = options or {}
        offset = int(options.get("offset", 0))
        return names[offset : offset + int(options.get("limit", 100))]


class FakeStorage:
    def __init__(self) -> None:
        self.buckets: dict[str, dict[str, bytes]] = {}
        self.fail: set[str] = set()

    def from_(self, bucket: str) -> FakeBucket:
        return FakeBucket(self.buckets.setdefault(bucket, {}), self.fail)


def _storage_usage_view(db: "FakeSupabase") -> list[dict]:
    """user_storage_usage from 0004_storage_usage.sql."""
    totals: dict[str, dict] = {}
    for doc in db.tables.get("documents", []):
        if doc.get("user_id"):
            t = totals.setdefault(doc["user_id"], {"user_id": doc["user_id"],
                                                   "document_count": 0, "used_bytes": 0})
            t["document_count"] += 1
            t["used_bytes"] += int(doc.get("file_size") or 0)
    return list(totals.values())


def _daily_usage_view(db: "FakeSupabase") -> list[dict]:
    """user_daily_usage from 0005_usage_daily.sql (days are the UTC date of created_at)."""
    days: dict[tuple[str, str], dict] = {}
    for row in db.tables.get("usage_logs", []):
        if not row.get("user_id"):
            continue
        day = str(row["created_at"])[:10]
        d = days.setdefault((row["user_id"], day), {"user_id": row["user_id"], "day": day,
                                                    "total_tokens": 0, "estimated_cost_usd": 0.0,
                                                    "generations": 0})
        d["total_tokens"] += int(row.get("total_tokens") or 0)
        d["estimated_cost_usd"] += float(row.get("estimated_cost_usd") or 0)
        d["generations"] += 1
    return list(days.values())


class FakeAuthAdmin:
    def __init__(self) -> None:
        self.deleted: list[str] = []
        self.fail = False

    def delete_user(self, user_id: str) -> None:
        if self.fail:
            raise RuntimeError("simulated auth failure")
        self.deleted.append(user_id)


class FakeAuth:
    def __init__(self) -> None:
        self.admin = FakeAuthAdmin()


class FakeSupabase:
    """Quacks like supabase.Client for table queries and storage."""

    def __init__(self) -> None:
        self.auth = FakeAuth()
        self.queries: list[str] = []  # table names, one entry per query started
        self.views = {"user_storage_usage": _storage_usage_view,
                      "user_daily_usage": _daily_usage_view}
        self.tables: dict[str, list[dict]] = {}
        self.fail_tables: set[str] = set()
        self.storage = FakeStorage()

    def table(self, name: str) -> FakeTable:
        self.queries.append(name)
        return FakeTable(self, name)

    def reset(self) -> None:
        self.auth = FakeAuth()
        self.queries.clear()
        self.tables.clear()
        self.fail_tables.clear()
        self.storage.buckets.clear()
        self.storage.fail.clear()

    # --- test helpers ---

    def seed(self, table: str, *rows: dict) -> None:
        for row in rows:
            self.table(table).insert(row).execute()
