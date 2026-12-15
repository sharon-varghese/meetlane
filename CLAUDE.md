# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Overview

Meetlane is a video-meeting app. It has two deployable apps plus infra:

- `api/`: FastAPI (Python 3.12, `uv`), async SQLAlchemy + Alembic on PostgreSQL, Redis, LiveKit server SDK (`livekit-api`).
- `frontend/`: Next.js 16 / React 19 / Tailwind 4, LiveKit React SDK (`@livekit/components-react`, `livekit-client`).
- Infra via `docker-compose.yaml`. The `dev` profile runs Postgres, Redis and `livekit-dev`; the `prod` profile runs Postgres, Redis, host-networked `livekit`, the API and the frontend.

Subdirectory guidance: `frontend/CLAUDE.md` (which includes `frontend/AGENTS.md`).

## Commands

```bash
docker compose --profile dev up -d
# api/
uv sync && make upgrade && make run     # :8000
make test | make lint | make format
make revision m="add x"                 # alembic autogenerate (review the file!)
# frontend/
npm run dev                             # :3000
npx tsc --noEmit && npx eslint src
```

## API conventions

- One package per feature in `src/app/<feature>/` with `routes.py` (thin), `schema.py` (pydantic) and `service.py` (`IService` subclass, injected with `Depends(Service)`). Register routers in `src/app/__init__.py`.
- DB access only through `src/db/repository/*` classes (`IRepository`). Each method is decorated with `@inject_db()`, which opens an **async** session, commits and rolls back. Pass `session=` to share a transaction. Repositories that create rows `flush()` and `refresh()` before returning, because objects are used after the session closes.
- Models extend `src/db/models/base.py` (`id`, epoch `uuid`, timestamps, soft delete via `deleted_at`). Public ids are `uuid`, never `id`.
- Settings: `src/core/artifacts/constants/default.py` (UPPERCASE env vars). Production refuses insecure defaults.
- Errors the UI branches on use `app_error(status, ErrorCode.X, message)`, which returns `{"detail": {"code", "message"}}`.
- LiveKit: everything goes through `src/core/lib/livekit.py` (`get_livekit()`). Tests swap in `FakeLiveKit` (`tests/conftest.py`). Participant identity is `<identity id>.<random>`. Use `identity_id_of()` for authorization, never participant metadata (clients can edit their own metadata and attributes).
- Shared ephemeral state (waiting-room tickets, members, bans, rate limits) lives in Redis (`src/core/lib/lobby.py`, `redis.py`), never in process memory.

## Frontend conventions

See `frontend/CLAUDE.md`. Summary: browser → `/api/backend/*` proxy → API. The meeting UI is in `src/features/meeting/`. Data-channel topics are `chat` (published by the server only) and `reaction` (published by clients). The participant attribute `hand` holds a timestamp, or is empty when the hand is down.
