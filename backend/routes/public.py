"""
routes/public.py
----------------
GET /api/public/shares/{token}   the document behind a share link. No sign-in.

The only unauthenticated route that returns a user's content, so it is deliberately small:
one lookup by the hash of the token, one answer for every kind of failure, no caching, no
indexing, and a limit per address.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response

from services import ratelimit, share_service

router: APIRouter = APIRouter()

READS_PER_MINUTE: int = 60
HEADERS = {
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
}


def _client_address(request: Request) -> str:
    # Behind Render's proxy the real address is the first entry of X-Forwarded-For.
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")


@router.get("/shares/{token:path}")  # :path so even a malformed token with a slash gets the same answer
def read_shared_document(token: str, request: Request, response: Response) -> dict:
    for name, value in HEADERS.items():
        response.headers[name] = value
    if not ratelimit.allow("public-share", _client_address(request), READS_PER_MINUTE):
        raise HTTPException(status_code=429, detail="Too many requests.", headers=HEADERS)
    shared = share_service.resolve(token)
    if shared is None:
        # One body for unknown, revoked, expired and malformed links.
        raise HTTPException(status_code=404, detail="This link is not available.", headers=HEADERS)
    return shared
