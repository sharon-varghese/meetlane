import secrets

from fastapi import HTTPException, status
from loguru import logger
from sqlalchemy.exc import IntegrityError

from src.core.artifacts.constants.meeting import IdentityKind
from src.core.artifacts.interface.service import IService
from src.core.lib.auth import (
    DUMMY_PASSWORD_HASH,
    Identity,
    create_password_hash,
    create_token,
    verify_password,
)
from src.db.models import User
from src.db.repository import UserRepository

from .schema import GuestRequest, IdentityResponse, LoginRequest, RegisterRequest, TokenResponse


def identity_response(identity: Identity) -> IdentityResponse:
    return IdentityResponse(
        id=identity.id, display_name=identity.name, email=identity.email, kind=identity.kind.value
    )


def user_identity(user: User) -> Identity:
    return Identity(id=user.uuid, name=user.display_name, kind=IdentityKind.USER, email=user.email)


class AuthService(IService):
    service_name = "AuthService"

    def describe(self) -> str:
        return "Registers users, verifies passwords and issues session tokens for users and guests."

    def __init__(self) -> None:
        self.repo = UserRepository()

    @staticmethod
    def _token(identity: Identity) -> TokenResponse:
        return TokenResponse(
            access_token=create_token(identity), identity=identity_response(identity)
        )

    async def register(self, body: RegisterRequest) -> TokenResponse:
        email = str(body.email).strip().lower()
        if await self.repo.get_user_by_email(email):
            raise HTTPException(
                status.HTTP_409_CONFLICT, "An account with this email already exists"
            )
        try:
            user = await self.repo.create_user(
                email=email,
                display_name=body.display_name,
                password_hash=create_password_hash(body.password),
            )
        except IntegrityError:  # lost a race with a concurrent registration
            raise HTTPException(
                status.HTTP_409_CONFLICT, "An account with this email already exists"
            ) from None
        logger.info(f"Registered user {user.uuid}")
        return self._token(user_identity(user))

    async def login(self, body: LoginRequest) -> TokenResponse:
        user = await self.repo.get_user_by_email(str(body.email))
        if user is None:
            verify_password(body.password, DUMMY_PASSWORD_HASH)
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
        if not verify_password(body.password, user.password_hash):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
        return self._token(user_identity(user))

    async def guest(self, body: GuestRequest) -> TokenResponse:
        identity = Identity(
            id=f"guest-{secrets.token_hex(12)}", name=body.display_name, kind=IdentityKind.GUEST
        )
        return self._token(identity)

    async def me(self, identity: Identity) -> IdentityResponse:
        if identity.is_user:
            user = await self.repo.get_user_by_uuid(identity.id)
            if user is None:
                raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account no longer exists")
            return identity_response(user_identity(user))
        return identity_response(identity)
