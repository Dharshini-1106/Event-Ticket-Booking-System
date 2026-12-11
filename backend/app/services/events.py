from datetime import datetime, timezone
from uuid import uuid4

from pymongo.collection import Collection
from pymongo.database import Database
from pymongo import ReturnDocument



class SeatCapacityError(Exception):
    """Raised when a capacity change would remove seats already booked."""


def initialize_event_indexes(database: Database) -> None:
    """Create the event-code uniqueness constraint once during app startup."""
    database["events"].create_index("event_code", unique=True)


def event_document(payload: dict) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "_id": str(uuid4()),
        **payload,
        "available_seats": payload["total_seats"],
        "created_at": now,
    }


def list_events(collection: Collection, query: dict, *, limit: int, skip: int) -> list[dict]:
    return list(collection.find(query).sort("event_date_time", 1).skip(skip).limit(limit))


def add_event_seats(collection: Collection, event_id: str, additional_seats: int) -> dict | None:
    """Atomically grow total capacity and unbooked availability together."""
    return collection.find_one_and_update(
        {"_id": event_id},
        {"$inc": {
            "total_seats": additional_seats,
            "available_seats": additional_seats,
        }},
        return_document=ReturnDocument.AFTER,
    )

def update_event(collection: Collection, event_id: str, fields: dict) -> dict | None:
    query = {"_id": event_id}
    if "total_seats" not in fields:
        return collection.find_one_and_update(
            query, {"$set": fields}, return_document=ReturnDocument.AFTER
        )

    new_total = fields["total_seats"]
    query["$expr"] = {
        "$gte": ["$available_seats", {"$subtract": ["$total_seats", new_total]}]
    }
    update = [
        {
            "$set": {
                **fields,
                "available_seats": {
                    "$add": ["$available_seats", {"$subtract": [new_total, "$total_seats"]}]
                },
            }
        }
    ]
    event = collection.find_one_and_update(
        query, update, return_document=ReturnDocument.AFTER
    )
    if event is not None:
        return event

    if collection.find_one({"_id": event_id}, {"_id": 1}) is not None:
        raise SeatCapacityError
    return None


def delete_event(database: Database, event_id: str) -> tuple[bool, bool]:
    """Return (found, has_bookings); callers return conflict when bookings exist."""
    events = database["events"]
    if events.find_one({"_id": event_id}, {"_id": 1}) is None:
        return False, False
    if database["bookings"].find_one({"event_id": event_id}, {"_id": 1}) is not None:
        return True, True
    deleted = events.delete_one({"_id": event_id}).deleted_count
    return (True, False) if deleted == 1 else (False, False)
