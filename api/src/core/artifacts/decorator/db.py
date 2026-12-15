from functools import wraps

from loguru import logger

from src.core.config.db import SessionLocal


def inject_db():
    """
    Decorator that injects an async SQLAlchemy session as the `session` kwarg.
    - Commits automatically
    - Rolls back on exception
    - Closes session safely
    - A caller may pass its own `session` (tests / multi-repository transactions)
    """

    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            if kwargs.get("session") is not None:
                return await func(*args, **kwargs)

            async with SessionLocal() as session:
                try:
                    result = await func(*args, session=session, **kwargs)
                    await session.commit()
                    return result
                except Exception:
                    await session.rollback()
                    logger.exception("DB transaction failed")
                    raise

        return wrapper

    return decorator
