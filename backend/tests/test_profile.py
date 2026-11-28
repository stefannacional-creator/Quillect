from __future__ import annotations

import os

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-secret-test-secret-test-secret-1234")

from fastapi import FastAPI
from fastapi.testclient import TestClient

from dependencies import CurrentUser, get_current_user
from routes import auth as auth_routes


class FakeTable:
    def __init__(self, store):
        self.store = store
        self._row = None

    def upsert(self, row, on_conflict=None, ignore_duplicates=False):
        self.store["upserts"].append((row, on_conflict, ignore_duplicates))
        self._row = row
        return self

    def select(self, *_):
        return self

    def eq(self, *_):
        return self

    def limit(self, *_):
        return self

    def execute(self):
        class Result:
            data = [self.store["profile"]] if self.store.get("profile") else []

        return Result()


class FakeClient:
    def __init__(self):
        self.store = {"upserts": [], "profile": None}

    def table(self, name):
        assert name == "profiles"
        return FakeTable(self.store)


def make_client(monkeypatch):
    fake = FakeClient()
    monkeypatch.setattr(auth_routes, "get_service_client", lambda: fake)
    app = FastAPI()
    app.include_router(auth_routes.router, prefix="/api/auth")
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id="user-1", email="me@example.com", token="t", claims={}
    )
    return TestClient(app), fake


def test_update_display_name_trims_and_saves_only_that_field(monkeypatch):
    client, fake = make_client(monkeypatch)
    response = client.patch("/api/auth/me", json={"display_name": "  Ada  "})
    assert response.status_code == 200
    row, on_conflict, _ = fake.store["upserts"][0]
    assert row == {"id": "user-1", "display_name": "Ada"}
    assert on_conflict == "id"


def test_blank_or_huge_display_name_is_rejected(monkeypatch):
    client, fake = make_client(monkeypatch)
    assert client.patch("/api/auth/me", json={"display_name": "   "}).status_code == 422
    assert client.patch("/api/auth/me", json={"display_name": "x" * 81}).status_code == 422
    assert fake.store["upserts"] == []


def test_sync_profile_never_overwrites_an_existing_profile(monkeypatch):
    client, fake = make_client(monkeypatch)
    fake.store["profile"] = {"id": "user-1", "display_name": "Chosen name"}
    response = client.post("/api/auth/sync-profile")
    assert response.status_code == 200
    assert response.json()["display_name"] == "Chosen name"
    assert fake.store["upserts"][0][2] is True  # ignore_duplicates
