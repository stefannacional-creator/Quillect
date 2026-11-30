import json
import asyncio
import logging
import os
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from middleware.auth import CurrentUser
from services.agent_service import DocumentAgentService
from services import brief_service
from services.billing_service import BillingService
from routes import pdf_common
from services import ratelimit
from services.docx_service import markdown_to_docx
from services.pdf_service import TEMPLATE_INFO, template_name
from services.storage_service import StorageQuotaExceeded, save_document

logger: logging.Logger = logging.getLogger(__name__)

router = APIRouter()

AGENT_TIMEOUT_SECONDS: int = int(os.getenv("AGENT_TIMEOUT_SECONDS", "120"))
SAVE_TIMEOUT_SECONDS: int = 15
billing: BillingService = BillingService()


class GenerateRequest(BaseModel):
    title: str
    document_type: str
    topic: str = Field(default="", max_length=10_000)
    style: Optional[str] = "professional"
    additional_instructions: Optional[str] = None
    details: Optional[dict] = None  # structured input for the document type (QUI-032)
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
    style: Optional[str] = None
    document_type: Optional[str] = None
    template: Optional[str] = None


async def _save_completed_document(request: GenerateRequest, user_id: str, content: str) -> dict:
    """Save a finished document and return the SSE event describing the outcome.

    Never raises: a failed save must not hide or fail a document that was generated.
    """
    loop = asyncio.get_running_loop()
    try:
        saved = await asyncio.wait_for(
            loop.run_in_executor(
                None,
                lambda: save_document(
                    title=request.title,
                    document_type=request.document_type,
                    topic=request.topic,
                    style=request.style or "professional",
                    content=content,
                    user_id=user_id,
                ),
            ),
            timeout=SAVE_TIMEOUT_SECONDS,
        )
    except StorageQuotaExceeded as exc:
        logger.info("Storage limit reached for user %s (%s)", user_id, exc.reason)
        return {"type": "save_failed", "reason": "storage_quota", "message": str(exc)}
    except Exception:
        logger.exception("Could not save the generated document for user %s", user_id)
        return {
            "type": "save_failed",
            "reason": "error",
            "message": "The document was generated but could not be saved.",
        }
    return {"type": "saved", "document_id": saved["id"], "title": saved["title"]}


def _prepare_brief(request: GenerateRequest) -> str:
    """Validate the structured details and return the text the agent writes from.

    As a side effect `request.topic` becomes the short summary that is saved with the document,
    so the library list reads well even when the brief came from a form.
    """
    topic: str = request.topic.strip()
    try:
        details = brief_service.validate_details(request.document_type, request.details)
        summary, brief = brief_service.build_brief(request.document_type, details)
    except brief_service.DetailsError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if brief_service.has_schema(request.document_type):
        request.topic = topic or summary
        return f"{brief}\n\nAdditional notes: {topic}" if topic else brief
    if not topic:
        raise HTTPException(status_code=422, detail="Describe what the document should cover.")
    request.topic = topic
    return f"{topic}\n\n{brief}" if brief else topic


@router.get("/brief-schemas")
def brief_schemas() -> dict:
    """The fields each document type asks for. Types not listed use the free-text brief."""
    return {"schemas": brief_service.SCHEMAS, "generic": brief_service.GENERIC_FIELDS}


@router.post("/stream")
async def generate_document_stream(
    request: GenerateRequest,
    http_request: Request,
    user: CurrentUser,
):
    """
    SSE endpoint — streams agent events as the document is built.
    Event shapes:
      {"type": "tool_call",       "name": str, "args": dict}
      {"type": "outline_planned", "sections": list}
      {"type": "section_written", "section_id": str, "heading": str}
      {"type": "tool_result",     "name": str, "result": str}
      {"type": "complete",        "document": str}
      {"type": "saved",           "document_id": str, "title": str}      (after complete)
      {"type": "save_failed",     "reason": "error" | "storage_quota", "message": str}  (after complete)
      {"type": "usage",          "input_tokens": int, "output_tokens": int, "total_tokens": int}
      {"type": "error",           "message": str}
    """
    user_id: str = str(user.id)

    agent_topic: str = _prepare_brief(request)

    # Reject if the user has exhausted their monthly quota
    billing.check_quota(user_id)

    service: DocumentAgentService = DocumentAgentService(
        llm=http_request.app.state.llm
    )
    usage_snapshot: list[dict] = list()

    async def event_stream():
        saved_document_id: str | None = None
        save_attempted: bool = False
        try:
            async with asyncio.timeout(AGENT_TIMEOUT_SECONDS):
                async for event in service.generate(
                    title=request.title,
                    document_type=request.document_type,
                    topic=agent_topic,
                    style=request.style or "professional",
                    additional_instructions=request.additional_instructions,
                    reference_content=request.reference_content,
                ):
                    if event.get("type") == "usage":
                        usage_snapshot.append(event)

                    follow_up: dict | None = None
                    document: str = str(event.get("document") or "")
                    # The agent can emit `complete` twice, so save only once. Save before the
                    # client sees the document: closing the tab right after cannot lose it.
                    if event.get("type") == "complete" and document and not save_attempted:
                        save_attempted = True
                        follow_up = await _save_completed_document(request, user_id, document)
                        if follow_up["type"] == "saved":
                            saved_document_id = str(follow_up["document_id"])

                    yield f"data: {json.dumps(event)}\n\n"
                    if follow_up:
                        yield f"data: {json.dumps(follow_up)}\n\n"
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
                            document_id=saved_document_id,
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
    user: CurrentUser,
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
    except StorageQuotaExceeded as exc:
        raise HTTPException(status_code=402, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Could not save a document for user %s", user.id)
        raise HTTPException(status_code=500, detail="Could not save the document.") from exc


@router.get("/pdf-templates")
def pdf_templates(style: str | None = None, document_type: str | None = None) -> dict:
    """The PDF templates, and which one a document of this style and type gets by default."""
    return {"templates": list(TEMPLATE_INFO), "default": template_name(style, document_type)}


@router.post("/docx")
async def download_docx(request: PdfRequest, user: CurrentUser):
    """Convert generated Markdown to a Word file."""
    if len(request.markdown.encode("utf-8")) > pdf_common.MAX_MARKDOWN_BYTES:
        raise HTTPException(status_code=413, detail="A document can be at most 200 KB.")
    if not ratelimit.allow("docx", str(user.id), pdf_common.PDFS_PER_MINUTE):
        raise HTTPException(status_code=429, detail="Too many downloads. Wait a minute and try again.")
    body = markdown_to_docx(request.markdown, request.style, request.document_type)
    safe_name = "".join(c for c in request.filename if c.isalnum() or c in " -_") or "document"
    return Response(
        content=body,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.docx"'},
    )


@router.post("/pdf")
async def download_pdf(request: PdfRequest, user: CurrentUser):
    """Convert generated Markdown to a styled PDF and return it as a download."""
    pdf_bytes = await pdf_common.render(
        str(user.id), request.markdown, request.style, request.document_type, request.template, bucket="pdf-generate"
    )
    safe_name = "".join(c for c in request.filename if c.isalnum() or c in " -_") or "document"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}.pdf"',
        },
    )
