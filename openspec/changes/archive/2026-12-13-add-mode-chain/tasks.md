# Tasks

## 1. Core logic

- [x] 1.1 Rotation function with property tests (no own chain after step 0, no repeats, full coverage, n from 3 to 20, k from 2 to n). Verify: test run.
- [x] 1.2 Shared `sanitizeText` and step item types (`text`, `drawing`, `blank`, `autoText`) in `shared/`. Verify: schema and sanitize tests (control chars, length, whitespace).
- [x] 1.3 Mode state machine: start stage, alternating steps, deadlines, placeholders, disconnect skip, reconnect snapshot. Verify: fake-clock tests for never-submit, reconnect mid-step, host leaves, late joiner is spectator, 3 and 20 players.
- [x] 1.4 Presets `drawAndGuess` and `whispers` with distinct limits and prompts. Verify: tests per preset.
- [x] 1.5 `revealItems` in chain order, then a favourite vote (one vote per player, not their own chain; 100 points to each real author per vote; `voteSeconds` 0 skips it). Verify: reveal order test with placeholders.

## 2. Client

- [x] 2.1 (screens built; `phone-rooms.e2e.ts` plays a 3-phone game to the end of the reveal) Start-word screen, describe-drawing screen (shows previous drawing only), draw-from-text screen. Verify: Playwright mobile test of a 3-player full game.
- [x] 2.2 (built; covered by the same e2e, host plus 2 phones, no TV) Chain reveal on phone and TV using the shared reveal cursor. Verify: e2e with host plus 2 followers and TV.
- [x] 2.3 (20 bots, 2026-12-13, numbers in docs/deployment.md) Soak: 20 bot clients, default cap. Verify: CPU/RAM in `docs/deployment.md`.

## 3. Docs

- [x] 3.1 Update protocol, architecture, README how-to-play, `.ai/`. Verify: docs reviewed.
