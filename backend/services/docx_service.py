"""Markdown to a Word document (QUI-034).

Built from Word's own styles (Heading 1, List Bullet, Table Grid and so on), so the person can
restyle the whole document in Word. No images, text boxes or columns. Anything the converter does
not know is written as plain text, never dropped.
"""

from __future__ import annotations

import io
from html.parser import HTMLParser

import markdown as md_lib
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from constants import ATS_DOCUMENT_TYPES

_SERIF_STYLES = {"academic"}


def _bottom_border(paragraph, size: int = 6) -> None:
    props = paragraph._p.get_or_add_pPr()
    borders = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    for key, value in (("w:val", "single"), ("w:sz", str(size)), ("w:space", "1"), ("w:color", "000000")):
        bottom.set(qn(key), value)
    borders.append(bottom)
    props.append(borders)


class _Builder(HTMLParser):
    def __init__(self, doc, ats: bool) -> None:
        super().__init__(convert_charrefs=True)
        self._cells: list = []
        self._rows: list[list[tuple[str, bool]]] = []
        self._cell_text = ""
        self._in_cell = False
        self.doc, self.ats = doc, ats
        self.paragraph = None
        self.bold = self.italic = self.code = 0
        self.link: str | None = None
        self.lists: list[str] = []          # "ul" / "ol", innermost last
        self.in_pre = self.in_quote = False
        self.heading: int | None = None
        self.table = None
        self.cell_is_head = False
        self.first_paragraph_after_h1 = False
        self.seen_h1 = False

    # -- helpers --
    def _list_style(self) -> str:
        base = "List Bullet" if self.lists[-1] == "ul" else "List Number"
        return base if len(self.lists) == 1 else f"{base} 2"

    def _start_paragraph(self, style: str | None = None):
        self.paragraph = self.doc.add_paragraph(style=style)
        return self.paragraph

    def _write(self, text: str) -> None:
        if not text:
            return
        if self.paragraph is None:
            if not text.strip():
                return
            style = self._list_style() if self.lists else ("Quote" if self.in_quote else None)
            self._start_paragraph(style)
        if not self.in_pre and not self.paragraph.runs:
            text = text.lstrip()
            if not text:
                return
        run = self.paragraph.add_run(text)
        run.bold = bool(self.bold) or None
        run.italic = bool(self.italic) or None
        if self.code or self.in_pre:
            run.font.name = "Courier New"
            run.font.size = Pt(9)
        if self.link:
            run.font.color.rgb = RGBColor(0x1F, 0x4E, 0x9A)
            run.underline = True

    # -- parser events --
    def handle_starttag(self, tag: str, attrs) -> None:
        attrs = dict(attrs)
        if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            level = int(tag[1])
            self.heading = level
            self.paragraph = self.doc.add_heading(level=min(level, 4))
            if self.ats:
                if level == 1:
                    self.paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    self.seen_h1 = True
                    self.first_paragraph_after_h1 = True
                elif level == 2:
                    _bottom_border(self.paragraph)
        elif tag == "p":
            if self.table is not None:
                pass  # table text is collected cell by cell
            elif self.lists or self.in_quote:
                pass  # text inside a list item or quote joins that paragraph
            else:
                self.paragraph = self.doc.add_paragraph()
                if self.ats and self.first_paragraph_after_h1:
                    self.paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    self.first_paragraph_after_h1 = False
        elif tag in ("ul", "ol"):
            self.lists.append(tag)
        elif tag == "li":
            self.paragraph = self.doc.add_paragraph(style=self._list_style())
        elif tag in ("strong", "b"):
            self.bold += 1
        elif tag in ("em", "i"):
            self.italic += 1
        elif tag == "code":
            self.code += 1
        elif tag == "a":
            self.link = attrs.get("href") or ""
        elif tag == "pre":
            self.in_pre = True
            self.paragraph = self.doc.add_paragraph()
        elif tag == "blockquote":
            self.in_quote = True
        elif tag == "br":
            if self.paragraph is not None:
                self.paragraph.add_run().add_break()
        elif tag == "hr":
            _bottom_border(self.doc.add_paragraph())
        elif tag == "table":
            self.table = "open"
            self._rows = []
        elif tag == "tr":
            self._cells = []
        elif tag in ("td", "th"):
            self.cell_is_head = tag == "th"
            self._cell_text = ""
            self._in_cell = True

    def _trim(self) -> None:
        """No trailing space at the end of a block."""
        if self.paragraph is not None and self.paragraph.runs and not self.in_pre:
            last = self.paragraph.runs[-1]
            last.text = last.text.rstrip()

    def handle_endtag(self, tag: str) -> None:
        if tag in ("h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "blockquote"):
            self._trim()
        if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
            self.heading = None
            self.paragraph = None
        elif tag == "p":
            if not (self.lists or self.in_quote) and self.table is None:
                self.paragraph = None
        elif tag in ("ul", "ol"):
            if self.lists:
                self.lists.pop()
            self.paragraph = None
        elif tag == "li":
            self.paragraph = None
        elif tag in ("strong", "b"):
            self.bold = max(0, self.bold - 1)
        elif tag in ("em", "i"):
            self.italic = max(0, self.italic - 1)
        elif tag == "code":
            self.code = max(0, self.code - 1)
        elif tag == "a":
            if self.link:
                self._write(f" ({self.link})")
            self.link = None
        elif tag == "pre":
            self.in_pre = False
            self.paragraph = None
        elif tag == "blockquote":
            self.in_quote = False
            self.paragraph = None
        elif tag in ("td", "th"):
            self._in_cell = False
            self._cells.append((self._cell_text.strip(), self.cell_is_head))
        elif tag == "tr":
            if self._cells:
                self._rows.append(self._cells)
        elif tag == "table":
            self._flush_table()
            self.table = None

    def handle_data(self, data: str) -> None:
        if self.table is not None and self._in_cell:
            self._cell_text += data
            return
        if self.table is not None:
            return
        if self.in_pre:
            self._write(data)
            return
        self._write(" ".join(data.split()) if data.strip() else (" " if self.paragraph is not None else ""))

    def _flush_table(self) -> None:
        rows = self._rows
        if not rows:
            return
        columns = max(len(r) for r in rows)
        table = self.doc.add_table(rows=len(rows), cols=columns)
        table.style = "Table Grid"
        for r, cells in enumerate(rows):
            for c in range(columns):
                text, head = cells[c] if c < len(cells) else ("", False)
                paragraph = table.cell(r, c).paragraphs[0]
                run = paragraph.add_run(text)
                run.bold = True if head else None
        self.doc.add_paragraph()


def _apply_fonts(doc, ats: bool, style: str | None) -> None:
    normal = doc.styles["Normal"]
    if ats:
        normal.font.name, normal.font.size = "Calibri", Pt(10.5)
    elif (style or "").lower() in _SERIF_STYLES:
        normal.font.name, normal.font.size = "Times New Roman", Pt(12)
    else:
        normal.font.name, normal.font.size = "Calibri", Pt(11)
    for name in ("Heading 1", "Heading 2", "Heading 3", "Heading 4"):
        heading = doc.styles[name]
        heading.font.name = normal.font.name
        heading.font.color.rgb = RGBColor(0, 0, 0) if ats else heading.font.color.rgb
    if ats:
        doc.styles["Heading 1"].font.size = Pt(20)
        doc.styles["Heading 2"].font.size = Pt(11)
        doc.styles["Heading 2"].font.all_caps = True
    section = doc.sections[0]
    margin = Cm(1.9) if ats else Cm(2.4)
    section.left_margin = section.right_margin = margin
    section.top_margin = section.bottom_margin = Cm(1.8) if ats else Cm(2.2)


def markdown_to_docx(markdown_text: str, style: str | None = None, document_type: str | None = None) -> bytes:
    """Convert Markdown to the bytes of a .docx file."""
    ats = document_type in ATS_DOCUMENT_TYPES
    html = md_lib.markdown(markdown_text, extensions=["tables", "fenced_code", "nl2br"])
    doc = Document()
    _apply_fonts(doc, ats, style)
    builder = _Builder(doc, ats)
    builder.feed(html)
    builder.close()
    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()
