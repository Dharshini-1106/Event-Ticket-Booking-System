from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.schemas import EventCreateRequest
from collections import Counter

from app.seed_events import EVENT_CATEGORIES, sample_event_payloads, seed_events


class FakeEventsCollection:
    def __init__(self, existing=()):
        self.documents = {event["event_code"]: dict(event) for event in existing}
        self.upsert_calls = []
        self.index_calls = []

    def create_index(self, field, *, unique):
        self.index_calls.append((field, unique))

    def update_one(self, query, update, *, upsert):
        self.upsert_calls.append((query, update, upsert))
        event_code = query["event_code"]
        if event_code in self.documents:
            return SimpleNamespace(upserted_id=None)
        document = dict(update["$setOnInsert"])
        self.documents[event_code] = document
        return SimpleNamespace(upserted_id=document["_id"])


class FakeDatabase:
    def __init__(self, existing=()):
        self.events = FakeEventsCollection(existing)

    def __getitem__(self, name):
        assert name == "events"
        return self.events


def test_sample_collection_covers_all_categories_and_uses_valid_event_schema():
    now = datetime.now(timezone.utc)
    events = sample_event_payloads(now)
    categories = {event["category"] for event in events}

    assert categories == set(EVENT_CATEGORIES)
    assert len(events) == 32
    assert Counter(event["category"] for event in events) == Counter({category: 4 for category in EVENT_CATEGORIES})
    assert len({event["event_code"] for event in events}) == len(events)
    for event in events:
        validated = EventCreateRequest(**event)
        assert validated.category in EVENT_CATEGORIES
        assert validated.event_date_time > now
        assert validated.total_seats > 0


def test_seed_inserts_sample_events_with_existing_document_shape():
    database = FakeDatabase()
    now = datetime(2030, 1, 1, tzinfo=timezone.utc)

    result = seed_events(database, now=now)

    assert result["inserted"] == 32
    assert result["skipped"] == 0
    assert database.events.index_calls == [("event_code", True)]
    assert set(database.events.documents) == {event["event_code"] for event in sample_event_payloads(now)}
    for document in database.events.documents.values():
        assert set(document) == {
            "_id", "event_code", "name", "venue", "category", "event_date_time",
            "ticket_price", "total_seats", "available_seats", "created_at",
        }
        assert document["available_seats"] == document["total_seats"]
        assert document["event_date_time"] > now


def test_seed_is_idempotent_and_never_overwrites_existing_events():
    existing = {
        "_id": "existing-user-event",
        "event_code": sample_event_payloads(datetime(2030, 1, 1, tzinfo=timezone.utc))[0]["event_code"],
        "name": "User-owned title",
        "venue": "User-owned venue",
        "category": "concert",
        "event_date_time": datetime(2030, 3, 1, tzinfo=timezone.utc),
        "ticket_price": 17.0,
        "total_seats": 90,
        "available_seats": 61,
        "created_at": datetime(2029, 1, 1, tzinfo=timezone.utc),
    }
    database = FakeDatabase([existing])
    now = datetime(2030, 1, 1, tzinfo=timezone.utc)

    first = seed_events(database, now=now)
    snapshot = dict(database.events.documents[existing["event_code"]])
    second = seed_events(database, now=now + timedelta(days=1))

    assert first == {"inserted": 31, "skipped": 1}
    assert second == {"inserted": 0, "skipped": 32}
    assert database.events.documents[existing["event_code"]] == snapshot
    assert len(database.events.documents) == 32
    assert all(call[2] is True for call in database.events.upsert_calls)


def test_sample_event_payloads_reject_unlisted_categories():
    invalid = dict(sample_event_payloads(datetime.now(timezone.utc))[0])
    invalid["category"] = "miscellaneous"

    with pytest.raises(ValidationError):
        EventCreateRequest(**invalid)