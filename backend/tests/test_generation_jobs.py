"""QUI-035: a generation is a background job that survives the connection, can be resumed, and is always counted."""

import asyncio
import json
import types
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from routes import generate
from services import job_service
from tools.document_tools import DocumentBuilder

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"
BODY = {"title": "Q3 report", "document_type": "Business Report", "topic": "Results", "style": "professional"}
SECTIONS = [{"id": "s1", "heading": "Summary"}, {"id": "s2", "heading": "Risks"}, {"id": "s3", "heading": "Outlook"}]


class Agent:
    """Writes the outline, then the sections, like the real one: a builder and token counters on the instance."""

    def __init__(self, write=3, then=None, tokens=(100, 50), pause=0.0, hold=False):
        self.write, self.then, self.tokens, self.pause, self.hold = write, then, tokens, pause, hold
        self.input_tokens = self.output_tokens = 0
        self.builder = None
        self.kwargs = None

    async def generate(self, **kwargs):
        self.kwargs = kwargs
        self.builder = DocumentBuilder(kwargs["title"], kwargs["document_type"], kwargs["style"])
        resume = kwargs.get("resume")
        if resume:
            self.builder.plan_outline(kwargs["title"], kwargs["document_type"], resume["outline"])
            self.builder.sections.update(resume["sections"])
        else:
            self.builder.plan_outline(kwargs["title"], kwargs["document_type"], SECTIONS)
            yield {"type": "outline_planned", "sections": SECTIONS}
        for section in SECTIONS:
            if section["id"] in self.builder.sections:
                continue
            if len(self.builder.sections) >= self.write:
                break
            await asyncio.sleep(self.pause)
            self.builder.write_section(section["id"], section["heading"], f"Text of {section['heading']}.")
            self.input_tokens += self.tokens[0]
            self.output_tokens += self.tokens[1]
            yield {"type": "section_written", "section_id": section["id"], "heading": section["heading"]}
        if self.hold:
            await asyncio.sleep(30)  # still writing when it is stopped
        if self.then:
            raise self.then
        yield {"type": "complete", "document": self.builder.compile_document()}


@pytest.fixture
def client(make_client, monkeypatch):
    c = make_client(generate.router, "/api/generate", user_id=A)
    c.app.state.llm = object()
    return c


def use(monkeypatch, agent):
    monkeypatch.setattr(generate, "DocumentAgentService", lambda llm: agent)
    return agent


def events_of(res):
    return [json.loads(b[6:]) for b in res.text.split("\n\n") if b.startswith("data: {")]


def usage_rows(db):
    return db.tables.get("usage_logs", [])


def jobs(db):
    return db.tables.get("generation_jobs", [])


def post(client):
    return client.post("/api/generate/stream", json=BODY)


# ---------------------------------------------------------------- a normal run


def test_a_run_creates_a_job_that_ends_complete_with_the_document(db, client, monkeypatch):
    use(monkeypatch, Agent())
    res = post(client)
    events = events_of(res)
    assert events[0]["type"] == "job"
    [job] = jobs(db)
    assert events[0]["id"] == job["id"] and job["status"] == "complete" and job["document_id"] == db.tables["documents"][0]["id"]
    assert [s["heading"] for s in job["outline"]] == ["Summary", "Risks", "Outlook"] and len(job["sections"]) == 3
    assert (job["input_tokens"], job["output_tokens"]) == (300, 150)


def test_tokens_are_recorded_exactly_once(db, client, monkeypatch):
    use(monkeypatch, Agent())
    post(client)
    [row] = usage_rows(db)
    assert row["total_tokens"] == 450 and row["document_id"] == db.tables["documents"][0]["id"]


def test_the_job_view_has_progress_but_never_the_request_or_text(db, client, monkeypatch):
    use(monkeypatch, Agent())
    post(client)
    body = client.get(f"/api/generate/jobs/{jobs(db)[0]['id']}").json()
    assert set(body) == {"id", "status", "outline", "written", "document_id", "title", "error", "created_at"}
    assert [w["heading"] for w in body["written"]] == ["Summary", "Risks", "Outlook"] and body["status"] == "complete"


# ---------------------------------------------------------------- leaving, stopping, failing


def run_directly(monkeypatch, db, agent, user=A):
    """Start a run the way the route does, but without a client reading it (a dropped connection)."""
    job = job_service.create_job(user, {**BODY, "agent_topic": "Results"})
    request = generate.GenerateRequest(**BODY)

    async def go():
        run = generate._launch(None, agent, request, "Results", job, None)
        return job, run

    return go


def test_the_run_finishes_and_saves_even_if_nobody_is_reading(db, monkeypatch):
    agent = Agent()
    go = run_directly(monkeypatch, db, agent)

    async def scenario():
        job, run = await go()
        await asyncio.wait_for(run.finished.wait(), 5)  # the queue is never read
        return job

    job = asyncio.run(scenario())
    assert db.tables["documents"][0]["title"] == "Q3 report"
    assert job_service.get_job(A, job["id"])["status"] == "complete" and len(usage_rows(db)) == 1


def test_stopping_keeps_the_written_sections_and_counts_the_tokens(db, monkeypatch):
    agent = Agent(write=2, pause=0.05, hold=True)
    go = run_directly(monkeypatch, db, agent)

    async def scenario():
        job, run = await go()
        for _ in range(100):  # wait until two sections are written, then stop
            await asyncio.sleep(0.02)
            if agent.builder is not None and len(agent.builder.sections) >= 2:
                break
        view = await generate.cancel_job(uuid.UUID(job["id"]), types.SimpleNamespace(id=A))
        return job, view

    job, view = asyncio.run(scenario())
    assert view["status"] == "canceled" and view["document_id"]
    [doc] = db.tables["documents"]
    assert doc["title"] == "Q3 report (partial)" and doc["id"] == view["document_id"]
    [row] = usage_rows(db)
    assert row["input_tokens"] == 200 and row["output_tokens"] == 100 and row["document_id"] == doc["id"]
    assert generate._RUNS == {}


def test_stopping_before_any_section_saves_nothing_and_costs_nothing(db, monkeypatch):
    agent = Agent(write=0, hold=True)
    go = run_directly(monkeypatch, db, agent)

    async def scenario():
        job, run = await go()
        await asyncio.sleep(0.05)  # let it start, but it has written nothing
        view = await generate.cancel_job(uuid.UUID(job["id"]), types.SimpleNamespace(id=A))
        return job, view

    job, view = asyncio.run(scenario())
    assert view["status"] == "canceled" and view["document_id"] is None
    assert db.tables.get("documents", []) == [] and usage_rows(db) == []


def test_stopping_a_run_that_has_not_even_started_does_not_hang(db, monkeypatch):
    go = run_directly(monkeypatch, db, Agent(write=0, hold=True))

    async def scenario():
        job, run = await go()
        return await generate.cancel_job(uuid.UUID(job["id"]), types.SimpleNamespace(id=A))  # before its first step

    assert asyncio.run(scenario())["status"] == "canceled"


def test_a_failed_run_keeps_partial_work_and_counts_tokens(db, client, monkeypatch):
    use(monkeypatch, Agent(write=2, then=RuntimeError("model down")))
    events = events_of(post(client))
    assert [e["type"] for e in events][-3:] == ["error", "saved", "usage"] or events[-1]["type"] in ("error", "saved")
    [job] = jobs(db)
    assert job["status"] == "failed" and job["error"] == "model down" and job["document_id"]
    assert db.tables["documents"][0]["title"].endswith("(partial)")
    assert usage_rows(db)[0]["total_tokens"] == 300


# ---------------------------------------------------------------- interrupted and resumed


def seed_interrupted(db, user=A, minutes_ago=5):
    beat = (datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)).isoformat()
    return db.table("generation_jobs").insert({
        "user_id": user, "status": "running", "heartbeat_at": beat,
        "request": {**BODY, "agent_topic": "Results"}, "outline": SECTIONS,
        "sections": {"s1": {"heading": "Summary", "content": "Text of Summary.", "level": 2}},
        "input_tokens": 100, "output_tokens": 50,
    }).execute().data[0]


def test_a_run_with_no_live_process_and_no_heartbeat_is_reported_interrupted(db, client):
    job = seed_interrupted(db)
    body = client.get(f"/api/generate/jobs/{job['id']}").json()
    assert body["status"] == "interrupted" and [w["heading"] for w in body["written"]] == ["Summary"]
    assert client.get("/api/generate/jobs/active").json()["id"] == job["id"]


def test_a_recent_heartbeat_is_not_yet_interrupted_but_a_live_run_never_is(db, client):
    quiet = seed_interrupted(db, minutes_ago=0)  # no process, but it reported a moment ago
    assert client.get(f"/api/generate/jobs/{quiet['id']}").json()["status"] == "running"
    old = seed_interrupted(db, minutes_ago=5)
    generate._RUNS[old["id"]] = generate._Run(old["id"], A)  # an old heartbeat, but the process is alive
    try:
        assert client.get(f"/api/generate/jobs/{old['id']}").json()["status"] == "running"
    finally:
        generate._RUNS.clear()


def test_resume_writes_only_the_missing_sections_and_does_not_double_count(db, client, monkeypatch):
    job = seed_interrupted(db)
    agent = use(monkeypatch, Agent(tokens=(10, 5)))
    res = client.post(f"/api/generate/jobs/{job['id']}/resume")
    events = events_of(res)
    assert events[0] == {"type": "job", "id": job["id"]}
    assert agent.kwargs["resume"]["outline"] == SECTIONS and list(agent.kwargs["resume"]["sections"]) == ["s1"]
    assert [e["heading"] for e in events if e["type"] == "section_written"] == ["Risks", "Outlook"]
    done = jobs(db)[0]
    assert done["status"] == "complete" and done["document_id"]
    assert (done["input_tokens"], done["output_tokens"]) == (120, 60)  # 100/50 before, 20/10 now
    [row] = usage_rows(db)
    assert row["input_tokens"] == 20 and row["output_tokens"] == 10  # only the new tokens are recorded
    assert "Text of Summary." in db.storage.buckets["documents"][db.tables["documents"][0]["storage_path"]].decode()


def test_only_interrupted_jobs_with_progress_can_be_resumed(db, client, monkeypatch):
    use(monkeypatch, Agent())
    post(client)
    done_id = jobs(db)[0]["id"]
    assert client.post(f"/api/generate/jobs/{done_id}/resume").status_code == 409
    empty = db.table("generation_jobs").insert({"user_id": A, "status": "interrupted", "request": BODY,
                                               "outline": [], "sections": {}}).execute().data[0]
    assert client.post(f"/api/generate/jobs/{empty['id']}/resume").status_code == 409


# ---------------------------------------------------------------- rules around jobs


def test_a_second_run_while_one_is_live_is_a_409_with_the_job_id(db, client, monkeypatch):
    live = seed_interrupted(db, minutes_ago=0)
    generate._RUNS[live["id"]] = generate._Run(live["id"], A)
    try:
        use(monkeypatch, Agent())
        res = post(client)
        assert res.status_code == 409 and res.json()["job_id"] == live["id"]
    finally:
        generate._RUNS.clear()


def test_an_interrupted_job_does_not_block_a_new_run(db, client, monkeypatch):
    seed_interrupted(db)
    use(monkeypatch, Agent())
    assert post(client).status_code == 200


def test_jobs_are_private(db, make_client, client):
    job = seed_interrupted(db)
    other = make_client(generate.router, "/api/generate", user_id=B)
    assert other.get(f"/api/generate/jobs/{job['id']}").status_code == 404
    assert other.post(f"/api/generate/jobs/{job['id']}/cancel").status_code == 404
    assert other.post(f"/api/generate/jobs/{job['id']}/resume").status_code == 404
    assert other.get("/api/generate/jobs/active").json() is None


def test_old_jobs_are_removed_when_a_new_one_starts(db, client, monkeypatch):
    old = db.table("generation_jobs").insert({
        "user_id": A, "status": "complete", "request": BODY,
        "created_at": (datetime.now(timezone.utc) - timedelta(days=8)).isoformat()}).execute().data[0]
    use(monkeypatch, Agent())
    post(client)
    assert old["id"] not in [j["id"] for j in jobs(db)]


def test_cancelling_a_job_whose_process_is_gone_just_closes_it(db, client):
    job = seed_interrupted(db)
    body = client.post(f"/api/generate/jobs/{job['id']}/cancel").json()
    assert body["status"] == "canceled"


def test_a_quiet_run_sends_keep_alive_comments(db, monkeypatch):
    monkeypatch.setattr(generate, "KEEPALIVE_SECONDS", 0.02)

    async def scenario():
        run = generate._Run("j", A)
        chunks = []
        stream = generate._stream_run(run)
        chunks.append(await stream.__anext__())          # the job event
        chunks.append(await stream.__anext__())          # silence: a comment line
        run.queue.put_nowait({"type": "complete", "document": "x"})
        chunks.append(await stream.__anext__())
        run.queue.put_nowait(generate._DONE)
        chunks.append(await stream.__anext__())
        return chunks

    chunks = asyncio.run(scenario())
    assert chunks[1] == ": keep-alive\n\n" and '"complete"' in chunks[2] and chunks[3] == "data: [DONE]\n\n"
