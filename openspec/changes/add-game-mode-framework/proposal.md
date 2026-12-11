# Proposal

## Why

Phases, scoring and the engine are written for one game. Three more modes are wanted (skribbl, chain), plus 20 players. A mode framework lets each mode plug in without touching room, seat, reconnect, and host logic.

## What Changes

- Split the engine into a mode-independent **room core** (seats, spectators, host role, reconnect, deadlines, chat/reactions, cleanup) and **game modes** behind one interface.
- Move the current Drawful-style loop into `drawful` mode with identical behaviour. It stays the default.
- Add a mode selector to lobby settings (host phone), with per-mode settings and per-mode min/max players.
- Raise room capacity from 8 to 20 (spectators count).
- Generalise snapshots to be per viewer and mode-defined, so hidden information (secret words, other players' pending drawings) never reaches the wrong client.
- Replace the fixed phase enum with a core phase set (`lobby`, `inGame`, `finalScores`) plus mode-owned sub-phases.
- **BREAKING (protocol)**: snapshot and settings shapes change. Client and server ship together; no compatibility layer.

## Capabilities

### New Capabilities
- `game-modes`: mode registry, mode selection, per-mode settings and player limits, mode lifecycle, viewer-scoped snapshots.
- `room-capacity`: seat limit of 20 including spectators, join/leave and late-join rules.
- `drawful-mode`: the existing guess-and-vote game expressed as a mode.

### Modified Capabilities

## Impact
- `server/` engine, `shared/` protocol, client lobby and phase routing, e2e tests, `docs/architecture.md`, `docs/protocol.md`, `.ai/`.
- CPU/RAM: snapshots to 20 clients per tick; need a diff-or-throttle rule (see design). No new port, env var, or volume.

## Assumptions (as questions)
- Does drawful need more than 8 players? (Assumed it works to 20; results staging may need pagination. Confirm in playtest.)
- Is the practice (solo) mode kept? (Assumed yes, as a drawful setting.)
- Minimum players per mode: drawful 3, skribbl 3, chain 3? (Assumed.)
- Are late joiners allowed mid-game as spectators in every mode? (Assumed yes, they become players next game.)

## Risks
- Refactor changes drawful behaviour. Mitigation: ported drawful tests stay unchanged and green.
- Over-general interface that fits only one mode. Mitigation: define it against all three modes on paper first (design) and validate with a stub mode in tests.
- Per-viewer snapshots cost CPU at 20 clients. Mitigation: build snapshots lazily per viewer class, throttle.

## Out of scope
- Implementing skribbl or chain, host-screen changes, redesign.
