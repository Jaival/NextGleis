# Handoff: plan 010 is built

Written 2026-12-26. Older notes: `docs/handoff/archive/`.

## Done

- Steps 1–5 are merged (PRs #40–#44) and released as 1.7.0.
- Step 6, the reminder to leave, branch `feat/leave-reminder`. The rules are in `lib/savedTrips.ts` (tested), the
  notifications in `lib/reminders.ts`, the sheet in `components/ReminderSheet.tsx`. `components/ReminderKeeper.tsx`
  moves reminders with the delay and opens the trip on a tap, whatever screen is on top.
- Roadmap 2.13 and 2.14 were already solved in PR #35.

## Next

1. Owner: review step 6. It adds two native modules (`expo-notifications`, `modules/exact-alarms`), so it needs a new
   native build, not an update over the air.
2. Owner: test it on a real phone, with the app closed and the phone locked for an hour or more. Battery savers of some
   makers hold alarms back; the emulator can't show that.
3. Owner: before the store release, update the privacy policy (proposed text is in the step 6 PR) and check what Play
   Console asks about the exact-alarm permission.

## Open decisions

- Exact alarms: the sheet offers the "Alarms & reminders" setting, because Android may otherwise ring up to an hour
  late. Without `modules/exact-alarms` and the warning in the sheet, reminders still work, but late.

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
- `adb shell dumpsys alarm` shows a reminder: `window=0` is exact, anything else may ring late.
- A merge to `main` that touches `backend/` deploys to production.
- The emulator gives no position until Google Location Accuracy is accepted. Take me home was tested with a fixed
  position in `lib/location.ts`, not committed.
- `@expo/ui/jetpack-compose` may only be imported in `.android.tsx` files in `components/`, never in `app/`.
- After a relaunch the dev launcher can stand in front of the app. Tap the server in its list, then open the link.
- Not tested yet: TalkBack and iOS.
- Still open outside plan 010: the owner-only "Batch H" list in `docs/handoff/archive/2026-12-25.md`.

## Read first

1. `docs/ROADMAP.md`
2. `DESIGN.md`
3. `THINGS_TO_KNOW.md`, "Reminder to leave"
