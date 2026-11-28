from __future__ import annotations

from typing import Any, Callable

_TOOLS: dict[str, dict] = {}
_HANDLERS: dict[str, Callable] = {}


def tool(schema: dict):
    """Decorator that registers a tool's schema and handler by name."""
    def decorator(fn: Callable):
        name = schema["function"]["name"]
        _TOOLS[name] = schema
        _HANDLERS[name] = fn
        return fn
    return decorator


def get_definitions(names: list[str] | None = None) -> list[dict]:
    """Return schemas for the given tool names, or all tools if names is None."""
    if names is None:
        return list(_TOOLS.values())
    return [_TOOLS[n] for n in names if n in _TOOLS]


def execute(name: str, args: dict[str, Any], builder) -> tuple[str, dict | None]:
    """
    Run a named tool against builder.
    Returns (result_string_for_llm, optional_sse_event_dict).
    """
    if name not in _HANDLERS:
        return f"Unknown tool: {name}", None
    return _HANDLERS[name](builder, **args)
