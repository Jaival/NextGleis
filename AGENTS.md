# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing any code.

## Checks

Run before every commit. CI runs the same.

App (repo root):

    bun run typecheck
    bun run test
    bun run lint
    bun run format:check
    npx expo install --check

Backend (`backend/`):

    bun run typecheck
    bun run test
    bun audit --prod --audit-level=high

## Versions and releases

Choose the version yourself. The largest change since the last tag decides:

- **Patch:** fixes, wording, speed; nothing new.
- **Minor:** a new feature or setting, a visible change in behaviour, a new permission or native module.
- **Major:** a full redesign, a removed feature, lost saved data. Always ask the owner first.
- **No release:** only docs, tests, CI or backend. The backend deploys itself on merge.

Release once per finished group of PRs. A fix for a crash or for wrong times goes out at once as a patch.

Start the release yourself (`gh workflow run cut-release.yml -f bump=<patch|minor>`) only when all of
these are true, then tell the owner the version and the reason. If one is unclear, ask.

- The owner merged every PR of the group. Never merge without the owner's word.
- The checks on `main` pass.
- No test on a real phone is open.
- It is not a major version.
- The repo variable `PLAY_SUBMIT` is not `true`. If it is, ask: this rule was agreed without Play uploads.

Test builds and betas: `docs/DEVOPS.md`, "Versioning".

## Device QA (emulator)

- Drive the emulator only through the command `device_open` returns (agent-device). Never use raw `adb` for input.
- Batch the steps: write one screen's taps, fills and screenshots to a steps file and run
  `agent-device batch --steps-file <file> --on-error stop`. One call per screen, not one call per tap.
- Cap the pass: at most 10 screens per run, then report what you found and stop.
- Run a full screenshot pass with the `device-qa` agent so only its summary comes back to the main thread.

## Where to read first

- `README.md` — architecture and scripts
- `THINGS_TO_KNOW.md` — data-source limits and decided trade-offs
- `docs/ROADMAP.md` — what's next
- `PRODUCT_SPEC.md` and `CLAUDE_CODE_PROMPT.md` are historical; don't follow them.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues (`Jaival/NextGleis`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root). See `docs/agents/domain.md`.
