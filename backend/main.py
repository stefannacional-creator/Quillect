from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from config import settings
from routes.auth import router as auth_router
from routes.dashboard import router as dashboard_router
from routes.documents import router as documents_router
from routes.generate import router as generate_router
from routes.upload import router as upload_router

load_dotenv()

app = FastAPI(
    title="Document Generator Agent",
    description="Agentic document generation powered by Grok / LLaMA",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/api/auth", tags=["auth"])
app.include_router(documents_router, prefix="/api/documents", tags=["documents"])
app.include_router(dashboard_router, prefix="/api/dashboard", tags=["dashboard"])
app.include_router(generate_router, prefix="/api/generate", tags=["generate"])
app.include_router(upload_router, prefix="/api/upload-reference", tags=["upload"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "document-generator-agent"}
