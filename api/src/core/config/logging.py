import sys
from pathlib import Path

from loguru import logger

from src.core.artifacts.constants.default import get_settings


def setup_logging() -> None:
    """Setup Loguru with console and rotating file handlers."""
    settings = get_settings()
    project_root = Path(__file__).parent.parent.parent.parent
    logs_dir = project_root / "logs"
    logs_dir.mkdir(exist_ok=True)

    logger.remove()

    def add_request_id(record):
        if "request_id" not in record["extra"]:
            record["extra"]["request_id"] = "no-id"
        return True

    logger.add(
        sys.stdout,
        format="<level>{level: <8}</level> | <cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan>"
        " - <level>{message}</level> | <level>EXTRA:</level> {extra}",
        filter=add_request_id,
        level=settings.LOG_LEVEL,
    )
    if settings.ENVIRONMENT != "test":
        logger.add(
            logs_dir / "app_{time:YYYY-MM-DD}.log",
            format="{time:YYYY-MM-DD HH:mm:ss} | {level: <8} | {name}:{function}:{line} - {message}"
            " | EXTRA: {extra}",
            filter=add_request_id,
            rotation="1 day",
            retention="7 days",
            level=settings.LOG_LEVEL,
        )
    logger.info("📝 Logging ready!")
