from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from src.core.artifacts.constants.default import get_settings

settings = get_settings()
_is_sqlite = settings.DATABASE_URL.startswith("sqlite")

# -----------------------------
# Async Engine
# -----------------------------
# Async (asyncpg) so database calls never block the event loop that also
# serves the realtime endpoints. SQLite is only used by the test suite.
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    **(
        {"poolclass": NullPool}
        if _is_sqlite
        else {
            "pool_size": 10,
            "max_overflow": 20,
            "pool_timeout": 30,
            "pool_recycle": 300,
            "pool_pre_ping": True,
        }
    ),
)

# -----------------------------
# Async Session Factory
# -----------------------------
SessionLocal = async_sessionmaker(
    bind=engine,
    autoflush=False,
    expire_on_commit=False,
)
