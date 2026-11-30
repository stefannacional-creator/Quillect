"""Find the sections of a Markdown document, and replace the body of one (QUI-031)."""

from __future__ import annotations

import re
from dataclasses import dataclass

_HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
_FENCE = re.compile(r"^\s*(```|~~~)")


@dataclass(frozen=True)
class Section:
    index: int       # position among all headings, in document order
    level: int       # 1 to 6
    heading: str     # the heading text without the # marks
    body_start: int  # character offset just after the heading line
    end: int         # character offset where the section ends (before the next heading of the same or a higher level)


def split_sections(text: str) -> list[Section]:
    """Every heading outside fenced code, with the span of text that belongs to it."""
    found: list[tuple[int, int, str, int]] = []  # (heading_line_start, level, heading, body_start)
    in_fence = False
    offset = 0
    for line in text.splitlines(keepends=True):
        stripped = line.rstrip("\r\n")
        if _FENCE.match(stripped):
            in_fence = not in_fence
        elif not in_fence:
            match = _HEADING.match(stripped)
            if match:
                found.append((offset, len(match.group(1)), match.group(2), offset + len(line)))
        offset += len(line)

    sections: list[Section] = []
    for i, (_start, level, heading, body_start) in enumerate(found):
        end = len(text)
        for next_start, next_level, _h, _b in found[i + 1 :]:
            if next_level <= level:
                end = next_start
                break
        sections.append(Section(i, level, heading, body_start, end))
    return sections


def section_body(text: str, section: Section) -> str:
    return text[section.body_start : section.end]


def replace_body(text: str, section: Section, new_body: str) -> str:
    """Put `new_body` where the section's body was, keeping the heading and everything else."""
    body = new_body.strip("\n")
    tail = "\n" if section.end < len(text) else ""
    return text[: section.body_start] + ("\n" + body + "\n" if body else "") + tail + text[section.end :]
