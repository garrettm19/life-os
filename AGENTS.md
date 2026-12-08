# Life OS: agent guide

Life OS is a local-first iPhone app (Expo SDK 57, React Native, strict TypeScript) that turns long-term goals into today's checklist. One person, one device, no account, no server. [CONTRIBUTING.md](CONTRIBUTING.md) has the full rules; this is the short version plus what's specific to coding agents.

## Commands

- Setup: `npm ci` with Node 24.19.x (`.nvmrc`). Don't run `npm install` unless asked; it rewrites the lockfile.
- Before calling any change done: `npm run verify` (typecheck, lint, unit and SQLite tests, format check).
- UI change: `npm run export:web && npm run test:web`. The browser tests run against `dist/`, so export first.
- Date, time or schedule logic: also `TZ=Pacific/Kiritimati npm run test:ci` and `TZ=America/New_York npm run test:ci`.
- Dependency or native config change: `npm run deps:check` and `npm run doctor`.
- Browser preview: `npm run web`, then **Explore demo** for synthetic data.

## Where things live

- `src/domain`: pure rules with no React, storage or native imports. Time comes in as an argument. Business rules live here and nowhere else.
- `src/state`: the single writer. Saved state changes only through `change`.
- `src/data`: SQLite storage (`storage.ts`), with a `.web.ts` sibling for the browser build.
- `src/app`, `src/ui`: screens and components. `src/widget`: widget timelines and layouts.
- Unit tests sit in `__tests__` beside the code. Browser tests are in `e2e/`.
- Background: `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/TESTING.md`, and the decision records in `docs/decisions/`.

## Non-negotiable

- Day Cleared and the streaks come only from `dayOutcome` and `dayProgress`.
- History is never rewritten. Edits reconcile today and later only.
- A change to the state, SQLite schema or backup format needs a version step and an upgrade path. Persisted identifiers (`life-os-v1`, `life-os-backup`, `life-os-setup-v1`, `LifeOS-backup-*.json`) are never renamed.
- Nothing private reaches a widget, and a `'widget'` function uses nothing from module scope.
- Trading writes go through `putTradingSession`, and every trading screen reads `tradeStatus`.
- A bug fix comes with a test that fails without it. Never weaken, skip or delete a test to make a change pass.
- Synthetic data only. Never open, copy or commit real setup files, backups, exports or databases: `private/`, `local-data/`, `docs/private/`, `LifeOS-backup-*.json`, `LifeOS-analysis-*`.

## Ask the human before

- Adding, removing or upgrading any dependency ([ADR 9](docs/decisions/0009-dependency-policy.md); Expo packages go in with `npx expo install`).
- Changing a data format version, `app.json`, `eas.json`, a config plugin, or a bundle or App Group identifier.
- Changing a rule recorded in `docs/decisions/`. If it changes, update the record in the same branch.
- EAS builds, `git push`, or anything else that leaves this machine.
- In an overnight run, agents never push or merge. lifeos-loop (kept outside this repo) pushes, opens the pull request and squash-merges only after its checks, Codex's review and CI pass.

## Conventions

- Branches are `<type>/<topic>`. Commits follow Conventional Commits with a body that says why.
- User-visible changes go under Unreleased in `CHANGELOG.md`.
- Browser tests wait for a change to be saved before navigating or changing the clock, because the app saves one frame after a tap ([details](docs/TESTING.md#waiting-for-saves)).
- Claude Code worktrees (`claude -w`) live in `.claude/worktrees/`, which Git, ESLint, Prettier and Jest ignore. Run `npm ci` in a new worktree before any check.

## Review guidelines

For Codex reviews and Claude's `/code-review` ([REVIEW.md](REVIEW.md) points here). Grade every finding:

- **P0:** saved data is lost or corrupted, or a backup or migration can't be read back.
- **P1:** history is rewritten; Day Cleared or a streak is computed outside `dayOutcome` and `dayProgress`; something private reaches a widget or notification; a state, schema or backup change has no version step and upgrade path; a trading write skips `putTradingSession`; a main screen crashes.
- **P2:** any other real bug, or a rule in this file broken.
- **P3:** naming, wording and small cleanups.

Don't flag formatting that Prettier owns. End every review with exactly one line: `VERDICT: CLEAN`, `VERDICT: P2_ONLY`, `VERDICT: P1` or `VERDICT: P0`, for the most severe finding.
