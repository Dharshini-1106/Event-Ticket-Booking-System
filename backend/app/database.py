import os

from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError


def create_mongo_client() -> MongoClient:
    """Create and verify one MongoDB client for the application lifespan."""
    load_dotenv()
    uri = os.getenv("MONGODB_URI", "").strip()
    if not uri:
        raise RuntimeError(
            "MONGODB_URI is not set. Copy .env.example to .env and configure "
            "a MongoDB connection string."
        )

    client = None
    try:
        client = MongoClient(uri, serverSelectionTimeoutMS=5000)
        client.admin.command("ping")
        return client
    except (PyMongoError, ValueError) as exc:
        if client is not None:
            client.close()
        raise RuntimeError(
            "MongoDB connection could not be verified. Check MONGODB_URI and "
            "confirm the MongoDB server is reachable."
        ) from exc


def get_database(client: MongoClient) -> Database:
    """Select the configured database from an existing client."""
    load_dotenv()
    database_name = os.getenv("MONGODB_DATABASE", "event_ticket_booking_db").strip()
    if not database_name:
        raise RuntimeError("MONGODB_DATABASE must contain a database name.")

    try:
        return client[database_name]
    except (PyMongoError, ValueError) as exc:
        raise RuntimeError(
            "The configured MongoDB database name is invalid. Check MONGODB_DATABASE."
        ) from exc
