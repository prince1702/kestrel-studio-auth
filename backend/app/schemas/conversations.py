"""Schemas for persistent conversation and message endpoints."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


class ConversationCreateRequest(BaseModel):
    """Create a new conversation owned by the current user."""

    title: str = Field(default="New conversation", min_length=1, max_length=120)
    provider: Literal["auto", "openai", "ollama"] = "auto"
    model: Optional[str] = Field(default=None, max_length=64)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Conversation title cannot be empty.")
        return cleaned


class ConversationRenameRequest(BaseModel):
    """Rename an existing conversation."""

    title: str = Field(..., min_length=1, max_length=120)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Conversation title cannot be empty.")
        return cleaned


class MessageOut(BaseModel):
    """Serialized chat message."""

    id: str
    conversation_id: str
    role: Literal["user", "assistant"]
    content: str
    provider: Optional[str] = None
    model: Optional[str] = None
    created_at: datetime


class ConversationOut(BaseModel):
    """Serialized conversation summary."""

    id: str
    owner_id: str
    title: str
    provider: str
    model: Optional[str] = None
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class ConversationDetailOut(ConversationOut):
    """Conversation with its full ordered message history."""

    messages: List[MessageOut] = Field(default_factory=list)


class ContextMessageOut(BaseModel):
    """Lightweight message turn for LLM context retrieval."""

    role: Literal["user", "assistant"]
    content: str
