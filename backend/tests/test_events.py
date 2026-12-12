from datetime import datetime, timezone
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.config import JWTSettings
from app.main import create_app
from app.tokens import create_access_token

TEST_SECRET = "phase-five-test-secret-that-is-long-enough"


class FakeCursor:
    def __init__(self, items=()):
        self.items = list(items)
        self.sort_args = None
        self.skip_count = None
        self.limit_count = None

    def sort(self, field, direction):
        self.sort_args = (field, direction)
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


def make_event(**overrides):
    event = {
        "_id": str(uuid4()),
        "event_code": "ROCK-001",
        "name": "Rock Night",
        "venue": "Central Hall",
        "category": "concert",
        "event_date_time": datetime(2099, 6, 15, 19, 0, tzinfo=timezone.utc),
        "ticket_price": 25.5,
        "total_seats": 100,
        "available_seats": 100,
        "created_at": datetime(2026, 1, 1, tzinfo=timezone.utc),
    }
    event.update(overrides)
    return event


@pytest.fixture
def event_client(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "20")
    admin = {"_id": "admin-1", "name": "Admin", "email": "admin@example.com", "role": "admin"}
    normal = {"_id": "user-1", "name": "User", "email": "user@example.com", "role": "user"}
    users = MagicMock()
    users.find_one.side_effect = lambda query: next(
        (user for user in (admin, normal) if user["_id"] == query.get("_id")), None
    )
    events = MagicMock()
    bookings = MagicMock()
    bookings.find_one.return_value = None
    collections = {"users": users, "events": events, "bookings": bookings}
    database = MagicMock()
    database.__getitem__.side_effect = collections.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    admin_token = create_access_token(admin["_id"], admin["role"], JWTSettings(TEST_SECRET, 20))
    user_token = create_access_token(normal["_id"], normal["role"], JWTSettings(TEST_SECRET, 20))
    with TestClient(app) as client:
        yield {
            "client": client,
            "admin": admin,
            "normal": normal,
            "events": events,
            "bookings": bookings,
            "users": users,
            "database": database,
            "mongo_client": mongo_client,
            "admin_headers": {"Authorization": f"Bearer {admin_token}"},
            "user_headers": {"Authorization": f"Bearer {user_token}"},
        }


def valid_event_payload(**overrides):
    payload = {
        "event_code": "rock-001",
        "name": "Rock Night",
        "venue": "Central Hall",
        "category": "concert",
        "event_date_time": "2099-06-15T19:00:00+00:00",
        "ticket_price": 25.5,
        "total_seats": 100,
    }
    payload.update(overrides)
    return payload


def test_event_code_index_is_created_once_during_lifespan(event_client):
    client = event_client["client"]
    for _ in range(2):
        response = client.get("/api/events", headers=event_client["user_headers"])
        assert response.status_code == 200

    event_client["events"].create_index.assert_called_once_with("event_code", unique=True)


def test_admin_can_create_event(event_client):
    events = event_client["events"]
    client = event_client["client"]
    response = client.post(
        "/api/events", json=valid_event_payload(), headers=event_client["admin_headers"]
    )

    assert response.status_code == 201
    saved = events.insert_one.call_args.args[0]
    assert response.json()["id"] == saved["_id"]
    assert saved["event_code"] == "ROCK-001"
    assert saved["available_seats"] == saved["total_seats"] == 100
    assert saved["created_at"].tzinfo == timezone.utc
    assert "_id" not in response.json()


def test_normal_user_cannot_create_event(event_client):
    response = event_client["client"].post(
        "/api/events", json=valid_event_payload(), headers=event_client["user_headers"]
    )
    assert response.status_code == 403


def test_unauthenticated_user_cannot_create_or_list_events(event_client):
    client = event_client["client"]
    assert client.post("/api/events", json=valid_event_payload()).status_code == 401
    assert client.get("/api/events").status_code == 401


def test_duplicate_event_code_returns_conflict(event_client):
    event_client["events"].insert_one.side_effect = DuplicateKeyError("duplicate code")
    response = event_client["client"].post(
        "/api/events", json=valid_event_payload(), headers=event_client["admin_headers"]
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    "overrides",
    [
        {"category": "miscellaneous"},
        {"ticket_price": -1},
        {"total_seats": 0},
        {"total_seats": 1.5},
        {"event_date_time": "not-a-date"},
        {"event_date_time": "2099-06-15T19:00:00"},
        {"available_seats": 1},
        {"_id": "client-chosen"},
    ],
)
def test_invalid_event_data_is_rejected(event_client, overrides):
    response = event_client["client"].post(
        "/api/events",
        json=valid_event_payload(**overrides),
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 422
    event_client["events"].insert_one.assert_not_called()


def test_admin_can_list_upcoming_events_with_pagination(event_client):
    event = make_event()
    cursor = FakeCursor([make_event(_id="first"), make_event(_id="second"), event])
    event_client["events"].find.return_value = cursor
    response = event_client["client"].get(
        "/api/events?limit=4&skip=2", headers=event_client["user_headers"]
    )

    assert response.status_code == 200
    assert response.json()[0]["event_code"] == "ROCK-001"
    query = event_client["events"].find.call_args.args[0]
    assert query["event_date_time"]["$gt"].tzinfo == timezone.utc
    assert cursor.sort_args == ("event_date_time", 1)
    assert cursor.skip_count == 2
    assert cursor.limit_count == 4


def test_list_excludes_started_events_in_database_query(event_client):
    event_client["events"].find.return_value = FakeCursor([])
    response = event_client["client"].get("/api/events", headers=event_client["user_headers"])
    assert response.status_code == 200
    assert event_client["events"].find.call_args.args[0]["event_date_time"]["$gt"]


@pytest.mark.parametrize(
    ("params", "expected_key", "expected_value"),
    [
        ({"name": "Rock"}, "name", {"$regex": "Rock", "$options": "i"}),
        ({"venue": "Hall"}, "venue", {"$regex": "Hall", "$options": "i"}),
        ({"category": "concert"}, "category", "concert"),
        ({"date_from": "2030-01-01T00:00:00Z"}, "event_date_time", "$gte"),
        ({"date_to": "2040-01-01T00:00:00Z"}, "event_date_time", "$lte"),
        ({"min_price": "10"}, "ticket_price", "$gte"),
        ({"max_price": "50"}, "ticket_price", "$lte"),
    ],
)
def test_event_search_applies_each_filter(event_client, params, expected_key, expected_value):
    event_client["events"].find.return_value = FakeCursor([])
    response = event_client["client"].get(
        "/api/events/search", params=params, headers=event_client["user_headers"]
    )
    assert response.status_code == 200
    query = event_client["events"].find.call_args.args[0]
    if expected_key == "event_date_time" or expected_key == "ticket_price":
        assert expected_value in query[expected_key]
    else:
        assert query[expected_key] == expected_value


def test_event_search_combines_filters_and_paginates(event_client):
    cursor = FakeCursor([])
    event_client["events"].find.return_value = cursor
    response = event_client["client"].get(
        "/api/events/search?name=Rock&venue=Hall&category=concert&min_price=10&max_price=50&limit=3&skip=1",
        headers=event_client["user_headers"],
    )

    assert response.status_code == 200
    query = event_client["events"].find.call_args.args[0]
    assert query["name"] == {"$regex": "Rock", "$options": "i"}
    assert query["venue"] == {"$regex": "Hall", "$options": "i"}
    assert query["category"] == "concert"
    assert query["ticket_price"] == {"$gte": 10.0, "$lte": 50.0}
    assert cursor.skip_count == 1
    assert cursor.limit_count == 3


def test_event_search_rejects_reversed_date_and_price_ranges(event_client):
    client = event_client["client"]
    headers = event_client["user_headers"]
    bad_dates = client.get(
        "/api/events/search?date_from=2040-01-01T00:00:00Z&date_to=2030-01-01T00:00:00Z",
        headers=headers,
    )
    bad_prices = client.get("/api/events/search?min_price=50&max_price=10", headers=headers)
    assert bad_dates.status_code == 422
    assert bad_prices.status_code == 422


def test_admin_can_update_event_without_overwriting_unsupplied_fields(event_client):
    event_id = str(uuid4())
    updated = make_event(_id=event_id, name="Updated Rock Night")
    event_client["events"].find_one_and_update.return_value = updated
    response = event_client["client"].put(
        f"/api/events/{event_id}",
        json={"name": "Updated Rock Night"},
        headers=event_client["admin_headers"],
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Updated Rock Night"
    update_doc = event_client["events"].find_one_and_update.call_args.args[1]["$set"]
    assert update_doc == {"name": "Updated Rock Night"}
    assert "available_seats" not in update_doc


def test_normal_user_cannot_update_or_delete_event(event_client):
    event_id = str(uuid4())
    client = event_client["client"]
    headers = event_client["user_headers"]
    update = client.put(f"/api/events/{event_id}", json={"name": "No"}, headers=headers)
    delete = client.delete(f"/api/events/{event_id}", headers=headers)
    assert update.status_code == 403
    assert delete.status_code == 403


def test_update_rejects_duplicate_event_code(event_client):
    event_client["events"].find_one_and_update.side_effect = DuplicateKeyError("duplicate")
    response = event_client["client"].put(
        f"/api/events/{uuid4()}",
        json={"event_code": "ROCK-002"},
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 409


def test_update_rejects_available_seat_changes(event_client):
    response = event_client["client"].put(
        f"/api/events/{uuid4()}",
        json={"available_seats": 5},
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 422


def test_nonexistent_event_update_returns_404(event_client):
    event_client["events"].find_one_and_update.return_value = None
    event_client["events"].find_one.return_value = None
    response = event_client["client"].put(
        f"/api/events/{uuid4()}",
        json={"name": "Missing"},
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 404


def test_invalid_event_id_returns_422(event_client):
    response = event_client["client"].put(
        "/api/events/not-a-uuid", json={"name": "X"}, headers=event_client["admin_headers"]
    )
    assert response.status_code == 422


def test_admin_can_delete_event_without_bookings(event_client):
    event_id = str(uuid4())
    event_client["events"].find_one.return_value = {"_id": event_id}
    event_client["events"].delete_one.return_value.deleted_count = 1
    response = event_client["client"].delete(
        f"/api/events/{event_id}", headers=event_client["admin_headers"]
    )

    assert response.status_code == 200
    assert response.json()["message"] == "Event deleted successfully."
    event_client["bookings"].find_one.assert_called_once_with({"event_id": event_id}, {"_id": 1})


def test_delete_is_blocked_when_bookings_exist(event_client):
    event_id = str(uuid4())
    event_client["events"].find_one.return_value = {"_id": event_id}
    event_client["bookings"].find_one.return_value = {"_id": "booking-1"}
    response = event_client["client"].delete(
        f"/api/events/{event_id}", headers=event_client["admin_headers"]
    )

    assert response.status_code == 409
    event_client["events"].delete_one.assert_not_called()


def test_nonexistent_event_delete_returns_404(event_client):
    event_client["events"].find_one.return_value = None
    response = event_client["client"].delete(
        f"/api/events/{uuid4()}", headers=event_client["admin_headers"]
    )
    assert response.status_code == 404


def test_event_index_failure_keeps_health_available_and_event_api_unavailable(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "20")
    users = MagicMock()
    events = MagicMock()
    events.create_index.side_effect = PyMongoError("database unavailable")
    database = MagicMock()
    database.__getitem__.side_effect = {"users": users, "events": events}.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    admin_token = create_access_token("admin-1", "admin", JWTSettings(TEST_SECRET, 20))
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))

    with TestClient(app) as client:
        health = client.get("/health")
        events_response = client.get(
            "/api/events", headers={"Authorization": f"Bearer {admin_token}"}
        )

    assert health.status_code == 200
    assert events_response.status_code == 503
    mongo_client.close.assert_called_once_with()


@pytest.mark.parametrize(
    ("old_total", "old_available", "new_total", "expected_available"),
    [(100, 60, 120, 80), (100, 60, 80, 40)],
)
def test_update_total_seats_preserves_booked_ticket_count(
    event_client, old_total, old_available, new_total, expected_available
):
    event_id = str(uuid4())
    updated = make_event(
        _id=event_id, total_seats=new_total, available_seats=expected_available
    )
    events = event_client["events"]
    events.find_one_and_update.return_value = updated

    response = event_client["client"].put(
        f"/api/events/{event_id}",
        json={"total_seats": new_total},
        headers=event_client["admin_headers"],
    )

    assert response.status_code == 200
    assert response.json()["total_seats"] == new_total
    assert response.json()["available_seats"] == expected_available
    booked_before = old_total - old_available
    booked_after = response.json()["total_seats"] - response.json()["available_seats"]
    assert booked_after == booked_before

    query, update = events.find_one_and_update.call_args.args[:2]
    assert query["_id"] == event_id
    assert query["$expr"] == {
        "$gte": ["$available_seats", {"$subtract": ["$total_seats", new_total]}]
    }
    assert isinstance(update, list)
    set_stage = update[0]["$set"]
    assert set_stage["total_seats"] == new_total
    assert set_stage["available_seats"] == {
        "$add": ["$available_seats", {"$subtract": [new_total, "$total_seats"]}]
    }


def test_update_rejects_total_seats_below_booked_tickets(event_client):
    event_id = str(uuid4())
    events = event_client["events"]
    events.find_one_and_update.return_value = None
    events.find_one.return_value = {"_id": event_id}

    response = event_client["client"].put(
        f"/api/events/{event_id}",
        json={"total_seats": 30},
        headers=event_client["admin_headers"],
    )

    assert response.status_code == 409
    assert response.json()["detail"] == (
        "Total seats cannot be lower than the number of tickets already booked."
    )
    events.find_one_and_update.assert_called_once()


def test_admin_can_add_seats_atomically(event_client):
    event_id = str(uuid4())
    updated = make_event(_id=event_id, total_seats=120, available_seats=80)
    events = event_client["events"]
    events.find_one_and_update.return_value = updated

    response = event_client["client"].post(
        f"/api/events/{event_id}/add-seats",
        json={"additional_seats": 20},
        headers=event_client["admin_headers"],
    )

    assert response.status_code == 200
    assert response.json()["id"] == event_id
    assert response.json()["total_seats"] == 120
    assert response.json()["available_seats"] == 80
    assert "_id" not in response.json()
    query, update = events.find_one_and_update.call_args.args[:2]
    assert query == {"_id": event_id}
    assert update == {"$inc": {"total_seats": 20, "available_seats": 20}}
    assert events.find_one_and_update.call_args.kwargs["return_document"] == ReturnDocument.AFTER


def test_adding_seats_more_than_once_accumulates_each_increment(event_client):
    event_id = str(uuid4())
    events = event_client["events"]
    events.find_one_and_update.side_effect = [
        make_event(_id=event_id, total_seats=110, available_seats=70),
        make_event(_id=event_id, total_seats=125, available_seats=85),
    ]
    client = event_client["client"]
    headers = event_client["admin_headers"]

    first = client.post(
        f"/api/events/{event_id}/add-seats", json={"additional_seats": 10}, headers=headers
    )
    second = client.post(
        f"/api/events/{event_id}/add-seats", json={"additional_seats": 15}, headers=headers
    )

    assert first.status_code == second.status_code == 200
    assert second.json()["total_seats"] == 125
    assert second.json()["available_seats"] == 85
    assert [call.args[1] for call in events.find_one_and_update.call_args_list] == [
        {"$inc": {"total_seats": 10, "available_seats": 10}},
        {"$inc": {"total_seats": 15, "available_seats": 15}},
    ]


@pytest.mark.parametrize(
    "payload",
    [{}, {"additional_seats": 0}, {"additional_seats": -3},
     {"additional_seats": 1.5}, {"additional_seats": "many"}],
)
def test_add_seats_rejects_invalid_quantities(event_client, payload):
    response = event_client["client"].post(
        f"/api/events/{uuid4()}/add-seats",
        json=payload,
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 422
    event_client["events"].find_one_and_update.assert_not_called()


def test_add_seats_rejects_normal_and_unauthenticated_users(event_client):
    event_id = str(uuid4())
    client = event_client["client"]
    path = f"/api/events/{event_id}/add-seats"

    forbidden = client.post(
        path, json={"additional_seats": 5}, headers=event_client["user_headers"]
    )
    unauthenticated = client.post(path, json={"additional_seats": 5})

    assert forbidden.status_code == 403
    assert unauthenticated.status_code == 401
    event_client["events"].find_one_and_update.assert_not_called()


def test_add_seats_returns_404_for_missing_event(event_client):
    event_client["events"].find_one_and_update.return_value = None
    response = event_client["client"].post(
        f"/api/events/{uuid4()}/add-seats",
        json={"additional_seats": 5},
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 404


def test_add_seats_returns_503_when_database_is_unavailable(event_client):
    event_client["client"].app.state.database = None
    response = event_client["client"].post(
        f"/api/events/{uuid4()}/add-seats",
        json={"additional_seats": 5},
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 503


def test_add_seats_maps_database_errors_to_service_unavailable(event_client):
    event_client["events"].find_one_and_update.side_effect = PyMongoError("write failed")
    response = event_client["client"].post(
        f"/api/events/{uuid4()}/add-seats",
        json={"additional_seats": 5},
        headers=event_client["admin_headers"],
    )
    assert response.status_code == 503

@pytest.mark.parametrize("category", ["workshop", "festival", "exhibition", "comedy_show"])
def test_admin_can_create_each_additional_supported_category(event_client, category):
    response = event_client["client"].post(
        "/api/events",
        json=valid_event_payload(category=category),
        headers=event_client["admin_headers"],
    )

    assert response.status_code == 201
    assert response.json()["category"] == category
    assert event_client["events"].insert_one.call_args.args[0]["category"] == category


@pytest.mark.parametrize("category", ["workshop", "festival", "exhibition", "comedy_show"])
def test_event_search_accepts_each_additional_supported_category(event_client, category):
    event_client["events"].find.return_value = FakeCursor([])

    response = event_client["client"].get(
        "/api/events/search", params={"category": category}, headers=event_client["user_headers"]
    )

    assert response.status_code == 200
    assert event_client["events"].find.call_args.args[0]["category"] == category


@pytest.mark.parametrize("category", ["workshop", "festival", "exhibition", "comedy_show"])
def test_admin_can_update_event_to_each_additional_supported_category(event_client, category):
    event_id = str(uuid4())
    event_client["events"].find_one_and_update.return_value = make_event(
        _id=event_id, category=category
    )

    response = event_client["client"].put(
        f"/api/events/{event_id}",
        json={"category": category},
        headers=event_client["admin_headers"],
    )

    assert response.status_code == 200
    assert response.json()["category"] == category
