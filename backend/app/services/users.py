from datetime import datetime, timezone
from typing import TypedDict
from uuid import uuid4

from pymongo.collection import Collection
from pymongo.database import Database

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
