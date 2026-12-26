# Handoff: plan 010, step 6 (reminder to leave)

Written 2026-12-26. Older notes: `docs/handoff/archive/`.

## Done

- Step 1, saved trips: PR #40.
- Step 2, tabs Now, Plan, Trips, with Settings as an icon: PR #41.
- Step 3, colours and font pairs, Bahnsteig removed: PR #42.
- Step 4, two layouts: PR #43. Each screen picks its components by `theme.skin` from
  `components/anzeiger/` or `components/netzplan/`; the texts and labels both show are in `components/*Info.ts`.
- Step 5, branch `feat/connection-tools`, one commit per slice: least change time (`minChange`), Home and Work
  (`lib/places.ts`, `components/TakeMeThere.tsx`), share as text (`lib/shareText.ts`), toolbar on the connection
  screen (`components/ConnectionToolbar*.tsx`).

## Next

1. Merge `feat/connection-tools`, if that is not done yet. It changes `backend/`, so the merge deploys to
   production. Do it before an app build that has the change time.
2. Build step 6 of `plans/010-layouts-trips-and-features.md` on a new branch from `main`: the reminder to leave.
   It needs `expo-notifications`, so it needs a new native build.

## Open decisions

None block step 6. All choices are recorded in `DESIGN.md` and plan 010.

## Gotchas

- Mockup: `docs/design/prototypes/colours-and-fonts.html`. `const A` renders Anzeiger, `const B` renders Netzplan;
  their CSS is under `.a` and `.b`. It is the newest one; `two-layouts.html` has older colours.
- The trip screen (`app/trip/[id].tsx`) still has one layout for both designs. So have the summary and the progress
  bar at the top of `app/journey.tsx`.
- Boards are in planned order, so a late service can stand above an earlier one. Netzplan picks each line's next
  service by realtime (`nextOnLine`).
- Berlin platforms such as "Pos. 4" read "Pl. Pos. 4" in Netzplan.
- Reanimated styles stuck after fast theme changes in `SegmentedControl`, so it uses a CSS transition now.
  `app/board/[evaNo].tsx` still uses `useAnimatedStyle`.
- Emulator: run `bun run start` in `backend/` (port 3000), then start Metro with
  `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000`. Without it the app does not reach the local backend.
  A theme change needs up to 3 seconds before a screenshot in the dev build.
- A merge to `main` that touches `backend/` deploys to production.
- The emulator gives no position until Google Location Accuracy is accepted. Take me home was tested with a fixed
  position in `lib/location.ts`, not committed.
- `@expo/ui/jetpack-compose` may only be imported in `.android.tsx` files in `components/`, never in `app/`.
- After a relaunch the dev launcher can stand in front of the app. Tap the server in its list, then open the link.
- Not tested yet: TalkBack, iOS, and large system fonts with the new font pairs.
- Still open outside plan 010: roadmap 2.13 and 2.14, and the owner-only "Batch H" list in
  `docs/handoff/archive/2026-12-25.md`.

## Read first

1. `plans/010-layouts-trips-and-features.md`
2. `DESIGN.md`
3. `docs/design/prototypes/colours-and-fonts.html` (the `A` and `B` renderers)
4. `components/ConnectionToolbar.android.tsx` and `app/journey.tsx`
5. `lib/savedTripsStore.ts` and `lib/savedTrips.ts`, for the departure to count from
