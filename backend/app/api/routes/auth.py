"""Authentication and session endpoints backed by MongoDB `users`."""

from fastapi import APIRouter, Depends, Response

from app.core.auth import AuthenticatedUser, create_session_token, get_current_user
from app.core.config import Settings, get_settings
from app.db.mongodb import mongo_manager
from app.db.repositories import UserRepository
from app.schemas.auth import LoginRequest, UserSessionResponse

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post(
    "/login",
    response_model=UserSessionResponse,
    summary="Sign in or register user and issue signed session cookie",
)
async def login(
    payload: LoginRequest,
    response: Response,
    settings: Settings = Depends(get_settings),
) -> UserSessionResponse:
    """Upsert user in MongoDB `users` and set an HTTP-only signed session cookie."""
    db = mongo_manager.get_database()
    repo = UserRepository(db)
    user = await repo.upsert_user(
        email=payload.email,
        display_name=payload.display_name,
        auth_provider=payload.auth_provider,
    )
    token = create_session_token(user["id"], user["email"], settings)
    response.set_cookie(
        key=settings.auth_cookie_name,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=settings.auth_token_ttl_seconds,
        path="/",
    )
    return UserSessionResponse(
        user_id=user["id"],
        email=user["email"],
        display_name=user["display_name"],
        token=token,
    )


@router.post("/logout", summary="Clear active session cookie")
async def logout(
    response: Response,
    settings: Settings = Depends(get_settings),
) -> dict[str, bool]:
    """Clear the signed session cookie."""
    response.delete_cookie(key=settings.auth_cookie_name, path="/")
    return {"ok": True}


@router.get("/me", summary="Return current authenticated user")
async def me(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, str]:
    """Return the authenticated user's ID and email."""
    return {"user_id": current_user.id, "email": current_user.email}
