"""Application settings loaded from environment variables."""

from functools import lru_cache
from typing import List, Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime configuration for the Kestrel AI backend."""

    app_name: str = "Kestrel AI API"
    app_version: str = "0.1.0"
    environment: str = "development"
    log_level: str = "INFO"

    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: str = "http://localhost:3000"

    mongodb_uri: str = ""
    mongodb_db_name: str = "kestrel_ai"

    # Auth & Session Signing
    auth_secret_key: str = "kestrel-dev-secret-change-in-production"
    auth_cookie_name: str = "kestrel_session"
    auth_token_ttl_seconds: int = 60 * 60 * 24 * 7

    # Hybrid AI Provider Settings
    ai_provider: Literal["auto", "openai", "ollama"] = "auto"
    ai_auto_priority: str = "openai,ollama"
    aura_system_prompt: str = (
        "You are Aura, Kestrel AI's helpful, concise assistant. "
        "Respond clearly and accurately."
    )

    # OpenAI Cloud Provider
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    openai_allowed_models: str = "gpt-4o-mini,gpt-4o,gpt-4.1-mini,gpt-4.1"
    openai_timeout_seconds: float = 30.0
    openai_max_tokens: int = 1024

    # Ollama Local Provider
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    ollama_timeout_seconds: float = 60.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_models_list(self) -> List[str]:
        """Parse comma-separated allowed OpenAI model IDs."""
        return [m.strip() for m in self.openai_allowed_models.split(",") if m.strip()]

    @property
    def auto_priority_list(self) -> List[str]:
        """Parse comma-separated provider priority order for auto mode."""
        return [
            p.strip().lower()
            for p in self.ai_auto_priority.split(",")
            if p.strip().lower() in ("openai", "ollama")
        ]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
