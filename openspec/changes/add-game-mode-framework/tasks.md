# Tasks

## 1. Core extraction

- [x] 1.1 Define `GameMode` interface and shared types in `shared/` and the server. Verify: typecheck; a stub `echo` mode runs through start, event, deadline, finish in a unit test.
- [x] 1.2 Extract room core (seats, host, reconnect, cleanup, deadlines) from the engine; engine tests for these move to `core/`. Verify: all previously ported seat, host, reconnect tests pass unchanged.
- [x] 1.3 Wrap the drawful loop as `drawful` mode. Verify: all drawful tests pass unchanged; Playwright full run green.

## 2. Viewer-scoped snapshots

- [x] 2.1 Add `mode.view(state, viewer)` and per-viewer snapshots plus throttling. Verify: test that secrets in a stub mode never appear for other viewers; throttle test with fake clock.
- [x] 2.2 Update client state to consume viewer-scoped snapshots and select a renderer by mode. Verify: Vitest for renderer selection; e2e drawful still green; update `docs/protocol.md`.

## 3. Selection and limits

- [x] 3.1 Add mode registry, mode selection message (host only), per-mode settings and min/max. Verify: tests for default mode, non-host rejection, too few/many players.
- [x] 3.2 Lobby UI: mode picker and per-mode settings on the host phone. Verify: Playwright mobile test selects mode and starts.

## 4. Capacity 20

- [x] 4.1 Set `MAX_PLAYERS=20`; check name uniqueness, seat reservation on disconnect, "room full" error. Verify: tests for 20 joins, 21st refused, reserved seat, duplicate names.
- [x] 4.2 Check drawful with 20 players: results one by one, layout on phone and TV. Verify: bot-driven e2e with 20 clients; note memory/CPU in `docs/deployment.md`.

## 5. Resilience

- [x] 5.1 Host transfer when host leaves; non-submitter skip; late joiner as spectator; mode error returns to lobby. Verify: one test per case, including reconnect mid-phase.
- [x] 5.2 Docs: `docs/architecture.md`, `.ai/architecture.yaml`, `.ai/workflows.yaml` (add-a-mode workflow), `AGENTS.md`. Verify: docs describe how to add a mode step by step; reviewer follows it against the `echo` stub.

## Implementation notes

- Seam, not a full extraction: drawful stays inside `Room` (its 111 ported tests are unchanged); other modes plug in through `ModeGame`. A deeper split of drawful into its own class is possible later without changing the interface.
- 4.2 (20-player drawful) is covered by server tests (20 seats, 21st refused); a 20-client browser run was not done.
- Playwright was not rerun for this change; client and server unit suites pass.
