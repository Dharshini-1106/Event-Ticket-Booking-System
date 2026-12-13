import logging
from contextlib import asynccontextmanager
from typing import Callable

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pymongo import MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.database import create_mongo_client, get_database
from app.routers.admin import router as admin_router
from app.routers.auth import router as auth_router
from app.routers.bookings import router as bookings_router
from app.routers.booking_history import router as booking_history_router
from app.routers.events import router as events_router
from app.services.events import initialize_event_indexes
from app.services.users import initialize_user_indexes

logger = logging.getLogger(__name__)


def create_app(
    mongo_client_factory: Callable[[], MongoClient] = create_mongo_client,
) -> FastAPI:
    """Build the API and manage one optional MongoDB client per app lifespan."""

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        mongo_client = None
        application.state.mongo_client = None
        application.state.database = None

        try:
            try:
                mongo_client = mongo_client_factory()
                database: Database = get_database(mongo_client)
                initialize_user_indexes(database)
                initialize_event_indexes(database)
            except RuntimeError as exc:
                logger.warning("MongoDB unavailable; starting without database: %s", exc)
            except PyMongoError:
                logger.warning(
                    "MongoDB unavailable; starting without database-backed features "
                    "because required indexes could not be initialized."
                )
            else:
                application.state.mongo_client = mongo_client
                application.state.database = database

            yield
        finally:
            if mongo_client is not None:
                mongo_client.close()

    api = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)
    api.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    api.include_router(auth_router)
    api.include_router(admin_router)
    api.include_router(events_router)
    api.include_router(bookings_router)
    api.include_router(booking_history_router)

    @api.get("/health")
    def health_check() -> dict[str, str]:
        """Report that the API process is running, independently of MongoDB."""
        return {"status": "ok", "message": "Backend is running"}

    return api


app = create_app()
