"""
services/pdf_service.py
-----------------------
Converts a Markdown string into a designed PDF with xhtml2pdf.

The look follows what the user asked for: one template per writing style, plus a plain ATS
template for resumes. xhtml2pdf reads only a small part of CSS (no flexbox, no web fonts), so the
templates use the built-in PDF fonts (Helvetica, Times, Courier) and rely on colour, spacing,
rules and table treatment for their character.
"""

from __future__ import annotations

import io
import re
from typing import Final

import markdown as md_lib

from constants import ATS_DOCUMENT_TYPES

_PAGE = """
@page {{
    size: a4;
    margin: {margin};
    @frame footer {{
        -pdf-frame-content: footerContent;
        bottom: 0.9cm;
        margin-left: 2.2cm;
        margin-right: 2.2cm;
        height: 0.8cm;
    }}
}}
"""

_FOOTER_CSS = """
#footerContent {{
    font-family: Helvetica, Arial, sans-serif;
    font-size: 8pt;
    color: {muted};
    border-top: 0.5pt solid {line};
    padding-top: 4pt;
    text-align: right;
}}
"""

_BASE = """
body {{ font-family: {font}; font-size: {size}pt; line-height: {leading}; color: {ink}; }}
p {{ margin: 0 0 {gap}pt 0; }}
ul, ol {{ margin: 0 0 {gap}pt 0; padding-left: 18pt; }}
li {{ margin-bottom: 3pt; }}
pre {{ font-family: Courier, monospace; font-size: 8.5pt; line-height: 1.4; margin: 8pt 0; padding: 9pt; }}
code {{ font-family: Courier, monospace; font-size: 9pt; }}
table {{ width: 100%; border-collapse: collapse; margin: 10pt 0; font-size: {table_size}pt; }}
hr {{ border: 0; border-top: 0.75pt solid {line}; margin: 14pt 0; }}
a {{ color: {accent}; text-decoration: none; }}
strong {{ font-weight: bold; }}
"""

_PROFESSIONAL = {
    "page": dict(margin="2.3cm 2.2cm 2.2cm 2.2cm"),
    "base": dict(font="Helvetica, Arial, sans-serif", size=10.5, leading=1.55, ink="#1f2937", gap=8,
                 table_size=9.5, line="#cbd5e1", accent="#1e3a8a"),
    "footer": dict(muted="#64748b", line="#cbd5e1"),
    "css": """
h1 { font-size: 26pt; line-height: 1.15; color: #0f1f3d; margin: 0 0 14pt 0; padding: 0 0 10pt 0; border-bottom: 3pt solid #1e3a8a; }
h2 { font-size: 11pt; color: #1e3a8a; margin: 22pt 0 8pt 0; padding: 0 0 4pt 0; border-bottom: 0.75pt solid #cbd5e1; text-transform: uppercase; letter-spacing: 1.2pt; }
h3 { font-size: 12pt; color: #0f1f3d; margin: 14pt 0 4pt 0; }
h4 { font-size: 10.5pt; color: #334155; margin: 10pt 0 3pt 0; }
blockquote { margin: 10pt 0; padding: 8pt 14pt; border-left: 3pt solid #1e3a8a; background: #eef2f9; color: #1e293b; }
blockquote p { margin: 0; }
pre { background: #f1f5f9; border: 0.5pt solid #cbd5e1; color: #1e293b; }
code { background: #f1f5f9; color: #1e3a8a; }
pre code { background: #f1f5f9; color: #1e293b; }
th { background: #1e3a8a; color: #ffffff; padding: 6pt 9pt; text-align: left; font-weight: bold; }
td { padding: 5pt 9pt; border-bottom: 0.5pt solid #d9e0ea; }
strong { color: #0f1f3d; }
""",
}

_ACADEMIC = {
    "page": dict(margin="2.5cm 2.5cm 2.5cm 2.5cm"),
    "base": dict(font="Times-Roman, 'Times New Roman', serif", size=11.5, leading=1.5, ink="#111111", gap=9,
                 table_size=10, line="#444444", accent="#111111"),
    "footer": dict(muted="#444444", line="#999999"),
    "css": """
p { text-align: justify; }
h1 { font-size: 20pt; line-height: 1.2; text-align: center; margin: 6pt 0 18pt 0; padding: 0 0 8pt 0; border-bottom: 0.75pt solid #111111; }
h2 { font-size: 13.5pt; margin: 20pt 0 6pt 0; }
h3 { font-size: 12pt; font-style: italic; margin: 14pt 0 4pt 0; }
h4 { font-size: 11.5pt; font-style: italic; margin: 10pt 0 3pt 0; }
blockquote { margin: 10pt 28pt; padding: 0; font-style: italic; color: #333333; }
blockquote p { margin: 0 0 6pt 0; }
pre { background: #f5f5f5; border: 0.5pt solid #bbbbbb; color: #111111; }
code { background: #f5f5f5; color: #111111; }
pre code { background: #f5f5f5; }
table { border-top: 1.25pt solid #111111; border-bottom: 1.25pt solid #111111; }
th { padding: 5pt 8pt; text-align: left; font-weight: bold; border-bottom: 0.75pt solid #111111; }
td { padding: 4pt 8pt; }
em { font-style: italic; }
""",
}

_TECHNICAL = {
    "page": dict(margin="2cm 2cm 2.2cm 2cm"),
    "base": dict(font="Helvetica, Arial, sans-serif", size=10, leading=1.5, ink="#1e293b", gap=7,
                 table_size=9, line="#cbd5e1", accent="#0f766e"),
    "footer": dict(muted="#64748b", line="#cbd5e1"),
    "css": """
h1 { font-size: 24pt; line-height: 1.15; color: #0f172a; margin: 0 0 12pt 0; padding: 0 0 8pt 0; border-bottom: 2pt solid #0f766e; }
h2 { font-size: 14pt; color: #0f172a; margin: 20pt 0 7pt 0; padding: 2pt 0 2pt 8pt; border-left: 4pt solid #0f766e; background: #f0fdfa; }
h3 { font-size: 11.5pt; color: #0f766e; margin: 13pt 0 4pt 0; }
h4 { font-size: 10pt; color: #334155; margin: 9pt 0 3pt 0; }
blockquote { margin: 9pt 0; padding: 7pt 12pt; border-left: 3pt solid #0f766e; background: #f0fdfa; color: #134e4a; }
blockquote p { margin: 0; }
pre { background: #0f172a; border: 0.5pt solid #0f172a; color: #e2e8f0; }
code { background: #e6f4f1; color: #0f5f58; }
pre code { background: #0f172a; color: #e2e8f0; }
th { background: #0f172a; color: #ffffff; padding: 5pt 8pt; text-align: left; font-weight: bold; }
td { padding: 4pt 8pt; border-bottom: 0.5pt solid #dbe4ee; }
""",
}

_PERSUASIVE = {
    "page": dict(margin="2.2cm 2.2cm 2.2cm 2.2cm"),
    "base": dict(font="Helvetica, Arial, sans-serif", size=11, leading=1.6, ink="#1c1917", gap=9,
                 table_size=10, line="#e7e5e4", accent="#c2410c"),
    "footer": dict(muted="#78716c", line="#e7e5e4"),
    "css": """
h1 { font-size: 32pt; line-height: 1.1; color: #1c1917; margin: 0 0 16pt 0; padding: 0 0 12pt 0; border-bottom: 5pt solid #c2410c; }
h2 { font-size: 18pt; line-height: 1.2; color: #c2410c; margin: 24pt 0 8pt 0; }
h3 { font-size: 12.5pt; color: #1c1917; margin: 14pt 0 4pt 0; }
h4 { font-size: 11pt; color: #57534e; margin: 10pt 0 3pt 0; }
blockquote { margin: 14pt 0; padding: 12pt 18pt; border-left: 5pt solid #c2410c; background: #fff4ec; color: #7c2d12; font-size: 13pt; line-height: 1.45; }
blockquote p { margin: 0; }
pre { background: #f5f5f4; border: 0.5pt solid #d6d3d1; color: #1c1917; }
code { background: #f5f5f4; color: #9a3412; }
pre code { background: #f5f5f4; color: #1c1917; }
th { background: #c2410c; color: #ffffff; padding: 7pt 10pt; text-align: left; font-weight: bold; }
td { padding: 6pt 10pt; border-bottom: 0.5pt solid #e7e5e4; }
strong { color: #9a3412; }
""",
}

_CASUAL = {
    "page": dict(margin="2.2cm 2.2cm 2.2cm 2.2cm"),
    "base": dict(font="Helvetica, Arial, sans-serif", size=11.5, leading=1.7, ink="#27272a", gap=11,
                 table_size=10.5, line="#e4e4e7", accent="#0d9488"),
    "footer": dict(muted="#71717a", line="#e4e4e7"),
    "css": """
h1 { font-size: 28pt; line-height: 1.15; color: #0f766e; margin: 0 0 16pt 0; padding: 0; }
h2 { font-size: 15pt; color: #115e59; margin: 22pt 0 8pt 0; padding: 4pt 10pt; background: #ccfbf1; }
h3 { font-size: 12.5pt; color: #0d9488; margin: 15pt 0 4pt 0; }
h4 { font-size: 11.5pt; color: #3f3f46; margin: 10pt 0 3pt 0; }
blockquote { margin: 12pt 0; padding: 10pt 16pt; border-left: 4pt solid #f59e0b; background: #fffbeb; color: #78350f; }
blockquote p { margin: 0; }
pre { background: #f4f4f5; border: 0.5pt solid #d4d4d8; color: #27272a; }
code { background: #f4f4f5; color: #0f766e; }
pre code { background: #f4f4f5; color: #27272a; }
th { background: #0d9488; color: #ffffff; padding: 7pt 10pt; text-align: left; font-weight: bold; }
td { padding: 6pt 10pt; border-bottom: 0.5pt solid #e4e4e7; }
""",
}

# Resume for applicant tracking systems: one column, no colour, no tables or boxes, standard
# headings and plain bullets, so a parser reads it in order and a person reads it quickly.
_ATS = {
    "page": dict(margin="1.7cm 1.9cm 1.7cm 1.9cm"),
    "base": dict(font="Helvetica, Arial, sans-serif", size=10, leading=1.38, ink="#000000", gap=4,
                 table_size=9.5, line="#000000", accent="#000000"),
    "footer": None,
    "css": """
h1 { font-size: 20pt; line-height: 1.15; text-align: center; margin: 0 0 3pt 0; padding: 0; }
p.contact { text-align: center; font-size: 9.5pt; margin: 0 0 8pt 0; }
h2 { font-size: 11pt; margin: 11pt 0 4pt 0; padding: 0 0 2pt 0; border-bottom: 0.75pt solid #000000; text-transform: uppercase; letter-spacing: 0.6pt; }
h3 { font-size: 10.5pt; margin: 7pt 0 1pt 0; }
h4 { font-size: 10pt; margin: 5pt 0 1pt 0; }
ul { margin: 2pt 0 5pt 0; padding-left: 14pt; }
li { margin-bottom: 1.5pt; }
pre, code { background: #ffffff; color: #000000; }
th { padding: 2pt 6pt; text-align: left; font-weight: bold; }
td { padding: 2pt 6pt; }
""",
}

_TEMPLATES: Final[dict[str, dict]] = {
    "professional": _PROFESSIONAL,
    "academic": _ACADEMIC,
    "technical": _TECHNICAL,
    "persuasive": _PERSUASIVE,
    "casual": _CASUAL,
    "ats": _ATS,
}


TEMPLATE_INFO: Final[tuple[dict[str, str], ...]] = (
    {"id": "professional", "name": "Professional", "description": "Navy headings and tables, clean business look"},
    {"id": "academic", "name": "Academic", "description": "Serif text, justified, simple ruled tables"},
    {"id": "technical", "name": "Technical", "description": "Teal section bars and dark code blocks"},
    {"id": "persuasive", "name": "Persuasive", "description": "Large bold headings and pull-quote callouts"},
    {"id": "casual", "name": "Casual", "description": "Roomy spacing and soft coloured headings"},
    {"id": "ats", "name": "ATS resume", "description": "Plain black on white, one column, safe for applicant tracking systems"},
)


def template_name(style: str | None, document_type: str | None, template: str | None = None) -> str:
    """Which template to use. An explicit choice wins (and must exist); then a resume is always
    ATS-plain; otherwise the writing style decides."""
    if template:
        if template not in _TEMPLATES:
            raise ValueError(f"Unknown template: {template}")
        return template
    if document_type in ATS_DOCUMENT_TYPES:
        return "ats"
    key = (style or "").strip().lower()
    return key if key in _TEMPLATES else "professional"


def _css(name: str) -> str:
    template = _TEMPLATES[name]
    css = _PAGE.format(**template["page"]) + _BASE.format(**template["base"]) + template["css"]
    if template["footer"]:
        css += _FOOTER_CSS.format(**template["footer"])
    return css


def _first_heading(markdown_text: str) -> str:
    match = re.search(r"^#\s+(.+?)\s*#*\s*$", markdown_text, re.MULTILINE)
    return re.sub(r"[*_`]", "", match.group(1)) if match else ""


_LIST_ITEM = re.compile(r"^\s*(?:[-*+]|\d+\.)\s")


def _separate_lists(markdown_text: str) -> str:
    """Markdown only starts a list after a blank line; models often leave it out."""
    out: list[str] = []
    fenced = prev_blank = False
    prev_item = False
    for line in markdown_text.split("\n"):
        if line.lstrip().startswith("```"):
            fenced = not fenced
        item = not fenced and bool(_LIST_ITEM.match(line))
        if item and out and not prev_blank and not prev_item:
            out.append("")
        out.append(line)
        prev_blank, prev_item = not line.strip(), item
    return "\n".join(out)


def _mark_contact_line(html: str) -> str:
    """Centre the contact line that follows the name in a resume."""
    return re.sub(r"(</h1>\s*)<p>", r'\1<p class="contact">', html, count=1)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def markdown_to_pdf(
    markdown_text: str,
    style: str | None = None,
    document_type: str | None = None,
    template: str | None = None,
) -> bytes:
    """Convert a Markdown string to PDF bytes, designed for the given style and document type."""
    from xhtml2pdf import pisa

    name = template_name(style, document_type, template)
    html_body = md_lib.markdown(
        _separate_lists(markdown_text),
        extensions=["tables", "fenced_code", "toc", "attr_list", "nl2br"],
    )
    if name == "ats":
        html_body = _mark_contact_line(html_body)

    title = _first_heading(markdown_text)
    footer = (
        ""
        if _TEMPLATES[name]["footer"] is None
        else f'<div id="footerContent">{title.replace("<", "&lt;")}  &nbsp;·&nbsp;  '
        "Page <pdf:pagenumber> of <pdf:pagecount></div>"
    )

    full_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>{_css(name)}</style>
</head>
<body>
{html_body}
{footer}
</body>
</html>"""

    buf = io.BytesIO()
    result = pisa.CreatePDF(full_html, dest=buf)
    if result.err:
        raise RuntimeError(f"PDF generation failed with {result.err} error(s).")
    return buf.getvalue()
