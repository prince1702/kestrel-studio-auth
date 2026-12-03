"""AI chat, provider status, and SSE streaming endpoints."""

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.db.mongodb import mongo_manager
from app.schemas.chat import (
    ChatRequest,
    ChatResponse,
    EchoChatRequest,
    EchoChatResponse,
    ProvidersStatusResponse,
)
from app.services.ai_service import (
    complete_chat,
    get_providers_status,
    resolve_chat_provider,
    stream_chat_events,
)

router = APIRouter(prefix="/chat", tags=["Chat"])
logger = logging.getLogger("kestrel.chat")


def _format_sse(event: str, data: Dict[str, Any]) -> str:
    """Format a Server-Sent Events frame."""
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


async def _persist_turn(
    user_message: str,
    assistant_reply: str,
    provider: str,
    model: str,
) -> bool:
    """Persist a completed chat turn to MongoDB Atlas if connected."""
    if mongo_manager.client is None:
        return False
    try:
        db = mongo_manager.get_database()
        now = datetime.now(timezone.utc)
        await db["chat_messages"].insert_many(
            [
                {
                    "role": "user",
                    "content": user_message,
                    "provider": provider,
                    "model": model,
                    "created_at": now,
                },
                {
                    "role": "assistant",
                    "content": assistant_reply,
                    "provider": provider,
                    "model": model,
                    "created_at": now,
                },
            ]
        )
        return True
    except Exception as exc:
        logger.warning("Skipping MongoDB chat persistence: %s", exc)
        return False


@router.get(
    "/providers",
    response_model=ProvidersStatusResponse,
    summary="Check OpenAI and Ollama provider availability and local models",
)
async def list_providers(
    settings: Settings = Depends(get_settings),
) -> ProvidersStatusResponse:
    """Return availability status for OpenAI cloud and Ollama local providers."""
    return await get_providers_status(settings)


@router.post(
    "",
    response_model=ChatResponse,
    summary="Generate an AI response (non-streaming)",
)
async def chat_completion(
    payload: ChatRequest,
    settings: Settings = Depends(get_settings),
) -> ChatResponse:
    """Return a full AI-generated reply with explicit provider metadata."""
    reply, resolved = await complete_chat(
        message=payload.message,
        history=payload.history,
        settings=settings,
        requested_provider=payload.provider,
        requested_model=payload.model,
    )
    persisted = await _persist_turn(
        payload.message,
        reply,
        resolved.actual_provider,
        resolved.model,
    )
    return ChatResponse(
        reply=reply,
        model=resolved.model,
        selected_provider=resolved.selected_provider,
        actual_provider=resolved.actual_provider,
        fallback_used=resolved.fallback_used,
        fallback_reason=resolved.fallback_reason,
        persisted=persisted,
        timestamp=datetime.now(timezone.utc),
    )


@router.post(
    "/stream",
    summary="Stream an AI response over Server-Sent Events (SSE)",
)
async def chat_stream(
    payload: ChatRequest,
    settings: Settings = Depends(get_settings),
) -> StreamingResponse:
    """Stream AI token deltas over SSE with provider metadata and error events."""

    async def event_generator():
        chunks: list[str] = []
        try:
            resolved = await resolve_chat_provider(
                settings=settings,
                requested_provider=payload.provider,
                requested_model=payload.model,
            )
            meta_payload = {
                "selected_provider": resolved.selected_provider,
                "actual_provider": resolved.actual_provider,
                "model": resolved.model,
                "fallback_used": resolved.fallback_used,
                "fallback_reason": resolved.fallback_reason,
            }
            yield _format_sse("meta", meta_payload)

            async for text_chunk in stream_chat_events(
                message=payload.message,
                history=payload.history,
                settings=settings,
                resolved=resolved,
            ):
                chunks.append(text_chunk)
                yield _format_sse("delta", {"text": text_chunk})

            full_reply = "".join(chunks).strip()
            persisted = await _persist_turn(
                payload.message,
                full_reply,
                resolved.actual_provider,
                resolved.model,
            )
            yield _format_sse("done", {**meta_payload, "persisted": persisted})
        except AppError as exc:
            yield _format_sse("error", {"code": exc.code, "message": exc.message})
        except Exception as exc:
            logger.exception("Unexpected error during chat stream: %s", exc)
            yield _format_sse(
                "error",
                {
                    "code": "internal_server_error",
                    "message": "An unexpected error occurred while streaming.",
                },
            )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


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
