from copy import deepcopy
import traceback
from datetime import datetime
from unittest.mock import Mock

import pytest
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.bootstrap_admin import (
    AdminBootstrapConfigurationError,
    main,
    run_admin_bootstrap,
)
from app.security import verify_password


class FakeUsersCollection:
    def __init__(self, documents=None):
        self.documents = {doc["email"]: deepcopy(doc) for doc in documents or []}
        self.inserted = []
        self.indexes = []

    def create_index(self, field, *, unique):
        self.indexes.append((field, unique))

    def find_one(self, query, projection=None):
        document = self.documents.get(query["email"])
        return deepcopy(document) if document else None

    def insert_one(self, document):
        if document["email"] in self.documents:
            raise DuplicateKeyError("duplicate email")
        self.documents[document["email"]] = deepcopy(document)
        self.inserted.append(deepcopy(document))


class FakeDatabase:
    def __init__(self, users):
        self.users = users

    def __getitem__(self, name):
        assert name == "users"
        return self.users


class FakeMongoClient:
    def __init__(self, database):
        self.database = database
        self.closed = False

    def __getitem__(self, _name):
        return self.database

    def close(self):
        self.closed = True


def configure_admin(monkeypatch, *, email="admin@example.com", password="local-admin-password"):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("ADMIN_BOOTSTRAP_ENABLED", "true")
    monkeypatch.setenv("ADMIN_EMAIL", email)
    monkeypatch.setenv("ADMIN_PASSWORD", password)
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")


def run_with_collection(collection):
    client = FakeMongoClient(FakeDatabase(collection))
    result = run_admin_bootstrap(client_factory=Mock(return_value=client))
    return result, client


@pytest.mark.parametrize("environment", [None, "production", "test"])
def test_bootstrap_refuses_non_development_before_connecting(monkeypatch, environment):

    monkeypatch.setattr("app.bootstrap_admin.load_dotenv", lambda: None)
    if environment is None:
        monkeypatch.delenv("APP_ENV", raising=False)
    else:
        monkeypatch.setenv("APP_ENV", environment)
    monkeypatch.setenv("ADMIN_BOOTSTRAP_ENABLED", "true")
    client_factory = Mock()

    with pytest.raises(AdminBootstrapConfigurationError, match="APP_ENV=development"):
        run_admin_bootstrap(client_factory=client_factory)

    client_factory.assert_not_called()


def test_bootstrap_refuses_when_disabled_before_connecting(monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("ADMIN_BOOTSTRAP_ENABLED", "false")
    client_factory = Mock()

    with pytest.raises(AdminBootstrapConfigurationError, match="ADMIN_BOOTSTRAP_ENABLED=true"):
        run_admin_bootstrap(client_factory=client_factory)

    client_factory.assert_not_called()


def test_bootstrap_refuses_missing_credentials_before_connecting(monkeypatch):

    monkeypatch.setattr("app.bootstrap_admin.load_dotenv", lambda: None)
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.setenv("ADMIN_BOOTSTRAP_ENABLED", "true")
    monkeypatch.delenv("ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    client_factory = Mock()

    with pytest.raises(AdminBootstrapConfigurationError, match="ADMIN_EMAIL and ADMIN_PASSWORD"):
        run_admin_bootstrap(client_factory=client_factory)

    client_factory.assert_not_called()


def test_bootstrap_creates_argon2_admin_and_can_be_rerun(monkeypatch):
    configure_admin(monkeypatch)
    users = FakeUsersCollection()
    client = FakeMongoClient(FakeDatabase(users))

    assert run_admin_bootstrap(client_factory=Mock(return_value=client)) == "created"
    assert run_admin_bootstrap(client_factory=Mock(return_value=client)) == "already-admin"

    assert len(users.inserted) == 1
    saved = users.inserted[0]
    assert saved["name"] == "Administrator"
    assert saved["email"] == "admin@example.com"
    assert saved["role"] == "admin"
    assert saved["password_hash"].startswith("$argon2id$")
    assert verify_password("local-admin-password", saved["password_hash"])
    assert "password" not in saved
    assert isinstance(saved["created_at"], datetime)
    assert users.indexes == [("email", True), ("email", True)]
    assert client.closed


def test_bootstrap_does_not_promote_or_modify_existing_user(monkeypatch):
    configure_admin(monkeypatch, email="priya@example.com")
    priya = {
        "_id": "priya-id",
        "name": "Priya",
        "email": "priya@example.com",
        "password_hash": "$argon2id$existing-hash",
        "role": "user",
        "created_at": datetime(2026, 1, 1),
    }
    users = FakeUsersCollection([priya])

    result, _client = run_with_collection(users)

    assert result == "email-in-use"
    assert users.documents["priya@example.com"] == priya
    assert users.inserted == []


def test_bootstrap_leaves_existing_admin_and_password_unchanged(monkeypatch):
    configure_admin(monkeypatch)
    existing_admin = {
        "_id": "admin-id",
        "name": "Existing Admin",
        "email": "admin@example.com",
        "password_hash": "$argon2id$existing-admin-hash",
        "role": "admin",
        "created_at": datetime(2026, 1, 1),
    }
    users = FakeUsersCollection([existing_admin])

    result, _client = run_with_collection(users)

    assert result == "already-admin"
    assert users.documents["admin@example.com"] == existing_admin
    assert users.inserted == []


def test_bootstrap_rejects_invalid_email_and_short_password_before_connecting(monkeypatch):
    configure_admin(monkeypatch, email="not-an-email", password="short")
    client_factory = Mock()

    with pytest.raises(AdminBootstrapConfigurationError, match="at least 8 characters"):
        run_admin_bootstrap(client_factory=client_factory)

    monkeypatch.setenv("ADMIN_PASSWORD", "a-long-enough-password")
    with pytest.raises(AdminBootstrapConfigurationError, match="valid email address"):
        run_admin_bootstrap(client_factory=client_factory)
    client_factory.assert_not_called()


def test_bootstrap_creates_separate_admin_without_changing_priya(monkeypatch):
    configure_admin(monkeypatch)
    priya = {
        "_id": "priya-id",
        "name": "Priya",
        "email": "priya@example.com",
        "password_hash": "$argon2id$existing-hash",
        "role": "user",
        "created_at": datetime(2026, 1, 1),
    }
    users = FakeUsersCollection([priya])

    result, _client = run_with_collection(users)

    assert result == "created"
    assert users.documents["priya@example.com"] == priya
    assert users.documents["admin@example.com"]["role"] == "admin"
    assert len(users.inserted) == 1


@pytest.mark.parametrize("missing_variable", ["ADMIN_EMAIL", "ADMIN_PASSWORD"])
def test_bootstrap_refuses_each_missing_credential_before_connecting(
    monkeypatch, missing_variable
):
    monkeypatch.setattr("app.bootstrap_admin.load_dotenv", lambda: None)
    configure_admin(monkeypatch)
    monkeypatch.delenv(missing_variable)
    client_factory = Mock()

    with pytest.raises(AdminBootstrapConfigurationError):
        run_admin_bootstrap(client_factory=client_factory)

    client_factory.assert_not_called()


def test_bootstrap_closes_client_if_database_preparation_fails(monkeypatch):
    configure_admin(monkeypatch)
    class DatabaseFailureClient(FakeMongoClient):
        def __getitem__(self, _name):
            raise PyMongoError("private database detail")

    client = DatabaseFailureClient(FakeDatabase(FakeUsersCollection()))

    with pytest.raises(RuntimeError, match="database name is invalid"):
        run_admin_bootstrap(client_factory=Mock(return_value=client))

    assert client.closed


def test_bootstrap_closes_client_if_user_write_fails(monkeypatch):
    configure_admin(monkeypatch)
    users = FakeUsersCollection()
    users.insert_one = Mock(side_effect=PyMongoError("private database detail"))
    client = FakeMongoClient(FakeDatabase(users))

    with pytest.raises(PyMongoError):
        run_admin_bootstrap(client_factory=Mock(return_value=client))

    assert client.closed
    users.insert_one.assert_called_once()

def test_cli_database_failure_does_not_expose_exception_details(monkeypatch, capsys):
    monkeypatch.setattr(
        "app.bootstrap_admin.run_admin_bootstrap",
        Mock(side_effect=RuntimeError("private connection credential")),
    )

    with pytest.raises(SystemExit) as raised:
        main()

    captured = capsys.readouterr()
    rendered_exception = "".join(traceback.format_exception(raised.value))
    assert raised.value.code == 1
    assert "could not be prepared" in captured.err
    assert "private connection credential" not in captured.err
    assert "private connection credential" not in rendered_exception


def test_bootstrap_connection_failure_stops_before_database_writes(monkeypatch):
    configure_admin(monkeypatch)
    client_factory = Mock(side_effect=RuntimeError("private connection detail"))

    with pytest.raises(RuntimeError):
        run_admin_bootstrap(client_factory=client_factory)

    client_factory.assert_called_once_with()


def test_bootstrap_handles_duplicate_email_race_without_promoting_user(monkeypatch):
    configure_admin(monkeypatch)
    raced_user = {
        "_id": "raced-user-id",
        "name": "Existing User",
        "email": "admin@example.com",
        "password_hash": "$argon2id$existing-hash",
        "role": "user",
        "created_at": datetime(2026, 1, 1),
    }

    class RaceUsersCollection(FakeUsersCollection):
        def insert_one(self, document):
            self.documents[document["email"]] = deepcopy(raced_user)
            raise DuplicateKeyError("duplicate email")

    users = RaceUsersCollection()
    result, _client = run_with_collection(users)

    assert result == "email-in-use"
    assert users.documents["admin@example.com"] == raced_user
    assert users.inserted == []

