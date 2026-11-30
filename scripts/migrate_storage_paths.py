#!/usr/bin/env python3
"""One-off: move documents saved before QUI-017 into their owner's folder.

Old objects sit at the bucket root as `{file_name}`. New ones live at
`{user_id}/{file_name}` and the path is stored in `documents.storage_path`.

    SUPABASE_URL=... SUPABASE_SERVICE_KEY=... SUPABASE_STORAGE_BUCKET=documents \\
        uv run --with supabase python scripts/migrate_storage_paths.py            # dry run
        uv run --with supabase python scripts/migrate_storage_paths.py --apply    # do it

Rows with no owner (the user was deleted) cannot be given a folder. They are reported, and
removed only if you also pass --delete-orphans. Safe to run again: rows that already have a
storage_path are skipped.
"""

from __future__ import annotations

import argparse
import os
import sys
from typing import Any


def migrate(
    client: Any, bucket: str, apply: bool = False, delete_orphans: bool = False
) -> dict[str, int]:
    """Move every row without a storage_path. Returns counts: moved, orphans, failed."""
    rows = (
        client.table("documents")
        .select("id, user_id, file_name")
        .is_("storage_path", "null")
        .execute()
        .data
        or []
    )
    counts = {"moved": 0, "orphans": 0, "failed": 0}
    storage = client.storage.from_(bucket)

    for row in rows:
        name, owner = row["file_name"], row["user_id"]
        if not owner:
            counts["orphans"] += 1
            print(f"orphan (no owner): {name}" + (" -> deleting" if delete_orphans else ""))
            if apply and delete_orphans:
                storage.remove([name])
                client.table("documents").delete().eq("id", row["id"]).execute()
            continue

        target = f"{owner}/{name}"
        print(f"{'move' if apply else 'would move'}: {name} -> {target}")
        if not apply:
            counts["moved"] += 1
            continue
        try:
            storage.move(name, target)
            client.table("documents").update({"storage_path": target}).eq("id", row["id"]).execute()
            counts["moved"] += 1
        except Exception as exc:  # keep going; the row stays readable at the old path
            counts["failed"] += 1
            print(f"FAILED {name}: {exc}", file=sys.stderr)
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--apply", action="store_true", help="actually move (default: dry run)")
    parser.add_argument("--delete-orphans", action="store_true", help="delete rows with no owner")
    args = parser.parse_args()

    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not key:
        print("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set.", file=sys.stderr)
        return 2
    from supabase import create_client  # imported here so the module loads without the package

    bucket = os.environ.get("SUPABASE_STORAGE_BUCKET", "documents")
    counts = migrate(create_client(url, key), bucket, args.apply, args.delete_orphans)
    print(counts, "(dry run, nothing changed)" if not args.apply else "")
    return 1 if counts["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
