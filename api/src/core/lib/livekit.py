"""Thin gateway over the LiveKit server API.

The API is the only party holding LiveKit credentials: it mints join tokens
after checking passcodes / bans / the waiting room, and performs host actions
(remove, mute, end) server-side so clients never get admin grants.

Participant identities are "<identity id>.<random>": unique per browser tab,
and the account/guest id can always be recovered from them. Unlike metadata,
a participant cannot change its own identity, so authorization uses it.
"""

import json
import secrets
from datetime import timedelta
from typing import Any

from livekit import api
from loguru import logger

from src.core.artifacts.constants.default import get_settings
from src.core.lib.auth import Identity


def make_participant_identity(identity: Identity) -> str:
    return f"{identity.id}.{secrets.token_hex(4)}"


def identity_id_of(participant_identity: str) -> str:
    return participant_identity.rsplit(".", 1)[0]


class LiveKitGateway:
    def __init__(self) -> None:
        self.settings = get_settings()
        self._api: api.LiveKitAPI | None = None

    @property
    def client(self) -> api.LiveKitAPI:
        # Created lazily: LiveKitAPI opens an aiohttp session bound to the running loop.
        if self._api is None:
            self._api = api.LiveKitAPI(
                self.settings.LIVEKIT_URL,
                self.settings.LIVEKIT_API_KEY,
                self.settings.LIVEKIT_API_SECRET,
            )
        return self._api

    async def aclose(self) -> None:
        if self._api is not None:
            await self._api.aclose()
            self._api = None

    # ----------------------------------------------------------------- tokens

    def create_join_token(self, room: str, participant_identity: str, name: str) -> str:
        grants = api.VideoGrants(
            room_join=True,
            room=room,
            can_publish=True,
            can_subscribe=True,
            can_publish_data=True,  # reactions
            can_update_own_metadata=True,  # raise hand via participant attributes
        )
        return (
            api.AccessToken(self.settings.LIVEKIT_API_KEY, self.settings.LIVEKIT_API_SECRET)
            .with_identity(participant_identity)
            .with_name(name)
            .with_grants(grants)
            .with_ttl(timedelta(minutes=self.settings.LIVEKIT_TOKEN_TTL_MINUTES))
            .to_jwt()
        )

    # ----------------------------------------------------------------- rooms

    async def ensure_room(self, room: str, metadata: dict[str, Any]) -> None:
        # CreateRoom returns the existing room if it is already running.
        await self.client.room.create_room(
            api.CreateRoomRequest(
                name=room,
                empty_timeout=self.settings.ROOM_EMPTY_TIMEOUT_SECONDS,
                max_participants=self.settings.MAX_PARTICIPANTS,
                metadata=json.dumps(metadata),
            )
        )

    async def update_room_metadata(self, room: str, metadata: dict[str, Any]) -> None:
        try:
            await self.client.room.update_room_metadata(
                api.UpdateRoomMetadataRequest(room=room, metadata=json.dumps(metadata))
            )
        except api.TwirpError as exc:
            if exc.code != api.TwirpErrorCode.NOT_FOUND:  # room not running yet: nothing to update
                raise

    async def delete_room(self, room: str) -> None:
        try:
            await self.client.room.delete_room(api.DeleteRoomRequest(room=room))
        except api.TwirpError as exc:
            if exc.code != api.TwirpErrorCode.NOT_FOUND:
                raise

    async def list_participants(self, room: str) -> list[api.ParticipantInfo]:
        try:
            res = await self.client.room.list_participants(api.ListParticipantsRequest(room=room))
        except api.TwirpError as exc:
            if exc.code == api.TwirpErrorCode.NOT_FOUND:
                return []
            raise
        return list(res.participants)

    async def get_participant(
        self, room: str, participant_identity: str
    ) -> api.ParticipantInfo | None:
        try:
            return await self.client.room.get_participant(
                api.RoomParticipantIdentity(room=room, identity=participant_identity)
            )
        except api.TwirpError as exc:
            if exc.code == api.TwirpErrorCode.NOT_FOUND:
                return None
            raise

    # ----------------------------------------------------------------- host actions

    async def remove_participant(self, room: str, participant_identity: str) -> None:
        try:
            await self.client.room.remove_participant(
                api.RoomParticipantIdentity(room=room, identity=participant_identity)
            )
        except api.TwirpError as exc:
            if exc.code != api.TwirpErrorCode.NOT_FOUND:
                raise

    async def mute_microphone(self, room: str, participant: api.ParticipantInfo) -> int:
        muted = 0
        for track in participant.tracks:
            if track.source == api.TrackSource.MICROPHONE and not track.muted:
                await self.client.room.mute_published_track(
                    api.MuteRoomTrackRequest(
                        room=room, identity=participant.identity, track_sid=track.sid, muted=True
                    )
                )
                muted += 1
        return muted

    async def set_attributes(
        self, room: str, participant_identity: str, attributes: dict[str, str]
    ) -> None:
        await self.client.room.update_participant(
            api.UpdateParticipantRequest(
                room=room, identity=participant_identity, attributes=attributes
            )
        )

    async def send_data(self, room: str, topic: str, payload: dict[str, Any]) -> None:
        try:
            await self.client.room.send_data(
                api.SendDataRequest(
                    room=room,
                    data=json.dumps(payload).encode(),
                    kind=api.DataPacket.Kind.RELIABLE,
                    topic=topic,
                )
            )
        except api.TwirpError as exc:
            if exc.code != api.TwirpErrorCode.NOT_FOUND:
                raise
            logger.debug(f"send_data skipped: room {room} is not running")


_gateway: LiveKitGateway | None = None


def get_livekit() -> LiveKitGateway:
    global _gateway
    if _gateway is None:
        _gateway = LiveKitGateway()
    return _gateway


def set_livekit(gateway: LiveKitGateway | None) -> None:
    """Swap the gateway (tests use an in-memory fake)."""
    global _gateway
    _gateway = gateway


async def close_livekit() -> None:
    if _gateway is not None:
        await _gateway.aclose()
