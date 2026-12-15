"""Waiting room, membership and bans, kept in Redis so every API instance agrees.

lobby:{code}            hash  ticket -> LobbyTicket JSON
room:{code}:members     set   identity ids allowed to read/post chat
room:{code}:banned      set   identity ids removed by the host
"""

import json
import secrets
import time
from dataclasses import asdict, dataclass

from src.core.artifacts.constants.default import get_settings
from src.core.artifacts.constants.meeting import JoinStatus
from src.core.lib.auth import Identity
from src.core.lib.redis import get_redis

KEY_TTL_SECONDS = 60 * 60 * 24


def _lobby_key(code: str) -> str:
    return f"lobby:{code}"


def _members_key(code: str) -> str:
    return f"room:{code}:members"


def _banned_key(code: str) -> str:
    return f"room:{code}:banned"


@dataclass
class LobbyTicket:
    ticket: str
    identity_id: str
    name: str
    kind: str
    status: str
    requested_at: float
    seen_at: float


class Lobby:
    def __init__(self) -> None:
        self.redis = get_redis()
        self.settings = get_settings()

    # ----------------------------------------------------------------- tickets

    async def request(self, code: str, identity: Identity) -> LobbyTicket:
        # One live ticket per identity: re-requesting (e.g. page reload) reuses it.
        for existing in await self.all(code):
            if existing.identity_id == identity.id and existing.status == JoinStatus.WAITING:
                return await self.touch(code, existing)
        now = time.time()
        ticket = LobbyTicket(
            ticket=secrets.token_urlsafe(16),
            identity_id=identity.id,
            name=identity.name,
            kind=identity.kind.value,
            status=JoinStatus.WAITING.value,
            requested_at=now,
            seen_at=now,
        )
        await self._save(code, ticket)
        return ticket

    async def get(self, code: str, ticket_id: str) -> LobbyTicket | None:
        raw = await self.redis.hget(_lobby_key(code), ticket_id)
        return LobbyTicket(**json.loads(raw)) if raw else None

    async def touch(self, code: str, ticket: LobbyTicket) -> LobbyTicket:
        ticket.seen_at = time.time()
        await self._save(code, ticket)
        return ticket

    async def set_status(self, code: str, ticket_id: str, status: JoinStatus) -> LobbyTicket | None:
        ticket = await self.get(code, ticket_id)
        if ticket is None or ticket.status != JoinStatus.WAITING:
            return None
        ticket.status = status.value
        await self._save(code, ticket)
        return ticket

    async def remove(self, code: str, ticket_id: str) -> None:
        await self.redis.hdel(_lobby_key(code), ticket_id)

    async def all(self, code: str) -> list[LobbyTicket]:
        raw = await self.redis.hgetall(_lobby_key(code))
        return sorted(
            (LobbyTicket(**json.loads(v)) for v in raw.values()), key=lambda t: t.requested_at
        )

    async def waiting(self, code: str) -> list[LobbyTicket]:
        """Guests still waiting and still polling (closed tabs drop off)."""
        cutoff = time.time() - self.settings.LOBBY_STALE_SECONDS
        return [
            t
            for t in await self.all(code)
            if t.status == JoinStatus.WAITING and t.seen_at >= cutoff
        ]

    async def admit_all(self, code: str) -> int:
        count = 0
        for ticket in await self.all(code):
            if ticket.status == JoinStatus.WAITING:
                await self.set_status(code, ticket.ticket, JoinStatus.ADMITTED)
                count += 1
        return count

    async def _save(self, code: str, ticket: LobbyTicket) -> None:
        await self.redis.hset(_lobby_key(code), ticket.ticket, json.dumps(asdict(ticket)))
        await self.redis.expire(_lobby_key(code), KEY_TTL_SECONDS)

    # ----------------------------------------------------------------- members & bans

    async def add_member(self, code: str, identity_id: str) -> None:
        await self.redis.sadd(_members_key(code), identity_id)
        await self.redis.expire(_members_key(code), KEY_TTL_SECONDS)

    async def is_member(self, code: str, identity_id: str) -> bool:
        return bool(await self.redis.sismember(_members_key(code), identity_id))

    async def ban(self, code: str, identity_id: str) -> None:
        await self.redis.sadd(_banned_key(code), identity_id)
        await self.redis.expire(_banned_key(code), KEY_TTL_SECONDS)
        await self.redis.srem(_members_key(code), identity_id)

    async def is_banned(self, code: str, identity_id: str) -> bool:
        return bool(await self.redis.sismember(_banned_key(code), identity_id))

    async def clear(self, code: str) -> None:
        await self.redis.delete(_lobby_key(code), _members_key(code), _banned_key(code))
