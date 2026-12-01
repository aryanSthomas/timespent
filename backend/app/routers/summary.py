from __future__ import annotations

import json
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import DailySummary, Session, User
from app.routers.auth import get_current_user
from app.schemas import DailySummaryResponse, DomainStat, GenerateSummaryRequest

router = APIRouter()


def _build_top_domains(raw: list[dict]) -> list[DomainStat]:
    """Sort domain stats by total_seconds descending and add percentage."""
    total = sum(d["total_seconds"] for d in raw) or 1
    sorted_domains = sorted(raw, key=lambda d: d["total_seconds"], reverse=True)
    return [
        DomainStat(
            domain=d["domain"],
            total_seconds=d["total_seconds"],
            percentage=round(d["total_seconds"] / total * 100, 2),
        )
        for d in sorted_domains
    ]


async def _build_or_fetch_summary(
    target_date: date,
    current_user: User,
    db: AsyncSession,
    force: bool = False,
) -> DailySummaryResponse:
    """Core logic shared between GET and POST endpoints."""
    # Fetch existing summary
    result = await db.execute(
        select(DailySummary).where(
            DailySummary.user_id == current_user.id,
            DailySummary.date == target_date,
        )
    )
    existing: DailySummary | None = result.scalar_one_or_none()

    # Always aggregate live session data for the target date so top_domains &
    # total_seconds stay up to date as the extension syncs new sessions.
    sessions_q = select(Session).where(
        Session.user_id == current_user.id,
        func.date(Session.started_at) == target_date,
    )
    sessions_result = await db.execute(sessions_q)
    sessions = sessions_result.scalars().all()

    if not sessions and not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No session data found for {target_date}. Cannot generate summary.",
        )

    if sessions:
        domain_totals: dict[str, int] = {}
        for s in sessions:
            domain_totals[s.domain] = domain_totals.get(s.domain, 0) + s.duration_seconds
        total_seconds = sum(domain_totals.values())
        top_domains_raw = [{"domain": d, "total_seconds": t} for d, t in domain_totals.items()]
    else:
        total_seconds = existing.total_seconds
        top_domains_raw = existing.top_domains or []

    if existing and not force:
        is_fallback = bool(
            existing.ai_summary and "AI summary unavailable" in existing.ai_summary
        )
        if not is_fallback:
            if sessions and total_seconds != existing.total_seconds:
                existing.total_seconds = total_seconds
                existing.top_domains = top_domains_raw
                await db.commit()
                await db.refresh(existing)
            top_domains = _build_top_domains(top_domains_raw)
            return DailySummaryResponse(
                id=existing.id,
                date=existing.date,
                ai_summary=existing.ai_summary,
                top_domains=top_domains,
                total_seconds=total_seconds,
                generated_at=existing.generated_at,
            )

    # Build compact per-domain summary so long session lists don't bloat the AI prompt
    from app.services.ai_summary import generate_summary

    domain_sessions: dict[str, list[Session]] = {}
    for s in sessions:
        domain_sessions.setdefault(s.domain, []).append(s)

    sessions_data = [
        {
            "domain": domain,
            "total_seconds": sum(x.duration_seconds for x in items),
            "session_count": len(items),
            "first_seen": min(x.started_at for x in items).isoformat(),
            "last_seen": max((x.ended_at or x.started_at) for x in items).isoformat(),
        }
        for domain, items in sorted(
            domain_sessions.items(),
            key=lambda kv: sum(x.duration_seconds for x in kv[1]),
            reverse=True,
        )
    ]

    ai_text = await generate_summary(date_str=str(target_date), sessions=sessions_data)

    now_utc = datetime.now(tz=timezone.utc)

    if existing:
        existing.ai_summary = ai_text
        existing.top_domains = top_domains_raw
        existing.total_seconds = total_seconds
        existing.generated_at = now_utc
        await db.commit()
        await db.refresh(existing)
        summary = existing
    else:
        summary = DailySummary(
            user_id=current_user.id,
            date=target_date,
            ai_summary=ai_text,
            top_domains=top_domains_raw,
            total_seconds=total_seconds,
            generated_at=now_utc,
        )
        db.add(summary)
        await db.commit()
        await db.refresh(summary)

    top_domains = _build_top_domains(summary.top_domains or [])
    return DailySummaryResponse(
        id=summary.id,
        date=summary.date,
        ai_summary=summary.ai_summary,
        top_domains=top_domains,
        total_seconds=summary.total_seconds,
        generated_at=summary.generated_at,
    )


# ---------------------------------------------------------------------------
# GET /api/summary/daily?date=YYYY-MM-DD
# ---------------------------------------------------------------------------
@router.get(
    "/daily",
    response_model=DailySummaryResponse,
    summary="Get (or generate) the daily summary for a given date",
)
async def get_daily_summary(
    date_param: date = Query(..., alias="date", description="Date in YYYY-MM-DD format"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DailySummaryResponse:
    return await _build_or_fetch_summary(date_param, current_user, db, force=False)


# ---------------------------------------------------------------------------
# POST /api/summary/generate
# ---------------------------------------------------------------------------
@router.post(
    "/generate",
    response_model=DailySummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Force-generate (or regenerate) a daily AI summary",
)
async def generate_daily_summary(
    body: GenerateSummaryRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DailySummaryResponse:
    return await _build_or_fetch_summary(body.date, current_user, db, force=body.force)
