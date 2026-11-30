"""
services/account_service.py
---------------------------
Everything a user can take with them (export) and everything that has to go when they leave
(deletion). Every query is filtered by the user's id: the service-role key bypasses RLS.
"""

from __future__ import annotations

import csv
import io
import json
import logging
import re
import tempfile
import zipfile
from typing import Any, Callable

from services import storage_service, stripe_service
from services.storage_service import BUCKET_NAME, StorageError
from services.stripe_service import BillingNotConfigured
from services.supabase_client import get_client

logger: logging.Logger = logging.getLogger(__name__)

_PAGE: int = 1000  # PostgREST returns at most this many rows per request
_USAGE_COLUMNS: tuple[str, ...] = (
    "created_at",
    "document_id",
    "provider",
    "model",
    "input_tokens",
    "output_tokens",
    "total_tokens",
    "estimated_cost_usd",
)


class AccountDeletionBlocked(Exception):
    """The account cannot be deleted yet (for example, an active subscription)."""


class AccountDeletionError(Exception):
    """A deletion step failed. Safe to run again: every step can be repeated."""


def _fetch_all(build: Callable[[], Any]) -> list[dict]:
    """Read every row of a query in pages. `build` must return a fresh, ordered query."""
    rows: list[dict] = []
    start = 0
    while True:
        chunk = build().range(start, start + _PAGE - 1).execute().data or []
        rows.extend(chunk)
        if len(chunk) < _PAGE:
            return rows
        start += _PAGE


def _documents(user_id: str) -> list[dict]:
    return _fetch_all(
        lambda: get_client()
        .table("documents")
        .select("*")
        .eq("user_id", user_id)
        .order("created_at")
        .order("id")
    )


def _file_name(title: str, document_id: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9]+", "-", title).strip("-")[:50] or "document"
    return f"documents/{slug}-{document_id[:8]}.md"


def build_export(user_id: str, email: str, created_at: str | None) -> tempfile.SpooledTemporaryFile:
    """A zip of the user's profile, settings, usage and documents, rewound and ready to read.

    Held in a spooled temp file (memory up to 20 MB, then disk), not built in memory.
    """
    client = get_client()
    spool = tempfile.SpooledTemporaryFile(max_size=20 * 1024 * 1024)
    try:
        settings = (
            client.table("user_settings").select("*").eq("user_id", user_id).limit(1).execute().data
            or [{}]
        )[0]
        settings = {k: v for k, v in settings.items() if k != "user_id"}
        usage = _fetch_all(
            lambda: client.table("usage_logs")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at")
            .order("id")
        )

        index: list[dict] = []
        skipped: list[str] = []
        with zipfile.ZipFile(spool, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(
                "profile.json",
                json.dumps({"id": user_id, "email": email, "created_at": created_at}, indent=2),
            )
            archive.writestr("settings.json", json.dumps(settings, indent=2))

            table = io.StringIO()
            writer = csv.DictWriter(table, fieldnames=_USAGE_COLUMNS, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(usage)
            archive.writestr("usage.csv", table.getvalue())

            for row in _documents(user_id):
                name = _file_name(row["title"], row["id"])
                try:
                    archive.writestr(name, storage_service.read_content(row))
                except StorageError:
                    skipped.append(f'{row["title"]} ({row["id"]})')
                    continue
                index.append(
                    {
                        "file": name,
                        **{
                            k: row.get(k)
                            for k in ("title", "document_type", "topic", "style", "created_at")
                        },
                    }
                )
            archive.writestr("documents/index.json", json.dumps(index, indent=2))
            if skipped:
                archive.writestr(
                    "not-exported.txt",
                    "These documents could not be read from storage:\n" + "\n".join(skipped),
                )
    except Exception:
        spool.close()
        raise
    spool.seek(0)
    return spool


def _remove_all_objects(user_id: str) -> None:
    """Delete every stored file: the ones the database knows about and any stray ones in the folder."""
    bucket = get_client().storage.from_(BUCKET_NAME)
    paths = {storage_service.object_path(row) for row in _documents(user_id)}

    offset = 0
    while True:
        names = bucket.list(user_id, {"limit": 100, "offset": offset}) or []
        paths.update(f"{user_id}/{item['name']}" for item in names if item.get("name"))
        if len(names) < 100:
            break
        offset += 100

    ordered = sorted(paths)
    for start in range(0, len(ordered), 100):
        bucket.remove(ordered[start : start + 100])


def delete_account(user_id: str) -> None:
    """Remove the user's files, rows and login. Safe to run again after a failure.

    Files go first and the login last, so a failure never leaves someone who is gone but whose
    data (or subscription) is still around.
    """
    client = get_client()
    plan = (
        client.table("user_plans")
        .select("stripe_subscription_id")
        .eq("user_id", user_id)
        .limit(1)
        .execute()
        .data
        or [{}]
    )[0]
    subscription_id = plan.get("stripe_subscription_id")
    if subscription_id:
        # Cancel first: nobody should be billed for an account that no longer exists.
        try:
            stripe_service.cancel_subscription(str(subscription_id))
        except BillingNotConfigured as exc:
            logger.error("Cannot cancel the subscription of user %s: %s", user_id, exc)
            raise AccountDeletionBlocked(
                "Your subscription cannot be cancelled right now, so the account cannot be deleted. "
                "Please contact support."
            ) from exc
        except Exception as exc:
            logger.exception("Could not cancel the subscription of user %s", user_id)
            raise AccountDeletionError("Could not cancel your subscription.") from exc

    try:
        _remove_all_objects(user_id)
        for table in ("documents", "usage_logs", "user_settings", "user_plans"):
            client.table(table).delete().eq("user_id", user_id).execute()
        client.auth.admin.delete_user(user_id)
    except Exception as exc:
        logger.exception("Account deletion failed for user %s", user_id)
        raise AccountDeletionError("Could not finish deleting the account.") from exc
