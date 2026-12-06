"""AI chat, provider status, and SSE streaming endpoints with MongoDB persistence."""

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from app.core.auth import AuthenticatedUser, get_optional_user
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.db.mongodb import mongo_manager
from app.db.repositories import ConversationRepository, MessageRepository
from app.schemas.chat import (
    ChatHistoryItem,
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


async def _prepare_conversation_context(
    payload: ChatRequest,
    current_user: Optional[AuthenticatedUser],
) -> tuple[Optional[str], List[ChatHistoryItem]]:
    """Verify conversation ownership and load recent DB context if available."""
    if current_user is None or mongo_manager.client is None:
        if payload.conversation_id and current_user is None:
            raise AppError(
                message="Authentication required to access a saved conversation.",
                status_code=401,
                code="unauthorized",
            )
        return None, payload.history

    db = mongo_manager.get_database()
    conv_repo = ConversationRepository(db)
    msg_repo = MessageRepository(db)

    if payload.conversation_id:
        conv = await conv_repo.get_for_owner(current_user.id, payload.conversation_id)
        if conv is None:
            raise AppError(
                message="Conversation not found.",
                status_code=404,
                code="conversation_not_found",
            )
        if payload.history:
            return conv["id"], payload.history
        db_turns = await msg_repo.get_recent_context(
            current_user.id, conv["id"], limit=20
        )
        return conv["id"], [
            ChatHistoryItem(role=t["role"], content=t["content"])  # type: ignore[arg-type]
            for t in db_turns
        ]

    title = payload.message[:48] + ("..." if len(payload.message) > 48 else "")
    created = await conv_repo.create(
        owner_id=current_user.id,
        title=title,
        provider=payload.provider or "auto",
        model=payload.model,
    )
    return created["id"], payload.history


async def _persist_turn(
    owner_id: Optional[str],
    conversation_id: Optional[str],
    user_message: str,
    assistant_reply: str,
    provider: str,
    model: str,
) -> bool:
    """Persist user and assistant messages to MongoDB `messages` & update `conversations`."""
    if owner_id is None or conversation_id is None or mongo_manager.client is None:
        return False
    try:
        db = mongo_manager.get_database()
        conv_repo = ConversationRepository(db)
        msg_repo = MessageRepository(db)
        await msg_repo.add_message(
            owner_id=owner_id,
            conversation_id=conversation_id,
            role="user",
            content=user_message,
            provider=provider,
            model=model,
        )
        await msg_repo.add_message(
            owner_id=owner_id,
            conversation_id=conversation_id,
            role="assistant",
            content=assistant_reply,
            provider=provider,
            model=model,
        )
        await conv_repo.touch(owner_id, conversation_id, inc_messages=2)
        return True
    except Exception as exc:
        logger.warning("Failed to persist chat turn: %s", exc)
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
    current_user: Optional[AuthenticatedUser] = Depends(get_optional_user),
) -> ChatResponse:
    """Return a full AI-generated reply with explicit provider metadata and DB persistence."""
    conversation_id, context_history = await _prepare_conversation_context(
        payload, current_user
    )
    reply, resolved = await complete_chat(
        message=payload.message,
        history=context_history,
        settings=settings,
        requested_provider=payload.provider,
        requested_model=payload.model,
    )
    persisted = await _persist_turn(
        owner_id=current_user.id if current_user else None,
        conversation_id=conversation_id,
        user_message=payload.message,
        assistant_reply=reply,
        provider=resolved.actual_provider,
        model=resolved.model,
    )
    return ChatResponse(
        reply=reply,
        conversation_id=conversation_id,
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
    current_user: Optional[AuthenticatedUser] = Depends(get_optional_user),
) -> StreamingResponse:
    """Stream AI token deltas over SSE with provider metadata and DB persistence."""
    conversation_id, context_history = await _prepare_conversation_context(
        payload, current_user
    )

    async def event_generator():
        chunks: list[str] = []
        try:
            resolved = await resolve_chat_provider(
                settings=settings,
                requested_provider=payload.provider,
                requested_model=payload.model,
            )
            meta_payload = {
                "conversation_id": conversation_id,
                "selected_provider": resolved.selected_provider,
                "actual_provider": resolved.actual_provider,
                "model": resolved.model,
                "fallback_used": resolved.fallback_used,
                "fallback_reason": resolved.fallback_reason,
            }
            yield _format_sse("meta", meta_payload)

            async for text_chunk in stream_chat_events(
                message=payload.message,
                history=context_history,
                settings=settings,
                resolved=resolved,
            ):
                chunks.append(text_chunk)
                yield _format_sse("delta", {"text": text_chunk})

            full_reply = "".join(chunks).strip()
            persisted = await _persist_turn(
                owner_id=current_user.id if current_user else None,
                conversation_id=conversation_id,
                user_message=payload.message,
                assistant_reply=full_reply,
                provider=resolved.actual_provider,
                model=resolved.model,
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
    summary="Stateless connectivity check endpoint for chat, surf, and automation modes",
)
async def echo_chat(payload: EchoChatRequest) -> EchoChatResponse:
    """Verify frontend-backend connectivity without legacy foundation_messages writes."""
    now = datetime.now(timezone.utc)
    mode_labels = {
        "chat": "Chat Engine",
        "surf": "Internet Surfing Agent",
        "automate": "Browser Automation Runner",
    }
    reply = (
        f"[{mode_labels[payload.mode]}] Foundation received: \"{payload.message}\". "
        "Use /api/v1/chat or /api/v1/chat/stream for persistent AI conversations."
    )
    return EchoChatResponse(
        reply=reply,
        mode=payload.mode,
        persisted=False,
        timestamp=now,
    )
