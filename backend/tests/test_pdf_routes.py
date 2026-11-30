import pytest

from conftest import _pdf
from routes import documents, generate
from services import storage_service

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"


@pytest.fixture
def client_a(make_client):
    return make_client(documents.router, "/api/documents", user_id=A)


@pytest.fixture
def client_b(make_client):
    return make_client(documents.router, "/api/documents", user_id=B)


@pytest.fixture
def gen_client(make_client):
    return make_client(generate.router, "/api/generate", user_id=A)


def add(user=A, content="# Hello"):
    return storage_service.save_document("Report", "Business Report", "t", "academic", content, user)


def test_preview_renders_the_real_pdf_with_the_chosen_template(db, client_a):
    doc = add()
    res = client_a.post(f"/api/documents/{doc['id']}/preview-pdf", json={"template": "casual"})
    assert res.status_code == 200 and res.headers["content-type"] == "application/pdf"
    assert res.headers["cache-control"] == "private, no-store" and res.content == b"%PDF-fake:# Hello"
    assert _pdf.calls[-1] == ("academic", "Business Report", "casual")


def test_preview_without_a_template_uses_the_stored_one_then_the_automatic_one(db, client_a):
    doc = add()
    client_a.post(f"/api/documents/{doc['id']}/preview-pdf", json={})
    assert _pdf.calls[-1][2] is None
    client_a.patch(f"/api/documents/{doc['id']}", json={"pdf_template": "technical"})
    client_a.post(f"/api/documents/{doc['id']}/preview-pdf", json={})
    assert _pdf.calls[-1][2] == "technical"


def test_an_unknown_template_is_422_everywhere(db, client_a, gen_client):
    doc = add()
    assert client_a.post(f"/api/documents/{doc['id']}/preview-pdf", json={"template": "neon"}).status_code == 422
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"pdf_template": "neon"}).status_code == 422
    assert client_a.get(f"/api/documents/{doc['id']}/download?format=pdf&template=neon").status_code == 422
    assert gen_client.post("/api/generate/pdf", json={"markdown": "# x", "template": "neon"}).status_code == 422


def test_choosing_a_template_is_stored_and_used_by_download_and_can_be_reset(db, client_a):
    doc = add()
    res = client_a.patch(f"/api/documents/{doc['id']}", json={"pdf_template": "persuasive"})
    assert res.status_code == 200 and res.json()["pdf_template"] == "persuasive"
    client_a.get(f"/api/documents/{doc['id']}/download?format=pdf")
    assert _pdf.calls[-1][2] == "persuasive"
    client_a.get(f"/api/documents/{doc['id']}/download?format=pdf&template=ats")
    assert _pdf.calls[-1][2] == "ats"
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"pdf_template": None}).json()["pdf_template"] is None
    assert client_a.patch(f"/api/documents/{doc['id']}", json={}).status_code == 422
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"title": "New"}).json()["title"] == "New"


def test_preview_is_owner_only(db, client_a, client_b):
    doc = add()
    assert client_b.post(f"/api/documents/{doc['id']}/preview-pdf", json={}).status_code == 404
    assert client_b.patch(f"/api/documents/{doc['id']}", json={"pdf_template": "ats"}).status_code == 404


def test_size_cap_and_rate_limit(db, client_a, gen_client):
    big = "x" * (200 * 1024 + 1)
    assert gen_client.post("/api/generate/pdf", json={"markdown": big}).status_code == 413
    doc = add()
    codes = [client_a.post(f"/api/documents/{doc['id']}/preview-pdf", json={}).status_code for _ in range(11)]
    assert codes[:10] == [200] * 10 and codes[10] == 429


def test_a_slow_render_is_a_504(db, client_a, monkeypatch):
    import time

    from routes import pdf_common

    doc = add()
    monkeypatch.setattr(pdf_common, "TIMEOUT_SECONDS", 0.05)
    monkeypatch.setattr(pdf_common, "markdown_to_pdf", lambda *a, **k: time.sleep(0.5) or b"%PDF")
    assert client_a.post(f"/api/documents/{doc['id']}/preview-pdf", json={}).status_code == 504


def test_template_list_and_default(gen_client):
    body = gen_client.get("/api/generate/pdf-templates?style=technical&document_type=Business%20Report").json()
    assert [t["id"] for t in body["templates"]] == ["professional", "academic", "technical", "persuasive", "casual", "ats"]
    assert body["default"] == "technical"
    assert gen_client.get("/api/generate/pdf-templates?document_type=Resume%20(ATS)").json()["default"] == "ats"


def test_generate_pdf_passes_style_type_and_template(gen_client):
    res = gen_client.post("/api/generate/pdf", json={"markdown": "# x", "filename": "a b", "style": "casual",
                                                      "document_type": "Meeting Minutes", "template": "ats"})
    assert res.status_code == 200 and res.headers["content-disposition"] == 'attachment; filename="a b.pdf"'
    assert _pdf.calls[-1] == ("casual", "Meeting Minutes", "ats")


def test_the_explicit_template_beats_the_resume_rule():
    from conftest import _real_pdf

    assert _real_pdf.template_name("academic", "Resume (ATS)", "casual") == "casual"
    with pytest.raises(ValueError):
        _real_pdf.template_name(None, None, "neon")
