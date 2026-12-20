# Review guide

## Worst failure
A rider sees a wrong departure and misses a train: a cancelled or delayed service shown as on time, or an old board shown as current. Any bug that can cause this is Important, even a small one.
- `backend/lib/hafas/normalize.ts:74-82`: maps `cancelled` and `delay`. A missing `delay` means no realtime data and must stay undefined.
- `lib/delay.ts:29-37`: shows "on time" for any missing or non-positive delay.
- `backend/api/board/[evaNo].ts:50-53`: boards are cached 25 s in memory and 25 s on the CDN. The key must keep `stopId` and `when`.

## Rules
- Every claim about behavior needs a file and line that you read.
- If a bug is one case of a pattern (for example the same key mistake in `board`, `arrivals` and `journeys`), say so and list the other places.

## Risky paths
- `backend/**`: a push to `main` that touches it deploys to production (`.github/workflows/deploy-backend.yml`).
- `backend/api/*.ts`, `backend/types/`: old app versions stay installed, so response shapes may only grow (see `paged` in `backend/api/journeys.ts`).
- `backend/lib/cache.ts`, `cacheOnCdn` in `backend/lib/http.ts`: a cached error or wrong key reaches every user.
- `backend/lib/berlinTime.ts`: the API contract is Berlin wall-clock strings; check DST edges.
- `lib/api.ts`: a release build without `EXPO_PUBLIC_API_BASE_URL` fails every request.
- `app.json`, `eas.json`, `.github/workflows/`: release settings; tag, `package.json` and `app.json` versions must agree.

## Skip
Lockfiles, `Timetables-1.0.274.json`, and what CI checks (typecheck, tests, lint, Prettier, `expo install --check`, `bun audit`). Style is a nit: at most five.
