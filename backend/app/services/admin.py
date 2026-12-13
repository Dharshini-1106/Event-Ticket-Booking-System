from datetime import datetime, timezone

from pymongo.database import Database

from app.services.events import list_events


def get_dashboard_statistics(database: Database) -> dict[str, int]:
    """Return live event and booking counts for the administrator dashboard."""
    now = datetime.now(timezone.utc)
    events = database["events"]
    bookings = database["bookings"]
    users = database["users"]
    return {
        "total_users": users.count_documents({"role": "user"}),
        "total_events": events.count_documents({}),
        "upcoming_events": events.count_documents({"event_date_time": {"$gt": now}}),
        "total_bookings": bookings.count_documents({}),
        "confirmed_bookings": bookings.count_documents({"status": "confirmed"}),
        "cancelled_bookings": bookings.count_documents({"status": "cancelled"}),
    }


def list_registered_users(database: Database, *, page: int, limit: int) -> list[dict]:
    """List customer account details without reading authentication secrets."""
    projection = {"_id": 1, "name": 1, "email": 1, "created_at": 1}
    cursor = (
        database["users"]
        .find({"role": "user"}, projection)
        .sort("created_at", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    return list(cursor)


def list_all_admin_events(database: Database, *, page: int, limit: int) -> list[dict]:
    """List all events for admin management, including events in the past."""
    return list_events(
        database["events"], {}, limit=limit, skip=(page - 1) * limit
    )


def _utc_datetime(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def list_admin_bookings(database: Database, *, page: int, limit: int) -> list[dict]:
    """List bookings newest first with only safe customer and event display fields."""
    bookings = database["bookings"]
    events = database["events"]
    users = database["users"]
    cursor = (
        bookings.find({})
        .sort("booking_date", -1)
        .skip((page - 1) * limit)
        .limit(limit)
    )
    event_projection = {
        "_id": 0,
        "name": 1,
        "venue": 1,
        "category": 1,
        "event_date_time": 1,
    }
    user_projection = {"_id": 0, "name": 1, "email": 1}
    records = []
    for booking in cursor:
        event = events.find_one({"_id": booking["event_id"]}, event_projection)
        user = users.find_one({"_id": booking["user_id"]}, user_projection)
        if event is not None and event.get("event_date_time") is not None:
            event = {**event, "event_date_time": _utc_datetime(event["event_date_time"])}
        records.append({
            "id": booking["_id"],
            "user_id": booking["user_id"],
            "event_id": booking["event_id"],
            "ticket_quantity": booking["ticket_quantity"],
            "ticket_price": booking["ticket_price"],
            "total_price": booking["total_price"],
            "booking_date": _utc_datetime(booking["booking_date"]),
            "status": booking["status"],
            "event": event,
            "user": user,
        })
    return records
