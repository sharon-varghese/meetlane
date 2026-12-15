from fastapi import HTTPException

from src.core.artifacts.constants.meeting import ErrorCode


def app_error(status_code: int, code: ErrorCode, message: str) -> HTTPException:
    """HTTPException whose detail carries a machine-readable code the UI can branch on."""
    return HTTPException(status_code=status_code, detail={"code": code.value, "message": message})
