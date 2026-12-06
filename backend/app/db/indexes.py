"""MongoDB collection names and asynchronous index definitions."""

import logging

from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

logger = logging.getLogger("kestrel.db.indexes")

USERS_COLLECTION = "users"
CONVERSATIONS_COLLECTION = "conversations"
MESSAGES_COLLECTION = "messages"
USER_SETTINGS_COLLECTION = "user_settings"
BROWSER_TASKS_COLLECTION = "browser_tasks"


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create indexes for all Kestrel AI collections idempotently."""
    await db[USERS_COLLECTION].create_index(
        [("email", ASCENDING)],
        unique=True,
        name="idx_users_email_unique",
    )

    await db[CONVERSATIONS_COLLECTION].create_index(
        [("owner_id", ASCENDING), ("updated_at", DESCENDING)],
        name="idx_conversations_owner_updated",
    )

    await db[MESSAGES_COLLECTION].create_index(
        [("owner_id", ASCENDING), ("conversation_id", ASCENDING), ("created_at", ASCENDING)],
        name="idx_messages_owner_conv_created",
    )
    await db[MESSAGES_COLLECTION].create_index(
        [("conversation_id", ASCENDING), ("created_at", ASCENDING)],
        name="idx_messages_conv_created",
    )

    await db[USER_SETTINGS_COLLECTION].create_index(
        [("owner_id", ASCENDING)],
        unique=True,
        name="idx_user_settings_owner_unique",
    )

    await db[BROWSER_TASKS_COLLECTION].create_index(
        [("owner_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_browser_tasks_owner_created",
    )
    await db[BROWSER_TASKS_COLLECTION].create_index(
        [("conversation_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_browser_tasks_conv_created",
    )

    logger.info("Verified MongoDB indexes for 5 Kestrel AI collections.")
