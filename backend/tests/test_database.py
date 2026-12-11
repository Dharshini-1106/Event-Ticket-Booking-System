from unittest.mock import MagicMock, Mock

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import ConnectionFailure

import app.database as database_module
from app.main import create_app


@pytest.fixture(autouse=True)
def isolate_mongodb_environment(monkeypatch):
    monkeypatch.delenv("MONGODB_URI", raising=False)
    monkeypatch.delenv("MONGODB_DATABASE", raising=False)
    monkeypatch.setattr(database_module, "load_dotenv", lambda: None)


def test_create_mongo_client_reports_missing_uri():
    with pytest.raises(RuntimeError, match="MONGODB_URI is not set"):
        database_module.create_mongo_client()


def test_create_mongo_client_closes_client_after_connection_failure(monkeypatch):
    client = MagicMock()
    client.admin.command.side_effect = ConnectionFailure("server unavailable")
    mongo_client_factory = Mock(return_value=client)
    monkeypatch.setattr(database_module, "MongoClient", mongo_client_factory)
    monkeypatch.setenv("MONGODB_URI", "mongodb://test-server:27017")

    with pytest.raises(RuntimeError, match="connection could not be verified"):
        database_module.create_mongo_client()

    mongo_client_factory.assert_called_once_with(
        "mongodb://test-server:27017", serverSelectionTimeoutMS=5000
    )
    client.admin.command.assert_called_once_with("ping")
    client.close.assert_called_once_with()


def test_create_client_and_select_database_successfully(monkeypatch):
    client = MagicMock()
    expected_database = object()
    client.__getitem__.return_value = expected_database
    mongo_client_factory = Mock(return_value=client)
    monkeypatch.setattr(database_module, "MongoClient", mongo_client_factory)
    monkeypatch.setenv("MONGODB_URI", "mongodb://test-server:27017")
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")

    created_client = database_module.create_mongo_client()
    selected_database = database_module.get_database(created_client)

    assert created_client is client
    assert selected_database is expected_database
    mongo_client_factory.assert_called_once_with(
        "mongodb://test-server:27017", serverSelectionTimeoutMS=5000
    )
    client.admin.command.assert_called_once_with("ping")
    client.__getitem__.assert_called_once_with("assessment_test_db")
    client.close.assert_not_called()


def test_app_lifespan_reuses_and_closes_its_client(monkeypatch):
    client = MagicMock()
    expected_database = MagicMock()
    user_collection = MagicMock()
    event_collection = MagicMock()
    expected_database.__getitem__.side_effect = {"users": user_collection, "events": event_collection}.__getitem__
    client.__getitem__.return_value = expected_database
    mongo_client_factory = Mock(return_value=client)
    monkeypatch.setenv("MONGODB_DATABASE", "assessment_test_db")
    app = create_app(mongo_client_factory=mongo_client_factory)

    with TestClient(app):
        mongo_client_factory.assert_called_once_with()
        assert app.state.mongo_client is client
        assert app.state.database is expected_database
        user_collection.create_index.assert_called_once_with("email", unique=True)
        event_collection.create_index.assert_called_once_with("event_code", unique=True)
        client.close.assert_not_called()

    client.close.assert_called_once_with()


def test_get_database_defaults_to_expected_database_name():
    client = MagicMock()

    database_module.get_database(client)

    client.__getitem__.assert_called_once_with("event_ticket_booking_db")
