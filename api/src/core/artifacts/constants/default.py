from functools import lru_cache
from typing import Annotated

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

_INSECURE_SECRET = "dev-only-insecure-secret-change-me-please"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # App
    APP_NAME: str = "Meetlane"
    ENVIRONMENT: str = "development"  # development | test | production
    FRONTEND_URL: str = "http://localhost:3000"
    # Comma-separated in env files: CORS_ORIGINS=https://a.example.com,https://b.example.com
    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    LOG_LEVEL: str = "INFO"

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://zoom:zoom@localhost:5433/zoom"
    # Create tables on startup instead of running Alembic (tests only).
    AUTO_CREATE_TABLES: bool = False

    # Redis ("memory://" = in-process fake, tests only)
    REDIS_URL: str = "redis://localhost:6380/0"

    # JWT
    SECRET_KEY: str = _INSECURE_SECRET
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12

    # Cookie
    COOKIE_MAX_AGE: int = 60 * 60 * 12
    COOKIE_HTTPONLY: bool = True
    COOKIE_SECURE: bool = False  # True in production (HTTPS)
    COOKIE_SAMESITE: str = "lax"

    # LiveKit
    LIVEKIT_URL: str = "http://localhost:7880"  # server API, reached by this service
    LIVEKIT_PUBLIC_URL: str = "ws://localhost:7880"  # signal URL, reached by browsers
    LIVEKIT_API_KEY: str = "devkey"
    LIVEKIT_API_SECRET: str = "secret"
    LIVEKIT_TOKEN_TTL_MINUTES: int = 120

    # Meetings
    MAX_PARTICIPANTS: int = 100
    ROOM_EMPTY_TIMEOUT_SECONDS: int = 300
    CHAT_HISTORY_LIMIT: int = 200
    CHAT_MAX_LENGTH: int = 2000
    LOBBY_STALE_SECONDS: int = 20  # waiting guests that stop polling drop off the list

    # Rate limits
    AUTH_RATE_LIMIT_PER_MINUTE: int = 10
    CHAT_RATE_LIMIT_PER_10S: int = 20

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            if value.startswith("["):
                import json

                return json.loads(value)
            return [v.strip() for v in value.split(",") if v.strip()]
        return value

    @model_validator(mode="after")
    def _check_production(self) -> "Settings":
        if self.ENVIRONMENT == "production":
            if self.SECRET_KEY == _INSECURE_SECRET or len(self.SECRET_KEY) < 32:
                raise ValueError("SECRET_KEY must be a random value of at least 32 characters")
            if self.LIVEKIT_API_SECRET == "secret":
                raise ValueError("LIVEKIT_API_KEY / LIVEKIT_API_SECRET must be set in production")
            if self.REDIS_URL.startswith("memory://"):
                raise ValueError("REDIS_URL=memory:// is not allowed in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
