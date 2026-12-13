"""One-shot, explicitly enabled local-development admin provisioning."""

import os
import sys
from typing import Callable

from dotenv import load_dotenv
from pydantic import EmailStr, TypeAdapter, ValidationError
from pymongo import MongoClient
from pymongo.errors import PyMongoError

from app.database import create_mongo_client, get_database
from app.services.users import bootstrap_admin_user, initialize_user_indexes


class AdminBootstrapConfigurationError(RuntimeError):
    """Raised when the local-only bootstrap is not explicitly configured."""


def _admin_credentials() -> tuple[str, str]:
    load_dotenv()
    if os.getenv("APP_ENV", "").strip().lower() != "development":
        raise AdminBootstrapConfigurationError(
            "Admin bootstrap is allowed only when APP_ENV=development."
        )
    if os.getenv("ADMIN_BOOTSTRAP_ENABLED", "").strip().lower() != "true":
        raise AdminBootstrapConfigurationError(
            "Set ADMIN_BOOTSTRAP_ENABLED=true to enable local admin bootstrap."
        )

    raw_email = os.getenv("ADMIN_EMAIL", "").strip()
    password = os.getenv("ADMIN_PASSWORD", "")
    if not raw_email or not password:
        raise AdminBootstrapConfigurationError(
            "ADMIN_EMAIL and ADMIN_PASSWORD must be configured."
        )
    if len(password) < 8:
        raise AdminBootstrapConfigurationError(
            "ADMIN_PASSWORD must contain at least 8 characters."
        )
    try:
        email = str(TypeAdapter(EmailStr).validate_python(raw_email)).lower()
    except ValidationError as exc:
        raise AdminBootstrapConfigurationError(
            "ADMIN_EMAIL must be a valid email address."
        ) from exc
    return email, password


def run_admin_bootstrap(
    client_factory: Callable[[], MongoClient] = create_mongo_client,
) -> str:
    """Provision one admin account after explicit local-development opt-in."""
    email, password = _admin_credentials()
    client = client_factory()
    try:
        database = get_database(client)
        initialize_user_indexes(database)
        return bootstrap_admin_user(
            database["users"],
            name="Administrator",
            email=email,
            password=password,
        )
    finally:
        client.close()


def main() -> None:
    try:
        result = run_admin_bootstrap()
    except AdminBootstrapConfigurationError as exc:
        print(str(exc), file=sys.stderr)
        raise SystemExit(1) from None
    except (RuntimeError, PyMongoError) as exc:
        print(
            "Admin bootstrap failed because the configured MongoDB database "
            "could not be prepared.",
            file=sys.stderr,
        )
        raise SystemExit(1) from None

    messages = {
        "created": "Local admin account created.",
        "already-admin": "An admin account already exists for that email; no changes made.",
        "email-in-use": (
            "That email belongs to an existing non-admin account; it was left unchanged. "
            "Choose a different ADMIN_EMAIL."
        ),
    }
    print(messages[result])
    if result == "email-in-use":
        raise SystemExit(2)


if __name__ == "__main__":
    main()
