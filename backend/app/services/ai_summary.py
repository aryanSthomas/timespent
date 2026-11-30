from __future__ import annotations

import json
import logging
from typing import Any

from app.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Prompt template
# ---------------------------------------------------------------------------
PROMPT_TEMPLATE = """\
You are a productivity coach. Analyze the following web browsing data for {date}:

{sessions_json}

Write a concise daily summary (3-4 paragraphs) covering:
1. Total time online and peak usage hours
2. Top domains and category breakdown (work/social/entertainment/news)
3. Productivity assessment with a score out of 10
4. One actionable improvement suggestion

Format as clean prose. Be encouraging but honest.\
"""


def _build_prompt(date_str: str, sessions: list[dict[str, Any]]) -> str:
    sessions_json = json.dumps(sessions, indent=2, default=str)
    return PROMPT_TEMPLATE.format(date=date_str, sessions_json=sessions_json)


# ---------------------------------------------------------------------------
# Gemini provider
# ---------------------------------------------------------------------------
async def _call_gemini(prompt: str) -> str:
    """Call Google Gemini Flash and return the text response."""
    import asyncio
    import google.generativeai as genai  # type: ignore

    genai.configure(api_key=settings.gemini_api_key)
    loop = asyncio.get_event_loop()

    last_exc: Exception | None = None
    for model_name in ("gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-flash-latest"):
        try:
            model = genai.GenerativeModel(model_name)
            response = await loop.run_in_executor(
                None,
                lambda m=model: m.generate_content(
                    prompt,
                    generation_config=genai.types.GenerationConfig(
                        temperature=0.7,
                        max_output_tokens=4096,
                    ),
                ),
            )
            return response.text.strip()
        except Exception as exc:
            last_exc = exc
            logger.warning("Gemini model %s failed (%s); trying next.", model_name, exc)

    assert last_exc is not None
    raise last_exc


# ---------------------------------------------------------------------------
# OpenAI provider
# ---------------------------------------------------------------------------
async def _call_openai(prompt: str) -> str:
    """Call OpenAI GPT-4o-mini and return the text response."""
    from openai import AsyncOpenAI

    client = AsyncOpenAI(api_key=settings.openai_api_key)
    response = await client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {
                "role": "system",
                "content": "You are a productivity coach who analyzes web browsing habits.",
            },
            {"role": "user", "content": prompt},
        ],
        temperature=0.7,
        max_tokens=1024,
    )
    content = response.choices[0].message.content
    return (content or "").strip()


# ---------------------------------------------------------------------------
# Fallback plain-text summary (no AI keys configured)
# ---------------------------------------------------------------------------
def _fallback_summary(date_str: str, sessions: list[dict[str, Any]]) -> str:
    total_seconds = sum(s.get("duration_seconds", 0) for s in sessions)
    hours, rem = divmod(total_seconds, 3600)
    minutes = rem // 60

    domain_totals: dict[str, int] = {}
    for s in sessions:
        domain_totals[s["domain"]] = domain_totals.get(s["domain"], 0) + s.get("duration_seconds", 0)

    top = sorted(domain_totals.items(), key=lambda x: x[1], reverse=True)[:5]
    top_str = ", ".join(f"{d} ({t // 60}m)" for d, t in top)

    return (
        f"**Daily Summary for {date_str}**\n\n"
        f"You spent a total of **{hours}h {minutes}m** online today. "
        f"Your most visited sites were: {top_str}.\n\n"
        f"*(AI summary unavailable — configure GEMINI_API_KEY or OPENAI_API_KEY for detailed insights.)*"
    )


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------
async def generate_summary(date_str: str, sessions: list[dict[str, Any]]) -> str:
    """
    Generate an AI-powered daily summary.

    Priority:
    1. Google Gemini 2.0 Flash  (if GEMINI_API_KEY is set)
    2. OpenAI GPT-4o-mini       (if OPENAI_API_KEY is set)
    3. Plain-text fallback
    """
    prompt = _build_prompt(date_str, sessions)

    if settings.gemini_api_key:
        try:
            logger.info("Generating summary with Gemini for %s", date_str)
            return await _call_gemini(prompt)
        except Exception as exc:
            logger.warning("Gemini failed (%s); falling back to OpenAI.", exc)

    if settings.openai_api_key:
        try:
            logger.info("Generating summary with OpenAI for %s", date_str)
            return await _call_openai(prompt)
        except Exception as exc:
            logger.warning("OpenAI also failed (%s); using plain-text fallback.", exc)

    logger.info("No AI keys configured. Using plain-text fallback for %s", date_str)
    return _fallback_summary(date_str, sessions)
