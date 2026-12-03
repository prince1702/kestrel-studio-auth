"""Starter chat foundation endpoint."""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter

from app.db.mongodb import mongo_manager
from app.schemas.chat import EchoChatRequest, EchoChatResponse

router = APIRouter(prefix="/chat", tags=["Chat Foundation"])
logger = logging.getLogger("kestrel.chat")


@router.post(
    "/echo",
    response_model=EchoChatResponse,
    summary="Foundation test endpoint for chat, surf, and automation modes",
)
async def echo_chat(payload: EchoChatRequest) -> EchoChatResponse:
    """Verify end-to-end communication and optional MongoDB Atlas persistence."""
    now = datetime.now(timezone.utc)
    persisted = False

    if mongo_manager.client is not None:
        try:
            db = mongo_manager.get_database()
            await db["foundation_messages"].insert_one(
                {
                    "message": payload.message,
                    "mode": payload.mode,
                    "created_at": now,
                }
            )
            persisted = True
        except Exception as exc:
            logger.warning("Skipping DB persistence on echo: %s", exc)

    mode_labels = {
        "chat": "Chat Engine",
        "surf": "Internet Surfing Agent",
        "automate": "Browser Automation Runner",
    }
    reply = (
        f"[{mode_labels[payload.mode]}] Foundation received: \"{payload.message}\". "
        "Agent execution will be connected in the next milestone."
    )

    return EchoChatResponse(
        reply=reply,
        mode=payload.mode,
        persisted=persisted,
        timestamp=now,
    )
