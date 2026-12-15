from fastapi import HTTPException, status
from loguru import logger

from src.app.meeting.service import MeetingService, is_host
from src.core.artifacts.constants.default import get_settings
from src.core.artifacts.constants.meeting import CHAT_TOPIC, ErrorCode
from src.core.artifacts.interface.service import IService
from src.core.lib.auth import Identity
from src.core.lib.errors import app_error
from src.core.lib.livekit import get_livekit
from src.core.lib.lobby import Lobby
from src.core.lib.redis import rate_limit
from src.db.models import ChatMessage, Meeting
from src.db.repository import ChatMessageRepository, UserRepository

from .schema import ChatMessageResponse

settings = get_settings()


def chat_response(message: ChatMessage) -> ChatMessageResponse:
    return ChatMessageResponse(
        id=message.uuid,
        sender_identity=message.sender_identity,
        sender_name=message.sender_name,
        text=message.body,
        created_at=message.created_at,
    )


class ChatService(IService):
    service_name = "ChatService"

    def describe(self) -> str:
        return (
            "Stores meeting chat and fans new messages out to the room over LiveKit's data channel."
        )

    def __init__(self) -> None:
        self.repo = ChatMessageRepository()
        self.users = UserRepository()
        self.meetings = MeetingService()
        self.lobby = Lobby()

    async def _meeting_for_member(self, code: str, identity: Identity) -> Meeting:
        meeting = await self.meetings.get_meeting(code)
        if not is_host(meeting, identity) and not await self.lobby.is_member(
            meeting.code, identity.id
        ):
            raise app_error(
                status.HTTP_403_FORBIDDEN, ErrorCode.NOT_MEMBER, "Join the meeting to use chat."
            )
        return meeting

    async def history(self, code: str, identity: Identity) -> list[ChatMessageResponse]:
        meeting = await self._meeting_for_member(code, identity)
        messages = await self.repo.list_recent(meeting.id, settings.CHAT_HISTORY_LIMIT)
        return [chat_response(m) for m in messages]

    async def send(self, code: str, identity: Identity, text: str) -> ChatMessageResponse:
        meeting = await self._meeting_for_member(code, identity)
        if meeting.ended_at is not None:
            raise app_error(status.HTTP_410_GONE, ErrorCode.ENDED, "This meeting has ended.")
        text = text.strip()
        if not text:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Message is empty.")
        await rate_limit(f"chat:{meeting.code}:{identity.id}", settings.CHAT_RATE_LIMIT_PER_10S, 10)

        sender_user_id = None
        if identity.is_user:
            user = await self.users.get_user_by_uuid(identity.id)
            sender_user_id = user.id if user else None
        message = await self.repo.create_message(
            meeting_id=meeting.id,
            sender_user_id=sender_user_id,
            sender_identity=identity.id,
            sender_name=identity.name,
            body=text,
        )
        response = chat_response(message)
        # Delivery is best effort: the message is stored, and clients also add their own
        # message from this response and reload history when they reconnect.
        try:
            await get_livekit().send_data(
                meeting.code, CHAT_TOPIC, response.model_dump(mode="json")
            )
        except Exception:
            logger.exception(f"Could not broadcast chat message in {meeting.code}")
        return response
