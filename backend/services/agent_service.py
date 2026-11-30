"""
agent_service.py
----------------
Orchestrates the agentic document generation loop using LangChain.

Flow:
  1. Send user request to the LLM along with tool definitions.
  2. The LLM calls tools iteratively (plan â†’ write sections â†’ finalize).
  3. Each tool call / result is yielded as an SSE event so the frontend
     can display live progress.
  4. When finalize_document is called the assembled Markdown is yielded
     as a "complete" event.
"""

from __future__ import annotations

from typing import Any, AsyncGenerator

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)

from constants import ATS_DOCUMENT_TYPES
from services.llm_service import get_llm
from tools.document_tools import DocumentBuilder, execute_tool, get_tool_definitions

# ---------------------------------------------------------------------------
# Agent system prompt
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """\
You are an expert professional document writer and formatter. \
Your goal is to produce comprehensive, polished, and beautifully structured documents.

## STRICT PROCESS â€” follow this order:
1. Call `plan_document_outline` FIRST to define every section.
2. Call `write_section` for EVERY section in the outline â€” do not skip any.
3. Call `finalize_document` LAST to compile the complete document.

## WRITING REQUIREMENTS:
- Every section must be **comprehensive** (300â€“600 words minimum).
- Use rich Markdown inside every section's content field:
  - `###` subheadings to break up long sections
  - **bold** for key terms and emphasis
  - *italic* for secondary emphasis, terminology, or titles
  - Bullet lists (`-`) for unordered items
  - Numbered lists (`1.`) for sequential steps or ranked items
  - Markdown tables (`| Header | Header |\\n|---|---|`) for comparative/tabular data
  - Blockquotes (`> text`) for key insights, quotes, callouts, warnings, or tips
  - ` ```code``` ` blocks for any technical content or examples
- Maintain a consistent, appropriate tone throughout (matching the requested style).
- Include concrete examples, data, and actionable recommendations where relevant.
- After writing ALL sections, you MUST call `finalize_document` â€” never stop without it.
"""


# Resumes are read by applicant tracking systems first, so they follow different rules from
# the long-form default above.
RESUME_RULES = (
    "\n\nThis is a RESUME. It overrides the section length and formatting rules above:\n"
    "- Plain, ATS-friendly Markdown: `# Full name`, then ONE contact line (city | email | phone | link), then `##` sections with standard names: Summary, Skills, Experience, Education (optionally Certifications, Projects).\n"
    "- Under Experience use `###` for 'Job title, Company', an italic line for place and dates, then `-` bullets that start with an action verb and carry a number or result where the brief gives one.\n"
    "- No tables, columns, images, emoji or code blocks. Put a blank line before every list.\n"
    "- Short: sections are a few lines or bullets, the whole resume fits one or two pages.\n"
    "- Use the exact keywords from the brief and any reference. Never invent employers, dates, degrees or figures; leave out what was not given.\n"
    "- Copy the name, contact line, job titles, companies and dates exactly as given in RESUME DETAILS. Do not add skills, tools or achievements that are not in them."
)


# ---------------------------------------------------------------------------
# Agent service
# ---------------------------------------------------------------------------


class DocumentAgentService:
    MAX_ITERATIONS = 30

    def __init__(self, llm: BaseChatModel | None = None) -> None:
        resolved_llm: BaseChatModel = llm if llm is not None else get_llm()
        self.model = resolved_llm.bind_tools(get_tool_definitions())

    async def generate(
        self,
        title: str,
        document_type: str,
        topic: str,
        style: str,
        additional_instructions: str | None,
        reference_content: str | None = None,
        resume: dict | None = None,
    ) -> AsyncGenerator[dict, None]:
        """Yield SSE event dicts as the agent builds the document."""

        builder = DocumentBuilder(title=title, document_type=document_type, style=style)
        # The job runner reads these to save progress, to keep partial work and to count tokens
        # even when the run is stopped or fails (QUI-035).
        self.builder = builder
        self.input_tokens = 0
        self.output_tokens = 0

        resume_note = ""
        if resume and resume.get("outline"):
            builder.plan_outline(title, document_type, resume["outline"])
            for section_id, section in (resume.get("sections") or {}).items():
                builder.sections[section_id] = section
                if section_id not in builder.order:
                    builder.order.append(section_id)
            done = [builder.sections[i]["heading"] for i in builder.order if i in builder.sections]
            todo = [s["heading"] for s in resume["outline"] if s["id"] not in builder.sections]
            resume_note = (
                "\n\nThis run RESUMES an interrupted one. The outline is already planned and these sections are "
                f"already written, so do NOT plan again and do NOT rewrite them: {', '.join(done) or 'none'}.\n"
                f"Write ONLY the remaining sections ({', '.join(todo) or 'none'}), then call finalize_document."
            )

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

        user_message = (
            f"Create a **{style}** *{document_type}* document titled: \"{title}\".\n\n"
            f"Topic / Description:\n{topic}{extra}{reference_block}\n\n"
            "Remember the required process:\n"
            "1. Plan the full outline first.\n"
            "2. Write every section with rich, detailed Markdown content.\n"
            "3. Call finalize_document when all sections are complete."
            + (RESUME_RULES if document_type in ATS_DOCUMENT_TYPES else "")
            + resume_note
        )

        messages: list = [
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(content=user_message),
        ]

        input_tokens: int = int(0)
        output_tokens: int = int(0)

        for _ in range(self.MAX_ITERATIONS):
            response: AIMessage = await self.model.ainvoke(messages)
            messages.append(response)
            # Accumulate token usage from this response
            if response.usage_metadata:
                input_tokens += int(response.usage_metadata.get("input_tokens", 0))
                output_tokens += int(response.usage_metadata.get("output_tokens", 0))
                self.input_tokens, self.output_tokens = input_tokens, output_tokens
            # No tool calls â†’ agent finished (or gave up early)
            if not response.tool_calls:
                if not builder.finalized:
                    yield {"type": "complete", "document": builder.compile_document()}
                break

            for tool_call in response.tool_calls:
                name: str = tool_call["name"]
                args: dict[str, Any] = tool_call["args"]  # already a parsed dict
                call_id: str = tool_call["id"]

                # Stream tool call event to frontend
                yield {"type": "tool_call", "name": name, "args": _safe_args(name, args)}

                result_str, event = execute_tool(name, args, builder)

                if event:
                    yield event

                yield {
                    "type": "tool_result",
                    "name": name,
                    "result": result_str[:300],
                }

                messages.append(
                    ToolMessage(content=result_str, tool_call_id=call_id)
                )

                # Stop as soon as the document is finalized
                if name == "finalize_document" and builder.finalized:
                    yield {"type": "complete", "document": builder.final_document}
                    yield {
                        "type": "usage",
                        "input_tokens": int(input_tokens),
                        "output_tokens": int(output_tokens),
                        "total_tokens": int(input_tokens + output_tokens),
                    }
                    return

        # Safety net â€” compile whatever was written if not yet finalized
        if not builder.finalized:
            yield {"type": "complete", "document": builder.compile_document()}
        yield {
            "type": "usage",
            "input_tokens": int(input_tokens),
            "output_tokens": int(output_tokens),
            "total_tokens": int(input_tokens + output_tokens),
        }

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _safe_args(name: str, args: dict[str, Any]) -> dict[str, Any]:
    """Return a display-safe version of tool args (truncate long strings)."""
    safe: dict[str, Any] = {}
    for key, value in args.items():
        if isinstance(value, str) and len(value) > 200:
            safe[key] = value[:200] + "â€¦"
        elif key == "sections" and isinstance(value, list):
            safe[key] = [
                {"id": s.get("id"), "heading": s.get("heading")} for s in value
            ]
        else:
            safe[key] = value
    return safe
