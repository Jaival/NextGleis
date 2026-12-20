---
name: verify
description: Prove a NextGleis change works by running it from a fresh clone, headless, with test data only. Use after any change to the Expo app (app/, components/, lib/) or the backend (backend/), before you call it done or open a PR.
---

# Verify a change

Goal: show evidence that the changed part works, and that one bad input fails the right way. Do not say "done" without output or a screenshot.

## Rules

- Work in a fresh clone, never in the user's checkout. Do not read or write `.env` files in it except the copy in step 3.
- Use no real secrets. The backend runs without `DB_CLIENT_ID` and `DB_API_KEY` (they only enable a fallback, `backend/lib/env.ts`).
- Never deploy and never cut a release. Do not run `vercel`, `eas`, `npm version`, `gh workflow run`, or push to `main`. A push to `main` that touches `backend/` deploys to production (`.github/workflows/deploy-backend.yml`).
- Bun version is pinned in `package.json` (`packageManager`). Use Bun, not npm, to install.

## Setup

1. `git clone <repo-url> ng-verify && cd ng-verify && git checkout <branch under test>`
2. `bun install --frozen-lockfile` (repo root), then `cd backend && bun install --frozen-lockfile`
3. `cp .env.example .env` (one line: `EXPO_PUBLIC_API_BASE_URL=http://localhost:3000`)

## Static checks (same as CI, `.github/workflows/ci.yml`)

Root: `bun run typecheck`, `bun run test`, `bun run lint`, `bun run format:check`, `npx expo install --check`.
In `backend/`: `bun run typecheck`, `bun run test`, `bun audit --prod --audit-level=high`.
Run only the side you changed, then both before the final report. A failure here blocks the change.

## Run the backend (when backend/ changed, or the app needs data)

1. In `backend/`, start in the background: `bun run start` (serves on `http://localhost:3000`; set `PORT=3001` to change). Wait for the log line `NextGleis backend on http://localhost:3000`.
2. Exercise the changed endpoint with `curl -s -i`. Routes are in `backend/api/`: `stations`, `nearby`, `board/<id>`, `arrivals/<id>`, `journeys`, `trip`.
3. Known good inputs (same as the CI smoke test): `/api/stations?query=Alexanderplatz` returns a non-empty array; `/api/board/rmv:3000010` returns an array.
4. One input that must fail: `/api/nearby?lat=abc&lon=8` returns 400; `/api/journeys?from=x` returns 400; `/api/board/rmv:3000010?when=nope` returns 400.
5. Show the status line and the first lines of the body for the good and the bad call.

The endpoints call live public transport servers (HAFAS, EFA). This needs internet but no secrets. If the network is blocked or a server is down, say so and rely on `bun run test`, which uses no network. A 504 with "Upstream network did not answer" comes from the live server: retry, or try another stop id. Empty boards at night are not a bug.

## Run the app (when app/, components/ or lib/ changed)

1. With the backend running, start web headless: `CI=1 bunx expo start --web --port 8081` in the background.
2. `curl -s -o /dev/null -w "%{http_code}" http://localhost:8081` should print 200. Open the URL in a browser tool and take a screenshot of the changed screen.
3. Without a browser, build instead: `bunx expo export --platform web --output-dir ../ng-web-out`. It must finish with no error.
4. Do the failing input in the UI too: for example search for `zzzzzz` and check the empty state, or stop the backend and check the error state.
5. Stop the background processes at the end.

Web is the closest check, not the same as the phone. These need a device or emulator, so mark them "not verified" and give the web result as the nearest check: location permission and nearby stops, haptics, native gestures, bottom sheets. For an emulator pass follow `AGENTS.md` (Device QA, `device_open`). Release builds need EAS secrets: do not run them.

## Report

For each change: what you ran, the output or screenshot path, the failing-input result, and a list of what you could not verify and why.
