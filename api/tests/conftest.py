import os
import pathlib
import tempfile

_tmp = pathlib.Path(tempfile.mkdtemp(prefix="meetlane-tests-"))
DB_PATH = _tmp / "test.db"

os.environ.update(
    ENVIRONMENT="test",
    DATABASE_URL=f"sqlite+aiosqlite:///{DB_PATH.as_posix()}",
    REDIS_URL="memory://",
    AUTO_CREATE_TABLES="true",
    SECRET_KEY="test-secret-" + "x" * 32,
    AUTH_RATE_LIMIT_PER_MINUTE="1000",
    LOG_LEVEL="WARNING",
    LIVEKIT_API_KEY="test-key",
    LIVEKIT_API_SECRET="test-livekit-secret-" + "y" * 32,
)

from dataclasses import dataclass, field  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from livekit import api  # noqa: E402

from src.core.lib.livekit import LiveKitGateway, set_livekit  # noqa: E402


@dataclass
class FakeLiveKit(LiveKitGateway):
    """Records calls instead of talking to a LiveKit server."""

    rooms: dict = field(default_factory=dict)
    participants: dict = field(default_factory=dict)  # room -> {identity: ParticipantInfo}
    calls: list = field(default_factory=list)

    def __post_init__(self) -> None:
        super().__init__()

    async def ensure_room(self, room, metadata):
        self.calls.append(("ensure_room", room))
        self.rooms.setdefault(room, metadata)

    async def update_room_metadata(self, room, metadata):
        self.calls.append(("update_room_metadata", room, metadata))
        if room in self.rooms:
            self.rooms[room] = metadata

    async def delete_room(self, room):
        self.calls.append(("delete_room", room))
        self.rooms.pop(room, None)

    async def list_participants(self, room):
        return list(self.participants.get(room, {}).values())

    async def get_participant(self, room, participant_identity):
        return self.participants.get(room, {}).get(participant_identity)

    async def remove_participant(self, room, participant_identity):
        self.calls.append(("remove_participant", room, participant_identity))
        self.participants.get(room, {}).pop(participant_identity, None)

    async def mute_microphone(self, room, participant):
        n = sum(
            1 for t in participant.tracks if t.source == api.TrackSource.MICROPHONE and not t.muted
        )
        self.calls.append(("mute", room, participant.identity))
        return n

    async def set_attributes(self, room, participant_identity, attributes):
        self.calls.append(("set_attributes", room, participant_identity, attributes))

    async def send_data(self, room, topic, payload):
        self.calls.append(("send_data", room, topic, payload))

    def add_participant(self, room: str, identity: str, with_mic: bool = True):
        tracks = (
            [api.TrackInfo(sid=f"TR_{identity}", source=api.TrackSource.MICROPHONE)]
            if with_mic
            else []
        )
        self.participants.setdefault(room, {})[identity] = api.ParticipantInfo(
            identity=identity, tracks=tracks
        )


@pytest.fixture
def livekit():
    fake = FakeLiveKit()
    set_livekit(fake)
    yield fake
    set_livekit(None)


@pytest.fixture
def client(livekit):
    from main import app

    if DB_PATH.exists():
        DB_PATH.unlink()
    with TestClient(app) as c:
        yield c


# ----------------------------------------------------------------- helpers
# Each helper returns a fresh client session (cookie jar) for one person.


def new_session(client: TestClient) -> TestClient:
    return TestClient(client.app)


def register(client: TestClient, email: str = "host@example.com", name: str = "Host") -> TestClient:
    s = new_session(client)
    res = s.post(
        "/auth/register", json={"email": email, "password": "password123", "display_name": name}
    )
    assert res.status_code == 201, res.text
    return s


def guest(client: TestClient, name: str = "Guest") -> TestClient:
    s = new_session(client)
    res = s.post("/auth/guest", json={"display_name": name})
    assert res.status_code == 200, res.text
    return s


def create_meeting(session: TestClient, **body) -> dict:
    res = session.post("/meetings", json=body)
    assert res.status_code == 201, res.text
    return res.json()
