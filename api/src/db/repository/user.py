from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.artifacts.decorator.db import inject_db
from src.core.artifacts.interface.repository import IRepository
from src.db.models import User


class UserRepository(IRepository):
    repository_name = "UserRepository"

    @inject_db()
    async def create_user(
        self, email: str, display_name: str, password_hash: str, session: AsyncSession
    ) -> User:
        user = User(email=email, display_name=display_name, password_hash=password_hash)
        session.add(user)
        await session.flush()
        await session.refresh(user)
        return user

    @inject_db()
    async def get_user_by_email(self, email: str, session: AsyncSession) -> User | None:
        stmt = select(User).where(
            func.lower(User.email) == email.strip().lower(),
            User.deleted_at.is_(None),
        )
        return (await session.execute(stmt)).scalar_one_or_none()

    @inject_db()
    async def get_user_by_uuid(self, user_uuid: str, session: AsyncSession) -> User | None:
        stmt = select(User).where(User.uuid == user_uuid, User.deleted_at.is_(None))
        return (await session.execute(stmt)).scalar_one_or_none()
