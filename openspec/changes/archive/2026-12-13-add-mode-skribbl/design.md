# Design

## Context
Drawings today are whole `DrawingDoc` vectors on 1024x768, submitted once. The drawing canvas component exists in the client.

## Goals / Non-Goals
**Goals:** low-latency, bounded, authoritative relay; reuse `DrawingDoc` stroke format.
**Non-Goals:** raster streaming; WebRTC; voice.

## Decisions
- **Reuse WebSocket JSON** with batched points (about 30 ms flush). Alternative: binary frames. Deferred: JSON is simple and enough at 20 players; revisit if a soak test shows CPU pressure.
- **Server keeps turn stroke log** (bounded) and builds the final `DrawingDoc` from it for the reveal. Alternative: client sends final doc at the end. Rejected: guessers could never catch up and the artist could lie.
- **Normalised guess comparison:** Unicode NFKD, strip accents, lower-case, collapse spaces. Close guess: Levenshtein distance 1 for words 5+ letters.
- **Hints:** reveal letters at fixed fractions of the timer; never reveal more than half.
- **Scoring formula** as constants in one module, tested with a table.
- **Word pool:** reuse existing prompt packs; filter to words of 3 to 20 letters.
- **Mode interface check:** this is the first mode with secrets and streaming; allow `add-game-mode-framework` interface to gain a `onStream` hook, noted as the one permitted revision.

## Risks / Trade-offs
- Relay fan-out 19x per batch → cap points per second per artist; encode points as integer pairs.
- Client smoothing differences cause visual mismatch with final doc → final doc is the server log, so the reveal is exact.

## Open Questions
- Hint timings and scores: tune after the first playtest.
