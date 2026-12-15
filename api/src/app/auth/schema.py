from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


def _clean_name(value: str) -> str:
    value = " ".join(value.split())
    if not value:
        raise ValueError("Name cannot be blank")
    return value


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    display_name: str = Field(..., min_length=1, max_length=80)

    _name = field_validator("display_name")(_clean_name)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class GuestRequest(BaseModel):
    display_name: str = Field(..., min_length=1, max_length=80)

    _name = field_validator("display_name")(_clean_name)


class IdentityResponse(BaseModel):
    id: str
    display_name: str
    email: str | None = None
    kind: Literal["user", "guest"]


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    identity: IdentityResponse


class MessageResponse(BaseModel):
    message: str
