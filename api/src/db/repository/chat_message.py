from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.artifacts.decorator.db import inject_db
from src.core.artifacts.interface.repository import IRepository
from src.db.models import ChatMessage


class ChatMessageRepository(IRepository):
    repository_name = "ChatMessageRepository"

    @inject_db()
    async def create_message(
        self,
        meeting_id: int,
        sender_user_id: int | None,
        sender_identity: str,
        sender_name: str,
        body: str,
        session: AsyncSession,
    ) -> ChatMessage:
        message = ChatMessage(
            meeting_id=meeting_id,
            sender_user_id=sender_user_id,
            sender_identity=sender_identity,
            sender_name=sender_name,
            body=body,
        )
        session.add(message)
        await session.flush()
        await session.refresh(message)
        return message

    @inject_db()
    async def list_recent(
        self, meeting_id: int, limit: int, session: AsyncSession
    ) -> list[ChatMessage]:
        stmt = (
            select(ChatMessage)
            .where(ChatMessage.meeting_id == meeting_id, ChatMessage.deleted_at.is_(None))
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(limit)
        )
        rows = list((await session.execute(stmt)).scalars().all())
        rows.reverse()
        return rows
