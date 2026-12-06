"""Schemas for chat and AI provider endpoints."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator

ProviderChoice = Literal["auto", "openai", "ollama"]
ActualProvider = Literal["openai", "ollama"]


class EchoChatRequest(BaseModel):
    """Starter chat payload to verify frontend-backend communication."""

    message: str = Field(..., min_length=1, max_length=2000)
    mode: Literal["chat", "surf", "automate"] = "chat"


class EchoChatResponse(BaseModel):
    """Structured foundation response before full AI/agent integration."""

    reply: str
    mode: Literal["chat", "surf", "automate"]
    persisted: bool
    timestamp: datetime


class ChatHistoryItem(BaseModel):
    """A single turn in conversation history passed as context."""

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("History message content cannot be empty.")
        return cleaned


class ChatRequest(BaseModel):
    """Validated chat request payload for Aura AI."""

    message: str = Field(..., min_length=1, max_length=4000)
    history: List[ChatHistoryItem] = Field(default_factory=list, max_length=30)
    conversation_id: Optional[str] = Field(default=None, max_length=64)
    provider: Optional[ProviderChoice] = None
    model: Optional[str] = Field(default=None, max_length=64)

    @field_validator("message")
    @classmethod
    def strip_message(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty or whitespace only.")
        return cleaned


class ChatResponse(BaseModel):
    """Non-streaming AI chat response with explicit provider transparency."""

    reply: str
    conversation_id: Optional[str] = None
    model: str
    selected_provider: ProviderChoice
    actual_provider: ActualProvider
    fallback_used: bool = False
    fallback_reason: Optional[str] = None
    persisted: bool
    timestamp: datetime


class ProviderStatusItem(BaseModel):
    """Availability status for an individual AI provider."""

    available: bool
    configured_model: str
    available_models: List[str] = Field(default_factory=list)
    reason: Optional[str] = None


class ProvidersStatusResponse(BaseModel):
    """Aggregated status for all configured AI providers."""

    default_provider: ProviderChoice
    auto_priority: List[str]
    openai: ProviderStatusItem
    ollama: ProviderStatusItem
