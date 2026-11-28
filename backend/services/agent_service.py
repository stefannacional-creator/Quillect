"""
agent_service.py
----------------
Orchestrates the agentic document generation loop using LangChain.

Architecture:
  - Skills (semantic layer): YAML files in backend/skills/ declare name,
    description (injected into system prompt), and which tools they expose.
  - Tools (execution layer): Python functions in backend/tools/ registered
    via @tool decorator. The agent binds only tools declared in loaded skills.

Flow:
  1. Agent loads all skill YAMLs at startup, builds system prompt + tool list.
  2. LLM calls tools iteratively (plan -> write sections -> finalize).
  3. Each tool call / result is yielded as an SSE event for the frontend.
  4. When finalize_document is called the assembled Markdown is yielded
     as a "complete" event.
"""

from __future__ import annotations

from typing import Any, AsyncGenerator

from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)

import tools.document_tools  # noqa: F401 - triggers @tool registration
from services.llm_service import get_llm
from skills._loader import load_skills, build_system_prompt, collect_tool_names
from tools._registry import get_definitions, execute
from tools.document_tools import DocumentBuilder


# ---------------------------------------------------------------------------
# Agent
# ---------------------------------------------------------------------------


class DocumentAgent:
    MAX_ITERATIONS = 30

    def __init__(self) -> None:
        skills = load_skills()
        self._system_prompt = build_system_prompt(skills)
        tool_names = collect_tool_names(skills)
        llm = get_llm()
        self.model = llm.bind_tools(get_definitions(tool_names))

    async def run(
        self,
        title: str,
        document_type: str,
        topic: str,
        style: str,
        additional_instructions: str | None = None,
        reference_content: str | None = None,
        url_reference: str | None = None,
    ) -> AsyncGenerator[dict, None]:
        """Yield SSE event dicts as the agent builds the document."""

        builder = DocumentBuilder(title=title, document_type=document_type, style=style)

        extra = (
            f"\n\nAdditional instructions: {additional_instructions}"
            if additional_instructions
            else ""
        )

        reference_block = (
            f"\n\n---\n## REFERENCE DOCUMENT\nUse the following uploaded document as your primary reference. "
            f"Base the content, structure, and key points of your output on this material:\n\n{reference_content}\n---"
            if reference_content
            else ""
        )

        url_block = (
            f"\n\n---\n## URL REFERENCE\nThe user has provided the following URL as a reference. "
            f"Call the `fetch_webpage` tool with this URL before writing content:\n{url_reference}\n---"
            if url_reference
            else ""
        )

        user_message = (
            f"Create a **{style}** *{document_type}* document titled: \"{title}\".\n\n"
            f"Topic / Description:\n{topic}{extra}{reference_block}{url_block}\n\n"
            "Remember the required process:\n"
            "1. Plan the full outline first.\n"
            "2. Write every section with rich, detailed Markdown content.\n"
            "3. Call finalize_document when all sections are complete."
        )

        messages: list = [
            SystemMessage(content=self._system_prompt),
            HumanMessage(content=user_message),
        ]

        for _ in range(self.MAX_ITERATIONS):
            response: AIMessage = await self.model.ainvoke(messages)
            messages.append(response)

            # No tool calls -> agent finished (or gave up early)
            if not response.tool_calls:
                if not builder.finalized:
                    yield {"type": "complete", "document": builder.compile_document()}
                break

            for tool_call in response.tool_calls:
                name: str = tool_call["name"]
                args: dict[str, Any] = tool_call["args"]
                call_id: str = tool_call["id"]

                yield {"type": "tool_call", "name": name, "args": _safe_args(name, args)}

                result_str, event = execute(name, args, builder)

                if event:
                    yield event

                yield {"type": "tool_result", "name": name, "result": result_str[:300]}

                messages.append(ToolMessage(content=result_str, tool_call_id=call_id))

                # Stop as soon as the document is finalized
                if name == "finalize_document" and builder.finalized:
                    yield {"type": "complete", "document": builder.final_document}
                    return

        # Safety net - compile whatever was written if not yet finalized
        if not builder.finalized:
            yield {"type": "complete", "document": builder.compile_document()}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _safe_args(name: str, args: dict[str, Any]) -> dict[str, Any]:
    """Return a display-safe version of tool args (truncate long strings)."""
    safe: dict[str, Any] = {}
    for key, value in args.items():
        if isinstance(value, str) and len(value) > 200:
            safe[key] = value[:200] + "..."
        elif key == "sections" and isinstance(value, list):
            safe[key] = [{"id": s.get("id"), "heading": s.get("heading")} for s in value]
        else:
            safe[key] = value
    return safe


# ---------------------------------------------------------------------------
# Backward-compat alias used by routes/generate.py
# ---------------------------------------------------------------------------

DocumentAgent.generate = DocumentAgent.run  # type: ignore[attr-defined]
DocumentAgentService = DocumentAgent
