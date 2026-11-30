from __future__ import annotations

"""
Celery worker entry point.

Run with:
    celery -A celery_worker.celery_app worker --loglevel=info
    celery -A celery_worker.celery_app beat   --loglevel=info   # for scheduled tasks
"""

from app.tasks import celery_app  # noqa: F401 — re-export for celery CLI discovery

if __name__ == "__main__":
    celery_app.start()
