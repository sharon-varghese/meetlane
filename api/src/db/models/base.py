import secrets
import time
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Integer, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.sql import func

# SQLite (tests) only auto-increments INTEGER primary keys.
_PK = BigInteger().with_variant(Integer, "sqlite")


def generate_epoch_id() -> str:
    """Generate a unique id from epoch nanoseconds plus random digits."""
    return f"{time.time_ns()}{secrets.randbelow(1_000_000):06d}"


class Base(DeclarativeBase):
    id: Mapped[int] = mapped_column(_PK, primary_key=True, autoincrement=True)
    uuid: Mapped[str] = mapped_column(Text, unique=True, default=generate_epoch_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
