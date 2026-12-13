from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.config import JWTSettings
from app.main import create_app
from app.tokens import create_access_token

TEST_SECRET = "admin-api-test-secret-that-is-long-enough"


class FakeCursor:
    def __init__(self, items):
        self.items = list(items)
        self.sort_args = None
        self.skip_count = None
        self.limit_count = None

    def sort(self, field, direction):
        self.sort_args = (field, direction)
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


@pytest.fixture
def admin_api_client(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "20")

    admin = {"_id": "admin-1", "name": "Admin", "email": "admin@example.com", "role": "admin", "created_at": datetime.now(timezone.utc)}
    normal = {"_id": "user-1", "name": "User", "email": "user@example.com", "role": "user", "password_hash": "private-hash", "access_token": "private-token", "created_at": datetime.now(timezone.utc) - timedelta(days=4)}
    second_normal = {"_id": "user-2", "name": "Second User", "email": "second@example.com", "role": "user", "password_hash": "another-private-hash", "access_token": "another-private-token", "created_at": datetime.now(timezone.utc) - timedelta(days=1)}
    users_data = [normal, second_normal]
    event_id = str(uuid4())
    past_event = {
        "_id": str(uuid4()), "event_code": "PAST-001", "name": "Past Event",
        "venue": "Old Hall", "category": "concert",
        "event_date_time": datetime.now(timezone.utc) - timedelta(days=2),
        "ticket_price": 10.0, "total_seats": 20, "available_seats": 15,
        "created_at": datetime.now(timezone.utc) - timedelta(days=10),
    }
    future_event = {
        "_id": event_id, "event_code": "FUTURE-001", "name": "Future Event",
        "venue": "Main Hall", "category": "conference",
        "event_date_time": datetime.now(timezone.utc) + timedelta(days=2),
        "ticket_price": 25.0, "total_seats": 40, "available_seats": 35,
        "created_at": datetime.now(timezone.utc),
    }
    events_data = [past_event, future_event]
    bookings_data = [
        {
            "_id": "booking-old", "user_id": "user-1", "event_id": past_event["_id"],
            "ticket_quantity": 1, "ticket_price": 10.0, "total_price": 10.0,
            "booking_date": datetime.now(timezone.utc) - timedelta(days=3), "status": "cancelled",
        },
        {
            "_id": "booking-new", "user_id": "user-1", "event_id": event_id,
            "ticket_quantity": 2, "ticket_price": 25.0, "total_price": 50.0,
            "booking_date": datetime.now(timezone.utc) - timedelta(days=1), "status": "confirmed",
        },
    ]

    users = MagicMock()
    users.find_one.side_effect = lambda query, *args, **kwargs: {
        "admin-1": admin,
        "user-1": normal,
    }.get(query.get("_id"))
    user_cursors = []
    def find_users(query, *args, **kwargs):
        cursor = FakeCursor([user for user in users_data if user.get("role") == query.get("role")])
        user_cursors.append(cursor)
        return cursor

    users.find.side_effect = find_users
    users.count_documents.side_effect = lambda query: sum(user.get("role") == query.get("role") for user in users_data)
    events = MagicMock()
    events.find.side_effect = lambda query, *args, **kwargs: FakeCursor(events_data)
    events.find_one.side_effect = lambda query, *args, **kwargs: next(
        (event for event in events_data if event["_id"] == query.get("_id")), None
    )
    def count_events(query):
        if not query:
            return len(events_data)
        date_filter = query.get("event_date_time", {})
        cutoff = date_filter.get("$gt")
        if cutoff is not None:
            return sum(event["event_date_time"] > cutoff for event in events_data)
        return 0

    events.count_documents.side_effect = count_events
    bookings = MagicMock()
    booking_cursors = []
    def find_bookings(query, *args, **kwargs):
        cursor = FakeCursor(bookings_data)
        booking_cursors.append(cursor)
        return cursor

    bookings.find.side_effect = find_bookings
    bookings.count_documents.side_effect = lambda query: (
        2 if not query else sum(booking["status"] == query.get("status") for booking in bookings_data)
    )

    database = MagicMock()
    database.__getitem__.side_effect = {"users": users, "events": events, "bookings": bookings}.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    admin_token = create_access_token(admin["_id"], admin["role"], JWTSettings(TEST_SECRET, 20))
    user_token = create_access_token(normal["_id"], normal["role"], JWTSettings(TEST_SECRET, 20))

    with TestClient(app) as client:
        yield {
            "client": client,
            "admin_headers": {"Authorization": f"Bearer {admin_token}"},
            "user_headers": {"Authorization": f"Bearer {user_token}"},
            "events": events,
            "bookings": bookings,
            "users": users,
            "users_data": users_data,
            "user_cursors": user_cursors,
            "booking_cursors": booking_cursors,
            "past_event": past_event,
            "future_event": future_event,
        }


def test_admin_dashboard_counts_all_events_and_booking_statuses(admin_api_client):
    state = admin_api_client
    response = state["client"].get("/api/admin/dashboard", headers=state["admin_headers"])

    assert response.status_code == 200
    stats = response.json()
    assert stats["total_users"] == 2
    assert {
        key: stats[key]
        for key in (
            "total_events",
            "upcoming_events",
            "total_bookings",
            "confirmed_bookings",
            "cancelled_bookings",
        )
    } == {
        "total_events": 2,
        "upcoming_events": 1,
        "total_bookings": 2,
        "confirmed_bookings": 1,
        "cancelled_bookings": 1,
    }
    assert state["events"].count_documents.call_count == 2
    event_queries = [call.args[0] for call in state["events"].count_documents.call_args_list]
    assert {} in event_queries
    upcoming_query = next(query for query in event_queries if query)
    assert set(upcoming_query) == {"event_date_time"}
    assert set(upcoming_query["event_date_time"]) == {"$gt"}
    assert upcoming_query["event_date_time"]["$gt"].tzinfo is not None
    assert state["bookings"].count_documents.call_count == 3
    booking_queries = [call.args[0] for call in state["bookings"].count_documents.call_args_list]
    assert {} in booking_queries
    assert {"status": "confirmed"} in booking_queries
    assert {"status": "cancelled"} in booking_queries
    assert state["users"].count_documents.call_args.args[0] == {"role": "user"}


def test_admin_registered_users_are_paginated_and_return_only_safe_fields(admin_api_client):
    state = admin_api_client
    first_page = state["client"].get(
        "/api/admin/users?page=1&limit=1", headers=state["admin_headers"]
    )
    second_page = state["client"].get(
        "/api/admin/users?page=2&limit=1", headers=state["admin_headers"]
    )

    assert first_page.status_code == second_page.status_code == 200
    assert first_page.json()[0]["id"] == "user-2"
    assert first_page.json()[0]["name"] == "Second User"
    assert first_page.json()[0]["email"] == "second@example.com"
    assert datetime.fromisoformat(first_page.json()[0]["created_at"]) == state["users_data"][1]["created_at"]
    assert second_page.json()[0]["id"] == "user-1"
    assert not {"password", "password_hash", "access_token", "token"}.intersection(first_page.json()[0])
    assert [call.args for call in state["users"].find.call_args_list] == [
        ({"role": "user"}, {"_id": 1, "name": 1, "email": 1, "created_at": 1}),
        ({"role": "user"}, {"_id": 1, "name": 1, "email": 1, "created_at": 1}),
    ]
    assert [cursor.skip_count for cursor in state["user_cursors"]] == [0, 1]
    assert [cursor.limit_count for cursor in state["user_cursors"]] == [1, 1]


def test_admin_all_events_endpoint_includes_past_and_upcoming_events_with_pagination(admin_api_client):
    state = admin_api_client
    first_page = state["client"].get(
        "/api/admin/events?page=1&limit=1", headers=state["admin_headers"]
    )
    second_page = state["client"].get(
        "/api/admin/events?page=2&limit=1", headers=state["admin_headers"]
    )

    assert first_page.status_code == second_page.status_code == 200
    first_event = first_page.json()[0]
    second_event = second_page.json()[0]
    assert {first_event["id"], second_event["id"]} == {state["past_event"]["_id"], state["future_event"]["_id"]}
    assert [call.args[0] for call in state["events"].find.call_args_list] == [{}, {}]


def test_admin_booking_records_are_paginated_and_include_related_display_info(admin_api_client):
    state = admin_api_client
    first_page = state["client"].get(
        "/api/admin/bookings?page=1&limit=1", headers=state["admin_headers"]
    )
    second_page = state["client"].get(
        "/api/admin/bookings?page=2&limit=1", headers=state["admin_headers"]
    )

    assert first_page.status_code == second_page.status_code == 200
    booking = first_page.json()[0]
    assert booking["id"] == "booking-new"
    assert booking["status"] == "confirmed"
    assert booking["ticket_quantity"] == 2
    assert booking["total_price"] == 50.0
    assert booking["booking_date"]
    assert booking["event"]["name"] == "Future Event"
    assert booking["event"]["venue"] == "Main Hall"
    assert booking["user"] == {"name": "User", "email": "user@example.com"}
    assert "password_hash" not in booking["user"]
    assert "access_token" not in booking["user"]
    assert second_page.json()[0]["id"] == "booking-old"
    assert second_page.json()[0]["status"] == "cancelled"
    assert len(state["booking_cursors"]) == 2
    assert [cursor.sort_args for cursor in state["booking_cursors"]] == [
        ("booking_date", -1), ("booking_date", -1)
    ]
    assert [cursor.skip_count for cursor in state["booking_cursors"]] == [0, 1]
    assert [cursor.limit_count for cursor in state["booking_cursors"]] == [1, 1]
    user_lookup_calls = [call for call in state["users"].find_one.call_args_list if len(call.args) > 1]
    assert len(user_lookup_calls) == 2
    assert all(call.args[1] == {"_id": 0, "name": 1, "email": 1} for call in user_lookup_calls)


@pytest.mark.parametrize("path", [
    "/api/admin/dashboard",
    "/api/admin/events",
    "/api/admin/bookings",
    "/api/admin/users",
])
def test_admin_read_endpoints_reject_normal_users(admin_api_client, path):
    response = admin_api_client["client"].get(path, headers=admin_api_client["user_headers"])
    assert response.status_code == 403


@pytest.mark.parametrize("path", [
    "/api/admin/dashboard",
    "/api/admin/events",
    "/api/admin/bookings",
    "/api/admin/users",
])
def test_admin_read_endpoints_require_authentication(admin_api_client, path):
    response = admin_api_client["client"].get(path)
    assert response.status_code == 401


def test_admin_dashboard_maps_database_failures_to_service_unavailable(admin_api_client):
    state = admin_api_client
    state["events"].count_documents.side_effect = PyMongoError("database unavailable")

    response = state["client"].get("/api/admin/dashboard", headers=state["admin_headers"])

    assert response.status_code == 503


def test_admin_all_events_maps_database_failures_to_service_unavailable(admin_api_client):
    state = admin_api_client
    state["events"].find.side_effect = PyMongoError("database unavailable")

    response = state["client"].get("/api/admin/events", headers=state["admin_headers"])

    assert response.status_code == 503


def test_admin_booking_list_maps_database_failures_to_service_unavailable(admin_api_client):
    state = admin_api_client
    state["bookings"].find.side_effect = PyMongoError("database unavailable")

    response = state["client"].get("/api/admin/bookings", headers=state["admin_headers"])

    assert response.status_code == 503

def test_admin_dashboard_maps_booking_count_failures_to_service_unavailable(admin_api_client):
    state = admin_api_client
    state["bookings"].count_documents.side_effect = PyMongoError("database unavailable")

    response = state["client"].get("/api/admin/dashboard", headers=state["admin_headers"])

    assert response.status_code == 503


def test_admin_dashboard_maps_user_count_failures_to_service_unavailable(admin_api_client):
    state = admin_api_client
    state["users"].count_documents.side_effect = PyMongoError("database unavailable")

    response = state["client"].get("/api/admin/dashboard", headers=state["admin_headers"])

    assert response.status_code == 503


def test_admin_users_list_maps_database_failures_to_service_unavailable(admin_api_client):
    state = admin_api_client
    state["users"].find.side_effect = PyMongoError("database unavailable")

    response = state["client"].get("/api/admin/users", headers=state["admin_headers"])

    assert response.status_code == 503






