from enum import StrEnum


class IdentityKind(StrEnum):
    USER = "user"
    GUEST = "guest"


class JoinStatus(StrEnum):
    ADMITTED = "admitted"
    WAITING = "waiting"
    DENIED = "denied"


class ErrorCode(StrEnum):
    NOT_FOUND = "not_found"
    ENDED = "ended"
    REMOVED = "removed"
    BAD_PASSCODE = "bad_passcode"
    LOCKED = "locked"
    NOT_HOST = "not_host"
    NOT_MEMBER = "not_member"
    RATE_LIMITED = "rate_limited"
    MEDIA_SERVER = "media_server_unavailable"


# LiveKit data-channel topics. The server publishes "chat"; clients publish "reaction".
CHAT_TOPIC = "chat"
REACTION_TOPIC = "reaction"

# Participant attribute keys (set by the client for itself, or by the host via the API).
ATTR_HAND = "hand"

# Meeting codes look like "abc-defg-hij". No "l": easy to confuse with "1"/"I".
MEETING_CODE_ALPHABET = "abcdefghijkmnopqrstuvwxyz"
