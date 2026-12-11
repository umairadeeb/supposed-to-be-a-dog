# Tasks

## 1. Live strokes

- [ ] 1.1 Add `strokeBatch`/`strokeClear` messages and schemas in `shared/` with limits. Verify: schema tests, docs/protocol.md updated.
- [ ] 1.2 Server relay, turn stroke log, catch-up on join. Verify: tests for relay order, non-artist rejection, flood drop, reconnect catch-up, clear.
- [ ] 1.3 Client batching sender and receiving canvas with smoothing. Verify: Vitest for batching; Playwright with 2 clients shows the stroke on the guesser canvas.

## 2. Mode logic

- [ ] 2.1 Turn order, word choice with timeout, artist disconnect handling. Verify: fake-clock tests for each case.
- [ ] 2.2 Guess normalisation, near-miss, duplicate and post-correct guesses, hidden correct guesses. Verify: table-driven tests including accents, case, spaces.
- [ ] 2.3 Hints and early finish. Verify: tests for hint times, secret hidden from non-artist snapshots, early end when all guessed.
- [ ] 2.4 Scoring and ranking with ties. Verify: table tests, including nobody-guessed and 20 players.
- [ ] 2.5 `revealItems` for the room reveal (drawing, word, guessers). Verify: reveal test with a blank turn.

## 3. Client and docs

- [ ] 3.1 Artist screen (word pick, tools, timer), guesser screen (blanks, guess box, feedback), spectator view, TV view. Verify: Playwright mobile and TV flows; narrow viewport screenshot.
- [ ] 3.2 Bot soak: 20 clients, 1 round, record CPU/RAM. Verify: numbers in `docs/deployment.md`.
- [ ] 3.3 Docs: protocol, architecture, mode guide, README how-to-play; `.ai/`. Verify: docs updated and reviewed.
