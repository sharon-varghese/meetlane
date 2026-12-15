from fastapi import APIRouter

from .auth.routes import router as auth_router
from .chat.routes import router as chat_router
from .generic.routes import router as generic_router
from .meeting.routes import router as meeting_router
from .room.routes import router as room_router

router = APIRouter()

router.include_router(generic_router)
router.include_router(auth_router)
router.include_router(meeting_router)
router.include_router(room_router)
router.include_router(chat_router)
