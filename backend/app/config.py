import os
from dataclasses import dataclass

from dotenv import load_dotenv


@dataclass(frozen=True)
class JWTSettings:
    secret_key: str
    access_token_expire_minutes: int


def get_jwt_settings() -> JWTSettings:
    """Read and validate JWT settings without exposing their values."""
    load_dotenv()
    secret_key = os.getenv("JWT_SECRET_KEY", "").strip()
    if (
        len(secret_key) < 32
        or "replace" in secret_key.lower()
        or "placeholder" in secret_key.lower()
    ):
        raise RuntimeError("JWT_SECRET_KEY is not configured with a secure secret.")

    raw_expiration = os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "30").strip()
    try:
        expiration_minutes = int(raw_expiration)
    except ValueError as exc:
        raise RuntimeError("JWT expiration configuration is invalid.") from exc
    if expiration_minutes < 1:
        raise RuntimeError("JWT expiration configuration is invalid.")

    return JWTSettings(
        secret_key=secret_key,
        access_token_expire_minutes=expiration_minutes,
    )
