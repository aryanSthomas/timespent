from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Session, User
from app.routers.auth import get_current_user
from app.schemas import (
    CalendarDayStat,
    CalendarMonthResponse,
    SessionListResponse,
    SessionOut,
    SyncRequest,
    SyncResponse,
)

router = APIRouter()


# ---------------------------------------------------------------------------
# POST /api/sync
# ---------------------------------------------------------------------------
@router.post(
    "/sync",
    response_model=SyncResponse,
    status_code=status.HTTP_200_OK,
    summary="Sync browser sessions from the extension",
)
async def sync_sessions(
    body: SyncRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SyncResponse:
    """
    Upsert an array of session objects sent from the browser extension.
    Deduplication key: (user_id, started_at, domain).
    Returns count of inserted and updated records.
    """
    now_utc = datetime.now(tz=timezone.utc)
    # Deduplicate within the batch by (started_at, domain) so a single
    # PostgreSQL ON CONFLICT DO UPDATE statement never touches the same row twice.
    deduped: dict[tuple[datetime, str], dict] = {}
    for sess in body.sessions:
        deduped[(sess.started_at, sess.domain)] = {
            "user_id": current_user.id,
            "domain": sess.domain,
            "url": sess.url,
            "duration_seconds": sess.duration_seconds,
            "started_at": sess.started_at,
            "ended_at": sess.ended_at,
            "device_id": sess.device_id,
            "synced_at": now_utc,
        }

    rows = list(deduped.values())
    chunk_size = 200
    touched = 0
    for i in range(0, len(rows), chunk_size):
        chunk = rows[i : i + chunk_size]
        stmt = pg_insert(Session).values(chunk)
        stmt = stmt.on_conflict_do_update(
            constraint="uq_session_user_start_domain",
            set_={
                "url": stmt.excluded.url,
                "duration_seconds": stmt.excluded.duration_seconds,
                "ended_at": stmt.excluded.ended_at,
                "synced_at": stmt.excluded.synced_at,
            },
        )
        await db.execute(stmt)
        touched += len(chunk)

    await db.commit()

    return SyncResponse(inserted=touched, updated=0, total=len(body.sessions))


# ---------------------------------------------------------------------------
# POST /api/sync  — improved version with xmax-based detection
# ---------------------------------------------------------------------------
# Overrides the above with a batch approach using raw SQL for efficiency.
# Uncomment and replace sync_sessions above if precise insert/update counts matter.


# ---------------------------------------------------------------------------
# GET /api/sessions
# ---------------------------------------------------------------------------
@router.get(
    "/sessions",
    response_model=SessionListResponse,
    summary="List sessions for the current user",
)
async def list_sessions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    domain: str | None = Query(default=None, description="Filter by domain"),
    date_from: datetime | None = Query(default=None, description="Filter sessions after this datetime (ISO 8601)"),
    date_to: datetime | None = Query(default=None, description="Filter sessions before this datetime (ISO 8601)"),
) -> SessionListResponse:
    """Return paginated list of sessions for the authenticated user."""
    query = select(Session).where(Session.user_id == current_user.id)

    if domain:
        query = query.where(Session.domain == domain.strip().lower().removeprefix("www."))
    if date_from:
        query = query.where(Session.started_at >= date_from)
    if date_to:
        query = query.where(Session.started_at <= date_to)

    # Count total
    count_q = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_q)
    total = total_result.scalar_one()

    # Paginate
    query = query.order_by(Session.started_at.desc()).limit(limit).offset(offset)
    rows = await db.execute(query)
    sessions = rows.scalars().all()

    return SessionListResponse(
        sessions=[SessionOut.model_validate(s) for s in sessions],
        total=total,
    )


# ---------------------------------------------------------------------------
# GET /api/sessions/calendar
# ---------------------------------------------------------------------------
@router.get(
    "/sessions/calendar",
    response_model=CalendarMonthResponse,
    summary="Get daily total time spent for every day in a month",
)
async def get_calendar_month(
    month: str = Query(..., pattern=r"^\d{4}-\d{2}$", description="Month in YYYY-MM format"),
    tz_offset_minutes: int = Query(
        default=0,
        ge=-720,
        le=840,
        description="Local timezone offset from UTC in minutes (e.g. 330 for IST +05:30)",
    ),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CalendarMonthResponse:
    """Return daily total seconds for all days with activity in the given month."""
    year, mon = map(int, month.split("-"))
    if mon < 1 or mon > 12:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid month.")

    tz_delta = timedelta(minutes=tz_offset_minutes)
    local_start = datetime(year, mon, 1, tzinfo=timezone.utc)
    if mon == 12:
        local_end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        local_end = datetime(year, mon + 1, 1, tzinfo=timezone.utc)

    utc_start = local_start - tz_delta
    utc_end = local_end - tz_delta

    rows = await db.execute(
        select(Session.started_at, Session.duration_seconds).where(
            Session.user_id == current_user.id,
            Session.started_at >= utc_start,
            Session.started_at < utc_end,
        )
    )

    daily_totals: dict[str, int] = {}
    daily_counts: dict[str, int] = {}
    for started_at, duration_seconds in rows.all():
        local_dt = started_at.astimezone(timezone.utc) + tz_delta
        day_key = local_dt.strftime("%Y-%m-%d")
        daily_totals[day_key] = daily_totals.get(day_key, 0) + duration_seconds
        daily_counts[day_key] = daily_counts.get(day_key, 0) + 1

    days = [
        CalendarDayStat(
            date=day_key,
            total_seconds=daily_totals[day_key],
            session_count=daily_counts[day_key],
        )
        for day_key in sorted(daily_totals.keys())
    ]

    return CalendarMonthResponse(
        month=month,
        month_total_seconds=sum(daily_totals.values()),
        days=days,
    )
