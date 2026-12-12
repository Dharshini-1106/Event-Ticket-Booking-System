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

TEST_SECRET = "phase-six-test-secret-that-is-long-enough"


class FakeTransactionSession:
    def __init__(self, event_state, bookings):
        self.event_state = event_state
        self.bookings = bookings

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, traceback):
        return False

    def with_transaction(self, callback):
        before = self.event_state["available_seats"]
        booking_count = len(self.bookings)
        try:
            return callback(self)
        except Exception:
            self.event_state["available_seats"] = before
            del self.bookings[booking_count:]
            raise


@pytest.fixture
def booking_client(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "20")
    user = {"_id": "user-6", "name": "Booker", "email": "booker@example.com", "role": "user"}
    event = {
        "_id": str(uuid4()),
        "event_code": "BOOK-01",
        "name": "Future Show",
        "venue": "Main Hall",
        "category": "concert",
        "event_date_time": datetime.now(timezone.utc) + timedelta(days=10),
        "ticket_price": 19.95,
        "total_seats": 10,
        "available_seats": 10,
    }
    stored_bookings = []
    users = MagicMock()
    users.find_one.return_value = user
    events = MagicMock()
    events.find_one.return_value = event
    bookings = MagicMock()
    bookings.insert_one.side_effect = lambda document, **kwargs: stored_bookings.append(deepcopy(document))
    database = MagicMock()
    database.__getitem__.side_effect = {"users": users, "events": events, "bookings": bookings}.__getitem__
    session = FakeTransactionSession(event, stored_bookings)
    mongo_client = MagicMock()
    mongo_client.start_session.return_value.__enter__.return_value = session
    mongo_client.__getitem__.return_value = database

    def reserve(query, update, **kwargs):
        quantity = -update["$inc"]["available_seats"]
        if query["_id"] != event["_id"]:
            return None
        event_start = event["event_date_time"]
        if event_start.tzinfo is None:
            event_start = event_start.replace(tzinfo=timezone.utc)
        if event_start <= query["event_date_time"]["$gt"]:
            return None
        if event["available_seats"] < query["available_seats"]["$gte"]:
            return None
        old = deepcopy(event)
        event["available_seats"] -= quantity
        return old

    events.find_one_and_update.side_effect = reserve
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    token = create_access_token(user["_id"], user["role"], JWTSettings(TEST_SECRET, 20))
    with TestClient(app) as client:
        yield {
            "client": client,
            "event": event,
            "events": events,
            "bookings": bookings,
            "stored_bookings": stored_bookings,
            "mongo_client": mongo_client,
            "user": user,
            "headers": {"Authorization": f"Bearer {token}"},
        }


def test_booking_one_ticket_succeeds_and_stores_price_snapshot(booking_client):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 1},
        headers=state["headers"],
    )

    assert response.status_code == 201
    assert response.json()["ticket_quantity"] == 1
    assert state["event"]["available_seats"] == 9
    saved = state["stored_bookings"][0]
    assert saved["user_id"] == state["user"]["_id"]
    assert saved["event_id"] == state["event"]["_id"]
    assert saved["ticket_quantity"] == 1
    assert saved["ticket_price"] == 19.95
    assert saved["total_price"] == 19.95
    assert saved["status"] == "confirmed"
    assert saved["booking_date"].tzinfo == timezone.utc
    assert "_id" not in response.json()


def test_booking_multiple_tickets_deducts_all_seats(booking_client):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 3},
        headers=state["headers"],
    )
    assert response.status_code == 201
    assert response.json()["total_price"] == 59.85
    assert state["event"]["available_seats"] == 7


def test_booking_accepts_assessment_tickets_request_field(booking_client):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"tickets": 2},
        headers=state["headers"],
    )

    assert response.status_code == 201
    assert response.json()["ticket_quantity"] == 2
    assert state["event"]["available_seats"] == 8
    assert state["stored_bookings"][0]["ticket_quantity"] == 2


@pytest.mark.parametrize("quantity", [0, -1, 1.5, "invalid"])
def test_invalid_ticket_quantity_is_rejected(booking_client, quantity):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": quantity},
        headers=state["headers"],
    )
    assert response.status_code == 422
    state["events"].find_one_and_update.assert_not_called()


def test_client_cannot_supply_booking_owned_fields(booking_client):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 1, "user_id": "someone-else", "status": "confirmed"},
        headers=state["headers"],
    )
    assert response.status_code == 422
    state["events"].find_one_and_update.assert_not_called()


def test_booking_requires_authentication(booking_client):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book", json={"ticket_quantity": 1}
    )
    assert response.status_code == 401


def test_booking_missing_event_returns_404(booking_client):
    state = booking_client
    state["events"].find_one_and_update.side_effect = None
    state["events"].find_one_and_update.return_value = None
    state["events"].find_one.return_value = None
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 1},
        headers=state["headers"],
    )
    assert response.status_code == 404


def test_booking_started_event_is_rejected(booking_client):
    state = booking_client
    state["event"]["event_date_time"] = datetime.now(timezone.utc) - timedelta(minutes=1)
    state["events"].find_one_and_update.return_value = None
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 1},
        headers=state["headers"],
    )
    assert response.status_code == 409
    state["bookings"].insert_one.assert_not_called()


def test_booking_with_insufficient_seats_returns_conflict(booking_client):
    state = booking_client
    state["event"]["available_seats"] = 2
    state["events"].find_one_and_update.return_value = None
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 3},
        headers=state["headers"],
    )
    assert response.status_code == 409
    state["bookings"].insert_one.assert_not_called()


def test_event_price_changes_do_not_change_saved_booking_price(booking_client):
    state = booking_client
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 2},
        headers=state["headers"],
    )
    assert response.status_code == 201
    state["event"]["ticket_price"] = 50
    assert state["stored_bookings"][0]["ticket_price"] == 19.95
    assert state["stored_bookings"][0]["total_price"] == 39.90


def test_booking_insert_failure_rolls_back_seat_deduction(booking_client):
    state = booking_client
    state["bookings"].insert_one.side_effect = PyMongoError("temporary write failure")
    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 2},
        headers=state["headers"],
    )
    assert response.status_code == 503
    assert state["event"]["available_seats"] == 10
    assert state["stored_bookings"] == []


def test_concurrent_bookings_cannot_overbook(booking_client):
    from concurrent.futures import ThreadPoolExecutor

    state = booking_client
    state["event"]["available_seats"] = 3
    lock = Lock()
    atomic_reserve = state["events"].find_one_and_update.side_effect

    def locked_reserve(query, update, **kwargs):
        with lock:
            return atomic_reserve(query, update, **kwargs)

    state["events"].find_one_and_update.side_effect = locked_reserve
    url = f"/api/events/{state['event']['_id']}/book"
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(
            pool.map(
                lambda _: state["client"].post(
                    url, json={"ticket_quantity": 2}, headers=state["headers"]
                ),
                range(2),
            )
        )

    assert sorted(response.status_code for response in responses) == [201, 409]
    assert state["event"]["available_seats"] == 1
    assert len(state["stored_bookings"]) == 1


def test_started_event_with_pymongo_naive_utc_datetime_returns_conflict(booking_client):
    state = booking_client
    state["event"]["event_date_time"] = (
        datetime.now(timezone.utc) - timedelta(minutes=1)
    ).replace(tzinfo=None)

    response = state["client"].post(
        f"/api/events/{state['event']['_id']}/book",
        json={"ticket_quantity": 1},
        headers=state["headers"],
    )

    assert response.status_code == 409
    state["bookings"].insert_one.assert_not_called()
