from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.artifacts.decorator.db import inject_db
from src.core.artifacts.interface.repository import IRepository
from src.db.models import Meeting


class MeetingRepository(IRepository):
    repository_name = "MeetingRepository"

    @inject_db()
    async def create_meeting(self, data: dict[str, Any], session: AsyncSession) -> Meeting:
        meeting = Meeting(**data)
        session.add(meeting)
        await session.flush()
        await session.refresh(meeting)
        return meeting

    @inject_db()
    async def code_exists(self, code: str, session: AsyncSession) -> bool:
        stmt = select(Meeting.id).where(Meeting.code == code)
        return (await session.execute(stmt)).first() is not None

    @inject_db()
    async def get_by_code(self, code: str, session: AsyncSession) -> Meeting | None:
        stmt = select(Meeting).where(Meeting.code == code, Meeting.deleted_at.is_(None))
        return (await session.execute(stmt)).scalar_one_or_none()

    @inject_db()
    async def list_by_host(
        self, host_id: int, session: AsyncSession, limit: int = 100
    ) -> list[Meeting]:
        stmt = (
            select(Meeting)
            .where(Meeting.host_id == host_id, Meeting.deleted_at.is_(None))
            .order_by(Meeting.created_at.desc(), Meeting.id.desc())
            .limit(limit)
        )
        return list((await session.execute(stmt)).scalars().all())

    @inject_db()
    async def update_meeting(
        self, meeting_id: int, values: dict[str, Any], session: AsyncSession
    ) -> Meeting:
        if values:
            await session.execute(update(Meeting).where(Meeting.id == meeting_id).values(**values))
        meeting = await session.get(Meeting, meeting_id, populate_existing=True)
        await session.refresh(meeting)
        return meeting

    @inject_db()
    async def mark_started(self, meeting_id: int, session: AsyncSession) -> None:
        await session.execute(
            update(Meeting)
            .where(Meeting.id == meeting_id, Meeting.started_at.is_(None))
            .values(started_at=datetime.now(UTC))
        )

    @inject_db()
    async def soft_delete(self, meeting_id: int, session: AsyncSession) -> None:
        now = datetime.now(UTC)
        await session.execute(
            update(Meeting).where(Meeting.id == meeting_id).values(deleted_at=now)
        )
