# Tasks

## 1. Workspace and shared protocol

- [ ] 1.1 Create npm workspaces (`shared`, `server-ts`, `client`) with strict TS, lint, Vitest. Verify: `npm run typecheck` and `npm test` pass on empty skeletons.
- [ ] 1.2 Port `protocol.rs` to Zod schemas in `shared/`, with inferred types and constants (`MIN_PLAYERS`, timers). Verify: unit tests round-trip every message and reject over-limit input; constants equal Rust values.
- [ ] 1.3 Switch `client/src/protocol.ts` to import from `shared/`. Verify: client typecheck and Vitest pass; update `docs/protocol.md` generation or text.

## 2. Engine port

- [ ] 2.1 Port names, lobby seats, settings logic plus matching tests (`names.rs`, `lobby_seats.rs`, `settings.rs`). Verify: ported tests pass.
- [ ] 2.2 Port prompts and prompt packs with data verbatim. Verify: `prompts.rs` tests ported (min 100 prompts per pack).
- [ ] 2.3 Port drawing validation (stroke and size caps). Verify: `drawing_validation.rs` cases ported.
- [ ] 2.4 Port phases, deadlines, reconnect. Verify: `phases_reconnect.rs` cases pass with fake clock.
- [ ] 2.5 Port scoring, reactions, host actions, show/results staging. Verify: `scoring.rs`, `reactions.rs`, `host.rs`, `actions.rs`, `show.rs` cases pass.

## 3. Server shell

- [ ] 3.1 Implement HTTP (health, static, SPA fallback) and env config with new names plus `DRAW_PARTY_*` fallback if still present. Verify: integration tests for health and static serving.
- [ ] 3.2 Implement WebSocket sessions, hello/reconnect, room routing, per-connection rate and frame limits, safe logging. Verify: ported `main.rs` tests with real `ws` clients, plus oversize-frame and flood tests.
- [ ] 3.3 Room cleanup timer (3 h idle). Verify: fake-clock test.

## 4. Switch-over

- [ ] 4.1 Point Playwright config at the Node server (`npm run build && node ...`). Verify: full `npm run e2e`, `e2e:tv`, `e2e:tvbro` green.
- [ ] 4.2 Run the same e2e suite against the Rust server and the TS server; diff results. Verify: no behavioural differences recorded.
- [ ] 4.3 Soak test: 5 rooms of bots, record RSS and CPU in `docs/deployment.md`. Verify: numbers committed.

## 5. Packaging and cleanup

- [ ] 5.1 Rewrite Dockerfile (Node multi-stage, non-root, same port and env vars). Verify: `docker build` and `docker run` pass health check; note image size and build time.
- [ ] 5.2 Update CI (drop Rust jobs), Dependabot (drop `cargo`), npm scripts. Verify: CI green on a PR.
- [ ] 5.3 Delete Rust server, `Cargo.*`; update `docs/architecture.md`, `docs/contributing.md`, `docs/deployment.md`, `.ai/`, `AGENTS.md`, `CLAUDE.md` router text. Verify: grep for `cargo` and `.rs` finds nothing outside history; `graphify update .` run.
