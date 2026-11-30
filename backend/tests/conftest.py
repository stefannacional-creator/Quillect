"""Shared test setup. Runs before any test module is imported.

The real `supabase` package is replaced by an in-memory fake, so the tests need no network,
no credentials and no heavy dependencies (see scripts/test.sh).
"""

from __future__ import annotations

import importlib.util
import os
import sys
import types
from pathlib import Path

import pytest

from fakes import FakeSupabase

# billing_service and middleware.auth refuse to import without these.
os.environ["SUPABASE_URL"] = "http://supabase.test"
os.environ["SUPABASE_SERVICE_KEY"] = "test-service-key"
os.environ["SUPABASE_STORAGE_BUCKET"] = "documents"

FAKE_DB = FakeSupabase()

_stub = types.ModuleType("supabase")
_stub.Client = FakeSupabase  # type: ignore[attr-defined]
_stub.create_client = lambda *_args, **_kwargs: FAKE_DB  # type: ignore[attr-defined]
sys.modules["supabase"] = _stub

# xhtml2pdf is heavy and needs system libraries; tests only need to know a PDF was requested.
_pdf = types.ModuleType("services.pdf_service")
_pdf.calls = []  # type: ignore[attr-defined]  # (style, document_type) of each request


def _fake_markdown_to_pdf(markdown, style=None, document_type=None, template=None):
    _pdf.calls.append((style, document_type, template))  # type: ignore[attr-defined]
    return b"%PDF-fake:" + markdown.encode("utf-8")


_pdf.markdown_to_pdf = _fake_markdown_to_pdf  # type: ignore[attr-defined]

# The template choice is pure logic, so the fake shares the real implementation of it.
_real_spec = importlib.util.spec_from_file_location(
    "real_pdf_service", Path(__file__).resolve().parents[1] / "services" / "pdf_service.py"
)
_real_pdf = importlib.util.module_from_spec(_real_spec)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
_real_spec.loader.exec_module(_real_pdf)
for _name in ("template_name", "TEMPLATE_INFO", "ATS_DOCUMENT_TYPES"):
    setattr(_pdf, _name, getattr(_real_pdf, _name))
sys.modules["services.pdf_service"] = _pdf

# The agent pulls in langchain; tests that need one replace DocumentAgentService themselves.
_agent = types.ModuleType("services.agent_service")
_agent.DocumentAgentService = object  # type: ignore[attr-defined]
sys.modules["services.agent_service"] = _agent


@pytest.fixture(autouse=True)
def _fresh_rate_limits():
    from services import ratelimit

    ratelimit.reset()


@pytest.fixture
def db() -> FakeSupabase:
    """The shared in-memory database, emptied before every test."""
    FAKE_DB.reset()
    return FAKE_DB


@pytest.fixture
def make_client():
    """Build a test client for a router, signed in as the given user."""
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from middleware.auth import verify_token

    def build(router, prefix: str, user_id: str = "user-a", email: str = "a@example.com"):
        app = FastAPI()
        app.include_router(router, prefix=prefix)
        app.dependency_overrides[verify_token] = lambda: types.SimpleNamespace(
            id=user_id, email=email
        )
        return TestClient(app)

    return build
