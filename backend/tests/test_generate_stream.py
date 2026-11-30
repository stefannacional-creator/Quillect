"""POST /api/generate/stream: auto-save of the finished document (QUI-018)."""

import asyncio
import json

import pytest

from routes import generate
from services import storage_service

USER = "aaaaaaaa-0000-0000-0000-00000000000a"
BODY = {"title": "Q3 report", "document_type": "Business Report", "topic": "Results",
        "style": "professional"}
COMPLETE = {"type": "complete", "document": "# Q3\n\nBody"}
USAGE = {"type": "usage", "input_tokens": 100, "output_tokens": 50, "total_tokens": 150}


class ScriptedAgent:
    """Plays back a list of events. An Exception in the list is raised; ("sleep", s) waits."""

    def __init__(self, events, probe=None):
        self.events, self.probe = events, probe

    async def generate(self, **_kwargs):
        for event in self.events:
            if isinstance(event, Exception):
                raise event
            if isinstance(event, tuple):
                await asyncio.sleep(event[1])
                continue
            yield event
            # Runs once the route has handed this event to the client and asked for the next.
            if self.probe and event["type"] == "complete":
                self.probe()


@pytest.fixture
def stream(make_client, monkeypatch):
    def run(events, probe=None):
        monkeypatch.setattr(generate, "DocumentAgentService",
                            lambda llm: ScriptedAgent(events, probe))
        client = make_client(generate.router, "/api/generate", user_id=USER)
        client.app.state.llm = object()
        res = client.post("/api/generate/stream", json=BODY)
        assert res.status_code == 200
        out = []
        for block in res.text.split("\n\n"):
            if block.startswith("data: "):
                payload = block[len("data: "):]
                out.append(payload if payload == "[DONE]" else json.loads(payload))
        # The first event names the job (QUI-035); most tests are about the events after it.
        assert out[0]["type"] == "job"
        run.job_id = out[0]["id"]
        return out[1:]

    return run


def types(events):
    return [e if isinstance(e, str) else e["type"] for e in events]


def test_a_finished_document_is_saved_and_announced(db, stream):
    events = stream([{"type": "tool_call", "name": "x", "args": {}}, COMPLETE, USAGE])
    assert types(events) == ["tool_call", "complete", "saved", "usage", "[DONE]"]

    saved = events[2]
    assert saved["title"] == "Q3 report"
    [row] = db.tables["documents"]
    assert row["id"] == saved["document_id"] and row["user_id"] == USER
    assert db.storage.buckets[storage_service.BUCKET_NAME][row["storage_path"]] == b"# Q3\n\nBody"


def test_the_usage_row_points_at_the_saved_document(db, stream):
    events = stream([COMPLETE, USAGE])
    [usage] = db.tables["usage_logs"]
    assert usage["document_id"] == events[1]["document_id"] and usage["total_tokens"] == 150


def test_the_document_is_saved_before_the_client_sees_it(db, stream):
    seen = []
    stream([COMPLETE, USAGE], probe=lambda: seen.append(len(db.tables.get("documents", []))))
    assert seen == [1]


def test_a_failed_save_does_not_hide_the_document_or_the_usage(db, stream):
    db.storage.fail.add("upload")
    events = stream([COMPLETE, USAGE])
    assert types(events) == ["complete", "save_failed", "usage", "[DONE]"]
    assert events[1]["reason"] == "error" and "could not be saved" in events[1]["message"]
    assert db.tables.get("documents", []) == []
    [usage] = db.tables["usage_logs"]
    assert usage["document_id"] is None


def test_nothing_is_saved_when_generation_fails_before_complete(db, stream):
    events = stream([{"type": "tool_call", "name": "x", "args": {}}, RuntimeError("llm down")])
    assert types(events) == ["tool_call", "error", "[DONE]"]
    assert db.tables.get("documents", []) == [] and db.tables.get("usage_logs", []) == []


def test_nothing_is_saved_on_timeout(db, stream, monkeypatch):
    monkeypatch.setattr(generate, "AGENT_TIMEOUT_SECONDS", 0.05)
    events = stream([("sleep", 1), COMPLETE, USAGE])
    assert types(events) == ["error", "[DONE]"] and "timed out" in events[0]["message"]
    assert db.tables.get("documents", []) == []


def test_two_complete_events_save_one_document(db, stream):
    # agent_service can emit `complete` twice when the model stops without finalising
    events = stream([COMPLETE, COMPLETE, USAGE])
    assert types(events).count("saved") == 1 and len(db.tables["documents"]) == 1


def test_an_empty_document_is_not_saved(db, stream):
    events = stream([{"type": "complete", "document": ""}, USAGE])
    assert "saved" not in types(events) and db.tables.get("documents", []) == []
