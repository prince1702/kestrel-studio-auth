"""Hybrid AI provider router with explicit selection and transparent auto-fallback."""

from dataclasses import dataclass
from typing import Dict, Optional

from app.core.config import Settings
from app.core.exceptions import AppError
from app.schemas.chat import ActualProvider, ProviderChoice, ProvidersStatusResponse, ProviderStatusItem
from app.services.providers.base import AIProvider
from app.services.providers.ollama_provider import OllamaProvider
from app.services.providers.openai_provider import OpenAIProvider


@dataclass
class ResolvedProvider:
    """Resolved AI provider together with full transparency metadata."""

    provider: AIProvider
    model: str
    selected_provider: ProviderChoice
    actual_provider: ActualProvider
    fallback_used: bool
    fallback_reason: Optional[str] = None


class ProviderRouter:
    """Selects and manages OpenAI and Ollama providers."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.providers: Dict[ActualProvider, AIProvider] = {
            "openai": OpenAIProvider(settings),
            "ollama": OllamaProvider(settings),
        }

    async def get_status(self) -> ProvidersStatusResponse:
        """Inspect availability of both OpenAI and Ollama providers."""
        openai_avail = await self.providers["openai"].check_availability()
        ollama_avail = await self.providers["ollama"].check_availability()
        return ProvidersStatusResponse(
            default_provider=self.settings.ai_provider,
            auto_priority=self.settings.auto_priority_list or ["openai", "ollama"],
            openai=ProviderStatusItem(
                available=openai_avail.available,
                configured_model=openai_avail.configured_model,
                available_models=openai_avail.available_models,
                reason=openai_avail.reason,
            ),
            ollama=ProviderStatusItem(
                available=ollama_avail.available,
                configured_model=ollama_avail.configured_model,
                available_models=ollama_avail.available_models,
                reason=ollama_avail.reason,
            ),
        )

    async def resolve(
        self,
        requested_provider: Optional[ProviderChoice] = None,
        requested_model: Optional[str] = None,
    ) -> ResolvedProvider:
        """Resolve which provider and model will serve the request."""
        selected: ProviderChoice = requested_provider or self.settings.ai_provider

        if selected in ("openai", "ollama"):
            provider = self.providers[selected]
            model = provider.resolve_model(requested_model)
            return ResolvedProvider(
                provider=provider,
                model=model,
                selected_provider=selected,
                actual_provider=selected,
                fallback_used=False,
                fallback_reason=None,
            )

        priority = self.settings.auto_priority_list or ["openai", "ollama"]
        failures: list[str] = []

        for idx, name in enumerate(priority):
            provider = self.providers[name]  # type: ignore[index]
            availability = await provider.check_availability(requested_model)
            if availability.available:
                fallback_used = idx > 0
                fallback_reason = "; ".join(failures) if fallback_used and failures else None
                return ResolvedProvider(
                    provider=provider,
                    model=availability.configured_model,
                    selected_provider="auto",
                    actual_provider=provider.name,
                    fallback_used=fallback_used,
                    fallback_reason=fallback_reason,
                )
            failures.append(f"{name}: {availability.reason or 'unavailable'}")

        raise AppError(
            message="No AI provider is available. " + " | ".join(failures),
            status_code=503,
            code="no_ai_provider_available",
        )
