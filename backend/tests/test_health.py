from fastapi.testclient import TestClient

from app.main import create_app


def test_health_endpoint_reports_backend_running_without_mongodb():
    def unavailable_mongo_client():
        raise RuntimeError("MONGODB_URI is not set")

    app = create_app(mongo_client_factory=unavailable_mongo_client)
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "message": "Backend is running",
    }
