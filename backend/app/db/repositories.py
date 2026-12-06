"""Asynchronous MongoDB Atlas repositories with strict owner isolation."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId
from bson.errors import InvalidId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, ReturnDocument

from app.db.indexes import (
    BROWSER_TASKS_COLLECTION,
    CONVERSATIONS_COLLECTION,
    MESSAGES_COLLECTION,
    USER_SETTINGS_COLLECTION,
    USERS_COLLECTION,
)


def _to_object_id(raw_id: str) -> Optional[ObjectId]:
    try:
        return ObjectId(raw_id)
    except (InvalidId, TypeError):
        return None


def _serialize_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(doc)
    if "_id" in out:
        out["id"] = str(out.pop("_id"))
    return out


class UserRepository:
    """Persistence operations for the `users` collection."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.col = db[USERS_COLLECTION]

    async def upsert_user(
        self,
        email: str,
        display_name: Optional[str] = None,
        auth_provider: str = "email",
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        normalized = email.strip().lower()
        name = (display_name or normalized.split("@")[0]).strip()
        doc = await self.col.find_one_and_update(
            {"email": normalized},
            {
                "$set": {
                    "display_name": name,
                    "auth_provider": auth_provider,
                    "updated_at": now,
                },
                "$setOnInsert": {
                    "email": normalized,
                    "created_at": now,
                },
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return _serialize_doc(doc)


class ConversationRepository:
    """Owner-scoped persistence operations for `conversations`."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.col = db[CONVERSATIONS_COLLECTION]
        self.msg_col = db[MESSAGES_COLLECTION]

    async def create(
        self,
        owner_id: str,
        title: str = "New conversation",
        provider: str = "auto",
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        payload = {
            "owner_id": owner_id,
            "title": title.strip() or "New conversation",
            "provider": provider,
            "model": model,
            "message_count": 0,
            "created_at": now,
            "updated_at": now,
        }
        result = await self.col.insert_one(payload)
        payload["id"] = str(result.inserted_id)
        payload.pop("_id", None)
        return payload

    async def list_for_owner(
        self, owner_id: str, limit: int = 50
    ) -> List[Dict[str, Any]]:
        cursor = (
            self.col.find({"owner_id": owner_id})
            .sort("updated_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [_serialize_doc(d) for d in docs]

    async def get_for_owner(
        self, owner_id: str, conversation_id: str
    ) -> Optional[Dict[str, Any]]:
        oid = _to_object_id(conversation_id)
        if oid is None:
            return None
        doc = await self.col.find_one({"_id": oid, "owner_id": owner_id})
        return _serialize_doc(doc) if doc else None

    async def rename_for_owner(
        self, owner_id: str, conversation_id: str, title: str
    ) -> Optional[Dict[str, Any]]:
        oid = _to_object_id(conversation_id)
        if oid is None:
            return None
        doc = await self.col.find_one_and_update(
            {"_id": oid, "owner_id": owner_id},
            {
                "$set": {
                    "title": title.strip(),
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        return _serialize_doc(doc) if doc else None

    async def delete_for_owner(self, owner_id: str, conversation_id: str) -> bool:
        oid = _to_object_id(conversation_id)
        if oid is None:
            return False
        res = await self.col.delete_one({"_id": oid, "owner_id": owner_id})
        if res.deleted_count == 0:
            return False
        await self.msg_col.delete_many(
            {"conversation_id": conversation_id, "owner_id": owner_id}
        )
        return True

    async def touch(
        self,
        owner_id: str,
        conversation_id: str,
        inc_messages: int = 1,
        new_title: Optional[str] = None,
    ) -> None:
        oid = _to_object_id(conversation_id)
        if oid is None:
            return
        update: Dict[str, Any] = {
            "$set": {"updated_at": datetime.now(timezone.utc)},
            "$inc": {"message_count": inc_messages},
        }
        if new_title:
            update["$set"]["title"] = new_title
        await self.col.update_one({"_id": oid, "owner_id": owner_id}, update)


class MessageRepository:
    """Owner-scoped persistence operations for `messages`."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.col = db[MESSAGES_COLLECTION]

    async def add_message(
        self,
        owner_id: str,
        conversation_id: str,
        role: str,
        content: str,
        provider: Optional[str] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        payload = {
            "owner_id": owner_id,
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "provider": provider,
            "model": model,
            "created_at": now,
        }
        res = await self.col.insert_one(payload)
        payload["id"] = str(res.inserted_id)
        payload.pop("_id", None)
        return payload

    async def list_for_conversation(
        self, owner_id: str, conversation_id: str, limit: int = 100
    ) -> List[Dict[str, Any]]:
        cursor = (
            self.col.find({"owner_id": owner_id, "conversation_id": conversation_id})
            .sort("created_at", ASCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [_serialize_doc(d) for d in docs]

    async def get_recent_context(
        self, owner_id: str, conversation_id: str, limit: int = 20
    ) -> List[Dict[str, str]]:
        cursor = (
            self.col.find({"owner_id": owner_id, "conversation_id": conversation_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        docs.reverse()
        return [{"role": d["role"], "content": d["content"]} for d in docs]


class UserSettingsRepository:
    """Owner-scoped persistence operations for `user_settings`."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.col = db[USER_SETTINGS_COLLECTION]

    async def get_for_owner(self, owner_id: str) -> Dict[str, Any]:
        doc = await self.col.find_one({"owner_id": owner_id})
        if doc:
            return _serialize_doc(doc)
        return {
            "owner_id": owner_id,
            "preferred_provider": "auto",
            "preferred_model": None,
        }

    async def upsert_for_owner(
        self,
        owner_id: str,
        preferred_provider: str = "auto",
        preferred_model: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = await self.col.find_one_and_update(
            {"owner_id": owner_id},
            {
                "$set": {
                    "preferred_provider": preferred_provider,
                    "preferred_model": preferred_model,
                    "updated_at": now,
                },
                "$setOnInsert": {
                    "owner_id": owner_id,
                    "created_at": now,
                },
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return _serialize_doc(doc)


class BrowserTaskRepository:
    """Owner-scoped persistence operations for `browser_tasks`."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.col = db[BROWSER_TASKS_COLLECTION]

    async def create(
        self,
        owner_id: str,
        conversation_id: str,
        target_url: str,
        instruction: str,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        payload = {
            "owner_id": owner_id,
            "conversation_id": conversation_id,
            "target_url": target_url,
            "instruction": instruction,
            "status": "queued",
            "created_at": now,
            "updated_at": now,
        }
        res = await self.col.insert_one(payload)
        payload["id"] = str(res.inserted_id)
        payload.pop("_id", None)
        return payload

    async def list_for_owner(
        self, owner_id: str, limit: int = 50
    ) -> List[Dict[str, Any]]:
        cursor = (
            self.col.find({"owner_id": owner_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        docs = await cursor.to_list(length=limit)
        return [_serialize_doc(d) for d in docs]
