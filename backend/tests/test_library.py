import pytest

from routes.documents import router
from services import storage_service

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"


@pytest.fixture
def client_a(make_client):
    return make_client(router, "/api/documents", user_id=A)


@pytest.fixture
def client_b(make_client):
    return make_client(router, "/api/documents", user_id=B)


def add(user=A, title="Report", dtype="Business Report", content="# Hi", created="2026-01-01T00:00:00+00:00", **extra):
    doc = storage_service.save_document(title, dtype, "t", "professional", content, user)
    from conftest import FAKE_DB
    FAKE_DB.table("documents").update({"created_at": created, **extra}).eq("id", doc["id"]).execute()
    return doc


def titles(res):
    return [d["title"] for d in res.json()["items"]]


# ---------------------------------------------------------------- tags and favourites


def test_tags_are_cleaned_and_stored(db, client_a):
    doc = add()
    res = client_a.patch(f"/api/documents/{doc['id']}", json={"tags": ["  Client  A ", "q3", "client a", "", "Q3"]})
    assert res.status_code == 200 and res.json()["tags"] == ["client a", "q3"]
    assert client_a.get(f"/api/documents/{doc['id']}").json()["tags"] == ["client a", "q3"]
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"tags": []}).json()["tags"] == []


@pytest.mark.parametrize("tags", [["x" * 31], ["bad/tag"], ["<b>"], ["-lead"], [f"t{i}" for i in range(11)]])
def test_bad_tags_are_422(db, client_a, tags):
    doc = add()
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"tags": tags}).status_code == 422


def test_favourite_toggles_and_is_independent_of_other_changes(db, client_a):
    doc = add()
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"favorite": True}).json()["favorite"] is True
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"title": "New"}).json()["favorite"] is True
    assert client_a.patch(f"/api/documents/{doc['id']}", json={"favorite": False}).json()["favorite"] is False


def test_the_tag_list_counts_only_my_documents(db, client_a, client_b):
    for tags in (["q3", "client a"], ["q3"], ["draft"]):
        add(tags=tags)
    add(user=B, tags=["secret", "q3"])
    assert client_a.get("/api/documents/tags").json() == [
        {"tag": "q3", "count": 2}, {"tag": "client a", "count": 1}, {"tag": "draft", "count": 1}]
    assert client_b.get("/api/documents/tags").json() == [{"tag": "q3", "count": 1}, {"tag": "secret", "count": 1}]


def test_other_users_cannot_tag_or_star_my_documents(db, client_a, client_b):
    doc = add()
    assert client_b.patch(f"/api/documents/{doc['id']}", json={"tags": ["x"]}).status_code == 404
    assert client_b.patch(f"/api/documents/{doc['id']}", json={"favorite": True}).status_code == 404


# ---------------------------------------------------------------- filters and sorting


def seed(db):
    add(title="Alpha", dtype="Business Report", created="2026-01-03T00:00:00+00:00", tags=["q3", "client a"], favorite=True,
        updated_at="2026-02-01T00:00:00+00:00")
    add(title="Charlie", dtype="Case Study", created="2026-01-02T00:00:00+00:00", tags=["q3"], updated_at="2026-03-01T00:00:00+00:00")
    add(title="Bravo", dtype="Business Report", created="2026-01-01T00:00:00+00:00", tags=[], updated_at="2026-01-15T00:00:00+00:00")
    add(user=B, title="Not mine", tags=["q3"], favorite=True)


def test_filters_combine(db, client_a):
    seed(db)
    assert titles(client_a.get("/api/documents")) == ["Alpha", "Charlie", "Bravo"]
    assert titles(client_a.get("/api/documents?favorite=true")) == ["Alpha"]
    assert titles(client_a.get("/api/documents?type=Case%20Study")) == ["Charlie"]
    assert titles(client_a.get("/api/documents?tag=q3")) == ["Alpha", "Charlie"]
    assert titles(client_a.get("/api/documents?tag=q3&tag=client%20a")) == ["Alpha"]          # all tags must match
    assert titles(client_a.get("/api/documents?tag=q3&type=Business%20Report&favorite=true")) == ["Alpha"]
    assert titles(client_a.get("/api/documents?q=ravo&tag=q3")) == []
    assert client_a.get("/api/documents?tag=bad/tag").status_code == 422


def test_sorting(db, client_a):
    seed(db)
    assert titles(client_a.get("/api/documents?sort=oldest")) == ["Bravo", "Charlie", "Alpha"]
    assert titles(client_a.get("/api/documents?sort=title")) == ["Alpha", "Bravo", "Charlie"]
    assert titles(client_a.get("/api/documents?sort=edited")) == ["Charlie", "Alpha", "Bravo"]
    assert client_a.get("/api/documents?sort=random").status_code == 422


def test_paging_keeps_filters_and_works_for_every_sort(db, client_a):
    for i in range(5):
        add(title=f"Doc {i}", created=f"2026-01-0{i + 1}T00:00:00+00:00", tags=["x"])
    add(title="Other", tags=["y"])
    for sort in ("newest", "oldest", "title", "edited"):
        first = client_a.get(f"/api/documents?tag=x&limit=2&sort={sort}").json()
        second = client_a.get(f"/api/documents?tag=x&limit=2&sort={sort}&cursor={first['next_cursor']}").json()
        third = client_a.get(f"/api/documents?tag=x&limit=2&sort={sort}&cursor={second['next_cursor']}").json()
        seen = [d["title"] for d in first["items"] + second["items"] + third["items"]]
        assert sorted(seen) == [f"Doc {i}" for i in range(5)] and third["next_cursor"] is None, sort


def test_a_cursor_from_another_sort_is_rejected(db, client_a):
    add(title="One")
    add(title="Two")
    cursor = client_a.get("/api/documents?limit=1").json()["next_cursor"]
    assert client_a.get(f"/api/documents?sort=title&cursor={cursor}").status_code == 422
    assert client_a.get("/api/documents?sort=title&cursor=garbage").status_code == 422


# ---------------------------------------------------------------- duplicate


def test_duplicate_copies_text_type_style_and_tags_but_not_history_or_favourite(db, client_a):
    doc = add(title="Report", dtype="Case Study", content="# Original", tags=["q3"], favorite=True, pdf_template="casual")
    client_a.put(f"/api/documents/{doc['id']}/content", json={"content": "# Edited", "base_version": 1})
    res = client_a.post(f"/api/documents/{doc['id']}/duplicate")
    assert res.status_code == 201
    copy = res.json()
    assert copy["title"] == "Copy of Report" and copy["document_type"] == "Case Study"
    assert copy["tags"] == ["q3"] and copy["pdf_template"] == "casual" and copy["favorite"] is False and copy["version"] == 1
    assert client_a.get(f"/api/documents/{copy['id']}").json()["content"] == "# Edited"
    assert len(client_a.get(f"/api/documents/{copy['id']}/versions").json()) == 1
    assert copy["id"] != doc["id"]


def test_duplicate_respects_the_plan_limits_and_ownership(db, client_a, client_b, monkeypatch):
    doc = add()
    assert client_b.post(f"/api/documents/{doc['id']}/duplicate").status_code == 404
    limits = storage_service._billing.get_entitlements(A)
    monkeypatch.setattr(storage_service._billing, "get_entitlements",
                        lambda _u: type("L", (), {"max_storage_bytes": limits.max_storage_bytes, "max_documents": 1})())
    res = client_a.post(f"/api/documents/{doc['id']}/duplicate")
    assert res.status_code == 402 and "limit" in res.json()["detail"]
    assert len(db.tables["documents"]) == 1


def test_a_long_title_is_cut_for_the_copy(db, client_a):
    doc = add(title="T" * 200)
    assert len(client_a.post(f"/api/documents/{doc['id']}/duplicate").json()["title"]) == 200
