"""Hybrid AI orchestration service using OpenAI, Ollama, and auto routing."""

from typing import AsyncIterator, Dict, List, Optional

from app.core.config import Settings
from app.schemas.chat import ChatHistoryItem, ProviderChoice, ProvidersStatusResponse
from app.services.providers.router import ProviderRouter, ResolvedProvider


def build_messages(
    message: str,
    history: List[ChatHistoryItem],
    system_prompt: str,
) -> List[Dict[str, str]]:
    """Construct chat messages with system instructions and conversation context."""
    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for item in history:
        messages.append({"role": item.role, "content": item.content})
    messages.append({"role": "user", "content": message})
    return messages


async def get_providers_status(settings: Settings) -> ProvidersStatusResponse:
    """Return live availability for all configured AI providers."""
    router = ProviderRouter(settings)
    return await router.get_status()


async def resolve_chat_provider(
    settings: Settings,
    requested_provider: Optional[ProviderChoice] = None,
    requested_model: Optional[str] = None,
) -> ResolvedProvider:
    """Resolve the active provider and model for a chat request."""
    router = ProviderRouter(settings)
    return await router.resolve(
        requested_provider=requested_provider,
        requested_model=requested_model,
    )


async def complete_chat(
    message: str,
    history: List[ChatHistoryItem],
    settings: Settings,
    requested_provider: Optional[ProviderChoice] = None,
    requested_model: Optional[str] = None,
) -> tuple[str, ResolvedProvider]:
    """Generate a non-streaming response via the resolved AI provider."""
    resolved = await resolve_chat_provider(
        settings=settings,
        requested_provider=requested_provider,
        requested_model=requested_model,
    )
    messages = build_messages(message, history, settings.aura_system_prompt)
    reply = await resolved.provider.complete(messages, resolved.model)
    return reply, resolved


async def stream_chat_events(
    message: str,
    history: List[ChatHistoryItem],
    settings: Settings,
    resolved: ResolvedProvider,
) -> AsyncIterator[str]:
    """Stream text deltas from the already-resolved AI provider."""
    messages = build_messages(message, history, settings.aura_system_prompt)
    async for chunk in resolved.provider.stream(messages, resolved.model):
        yield chunk
