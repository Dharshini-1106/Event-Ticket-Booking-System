from datetime import datetime, timedelta, timezone
from typing import Any

import jwt

from app.config import JWTSettings

ALGORITHM = "HS256"


def create_access_token(subject: str, role: str, settings: JWTSettings) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "sub": subject,
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
    }
    return jwt.encode(claims, settings.secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str, settings: JWTSettings) -> dict[str, Any]:
    return jwt.decode(
        token,
        settings.secret_key,
        algorithms=[ALGORITHM],
        options={"require": ["sub", "role", "exp"]},
    )
