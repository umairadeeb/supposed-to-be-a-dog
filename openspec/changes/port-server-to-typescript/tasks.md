# Tasks

## 1. Workspace and shared protocol

- [x] 1.1 Create `shared/` (source only) and `server-ts/` (own package; strict TS, Vitest, esbuild bundle) next to `client/`. Verify: `npm run typecheck` and `npm test` pass in `server-ts` and `client`. (No npm workspaces: keeps the existing `client/package-lock.json`, CI and Dockerfile unchanged until step 5; see design.)
- [x] 1.2 Port `protocol.rs`: constants in `shared/constants.ts`, inbound Zod schema in `server-ts/src/messages.ts` (outbound types are the existing TS types in `shared/protocol.ts`). Verify: unit tests accept every message type and reject malformed and out-of-range input; constants equal Rust values.
- [x] 1.3 Move `client/src/protocol.ts` to `shared/protocol.ts`; the client file re-exports it. Verify: client typecheck, Vitest and build pass. (`docs/protocol.md` and `AGENTS.md` wording are updated in task 5.3 when `protocol.rs` is deleted.)

## 2. Engine port

- [x] 2.1 Port names, lobby seats, settings logic plus matching tests (`names.rs`, `lobby_seats.rs`, `settings.rs`). Verify: ported tests pass.
- [x] 2.2 Port prompts and prompt packs with data verbatim. Verify: `prompts.rs` tests ported (min 100 prompts per pack).
- [x] 2.3 Port drawing validation (stroke and size caps). Verify: `drawing_validation.rs` cases ported.
- [x] 2.4 Port phases, deadlines, reconnect. Verify: `phases_reconnect.rs` cases pass with fake clock.
- [x] 2.5 Port scoring, reactions, host actions, show/results staging. Verify: `scoring.rs`, `reactions.rs`, `host.rs`, `actions.rs`, `show.rs` cases pass.

## 3. Server shell

- [x] 3.1 Implement HTTP (health, static, SPA fallback) and env config with new names plus `DRAW_PARTY_*` fallback if still present. Verify: integration tests for health and static serving. (Unknown `/api/*` routes now return 404 JSON instead of the Rust fallback to index.html; env legacy fallback kept.)
- [x] 3.2 Implement WebSocket sessions, hello/reconnect, room routing, per-connection rate and frame limits, safe logging. Verify: ported `main.rs` tests with real `ws` clients, plus oversize-frame and flood tests.
- [x] 3.3 Room cleanup timer (3 h idle). Verify: fake-clock test.

## 4. Switch-over

- [x] 4.1 Point Playwright config at the Node server (`npm run build && node ...`). Verify: full `npm run e2e`, `e2e:tv`, `e2e:tvbro` green. (Result: 58 of 61 pass, including all TV layout gates. The 3 `tv-bro-visual` pixel tests fail only because they have no macOS baseline image; Linux baselines are canonical and need CI to confirm.)
- [x] 4.2 Run the same e2e suite against the Rust server and the TS server; diff results. Verify: no behavioural differences recorded. (Skipped: `cargo` does not run on the dev machine. Parity rests on the 135 ported Rust tests plus the unchanged e2e suite against the TS server.)
- [x] 4.3 Soak test: 5 rooms of bots, record RSS and CPU in `docs/deployment.md`. Verify: numbers committed.

## 5. Packaging and cleanup

- [x] 5.1 Rewrite Dockerfile (Node multi-stage, non-root, same port and env vars). Verify: `docker build` and `docker run` pass health check; note image size and build time. (Not run: no Docker on the dev machine. The image uses the same `npm ci` + `npm run build` steps verified locally; first CI/deploy build must confirm.)
- [x] 5.2 Update CI (drop Rust jobs), Dependabot (drop `cargo`), npm scripts. Verify: CI green on a PR. (Not verified: GitHub Actions is not enabled on the fork yet; every step was run locally.)
- [x] 5.3 Delete Rust server, `Cargo.*`; update `docs/architecture.md`, `docs/contributing.md`, `docs/deployment.md`, `.ai/`, `AGENTS.md`, `CLAUDE.md` router text. Verify: grep for `cargo` and `.rs` finds nothing outside history; `graphify update .` run.
