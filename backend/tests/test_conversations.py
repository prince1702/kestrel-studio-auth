"""Tests for persistent MongoDB conversation storage, indexes, and owner isolation."""

from copy import deepcopy
from typing import Any, Dict, List

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.db.indexes import (
    BROWSER_TASKS_COLLECTION,
    CONVERSATIONS_COLLECTION,
    MESSAGES_COLLECTION,
    USER_SETTINGS_COLLECTION,
    USERS_COLLECTION,
    ensure_indexes,
)
from app.db.mongodb import mongo_manager
from app.main import app
from app.services.providers.base import ProviderAvailability
from app.services.providers.ollama_provider import OllamaProvider


class _FakeInsertResult:
    def __init__(self, inserted_id: ObjectId) -> None:
        self.inserted_id = inserted_id


class _FakeDeleteResult:
    def __init__(self, deleted_count: int) -> None:
        self.deleted_count = deleted_count


class _FakeCursor:
    def __init__(self, docs: List[Dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, key: str, direction: int) -> "_FakeCursor":
        self._docs.sort(key=lambda d: d.get(key), reverse=(direction < 0))
        return self

    def limit(self, n: int) -> "_FakeCursor":
        self._docs = self._docs[:n]
        return self

    async def to_list(self, length: int = 100) -> List[Dict[str, Any]]:
        return [deepcopy(d) for d in self._docs[:length]]


class _FakeCollection:
    def __init__(self) -> None:
        self.docs: List[Dict[str, Any]] = []
        self.indexes: List[str] = []

    async def create_index(self, keys, **kwargs) -> str:
        name = kwargs.get("name", str(keys))
        self.indexes.append(name)
        return name

    def _matches(self, doc: Dict[str, Any], filt: Dict[str, Any]) -> bool:
        return all(doc.get(k) == v for k, v in filt.items())

    async def insert_one(self, payload: Dict[str, Any]) -> _FakeInsertResult:
        doc = deepcopy(payload)
        oid = doc.get("_id") or ObjectId()
        doc["_id"] = oid
        self.docs.append(doc)
        return _FakeInsertResult(oid)

    async def find_one(self, filt: Dict[str, Any]) -> Dict[str, Any] | None:
        for d in self.docs:
            if self._matches(d, filt):
                return deepcopy(d)
        return None

    def find(self, filt: Dict[str, Any]) -> _FakeCursor:
        matched = [deepcopy(d) for d in self.docs if self._matches(d, filt)]
        return _FakeCursor(matched)

    async def find_one_and_update(
        self, filt: Dict[str, Any], update: Dict[str, Any], upsert: bool = False, **_kwargs
    ) -> Dict[str, Any] | None:
        for idx, d in enumerate(self.docs):
            if self._matches(d, filt):
                for k, v in update.get("$set", {}).items():
                    d[k] = v
                self.docs[idx] = d
                return deepcopy(d)
        if upsert:
            new_doc = deepcopy(filt)
            new_doc["_id"] = ObjectId()
            for k, v in update.get("$setOnInsert", {}).items():
                new_doc[k] = v
            for k, v in update.get("$set", {}).items():
                new_doc[k] = v
            self.docs.append(new_doc)
            return deepcopy(new_doc)
        return None

    async def update_one(self, filt: Dict[str, Any], update: Dict[str, Any]) -> None:
        for idx, d in enumerate(self.docs):
            if self._matches(d, filt):
                for k, v in update.get("$set", {}).items():
                    d[k] = v
                for k, v in update.get("$inc", {}).items():
                    d[k] = d.get(k, 0) + v
                self.docs[idx] = d
                return

    async def delete_one(self, filt: Dict[str, Any]) -> _FakeDeleteResult:
        for idx, d in enumerate(self.docs):
            if self._matches(d, filt):
                self.docs.pop(idx)
                return _FakeDeleteResult(1)
        return _FakeDeleteResult(0)

    async def delete_many(self, filt: Dict[str, Any]) -> _FakeDeleteResult:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not self._matches(d, filt)]
        return _FakeDeleteResult(before - len(self.docs))


class _FakeDatabase:
    def __init__(self) -> None:
        self.collections: Dict[str, _FakeCollection] = {}

    def __getitem__(self, name: str) -> _FakeCollection:
        if name not in self.collections:
            self.collections[name] = _FakeCollection()
        return self.collections[name]


@pytest.fixture()
def fake_db(monkeypatch):
    db = _FakeDatabase()
    monkeypatch.setattr(mongo_manager, "client", object())
    monkeypatch.setattr(mongo_manager, "get_database", lambda: db)
    return db


@pytest.mark.anyio
async def test_ensure_indexes_creates_all_five_collections() -> None:
    db = _FakeDatabase()
    await ensure_indexes(db)  # type: ignore[arg-type]
    for name in (
        USERS_COLLECTION,
        CONVERSATIONS_COLLECTION,
        MESSAGES_COLLECTION,
        USER_SETTINGS_COLLECTION,
        BROWSER_TASKS_COLLECTION,
    ):
        assert name in db.collections
        assert len(db.collections[name].indexes) >= 1


def test_conversations_require_authentication(fake_db) -> None:
    client = TestClient(app)
    res = client.get("/api/v1/conversations")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_conversation_crud_persistence_and_owner_isolation(fake_db, monkeypatch) -> None:
    async def fake_ollama_check(self, requested_model=None):
        return ProviderAvailability(
            available=True,
            configured_model="llama3.2",
            available_models=["llama3.2:latest"],
        )

    async def fake_ollama_complete(self, messages, model):
        return f"Reply to: {messages[-1]['content']} (ctx={len(messages) - 2})"

    monkeypatch.setattr(OllamaProvider, "check_availability", fake_ollama_check)
    monkeypatch.setattr(OllamaProvider, "complete", fake_ollama_complete)
    app.dependency_overrides[get_settings] = lambda: Settings(
        ai_provider="auto", openai_api_key=""
    )

    try:
        client = TestClient(app)

        # User A signs in
        login_a = client.post(
            "/api/v1/auth/login",
            json={"email": "alice@kestrelstudio.co", "auth_provider": "email"},
        )
        assert login_a.status_code == 200
        token_a = login_a.json()["token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # User B signs in
        login_b = client.post(
            "/api/v1/auth/login",
            json={"email": "bob@kestrelstudio.co", "auth_provider": "email"},
        )
        assert login_b.status_code == 200
        token_b = login_b.json()["token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # User A creates a conversation
        created = client.post(
            "/api/v1/conversations",
            json={"title": "Research Thread"},
            headers=headers_a,
        )
        assert created.status_code == 201
        conv_id = created.json()["id"]

        # User A sends two chat messages persisted to MongoDB
        chat1 = client.post(
            "/api/v1/chat",
            json={"message": "First question", "conversation_id": conv_id},
            headers=headers_a,
        )
        assert chat1.status_code == 200
        assert chat1.json()["persisted"] is True
        assert chat1.json()["conversation_id"] == conv_id

        chat2 = client.post(
            "/api/v1/chat",
            json={"message": "Follow-up question", "conversation_id": conv_id},
            headers=headers_a,
        )
        assert chat2.status_code == 200
        assert "(ctx=2)" in chat2.json()["reply"]

        # User A loads full conversation history
        detail = client.get(f"/api/v1/conversations/{conv_id}", headers=headers_a)
        assert detail.status_code == 200
        assert len(detail.json()["messages"]) == 4

        # User B CANNOT read, get context, rename, chat into, or delete User A's conversation
        assert client.get(f"/api/v1/conversations/{conv_id}", headers=headers_b).status_code == 404
        assert client.get(f"/api/v1/conversations/{conv_id}/context", headers=headers_b).status_code == 404
        assert (
            client.patch(
                f"/api/v1/conversations/{conv_id}",
                json={"title": "Hijacked"},
                headers=headers_b,
            ).status_code
            == 404
        )
        assert client.delete(f"/api/v1/conversations/{conv_id}", headers=headers_b).status_code == 404
        assert (
            client.post(
                "/api/v1/chat",
                json={"message": "Sneaky", "conversation_id": conv_id},
                headers=headers_b,
            ).status_code
            == 404
        )

        # User A renames and deletes their own conversation
        renamed = client.patch(
            f"/api/v1/conversations/{conv_id}",
            json={"title": "Renamed Thread"},
            headers=headers_a,
        )
        assert renamed.status_code == 200
        assert renamed.json()["title"] == "Renamed Thread"

        deleted = client.delete(f"/api/v1/conversations/{conv_id}", headers=headers_a)
        assert deleted.status_code == 200
        assert deleted.json()["deleted"] is True
        assert client.get(f"/api/v1/conversations/{conv_id}", headers=headers_a).status_code == 404
    finally:
        app.dependency_overrides.clear()
