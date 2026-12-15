# Meetlane API

FastAPI service for accounts, meetings, the waiting room, host controls and chat. Media runs on LiveKit. See the root `Readme.md` and `CLAUDE.md`.

```bash
uv sync
cp .env.example .env
make upgrade   # migrations
make run       # http://localhost:8000/docs
make test
```
