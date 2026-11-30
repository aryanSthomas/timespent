from __future__ import annotations

"""
APScheduler-based nightly summary job.

This module sets up an AsyncIOScheduler that runs every night at the
configured hour/minute (UTC) and generates DailySummary records for
all users who have session data for the previous day.

Usage — called from app/main.py lifespan (optional) or run standalone:

    python -m app.services.scheduler
"""

import asyncio
import logging
from datetime import date, datetime, timedelta, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import func, select

from app.config import settings
from app.database import AsyncSessionLocal
from app.models import DailySummary, Session, User
from app.services.ai_summary import generate_summary

logger = logging.getLogger(__name__)


async def _generate_for_user(user: User, target_date: date) -> None:
    """Generate and persist a DailySummary for a single user and date."""
    async with AsyncSessionLocal() as db:
        # Check if summary already exists
        existing = await db.execute(
            select(DailySummary).where(
                DailySummary.user_id == user.id,
                DailySummary.date == target_date,
            )
        )
        if existing.scalar_one_or_none() is not None:
            logger.debug("Summary already exists for user %s on %s — skipping.", user.id, target_date)
            return

        # Fetch session data
        sessions_q = select(Session).where(
            Session.user_id == user.id,
            func.date(Session.started_at) == target_date,
        )
        sessions_result = await db.execute(sessions_q)
        sessions = sessions_result.scalars().all()

        if not sessions:
            logger.debug("No sessions for user %s on %s — skipping.", user.id, target_date)
            return

        # Aggregate domains
        domain_totals: dict[str, int] = {}
        for s in sessions:
            domain_totals[s.domain] = domain_totals.get(s.domain, 0) + s.duration_seconds
        total_seconds = sum(domain_totals.values())
        top_domains_raw = [{"domain": d, "total_seconds": t} for d, t in domain_totals.items()]

        # Build AI summary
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
        ai_text = await generate_summary(date_str=str(target_date), sessions=sessions_data)

        summary = DailySummary(
            user_id=user.id,
            date=target_date,
            ai_summary=ai_text,
            top_domains=top_domains_raw,
            total_seconds=total_seconds,
            generated_at=datetime.now(tz=timezone.utc),
        )
        db.add(summary)
        await db.commit()
        logger.info("Generated summary for user %s on %s.", user.id, target_date)


async def nightly_summary_job() -> None:
    """
    Main scheduled job: generate summaries for all users for yesterday.
    Runs at settings.nightly_summary_hour:nightly_summary_minute UTC.
    """
    target_date = date.today() - timedelta(days=1)
    logger.info("Running nightly summary job for %s …", target_date)

    async with AsyncSessionLocal() as db:
        users_result = await db.execute(select(User))
        users = users_result.scalars().all()

    logger.info("Processing %d users.", len(users))
    for user in users:
        try:
            await _generate_for_user(user, target_date)
        except Exception as exc:
            logger.error("Failed to generate summary for user %s: %s", user.id, exc)

    logger.info("Nightly summary job complete.")


def create_scheduler() -> AsyncIOScheduler:
    """Create and return a configured AsyncIOScheduler (not yet started)."""
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        nightly_summary_job,
        trigger=CronTrigger(
            hour=settings.nightly_summary_hour,
            minute=settings.nightly_summary_minute,
            timezone="UTC",
        ),
        id="nightly_summary",
        name="Nightly AI Summary Generation",
        replace_existing=True,
        misfire_grace_time=3600,  # allow up to 1h late start
    )
    return scheduler


# ---------------------------------------------------------------------------
# Standalone runner
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    scheduler = create_scheduler()
    scheduler.start()
    logger.info(
        "Scheduler started. Next run: %s",
        scheduler.get_job("nightly_summary").next_run_time,
    )
    try:
        asyncio.get_event_loop().run_forever()
    except (KeyboardInterrupt, SystemExit):
        scheduler.shutdown()
