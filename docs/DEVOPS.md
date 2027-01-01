# NextGleis — DevOps guide

How NextGleis is built, configured, tested, released and kept running, and why
it's set up the way it is. For deploying Expo apps in general (any project),
see [EXPO_DEPLOYMENT_GUIDE.md](./EXPO_DEPLOYMENT_GUIDE.md). For data-source
caveats (HAFAS networks, coverage, user agent), see
[THINGS_TO_KNOW.md](../THINGS_TO_KNOW.md).

Checked against Expo SDK 57, React Native 0.86 and EAS CLI 16+ in October 2026.

---

## 1. The system at a glance

```
┌──────────────────────────┐   HTTPS (JSON)   ┌──────────────────────────┐   HAFAS   ┌──────────────────┐
│  Android / iOS app       │ ───────────────▶ │  Backend proxy (Vercel)  │ ────────▶ │  RMV, VBB, VBN,  │
│  Expo SDK 57, RN 0.86    │                  │  backend/api/*.ts        │           │  NAH.SH, INSA …  │
│  Built by EAS Build      │                  │  Node serverless funcs   │ ────────▶ │  DB Timetables   │
└──────────────────────────┘                  └──────────────────────────┘ (fallback) └──────────────────┘
     ▲ EXPO_PUBLIC_API_BASE_URL                    ▲ HAFAS_USER_AGENT, DB_CLIENT_ID, DB_API_KEY
```

There are two deployable units, and they ship independently:

| Unit | Lives in | Built / hosted by | Shipped as |
| --- | --- | --- | --- |
| Mobile app | repo root (`app/`, `components/`, `lib/`) | EAS Build (cloud) or Gradle (local) | `.aab` to Google Play, `.apk` for testers |
| Backend proxy | `backend/` | Vercel (serverless functions) | One function per file in `backend/api/` |

### Why there's a backend at all

- **Secrets stay off the device.** Anything in an app bundle can be pulled out
  of the APK. The DB API key, and the user agent the networks see, belong on a
  server.
- **One place to fix upstream breakage.** HAFAS networks change, go down or
  start blocking. Fixing the proxy fixes every installed app at once, without a
  store release.
- **Caching.** Every search fans out to ~14 networks. The proxy caches results
  (search 5 min, boards 25 s, routes 60 s, stop positions 1 day) so the
  networks see far fewer requests than users make.
- **A stable contract.** The app knows seven JSON endpoints (stations, nearby,
  board, arrivals, trip, journeys, journey). Upstream formats (HAFAS, EFA, DB XML) are
  normalized server-side.

### Why Vercel

The backend is seven stateless HTTP handlers. Vercel runs each `api/*.ts` file
as a function with no server to manage, has a free tier that fits this load,
and gives preview deployments per branch. `backend/lib/http.ts` uses small
local types rather than `@vercel/node`, so the code isn't tied to Vercel; the
local `dev-server.mjs` proves it runs on plain Node.

### Why EAS Build

- Builds Android (and iOS, which needs macOS) in the cloud from any OS,
  including this Windows machine.
- Manages the Android upload keystore. Losing a keystore means you can never
  update the Play listing again; EAS keeps it backed up.
- `appVersionSource: "remote"` + `autoIncrement` means nobody has to remember
  to bump `versionCode`.

---

## 2. Repository layout (DevOps-relevant parts)

| Path | Purpose |
| --- | --- |
| `app.json` | Expo app config: name, package `com.nextgleis.app`, icons, plugins, EAS project ID |
| `eas.json` | Build profiles (`development`, `preview`, `local`, `production`) and the submit profile |
| `plugins/withShortCxxPath.js` | Config plugin that fixes the Windows path-length bug in native builds |
| `scripts/run-android.cmd` | Boots an emulator, sets up port forwarding, builds and runs the dev app |
| `scripts/build-apk-local.cmd` | Prebuild + Gradle release APK, fully local |
| `.env.example` | App env template (`EXPO_PUBLIC_API_BASE_URL`) |
| `backend/.env.example` | Backend env template (`HAFAS_USER_AGENT`, DB credentials) |
| `backend/dev-server.mjs` | Local stand-in for `vercel dev` |
| `backend/privacy-policy.html` | Privacy policy, served by the backend deployment, linked from the app and Play listing |
| `eslint.config.js`, `.prettierrc`, `tsconfig.json` | Quality gates |

`android/` and `ios/` are **generated** (Continuous Native Generation) and
gitignored. Never edit them by hand; change `app.json` or a config plugin and
run `npx expo prebuild --clean`.

---

## 3. Environments and configuration

### Environments

| Environment | App build | Backend | Who uses it |
| --- | --- | --- | --- |
| Local | `bun run android` / Expo dev client | `bun run start` in `backend/` on `localhost:3000` | You, while coding |
| Preview | EAS `preview` profile (`.apk`, internal) | Vercel preview deployment or production | Testers |
| Production | EAS `production` profile (`.aab`) | Vercel production | Play Store users |

### Variables

| Variable | Where it's read | Secret? | Set in |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | `lib/api.ts` (inlined into the JS bundle **at build time**) | No — it's public | `.env` locally; EAS environment variables for cloud builds |
| `HAFAS_USER_AGENT` | `backend/lib/env.ts` | No, but deployment-specific | `backend/.env` locally; Vercel project env vars |
| `DB_CLIENT_ID`, `DB_API_KEY` | `backend/lib/env.ts` | **Yes** | `backend/.env` locally; Vercel env vars (optional) |
| `DB_API_BASE_URL` | `backend/lib/env.ts` | No | Only if DB moves the API again |

Rules:

- **Anything prefixed `EXPO_PUBLIC_` is readable by anyone who downloads the
  app.** Never put a key there.
- `EXPO_PUBLIC_*` values are baked in when the JS bundle is built. Changing one
  means a new build (or an OTA update, once `expo-updates` is added).
- `.env` files are gitignored, and EAS cloud builds only upload files git
  tracks. **A cloud build will not see your local `.env`.** Set the variable in
  EAS (below).

#### Setting the API URL for EAS builds

If `EXPO_PUBLIC_API_BASE_URL` is missing, `lib/api.ts` falls back to
`http://10.0.2.2:3000` (the emulator's view of your PC). A store build with
that fallback can't reach anything. Set it once per environment:

```sh
eas env:set --name EXPO_PUBLIC_API_BASE_URL --value https://<your-backend>.vercel.app --environment production --visibility plaintext
eas env:set --name EXPO_PUBLIC_API_BASE_URL --value https://<your-backend>.vercel.app --environment preview --visibility plaintext
eas env:list --environment production
```

Each build profile in `eas.json` names its environment explicitly
(`"environment": "production"` and so on), so it's never inferred.
The Release workflow checks the variable is set before it builds, and stops
with an error if it isn't. The live backend is
`https://backend-six-psi-52.vercel.app`.

To pull EAS values into a local `.env` for testing: `eas env:pull --environment preview`.

---

## 4. Local development

Prerequisites: Bun 1.4+ (package manager, and the backend's runtime locally and
on Vercel), Node 22.18+ (Expo, Metro and the app's unit tests), Android Studio
with an SDK and an AVD, JDK 17,
`npm i -g eas-cli`.

```sh
# Backend (terminal 1)
cd backend
cp .env.example .env        # optional; defaults work
bun install
bun run start                   # http://localhost:3000

# App (terminal 2)
cp .env.example .env
bun install
bun run android:emu         # boots emulator, adb reverse 8081/3000, builds, runs
```

Why `adb reverse`: inside the emulator `localhost` is the emulator itself.
Reversing ports 8081 (Metro) and 3000 (backend) lets the app reach your PC
without relying on LAN IPs. `lib/api.ts` also defaults Android to `10.0.2.2`,
the emulator's alias for the host.

The project uses `expo-dev-client`, not Expo Go: it has native modules and
config plugins Expo Go can't load. Rebuild the dev client
(`bun run android`) whenever you add a native dependency or change
`app.json`; for JS-only changes, Metro hot-reloads.

### The Windows path-length fix

On Windows, CMake/ninja fail when object-file paths exceed ~250 characters.
Reanimated's deep source tree inside a git worktree trips this
(`ninja: error: manifest 'build.ninja' still dirty after 100 tries`).
`plugins/withShortCxxPath.js` redirects the CMake staging directory to
`C:/rnb/nextgleis` during prebuild. It's a no-op on macOS/Linux and on EAS
cloud builds. If you still hit it, enable long paths
(`git config --system core.longpaths true` and the Windows `LongPathsEnabled`
registry key) or clone to a shorter path.

---

## 5. Quality gates

Run these before every PR. They are what CI should run (section 8).

```sh
bun run typecheck           # tsc --noEmit, strict + noUncheckedIndexedAccess
bun run test                # node:test unit tests (on Node)
bun run lint                # eslint-config-expo + prettier, exhaustive-deps as error
bun run format:check        # prettier
npx expo install --check    # dependency versions match SDK 57
npx expo-doctor             # project health checks

cd backend
bun run typecheck
bun run test                # bun test (node:test API)
bun audit --prod            # only what gets deployed
```

Why each one matters:

- **typecheck** — `noUncheckedIndexedAccess` catches the "array index might be
  undefined" bugs that otherwise crash on device.
- **lint** — `react-hooks/exhaustive-deps` is an error here because stale
  effect dependencies were the most common bug class in this codebase.
- **expo install --check** — mismatched native module versions are the #1
  cause of builds that compile but crash at launch.
- **bun audit --prod** — dev-only advisories don't ship; don't let them
  block a release.

Unit tests run in CI (`backend/test/` and `test/`). The app's screens have no
automated tests, so smoke-test on a device before releasing (section 7,
step 4).

---

## 6. Build profiles (`eas.json`)

| Profile | Output | Use it for | Command |
| --- | --- | --- | --- |
| `development` | `.apk` with dev client | Local development on a device without Android Studio | `eas build -p android --profile development` |
| `preview` | `.apk`, release mode, internal | Sharing a test build (install link / QR code) | `eas build -p android --profile preview` |
| `local` | `.apk` via `:app:assembleRelease` | Release APK built on your own machine | `bun run build:apk:eas-local` |
| `production` | `.aab`, auto-incremented `versionCode` | Google Play | `eas build -p android --profile production` |

Fully offline alternative (no EAS account needed): `bun run build:apk:gradle`
runs `expo prebuild` then `gradlew assembleRelease`. Note that a Gradle build
signs with whatever keystore `android/` is configured with (the debug keystore
by default) — fine for sideloading, never for Play.

### Versioning

- `version` in `package.json` and `app.json` is the user-visible version name.
  Which part to bump and who may start a release: `AGENTS.md`, "Versions and
  releases". After 1.9.0 comes 1.10.0.
- **Test build:** a feature that needs a real phone gets a `preview` build from
  its branch before the merge, with no new version.
- **Beta** (`1.10.0-beta.1`): only for a risky feature that needs days of real
  use, such as the live notification of plan 011. It is cut by hand (section 8)
  from `main`, so the feature must be merged and behind a setting that is off.
  It is a full release run: it deploys the backend and uses two EAS builds.
  End it with `bump=minor`, which turns `1.10.0-beta.1` into `1.10.0`. So does
  `bump=patch`: while a beta is open, an urgent fix goes into the next beta or
  into the final version, not into a patch of the version before.
- `versionCode` is owned by EAS (`appVersionSource: "remote"`,
  `autoIncrement: true` on `production`). Check it with
  `eas build:version:get -p android`; set it with `eas build:version:set` if
  you ever upload a build made outside EAS.

---

## 7. Releasing

### Backend release

The backend is deployed from `backend/` as its own Vercel project (Root
Directory = `backend`).

1. Merge to `main`. `.github/workflows/deploy-backend.yml` runs the checks,
   deploys `backend/` to production and smoke-tests it, for every push that
   touches `backend/`. To redeploy by hand: Actions → Deploy backend → Run
   workflow, or `cd backend && vercel --prod`.

   Vercel's own Git deployments are turned off (`vercel.json` at the repo
   root). The Vercel project's Root Directory is the repo root, because the
   CLI uploads `backend/` as the whole project; a Git deployment would build
   the repo root instead, which has no `api/`, and take the backend offline.
   If that ever happens, `vercel rollback` to the last good deployment.
2. Check the deployment (the workflow does this too):
   ```sh
   curl "https://<backend>/api/stations?query=Alexanderplatz"   # expect VBB results
   curl "https://<backend>/api/board/<an evaNo from above>"
   curl "https://<backend>/api/nearby?lat=50.107&lon=8.664"          # expect Frankfurt Hbf first
   curl "https://<backend>/privacy-policy.html"
   ```
3. Environment variable changes only apply to **new** deployments. After
   changing one in Vercel, redeploy.

The journeys function has `maxDuration: 60` (`backend/api/journeys.ts`). Long
cross-network routes take ~8 s upstream; the app waits 30 s for routes and 10 s
for everything else.

**Backwards compatibility:** old app versions stay installed for months. Never
remove or rename a response field the app reads, and keep accepting bare DB
station numbers in `/api/board/:evaNo` (favorites saved by older versions use
them). Add fields; don't change existing ones.

### App release (Android)

1. **Gates pass** (section 5) on `main`.
2. **Bump** `version` in `app.json` and commit.
3. **Build:** `eas build -p android --profile production`.
4. **Smoke-test** the matching preview build on a real device: search a stop
   in Berlin, Frankfurt and Hamburg; open a board; pull to refresh; plan a
   route; toggle dark mode; kill the app offline and reopen.
5. **Submit:** `eas submit -p android --profile production` (goes to the
   **internal** track, per `eas.json`).
6. **Promote** internal → closed/open testing → production in Play Console,
   ideally with a staged rollout (10% → 50% → 100%).

One-time Play setup: create the app in Play Console, finish the store listing,
content rating, data-safety form and privacy policy URL
(`https://<backend>/privacy-policy.html`), and create a Google service account
key. `eas.json` reads it from `./google-service-account.json` (gitignored).
For CI, upload it to EAS instead (`eas credentials -p android` → Google
Service Account) and drop `serviceAccountKeyPath` from `eas.json`, so no key
file needs to exist on the runner.

### Release order

When a release changes both sides: **deploy the backend first**, make sure the
old app still works against it, then ship the app. The reverse order leaves new
app versions calling endpoints that don't exist yet.

---

## 8. CI/CD (GitHub Actions)

Two workflows in `.github/workflows/`:

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | Every pull request and push to `main` | App: typecheck, unit tests, lint, Prettier, `expo install --check`, `expo-doctor`. Backend: typecheck, unit tests, `bun audit --prod` |
| `deploy-backend.yml` | Pushes to `main` that touch `backend/`, manually, and from `release.yml` | CI checks → Vercel production deploy → smoke test |
| `cut-release.yml` | Manually | CI checks on `main` → `npm version` → push commit and tag, which starts `release.yml` |
| `release.yml` | Pushing a `v*.*.*` tag, or manually for an existing tag | Tag & version check → CI checks → backend deploy + smoke test → EAS builds → Google Play (internal) → GitHub Release |

### Cutting a release

From GitHub: Actions → **Cut release** → Run workflow → pick `patch`, `minor`
or `major`. Or from a terminal:

```sh
gh workflow run cut-release.yml -f bump=patch
```

It refuses to tag a `main` that fails CI, and refuses to push if `main` moved
while it ran. The push uses a deploy key (see One-time setup), so the tag
starts `release.yml`. Pre-releases (`v1.3.0-beta.1`) still go by hand.

By hand, the version bump goes through a pull request, because `main` takes no
direct pushes:

```sh
git switch -c release/1.3.0-beta.1 origin/main
npm version 1.3.0-beta.1 --no-git-tag-version
git commit -am "1.3.0-beta.1"     # push, open the PR, merge it, then:
git fetch origin
git tag v1.3.0-beta.1 origin/main
git push origin v1.3.0-beta.1
```

Don't use `git push --follow-tags` from `main`: GitHub rejects the commit but
still takes the tag, and the release starts from a commit that isn't on `main`.

`npm version` bumps `package.json`, and `scripts/sync-app-version.mjs` copies
the version into `app.json`. Pushing the tag starts `release.yml`. The release fails early if the tag, `package.json` and
`app.json` disagree. A tag with a suffix (`v1.1.0-beta.1`) becomes a GitHub
pre-release.

What the release does, in order:

1. **Verify tag and version:** resolves `refs/tags/$TAG^{commit}` to a single
   commit SHA, verifies it is an ancestor of `origin/main`, and checks that
   the tag, `package.json` and `app.json` agree. Every downstream job pins
   this exact commit SHA.
2. **Checks:** the whole of `ci.yml`, against the verified commit SHA.
3. **Backend:** deploys the tagged `backend/` to Vercel
   (`deploy-backend.yml`), then smoke-tests the live backend (`/api/stations`, `/api/nearby`,
   `/api/board`, privacy policy). The backend goes before the app, because the
   new app may need endpoints the old backend lacks (section 7). If `origin/main`
   already has newer `backend/` commits than the release ref, the deploy fails
   instead of rolling production back — intentional rollbacks use
   `vercel rollback`.
4. **Builds:** two EAS builds in parallel. `production` makes the `.aab` for
   Play and `preview` makes an installable `.apk`. Both wait for EAS to finish
   (up to 2 hours with queueing) and are downloaded.
5. **Play:** if `PLAY_SUBMIT` is `true`, submits the `.aab` to the internal
   track. Promote it in Play Console.
6. **GitHub Release:** re-verifies that `refs/tags/$TAG^{commit}` still points
   to the built commit SHA, then creates the release with both files attached
   and notes generated from the merged PRs since the last tag. It's skipped if
   the Play submission failed.

To retry a failed release after fixing the cause: Actions → Release → Run
workflow, and enter the tag. Re-running uploads replacement files to an
existing release.

### One-time setup

**Expo:**

1. Create an access token: expo.dev → Account settings → Access tokens.
2. Run one production build locally (`eas build -p android --profile
   production`) so EAS creates the keystore; CI can't answer that prompt.
3. Set the API URL for the build environments (section 3):
   `eas env:set --name EXPO_PUBLIC_API_BASE_URL --value https://<backend> --environment production --visibility plaintext`,
   and the same for `preview`.

**GitHub** (repo Settings → Environments and Settings → Secrets and variables → Actions):

| Name | Kind | Needed for | Value |
| --- | --- | --- | --- |
| `EXPO_TOKEN` | **Required** secret in the `production` environment | Builds, submit | The Expo access token |
| `VERCEL_TOKEN` | **Required** secret in the `production` environment | Backend deploy | vercel.com → Account settings → Tokens |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | **Required** secrets in the `production` environment | Backend deploy | From `backend/.vercel/project.json` after `vercel link` |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | **Required** secret in the `production` environment | Play upload | The full JSON key of the Play service account |
| `RELEASE_DEPLOY_KEY` | **Required** secret in the `release` environment | Cut release | Private half of the write deploy key "cut-release" |
| `BACKEND_URL` | Repository variable | Smoke test | e.g. `https://nextgleis.vercel.app`, no trailing slash. Leave unset to skip |
| `PLAY_SUBMIT` | Repository variable | Play upload | `true` once the app exists in Play Console |

**`production` environment:** `VERCEL_TOKEN`, `VERCEL_ORG_ID`,
`VERCEL_PROJECT_ID`, `EXPO_TOKEN`, and `GOOGLE_SERVICE_ACCOUNT_JSON` **must**
be configured as `production` environment secrets — never as repository-level
secrets — so untrusted branches or pull requests cannot access them. Under
Settings → Environments → `production` → **Deployment branches and tags**,
restrict deployments to **Selected branches and tags** and allow only:

- Branch: `main`
- Tag: `v*.*.*`

To require manual approval before anything ships, add yourself as a required
reviewer on the `production` environment.

**Branch and tag protection** (Settings → Rules):

- **`main` branch ruleset:** requires a pull request with passing `App` and
  `Backend` checks, and blocks force pushes and deletion. Deploy keys bypass
  it, so `cut-release.yml` can push the version commit. Any write deploy key
  gets that bypass: don't add another one. The key's private half is in the
  `release` environment, which only runs on `main` can use.
- **Release tag ruleset (`v*`):** protect tags matching `v*` against
  unauthorized creation, updates (re-pointing), and deletion so a release tag
  cannot be moved after or during a build.
- **Tag-shadowing branch ruleset (`v*.*.*`):** block creation of branches
  matching `v*.*.*` so no branch name can collide with or shadow a release
  tag.

To replace the key: `ssh-keygen -t ed25519 -N "" -f key`, add `key.pub` under
Settings → Deploy keys with write access, store `key` as `RELEASE_DEPLOY_KEY` in
the `release` environment, then delete the old deploy key and both files.

### Cost

The repo is public, so GitHub Actions minutes are free. Each release uses two
EAS Android builds from the plan's monthly allowance. Check usage on
expo.dev → Billing before raising the release cadence.

---

## 9. Over-the-air updates (not set up yet)

`expo-updates` isn't installed, so every JS fix currently needs a store
release. To enable OTA updates:

```sh
npx expo install expo-updates
eas update:configure                     # sets updates.url, channels in eas.json
```

Use `"runtimeVersion": { "policy": "fingerprint" }` in `app.json`: the runtime
version changes whenever native code changes, so an update can never land on a
build that lacks the native code it needs. Then:

```sh
eas update --channel production --environment production --message "Fix board sorting"
```

Use rollouts (`--rollout-percentage`) for anything risky, and
`eas update:rollback` if it goes wrong. Native changes (new native dependency,
`app.json` plugin or permission change, SDK upgrade) still need a new build.

---

## 10. Monitoring and operations

### What to watch

| Signal | Where |
| --- | --- |
| Backend errors, latency, timeouts | Vercel → project → Logs / Observability |
| JS errors and startup time | expo.dev → project → Observe, or `eas observe:metrics-summary` |
| Crashes and ANRs | Play Console → Android vitals |
| Build failures | expo.dev → project → Builds |
| User reports | Play Console reviews |

Backend status codes to recognise in logs (`backend/lib/http.ts`):

| Code | Meaning |
| --- | --- |
| 400 | Missing query parameter — an app bug |
| 404 | Stop not found on any network |
| 502 | A network answered with an error |
| 504 | A network didn't answer in time |
| 500 | Unhandled error — read the stack trace |

### Runbook

**Search returns no results for a region.** One network is down or blocking.
Check the Vercel logs for errors from that network, try it again later, and
look at whether it now rejects the user agent (see THINGS_TO_KNOW.md). If it's
gone for good, remove it from `backend/lib/hafas/networks.ts` and redeploy —
no app release needed.

**Everything is slow or 504s.** Upstream is slow. The caches absorb repeated
queries, but each warm instance has its own cache (`backend/lib/cache.ts`), so
under heavy, spread-out traffic the hit rate drops. If that becomes a
problem, swap the `Map` for a shared store (Upstash Redis / Vercel KV) behind
the same `cached()` function.

**App can't reach the backend at all.** Check that the build had
`EXPO_PUBLIC_API_BASE_URL` set (section 3) and that the Vercel deployment and
domain are live.

**Bad backend deploy.** Vercel → Deployments → previous good deployment →
Promote to Production (or `vercel rollback`). Takes seconds.

**Bad app release.** Halt the staged rollout in Play Console. Fix, bump
`version`, rebuild, resubmit. (With OTA set up, a JS-only fix can go out with
`eas update` instead.)

**Lost access to the keystore.** Don't. It lives in EAS credentials; back it
up with `eas credentials -p android` → Download, and store the file in a
password manager. With Play App Signing enabled (default for new apps), Google
can reset a lost upload key, but it takes days.

---

## 11. Security checklist

- [ ] No secrets in `EXPO_PUBLIC_*` variables or in git (`.env`,
      `google-service-account.json`, `*.jks`, `*.p8` are gitignored)
- [ ] DB credentials only in Vercel env vars, marked sensitive
- [ ] `HAFAS_USER_AGENT` identifies the deployment with a URL or contact address
- [ ] `bun audit --prod` clean in both packages
- [ ] Keystore backed up outside EAS
- [ ] Privacy policy URL live before each Play submission
- [ ] Data-safety form declares approximate/precise location (used for nearby
      stops, sent to the backend, not stored or shared)
- [ ] Backend responses set `Access-Control-Allow-Origin: *` — fine for public,
      read-only data; revisit if the API ever gains write endpoints or user data

---

## 12. Known gaps / backlog

| Gap | Impact | Fix |
| --- | --- | --- |
| API URL not set in EAS yet | Cloud builds fall back to `10.0.2.2` | `eas env:set`, section 3 |
| No OTA updates | Every JS fix needs a store release | Section 9 |
| No UI tests | Screen regressions found manually | Unit-test logic extracted to lib/; consider component tests later |
| Per-instance cache | Lower hit rate under load | Shared KV store |
| No iOS `bundleIdentifier` | Can't build for iOS | Add `ios.bundleIdentifier` to `app.json` |
