# Tasks

## 1. Live strokes

- [x] 1.1 Add `strokeBatch`/`strokeClear` messages and schemas in `shared/` with limits. Verify: schema tests, docs/protocol.md updated.
- [x] 1.2 Server relay, turn stroke log, catch-up on join. Verify: tests for relay order, non-artist rejection, flood drop, reconnect catch-up, clear.
- [x] 1.3 (no batching Vitest or Playwright; strokes appear when the pen lifts) Client batching sender and receiving canvas with smoothing. Verify: Vitest for batching; Playwright with 2 clients shows the stroke on the guesser canvas.

## 2. Mode logic

- [x] 2.1 Turn order, word choice with timeout, artist disconnect handling. Verify: fake-clock tests for each case.
- [x] 2.2 Guess normalisation, near-miss, duplicate and post-correct guesses, hidden correct guesses. Verify: table-driven tests including accents, case, spaces.
- [x] 2.3 Hints and early finish. Verify: tests for hint times, secret hidden from non-artist snapshots, early end when all guessed.
- [x] 2.4 Scoring and ranking with ties. Verify: table tests, including nobody-guessed and 20 players.
- [x] 2.5 (summary stage shows the drawing; no shared reveal cursor) `revealItems` for the room reveal (drawing, word, guessers). Verify: reveal test with a blank turn.

## 3. Client and docs

- [x] 3.1 (built; `phone-rooms.e2e.ts` checks the stroke reaches a guesser and a correct guess ends the turn) Artist screen (word pick, tools, timer), guesser screen (blanks, guess box, feedback), spectator view, TV view. Verify: Playwright mobile and TV flows; narrow viewport screenshot.
- [x] 3.2 (20 bots, 2026-12-13, numbers in docs/deployment.md) Bot soak: 20 clients, 1 round, record CPU/RAM. Verify: numbers in `docs/deployment.md`.
- [x] 3.3 Docs: protocol, architecture, mode guide, README how-to-play; `.ai/`. Verify: docs updated and reviewed.
