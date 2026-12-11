from copy import deepcopy
from datetime import datetime, timedelta, timezone
from threading import Lock
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.config import JWTSettings
from app.main import create_app
from app.tokens import create_access_token

TEST_SECRET = "phase-seven-test-secret-that-is-long-enough"


class FakeCursor:
    def __init__(self, items):
        self.items = list(items)
        self.skip_count = None
        self.limit_count = None

    def sort(self, field, direction):
        self.items.sort(key=lambda item: item[field], reverse=direction < 0)
        return self

    def skip(self, count):
        self.skip_count = count
        self.items = self.items[count:]
        return self

    def limit(self, count):
        self.limit_count = count
        self.items = self.items[:count]
        return self

    def __iter__(self):
        return iter(self.items)


class FakeTransactionSession:
    def __init__(self, event, booking_docs, lock):
        self.event = event
        self.booking_docs = booking_docs
        self.lock = lock

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def with_transaction(self, callback):
        with self.lock:
            event_seats = self.event["available_seats"]
            bookings_before = deepcopy(self.booking_docs)
            try:
                return callback(self)
            except Exception:
                self.event["available_seats"] = event_seats
                self.booking_docs.clear()
                self.booking_docs.update(bookings_before)
                raise


@pytest.fixture
def history_client(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "20")
    user_a = {"_id": "user-a", "name": "A", "email": "a@example.com", "role": "user"}
    user_b = {"_id": "user-b", "name": "B", "email": "b@example.com", "role": "user"}
    event_id = str(uuid4())
    event = {
        "_id": event_id,
        "name": "Future Concert",
        "venue": "Main Hall",
        "category": "concert",
        "event_date_time": datetime.now(timezone.utc) + timedelta(days=5),
        "total_seats": 20,
        "available_seats": 14,
    }
    bookings = {
        "booking-a1": {
            "_id": "booking-a1", "user_id": "user-a", "event_id": event_id,
            "ticket_quantity": 2, "ticket_price": 15.0, "total_price": 30.0,
            "booking_date": datetime.now(timezone.utc) - timedelta(days=2), "status": "confirmed",
        },
        "booking-a2": {
            "_id": "booking-a2", "user_id": "user-a", "event_id": event_id,
            "ticket_quantity": 1, "ticket_price": 15.0, "total_price": 15.0,
            "booking_date": datetime.now(timezone.utc) - timedelta(days=1), "status": "confirmed",
        },
        "booking-b1": {
            "_id": "booking-b1", "user_id": "user-b", "event_id": event_id,
            "ticket_quantity": 3, "ticket_price": 15.0, "total_price": 45.0,
            "booking_date": datetime.now(timezone.utc), "status": "confirmed",
        },
    }
    users_collection = MagicMock()
    users_collection.find_one.side_effect = lambda query: next(
        (u for u in (user_a, user_b) if u["_id"] == query.get("_id")), None
    )
    events_collection = MagicMock()
    events_collection.find_one.side_effect = lambda query, *args, **kwargs: (
        event if query.get("_id") == event_id else None
    )
    bookings_collection = MagicMock()
    bookings_collection.find_one.side_effect = lambda query, *args, **kwargs: deepcopy(
        bookings.get(query.get("_id"))
    )
    cursor_state = {"cursor": None}

    def find_user_bookings(query):
        cursor_state["cursor"] = FakeCursor(
            [deepcopy(b) for b in bookings.values() if b["user_id"] == query.get("user_id")]
        )
        return cursor_state["cursor"]

    bookings_collection.find.side_effect = find_user_bookings

    def update_booking(query, update, **kwargs):
        booking = bookings.get(query.get("_id"))
        if not booking or booking["user_id"] != query.get("user_id"):
            return None
        if booking["status"] != query.get("status"):
            return None
        booking.update(update["$set"])
        return deepcopy(booking)

    bookings_collection.find_one_and_update.side_effect = update_booking

    def restore_seats(query, update, **kwargs):
        if query.get("_id") != event_id:
            return None
        old = deepcopy(event)
        event["available_seats"] += update["$inc"]["available_seats"]
        return old

    events_collection.find_one_and_update.side_effect = restore_seats
    database = MagicMock()
    database.__getitem__.side_effect = {
        "users": users_collection,
        "events": events_collection,
        "bookings": bookings_collection,
    }.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    lock = Lock()
    sessions = []

    def new_session():
        session = FakeTransactionSession(event, bookings, lock)
        sessions.append(session)
        return session

    mongo_client.start_session.side_effect = new_session
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    tokens = {
        user["_id"]: create_access_token(user["_id"], "user", JWTSettings(TEST_SECRET, 20))
        for user in (user_a, user_b)
    }
    with TestClient(app) as client:
        yield {
            "client": client, "event": event, "event_id": event_id,
            "bookings": bookings, "bookings_collection": bookings_collection,
            "events_collection": events_collection,
            "cursor_state": cursor_state,
            "sessions": sessions,
            "headers_a": {"Authorization": f"Bearer {tokens['user-a']}"},
            "headers_b": {"Authorization": f"Bearer {tokens['user-b']}"},
        }


def test_user_can_view_only_own_booking_history_with_event_details(history_client):
    state = history_client
    response = state["client"].get("/api/bookings/me", headers=state["headers_a"])

    assert response.status_code == 200
    assert {item["id"] for item in response.json()} == {"booking-a1", "booking-a2"}
    assert all(item["event"]["name"] == "Future Concert" for item in response.json())
    assert all("_id" not in item for item in response.json())
    query = state["bookings_collection"].find.call_args.args[0]
    assert query == {"user_id": "user-a"}


def test_booking_history_does_not_include_another_users_records(history_client):
    state = history_client
    response = state["client"].get("/api/bookings/me", headers=state["headers_b"])

    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == ["booking-b1"]
    assert state["bookings_collection"].find.call_args.args[0] == {"user_id": "user-b"}


def test_booking_history_requires_authentication(history_client):
    assert history_client["client"].get("/api/bookings/me").status_code == 401


def test_booking_history_supports_pagination(history_client):
    state = history_client
    response = state["client"].get(
        "/api/bookings/me?limit=1&skip=1", headers=state["headers_a"]
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    cursor = state["cursor_state"]["cursor"]
    assert cursor.skip_count == 1
    assert cursor.limit_count == 1


def test_booking_owner_can_cancel_and_seats_are_restored(history_client):
    state = history_client
    response = state["client"].post(
        "/api/bookings/booking-a1/cancel", headers=state["headers_a"]
    )

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert state["bookings"]["booking-a1"]["status"] == "cancelled"
    assert state["event"]["available_seats"] == 16
    state["events_collection"].find_one_and_update.assert_called_once()
    session = state["sessions"][0]
    assert state["bookings_collection"].find_one_and_update.call_args.kwargs["session"] is session
    assert state["events_collection"].find_one_and_update.call_args.kwargs["session"] is session


def test_another_user_cannot_cancel_booking(history_client):
    state = history_client
    response = state["client"].post(
        "/api/bookings/booking-a1/cancel", headers=state["headers_b"]
    )

    assert response.status_code == 403
    assert state["bookings"]["booking-a1"]["status"] == "confirmed"
    assert state["event"]["available_seats"] == 14


def test_nonexistent_booking_cannot_be_cancelled(history_client):
    response = history_client["client"].post(
        "/api/bookings/missing/cancel", headers=history_client["headers_a"]
    )
    assert response.status_code == 404


def test_cancelled_booking_cannot_be_cancelled_again(history_client):
    state = history_client
    state["bookings"]["booking-a1"]["status"] = "cancelled"
    response = state["client"].post(
        "/api/bookings/booking-a1/cancel", headers=state["headers_a"]
    )

    assert response.status_code == 409
    assert state["event"]["available_seats"] == 14


def test_booking_cannot_be_cancelled_after_event_started(history_client):
    state = history_client
    state["event"]["event_date_time"] = datetime.now(timezone.utc) - timedelta(minutes=1)
    response = state["client"].post(
        "/api/bookings/booking-a1/cancel", headers=state["headers_a"]
    )

    assert response.status_code == 409
    assert state["bookings"]["booking-a1"]["status"] == "confirmed"
    assert state["event"]["available_seats"] == 14


def test_concurrent_cancellation_restores_seats_once(history_client):
    from concurrent.futures import ThreadPoolExecutor

    state = history_client
    url = "/api/bookings/booking-a1/cancel"
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: state["client"].post(url, headers=state["headers_a"]), range(2)))

    assert sorted(response.status_code for response in responses) == [200, 409]
    assert state["event"]["available_seats"] == 16


def test_failed_cancellation_transaction_rolls_back_booking_and_seats(history_client):
    state = history_client
    state["events_collection"].find_one_and_update.side_effect = PyMongoError("write failed")
    response = state["client"].post(
        "/api/bookings/booking-a1/cancel", headers=state["headers_a"]
    )

    assert response.status_code == 503
    assert state["bookings"]["booking-a1"]["status"] == "confirmed"
    assert state["event"]["available_seats"] == 14


def test_missing_event_prevents_cancellation(history_client):
    state = history_client
    state["events_collection"].find_one.side_effect = None
    state["events_collection"].find_one.return_value = None
    response = state["client"].post(
        "/api/bookings/booking-a1/cancel", headers=state["headers_a"]
    )

    assert response.status_code == 409
    assert state["bookings"]["booking-a1"]["status"] == "confirmed"


def test_history_treats_pymongo_naive_datetimes_as_utc(history_client):
    state = history_client
    state["bookings"]["booking-a1"]["booking_date"] = datetime.now(timezone.utc).replace(
        tzinfo=None
    )
    state["bookings"]["booking-a2"]["booking_date"] = datetime.now(timezone.utc).replace(
        tzinfo=None
    )
    state["event"]["event_date_time"] = state["event"]["event_date_time"].replace(
        tzinfo=None
    )

    response = state["client"].get("/api/bookings/me", headers=state["headers_a"])

    assert response.status_code == 200
    booking = next(item for item in response.json() if item["id"] == "booking-a1")
    assert booking["booking_date"].endswith("Z")
    assert booking["event"]["event_date_time"].endswith("Z")
