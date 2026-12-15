from datetime import datetime

from pydantic import BaseModel, Field


class ChatSendRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)


class ChatMessageResponse(BaseModel):
    id: str
    sender_identity: str
    sender_name: str
    text: str
    created_at: datetime
