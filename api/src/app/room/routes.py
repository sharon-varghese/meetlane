from fastapi import APIRouter, Depends, Response, status

from src.core.lib.auth import CurrentIdentity, CurrentUser

from .schema import ActionResponse, JoinRequest, JoinResponse, WaitingGuest
from .service import RoomService

router = APIRouter(prefix="/meetings/{code}", tags=["room"])


# ----------------------------------------------------------------- joining


@router.post("/join", response_model=JoinResponse)
async def join_meeting(
    code: str,
    body: JoinRequest,
    identity: CurrentIdentity,
    service: RoomService = Depends(RoomService),
):
    """Returns LiveKit credentials, or a waiting-room ticket to poll if the host must admit you."""
    return await service.join(code, identity, body.passcode)


@router.get("/lobby/{ticket}", response_model=JoinResponse)
async def poll_lobby(
    code: str, ticket: str, identity: CurrentIdentity, service: RoomService = Depends(RoomService)
):
    """Poll every few seconds while waiting; stops listing you to the host if you stop polling."""
    return await service.poll(code, ticket, identity)


@router.delete("/lobby/{ticket}", status_code=status.HTTP_204_NO_CONTENT)
async def leave_lobby(
    code: str, ticket: str, identity: CurrentIdentity, service: RoomService = Depends(RoomService)
):
    await service.cancel(code, ticket, identity)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ----------------------------------------------------------------- waiting room (host)


@router.get("/lobby", response_model=list[WaitingGuest])
async def list_waiting(
    code: str, identity: CurrentUser, service: RoomService = Depends(RoomService)
):
    return await service.waiting_list(code, identity)


@router.post("/lobby/admit-all", response_model=ActionResponse)
async def admit_all(code: str, identity: CurrentUser, service: RoomService = Depends(RoomService)):
    return await service.admit_all(code, identity)


@router.post("/lobby/{ticket}/admit", response_model=ActionResponse)
async def admit(
    code: str, ticket: str, identity: CurrentUser, service: RoomService = Depends(RoomService)
):
    return await service.decide(code, ticket, identity, admit=True)


@router.post("/lobby/{ticket}/deny", response_model=ActionResponse)
async def deny(
    code: str, ticket: str, identity: CurrentUser, service: RoomService = Depends(RoomService)
):
    return await service.decide(code, ticket, identity, admit=False)


# ----------------------------------------------------------------- moderation (host)


@router.post("/participants/{participant_identity}/remove", response_model=ActionResponse)
async def remove_participant(
    code: str,
    participant_identity: str,
    identity: CurrentUser,
    service: RoomService = Depends(RoomService),
):
    """Disconnects the participant and bars that account/guest from rejoining."""
    return await service.remove_participant(code, participant_identity, identity)


@router.post("/participants/{participant_identity}/mute", response_model=ActionResponse)
async def mute_participant(
    code: str,
    participant_identity: str,
    identity: CurrentUser,
    service: RoomService = Depends(RoomService),
):
    return await service.mute_participant(code, participant_identity, identity)


@router.post("/participants/{participant_identity}/lower-hand", response_model=ActionResponse)
async def lower_hand(
    code: str,
    participant_identity: str,
    identity: CurrentUser,
    service: RoomService = Depends(RoomService),
):
    return await service.lower_hand(code, participant_identity, identity)


@router.post("/mute-all", response_model=ActionResponse)
async def mute_all(code: str, identity: CurrentUser, service: RoomService = Depends(RoomService)):
    return await service.mute_all(code, identity)
