"""Explicit, additive event sample seeding command. Never runs during app startup."""

import sys
from datetime import datetime, timedelta, timezone

from pymongo.errors import DuplicateKeyError, PyMongoError

from app.database import create_mongo_client, get_database
from app.schemas import EVENT_CATEGORIES, EventCreateRequest
from app.services.events import event_document, initialize_event_indexes

EVENT_DEFINITIONS = (
    ("DEMO-CON-001", "Live Music Concert", "Riverside Arena", "concert", 9, 49.00, 1800),
    ("DEMO-CON-002", "Classical Music Performance", "Civic Arts Hall", "concert", 18, 38.50, 720),
    ("DEMO-CON-003", "Orchestra Night", "Grand Symphony Hall", "concert", 32, 72.00, 950),
    ("DEMO-CON-004", "Independent Artists Live Show", "Warehouse Stage", "concert", 45, 29.50, 540),
    ("DEMO-CONF-001", "Technology Innovation Summit", "Convention Centre", "conference", 12, 120.00, 2400),
    ("DEMO-CONF-002", "Artificial Intelligence Conference", "Digital Campus Auditorium", "conference", 24, 85.00, 1100),
    ("DEMO-CONF-003", "Startup Founders Forum", "Harbour Business Centre", "conference", 37, 64.00, 680),
    ("DEMO-CONF-004", "Software Engineering Meetup", "City Tech Hub", "conference", 51, 18.00, 260),
    ("DEMO-SP-001", "City Cricket Championship", "Central Cricket Ground", "sports", 10, 32.00, 14500),
    ("DEMO-SP-002", "Football Cup Final", "Metro Stadium", "sports", 21, 45.00, 22000),
    ("DEMO-SP-003", "Badminton Invitational", "Olympic Sports Centre", "sports", 35, 24.00, 3200),
    ("DEMO-SP-004", "Community Marathon", "Lakeside Park Circuit", "sports", 49, 15.00, 6000),
    ("DEMO-TH-001", "Hamlet: A Stage Drama", "Old Town Theatre", "theatre", 14, 42.00, 630),
    ("DEMO-TH-002", "Broadway Musical Evening", "Grand Playhouse", "theatre", 27, 58.00, 880),
    ("DEMO-TH-003", "Classical Dance Performance", "Cultural Arts Centre", "theatre", 40, 35.00, 560),
    ("DEMO-TH-004", "Stories from the City", "Studio Theatre", "theatre", 55, 22.00, 240),
    ("DEMO-WK-001", "Python for Everyone Workshop", "Learning Lab North", "workshop", 11, 35.00, 90),
    ("DEMO-WK-002", "Product Design Sprint", "Innovation Studio", "workshop", 25, 48.00, 72),
    ("DEMO-WK-003", "Weekend Photography Workshop", "Riverside Arts Studio", "workshop", 39, 40.00, 55),
    ("DEMO-WK-004", "Cloud Skills Hands-on Lab", "Digital Campus Lab", "workshop", 53, 52.00, 64),
    ("DEMO-FE-001", "College Cultural Festival", "University Main Grounds", "festival", 13, 20.00, 5000),
    ("DEMO-FE-002", "Food and Arts Festival", "Market Square", "festival", 26, 28.00, 3500),
    ("DEMO-FE-003", "Spring Lights Festival", "Botanical Gardens", "festival", 42, 25.00, 4200),
    ("DEMO-FE-004", "International Music Festival", "Coastal Park", "festival", 57, 65.00, 12000),
    ("DEMO-EX-001", "Contemporary Art Exhibition", "Modern Art Gallery", "exhibition", 16, 16.00, 480),
    ("DEMO-EX-002", "Science and Discovery Expo", "Science Museum Hall", "exhibition", 29, 12.00, 1500),
    ("DEMO-EX-003", "Photography Through the Years", "Heritage Gallery", "exhibition", 43, 18.00, 360),
    ("DEMO-EX-004", "Design and Craft Showcase", "City Exhibition Pavilion", "exhibition", 59, 14.00, 900),
    ("DEMO-CM-001", "Stand-up Comedy Live", "Laugh House", "comedy_show", 17, 30.00, 420),
    ("DEMO-CM-002", "Improv Night: Unscripted", "Downtown Comedy Club", "comedy_show", 31, 24.00, 180),
    ("DEMO-CM-003", "Laugh Out Loud Showcase", "Riverside Performing Arts Hall", "comedy_show", 46, 36.00, 520),
    ("DEMO-CM-004", "Comedy Special: After Hours", "The Brick Room", "comedy_show", 61, 28.00, 210),
)


def sample_event_payloads(now: datetime | None = None) -> list[dict]:
    """Build schema-valid sample events with dates future-relative to execution."""
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None or current.utcoffset() is None:
        current = current.replace(tzinfo=timezone.utc)
    current = current.astimezone(timezone.utc)

    payloads = []
    for code, name, venue, category, days, price, seats in EVENT_DEFINITIONS:
        payloads.append({
            "event_code": code,
            "name": name,
            "venue": venue,
            "category": category,
            "event_date_time": current + timedelta(days=days),
            "ticket_price": price,
            "total_seats": seats,
        })
    return payloads


def seed_events(database, *, now: datetime | None = None) -> dict[str, int]:
    """Insert missing sample event codes with $setOnInsert; preserve existing rows."""
    collection = database["events"]
    initialize_event_indexes(database)
    inserted = 0
    skipped = 0

    for payload in sample_event_payloads(now):
        validated = EventCreateRequest.model_validate(payload).model_dump()
        document = event_document(validated)
        try:
            result = collection.update_one(
                {"event_code": document["event_code"]},
                {"$setOnInsert": document},
                upsert=True,
            )
        except DuplicateKeyError:
            # Another process may have inserted the same unique event code after the upsert began.
            if collection.find_one({"event_code": document["event_code"]}, {"_id": 1}) is None:
                raise
            skipped += 1
            continue
        if result.upserted_id is None:
            skipped += 1
        else:
            inserted += 1

    return {"inserted": inserted, "skipped": skipped}


def main() -> int:
    client = None
    try:
        client = create_mongo_client()
        database = get_database(client)
        result = seed_events(database)
        print(f"Database: {database.name}; collection: events")
        print(f"Inserted {result['inserted']} sample events; skipped {result['skipped']} existing event codes.")
        return 0
    except PyMongoError:
        print("The event seed operation could not be completed because of a MongoDB error.", file=sys.stderr)
        return 1
    except RuntimeError as exc:
        print(str(exc), file=sys.stderr)
        return 1
    finally:
        if client is not None:
            client.close()


if __name__ == "__main__":
    raise SystemExit(main())