from __future__ import annotations

from pathlib import Path

import yaml

SKILLS_DIR = Path(__file__).parent


def load_skills() -> list[dict]:
    """Load all .yml skill files from the skills directory, sorted by filename."""
    skills = []
    for path in sorted(SKILLS_DIR.glob("*.yml")):
        with open(path) as f:
            skills.append(yaml.safe_load(f))
    return skills


def build_system_prompt(skills: list[dict]) -> str:
    base = (
        "You are an expert professional document writer and formatter. "
        "Your goal is to produce comprehensive, polished, and beautifully structured documents.\n\n"
    )
    return base + "\n\n".join(s["description"] for s in skills)


def collect_tool_names(skills: list[dict]) -> list[str]:
    """Return deduplicated ordered list of tool names declared across all skills."""
    names: list[str] = []
    for s in skills:
        names.extend(s.get("tools") or [])
    return list(dict.fromkeys(names))
