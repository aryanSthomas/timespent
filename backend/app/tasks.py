from __future__ import annotations

"""
Celery task definitions for TimeSpent.

These tasks provide an alternative to APScheduler and can be triggered
on-demand (e.g., enqueued from an API endpoint) or via Celery Beat.
"""

import asyncio
import logging
from datetime import date, datetime, timedelta, timezone

from celery import Celery, Task  # type: ignore

from app.config import settings

logger = logging.getLogger(__name__)

celery_app = Celery(
    "timespent",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    beat_schedule={
        "nightly-summary": {
            "task": "app.tasks.generate_nightly_summaries",
            "schedule": {
                "hour": settings.nightly_summary_hour,
                "minute": settings.nightly_summary_minute,
            },
        }
    },
)


def _run_async(coro) -> None:
    """Helper to run an async coroutine from a sync Celery task."""
    loop = asyncio.new_event_loop()
    try:
        loop.run_until_complete(coro)
    finally:
        loop.close()


@celery_app.task(
    name="app.tasks.generate_daily_summary_for_user",
    bind=True,
    max_retries=3,
    default_retry_delay=60,
)
def generate_daily_summary_for_user(self: Task, user_id: str, date_str: str) -> dict:
    """
    Generate (or regenerate) a DailySummary for a specific user and date.

    Args:
        user_id: UUID string of the user.
        date_str: ISO date string (YYYY-MM-DD).

    Returns:
        Dict with 'status' and 'summary_id'.
    """
    import uuid
    from sqlalchemy import func, select

    from app.database import AsyncSessionLocal
    from app.models import DailySummary, Session, User
    from app.services.ai_summary import generate_summary

    target_date = date.fromisoformat(date_str)
    target_uuid = uuid.UUID(user_id)

    async def _inner():
        async with AsyncSessionLocal() as db:
            user_result = await db.execute(select(User).where(User.id == target_uuid))
            user = user_result.scalar_one_or_none()
            if user is None:
                return {"status": "error", "detail": "User not found"}

            # Fetch sessions for the date
            sessions_q = select(Session).where(
                Session.user_id == target_uuid,
                func.date(Session.started_at) == target_date,
            )
            sessions_result = await db.execute(sessions_q)
            sessions = sessions_result.scalars().all()

            if not sessions:
                return {"status": "skipped", "detail": "No session data for this date"}

            # Aggregate
            domain_totals: dict[str, int] = {}
            for s in sessions:
                domain_totals[s.domain] = domain_totals.get(s.domain, 0) + s.duration_seconds
            total_seconds = sum(domain_totals.values())
            top_domains_raw = [
                {"domain": d, "total_seconds": t} for d, t in domain_totals.items()
            ]

            sessions_data = [
                {
                    "domain": s.domain,
                    "url": s.url,
                    "duration_seconds": s.duration_seconds,
                    "started_at": s.started_at.isoformat(),
                    "ended_at": s.ended_at.isoformat() if s.ended_at else None,
                }
                for s in sessions
            ]

            ai_text = await generate_summary(date_str=date_str, sessions=sessions_data)
            now_utc = datetime.now(tz=timezone.utc)

            # Upsert summary
            existing_q = await db.execute(
                select(DailySummary).where(
                    DailySummary.user_id == target_uuid,
                    DailySummary.date == target_date,
                )
            )
            existing = existing_q.scalar_one_or_none()

            if existing:
                existing.ai_summary = ai_text
                existing.top_domains = top_domains_raw
                existing.total_seconds = total_seconds
                existing.generated_at = now_utc
                await db.commit()
                return {"status": "updated", "summary_id": existing.id}
            else:
                summary = DailySummary(
                    user_id=target_uuid,
                    date=target_date,
                    ai_summary=ai_text,
                    top_domains=top_domains_raw,
                    total_seconds=total_seconds,
                    generated_at=now_utc,
                )
                db.add(summary)
                await db.commit()
                await db.refresh(summary)
                return {"status": "created", "summary_id": summary.id}

    try:
        return _run_async(_inner())
    except Exception as exc:
        logger.error("Task failed for user %s / %s: %s", user_id, date_str, exc)
        raise self.retry(exc=exc)


@celery_app.task(name="app.tasks.generate_nightly_summaries")
def generate_nightly_summaries() -> dict:
    """
    Nightly Celery Beat task: enqueue per-user summary generation for yesterday.
    """
    import asyncio

    from sqlalchemy import select

    from app.database import AsyncSessionLocal
    from app.models import User

    yesterday = (date.today() - timedelta(days=1)).isoformat()

    async def _get_user_ids():
        async with AsyncSessionLocal() as db:
            result = await db.execute(select(User.id))
            return [str(row[0]) for row in result.fetchall()]

    user_ids = _run_async(_get_user_ids())

    for uid in user_ids:
        generate_daily_summary_for_user.delay(uid, yesterday)

    logger.info("Enqueued summary generation for %d users (%s).", len(user_ids), yesterday)
    return {"enqueued": len(user_ids), "date": yesterday}
