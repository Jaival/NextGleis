# 011 — Collapsible Now, sort and limit, missed changes, follow a trip

Decided with the owner on 2026-12-26. Build nothing before the owner says "build".
Version rules: `AGENTS.md`, "Versions and releases".

Each step ships as its own PR and leaves the app usable.

| Step | What | Release | Status |
|------|------|---------|--------|
| 1 | Collapsible sections on Now | 1.9.0 | IN REVIEW (#49; seen in a browser, not on a phone; merge after 1.8.0) |
| 2 | Sort order and a limit on changes in Plan | 1.9.0 | IN REVIEW (#50, stacked on #49; seen in a browser, not on a phone; merge after 1.8.0; the merge deploys the backend) |
| 3 | Help with a missed change | 1.9.0 | IN REVIEW (#52, stacked on #50; seen in a browser, not on a phone; the merge deploys the backend) |
| 4 | Follow a trip inside the app, with the setting | 1.10.0 | TODO |
| 5 | The live notification on Android | 1.10.0-beta.1, then 1.10.0 | TODO |

Plan 010 step 6 (PR #46) ships first, as 1.8.0, after the owner's test on a real phone. Steps 4 and 5
build on it.

## 1. Collapsible sections on Now

- Stations, Routes and Nearby collapse. The next trip and "Take me home" always stay open.
- A tap on the heading closes or opens the section. The heading is a button for screen readers with
  its expanded state, and at least 48 dp high.
- A closed section shows its name, and Stations and Routes also their count.
- The state survives a restart. It goes into `AppSettings`: the type, the defaults and the check in
  `lib/storage.ts`, and both lists in `lib/settingsStore.ts`.
- A closed section renders no children, so closed Routes run no searches (up to three a minute).
- Read the comment in `components/HomeSection.tsx` on `collapsable={false}` first: a height change
  above the cards starts their layout animation.

## 2. Sort order and a limit on changes

- Plan has three option buttons: **Time**, **Changes**, **Sort**. "Changes" opens one sheet with the
  limit (Any, At most 1, Direct only) and the least change time.
- Sort orders: Departure (default, as today), Shortest travel time, Fewest changes. Shortest means the
  least time on the way (`durationMinutes`), not the earliest arrival. On a tie, the earlier departure
  is first. Cancelled connections go last in the two new orders.
- The sort order only reorders what is loaded. It is a pure function in `lib/` with tests, and is
  remembered in the settings.
- The limit is a new search. `maxChanges` on `/api/journeys` becomes `transfers` in hafas-client. Like
  `minChange` it goes into every page request, the backend cache key, the query key and the
  parameters of `app/journey.tsx`. An older backend ignores it, so deploy the backend first.
- Not checked: whether every network keeps to `transfers`. Try it live, and also drop connections over
  the limit in `useJourneys`, as Deutschlandticket mode does.
- The limit is not remembered. It goes back to Any when the rider clears the search or opens a saved
  route. The route cards on Now ignore both.
- In the two new orders, "Earlier" and "Later" both stand under the list, and new results move into
  their sorted place. Cards show no day today, so a sorted list that spans two days needs one.
- The empty message names the limit when one is set.

## 3. Help with a missed change

- A change with status `missed` (`lib/journeySteps.ts`) gets a button, in both layouts, that opens
  Plan with a new search: from the stop where the rider arrives, to the final destination, from the
  live arrival time there.
- The rider picks a connection. When it is saved, the app asks "Replace the old trip?". Replacing also
  removes the old trip's reminder.
- `JourneyLeg` has no stop ids today. The backend adds optional ids for both ends in `toLeg`
  (`backend/lib/hafas/normalize.ts`). Without them (older saved trips) there is no button.
- `/routes` takes no time as a parameter today; it needs one.
- Decided by the owner on 2026-12-26: a cancelled train gets the button too, and there is an option for
  a train the rider missed. Both search from the stop where that train leaves, not from where the
  rider arrives. This includes the first train of a trip.
- hafas-client marks a ride as cancelled when the train skips either the stop where the rider gets on
  or the one where they get off (`parse/journey-leg.js`), so "cancelled" can mean a train that runs.
  Such a train shows "Does not stop at X" and gets the same button.
- A tight change (2 minutes or less) gets a quiet "Show the next option".
- Some networks name the platform as the stop of a leg. A search from a platform adds a walk to every
  train at another one, so the ids are those of the station.

## 4. Follow a trip inside the app

- Setting "Follow trips", off by default. While it is off nothing of this shows.
- A "Follow" button under the times on the connection screen, from 30 minutes before the first train
  (live time) until the arrival. The toolbar has no room for a fourth label at 360 dp. Following
  never starts by itself, and it saves the trip, as a reminder does.
- The reminder to leave gets a "Follow" action, when the setting is on and the reminder rings inside
  those 30 minutes. It opens the app and starts following.
- One trip at a time. Following a second one asks whether to replace the first.
- Whole connections only. A single train from a board would need the rider's stop first; later.
- Progress comes from the timetable with live delays, never from the phone's location. Stops come from
  `/api/trip` for the current ride, the connection from `/api/journey`. Without live data it says
  "planned times".
- On the train: line, next stop with its live time, stops until the rider gets off, a progress bar. At
  a change: next line, platform, minutes left.
- It ends 5 minutes after the live arrival, or when the rider stops it.
- For a rider who did not get off in time: a new search from the next stop of the train. Moved here from
  step 3, because it needs the stops of the current ride.
- The state (before, riding, changing, arrived) and the alerts of step 5 are pure functions in `lib/`
  with tests. Step 5 uses the same ones.

## 5. The live notification on Android

Android only. On iPhone following works while the app is open: a Live Activity of a closed app needs
push, and the app has no push server.

- A foreground service, started while the app is open, asks for new times about once a minute and
  updates one ongoing notification with the content of step 4 and a "Stop following" button. It also
  shows on the lock screen; the owner accepted that. No push server and no stored user data.
- Four moments make a sound, once each. All other updates are silent:
  1. about 2 minutes before the rider's stop;
  2. the platform of the next train changes;
  3. a change will probably be missed;
  4. a train on the trip is cancelled.
- The setting asks for the notification permission when it is turned on.
- It needs a new native build.

**Spike first**, on a real phone, locked, for an hour or more. Go on only when it holds:

- Where the requests run. Try a headless JS task first, since it can use the code of step 4; React
  Native may pause timers in the background. Kotlin in a local module (like `modules/exact-alarms`)
  is the other way, at the price of the same rules written twice.
- The service type. `dataSync` needs no runtime permission but may run for 6 hours in 24; at the limit
  the notification asks the rider to open the app. `specialUse` is the other choice and is reviewed by
  Google. Not `location`: we do not read it.
- Whether battery savers of phone makers stop it.
- Whether it can be a Live Update (Android 16, `POST_PROMOTED_NOTIFICATIONS`). Google's list of uses
  names navigation and rideshare, not public transport. A normal ongoing notification is enough.

Before Google Play gets it: declare the service type in Play Console, with a video; read the privacy
policy and `docs/DATA_SAFETY.md` again.

Sources, read 2026-12-26:
[service types](https://developer.android.com/develop/background-work/services/fgs/service-types),
[time limits](https://developer.android.com/develop/background-work/services/fgs/timeout),
[Live Updates](https://developer.android.com/develop/ui/views/notifications/live-update),
[Play declaration](https://support.google.com/googleplay/android-developer/answer/13392821),
[expo-widgets](https://docs.expo.dev/versions/v57.0.0/sdk/widgets/).

## Later, not in this plan

Roadmap 2.7 (share as a link), 2.8 (offline board), 2.21 (travel via a stop), 3.4 (widget), and
following a single train from a board.
