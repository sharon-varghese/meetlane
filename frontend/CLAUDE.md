@AGENTS.md

## Frontend conventions

- Next.js 16 App Router + React 19 + Tailwind 4. Read `node_modules/next/dist/docs/` before using a Next API you haven't checked (`params` is a Promise, `cookies()` is async, `middleware` is now `src/proxy.ts`).
- The browser never talks to FastAPI directly. `apiRequest("meetings")` in `src/services/api-service.ts` goes through `src/app/api/backend/[...path]/route.ts`, which attaches the HTTP-only `access_token` cookie. Login/register/guest go through `src/app/api/auth/*` so the token is stored as a cookie and never exposed to JS.
- Meeting UI lives in `src/features/meeting/`. Media goes browser ↔ LiveKit using the token from `POST meetings/{code}/join`; everything else (chat, waiting room, host actions) goes through the API.
- The React-compiler lint rules are on: don't call state setters synchronously in effects (do async work inside the effect, or adjust state during render).
