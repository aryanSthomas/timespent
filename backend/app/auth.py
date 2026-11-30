from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


# ---------------------------------------------------------------------------
# Password utilities
# ---------------------------------------------------------------------------

def hash_password(plain: str) -> str:
    """Return bcrypt hash of *plain* password."""
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    """Return True if *plain* matches *hashed*."""
    return pwd_context.verify(plain, hashed)


# ---------------------------------------------------------------------------
# JWT utilities
# ---------------------------------------------------------------------------

def create_access_token(user_id: uuid.UUID) -> tuple[str, int]:
    """
    Create a signed JWT for the given user.

    Returns ``(token_string, expires_in_seconds)``.
    """
    expire_seconds = settings.access_token_expire_minutes * 60
    expire_at = datetime.now(tz=timezone.utc) + timedelta(seconds=expire_seconds)

    payload: dict = {
        "sub": str(user_id),
        "exp": expire_at,
        "iat": datetime.now(tz=timezone.utc),
    }
    token = jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)
    return token, expire_seconds


def decode_access_token(token: str) -> uuid.UUID:
    """
    Decode and verify a JWT, returning the ``user_id`` (UUID).

    Raises ``ValueError`` on invalid or expired tokens.
    """
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        sub: str | None = payload.get("sub")
        if sub is None:
            raise ValueError("Token missing 'sub' claim")
        return uuid.UUID(sub)
    except JWTError as exc:
        raise ValueError(f"Invalid token: {exc}") from exc
    except (ValueError, AttributeError) as exc:
        raise ValueError(f"Token decode error: {exc}") from exc
