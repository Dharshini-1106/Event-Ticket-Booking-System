from fastapi.testclient import TestClient

from app.main import create_app


def test_vite_origin_can_make_authenticated_api_requests():
    def unavailable_mongo_client():
        raise RuntimeError("MongoDB unavailable")

    app = create_app(mongo_client_factory=unavailable_mongo_client)
    with TestClient(app) as client:
        response = client.options(
            "/api/auth/me",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization",
            },
        )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert "authorization" in response.headers["access-control-allow-headers"].lower()
