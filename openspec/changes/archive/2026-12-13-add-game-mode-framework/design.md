# Design

## Context
Today `engine.rs` holds rooms, seats, host, timers, drawful phases and scoring together. Tests in `engine/tests/`. After the port the engine is pure functions `(state, event, now) -> {state, outbound}`.

## Goals / Non-Goals
**Goals:** one mode interface that skribbl and chain can implement; zero drawful behaviour change; 20 seats.
**Non-Goals:** new modes; UI redesign; persistence.

## Decisions
- **Interface (sketch).** `GameMode { id; meta{name, description, min, max}; settingsSchema; start(ctx): ModeState; onEvent(state, playerId, event, ctx): ModeState; onDeadline(state, ctx): ModeState; view(state, viewer): ModeView; isFinished(state) }`. `ctx` gives players, clock, prompts, RNG (injectable for tests), and a `schedule(deadline)` helper. Core owns lobby, seats, host, reconnect, cleanup; mode owns everything between start and final scores.
- **Phases:** core phases `lobby | inGame | finalScores`; the mode supplies a `stage` string and a typed `view`. Client has one renderer per mode, selected by `mode`. Alternative: keep one global phase enum and add cases per mode. Rejected: grows without bound and leaks one mode's states into others.
- **Per-viewer snapshots** built by `mode.view(state, viewer)`. Alternative: broadcast one snapshot and hide client-side. Rejected: leaks secrets; e.g. skribbl word.
- **Throttle:** snapshots sent on state change only; at most once per 100 ms per room; live-stroke messages (later change) bypass snapshots.
- **Mode settings** stored in `room.settings.modeSettings[modeId]`, validated by the mode's schema; switching mode keeps other modes' settings.
- **Randomness and clock injected** for deterministic tests.
- **Validation of interface:** a stub `echo` mode in tests proves a mode can be added without touching core.
- **Capacity:** `MAX_PLAYERS=20` in shared constants; modes may cap lower. Spectators count.

## Risks / Trade-offs
- Per-viewer snapshots multiply serialisation at 20 clients → cache by viewer class (host/player/spectator/drawer) and build lazily.
- Interface drift → two further modes will prove it; allow one interface revision in each mode change.

## Migration Plan
Land core split behind unchanged drawful tests first (steps 1 to 2), then add selection and capacity. Revert by commit; no data migration (rooms are in memory).

## Open Questions
- Should the mode list order be fixed or host-sortable? (Deferrable; fixed order assumed.)
