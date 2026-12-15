from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from src.core.config.db import engine
from src.core.lib.redis import get_redis

router = APIRouter(tags=["system"])


@router.get("/health")
async def health():
    """Liveness: the process is up."""
    return {"status": "ok"}


@router.get("/health/ready")
async def ready():
    """Readiness: database and Redis are reachable."""
    try:
        await get_redis().ping()
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(503, f"not ready: {exc.__class__.__name__}") from exc
    return {"status": "ready"}
