from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash

from src.core.artifacts.constants.default import get_settings
from src.core.artifacts.constants.meeting import IdentityKind

settings = get_settings()
_password_hash = PasswordHash.recommended()  # argon2id

ACCESS_TOKEN_COOKIE = "access_token"


@dataclass(frozen=True)
class Identity:
    """Who is calling: a registered user (id = user uuid) or a guest (id = "guest-<hex>")."""

    id: str
    name: str
    kind: IdentityKind
    email: str | None = None

    @property
    def is_user(self) -> bool:
        return self.kind == IdentityKind.USER


def create_password_hash(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _password_hash.verify(password, password_hash)
    except Exception:
        return False


# Verified against when the email is unknown, so login timing doesn't reveal accounts.
DUMMY_PASSWORD_HASH = create_password_hash("not-a-real-password")


def create_token(identity: Identity) -> str:
    now = datetime.now(UTC)
    claims = {
        "sub": identity.id,
        "name": identity.name,
        "kind": identity.kind.value,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    if identity.email:
        claims["email"] = identity.email
    return jwt.encode(claims, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_token(token: str) -> Identity:
    payload = jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=[settings.ALGORITHM],
        options={"require": ["sub", "exp", "kind", "name"]},
    )
    return Identity(
        id=payload["sub"],
        name=payload["name"],
        kind=IdentityKind(payload["kind"]),
        email=payload.get("email"),
    )


def set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=ACCESS_TOKEN_COOKIE,
        value=token,
        max_age=settings.COOKIE_MAX_AGE,
        path="/",
        httponly=settings.COOKIE_HTTPONLY,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(
        key=ACCESS_TOKEN_COOKIE,
        path="/",
        httponly=settings.COOKIE_HTTPONLY,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
    )


def _token_from_request(request: Request) -> str | None:
    # The Next.js proxy forwards the session as the access_token cookie;
    # a Bearer header is accepted too for direct API clients.
    token = request.cookies.get(ACCESS_TOKEN_COOKIE)
    if token:
        return token
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip() or None
    return None


async def get_current_identity(request: Request) -> Identity:
    """Any authenticated caller: registered user or guest."""
    token = _token_from_request(request)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return decode_token(token)
    except (InvalidTokenError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None


async def get_current_user(
    identity: Annotated[Identity, Depends(get_current_identity)],
) -> Identity:
    """Registered users only (guests may join meetings but not host them)."""
    if not identity.is_user:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sign in to do this")
    return identity


CurrentIdentity = Annotated[Identity, Depends(get_current_identity)]
CurrentUser = Annotated[Identity, Depends(get_current_user)]
