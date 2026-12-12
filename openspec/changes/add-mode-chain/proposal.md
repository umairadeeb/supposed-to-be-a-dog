# Proposal

## Why

The owner wants "draw and guess" and "Chinese whispers" modes. Both, as described, are the same chain game: each player starts a chain, then the chain passes between players who alternately draw and describe, and all chains are revealed at the end, step by step.

## What Changes

- New `chain` mode with two presets:
  - **Draw and guess**: each player secretly chooses a word or phrase in a timed stage, then draws it; the next player sees only the drawing and writes a guess; the next player draws that guess; and so on.
  - **Whispers**: same engine; the start is a longer sentence (own text or offered prompt) and descriptions are free sentences. (Difference to confirm.)
- Chains pass in a rotation so that each player works on a different chain each step, never on their own chain twice. Number of steps is configurable and capped by player count; default min(players, 8).
- Each step has its own timer; a missing submission is filled with a placeholder.
- End-of-game reveal shows each chain from the first word to the last picture, one item at a time, host-driven (phone-reveal).
- After the reveal, every player votes for a favourite chain (not the one they started). Each vote gives every real author in that chain 100 points. During the reveal each player can also star up to 3 items (not their own); each star gives that item's author 50 points; the owner confirmed they want voting and scoring.

## Capabilities

### New Capabilities
- `chain-mode`: chain assignment, step flow, placeholders, reveal order, presets.

### Modified Capabilities

## Impact
- `shared/` protocol (submit text/drawing for a chain step; per-player assignment view), server mode, client text-entry and drawing-from-prompt screens, reveal items, docs. Depends on `add-game-mode-framework` and `optional-host-screen`. No new port, env var, or volume. Memory: up to 20 chains of up to 20 items with drawings; bounded by existing drawing caps.

## Assumptions (as questions)
- **Are "draw and guess" and "Chinese whispers" the same game for you?** Your two descriptions match. Proposed: one engine, two presets. Say how whispers should differ, or merge.
- Should a player be able to see only the previous item (yes, assumed) and never the chain's earlier items?
- With 20 players, 20 steps is too long. Cap at 8 steps by default (chains skip some players)? 
- What is the first-stage word source: only the player's own text, or also offered prompts? Profanity/abuse filter wanted?
- Odd or small rooms (3 to 4 players): steps equal to player count? (Assumed.)

## Risks
- Rotation bugs give a player their own chain. Mitigation: pure function with property tests for no repeats and full coverage.
- Disconnects mid-chain leave holes. Mitigation: placeholders; remaining chains continue; late joiners are spectators.
- Abusive text. Mitigation: length limit, control-character stripping; moderation filter is a question for the owner.
- Long game at 20 players. Mitigation: step cap and shorter step timers by step index.

## Out of scope
- Custom prompt packs, other languages, saving chains after the room ends, scoring beyond the favourite vote, and per-item votes.
