"""Shared test setup. Runs before any test module is imported.

The real `supabase` package is replaced by an in-memory fake, so the tests need no network,
no credentials and no heavy dependencies (see scripts/test.sh).
"""

from __future__ import annotations

import os
import sys
import types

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
