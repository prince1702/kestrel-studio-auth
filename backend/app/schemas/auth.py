"""Schemas for authentication and session endpoints."""

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


class LoginRequest(BaseModel):
    """Sign-in payload creating or loading a user session."""

    email: str = Field(..., min_length=3, max_length=254)
    display_name: Optional[str] = Field(default=None, max_length=120)
    auth_provider: Literal["email", "google", "passkey"] = "email"

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Enter a valid email address.")
        return cleaned


class UserSessionResponse(BaseModel):
    """Authenticated user session response."""

    user_id: str
    email: str
    display_name: str
    token: str
