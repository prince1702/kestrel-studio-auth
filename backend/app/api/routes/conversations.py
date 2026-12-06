"""Owner-scoped conversation CRUD and history retrieval endpoints."""

from typing import List

from fastapi import APIRouter, Depends, Query

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.exceptions import AppError
from app.db.mongodb import mongo_manager
from app.db.repositories import ConversationRepository, MessageRepository
from app.schemas.conversations import (
    ContextMessageOut,
    ConversationCreateRequest,
    ConversationDetailOut,
    ConversationOut,
    ConversationRenameRequest,
)

router = APIRouter(prefix="/conversations", tags=["Conversations"])


@router.post(
    "",
    response_model=ConversationOut,
    status_code=201,
    summary="Create a new conversation",
)
async def create_conversation(
    payload: ConversationCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ConversationOut:
    """Create a conversation owned by the authenticated user."""
    db = mongo_manager.get_database()
    repo = ConversationRepository(db)
    conv = await repo.create(
        owner_id=current_user.id,
        title=payload.title,
        provider=payload.provider,
        model=payload.model,
    )
    return ConversationOut(**conv)


@router.get(
    "",
    response_model=List[ConversationOut],
    summary="List conversations owned by the current user",
)
async def list_conversations(
    limit: int = Query(default=50, ge=1, le=100),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> List[ConversationOut]:
    """List conversations belonging strictly to the authenticated user."""
    db = mongo_manager.get_database()
    repo = ConversationRepository(db)
    docs = await repo.list_for_owner(current_user.id, limit=limit)
    return [ConversationOut(**d) for d in docs]


@router.get(
    "/{conversation_id}",
    response_model=ConversationDetailOut,
    summary="Load a conversation and its message history",
)
async def get_conversation(
    conversation_id: str,
    limit: int = Query(default=100, ge=1, le=500),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ConversationDetailOut:
    """Fetch a conversation and its messages if owned by the current user."""
    db = mongo_manager.get_database()
    conv_repo = ConversationRepository(db)
    conv = await conv_repo.get_for_owner(current_user.id, conversation_id)
    if conv is None:
        raise AppError(
            message="Conversation not found.",
            status_code=404,
            code="conversation_not_found",
        )

    msg_repo = MessageRepository(db)
    messages = await msg_repo.list_for_conversation(
        current_user.id, conversation_id, limit=limit
    )
    return ConversationDetailOut(**conv, messages=messages)


@router.patch(
    "/{conversation_id}",
    response_model=ConversationOut,
    summary="Rename an owned conversation",
)
async def rename_conversation(
    conversation_id: str,
    payload: ConversationRenameRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> ConversationOut:
    """Rename a conversation owned by the current user."""
    db = mongo_manager.get_database()
    conv_repo = ConversationRepository(db)
    updated = await conv_repo.rename_for_owner(
        current_user.id, conversation_id, payload.title
    )
    if updated is None:
        raise AppError(
            message="Conversation not found.",
            status_code=404,
            code="conversation_not_found",
        )
    return ConversationOut(**updated)


@router.delete(
    "/{conversation_id}",
    summary="Delete an owned conversation and its messages",
)
async def delete_conversation(
    conversation_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, bool]:
    """Delete a conversation and all associated messages owned by the current user."""
    db = mongo_manager.get_database()
    conv_repo = ConversationRepository(db)
    deleted = await conv_repo.delete_for_owner(current_user.id, conversation_id)
    if not deleted:
        raise AppError(
            message="Conversation not found.",
            status_code=404,
            code="conversation_not_found",
        )
    return {"deleted": True}


@router.get(
    "/{conversation_id}/context",
    response_model=List[ContextMessageOut],
    summary="Retrieve recent conversation context for an owned thread",
)
async def get_conversation_context(
    conversation_id: str,
    limit: int = Query(default=20, ge=1, le=50),
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> List[ContextMessageOut]:
    """Return recent chronological message turns for LLM context."""
    db = mongo_manager.get_database()
    conv_repo = ConversationRepository(db)
    conv = await conv_repo.get_for_owner(current_user.id, conversation_id)
    if conv is None:
        raise AppError(
            message="Conversation not found.",
            status_code=404,
            code="conversation_not_found",
        )

    msg_repo = MessageRepository(db)
    turns = await msg_repo.get_recent_context(
        current_user.id, conversation_id, limit=limit
    )
    return [ContextMessageOut(**t) for t in turns]
