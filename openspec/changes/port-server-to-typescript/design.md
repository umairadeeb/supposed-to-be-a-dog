# Design

## Context
Rust server: `axum` + `tokio`; rooms in a mutex-guarded map; engine is a state machine in `engine.rs` with tests in `server/src/engine/tests/`. Client talks plain JSON over WebSocket with its own reconnect tokens.

## Goals / Non-Goals
**Goals:** identical behaviour; one language; shared protocol types; small Docker build.
**Non-Goals:** new protocol features; changing wire format; redesigning the engine (that is `add-game-mode-framework`).

## Decisions
- **Transport: `ws` on `node:http`.** The protocol already is plain JSON over raw WebSocket with an app-level reconnect/session layer. `ws` keeps the wire identical, so the current client and Playwright tests carry over. Alternatives: Socket.IO (its own wire protocol and rooms, so the client transport changes and the engine already owns rooms: redundant); Colyseus (state-sync framework with its own schema and client SDK: replaces the authoritative engine and the protocol, a rewrite not a port, and conflicts with the vector-stroke design). Sources reviewed: framework docs and comparison posts; no authoritative 2026 benchmark found, so the choice rests on fit, not speed. Re-check library versions at implementation time.
- **Static serving and health: plain `node:http` handler** (a few routes). Alternative: Fastify/Express. Rejected: extra dependency for 3 routes.
- **Shared protocol: `shared/` source folder** holding constants and the existing TS protocol types and client-side guards; the server adds a Zod schema for inbound messages (replaces serde validation). No npm workspaces: `client/`, `server-ts/` stay separate packages and import `../shared` by relative path, so the client lockfile, CI and Dockerfile do not change until the cut-over. Alternative: npm workspaces. Rejected for now: moves the lockfile and touches CI/Docker for no gain. `server-ts/` is renamed to `server/` when the Rust crate is deleted.
- **Engine shape (revised during the port): a mutable `Room` class that mirrors `engine.rs` method for method** (`server-ts/src/engine.ts`), with `Result` becoming thrown `EngineError`, `BTreeMap` iteration reproduced by sorting keys, and randomness behind `rng.ts`. A faithful port keeps behaviour parity checkable against the 111 ported Rust tests; the pure `(state, event, now)` restructuring moves to `add-game-mode-framework`. Original plan, kept for the framework change: **pure functions `(state, event, now) -> {state, outbound[]}`** with a thin I/O shell owning timers and sockets. Keeps tests deterministic with a fake clock, mirroring the Rust tests, and prepares the mode framework. Alternative: classes with timers inside. Rejected: hard to test.
- **Test port order:** helpers, names, lobby seats, settings, drawing validation, prompts, phases/reconnect, scoring, actions, reactions, host, show, then `main.rs` WebSocket tests as integration tests with real `ws` clients.
- **Cut-over:** run Rust and TS servers side by side on different ports and run Playwright against both until the suite matches; then delete `server/` Rust code in the final task.
- **Lint/format:** existing client ESLint/Prettier config extended to server; TypeScript `strict`.
- **Compatibility:** `MAX_PLAYERS` stays 8 in this change (changed in framework change).

- **Shell decisions (step 3):** no mutex (single thread, handlers are synchronous); per-socket backpressure is `bufferedAmount > 8 MiB` (replaces the Rust 16-message channel); inbound frame cap 1 MiB; per-connection token bucket 40 burst / 20 per second with one `rate_limited` warning; logs carry codes and room codes only; esbuild bundle needs a `createRequire` banner for CommonJS deps.

## Risks / Trade-offs
- Timer drift under load → deadlines stored as absolute ms and checked by a single tick loop per room.
- Node memory baseline above Rust → measure with 5 rooms of 8 bots; record in docs/deployment.md.
- A pre-existing client sends fields the new schema rejects → schema starts permissive (`passthrough` off, but optional fields mirrored 1:1 from `protocol.rs`), verified by parity tests.

## Migration Plan
Keep Rust until parity is signed off (Playwright green on both, bot soak test). Single revert point: the commit that deletes `server/*.rs`. Deployment repo only needs the same image tag mechanism; env var names unchanged from the rebrand.
