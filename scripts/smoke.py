#!/usr/bin/env python3
"""A quick check that a deployed Quillect is alive and wired together. Standard library only.

    python scripts/smoke.py https://app.example.com [https://api.example.com]

The first address is the website. The second is the backend, if it is reachable directly; without
it the backend is tested through the website's /api proxy. Nothing here signs in or changes data.
Exit status 0 means every check passed.
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request

TIMEOUT = 20


def get(url: str, method: str = "GET") -> tuple[int, dict[str, str], str]:
    request = urllib.request.Request(url, method=method, headers={"User-Agent": "quillect-smoke/1"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            return response.status, {k.lower(): v for k, v in response.headers.items()}, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, {k.lower(): v for k, v in exc.headers.items()}, exc.read().decode("utf-8", "replace")


def run(site: str, backend: str | None) -> int:
    site = site.rstrip("/")
    api = (backend or site).rstrip("/")
    failures = 0

    def check(ok: bool, message: str) -> None:
        nonlocal failures
        print(("PASS " if ok else "FAIL ") + message)
        failures += 0 if ok else 1

    status, _, body = get(f"{site}/")
    check(status == 200 and "Quillect" in body, "the landing page loads")
    for path in ("/login", "/privacy", "/terms"):
        check(get(f"{site}{path}")[0] == 200, f"{path} loads")
    check(get(f"{site}/dashboard")[0] == 200, "the app shell is served (it redirects to sign-in in the browser)")

    status, _, body = get(f"{api}/health" if backend else f"{api}/api/billing/plans")
    check(status == 200, "the backend answers" + ("" if backend else " through the website's /api proxy"))
    try:
        plans = json.loads(get(f"{api}/api/billing/plans")[2])
        check(isinstance(plans, list) and {p["id"] for p in plans} >= {"free", "pro"}, "the plans endpoint lists free and pro")
    except (ValueError, KeyError, TypeError):
        check(False, "the plans endpoint returns plans")

    check(get(f"{api}/api/documents")[0] in (401, 403), "a protected route refuses an anonymous request")
    check(get(f"{api}/api/generate/pdf", "POST")[0] in (401, 403, 405, 422), "the PDF route is not open to anonymous use")

    status, headers, _ = get(f"{api}/api/public/shares/{'A' * 43}")
    check(status == 404 and headers.get("x-robots-tag") == "noindex, nofollow" and headers.get("cache-control") == "private, no-store",
          "an unknown share link is a plain 404 that is not cached or indexed")
    return failures


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    bad = run(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
    print("\nALL PASSED" if not bad else f"\n{bad} FAILED")
    sys.exit(1 if bad else 0)
