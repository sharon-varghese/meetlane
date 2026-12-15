from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

PASSCODE_PATTERN = r"^[A-Za-z0-9]{4,32}$"


class MeetingCreateRequest(BaseModel):
    title: str = Field(default="", max_length=200)
    passcode: str | None = Field(default=None, pattern=PASSCODE_PATTERN)
    waiting_room: bool = False


class MeetingUpdateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    # Empty string removes the passcode.
    passcode: str | None = Field(default=None, pattern=r"^([A-Za-z0-9]{4,32})?$")
    waiting_room: bool | None = None
    is_locked: bool | None = None


class MeetingResponse(BaseModel):
    """Full meeting details, only returned to the host."""

    model_config = ConfigDict(from_attributes=True)

    code: str
    title: str
    passcode: str | None
    waiting_room: bool
    is_locked: bool
    created_at: datetime
    started_at: datetime | None
    ended_at: datetime | None
    join_url: str


class MeetingPublicResponse(BaseModel):
    """What anyone with the link may see before joining."""

    code: str
    title: str
    host_name: str
    requires_passcode: bool
    waiting_room: bool
    ended: bool
