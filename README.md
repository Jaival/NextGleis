# NextGleis

A departure board app for buses, trams and trains in Germany. Search for a
stop, see its live departures, hide the lines you don't care about, and pin
your regular stops to the home screen.

> The departure board for *your* stop, with only *your* lines showing.

Built with Expo (React Native) and TypeScript. Android is the main target; iOS
and web also run. Free, without ads or accounts. Get the Android `.apk` from the
[latest release](https://github.com/Jaival/NextGleis/releases/latest).

## Screenshots

The app has two designs, and you choose one in Settings.

| | Departure board | Plan | Connection |
| --- | --- | --- | --- |
| **Netzplan**: lines and stops, like a printed network map | <img src="docs/screenshots/netzplan-board.png" width="220" alt="Netzplan departure board for Berlin Alexanderplatz: each line drawn with its next departures as stops"> | <img src="docs/screenshots/netzplan-plan.png" width="220" alt="Netzplan route search from Berlin Alexanderplatz to Schloss Charlottenburg with five connections"> | <img src="docs/screenshots/netzplan-connection.png" width="220" alt="Netzplan connection with one change, its platforms and the time to change"> |
| **Anzeiger**: rows on a board, like the display in a station hall | <img src="docs/screenshots/anzeiger-board.png" width="220" alt="Anzeiger departure board for Berlin Alexanderplatz: rows with time, line, destination and platform"> | <img src="docs/screenshots/anzeiger-plan.png" width="220" alt="Anzeiger route search from Berlin Alexanderplatz to Schloss Charlottenburg with a list of connections"> | <img src="docs/screenshots/anzeiger-connection.png" width="220" alt="Anzeiger connection with one change, its platforms and the time to change"> |

## Features

- **Stop search** across Germany, with nearby stops based on your location
- **Live departure and arrival boards** with delays, cancellations, platform
  changes and disruption notices
- **Line and direction filters**: tap a line chip to hide it, long-press to
  hide single directions
- **Favorites**: save stops and routes, reorder them, open them in one tap; close
  the sections of Now you do not need
- **Saved trips**: keep one exact connection with its date, times, platforms and
  changes, and see its delays before you leave
- **Route search** from A to B, depart at / arrive by, with earlier and later
  connections
- **Sort and limit connections**: put the shortest trip or the fewest changes
  first, or show only direct connections or those with at most 1 change
- **Time to change trains**: show only connections that give you at least the
  time you need at every change
- **Home and Work**: set both stops, and Now shows the next connection home from
  the stop nearest to you, or to work when you are at home
- **Reminder to leave**: 5 to 30 minutes before the first train, or at a time
  you pick; it follows a delay while the app is open
- **Share a connection** as text
- **Connection details**: tap a connection to see where to change, the platforms
  and the time to change
- **Missed or cancelled train**: search on from where your connection breaks, and
  replace the saved trip with the new one
- **Trip details**: tap a departure to see every stop it serves, with live times
- **Deutschlandticket mode**: hides ICE, IC/EC, night trains and FlixTrain
- **Two designs** (Anzeiger, Netzplan) with light, dark and high-contrast modes
  (Anzeiger is dark only), three colour families in full or muted colours, and two
  font pairs; board and connection rows show the platform and the minutes to go
- German and English UI

## How it works

```
┌────────────────────┐  JSON   ┌──────────────────────┐        ┌───────────────────────┐
│  App (Expo, RN)    │ ──────▶ │  Backend proxy       │ ─────▶ │  HAFAS networks       │
│  app/ lib/         │         │  backend/api/*.ts    │        │  (RMV, VBB, NAH.SH …) │
│  components/       │         │  Vercel / plain Node │ ─────▶ │  EFA (VVS, KVV, MVV,  │
└────────────────────┘         └──────────────────────┘        │  VGN), DB Timetables  │
                                                               └───────────────────────┘
```

The app never talks to the transport networks directly. It calls a small
backend in [`backend/`](backend/), which:

- queries the public journey planners of German transport networks, mostly via
  [hafas-client](https://github.com/public-transport/hafas-client), plus four
  EFA servers for Stuttgart, Karlsruhe, Munich and Nürnberg
- merges and normalizes their responses into one JSON format
- caches results so the networks see far fewer requests than users make
- keeps credentials and the user agent off the device

## Tech stack

| Part | Uses |
| --- | --- |
| App | Expo SDK 57, React Native 0.86, React 19, Expo Router (file-based, typed routes), React Compiler |
| State and data | TanStack Query (server data), Zustand + AsyncStorage (favorites, settings) |
| UI | Reanimated, Gesture Handler, expo-haptics |
| Backend | Node serverless functions (deployed on Vercel), hafas-client, fast-xml-parser |
| Builds | EAS Build (cloud) or Gradle (local) |
| CI/CD | GitHub Actions: checks on every PR, tag-triggered releases |

## Project structure

```
app/            Screens (Expo Router): tabs (Now, Plan, Trips), board/[evaNo], trip/[id],
                journey, place, settings, onboarding
components/     Reusable UI components; anzeiger/ and netzplan/ hold each design's own
lib/            API client, stores, theme, i18n, hooks, helpers
types/          Shared app types
modules/        Local native modules (exact alarms on Android)
test/           Unit tests for lib/
assets/         Icons and splash images
plugins/        Expo config plugins (Windows path-length fix)
scripts/        Android emulator and local APK build helpers
backend/        API proxy: api/ routes, lib/ (hafas, efa, cache, …), tests
docs/           DevOps guide, Expo deployment guide, roadmap, research, screenshots
plans/          Implementation plans and their status
```

## Getting started

### What you need

- **Bun 1.4 or later** (package manager for both packages, and the backend's
  runtime, locally and on Vercel)
- **Node.js 22.18 or later** (Expo, Metro and the app's unit tests run on Node)
- **Android Studio** with an Android SDK and an emulator (AVD), and **JDK 17**,
  for running the app on Android locally
- Optional: `npm i -g eas-cli` and an [Expo account](https://expo.dev/signup)
  for cloud builds

You don't need any API keys to run the project. The backend works with its
defaults.

### 1. Start the backend

```sh
cd backend
cp .env.example .env   # optional, defaults work
bun install
bun run start              # serves the API on http://localhost:3000
```

### 2. Start the app

In a second terminal, from the repo root:

```sh
cp .env.example .env
bun install
bun run android:emu    # Windows: boots an emulator, builds and runs the app
```

On macOS or Linux, start an emulator yourself and run `bun run android`
(or `bun run ios` on a Mac with Xcode).

The first run compiles the native app and takes a while. After that, Metro
hot-reloads your JavaScript changes.

> **Expo Go won't work.** The project uses native modules and config plugins
> that Expo Go can't load, so it runs in its own development build
> (`expo-dev-client`). Rebuild with `bun run android` whenever you add a native
> dependency or change `app.json`.

### Running on a phone without Android Studio

Build a development client in the cloud and install the `.apk` on your phone:

```sh
eas build -p android --profile development
```

Then run `bun run start` and open the project from the dev client. Point
`EXPO_PUBLIC_API_BASE_URL` in `.env` at an address your phone can reach (your
PC's LAN IP or a deployed backend), not `localhost`.

## Environment variables

| Variable | File | Needed? | What it does |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | `.env` | Recommended | Backend URL the app calls. Defaults to `http://10.0.2.2:3000` on Android, `http://localhost:3000` elsewhere. |
| `HAFAS_USER_AGENT` | `backend/.env` | Optional | User agent sent to the networks. Must include a URL or contact address; VBB rejects a bare name. |
| `DB_CLIENT_ID`, `DB_API_KEY` | `backend/.env` | Optional | DB Timetables API credentials, only used as a fallback for stops saved in old app versions. |
| `DB_API_BASE_URL` | `backend/.env` | Optional | Only if DB moves its API again. |

Anything prefixed `EXPO_PUBLIC_` is baked into the app bundle and readable by
anyone who installs the app. Never put a secret there. Cloud builds on EAS
don't see your local `.env`; set the variable with `eas env:set` (see
[DEVOPS.md §3](docs/DEVOPS.md#3-environments-and-configuration)).

## Scripts

App (repo root):

| Command | Does |
| --- | --- |
| `bun run start` | Start Metro for the dev client |
| `bun run android` / `bun run ios` | Build and run the native app |
| `bun run android:emu` | Windows: boot an emulator, forward ports, build and run |
| `bun run web` | Run in the browser |
| `bun run test` | Unit tests for the app's pure helpers in `lib/` (Node's test runner, no extra dependency) |
| `bun run typecheck` | TypeScript check |
| `bun run lint` / `bun run lint:fix` | ESLint |
| `bun run format` / `bun run format:check` | Prettier |
| `bun run build:apk:gradle` | Build a release APK locally with Gradle |
| `bun run build:apk:eas-local` | Build a release APK locally with EAS |

Backend (`backend/`):

| Command | Does |
| --- | --- |
| `bun run start` | Local dev server on port 3000, restarts on file changes |
| `bun run start:vercel` | Run with the real `vercel dev` (needs the Vercel CLI) |
| `bun run test` | Unit tests (`bun test`, written against `node:test`) |
| `bun run typecheck` | TypeScript check |

## Releasing

The backend deploys itself: every push to `main` that touches `backend/` is
checked, deployed to Vercel and smoke-tested.

To release the app, run **Actions → Cut release** on GitHub and pick
patch/minor/major, or from a terminal:

```sh
gh workflow run cut-release.yml -f bump=minor
```

That checks `main`, bumps `package.json` and `app.json`, tags the commit and
starts the release. GitHub Actions then runs the checks, deploys and smoke-tests the backend,
builds the Android `.aab` and `.apk` on EAS, optionally submits to the Google
Play internal track, and creates a GitHub Release with both files attached.
Setup and secrets are described in [DEVOPS.md §8](docs/DEVOPS.md#8-cicd-github-actions).

## Things to know

- **Coverage has gaps.** Most of Germany has full bus, tram and train data.
  Outside the Stuttgart, Karlsruhe, Munich and Nürnberg areas, Baden-Württemberg
  and most of Bavaria only show trains.
- **The data feeds are used without formal permission.** They're the networks'
  public journey planners. Any network could start blocking requests, as DB did
  with its own planner in 2026. If one fails, the others keep working.
- **Trip details and routes are HAFAS only.** EFA departures (southern metro
  areas) can't be tapped for trip details.
- **All times are Berlin time**, whatever time zone the phone is in.
- **Windows path length:** native builds can fail with
  `ninja: error: manifest 'build.ninja' still dirty`. `plugins/withShortCxxPath.js`
  handles this; if it still happens, enable Git and Windows long paths or clone
  to a shorter path.
- **Long routes are slow upstream** (up to ~10 s). The app waits up to 30 s for
  routes and 10 s for everything else.

Details on all of these are in [THINGS_TO_KNOW.md](THINGS_TO_KNOW.md).

## Further reading

- [THINGS_TO_KNOW.md](THINGS_TO_KNOW.md): data sources, networks, caching, caveats
- [DESIGN.md](DESIGN.md): layouts, colours, fonts and the decisions behind them
- [docs/DEVOPS.md](docs/DEVOPS.md): environments, builds, CI/CD, releases, runbook
- [docs/EXPO_DEPLOYMENT_GUIDE.md](docs/EXPO_DEPLOYMENT_GUIDE.md): general guide to shipping Expo apps
- [docs/ROADMAP.md](docs/ROADMAP.md): what's done and what's next
- [PRODUCT_SPEC.md](PRODUCT_SPEC.md): the original product spec

## Data sources and attribution

Timetable data comes from the public journey planners of German transport
networks (RMV, NVV, VBB, VBN, VOS, VSN, NAH.SH, INSA, VMT, RSAG, AVV,
Saarfahrplan, S-Bahn München, INVG, VVS, KVV, MVV, VGN) and, as a fallback, the
Deutsche Bahn Timetables API (Deutsche Bahn AG / DB InfraGO AG, CC BY 4.0).

## License

The code is under the [MIT License](LICENSE). Timetable data is not covered by
it: it stays under the terms of each source listed above.
