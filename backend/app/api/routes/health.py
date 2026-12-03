"""Health check endpoint."""

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.db.mongodb import mongo_manager
from app.schemas.health import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Check API and MongoDB status")
async def get_health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return service metadata and live MongoDB Atlas connectivity status."""
    db_connected = await mongo_manager.ping()
    return HealthResponse(
        status="ok" if db_connected else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        database="connected" if db_connected else "disconnected",
        database_detail=None if db_connected else mongo_manager.last_error,
    )
