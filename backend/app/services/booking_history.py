from datetime import datetime, timezone

from pymongo import ReturnDocument
from pymongo.collection import Collection
from pymongo.database import Database


class BookingNotFound(Exception):
    """The requested booking does not exist."""


class BookingNotOwned(Exception):
    """The current user does not own the booking."""


class BookingAlreadyCancelled(Exception):
    """A booking may only be cancelled once."""


class CancellationEventStarted(Exception):
    """Bookings cannot be cancelled after their event starts."""


class CancellationEventMissing(Exception):
    """The booking's event no longer exists."""


class CancellationConflict(Exception):
    """Cancellation could not safely restore the event seats."""


def list_user_bookings(database: Database, user_id: str, *, limit: int, skip: int) -> list[dict]:
    bookings: Collection = database["bookings"]
    events: Collection = database["events"]
    cursor = bookings.find({"user_id": user_id}).sort("booking_date", -1).skip(skip).limit(limit)
    history = []
    projection = {
        "_id": 0,
        "name": 1,
        "venue": 1,
        "category": 1,
        "event_date_time": 1,
    }
    for booking in cursor:
        event = events.find_one({"_id": booking["event_id"]}, projection)
        booking_date = _utc_datetime(booking["booking_date"])
        if event is not None and event.get("event_date_time") is not None:
            event = {
                **event,
                "event_date_time": _utc_datetime(event["event_date_time"]),
            }
        history.append({
            "id": booking["_id"],
            "event_id": booking["event_id"],
            "ticket_quantity": booking["ticket_quantity"],
            "ticket_price": booking["ticket_price"],
            "total_price": booking["total_price"],
            "booking_date": booking_date,
            "status": booking["status"],
            "event": event,
        })
    return history


def _utc_datetime(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def _cancel_booking(session, database: Database, booking_id: str, user_id: str) -> dict:
    bookings: Collection = database["bookings"]
    events: Collection = database["events"]
    booking = bookings.find_one({"_id": booking_id}, session=session)
    if booking is None:
        raise BookingNotFound
    if booking["user_id"] != user_id:
        raise BookingNotOwned
    if booking["status"] != "confirmed":
        raise BookingAlreadyCancelled

    event_id = booking["event_id"]
    event = events.find_one({"_id": event_id}, session=session)
    if event is None:
        raise CancellationEventMissing
    now = datetime.now(timezone.utc)
    if _utc_datetime(event["event_date_time"]) <= now:
        raise CancellationEventStarted

    cancelled = bookings.find_one_and_update(
        {"_id": booking_id, "user_id": user_id, "status": "confirmed"},
        {"$set": {"status": "cancelled", "cancelled_at": now}},
        return_document=ReturnDocument.AFTER,
        session=session,
    )
    if cancelled is None:
        latest = bookings.find_one({"_id": booking_id}, session=session)
        if latest is None:
            raise BookingNotFound
        if latest["user_id"] != user_id:
            raise BookingNotOwned
        if latest["status"] != "confirmed":
            raise BookingAlreadyCancelled
        raise CancellationConflict

    restored_event = events.find_one_and_update(
        {
            "_id": event_id,
            "event_date_time": {"$gt": now},
            "$expr": {
                "$lte": [
                    {"$add": ["$available_seats", booking["ticket_quantity"]]},
                    "$total_seats",
                ]
            },
        },
        {"$inc": {"available_seats": booking["ticket_quantity"]}},
        return_document=ReturnDocument.AFTER,
        session=session,
    )
    if restored_event is None:
        if events.find_one({"_id": event_id}, session=session) is None:
            raise CancellationEventMissing
        raise CancellationConflict
    return cancelled


def cancel_booking(mongo_client, database: Database, *, booking_id: str, user_id: str) -> dict:
    """Atomically mark the owned booking cancelled and restore its seats."""
    def transaction(session):
        return _cancel_booking(session, database, booking_id, user_id)

    with mongo_client.start_session() as session:
        return session.with_transaction(transaction)
