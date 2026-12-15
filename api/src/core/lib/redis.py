from fastapi import HTTPException, Request, status
from redis.asyncio import Redis

from src.core.artifacts.constants.default import get_settings

_client: Redis | None = None


async def init_redis() -> Redis:
    global _client
    if _client is None:
        url = get_settings().REDIS_URL
        if url.startswith("memory://"):
            import fakeredis  # dev dependency, tests only

            _client = fakeredis.aioredis.FakeRedis(decode_responses=True)
        else:
            _client = Redis.from_url(url, decode_responses=True, health_check_interval=30)
    return _client


def get_redis() -> Redis:
    if _client is None:
        raise RuntimeError("Redis is not initialised; call init_redis() at startup")
    return _client


async def close_redis() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


async def rate_limit(key: str, limit: int, window_seconds: int) -> None:
    """Fixed-window limiter shared by every API instance."""
    redis = get_redis()
    full_key = f"rl:{key}"
    count = await redis.incr(full_key)
    if count == 1:
        await redis.expire(full_key, window_seconds)
    if count > limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests, please slow down",
        )


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
