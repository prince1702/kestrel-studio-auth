"""Signed session token helpers and FastAPI user authentication dependencies."""

import base64
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, Request

from app.core.config import Settings, get_settings
from app.core.exceptions import AppError


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified user identity extracted from signed session cookie or Bearer token."""

    id: str
    email: str


def _b64_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64_decode(val: str) -> bytes:
    padding = "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode((val + padding).encode("ascii"))


def create_session_token(user_id: str, email: str, settings: Settings) -> str:
    """Create an HMAC-SHA256 signed session token with expiration."""
    payload = {
        "sub": user_id,
        "email": email,
        "exp": int(time.time()) + settings.auth_token_ttl_seconds,
    }
    body = _b64_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(
        settings.auth_secret_key.encode("utf-8"),
        body.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{body}.{_b64_encode(sig)}"


def verify_session_token(token: str, settings: Settings) -> Optional[AuthenticatedUser]:
    """Verify token signature and expiry; return AuthenticatedUser or None."""
    if not token or "." not in token:
        return None
    try:
        body, sig_part = token.split(".", 1)
        expected_sig = hmac.new(
            settings.auth_secret_key.encode("utf-8"),
            body.encode("ascii"),
            hashlib.sha256,
        ).digest()
        provided_sig = _b64_decode(sig_part)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None

        payload = json.loads(_b64_decode(body).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None

        user_id = str(payload.get("sub", "")).strip()
        email = str(payload.get("email", "")).strip()
        if not user_id or not email:
            return None
        return AuthenticatedUser(id=user_id, email=email)
    except Exception:
        return None


def _extract_token(request: Request, settings: Settings) -> Optional[str]:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return request.cookies.get(settings.auth_cookie_name)


async def get_optional_user(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> Optional[AuthenticatedUser]:
    """Return the authenticated user if a valid cookie/token is present, else None."""
    token = _extract_token(request, settings)
    if not token:
        return None
    return verify_session_token(token, settings)


async def get_current_user(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """Require a valid authenticated user or raise 401."""
    user = await get_optional_user(request, settings)
    if user is None:
        raise AppError(
            message="Authentication required. Please sign in.",
            status_code=401,
            code="unauthorized",
        )
    return user
