# Design

## Context
Needs per-player private assignments (framework `view`), whole-drawing submission (existing), and room reveal (optional-host-screen).

## Goals / Non-Goals
**Goals:** one tested rotation function; reuse drawing validation; reveal via shared cursor.
**Non-Goals:** a scoring engine beyond the favourite vote; moderation service.

## Decisions
- **Rotation:** at step `s` player `p` works on chain `(p - s) mod n` (Latin-square shift), with step count `k <= n`. Players disconnected at a step keep their slot with a placeholder. Alternative: random assignment. Rejected: repeats and own-chain risk need retry logic.
- **Step type by parity:** step 0 text start, odd steps draw, even steps describe, so a chain with k steps starts and ends predictably; if k is even the final item is a description, which the reveal shows as the last word.
- **Per-step deadlines** shrink: later steps get a floor-limited shorter timer (assumed, configurable). 
- **Server stores drafts** only for reconnect (last submission or empty). No autosave of partial strokes in v1.
- **Text input:** shared `sanitizeText` used by every mode (names, guesses, words).
- **Placeholders** are explicit item kinds (`blank`, `autoText`) so the reveal can label them.
- **Favourite vote** is an end stage after the reveal: one vote per player for a chain other than their own, changeable until it closes. Each vote pays every real author in the chain 100 points. It is on by default and `voteSeconds = 0` turns it off.

## Risks / Trade-offs
- Parity rule makes the last item depend on k → show the last item as the "final result" regardless of type.
- 20 chains × 8 items stored in memory → bounded by drawing size cap and room idle expiry.

## Open Questions
- Word filter list: deferrable, ship without filter and log abuse reports? (Ask owner.)
