"""Async MongoDB Atlas connection manager using Motor."""

import logging
from typing import Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import Settings
from app.core.exceptions import DatabaseUnavailableError
from app.db.indexes import ensure_indexes

logger = logging.getLogger("kestrel.db")


class MongoManager:
    """Manages the MongoDB Atlas client lifecycle."""

    def __init__(self) -> None:
        self.client: Optional[AsyncIOMotorClient] = None
        self.db_name: str = "kestrel_ai"
        self.last_error: Optional[str] = None

    async def connect(self, settings: Settings) -> None:
        """Initialize Motor client and verify connectivity if MONGODB_URI is set."""
        self.db_name = settings.mongodb_db_name
        uri = settings.mongodb_uri.strip()
        if not uri:
            self.last_error = "MONGODB_URI is not configured."
            logger.warning("MongoDB Atlas URI not set; running without persistent DB.")
            return

        try:
            self.client = AsyncIOMotorClient(uri, serverSelectionTimeoutMS=4000)
            await self.client.admin.command("ping")
            await ensure_indexes(self.client[self.db_name])
            self.last_error = None
            logger.info("Connected to MongoDB Atlas database '%s'.", self.db_name)
        except Exception as exc:
            self.last_error = str(exc)
            logger.error("Failed to connect to MongoDB Atlas: %s", exc)
            if self.client is not None:
                self.client.close()
                self.client = None

    async def close(self) -> None:
        """Close the MongoDB client connection cleanly."""
        if self.client is not None:
            self.client.close()
            self.client = None
            logger.info("Closed MongoDB Atlas connection.")

    async def ping(self) -> bool:
        """Check whether MongoDB Atlas is currently reachable."""
        if self.client is None:
            return False
        try:
            await self.client.admin.command("ping")
            self.last_error = None
            return True
        except Exception as exc:
            self.last_error = str(exc)
            return False

    def get_database(self) -> AsyncIOMotorDatabase:
        """Return the configured MongoDB database or raise DatabaseUnavailableError."""
        if self.client is None:
            raise DatabaseUnavailableError(
                self.last_error or "MongoDB Atlas is not configured or unreachable."
            )
        return self.client[self.db_name]


mongo_manager = MongoManager()
