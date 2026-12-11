# Tasks

## 1. Core logic

- [ ] 1.1 Rotation function with property tests (no own chain after step 0, no repeats, full coverage, n from 3 to 20, k from 2 to n). Verify: test run.
- [ ] 1.2 Shared `sanitizeText` and step item types (`text`, `drawing`, `blank`, `autoText`) in `shared/`. Verify: schema and sanitize tests (control chars, length, whitespace).
- [ ] 1.3 Mode state machine: start stage, alternating steps, deadlines, placeholders, disconnect skip, reconnect snapshot. Verify: fake-clock tests for never-submit, reconnect mid-step, host leaves, late joiner is spectator, 3 and 20 players.
- [ ] 1.4 Presets `drawAndGuess` and `whispers` with distinct limits and prompts. Verify: tests per preset.
- [ ] 1.5 `revealItems` in chain order; optional favourite vote. Verify: reveal order test with placeholders.

## 2. Client

- [ ] 2.1 Start-word screen, describe-drawing screen (shows previous drawing only), draw-from-text screen. Verify: Playwright mobile test of a 3-player full game.
- [ ] 2.2 Chain reveal on phone and TV using the shared reveal cursor. Verify: e2e with host plus 2 followers and TV.
- [ ] 2.3 Soak: 20 bot clients, default cap. Verify: CPU/RAM in `docs/deployment.md`.

## 3. Docs

- [ ] 3.1 Update protocol, architecture, README how-to-play, `.ai/`. Verify: docs reviewed.
