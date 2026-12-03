"""Tests for hybrid AI provider architecture, Ollama checks, and SSE streaming."""

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import app
from app.services.providers.base import ProviderAvailability
from app.services.providers.ollama_provider import OllamaProvider

client = TestClient(app)


def test_chat_rejects_whitespace_message() -> None:
    response = client.post("/api/v1/chat", json={"message": "   ", "history": []})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_chat_rejects_disallowed_openai_model() -> None:
    response = client.post(
        "/api/v1/chat",
        json={
            "message": "Hello",
            "provider": "openai",
            "model": "not-an-allowed-model",
        },
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_model"


def test_explicit_openai_missing_api_key_returns_503() -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_provider="openai", openai_api_key=""
    )
    try:
        response = client.post(
            "/api/v1/chat",
            json={"message": "Hello Aura", "provider": "openai"},
        )
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "ai_not_configured"
    finally:
        app.dependency_overrides.clear()


def test_providers_status_reports_openai_and_ollama(monkeypatch) -> None:
    async def fake_ollama_check(self, requested_model=None):
        return ProviderAvailability(
            available=True,
            configured_model="llama3.2",
            available_models=["llama3.2:latest"],
        )

    monkeypatch.setattr(OllamaProvider, "check_availability", fake_ollama_check)
    app.dependency_overrides[get_settings] = lambda: Settings(openai_api_key="")
    try:
        response = client.get("/api/v1/chat/providers")
        assert response.status_code == 200
        data = response.json()
        assert data["openai"]["available"] is False
        assert data["ollama"]["available"] is True
        assert "llama3.2:latest" in data["ollama"]["available_models"]
    finally:
        app.dependency_overrides.clear()


def test_auto_provider_falls_back_transparently_to_ollama(monkeypatch) -> None:
    async def fake_ollama_check(self, requested_model=None):
        return ProviderAvailability(
            available=True,
            configured_model="llama3.2",
            available_models=["llama3.2:latest"],
        )

    async def fake_ollama_complete(self, messages, model):
        assert model == "llama3.2"
        return "Local Ollama reply"

    monkeypatch.setattr(OllamaProvider, "check_availability", fake_ollama_check)
    monkeypatch.setattr(OllamaProvider, "complete", fake_ollama_complete)
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_provider="auto", openai_api_key=""
    )
    try:
        response = client.post("/api/v1/chat", json={"message": "Hi Aura"})
        assert response.status_code == 200
        data = response.json()
        assert data["reply"] == "Local Ollama reply"
        assert data["selected_provider"] == "auto"
        assert data["actual_provider"] == "ollama"
        assert data["fallback_used"] is True
        assert "OPENAI_API_KEY is not configured" in data["fallback_reason"]
    finally:
        app.dependency_overrides.clear()


def test_chat_stream_emits_meta_and_sse_deltas(monkeypatch) -> None:
    async def fake_ollama_check(self, requested_model=None):
        return ProviderAvailability(
            available=True,
            configured_model="llama3.2",
            available_models=["llama3.2:latest"],
        )

    async def fake_ollama_stream(self, messages, model):
        assert any(m["content"] == "Hi Aura" for m in messages)
        yield "Hello "
        yield "from Ollama!"

    monkeypatch.setattr(OllamaProvider, "check_availability", fake_ollama_check)
    monkeypatch.setattr(OllamaProvider, "stream", fake_ollama_stream)
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_provider="auto", openai_api_key=""
    )
    try:
        response = client.post(
            "/api/v1/chat/stream",
            json={
                "message": "Hi Aura",
                "history": [{"role": "user", "content": "Previous turn"}],
            },
        )
        assert response.status_code == 200
        assert "text/event-stream" in response.headers["content-type"]
        body = response.text
        assert "event: meta" in body
        assert '"actual_provider": "ollama"' in body
        assert 'event: delta\ndata: {"text": "Hello "}' in body
        assert 'event: delta\ndata: {"text": "from Ollama!"}' in body
        assert "event: done" in body
    finally:
        app.dependency_overrides.clear()
