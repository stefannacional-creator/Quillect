import json
import asyncio
import logging
import os
from typing import Any, Optional

logger: logging.Logger = logging.getLogger(__name__)

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel

from middleware.auth import CurrentUser, verify_token
from services.agent_service import DocumentAgentService
from services.billing_service import BillingService
from services.pdf_service import markdown_to_pdf
from services.storage_service import save_document

router = APIRouter()

AGENT_TIMEOUT_SECONDS: int = int(os.getenv("AGENT_TIMEOUT_SECONDS", "120"))
billing: BillingService = BillingService()


class GenerateRequest(BaseModel):
    title: str
    document_type: str
    topic: str
    style: Optional[str] = "professional"
    additional_instructions: Optional[str] = None
    reference_content: Optional[str] = None  # extracted text from uploaded file


class SaveRequest(BaseModel):
    title: str
    document_type: str
    topic: str
    style: Optional[str] = "professional"
    content: str
    # user_id is NOT accepted from the client — it is injected from the verified JWT


class PdfRequest(BaseModel):
    markdown: str
    filename: Optional[str] = "document"


@router.post("/stream")
async def generate_document_stream(
    request: GenerateRequest,
    http_request: Request,
    user: CurrentUser = Depends(verify_token),
):
    """
    SSE endpoint — streams agent events as the document is built.
    Event shapes:
      {"type": "tool_call",       "name": str, "args": dict}
      {"type": "outline_planned", "sections": list}
      {"type": "section_written", "section_id": str, "heading": str}
      {"type": "tool_result",     "name": str, "result": str}
      {"type": "complete",        "document": str}
      {"type": "usage",           "input_tokens": int, "output_tokens": int, "total_tokens": int}
      {"type": "error",           "message": str}
    """
    user_id: str = str(user.id)

    # Reject if the user has exhausted their monthly quota
    billing.check_quota(user_id)

    service: DocumentAgentService = DocumentAgentService(
        llm=http_request.app.state.llm
    )
    usage_snapshot: list[dict] = list()

    async def event_stream():
        try:
            async with asyncio.timeout(AGENT_TIMEOUT_SECONDS):
                async for event in service.generate(
                    title=request.title,
                    document_type=request.document_type,
                    topic=request.topic,
                    style=request.style or "professional",
                    additional_instructions=request.additional_instructions,
                    reference_content=request.reference_content,
                ):
                    if event.get("type") == "usage":
                        usage_snapshot.append(event)
                    yield f"data: {json.dumps(event)}\n\n"
        except asyncio.TimeoutError:
            yield f"data: {json.dumps({'type': 'error', 'message': 'Generation timed out. Please try again.'})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'error', 'message': str(exc)})}\n\n"
        finally:
            yield "data: [DONE]\n\n"
            # Persist token usage after stream completes
            if usage_snapshot:
                ev: dict = usage_snapshot[0]
                try:
                    loop = asyncio.get_event_loop()
                    await loop.run_in_executor(
                        None,
                        lambda: billing.record_usage(
                            user_id=user_id,
                            input_tokens=int(ev.get("input_tokens", 0)),
                            output_tokens=int(ev.get("output_tokens", 0)),
                        ),
                    )
                except Exception:
                    logger.exception(
                        "Failed to record usage for user %s: input=%d output=%d",
                        user_id,
                        int(ev.get("input_tokens", 0)),
                        int(ev.get("output_tokens", 0)),
                    )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@router.post("/save")
def save_document_endpoint(
    request: SaveRequest,
    user: CurrentUser = Depends(verify_token),
):
    """Save generated markdown to Supabase Storage and record metadata in the DB."""
    try:
        verified_user_id: str = str(user.id)
        record = save_document(
            title=request.title,
            document_type=request.document_type,
            topic=request.topic,
            style=request.style or "professional",
            content=request.content,
            user_id=verified_user_id,
        )
        return record
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.post("/pdf")
def download_pdf(request: PdfRequest):
    """Convert generated Markdown to a styled PDF and return it as a download."""
    pdf_bytes = markdown_to_pdf(request.markdown)
    safe_name = "".join(c for c in request.filename if c.isalnum() or c in " -_") or "document"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}.pdf"',
        },
    )
