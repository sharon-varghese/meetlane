# Meetlane

Browser-based video meetings: FastAPI + Next.js, with media routed by a self-hosted [LiveKit](https://livekit.io) SFU.

**Features:** instant or configured meetings, invite links and codes, guest join (no account), passcodes, waiting room, lock meeting, host controls (mute, mute all, remove and ban, lower hand, end for all), gallery view with pagination, screen sharing with a speaker layout, chat with history, raise hand, emoji reactions, active-speaker highlight, device switching mid-call, connection-quality and reconnect indicators.

## Architecture

```
Browser ──HTTPS──▶ nginx ──▶ Next.js (frontend/) ──/api/backend/*──▶ FastAPI (api/) ──▶ Postgres
   │                                                                      │ ├──▶ Redis (lobby, bans, rate limits)
   │                                                                      │ └──▶ LiveKit server API (tokens, mute/remove, chat fan-out)
   └──────────── WSS signaling + UDP/TCP media ────────────────────────▶ LiveKit SFU
```

- **FastAPI is the authority.** It mints a LiveKit token only after checking the passcode, lock, ban list and waiting room. Host actions run server-side through the LiveKit API, so clients never hold admin grants.
- **LiveKit carries the media.** Each participant uploads one stream (with simulcast) and the SFU forwards it, so meetings scale far beyond a peer-to-peer mesh.
- **Live settings** (title, lock, waiting room) are pushed to clients as LiveKit room metadata. **Chat** is stored in Postgres and broadcast on a LiveKit data topic. **Reactions and raised hands** are client-side (data channel and participant attributes).
- **Stateless API.** All shared state lives in Postgres and Redis, so you can run several API workers or replicas.
- **Auth.** Sessions are an HTTP-only cookie on the Next.js origin, which forwards it to the API. Guests get a short-lived guest token when they join.

## Project layout

```
api/            FastAPI (Python 3.12, uv)
  main.py
  src/app/      auth/ meeting/ room/ chat/ generic/   (routes.py / schema.py / service.py)
  src/core/     artifacts/ (settings, constants, @inject_db, interfaces), config/ (db, logging), lib/ (auth, livekit, lobby, redis), middleware/
  src/db/       alembic/ models/ repository/
  tests/
frontend/       Next.js 16 / React 19 / Tailwind 4
  src/app/      (portal)/dashboard, login, register, m/[code], api/backend/[...path], api/auth/*
  src/features/meeting/   pre-join, waiting room, live room (LiveKit React SDK)
deployment/     nginx vhosts, livekit.yaml
```

## Local development

Prerequisites: Docker, Python 3.12 + [uv](https://docs.astral.sh/uv/), Node 22.

```bash
docker compose --profile dev up -d        # Postgres :5433, Redis :6380, LiveKit :7880 (dev keys: devkey / secret)

cd api
cp .env.example .env
uv sync
make upgrade                              # run migrations
make run                                  # http://localhost:8000  (docs at /docs)

cd ../frontend
cp .env.example .env.local
npm install
npm run dev                               # http://localhost:3000
```

### Testing from a phone or another device on your Wi-Fi

Browsers only allow camera and microphone on `https://` (or `localhost`), so LAN mode puts an HTTPS proxy (Caddy) in front of the dev server and LiveKit:

1. Copy `.env.example` to `.env` in the repo root and set `LAN_IP` to your PC's LAN address (`ipconfig` → Wi-Fi IPv4).
2. `make lan` starts the infra plus the proxy on port 443. LiveKit now advertises `LAN_IP` for media.
3. Run the API and `npm run dev` as usual.
4. Open `https://<LAN_IP>` on the phone and accept the certificate warning (Advanced → Proceed). It is Caddy's local certificate, and you accept it once.

Signaling goes through the proxy at `/rtc`. Media goes straight to `LAN_IP` on 7881/tcp and 7882/udp, so the firewall must allow inbound traffic to Docker on those ports. Some guest or office Wi-Fi networks block device-to-device traffic, and then this won't work. `localhost:3000` keeps working on the PC. `make lan-down` stops the proxy; unset `LAN_IP` and run `make infra` to put LiveKit back on 127.0.0.1.

Tests: `cd api && make test`. Lint: `make lint` from the repo root.

## Production

1. On a Linux server with a public IP, point two DNS records at it: `meet.example.com` (app) and `livekit.example.com` (signaling).
2. Generate LiveKit keys (`docker run --rm livekit/livekit-server generate-keys`) and put them in `deployment/livekit.yaml` and `api/.env`.
3. Create `api/.env` from `api/.env.example`:
   - `ENVIRONMENT=production`
   - a random `SECRET_KEY` (at least 32 characters)
   - `DATABASE_URL=postgresql+asyncpg://zoom:<pw>@postgres:5432/zoom`
   - `REDIS_URL=redis://redis:6379/0`
   - `FRONTEND_URL=https://meet.example.com`
   - `COOKIE_SECURE=true`
   - `LIVEKIT_URL=http://host.docker.internal:7880`
   - `LIVEKIT_PUBLIC_URL=wss://livekit.example.com`

   Create `frontend/.env` with `API_BASE_URL=http://api:8000/` and `COOKIE_SECURE=true`. Set `POSTGRES_PASSWORD` in a root `.env` for compose.
4. Install `deployment/ui.conf` and `deployment/livekit.conf` into nginx, then run `certbot --nginx`.
5. Open the firewall: 80 and 443 (nginx), 7881/tcp, 3478/udp and 50000–60000/udp (LiveKit media and TURN).
6. Run `docker compose --profile prod up -d --build`. The API container applies migrations on start.

After that, pushes to `main` run CI (ruff, pytest, tsc, eslint) and deploy over SSH (`.github/workflows/deploy.yml`, which needs the `HOST`, `USERNAME` and `SSH_KEY` secrets).

### Scaling and operations

- **API:** set `WEB_CONCURRENCY` for more workers, or run more replicas behind a load balancer. No sticky sessions are needed.
- **Media:** one LiveKit node handles hundreds of participants, depending on CPU and bandwidth. For more, run a LiveKit cluster with Redis (see the LiveKit docs).
- **Health checks:** `GET /health` (liveness) and `GET /health/ready` (database and Redis).
- **Logs:** loguru writes to stdout and `api/logs/`, with a per-request `X-Request-ID`.
- **Not included yet:** recording (LiveKit Egress), breakout rooms, scheduling and calendar invites, email verification, password reset, and end-to-end encryption.
