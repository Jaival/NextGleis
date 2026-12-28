# Handoff: plan 011, steps 1–3 are out as 1.9.0

Written 2026-12-28. Older notes: `docs/handoff/archive/`.

## Done

- 1.8.0: the reminder to leave (PR #46), with the privacy policy covering it (PR #53).
- 1.9.0: collapsible sections on Now (PR #49), sort order and a limit on changes in Plan (PR #50), help with a missed or
  cancelled train (PR #52). The owner tested a build of all three on a real phone.
- The backend sends `originId`, `destinationId` and `skippedStop` on each leg, and `/api/journeys` takes `maxChanges`.

## Next

1. Plan 011 step 4, following a trip inside the app, for 1.10.0. Wait for the owner's "build". Start with the pure
   functions in `lib/` for the state (before, riding, changing, arrived), because step 5 uses them too.
2. Plan 011 step 5, the live notification. First the spike on a real phone; then 1.10.0-beta.1 (`docs/DEVOPS.md`,
   "Versioning").
3. Owner: before the store release, check what Play Console asks about the exact-alarm permission.

## Open decisions

- PR #45 ticks roadmap 2.13 and 2.14, which PR #35 solved. The owner decides whether to merge it.
- iOS: on saving through the reminder sheet, "Replace the old trip?" may not appear, because one modal opens while the
  other closes. Both trips stay saved. Fix it before the first iOS build: open `ReplaceTripSheet` from the `onDismiss`
  of the reminder sheet's modal.

## Gotchas

- EAS free plan: 15 Android builds a month, a release uses 2. 3 were left on 2026-12-28; the count resets on
  2027-01-01. `eas account:usage jaival --json --non-interactive` shows it.
- `lib/rebooking.ts` decides where a new search is offered. During a change `currentRideIndex` is already the next ride,
  so an offer for the change itself stands on that ride.
- VBB, NAH.SH and VBN name the platform as the stop of a leg. `legStopId` in `backend/lib/hafas/normalize.ts` sends the
  station instead, because a search from a platform adds walks.
- To go back to the tabs with a new search use `router.dismissTo('/routes', …)`; a push puts a second set of tabs on top.
- Web: the reminder does not exist there. The tabs react to `mousedown`, not `click()`. With `CI=1` the server does not
  watch files, so restart it after a change.
- The trip screen (`app/trip/[id].tsx`) has one layout for both designs. So have the summary and the progress bar at the
  top of `app/journey.tsx`.
- Emulator: run `bun run start` in `backend/` (port 3000), then start Metro with
  `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000`. It gives no position until Google Location Accuracy is accepted.
- `adb shell dumpsys alarm` shows a reminder: `window=0` is exact, anything else may ring late.
- A merge to `main` that touches `backend/` deploys to production.
- Not tested yet: TalkBack, iOS, a reboot with a reminder set, large text on the buttons for a missed train.
- More gotchas on the designs: `docs/handoff/archive/2026-12-28.md`. The owner-only "Batch H" list:
  `docs/handoff/archive/2026-12-25.md`.

## Read first

1. `plans/011-follow-sort-and-collapse.md`, steps 4 and 5
2. `THINGS_TO_KNOW.md`, "Reminder to leave"
3. `lib/journeySteps.ts` and `lib/rebooking.ts`
4. `components/ReminderKeeper.tsx`
5. `AGENTS.md`, "Versions and releases"
