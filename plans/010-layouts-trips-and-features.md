# 010 — Saved trips, new navigation, two real layouts, four features

Decisions and reasons: `DESIGN.md`. Prototypes: `docs/design/prototypes/`
(`colours-and-fonts.html` is the latest). Colour values: `docs/design/palettes.md`.

Each step ships as its own PR and leaves the app usable.

| Step | What | Status |
|------|------|--------|
| 1 | Saved trips: `GET /api/journey`, bookmark on a connection, Trips tab | DONE, PR #40 |
| 2 | Tabs Now, Plan, Trips; Settings as an icon | DONE, PR #41 |
| 3 | Colours (family, Full/Muted; default Ocean 1974 Full) and both font pairs as a setting; remove Bahnsteig | DONE, PR #42 |
| 4 | Anzeiger and Netzplan as separate layouts | DONE, PR #43 |
| 5 | Minimum time to change; Home and Work; share as text, floating toolbar on the connection screen | DONE, PR #44 |
| 6 | Reminder to leave | DONE, branch `feat/leave-reminder` |

## Notes per step

1. The backend must be deployed before an app build that uses it. Until then the app
   shows the stored copy with a "no live data" note. The refresh is proven live
   for VBB, VBN, NAH.SH and, on the deployed backend, RMV (it cannot be reached from the
   development PC). EFA networks give no refresh token, so their trips stay as saved.
2. Settings moved to `app/settings.tsx` with the same URL, `/settings`. `/` and `/routes`
   keep their URLs too; only the labels change. Now shows the next saved trip on top.
3. The default layout is Netzplan, because it follows the system's light and dark as
   Bahnsteig did; a stored `bahnsteig` maps to it. The colours are in
   `lib/palettes.ts`, `test/palettes.test.ts` checks the contrast of all 18 sets.
4. Same data and behaviour, different components for the board, the
   connection list, the connection and the trips. They live in `components/anzeiger/` and
   `components/netzplan/`; what both show comes from `components/boardRowInfo.ts`,
   `journeyInfo.ts` and `journeyStepInfo.ts`. Netzplan's board groups services by line and
   direction (`lib/boardLines.ts`).
5. Minimum change time is `minChange` on `/api/journeys`, passed on as `transferTime` in
   hafas-client. Deploy the backend before the app build: an older backend ignores it. Home
   and Work are two stops in the settings store; `lib/places.ts` picks where to go. The
   shared text is `lib/shareText.ts`. The toolbar is `components/ConnectionToolbar.android.tsx`
   (`@expo/ui`), with a plain bar for iOS and web in `ConnectionToolbar.tsx`.
6. Needs `expo-notifications`, a native module, so it needs a new native build.
   It counts from the departure of the first train, with the delay last heard. The app has
   no push server: a delay found later moves the reminder only while the app is open.
   Setting a reminder saves the trip too, because the reminder belongs to it. Exact alarms
   on Android need a permission of their own: `modules/exact-alarms` and
   `THINGS_TO_KNOW.md`.
