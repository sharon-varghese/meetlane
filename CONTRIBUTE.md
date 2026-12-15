# Contributing

## Setup

See `Readme.md` → *Local development*. Copy `api/.env.example` to `api/.env` and `frontend/.env.example` to `frontend/.env.local`.

## API environment variables (`api/.env`)

| Variable | Default | Notes |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `production` enforces a strong `SECRET_KEY`, real LiveKit keys and a real Redis URL, and hides `/docs` |
| `DATABASE_URL` | `postgresql+asyncpg://zoom:zoom@localhost:5433/zoom` | must use the `asyncpg` driver |
| `REDIS_URL` | `redis://localhost:6380/0` | `memory://` is for tests only |
| `SECRET_KEY` | dev value | signs session JWTs; at least 32 random characters in production |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `720` | |
| `COOKIE_SECURE` | `false` | `true` behind HTTPS |
| `FRONTEND_URL` | `http://localhost:3000` | used to build `join_url` |
| `CORS_ORIGINS` | `http://localhost:3000` | comma-separated; only matters for direct browser→API calls |
| `LIVEKIT_URL` | `http://localhost:7880` | server API URL, as reached by the API |
| `LIVEKIT_PUBLIC_URL` | `ws://localhost:7880` | signaling URL, as reached by browsers (`wss://` in production) |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | `devkey` / `secret` | must match `livekit.yaml` |
| `MAX_PARTICIPANTS` | `100` | per room |
| `CHAT_HISTORY_LIMIT` | `200` | |
| `AUTH_RATE_LIMIT_PER_MINUTE` | `10` | per IP, per auth endpoint |
| `CHAT_RATE_LIMIT_PER_10S` | `20` | per person, per meeting |

## Frontend environment variables

| Variable | Notes |
| --- | --- |
| `API_BASE_URL` | where the Next.js server reaches the API (`http://api:8000/` in compose) |
| `COOKIE_SECURE` | `true` behind HTTPS |

## Before opening a PR

```bash
make lint && make test
```

Database changes: edit the models, run `make revision m="…"` in `api/`, review the generated migration, and commit it.
