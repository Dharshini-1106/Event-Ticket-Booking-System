import base64
import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, Mock

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient

from app.main import create_app
from app.security import hash_password

TEST_SECRET = "phase-four-test-secret-that-is-long-enough"


def create_test_token(user_id, role="user", *, secret=TEST_SECRET, expires_at=None):
    header = {"alg": "HS256", "typ": "JWT"}
    expiration = expires_at or datetime.now(timezone.utc) + timedelta(minutes=5)
    payload = {"sub": user_id, "role": role, "exp": int(expiration.timestamp())}

    def encode_part(value):
        encoded = base64.urlsafe_b64encode(
            json.dumps(value, separators=(",", ":")).encode()
        ).rstrip(b"=")
        return encoded.decode()

    message = f"{encode_part(header)}.{encode_part(payload)}"
    signature = hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest()
    return f"{message}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


@pytest.fixture
def auth_client(monkeypatch):
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    monkeypatch.setenv("JWT_SECRET_KEY", TEST_SECRET)
    monkeypatch.setenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "15")
    user = {
        "_id": "user-123",
        "name": "Priya Sharma",
        "email": "priya@example.com",
        "password_hash": hash_password("correct-password"),
        "role": "user",
        "created_at": datetime.now(timezone.utc),
    }
    collection = MagicMock()
    collection.find_one.side_effect = lambda query: (
        user
        if query in ({"email": user["email"]}, {"_id": user["_id"]})
        else None
    )
    database = MagicMock()
    database.__getitem__.return_value = collection
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))
    with TestClient(app) as client:
        yield client, collection, user


def test_login_returns_signed_access_token_without_sensitive_fields(auth_client):
    client, collection, user = auth_client
    response = client.post(
        "/api/auth/login",
        json={"email": user["email"], "password": "correct-password"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    token_parts = body["access_token"].split(".")
    assert len(token_parts) == 3
    padded_payload = token_parts[1] + "=" * (-len(token_parts[1]) % 4)
    claims = json.loads(base64.urlsafe_b64decode(padded_payload))
    assert claims["sub"] == user["_id"]
    assert claims["role"] == user["role"]
    assert claims["exp"] - claims["iat"] == 15 * 60
    assert "password" not in body
    assert "password_hash" not in body
    assert TEST_SECRET not in response.text
    collection.find_one.assert_called_once_with({"email": user["email"]})


def test_login_normalizes_email(auth_client):
    client, collection, user = auth_client
    response = client.post(
        "/api/auth/login",
        json={"email": "  PRIYA@Example.COM ", "password": "correct-password"},
    )

    assert response.status_code == 200
    collection.find_one.assert_called_once_with({"email": user["email"]})


@pytest.mark.parametrize(
    "payload",
    [
        {"email": "unknown@example.com", "password": "correct-password"},
        {"email": "not-an-email", "password": "correct-password"},
        {"email": "priya@example.com", "password": "incorrect-password"},
    ],
)
def test_invalid_login_returns_same_generic_401(auth_client, payload):
    client, collection, _ = auth_client
    response = client.post("/api/auth/login", json=payload)

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password."
    assert "password_hash" not in response.text


def test_login_reports_missing_jwt_secret_safely(auth_client, monkeypatch):
    client, _, user = auth_client
    monkeypatch.setattr("app.config.load_dotenv", lambda: None)
    monkeypatch.delenv("JWT_SECRET_KEY")

    response = client.post(
        "/api/auth/login",
        json={"email": user["email"], "password": "correct-password"},
    )

    assert response.status_code == 503
    assert TEST_SECRET not in response.text


def test_me_returns_safe_user_with_valid_token(auth_client):
    client, collection, user = auth_client
    token = create_test_token(user["_id"], role="admin")

    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200
    assert response.json() == {
        "id": user["_id"],
        "name": user["name"],
        "email": user["email"],
        "role": "user",
    }
    assert "password_hash" not in response.text
    collection.find_one.assert_called_with({"_id": user["_id"]})


def test_me_rejects_missing_bearer_token(auth_client):
    client, _, _ = auth_client
    response = client.get("/api/auth/me")
    assert response.status_code == 401


@pytest.mark.parametrize(
    "token",
    [
        "not.a.valid-token",
        create_test_token("user-123", secret="different-secret-that-is-long-enough"),
        create_test_token("user-123", expires_at=datetime(2000, 1, 1, tzinfo=timezone.utc)),
    ],
)
def test_me_rejects_invalid_or_expired_token(auth_client, token):
    client, _, _ = auth_client
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401


def test_me_rejects_token_for_deleted_user(auth_client):
    client, collection, user = auth_client
    collection.find_one.side_effect = None
    collection.find_one.return_value = None
    token = create_test_token(user["_id"])

    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid or expired access token."


def _admin_probe_response(user, role_claim):
    from app.dependencies import require_admin

    collection = MagicMock()
    collection.find_one.return_value = user
    database = MagicMock()
    database.__getitem__.return_value = collection
    mongo_client = MagicMock()
    mongo_client.__getitem__.return_value = database
    app = create_app(mongo_client_factory=Mock(return_value=mongo_client))

    @app.get("/admin-probe")
    def admin_probe(current_user=Depends(require_admin)):
        return {"role": current_user["role"]}

    token = create_test_token(user["_id"], role=role_claim)
    with TestClient(app) as client:
        return client.get("/admin-probe", headers={"Authorization": f"Bearer {token}"})


def test_admin_dependency_allows_admin_user(auth_client):
    _, _, user = auth_client
    admin = {**user, "role": "admin"}

    response = _admin_probe_response(admin, role_claim="admin")

    assert response.status_code == 200
    assert response.json() == {"role": "admin"}


def test_admin_dependency_rejects_user_even_if_token_claim_says_admin(auth_client):
    _, _, user = auth_client

    response = _admin_probe_response(user, role_claim="admin")

    assert response.status_code == 403
