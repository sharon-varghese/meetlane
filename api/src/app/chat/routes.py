from fastapi import APIRouter, Depends, status

from src.core.lib.auth import CurrentIdentity

from .schema import ChatMessageResponse, ChatSendRequest
from .service import ChatService

router = APIRouter(prefix="/meetings/{code}/messages", tags=["chat"])


@router.get("", response_model=list[ChatMessageResponse])
async def chat_history(
    code: str, identity: CurrentIdentity, service: ChatService = Depends(ChatService)
):
    """Recent chat, oldest first. Only for people who have been admitted to the meeting."""
    return await service.history(code, identity)


@router.post("", response_model=ChatMessageResponse, status_code=status.HTTP_201_CREATED)
async def send_chat(
    code: str,
    body: ChatSendRequest,
    identity: CurrentIdentity,
    service: ChatService = Depends(ChatService),
):
    """Stores the message and broadcasts it to the room on the "chat" data topic."""
    return await service.send(code, identity, body.text)
