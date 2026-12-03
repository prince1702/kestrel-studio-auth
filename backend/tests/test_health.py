"""Smoke tests for the Kestrel AI FastAPI foundation."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root_endpoint() -> None:
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["health"] == "/api/v1/health"


def test_health_endpoint() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] in ("ok", "degraded")
    assert data["database"] in ("connected", "disconnected")


def test_echo_chat_validation_error() -> None:
    response = client.post("/api/v1/chat/echo", json={"message": "", "mode": "chat"})
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "validation_error"


def test_echo_chat_success() -> None:
    response = client.post(
        "/api/v1/chat/echo",
        json={"message": "Search latest AI news", "mode": "surf"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["mode"] == "surf"
    assert "Internet Surfing Agent" in data["reply"]
