import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os
from routes.account import router as account_router
from routes.billing import router as billing_router
from routes.dashboard import router as dashboard_router
from routes.documents import router as documents_router
from routes.generate import router as generate_router
from routes.public import router as public_router
from routes.settings import router as settings_router
from routes.storage import router as storage_router
from routes.upload import router as upload_router
from routes.usage import router as usage_router
from services.llm_service import get_llm

load_dotenv()

_logger: logging.Logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Validate LLM configuration and initialise shared resources at startup."""
    try:
        app.state.llm = get_llm()
        _logger.info("LLM provider initialised successfully.")
    except Exception as exc:
        _logger.critical("LLM configuration error — server cannot start: %s", exc)
        raise
    yield


app = FastAPI(
    title="Document Generator Agent",
    description="Agentic document generation powered by Grok / LLaMA",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        os.getenv("FRONTEND_URL", ""),
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(generate_router, prefix="/api/generate", tags=["generate"])
app.include_router(upload_router, prefix="/api/upload-reference", tags=["upload"])
app.include_router(usage_router, prefix="/api/usage", tags=["usage"])
app.include_router(documents_router, prefix="/api/documents", tags=["documents"])
app.include_router(storage_router, prefix="/api/storage", tags=["storage"])
app.include_router(dashboard_router, prefix="/api/dashboard", tags=["dashboard"])
app.include_router(settings_router, prefix="/api/settings", tags=["settings"])
app.include_router(account_router, prefix="/api/account", tags=["account"])
app.include_router(billing_router, prefix="/api/billing", tags=["billing"])
app.include_router(public_router, prefix="/api/public", tags=["public"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "document-generator-agent"}
