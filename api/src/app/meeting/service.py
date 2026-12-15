import secrets
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from loguru import logger

from src.core.artifacts.constants.default import get_settings
from src.core.artifacts.constants.meeting import MEETING_CODE_ALPHABET, ErrorCode
from src.core.artifacts.interface.service import IService
from src.core.lib.auth import Identity
from src.core.lib.errors import app_error
from src.core.lib.livekit import get_livekit
from src.core.lib.lobby import Lobby
from src.db.models import Meeting
from src.db.repository import MeetingRepository, UserRepository

from .schema import (
    MeetingCreateRequest,
    MeetingPublicResponse,
    MeetingResponse,
    MeetingUpdateRequest,
)

settings = get_settings()


def new_meeting_code() -> str:
    s = "".join(secrets.choice(MEETING_CODE_ALPHABET) for _ in range(10))
    return f"{s[:3]}-{s[3:7]}-{s[7:]}"


def normalize_code(code: str) -> str:
    return code.strip().lower()


def is_host(meeting: Meeting, identity: Identity) -> bool:
    return identity.is_user and meeting.host.uuid == identity.id


def room_metadata(meeting: Meeting) -> dict[str, Any]:
    """Published as LiveKit room metadata so every client sees settings change live."""
    return {
        "code": meeting.code,
        "title": meeting.title,
        "host_id": meeting.host.uuid,
        "locked": meeting.is_locked,
        "waiting_room": meeting.waiting_room,
        "started_at": meeting.started_at.isoformat() if meeting.started_at else None,
    }


def meeting_response(meeting: Meeting) -> MeetingResponse:
    return MeetingResponse(
        code=meeting.code,
        title=meeting.title,
        passcode=meeting.passcode,
        waiting_room=meeting.waiting_room,
        is_locked=meeting.is_locked,
        created_at=meeting.created_at,
        started_at=meeting.started_at,
        ended_at=meeting.ended_at,
        join_url=f"{settings.FRONTEND_URL.rstrip('/')}/m/{meeting.code}",
    )


class MeetingService(IService):
    service_name = "MeetingService"

    def describe(self) -> str:
        return (
            "Creates and manages meetings and keeps the LiveKit room in sync with their settings."
        )

    def __init__(self) -> None:
        self.repo = MeetingRepository()
        self.users = UserRepository()

    # ----------------------------------------------------------------- lookups (shared)

    async def get_meeting(self, code: str) -> Meeting:
        meeting = await self.repo.get_by_code(normalize_code(code))
        if meeting is None:
            raise app_error(
                status.HTTP_404_NOT_FOUND, ErrorCode.NOT_FOUND, "This meeting does not exist."
            )
        return meeting

    async def get_hosted_meeting(self, code: str, identity: Identity) -> Meeting:
        meeting = await self.get_meeting(code)
        if not is_host(meeting, identity):
            raise app_error(
                status.HTTP_403_FORBIDDEN, ErrorCode.NOT_HOST, "Only the host can do that."
            )
        return meeting

    # ----------------------------------------------------------------- CRUD

    async def create(self, identity: Identity, body: MeetingCreateRequest) -> MeetingResponse:
        user = await self.users.get_user_by_uuid(identity.id)
        if user is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account no longer exists")
        for _ in range(5):
            code = new_meeting_code()
            if not await self.repo.code_exists(code):
                break
        else:
            raise HTTPException(
                status.HTTP_503_SERVICE_UNAVAILABLE, "Could not allocate a meeting code"
            )
        meeting = await self.repo.create_meeting(
            {
                "code": code,
                "title": body.title.strip() or f"{user.display_name}'s meeting",
                "host_id": user.id,
                "passcode": body.passcode,
                "waiting_room": body.waiting_room,
            }
        )
        meeting = await self.repo.get_by_code(meeting.code)  # load host relationship
        logger.info(f"Meeting {meeting.code} created by {identity.id}")
        return meeting_response(meeting)

    async def list_mine(self, identity: Identity) -> list[MeetingResponse]:
        user = await self.users.get_user_by_uuid(identity.id)
        if user is None:
            return []
        return [meeting_response(m) for m in await self.repo.list_by_host(user.id)]

    async def public_info(self, code: str) -> MeetingPublicResponse:
        meeting = await self.get_meeting(code)
        return MeetingPublicResponse(
            code=meeting.code,
            title=meeting.title,
            host_name=meeting.host.display_name,
            requires_passcode=bool(meeting.passcode),
            waiting_room=meeting.waiting_room,
            ended=meeting.ended_at is not None,
        )

    async def details(self, code: str, identity: Identity) -> MeetingResponse:
        return meeting_response(await self.get_hosted_meeting(code, identity))

    async def update(
        self, code: str, identity: Identity, body: MeetingUpdateRequest
    ) -> MeetingResponse:
        meeting = await self.get_hosted_meeting(code, identity)
        values: dict[str, Any] = {}
        if body.title is not None and body.title.strip():
            values["title"] = body.title.strip()
        if body.passcode is not None:
            values["passcode"] = body.passcode or None
        if body.waiting_room is not None:
            values["waiting_room"] = body.waiting_room
        if body.is_locked is not None:
            values["is_locked"] = body.is_locked
        meeting = await self.repo.update_meeting(meeting.id, values)
        await self.sync_room(meeting)
        return meeting_response(meeting)

    async def sync_room(self, meeting: Meeting) -> None:
        """Push settings to the live room; turning the waiting room off admits everyone waiting."""
        if not meeting.waiting_room:
            await Lobby().admit_all(meeting.code)
        try:
            await get_livekit().update_room_metadata(meeting.code, room_metadata(meeting))
        except Exception:
            logger.exception(f"Could not update LiveKit metadata for {meeting.code}")

    async def end(self, code: str, identity: Identity) -> MeetingResponse:
        meeting = await self.get_hosted_meeting(code, identity)
        if meeting.ended_at is None:
            meeting = await self.repo.update_meeting(meeting.id, {"ended_at": datetime.now(UTC)})
        await self._close_room(meeting.code)
        logger.info(f"Meeting {meeting.code} ended by host")
        return meeting_response(meeting)

    async def delete(self, code: str, identity: Identity) -> None:
        meeting = await self.get_hosted_meeting(code, identity)
        await self._close_room(meeting.code)
        await self.repo.soft_delete(meeting.id)

    async def _close_room(self, code: str) -> None:
        # Deleting the LiveKit room disconnects everyone (clients see ROOM_DELETED).
        await get_livekit().delete_room(code)
        await Lobby().clear(code)
