from datetime import datetime, timezone
from uuid import uuid4

from pymongo import ReturnDocument
from pymongo.collection import Collection
from pymongo.database import Database


class BookingEventNotFound(Exception):
    """The requested event does not exist."""


class BookingEventStarted(Exception):
    """Ticket booking is closed after an event starts."""


class InsufficientEventSeats(Exception):
    """The event does not have enough available seats."""


def _reserve_and_insert(
    session, database: Database, event_id: str, user_id: str,
    ticket_quantity: int, booking_id: str, booking_date: datetime,
) -> dict:
    events: Collection = database["events"]
    now = datetime.now(timezone.utc)
    event = events.find_one_and_update(
        {
            "_id": event_id,
            "event_date_time": {"$gt": now},
            "available_seats": {"$gte": ticket_quantity},
        },
        {"$inc": {"available_seats": -ticket_quantity}},
        return_document=ReturnDocument.BEFORE,
        session=session,
    )
    if event is None:
        existing = events.find_one({"_id": event_id}, session=session)
        if existing is None:
            raise BookingEventNotFound
        event_start = existing["event_date_time"]
        if event_start.tzinfo is None:
            event_start = event_start.replace(tzinfo=timezone.utc)
        if event_start <= now:
            raise BookingEventStarted
        raise InsufficientEventSeats

    price = float(event["ticket_price"])
    booking = {
        "_id": booking_id,
        "user_id": user_id,
        "event_id": event_id,
        "ticket_quantity": ticket_quantity,
        "ticket_price": price,
        "total_price": round(price * ticket_quantity, 2),
        "booking_date": booking_date,
        "status": "confirmed",
    }
    database["bookings"].insert_one(booking, session=session)
    return booking


def create_booking(
    mongo_client, database: Database, *, event_id: str, user_id: str,
    ticket_quantity: int,
) -> dict:
    """Reserve seats and insert their booking together in a MongoDB transaction."""
    booking_id = str(uuid4())
    booking_date = datetime.now(timezone.utc)

    def transaction(session):
        return _reserve_and_insert(
            session, database, event_id, user_id, ticket_quantity, booking_id, booking_date
        )

    with mongo_client.start_session() as session:
        return session.with_transaction(transaction)
