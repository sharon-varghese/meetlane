import time
import uuid

from fastapi import Request
from loguru import logger


async def log_requests(request: Request, call_next):
    """Middleware: log each request with a request id and its duration."""
    request_id = request.headers.get("x-request-id") or str(uuid.uuid4())

    with logger.contextualize(request_id=request_id):
        start_time = time.perf_counter()
        response = await call_next(request)
        elapsed = time.perf_counter() - start_time
        # Lobby polling is frequent and uninteresting; keep it out of INFO logs.
        log = (
            logger.debug
            if "/lobby/" in request.url.path and request.method == "GET"
            else logger.info
        )
        log(f"{request.method} {request.url.path} → {response.status_code} ({elapsed:.3f}s)")
    response.headers["X-Request-ID"] = request_id
    return response
