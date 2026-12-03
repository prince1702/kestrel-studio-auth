"""Shared AI provider interface and availability types."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import AsyncIterator, Dict, List, Literal, Optional

ProviderName = Literal["openai", "ollama"]


@dataclass
class ProviderAvailability:
    """Result of checking whether an AI provider and model are ready."""

    available: bool
    configured_model: str
    available_models: List[str] = field(default_factory=list)
    reason: Optional[str] = None


class AIProvider(ABC):
    """Abstract base interface for all Kestrel AI chat providers."""

    name: ProviderName

    @abstractmethod
    def resolve_model(self, requested_model: Optional[str] = None) -> str:
        """Validate and return the model identifier for this provider."""

    @abstractmethod
    async def check_availability(
        self, requested_model: Optional[str] = None
    ) -> ProviderAvailability:
        """Check whether the provider is configured/reachable and the model exists."""

    @abstractmethod
    async def complete(
        self, messages: List[Dict[str, str]], model: str
    ) -> str:
        """Generate a full non-streaming completion."""

    @abstractmethod
    async def stream(
        self, messages: List[Dict[str, str]], model: str
    ) -> AsyncIterator[str]:
        """Yield incremental text chunks from a streaming completion."""
        if False:  # pragma: no cover
            yield ""
