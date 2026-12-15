from fastapi import APIRouter, Depends, Response, status

from src.core.lib.auth import CurrentUser

from .schema import (
    MeetingCreateRequest,
    MeetingPublicResponse,
    MeetingResponse,
    MeetingUpdateRequest,
)
from .service import MeetingService

router = APIRouter(prefix="/meetings", tags=["meetings"])


@router.post("", response_model=MeetingResponse, status_code=status.HTTP_201_CREATED)
async def create_meeting(
    body: MeetingCreateRequest,
    identity: CurrentUser,
    service: MeetingService = Depends(MeetingService),
):
    return await service.create(identity, body)


@router.get("", response_model=list[MeetingResponse])
async def list_my_meetings(
    identity: CurrentUser, service: MeetingService = Depends(MeetingService)
):
    """Meetings hosted by the signed-in user, newest first."""
    return await service.list_mine(identity)


@router.get("/{code}", response_model=MeetingPublicResponse)
async def get_meeting(code: str, service: MeetingService = Depends(MeetingService)):
    """Public pre-join info: title, host, whether a passcode is needed."""
    return await service.public_info(code)


@router.get("/{code}/details", response_model=MeetingResponse)
async def get_meeting_details(
    code: str, identity: CurrentUser, service: MeetingService = Depends(MeetingService)
):
    return await service.details(code, identity)


@router.patch("/{code}", response_model=MeetingResponse)
async def update_meeting(
    code: str,
    body: MeetingUpdateRequest,
    identity: CurrentUser,
    service: MeetingService = Depends(MeetingService),
):
    """Host only. Lock/unlock, toggle the waiting room, change title or passcode."""
    return await service.update(code, identity, body)


@router.post("/{code}/end", response_model=MeetingResponse)
async def end_meeting(
    code: str, identity: CurrentUser, service: MeetingService = Depends(MeetingService)
):
    """Host only. Disconnects everyone; the meeting cannot be rejoined."""
    return await service.end(code, identity)


@router.delete("/{code}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_meeting(
    code: str, identity: CurrentUser, service: MeetingService = Depends(MeetingService)
):
    await service.delete(code, identity)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
