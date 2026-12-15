from typing import Literal

from pydantic import BaseModel, Field


class JoinRequest(BaseModel):
    passcode: str | None = Field(default=None, max_length=32)


class LiveKitConnection(BaseModel):
    server_url: str
    token: str
    participant_identity: str


class RoomInfo(BaseModel):
    code: str
    title: str
    host_id: str


class JoinResponse(BaseModel):
    """`admitted` carries LiveKit credentials; `waiting` carries a ticket to poll."""

    status: Literal["admitted", "waiting", "denied"]
    is_host: bool = False
    room: RoomInfo
    ticket: str | None = None
    connection: LiveKitConnection | None = None


class WaitingGuest(BaseModel):
    ticket: str
    name: str
    kind: Literal["user", "guest"]
    requested_at: float


class ActionResponse(BaseModel):
    ok: bool = True
    affected: int = 0
