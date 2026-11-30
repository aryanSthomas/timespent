from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import engine
from app.models import Base
from app.routers import auth as auth_router
from app.routers import sessions as sessions_router
from app.routers import summary as summary_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables on startup and optionally run the nightly summary scheduler."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    scheduler = None
    if settings.is_production:
        from app.services.scheduler import create_scheduler

        scheduler = create_scheduler()
        scheduler.start()

    yield

    if scheduler is not None:
        scheduler.shutdown(wait=False)
    await engine.dispose()


def create_app() -> FastAPI:
    app = FastAPI(
        title="TimeSpent API",
        description="Backend API for the TimeSpent browser time-tracking extension.",
        version="0.1.0",
        lifespan=lifespan,
    )

    # ---------------------------------------------------------------------------
    # CORS
    # ---------------------------------------------------------------------------
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=r"^(chrome-extension|moz-extension|safari-web-extension)://.*$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ---------------------------------------------------------------------------
    # Routers
    # ---------------------------------------------------------------------------
    app.include_router(auth_router.router, prefix="/auth", tags=["auth"])
    app.include_router(sessions_router.router, prefix="/api", tags=["sessions"])
    app.include_router(summary_router.router, prefix="/api/summary", tags=["summary"])

    @app.get("/health", tags=["health"])
    async def health_check():
        return {"status": "ok", "version": "0.1.0"}

    return app


app = create_app()
