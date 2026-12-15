import secrets

from fastapi import status
from loguru import logger

from src.app.meeting.service import MeetingService, is_host, room_metadata
from src.core.artifacts.constants.default import get_settings
from src.core.artifacts.constants.meeting import ATTR_HAND, ErrorCode, JoinStatus
from src.core.artifacts.interface.service import IService
from src.core.lib.auth import Identity
from src.core.lib.errors import app_error
from src.core.lib.livekit import get_livekit, identity_id_of, make_participant_identity
from src.core.lib.lobby import Lobby
from src.db.models import Meeting
from src.db.repository import MeetingRepository

from .schema import ActionResponse, JoinResponse, LiveKitConnection, RoomInfo, WaitingGuest

settings = get_settings()


def _room_info(meeting: Meeting) -> RoomInfo:
    return RoomInfo(code=meeting.code, title=meeting.title, host_id=meeting.host.uuid)


def _ensure_open(meeting: Meeting) -> None:
    if meeting.ended_at is not None:
        raise app_error(status.HTTP_410_GONE, ErrorCode.ENDED, "This meeting has ended.")


class RoomService(IService):
    service_name = "RoomService"

    def describe(self) -> str:
        return (
            "Admits people into a meeting's LiveKit room (passcode, lock, bans, waiting room) "
            "and carries out the host's moderation actions."
        )

    def __init__(self) -> None:
        self.meetings = MeetingService()
        self.repo = MeetingRepository()
        self.lobby = Lobby()
        self.livekit = get_livekit()

    # ----------------------------------------------------------------- joining

    async def join(self, code: str, identity: Identity, passcode: str | None) -> JoinResponse:
        meeting = await self.meetings.get_meeting(code)
        _ensure_open(meeting)
        host = is_host(meeting, identity)
        if not host:
            if await self.lobby.is_banned(meeting.code, identity.id):
                raise app_error(
                    status.HTTP_403_FORBIDDEN,
                    ErrorCode.REMOVED,
                    "You were removed from this meeting.",
                )
            if meeting.passcode and not secrets.compare_digest(
                (passcode or "").encode(), meeting.passcode.encode()
            ):
                raise app_error(
                    status.HTTP_403_FORBIDDEN,
                    ErrorCode.BAD_PASSCODE,
                    "The meeting passcode is incorrect.",
                )
            if meeting.is_locked:
                raise app_error(
                    status.HTTP_423_LOCKED, ErrorCode.LOCKED, "The host has locked this meeting."
                )
            # People already admitted once (e.g. rejoining after a dropped connection) skip the lobby.
            if meeting.waiting_room and not await self.lobby.is_member(meeting.code, identity.id):
                ticket = await self.lobby.request(meeting.code, identity)
                return JoinResponse(
                    status=JoinStatus.WAITING, room=_room_info(meeting), ticket=ticket.ticket
                )
        return await self._admit(meeting, identity, host)

    async def poll(self, code: str, ticket_id: str, identity: Identity) -> JoinResponse:
        meeting = await self.meetings.get_meeting(code)
        _ensure_open(meeting)
        ticket = await self.lobby.get(meeting.code, ticket_id)
        if ticket is None or ticket.identity_id != identity.id:
            raise app_error(
                status.HTTP_404_NOT_FOUND,
                ErrorCode.NOT_FOUND,
                "Your place in the waiting room has expired.",
            )
        if ticket.status == JoinStatus.WAITING:
            await self.lobby.touch(meeting.code, ticket)
            return JoinResponse(
                status=JoinStatus.WAITING, room=_room_info(meeting), ticket=ticket.ticket
            )
        await self.lobby.remove(meeting.code, ticket.ticket)
        if ticket.status == JoinStatus.DENIED or await self.lobby.is_banned(
            meeting.code, identity.id
        ):
            return JoinResponse(status=JoinStatus.DENIED, room=_room_info(meeting))
        return await self._admit(meeting, identity, host=False)

    async def cancel(self, code: str, ticket_id: str, identity: Identity) -> None:
        meeting = await self.meetings.get_meeting(code)
        ticket = await self.lobby.get(meeting.code, ticket_id)
        if ticket is not None and ticket.identity_id == identity.id:
            await self.lobby.remove(meeting.code, ticket.ticket)

    async def _admit(self, meeting: Meeting, identity: Identity, host: bool) -> JoinResponse:
        if host and meeting.started_at is None:
            await self.repo.mark_started(meeting.id)
            meeting = await self.meetings.get_meeting(meeting.code)
        try:
            await self.livekit.ensure_room(meeting.code, room_metadata(meeting))
        except Exception:
            logger.exception(f"LiveKit unavailable while admitting to {meeting.code}")
            raise app_error(
                status.HTTP_503_SERVICE_UNAVAILABLE,
                ErrorCode.MEDIA_SERVER,
                "The media server is unavailable. Please try again shortly.",
            ) from None
        await self.lobby.add_member(meeting.code, identity.id)
        participant_identity = make_participant_identity(identity)
        token = self.livekit.create_join_token(meeting.code, participant_identity, identity.name)
        return JoinResponse(
            status=JoinStatus.ADMITTED,
            is_host=host,
            room=_room_info(meeting),
            connection=LiveKitConnection(
                server_url=settings.LIVEKIT_PUBLIC_URL,
                token=token,
                participant_identity=participant_identity,
            ),
        )

    # ----------------------------------------------------------------- waiting room (host)

    async def waiting_list(self, code: str, identity: Identity) -> list[WaitingGuest]:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        return [
            WaitingGuest(ticket=t.ticket, name=t.name, kind=t.kind, requested_at=t.requested_at)
            for t in await self.lobby.waiting(meeting.code)
        ]

    async def decide(
        self, code: str, ticket_id: str, identity: Identity, admit: bool
    ) -> ActionResponse:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        result = await self.lobby.set_status(
            meeting.code, ticket_id, JoinStatus.ADMITTED if admit else JoinStatus.DENIED
        )
        if result is None:
            raise app_error(
                status.HTTP_404_NOT_FOUND, ErrorCode.NOT_FOUND, "That person is no longer waiting."
            )
        return ActionResponse(affected=1)

    async def admit_all(self, code: str, identity: Identity) -> ActionResponse:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        return ActionResponse(affected=await self.lobby.admit_all(meeting.code))

    # ----------------------------------------------------------------- moderation (host)

    async def remove_participant(
        self, code: str, participant_identity: str, identity: Identity
    ) -> ActionResponse:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        target = identity_id_of(participant_identity)
        if target == meeting.host.uuid:
            raise app_error(
                status.HTTP_400_BAD_REQUEST, ErrorCode.NOT_HOST, "The host cannot be removed."
            )
        await self.lobby.ban(meeting.code, target)
        await self.livekit.remove_participant(meeting.code, participant_identity)
        logger.info(f"{target} removed from {meeting.code}")
        return ActionResponse(affected=1)

    async def mute_participant(
        self, code: str, participant_identity: str, identity: Identity
    ) -> ActionResponse:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        participant = await self.livekit.get_participant(meeting.code, participant_identity)
        if participant is None:
            raise app_error(
                status.HTTP_404_NOT_FOUND, ErrorCode.NOT_FOUND, "That participant has left."
            )
        return ActionResponse(
            affected=await self.livekit.mute_microphone(meeting.code, participant)
        )

    async def mute_all(self, code: str, identity: Identity) -> ActionResponse:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        muted = 0
        for participant in await self.livekit.list_participants(meeting.code):
            if identity_id_of(participant.identity) != meeting.host.uuid:
                muted += await self.livekit.mute_microphone(meeting.code, participant)
        return ActionResponse(affected=muted)

    async def lower_hand(
        self, code: str, participant_identity: str, identity: Identity
    ) -> ActionResponse:
        meeting = await self.meetings.get_hosted_meeting(code, identity)
        await self.livekit.set_attributes(meeting.code, participant_identity, {ATTR_HAND: ""})
        return ActionResponse(affected=1)
