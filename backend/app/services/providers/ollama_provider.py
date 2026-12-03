"""Ollama local AI provider implementation."""

import json
import logging
from typing import AsyncIterator, Dict, List, Optional

import httpx

from app.core.config import Settings
from app.core.exceptions import AppError
from app.services.providers.base import AIProvider, ProviderAvailability

logger = logging.getLogger("kestrel.ai.ollama")


def _model_matches(target: str, installed_models: List[str]) -> bool:
    """Match exact model name or default ':latest' tag against Ollama's tag list."""
    if target in installed_models:
        return True
    if ":" not in target and f"{target}:latest" in installed_models:
        return True
    return False


class OllamaProvider(AIProvider):
    """Local AI provider communicating with an Ollama HTTP server."""

    name = "ollama"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.base_url = settings.ollama_base_url.rstrip("/")

    def resolve_model(self, requested_model: Optional[str] = None) -> str:
        model = (requested_model or self.settings.ollama_model).strip()
        if not model:
            raise AppError(
                message="Ollama model name is not configured.",
                status_code=400,
                code="invalid_model",
            )
        return model

    async def _list_local_models(self) -> List[str]:
        """Fetch installed local models from Ollama /api/tags."""
        async with httpx.AsyncClient(base_url=self.base_url, timeout=3.0) as client:
            resp = await client.get("/api/tags")
            resp.raise_for_status()
            data = resp.json()
            models = data.get("models", [])
            return [m.get("name", "") for m in models if isinstance(m, dict) and m.get("name")]

    async def check_availability(
        self, requested_model: Optional[str] = None
    ) -> ProviderAvailability:
        model = self.resolve_model(requested_model)
        try:
            installed = await self._list_local_models()
        except httpx.ConnectError:
            return ProviderAvailability(
                available=False,
                configured_model=model,
                reason=f"Cannot connect to Ollama at {self.base_url}.",
            )
        except httpx.TimeoutException:
            return ProviderAvailability(
                available=False,
                configured_model=model,
                reason=f"Timed out checking Ollama at {self.base_url}.",
            )
        except httpx.HTTPError as exc:
            return ProviderAvailability(
                available=False,
                configured_model=model,
                reason=f"Ollama status check failed: {exc}",
            )

        if not _model_matches(model, installed):
            return ProviderAvailability(
                available=False,
                configured_model=model,
                available_models=installed,
                reason=(
                    f"Ollama model '{model}' is not installed locally. "
                    f"Run 'ollama pull {model}'."
                ),
            )

        return ProviderAvailability(
            available=True,
            configured_model=model,
            available_models=installed,
        )

    async def complete(self, messages: List[Dict[str, str]], model: str) -> str:
        availability = await self.check_availability(model)
        if not availability.available:
            code = "ollama_model_not_found" if availability.available_models else "ollama_unavailable"
            raise AppError(
                message=availability.reason or "Ollama is unavailable.",
                status_code=503,
                code=code,
            )

        timeout = httpx.Timeout(self.settings.ollama_timeout_seconds, connect=5.0)
        try:
            async with httpx.AsyncClient(base_url=self.base_url, timeout=timeout) as client:
                resp = await client.post(
                    "/api/chat",
                    json={"model": model, "messages": messages, "stream": False},
                )
                resp.raise_for_status()
                data = resp.json()
                return (data.get("message", {}).get("content") or "").strip()
        except httpx.ConnectError as exc:
            raise AppError(
                message=f"Lost connection to Ollama at {self.base_url}.",
                status_code=503,
                code="ollama_unavailable",
            ) from exc
        except httpx.TimeoutException as exc:
            raise AppError(
                message="Ollama response timed out. Please try again.",
                status_code=504,
                code="ollama_timeout",
            ) from exc
        except httpx.HTTPStatusError as exc:
            logger.error("Ollama HTTP error: %s", exc)
            raise AppError(
                message=f"Ollama returned HTTP {exc.response.status_code}.",
                status_code=502,
                code="ollama_error",
            ) from exc

    async def stream(
        self, messages: List[Dict[str, str]], model: str
    ) -> AsyncIterator[str]:
        availability = await self.check_availability(model)
        if not availability.available:
            code = "ollama_model_not_found" if availability.available_models else "ollama_unavailable"
            raise AppError(
                message=availability.reason or "Ollama is unavailable.",
                status_code=503,
                code=code,
            )

        timeout = httpx.Timeout(self.settings.ollama_timeout_seconds, connect=5.0)
        try:
            async with httpx.AsyncClient(base_url=self.base_url, timeout=timeout) as client:
                async with client.stream(
                    "POST",
                    "/api/chat",
                    json={"model": model, "messages": messages, "stream": True},
                ) as resp:
                    resp.raise_for_status()
                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        try:
                            payload = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        if payload.get("error"):
                            raise AppError(
                                message=str(payload["error"]),
                                status_code=502,
                                code="ollama_error",
                            )
                        chunk = payload.get("message", {}).get("content")
                        if chunk:
                            yield chunk
        except AppError:
            raise
        except httpx.ConnectError as exc:
            raise AppError(
                message=f"Lost connection to Ollama at {self.base_url}.",
                status_code=503,
                code="ollama_unavailable",
            ) from exc
        except httpx.TimeoutException as exc:
            raise AppError(
                message="Ollama stream timed out. Please try again.",
                status_code=504,
                code="ollama_timeout",
            ) from exc
        except httpx.HTTPStatusError as exc:
            logger.error("Ollama stream HTTP error: %s", exc)
            raise AppError(
                message=f"Ollama returned HTTP {exc.response.status_code}.",
                status_code=502,
                code="ollama_error",
            ) from exc
