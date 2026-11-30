"""Option lists used to validate saved settings.

shortcut: these repeat DOCUMENT_TYPES and STYLES in frontend/src/utils/documentOptions.ts.
tests/test_settings.py fails if the two lists differ. If a third place needs them, serve the
lists from the API instead of copying them again.
"""

from typing import Final

DOCUMENT_TYPES: Final[tuple[str, ...]] = (
    "Business Report",
    "Technical Document",
    "Research Paper",
    "Project Proposal",
    "User Guide / Tutorial",
    "Business Plan",
    "White Paper",
    "Case Study",
    "Executive Summary",
    "Meeting Minutes",
    "Marketing Strategy",
    "Product Specification",
    "Resume (ATS)",
)

STYLES: Final[tuple[str, ...]] = (
    "professional",
    "academic",
    "technical",
    "persuasive",
    "casual",
)

# Document types that stay plain so applicant tracking systems can read them.
ATS_DOCUMENT_TYPES: Final[frozenset[str]] = frozenset({"Resume (ATS)"})
