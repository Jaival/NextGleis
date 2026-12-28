# NextGleis — roadmap

What's left to build, in order. Each phase is meant to ship as one or more
small PRs. Operational setup (CI, EAS environments, store release) is
described in [DEVOPS.md](./DEVOPS.md).

Status: ☐ not started · ◐ in progress · ☑ done

---

## Phase 1 — First impression (now)

The first launch decides whether a new user keeps the app. Right now that
launch is an empty, English-only home screen, and the boards hide the two
things riders worry about most: disruptions and platform changes.

| # | Item | Status | Backend | App |
| --- | --- | --- | --- | --- |
| 1.1 | **Platform changes** — show when a departure leaves from a different platform than planned | ☑ | `normalize.ts`: send `plannedPlatform` alongside `platform` | `DepartureListItem`, `JourneyCard`: highlight the new platform, strike the old one |
| 1.2 | **Disruption notices** — warnings and status remarks on boards and journeys | ☑ | Turn `remarks` on, normalize warnings/status remarks, drop hints (bike/wheelchair notes) | Notice line under a departure; disruption list at the top of the board |
| 1.3 | **Nearby stops** — stops around the user with their distance | ☑ | New `GET /api/nearby?lat=&lon=`, asks the network that owns the area | `expo-location`, a "Nearby" section on Home |
| 1.4 | **Onboarding** — first-run screen: explain, offer location | ☑ | — | One screen, shown once, stored in settings |
| 1.5 | **German translation** — German UI by default on German devices, English otherwise | ☑ | — | `expo-localization`, string catalog, language setting |

Done when: a German user with no favorites opens the app, sees German text and
the stops around them, taps one and sees platform changes and disruptions.

Phase 1 still needs a pass on a real Android device (location permission
dialog, German strings fitting their layouts) before release. It needs a new
native build: `expo-location` and `expo-localization` are native modules.

## Phase 0 — Launch blockers (in parallel with Phase 1)

Not features, but needed before the first store release.

| # | Item | Status | Notes |
| --- | --- | --- | --- |
| 0.1 | Set `EXPO_PUBLIC_API_BASE_URL` in EAS and pin `environment` per build profile | ◐ | Profiles are pinned in `eas.json`; the variable itself still has to be set on the EAS account (`eas env:set`). Otherwise store builds can't reach the backend. DEVOPS.md §3 |
| 0.2 | CI on pull requests, and a tag-triggered release pipeline | ☑ | `.github/workflows/`, DEVOPS.md §8 |
| 0.3 | Backend unit tests for `normalize.ts`, `lines.ts`, `stopId.ts` | ☑ | `bun run test` in `backend/`; runs in CI |
| 0.4 | Crash reporting | ☑ | EAS Observe (`expo-observe`): JS and render errors, startup timings; opt-out in Settings. Native crashes and ANRs stay with Android vitals. Needs a new native build |
| 0.5 | Store listing: screenshots (DE + EN), feature graphic, data-safety form | ☐ | Data safety must mention location once 1.3 ships |
| 0.6 | Privacy policy: add location use | ☑ | Location is sent to the backend for a nearby search and not stored |

## Phase 2 — Fill the gaps in what's there

| # | Item | Notes |
| --- | --- | --- |
| 2.1 | **Route time** — depart at / arrive by, any day ☑ | `/api/journeys?when=&arrival=`; date/time picker on Routes |
| 2.2 | **Later / earlier connections** ☑ | hafas-client `laterThan` / `earlierThan` refs |
| 2.3 | **Later departures on a board** ☑ | `when` on `/api/board`; "Show later" at the end of the list |
| 2.4 | **Trip details** — tap a departure to see all its stops with live times ☑ | hafas-client `trip()`; new `/api/trip` and a trip screen |
| 2.5 | **Filter by direction** — hide "Tram 6 → X" but keep "Tram 6 → Y" ☑ | Extends `hiddenLines` on favorites; long-press a chip (spec §7.4) |
| 2.6 | **Deutschlandticket mode** — hide ICE/IC/EC/FlixTrain on boards and routes ☑ | Uses existing product classification; a setting |
| 2.9 | **Connection screen** — tap a connection to see each change, its platforms and time to change; tap a ride for all its stops ☑ | `app/journey.tsx`; legs carry `tripId` from `/api/journeys` |
| 2.10 | **Three tabs** — stop search moved into Home, Search tab removed; saved routes listed on an empty Routes screen ☑ | Routes is the planner; Home is boards |
| 2.11 | **New look** — one "Bahnsteig" layout (platform tile and countdown on every row, line bar on connections) and three skins: Bahnsteig, Anzeiger, Netzplan ◐ | Plan 009 phases 1–3, 5. Code done. Device check on the emulator: all five appearances, high contrast on five screens, German, 1.24×, 1.3×, 1.5× and 2.0× fonts, a 3-digit platform. Fixed in the matrix thread: the Netzplan placeholder at a large font, the Anzeiger board destination (two lines), the connection card time, trip rows at 2.0×. Gap run: high contrast on search results, Settings, onboarding and the Arrivals tab seen in all five appearances, Arrivals in Bahnsteig and Netzplan, onboarding at 1.5× and 2.0× in English and German, 50 screenshots. Phase 5 DONE on 2026-11-22: the owner accepted the matrix with these cells not seen: TalkBack; high contrast at a large font in English in Anzeiger and the dark skins, and on trip and Routes
| 2.12 | **Live route cards** — saved routes on Home show the next departure, its platform and a countdown (first three routes) ◐ | Plan 009 phase 4. One `/api/journeys` search per card per minute while Home is in view. Code done; seen on the emulator. The backend log showed 2 requests in 130 s with Home in view (one card) and none in 130 s with Settings open. A delayed ride on a card was seen (amber countdown, two cards at 1.5×); a cancelled first ride is skipped by design |
| 2.13 | **Saved route opens "leave now"** — opening a saved route from Home resets a picked time on Routes ☑ | Solved in PR #35. Seen on the emulator on 2026-12-26: a picked "Arrive by" went back to "Leave now" |
| 2.14 | **Spinner only on pull-down** — the Routes and connection screens show the pull-to-refresh spinner only when the rider pulls, not on every refetch ☑ | Solved in PR #35 (`lib/usePullToRefresh.ts`). Seen on the emulator on 2026-12-26 on Routes: no spinner when the screen comes back into view, one on a pull |
| 2.15 | **Saved trips** — keep one exact connection with its date, times and changes; listed by day in Trips, with live delays ◐ | Plan 010 step 1. `/api/journey` refreshes one connection. Seen on the emulator with a Berlin (VBB) trip: save, refresh, restart without a server, remove. RMV refresh checked on the live backend on 2026-12-25 |
| 2.16 | **Tabs Now, Plan, Trips** — Settings is an icon on each tab; Now shows the next saved trip on top ◐ | Plan 010 step 2. Seen on the emulator in English and German |
| 2.17 | **Colours and fonts** — three colour families (Ocean 1974, Blue display, Trains 1986) in Full or Muted, two font pairs (Station sign, Road sign); Bahnsteig removed ◐ | Plan 010 step 3. Contrast of all 18 colour sets is tested. Seen on the emulator: both layouts and font pairs, Ocean and Blue and Trains, muted, light and dark, German, high contrast on a board. Not every combination seen; iOS not seen |
| 2.18 | **Two layouts** — Anzeiger is rows on a departure board, Netzplan is lines with stops, on Now, the board, Plan, the connection and Trips ◐ | Plan 010 step 4. Seen on the emulator: all five screens in Anzeiger and light Netzplan; the board, the connection and Now in dark Netzplan. Not seen: a cancelled saved trip, a walk between rides, nearby stops, German, large fonts, TalkBack, iOS |
| 2.19 | **Change time, Home and Work, share as text, toolbar** — least time per change in Plan and Settings; Now shows the next connection home, or to work when at home; the connection screen has Save and Share in a toolbar ◐ | Plan 010 step 5. Seen on the emulator: the change time and Take me home in Anzeiger, the Settings cards and the toolbar in both layouts, German. Take me home was seen with a fixed test position, not a real GPS one. The toolbar was also seen at the largest text size. Not seen: iOS and web, TalkBack, the other screens with large fonts |
| 2.20 | **Reminder to leave** — a notification 5, 10, 15 or 30 minutes before the first train or at an own time; it moves with a delay while the app is open; a bell in Trips and on Now ◐ | Plan 010 step 6. Seen on the emulator: permission refused and allowed, exact alarms refused and allowed, rings with the app closed and open, a tap opens the trip from both, a delay moves it, removing it or the trip cancels it; both layouts, German, 360 dp with 2× text. The owner tested it on a real phone. Not seen: a reboot, iOS, TalkBack |
| 2.7 | **Share** a board or route as a link that opens the app | `nextgleis://` scheme exists; add web fallback page on the backend. Picked for later on 2026-12-26; the app needs a new native build if web links should open it |
| 2.8 | **Offline last-known board** — saved stations still show the last departures without a signal, with their age | Persist the React Query cache for favorites. Picked for later on 2026-12-26; app only, stored on the phone |
| 2.21 | **Travel via a stop** — a station the route must pass | `via` in hafas-client, so a new option on `/api/journeys` and a third stop in Plan. Picked for later on 2026-12-26 |
| 2.22 | **Collapsible Now** — Stations, Routes and Nearby close with a tap on the heading; the app remembers it ◐ | Plan 011 step 1, in 1.9.0. App only. Seen in a browser in both layouts, in German; the owner tested a build on a real phone. Not seen: iOS, TalkBack |
| 2.23 | **Sort order and limit on changes** — by departure, travel time or changes; any, at most 1 or direct only ◐ | Plan 011 step 2, in 1.9.0. New option on `/api/journeys`. Seen in a browser in both layouts, in German; the owner tested a build on a real phone. Not seen: iOS, TalkBack |
| 2.24 | **Help with a missed change** — a button finds the next connection from the change station, also for a cancelled, tight or missed train; the new trip can replace the saved one ◐ | Plan 011 step 3, in 1.9.0. Rides carry their stop ids from the backend. Seen in a browser in both layouts, in German; the owner tested a build on a real phone. Not seen: iOS, TalkBack, large text on the new buttons |
| 2.25 | **Follow a trip** — next stop, stops until you get off and changes, in the app and in a live notification on Android; off by default ☐ | Plan 011 steps 4–5, for 1.10.0. No push server; needs a new native build |

2.1–2.6 need a new native build: the Routes time picker uses
`@react-native-community/datetimepicker`, a native module. The web build has
no picker, so Routes there always searches from now.

## Phase 3 — Retention

| # | Item | Notes |
| --- | --- | --- |
| 3.1 | **Delay alerts** for saved routes at chosen times | Push notifications + a scheduled backend job; needs a small store of push tokens — the first server-side user data, so privacy policy and data safety change |
| 3.2 | **Arrival boards** ☑ | hafas-client `arrivals()`; toggle on the board |
| 3.3 | **Coverage for Baden-Württemberg and Bavaria** ◐ | Stop search and departure boards now come from EFA for Stuttgart (VVS), Karlsruhe (KVV), Munich (MVV) and Nürnberg (VGN) — see THINGS_TO_KNOW.md. Still open: arrivals, nearby, trip planning, trip details and disruption notices on EFA boards; the rest of both states (Freiburg, Ulm, Augsburg, …) still has no local-transit source |
| 3.4 | **Home-screen widget** | Deprioritized for now; kept as a later item on 2026-12-26. The next departure without opening the app; needs a new native build |
| 3.5 | Android Auto / Wear OS next-departure tile | After the widget |

---

## Implementation notes for Phase 1

- **Contract changes are additive.** New optional fields (`plannedPlatform`,
  `remarks`) only — older app versions ignore them. The backend ships first.
- **Remarks are noisy.** HAFAS returns many `hint` remarks ("bicycles
  allowed", "wheelchair accessible"). Only `warning` and `status` remarks are
  shown, deduplicated, and board-wide warnings are shown once at the top
  rather than on every row.
- **Nearby picks the right network.** The owning network for the coordinates
  (`ownerOf`) is asked first, so local buses and trams come back; a fallback
  network covers areas nobody owns.
- **Location is optional.** Everything works without permission. The app asks
  only from the onboarding screen or when the user taps "Use my location", and
  never in the background.
- **Translation covers everything at once.** Strings added by 1.1–1.4 go
  straight into the catalog.
