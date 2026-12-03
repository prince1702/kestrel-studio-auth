"""OpenAI cloud provider implementation."""

import asyncio
import logging
from typing import AsyncIterator, Dict, List, Optional

from openai import (
    APIError,
    APITimeoutError,
    AsyncOpenAI,
    AuthenticationError,
    RateLimitError,
)

from app.core.config import Settings
from app.core.exceptions import AppError
from app.services.providers.base import AIProvider, ProviderAvailability

logger = logging.getLogger("kestrel.ai.openai")


class OpenAIProvider(AIProvider):
    """Cloud AI provider backed by the OpenAI Chat Completions API."""

    name = "openai"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def resolve_model(self, requested_model: Optional[str] = None) -> str:
        model = (requested_model or self.settings.openai_model).strip()
        allowed = self.settings.allowed_models_list
        if allowed and model not in allowed:
            raise AppError(
                message=(
                    f"OpenAI model '{model}' is not allowed. "
                    f"Choose one of: {', '.join(allowed)}."
                ),
                status_code=400,
                code="invalid_model",
            )
        return model

    async def check_availability(
        self, requested_model: Optional[str] = None
    ) -> ProviderAvailability:
        try:
            model = self.resolve_model(requested_model)
        except AppError as exc:
            return ProviderAvailability(
                available=False,
                configured_model=self.settings.openai_model,
                available_models=self.settings.allowed_models_list,
                reason=exc.message,
            )

        if not self.settings.openai_api_key.strip():
            return ProviderAvailability(
                available=False,
                configured_model=model,
                available_models=self.settings.allowed_models_list,
                reason="OPENAI_API_KEY is not configured.",
            )

        return ProviderAvailability(
            available=True,
            configured_model=model,
            available_models=self.settings.allowed_models_list,
        )

    def _create_client(self) -> AsyncOpenAI:
        api_key = self.settings.openai_api_key.strip()
        if not api_key:
            raise AppError(
                message="OPENAI_API_KEY is not configured on the backend.",
                status_code=503,
                code="ai_not_configured",
            )
        return AsyncOpenAI(
            api_key=api_key,
            timeout=self.settings.openai_timeout_seconds,
            max_retries=1,
        )

    async def complete(self, messages: List[Dict[str, str]], model: str) -> str:
        client = self._create_client()
        try:
            completion = await asyncio.wait_for(
                client.chat.completions.create(
                    model=model,
                    messages=messages,  # type: ignore[arg-type]
                    max_tokens=self.settings.openai_max_tokens,
                ),
                timeout=self.settings.openai_timeout_seconds,
            )
            return (completion.choices[0].message.content or "").strip()
        except asyncio.TimeoutError as exc:
            logger.warning("OpenAI request timed out after %.1fs", self.settings.openai_timeout_seconds)
            raise AppError(
                message="OpenAI response timed out. Please try again.",
                status_code=504,
                code="ai_timeout",
            ) from exc
        except AuthenticationError as exc:
            logger.error("OpenAI authentication failed.")
            raise AppError(
                message="Invalid OpenAI API key configured on the server.",
                status_code=502,
                code="ai_auth_error",
            ) from exc
        except RateLimitError as exc:
            logger.warning("OpenAI rate limit exceeded: %s", exc)
            raise AppError(
                message="OpenAI rate limit reached. Please wait a moment and try again.",
                status_code=429,
                code="ai_rate_limited",
            ) from exc
        except APITimeoutError as exc:
            logger.warning("OpenAI SDK timeout: %s", exc)
            raise AppError(
                message="OpenAI upstream timed out. Please try again.",
                status_code=504,
                code="ai_timeout",
            ) from exc
        except APIError as exc:
            logger.error("OpenAI API error: %s", exc)
            raise AppError(
                message="OpenAI provider returned an error. Please try again.",
                status_code=502,
                code="ai_upstream_error",
            ) from exc
        finally:
            await client.close()

    async def stream(
        self, messages: List[Dict[str, str]], model: str
    ) -> AsyncIterator[str]:
        client = self._create_client()
        try:
            stream = await asyncio.wait_for(
                client.chat.completions.create(
                    model=model,
                    messages=messages,  # type: ignore[arg-type]
                    max_tokens=self.settings.openai_max_tokens,
                    stream=True,
                ),
                timeout=self.settings.openai_timeout_seconds,
            )
            async for chunk in stream:
                if not chunk.choices:
                    continue
                delta = chunk.choices[0].delta
                if delta and delta.content:
                    yield delta.content
        except asyncio.TimeoutError as exc:
            logger.warning("OpenAI stream timed out after %.1fs", self.settings.openai_timeout_seconds)
            raise AppError(
                message="OpenAI response timed out. Please try again.",
                status_code=504,
                code="ai_timeout",
            ) from exc
        except AuthenticationError as exc:
            logger.error("OpenAI authentication failed during stream.")
            raise AppError(
                message="Invalid OpenAI API key configured on the server.",
                status_code=502,
                code="ai_auth_error",
            ) from exc
        except RateLimitError as exc:
            logger.warning("OpenAI rate limit exceeded during stream: %s", exc)
            raise AppError(
                message="OpenAI rate limit reached. Please wait a moment and try again.",
                status_code=429,
                code="ai_rate_limited",
            ) from exc
        except APITimeoutError as exc:
            logger.warning("OpenAI SDK stream timeout: %s", exc)
            raise AppError(
                message="OpenAI upstream timed out. Please try again.",
                status_code=504,
                code="ai_timeout",
            ) from exc
        except APIError as exc:
            logger.error("OpenAI API stream error: %s", exc)
            raise AppError(
                message="OpenAI provider returned an error. Please try again.",
                status_code=502,
                code="ai_upstream_error",
            ) from exc
        finally:
            await client.close()
