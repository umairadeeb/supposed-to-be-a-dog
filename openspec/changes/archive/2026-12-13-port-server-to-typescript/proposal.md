# Proposal

## Why

The owner chose a TypeScript server. The client is already TypeScript, so one language removes the duplicated protocol types (`protocol.rs` / `protocol.ts`), and a Docker build no longer waits on a 10+ minute Rust dependency compile. All later modes are written once, in TypeScript.

## What Changes

- New Node.js/TypeScript server replacing `server/` (Rust). Behaviour stays identical: same WebSocket JSON protocol, same phases, scoring, reconnect, cleanup, `/api/health`, static file serving.
- New shared protocol package (`shared/`), schemas validated at runtime with a schema library; client imports types from it. `client/src/protocol.ts` and `server/src/protocol.rs` are replaced.
- Engine tests (about 3,100 lines) and `main.rs` tests (about 1,400 lines) are re-created in Vitest and must cover the same cases.
- Dockerfile becomes Node-only; Playwright config starts the Node server.
- CI drops Rust steps; Dependabot drops the `cargo` entry; `npm run server:dev` etc. keep their names.
- **BREAKING (internal only)**: Rust crate is deleted. Wire protocol is unchanged, so the client works against both during the cut-over.

## Capabilities

### New Capabilities
- `server-runtime`: process configuration, HTTP endpoints, WebSocket transport limits, graceful shutdown, resource use.

### Modified Capabilities

## Impact
- `server/` replaced, new `shared/`, root `package.json` workspaces, `Dockerfile`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `client/e2e/playwright.config.ts`, `docs/architecture.md`, `docs/protocol.md`, `docs/deployment.md`, `docs/contributing.md`, `.ai/`, `AGENTS.md`.
- Same port 3000 and same env vars. No new volume. Memory is likely higher than Rust (Node baseline about 50 to 80 MB); CPU is low at 20 players. Needs confirmation by measurement in task 6.2.

## Effort estimate (own, from code; Med confidence)
Rust non-test code about 4,200 lines (`engine.rs` 1,890; `main.rs` about 1,150 non-test; `prompts.rs` 566, mostly data; `protocol.rs` 374; `session.rs`, `show.rs` 172 each). Expected TypeScript about 3,000 to 3,500 lines (prompt data ports verbatim; Rust boilerplate shrinks). Tests: about 4,500 lines to re-create. Estimate 6 to 10 focused working days, of which tests are about 40%. The long pole is test parity, not the engine.

## Assumptions (as questions)
- Is Node 22 LTS fine as the runtime? (Assumed yes; CI already uses 22.)
- Do you want a single repo-wide `npm` workspace (`shared`, `server`, `client`)? (Assumed yes.)
- Is a short feature freeze during the port acceptable? (Assumed yes; no mode work starts until parity is proven.)

## Risks
- Behaviour drift (timers, reconnect edge cases, scoring rounding). Mitigation: port tests first, case by case, run the same Playwright suite against both servers.
- Single-threaded event loop blocked by a large drawing payload. Mitigation: payload size cap and stroke-count cap from the Rust validation, ported with the same numbers.
- Memory higher than Rust. Mitigation: measure; cap room count and idle expiry.

## Out of scope
- New features, new modes, protocol changes, UI changes, persistence, clustering.
