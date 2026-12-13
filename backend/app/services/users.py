from datetime import datetime, timezone
from typing import TypedDict
from uuid import uuid4

from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from app.security import hash_password


class UserDocument(TypedDict):
    _id: str
    name: str
    email: str
    password_hash: str
    role: str
    created_at: datetime


def initialize_user_indexes(database: Database) -> None:
    """Create the user email uniqueness constraint during app startup."""
    database["users"].create_index("email", unique=True)


def register_user(
    collection: Collection, *, name: str, email: str, password: str
) -> UserDocument:
    """Insert a user with an Argon2-hashed password."""
    user: UserDocument = {
        "_id": str(uuid4()),
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": "user",
        "created_at": datetime.now(timezone.utc),
    }
    collection.insert_one(user)
    return user


def bootstrap_admin_user(
    collection: Collection, *, name: str, email: str, password: str
) -> str:
    """Create an admin only when the email is unused; never promote an account."""
    existing = collection.find_one({"email": email}, {"_id": 1, "role": 1})
    if existing is not None:
        return "already-admin" if existing.get("role") == "admin" else "email-in-use"

    admin: UserDocument = {
        "_id": str(uuid4()),
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": "admin",
        "created_at": datetime.now(timezone.utc),
    }
    try:
        collection.insert_one(admin)
    except DuplicateKeyError:
        # A concurrent bootstrap or registration may have claimed the email.
        existing = collection.find_one({"email": email}, {"_id": 1, "role": 1})
        if existing is None:
            raise
        return "already-admin" if existing.get("role") == "admin" else "email-in-use"
    return "created"
