from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, EmailStr, Field, field_validator


# ---------------------------------------------------------------------------
# Auth schemas
# ---------------------------------------------------------------------------
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    timezone: str = Field(default="UTC", max_length=64)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    timezone: str
    created_at: datetime

    model_config = {"from_attributes": True}


class RegisterResponse(BaseModel):
    user: UserResponse
    token: TokenResponse


# ---------------------------------------------------------------------------
# Session schemas
# ---------------------------------------------------------------------------
class SessionIn(BaseModel):
    """Single session payload sent from the browser extension."""

    domain: str = Field(..., max_length=255)
    url: str | None = Field(default=None)
    duration_seconds: int = Field(..., ge=0)
    started_at: datetime
    ended_at: datetime | None = None
    device_id: str | None = Field(default=None, max_length=128)

    @field_validator("domain")
    @classmethod
    def strip_www(cls, v: str) -> str:
        return v.strip().lower().removeprefix("www.")


class SyncRequest(BaseModel):
    sessions: list[SessionIn] = Field(..., min_length=1, max_length=5000)


class SyncResponse(BaseModel):
    inserted: int
    updated: int
    total: int


class SessionOut(BaseModel):
    id: int
    domain: str
    url: str | None
    duration_seconds: int
    started_at: datetime
    ended_at: datetime | None
    device_id: str | None
    synced_at: datetime

    model_config = {"from_attributes": True}


class SessionListResponse(BaseModel):
    sessions: list[SessionOut]
    total: int


class CalendarDayStat(BaseModel):
    date: str  # YYYY-MM-DD
    total_seconds: int
    session_count: int


class CalendarMonthResponse(BaseModel):
    month: str  # YYYY-MM
    month_total_seconds: int
    days: list[CalendarDayStat]


# ---------------------------------------------------------------------------
# Summary schemas
# ---------------------------------------------------------------------------
class DomainStat(BaseModel):
    domain: str
    total_seconds: int
    percentage: float


class DailySummaryResponse(BaseModel):
    id: int
    date: date
    ai_summary: str | None
    top_domains: list[DomainStat]
    total_seconds: int
    generated_at: datetime | None

    model_config = {"from_attributes": True}


class GenerateSummaryRequest(BaseModel):
    date: date
    force: bool = False  # regenerate even if summary exists
