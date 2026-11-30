"""The shared guard around rendering a PDF: size, template, rate and time limits (QUI-033)."""

from __future__ import annotations

import asyncio

from fastapi import HTTPException, status
from fastapi.concurrency import run_in_threadpool

from services import ratelimit
from services.pdf_service import markdown_to_pdf, template_name

MAX_MARKDOWN_BYTES: int = 200 * 1024
PDFS_PER_MINUTE: int = 10
TIMEOUT_SECONDS: int = 20


def check_template(template: str | None) -> None:
    """A template named by the client must exist: an unknown name is an error, never a silent fallback."""
    try:
        template_name(None, None, template)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


async def render(
    user_id: str,
    markdown: str,
    style: str | None,
    document_type: str | None,
    template: str | None,
    bucket: str = "pdf",
) -> bytes:
    if len(markdown.encode("utf-8")) > MAX_MARKDOWN_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="A document can be at most 200 KB.")
    check_template(template)
    if not ratelimit.allow(bucket, user_id, PDFS_PER_MINUTE):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many PDFs. Wait a minute and try again.")
    try:
        return await asyncio.wait_for(
            run_in_threadpool(markdown_to_pdf, markdown, style, document_type, template), timeout=TIMEOUT_SECONDS
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="Building the PDF took too long.") from exc
