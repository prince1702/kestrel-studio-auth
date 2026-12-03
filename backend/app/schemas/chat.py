"""Schemas for the starter chat foundation endpoint."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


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
