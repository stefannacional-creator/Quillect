"""The template choice and list repair in the real pdf_service (the other tests fake the module)."""

import importlib.util
from pathlib import Path

import pytest

_spec = importlib.util.spec_from_file_location(
    "real_pdf_service", Path(__file__).resolve().parents[1] / "services" / "pdf_service.py"
)
pdf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pdf)


@pytest.mark.parametrize(
    ("style", "document_type", "expected"),
    [
        ("academic", "Research Paper", "academic"),
        ("Technical", None, "technical"),
        ("persuasive", "Marketing Strategy", "persuasive"),
        ("casual", "Meeting Minutes", "casual"),
        ("professional", "Resume (ATS)", "ats"),  # a resume is plain whatever the style
        ("academic", "Resume (ATS)", "ats"),
        (None, None, "professional"),
        ("nonsense", "Business Report", "professional"),
    ],
)
def test_template_follows_type_then_style(style, document_type, expected):
    assert pdf.template_name(style, document_type) == expected


def test_every_style_and_type_has_a_template():
    from constants import ATS_DOCUMENT_TYPES, DOCUMENT_TYPES, STYLES

    assert all(pdf.template_name(s, None) == s for s in STYLES)
    assert ATS_DOCUMENT_TYPES <= set(DOCUMENT_TYPES)


def test_a_list_straight_after_a_line_becomes_a_list():
    fixed = pdf._separate_lists("Skills\n- Python\n- SQL\n1. One\n2. Two")
    assert fixed == "Skills\n\n- Python\n- SQL\n1. One\n2. Two"


def test_lists_inside_code_fences_are_left_alone():
    text = "```\nintro\n- not a list\n```"
    assert pdf._separate_lists(text) == text
