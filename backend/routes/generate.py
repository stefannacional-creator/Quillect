import asyncio
import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field

from middleware.auth import CurrentUser
from services.agent_service import DocumentAgentService
from services import brief_service, estimate_service, job_service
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


class EstimateRequest(BaseModel):
    document_type: str = Field(max_length=100)
    input_chars: int = Field(default=0, ge=0, le=estimate_service.MAX_INPUT_CHARS)


@router.post("/estimate")
async def estimate_tokens(request: EstimateRequest, user: CurrentUser) -> dict:
    """What a run is likely to use, as a range, against what is left of this month's tokens."""
    user_id = str(user.id)
    remaining = int(billing.get_quota(user_id)) - int(billing.get_monthly_usage(user_id))
    return await _blocking(estimate_service.estimate, user_id, request.document_type, request.input_chars, remaining)


@router.get("/brief-schemas")
def brief_schemas() -> dict:
    """The fields each document type asks for. Types not listed use the free-text brief."""
    return {"schemas": brief_service.SCHEMAS, "generic": brief_service.GENERIC_FIELDS}


_DONE = object()
HEARTBEAT_SECONDS: float = 15.0
KEEPALIVE_SECONDS: float = 10.0
JOB_FIELDS: tuple[str, ...] = ("title", "document_type", "topic", "style", "additional_instructions", "reference_content")


class _Run:
    """A generation running in the background. The HTTP response only reads its queue."""

    def __init__(self, job_id: str, user_id: str) -> None:
        self.job_id = job_id
        self.user_id = user_id
        self.queue: asyncio.Queue = asyncio.Queue()
        self.finished: asyncio.Event = asyncio.Event()
        self.task: asyncio.Task | None = None


# shortcut: runs live in this process, so one backend instance is assumed (QUI-035). With more than
# one, a poll could reach a process that does not own the run; add a queue before scaling out.
_RUNS: dict[str, _Run] = {}


async def _blocking(fn, *args, **kwargs):
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, lambda: fn(*args, **kwargs))


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event)}\n\n"


async def _run_job(
    run: _Run,
    service,
    request: GenerateRequest,
    agent_topic: str,
    job: dict,
    resume: dict | None,
) -> None:
    """Write the document, saving progress as it goes, and always settle the job and its usage."""
    user_id, job_id = run.user_id, run.job_id
    saved_id: str | None = None
    save_attempted = False
    status, error = "complete", None
    usage_event: dict | None = None
    last_beat = time.monotonic()

    async def snapshot(force: bool = False) -> None:
        nonlocal last_beat
        builder = getattr(service, "builder", None)
        fields = {"outline": list(builder.outline), "sections": dict(builder.sections)} if builder is not None else {}
        if not force and time.monotonic() - last_beat < HEARTBEAT_SECONDS:
            return
        await _blocking(job_service.heartbeat, user_id, job_id, **fields)
        last_beat = time.monotonic()

    try:
        try:
            async with asyncio.timeout(AGENT_TIMEOUT_SECONDS):
                kwargs = {"resume": resume} if resume else {}
                async for event in service.generate(
                    title=request.title,
                    document_type=request.document_type,
                    topic=agent_topic,
                    style=request.style or "professional",
                    additional_instructions=request.additional_instructions,
                    reference_content=request.reference_content,
                    **kwargs,
                ):
                    kind = event.get("type")
                    if kind == "usage":
                        usage_event = event
                    follow_up: dict | None = None
                    document: str = str(event.get("document") or "")
                    # The agent can emit `complete` twice, so save only once. Save before the
                    # client sees the document: closing the tab right after cannot lose it.
                    if kind == "complete" and document and not save_attempted:
                        save_attempted = True
                        follow_up = await _save_completed_document(request, user_id, document)
                        if follow_up["type"] == "saved":
                            saved_id = str(follow_up["document_id"])
                    await snapshot(force=kind in ("outline_planned", "section_written"))
                    run.queue.put_nowait(event)
                    if follow_up:
                        run.queue.put_nowait(follow_up)
        except asyncio.TimeoutError:
            status, error = "failed", "Generation timed out. Please try again."
            run.queue.put_nowait({"type": "error", "message": error})
        except asyncio.CancelledError:
            status = "canceled"
        except Exception as exc:
            status, error = "failed", str(exc)
            run.queue.put_nowait({"type": "error", "message": error})
    finally:
        try:
            saved_id = await _settle_run(run, service, request, job, status, error, saved_id, usage_event, resume)
        except Exception:
            logger.exception("Could not settle generation job %s", job_id)
        finally:
            run.queue.put_nowait(_DONE)
            run.finished.set()
            _RUNS.pop(job_id, None)


async def _settle_run(
    run: _Run,
    service,
    request: GenerateRequest,
    job: dict,
    status: str,
    error: str | None,
    saved_id: str | None,
    usage_event: dict | None,
    resume: dict | None,
) -> str | None:
    """Keep partial work, record the tokens used exactly once, and close the job."""
    user_id, job_id = run.user_id, run.job_id
    builder = getattr(service, "builder", None)

    # The user paid for the sections already written, so a stopped or failed run keeps them.
    if status in ("failed", "canceled") and not saved_id and builder is not None and builder.sections:
        partial = request.model_copy(update={"title": f"{request.title} (partial)"})
        follow_up = await _save_completed_document(partial, user_id, builder.compile_document())
        run.queue.put_nowait(follow_up)
        if follow_up["type"] == "saved":
            saved_id = str(follow_up["document_id"])

    input_tokens = int(getattr(service, "input_tokens", 0) or 0) or int((usage_event or {}).get("input_tokens", 0))
    output_tokens = int(getattr(service, "output_tokens", 0) or 0) or int((usage_event or {}).get("output_tokens", 0))
    if input_tokens or output_tokens:
        try:
            await _blocking(billing.record_usage, user_id=user_id, input_tokens=input_tokens,
                            output_tokens=output_tokens, document_id=saved_id)
        except Exception:
            logger.exception("Failed to record usage for user %s: input=%d output=%d", user_id, input_tokens, output_tokens)

    fields: dict = {
        "status": status,
        "document_id": saved_id,
        "error": error,
        "input_tokens": int(job.get("input_tokens") or 0) + input_tokens,
        "output_tokens": int(job.get("output_tokens") or 0) + output_tokens,
    }
    if builder is not None:
        fields.update(outline=list(builder.outline), sections=dict(builder.sections))
    await _blocking(job_service.heartbeat, user_id, job_id, **fields)
    return saved_id


def _launch(app, service, request: GenerateRequest, agent_topic: str, job: dict, resume: dict | None) -> _Run:
    run = _Run(str(job["id"]), str(job["user_id"]))
    _RUNS[run.job_id] = run
    run.task = asyncio.create_task(_run_job(run, service, request, agent_topic, job, resume))

    def ended(_task: asyncio.Task) -> None:
        # Normally _run_job settles everything. A run cancelled before it even started never gets
        # there, so make sure nobody waits for it forever.
        run.finished.set()
        run.queue.put_nowait(_DONE)
        _RUNS.pop(run.job_id, None)

    run.task.add_done_callback(ended)
    return run


async def _stream_run(run: _Run):
    """Forward a run's events to the client. If the client leaves, the run carries on without it."""
    yield _sse({"type": "job", "id": run.job_id})
    while True:
        try:
            item = await asyncio.wait_for(run.queue.get(), timeout=KEEPALIVE_SECONDS)
        except asyncio.TimeoutError:
            # A long model call sends nothing. A comment line tells the browser, and any proxy in
            # between, that the stream is alive; the client treats long silence as a dropped connection.
            yield ": keep-alive\n\n"
            continue
        if item is _DONE:
            break
        yield _sse(item)
    yield "data: [DONE]\n\n"


def _sse_response(run: _Run) -> StreamingResponse:
    return StreamingResponse(
        _stream_run(run),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


def _owned_job(user_id: str, job_id: str) -> dict:
    try:
        job = job_service.get_job(user_id, job_id)
    except job_service.JobNotFound as exc:
        raise HTTPException(status_code=404, detail="Job not found.") from exc
    return job_service.settle(job, job_id in _RUNS)


@router.post("/stream")
async def generate_document_stream(
    request: GenerateRequest,
    http_request: Request,
    user: CurrentUser,
):
    """
    SSE endpoint: starts a background run and streams its events.

    The run does not depend on this connection. If the client drops, the document is still
    written and saved, and its progress can be read from GET /jobs/{id}.
    Event shapes:
      {"type": "job",             "id": str}                              (first)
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

    current = job_service.active_job(user_id)
    if current is not None and job_service.settle(current, str(current["id"]) in _RUNS)["status"] == "running":
        return JSONResponse(
            status_code=409,
            content={"detail": "A document is already being written.", "job_id": str(current["id"])},
        )
    job_service.purge_old(user_id)
    stored = {**request.model_dump(include=set(JOB_FIELDS)), "agent_topic": agent_topic}
    job = job_service.create_job(user_id, stored)
    service = DocumentAgentService(llm=http_request.app.state.llm)
    return _sse_response(_launch(http_request.app, service, request, agent_topic, job, None))


@router.get("/jobs/active")
def active_job(user: CurrentUser) -> dict | None:
    """The user's running or interrupted generation, so the page can offer to resume it."""
    job = job_service.active_job(str(user.id))
    if job is None:
        return None
    return job_service.view(job_service.settle(job, str(job["id"]) in _RUNS))


@router.get("/jobs/{job_id}")
def get_job(job_id: uuid.UUID, user: CurrentUser) -> dict:
    return job_service.view(_owned_job(str(user.id), str(job_id)))


@router.post("/jobs/{job_id}/cancel")
async def cancel_job(job_id: uuid.UUID, user: CurrentUser) -> dict:
    """Stop a run. Sections already written are kept as a partial document and the tokens are counted."""
    user_id = str(user.id)
    _owned_job(user_id, str(job_id))
    run = _RUNS.get(str(job_id))
    if run is not None and run.task is not None:
        run.task.cancel()
        try:
            await asyncio.wait_for(run.finished.wait(), timeout=15)
        except asyncio.TimeoutError:
            logger.warning("Job %s did not stop within 15 s", job_id)
    closed = job_service.get_job(user_id, str(job_id))
    if closed["status"] in ("running", "interrupted"):
        # No live run, or one stopped before it could settle itself: close the job.
        closed = {**closed, **job_service.update_job(user_id, str(job_id), status="canceled")}
    return job_service.view(closed)


@router.post("/jobs/{job_id}/resume")
async def resume_job(job_id: uuid.UUID, http_request: Request, user: CurrentUser):
    """Continue an interrupted run: only the sections still missing are written."""
    user_id = str(user.id)
    job = _owned_job(user_id, str(job_id))
    if job["status"] not in ("interrupted", "failed"):
        raise HTTPException(status_code=409, detail="This job cannot be resumed.")
    stored = dict(job["request"])
    if not job.get("outline"):
        raise HTTPException(status_code=409, detail="Nothing was written before the interruption. Start again.")
    billing.check_quota(user_id)
    request = GenerateRequest(**{k: stored.get(k) for k in JOB_FIELDS if stored.get(k) is not None})
    agent_topic = str(stored.get("agent_topic") or request.topic)
    job = {**job, **job_service.update_job(user_id, str(job_id), status="running", error=None, document_id=None,
                                            heartbeat_at=datetime.now(timezone.utc).isoformat())}
    service = DocumentAgentService(llm=http_request.app.state.llm)
    resume = {"outline": job.get("outline") or [], "sections": job.get("sections") or {}}
    return _sse_response(_launch(http_request.app, service, request, agent_topic, job, resume))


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
