"""Schemas for health and readiness endpoints."""

from typing import Literal, Optional

from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Service and database health status payload."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    database: Literal["connected", "disconnected"]
    database_detail: Optional[str] = None
