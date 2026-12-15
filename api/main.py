import tomllib
from contextlib import asynccontextmanager
from pathlib import Path

import aiohttp
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from livekit import api as livekit_api
from loguru import logger
from pydantic import BaseModel
from starlette.middleware.base import BaseHTTPMiddleware

from src.app import router as app_router
from src.core.artifacts.constants.default import get_settings
from src.core.config.db import engine
from src.core.config.logging import setup_logging
from src.core.lib.livekit import close_livekit
from src.core.lib.redis import close_redis, init_redis
from src.core.middleware import log_requests
from src.db.models import Base

settings = get_settings()

with open(Path(__file__).parent / "pyproject.toml", "rb") as pyproject_file:
    APP_VERSION: str = tomllib.load(pyproject_file)["project"]["version"]


class SystemInfoResponse(BaseModel):
    name: str
    version: str
    environment: str


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    redis = await init_redis()
    if settings.REDIS_URL.startswith("memory://"):
        await redis.flushall()
    if settings.AUTO_CREATE_TABLES:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    logger.info(f"{settings.APP_NAME} API {APP_VERSION} started ({settings.ENVIRONMENT})")
    yield
    await close_livekit()
    await close_redis()
    await engine.dispose()
    logger.info("Shutdown complete")


_is_prod = settings.ENVIRONMENT == "production"
app = FastAPI(
    title=f"{settings.APP_NAME} API",
    description="Accounts, meetings, waiting room, host controls and chat. Media runs on LiveKit.",
    version=APP_VERSION,
    lifespan=lifespan,
    docs_url=None if _is_prod else "/docs",
    redoc_url=None,
    openapi_url=None if _is_prod else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        return await log_requests(request, call_next)


app.add_middleware(LoggingMiddleware)
app.include_router(app_router)


@app.exception_handler(livekit_api.TwirpError)
@app.exception_handler(aiohttp.ClientError)
async def media_server_error(request: Request, exc: Exception) -> JSONResponse:
    logger.exception(f"LiveKit call failed during {request.method} {request.url.path}")
    return JSONResponse(
        status_code=503,
        content={
            "detail": {
                "code": "media_server_unavailable",
                "message": "The media server is unavailable. Please try again shortly.",
            }
        },
    )


@app.get("/system-info", response_model=SystemInfoResponse, tags=["system"])
async def get_system_info() -> SystemInfoResponse:
    return SystemInfoResponse(
        name=settings.APP_NAME, version=APP_VERSION, environment=settings.ENVIRONMENT
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=not _is_prod,
        proxy_headers=True,
        forwarded_allow_ips="*",
        log_level="info",
    )
