from fastapi import APIRouter, Depends, Request, Response, status

from src.core.artifacts.constants.default import get_settings
from src.core.lib.auth import CurrentIdentity, clear_auth_cookie, set_auth_cookie
from src.core.lib.redis import client_ip, rate_limit

from .schema import (
    GuestRequest,
    IdentityResponse,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    TokenResponse,
)
from .service import AuthService

settings = get_settings()
router = APIRouter(prefix="/auth", tags=["auth"])


async def _limit(request: Request) -> None:
    await rate_limit(
        f"auth:{request.url.path}:{client_ip(request)}", settings.AUTH_RATE_LIMIT_PER_MINUTE, 60
    )


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(_limit)],
)
async def register(
    body: RegisterRequest, response: Response, service: AuthService = Depends(AuthService)
):
    """Create an account. The session token is returned and also set as an HTTP-only cookie."""
    result = await service.register(body)
    set_auth_cookie(response, result.access_token)
    return result


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(_limit)])
async def login(
    body: LoginRequest, response: Response, service: AuthService = Depends(AuthService)
):
    result = await service.login(body)
    set_auth_cookie(response, result.access_token)
    return result


@router.post("/guest", response_model=TokenResponse, dependencies=[Depends(_limit)])
async def guest(
    body: GuestRequest, response: Response, service: AuthService = Depends(AuthService)
):
    """Session for someone joining a meeting without an account."""
    result = await service.guest(body)
    set_auth_cookie(response, result.access_token)
    return result


@router.get("/me", response_model=IdentityResponse)
async def me(identity: CurrentIdentity, service: AuthService = Depends(AuthService)):
    return await service.me(identity)


@router.post("/logout", response_model=MessageResponse)
async def logout(response: Response):
    clear_auth_cookie(response)
    return {"message": "Logged out successfully."}
