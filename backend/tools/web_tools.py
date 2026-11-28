"""
web_tools.py
------------
Web scraper tool registered via the @tool decorator.
Allows the agent to fetch readable text content from a URL.
"""

from __future__ import annotations

import httpx
from bs4 import BeautifulSoup

from tools._registry import tool

MAX_CHARS = 10_000


@tool({
    "type": "function",
    "function": {
        "name": "fetch_webpage",
        "description": (
            "Fetch the full readable text content of a web page by URL. "
            "Use this when the user provides a URL as a reference source. "
            "Returns plain text with HTML stripped."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "url": {
                    "type": "string",
                    "description": "The full URL of the web page to fetch.",
                }
            },
            "required": ["url"],
        },
    },
})
def fetch_webpage(builder, url: str) -> str:
    try:
        response = httpx.get(
            url,
            timeout=15,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; DocumentAgent/1.0)"},
        )
        response.raise_for_status()
        soup = BeautifulSoup(response.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer", "header"]):
            tag.decompose()
        text = soup.get_text(separator="\n", strip=True)
        if len(text) > MAX_CHARS:
            text = text[:MAX_CHARS] + "\n\n[Content truncated...]"
        return text
    except Exception as e:
        return f"Error fetching {url}: {e}"
