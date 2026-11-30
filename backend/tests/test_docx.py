import io

import pytest
from docx import Document

from routes import documents, generate
from services import storage_service
from services.docx_service import markdown_to_docx

A, B = "aaaaaaaa-0000-0000-0000-00000000000a", "bbbbbbbb-0000-0000-0000-00000000000b"
EVERYTHING = """# Title here

An intro with **bold**, *italic*, `code` and a [link](https://example.com).

## Section

- first
- second
    - nested

Between the lists.

1. one
2. two

> A quoted line

| Name | Value |
|---|---|
| Rev | $1.34M |
| Churn | 2.4% |

```
code line
```

---

Done.
"""


def load(data: bytes):
    return Document(io.BytesIO(data))


def test_every_element_is_written_with_word_styles():
    doc = load(markdown_to_docx(EVERYTHING, "professional", "Business Report"))
    styles = [(p.style.name, p.text) for p in doc.paragraphs if p.text]
    assert ("Heading 1", "Title here") in styles and ("Heading 2", "Section") in styles
    assert any(s == "List Bullet" and t == "first" for s, t in styles)
    assert any(s == "List Bullet 2" and t == "nested" for s, t in styles)
    assert any(s == "List Number" and t == "one" for s, t in styles)
    assert any(s == "Quote" and "quoted" in t for s, t in styles)
    intro = next(p for p in doc.paragraphs if p.text.startswith("An intro"))
    assert intro.text.endswith("(https://example.com).")
    runs = {r.text: r for r in intro.runs}
    assert runs["bold"].bold and runs["italic"].italic and runs["code"].font.name == "Courier New"
    assert any("code line" in p.text for p in doc.paragraphs)
    table = doc.tables[0]
    assert [[c.text for c in row.cells] for row in table.rows] == [["Name", "Value"], ["Rev", "$1.34M"], ["Churn", "2.4%"]]
    assert table.style.name == "Table Grid" and table.rows[0].cells[0].paragraphs[0].runs[0].bold


def test_a_resume_is_plain_and_centred():
    text = "# Ada Lovelace\nLondon | ada@example.com\n\n## Experience\n### Engineer, Co\n- Built things\n"
    doc = load(markdown_to_docx(text, "professional", "Resume (ATS)"))
    assert doc.styles["Normal"].font.name == "Calibri"
    name = next(p for p in doc.paragraphs if p.text == "Ada Lovelace")
    contact = next(p for p in doc.paragraphs if p.text.startswith("London"))
    assert name.alignment == 1 and contact.alignment == 1
    heading = next(p for p in doc.paragraphs if p.text == "Experience")
    assert "w:pBdr" in heading._p.xml
    assert any(p.style.name == "List Bullet" and p.text == "Built things" for p in doc.paragraphs)


def test_academic_uses_a_serif_font():
    assert load(markdown_to_docx("# T\n\ntext", "academic")).styles["Normal"].font.name == "Times New Roman"


def test_odd_input_does_not_crash_or_vanish():
    doc = load(markdown_to_docx("<b>raw html</b> and text\n\n| a |\n|---|\n\n- \n", None))
    assert "raw html" in "\n".join(p.text for p in doc.paragraphs)
    assert load(markdown_to_docx("   ")).paragraphs is not None
    wide = "| a | b |\n|---|---|\n| " + "word " * 2000 + " | x |\n"
    assert "word" in load(markdown_to_docx(wide)).tables[0].cell(1, 0).text


@pytest.fixture
def client_a(make_client):
    return make_client(documents.router, "/api/documents", user_id=A)


@pytest.fixture
def client_b(make_client):
    return make_client(documents.router, "/api/documents", user_id=B)


def test_download_route_returns_a_word_file_with_a_safe_name(db, client_a):
    doc = storage_service.save_document('Отчёт "Q3"', "Business Report", "t", "professional", "# Hello\n\nBody", A)
    res = client_a.get(f"/api/documents/{doc['id']}/download?format=docx")
    assert res.status_code == 200 and res.headers["content-type"].startswith("application/vnd.openxmlformats")
    assert res.headers["content-disposition"] == 'attachment; filename="Q3.docx"'
    assert load(res.content).paragraphs[0].text == "Hello"


def test_download_is_owner_only_and_format_is_validated(db, client_a, client_b):
    doc = storage_service.save_document("R", "Business Report", "t", "professional", "# Hi", A)
    assert client_b.get(f"/api/documents/{doc['id']}/download?format=docx").status_code == 404
    assert client_a.get(f"/api/documents/{doc['id']}/download?format=rtf").status_code == 422


def test_generate_docx_route_caps_size_and_converts(make_client):
    client = make_client(generate.router, "/api/generate", user_id=A)
    ok = client.post("/api/generate/docx", json={"markdown": "# T\n\nx", "filename": "my file", "document_type": "Resume (ATS)"})
    assert ok.status_code == 200 and ok.headers["content-disposition"] == 'attachment; filename="my file.docx"'
    assert client.post("/api/generate/docx", json={"markdown": "x" * (200 * 1024 + 1)}).status_code == 413
