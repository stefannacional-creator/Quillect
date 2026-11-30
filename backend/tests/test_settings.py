"""GET/PUT /api/settings (QUI-023)."""

import re
from pathlib import Path

import pytest

import constants
from routes import settings

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"
EMPTY = {"display_name": None, "default_document_type": None, "default_style": None,
         "default_instructions": None}


@pytest.fixture
def client_a(make_client):
    return make_client(settings.router, "/api/settings", user_id=A)


@pytest.fixture
def client_b(make_client):
    return make_client(settings.router, "/api/settings", user_id=B)


def put(client, **body):
    return client.put("/api/settings", json=body)


def test_a_user_with_no_row_gets_all_null_and_nothing_is_inserted(db, client_a):
    assert client_a.get("/api/settings").json() == EMPTY
    assert db.tables.get("user_settings", []) == []


def test_put_saves_and_get_returns_it(db, client_a):
    res = put(client_a, display_name="Ada", default_document_type="Research Paper",
              default_style="academic", default_instructions="Use British spelling.")
    assert res.status_code == 200
    assert client_a.get("/api/settings").json() == res.json() == {
        "display_name": "Ada", "default_document_type": "Research Paper",
        "default_style": "academic", "default_instructions": "Use British spelling."}
    assert db.tables["user_settings"][0]["updated_at"]


def test_a_partial_update_keeps_the_other_fields(db, client_a):
    put(client_a, display_name="Ada", default_style="casual")
    body = put(client_a, default_style="technical").json()
    assert body["display_name"] == "Ada" and body["default_style"] == "technical"


def test_null_clears_a_field_and_blank_text_does_too(db, client_a):
    put(client_a, display_name="Ada", default_instructions="Be brief.", default_style="casual")
    body = put(client_a, display_name=None, default_instructions="   ", default_style="").json()
    assert body == EMPTY


def test_values_are_trimmed(db, client_a):
    assert put(client_a, display_name="  Ada Lovelace  ").json()["display_name"] == "Ada Lovelace"


def test_an_empty_body_changes_nothing_and_inserts_nothing(db, client_a):
    assert put(client_a).json() == EMPTY
    assert db.tables.get("user_settings", []) == []


@pytest.mark.parametrize("body", [
    {"default_document_type": "Novel"},
    {"default_style": "snarky"},
    {"display_name": "x" * 81},
    {"default_instructions": "x" * 2001},
    {"unknown_field": "x"},
    {"user_id": "someone-else"},
])
def test_invalid_input_is_rejected_with_422(db, client_a, body):
    assert put(client_a, **body).status_code == 422
    assert db.tables.get("user_settings", []) == []


def test_the_limits_themselves_are_allowed(db, client_a):
    assert put(client_a, display_name="x" * 80, default_instructions="y" * 2000).status_code == 200


def test_every_listed_option_is_accepted(db, client_a):
    for kind in constants.DOCUMENT_TYPES:
        assert put(client_a, default_document_type=kind).status_code == 200
    for style in constants.STYLES:
        assert put(client_a, default_style=style).status_code == 200


def test_one_user_cannot_read_or_change_another(db, client_a, client_b):
    put(client_a, display_name="Ada", default_instructions="private")
    assert client_b.get("/api/settings").json() == EMPTY
    put(client_b, display_name="Mallory")
    assert client_a.get("/api/settings").json()["display_name"] == "Ada"
    assert {r["user_id"] for r in db.tables["user_settings"]} == {A, B}


def test_the_option_lists_match_the_frontend():
    """Both sides validate against the same lists; this fails the moment they drift."""
    source = (Path(__file__).resolve().parents[2] / "frontend" / "src" / "utils"
              / "documentOptions.ts").read_text(encoding="utf-8")

    def values(name):
        block = re.search(rf"export const {name}[^=]*=\s*\[(.*?)\];", source, re.S).group(1)
        return re.findall(r'"([^"]+)"', block)

    assert values("DOCUMENT_TYPES") == list(constants.DOCUMENT_TYPES)
    assert values("STYLES") == list(constants.STYLES)
