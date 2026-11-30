#!/usr/bin/env python3
"""Apply pending SQL files from supabase/migrations/ to the Supabase project (QUI-014).

    SUPABASE_PROJECT_REF=... SUPABASE_ACCESS_TOKEN=... python scripts/apply_migrations.py

Files are applied in filename order (0001_init.sql, 0002_plans.sql, ...). The applied names are
recorded in the `schema_migrations` table, so each file runs once. Every migration must also be
safe to run again, so a run that dies halfway is finished by simply running this again.

Each file is sent as ONE multi-statement query together with its bookkeeping insert, which
PostgreSQL runs as a single transaction. Do not put begin/commit in a migration file.

Standard library only: it runs in CI with nothing installed.
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.request
from collections.abc import Callable
from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "supabase" / "migrations"
API_URL = "https://api.supabase.com/v1/projects/{ref}/database/query"
FILE_PATTERN = re.compile(r"^\d{4}_[a-z0-9_]+\.sql$")

ENSURE_TABLE = (
    "create table if not exists schema_migrations ("
    "version text primary key, applied_at timestamptz not null default now());"
)

Query = Callable[[str], list[dict]]


class MigrationError(RuntimeError):
    """A migration could not be applied."""


def pending_files(names: list[str], applied: set[str]) -> list[str]:
    """Return the migration files still to run, in order. Rejects badly named files."""
    bad = [n for n in names if not FILE_PATTERN.match(n)]
    if bad:
        raise MigrationError(f"Migration files must be named NNNN_name.sql: {', '.join(bad)}")
    return [n for n in sorted(names) if n not in applied]


def apply_pending(query: Query, directory: Path = MIGRATIONS_DIR) -> list[str]:
    """Run every migration that is not recorded yet. Returns the names applied this run."""
    query(ENSURE_TABLE)
    applied = {str(row["version"]) for row in query("select version from schema_migrations;")}
    names = [p.name for p in directory.glob("*.sql")]

    done: list[str] = []
    for name in pending_files(names, applied):
        sql = (directory / name).read_text(encoding="utf-8")
        # `name` matched FILE_PATTERN, so it is safe to inline as a string literal.
        query(f"{sql}\n;\ninsert into schema_migrations (version) values ('{name}');")
        done.append(name)
        print(f"applied {name}")
    return done


def management_api_query(project_ref: str, token: str) -> Query:
    """Build a query function that calls the Supabase Management API."""

    def run(sql: str) -> list[dict]:
        request = urllib.request.Request(
            API_URL.format(ref=project_ref),
            data=json.dumps({"query": sql}).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "User-Agent": "quillect-migrations/1",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                body = response.read().decode("utf-8") or "[]"
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise MigrationError(f"Supabase API returned HTTP {exc.code}: {detail}") from exc
        data = json.loads(body)
        return data if isinstance(data, list) else []

    return run


def main() -> int:
    project_ref = os.environ.get("SUPABASE_PROJECT_REF", "")
    token = os.environ.get("SUPABASE_ACCESS_TOKEN", "")
    if not project_ref or not token:
        print("SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN must be set.", file=sys.stderr)
        return 2
    try:
        done = apply_pending(management_api_query(project_ref, token))
    except MigrationError as exc:
        print(f"Migration failed: {exc}", file=sys.stderr)
        return 1
    print(f"{len(done)} migration(s) applied." if done else "Database is up to date.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
