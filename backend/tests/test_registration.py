from datetime import datetime
from unittest.mock import MagicMock, Mock

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError

from app.main import create_app


@pytest.fixture
def registration_client(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    collection = MagicMock()
    collection.insert_one.return_value.inserted_id = "user-123"
    events = MagicMock()
    database = MagicMock()
    database.__getitem__.side_effect = {"users": collection, "events": events}.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    with TestClient(app) as client:
        yield client, collection


def test_successful_registration_returns_safe_user(registration_client):
    client, collection = registration_client
    response = client.post(
        "/api/auth/register",
        json={"name": "Priya Sharma", "email": "priya@example.com", "password": "long-password"},
    )
    assert response.status_code == 201
    saved_user = collection.insert_one.call_args.args[0]
    assert response.json() == {"id": saved_user["_id"], "name": "Priya Sharma", "email": "priya@example.com", "role": "user"}
    assert "password" not in response.json()
    assert "password_hash" not in response.json()
    assert saved_user["_id"]
    assert isinstance(saved_user["created_at"], datetime)
    assert saved_user["role"] == "user"
    assert saved_user["password_hash"].startswith("$argon2id$")
    assert "password" not in saved_user
    collection.create_index.assert_called_once_with("email", unique=True)


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"email": "priya@example.com", "password": "long-password"}, "name"),
        ({"name": "Priya", "email": "not-an-email", "password": "long-password"}, "email"),
        ({"name": "Priya", "email": "priya@example.com"}, "password"),
        ({"name": "Priya", "email": "priya@example.com", "password": "short"}, "password"),
        ({"name": "   ", "email": "priya@example.com", "password": "long-password"}, "name"),
    ],
)
def test_invalid_registration_is_rejected(registration_client, payload, field):
    client, collection = registration_client
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 422
    assert any(field in str(error["loc"]) for error in response.json()["detail"])
    collection.insert_one.assert_not_called()


def test_registration_normalizes_email(registration_client):
    client, collection = registration_client
    response = client.post(
        "/api/auth/register",
        json={"name": "Priya", "email": "  Priya@Example.COM  ", "password": "long-password"},
    )
    assert response.status_code == 201
    assert response.json()["email"] == "priya@example.com"
    assert collection.insert_one.call_args.args[0]["email"] == "priya@example.com"


def test_duplicate_email_returns_conflict(registration_client):
    client, collection = registration_client
    collection.insert_one.side_effect = DuplicateKeyError("duplicate email")
    response = client.post(
        "/api/auth/register",
        json={"name": "Priya", "email": "priya@example.com", "password": "long-password"},
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "An account with this email already exists."


def test_registration_rejects_admin_role(registration_client):
    client, collection = registration_client
    response = client.post(
        "/api/auth/register",
        json={"name": "Priya", "email": "priya@example.com", "password": "long-password", "role": "admin"},
    )
    assert response.status_code == 422
    collection.insert_one.assert_not_called()






def test_index_is_initialized_once_for_multiple_registration_requests(registration_client):
    client, collection = registration_client
    for email in ("first@example.com", "second@example.com"):
        response = client.post(
            "/api/auth/register",
            json={"name": "Priya", "email": email, "password": "long-password"},
        )
        assert response.status_code == 201

    collection.create_index.assert_called_once_with("email", unique=True)


def test_concurrent_duplicate_registrations_create_only_one_user(monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier, Lock

    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    collection = MagicMock()
    events = MagicMock()
    database = MagicMock()
    database.__getitem__.side_effect = {"users": collection, "events": events}.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    insert_barrier = Barrier(2)
    insert_lock = Lock()
    saved_emails = set()

    def insert_with_unique_email(document):
        insert_barrier.wait(timeout=5)
        with insert_lock:
            if document["email"] in saved_emails:
                raise DuplicateKeyError("duplicate email")
            saved_emails.add(document["email"])

    collection.insert_one.side_effect = insert_with_unique_email
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    payload = {
        "name": "Priya",
        "email": "same@example.com",
        "password": "long-password",
    }
    with TestClient(app) as client:
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(
                pool.map(lambda _: client.post("/api/auth/register", json=payload), range(2))
            )

    assert sorted(response.status_code for response in responses) == [201, 409]
    assert saved_emails == {"same@example.com"}
    collection.create_index.assert_called_once_with("email", unique=True)


def test_registration_is_unavailable_when_index_initialization_fails(monkeypatch):
    from pymongo.errors import PyMongoError

    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    collection = MagicMock()
    collection.create_index.side_effect = PyMongoError("database unavailable")
    events = MagicMock()
    database = MagicMock()
    database.__getitem__.side_effect = {"users": collection, "events": events}.__getitem__
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))

    with TestClient(app) as client:
        health = client.get("/health")
        response = client.post(
            "/api/auth/register",
            json={"name": "Priya", "email": "priya@example.com", "password": "long-password"},
        )

    assert health.status_code == 200
    assert response.status_code == 503
    assert response.json()["detail"] == (
        "User registration is unavailable because the database is not configured."
    )
    collection.insert_one.assert_not_called()
    mongo_client.close.assert_called_once_with()
