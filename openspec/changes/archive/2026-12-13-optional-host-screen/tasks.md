# Tasks

## 1. Server

- [x] 1.1 Allow `createRoom` from phone role with `hostScreen` flag; keep display-created rooms with first-phone host claim. Verify: tests for phone create, display create, non-claimed host.
- [x] 1.2 Display attach/detach without seat use, at any phase. Verify: tests for join late, drop mid-round, rejoin, 20 players plus display.
- [x] 1.3 (RevealCursor helper and `ModeHost.isHost`; wired up by the mode changes) Reveal state: `revealItems` in mode interface, host-only step/back/skip/auto-advance, empty-item labelling. Verify: tests for host-only control, reconnect at item N, missing submission.
- [x] 1.4 Join throttling per source and longer room codes; origin allow-list env var. Verify: tests for cool-down, code format, rejected origin. Document the new env var in `docs/deployment.md`.

## 2. Client

- [x] 2.1 (`phone-rooms.e2e.ts` creates a room on a phone and plays without a TV) Home screen: create or join; creation dialog with host screen toggle. Verify: Playwright mobile test creates a room without a TV and plays to results.
- [x] 2.2 (phone-rooms.e2e.ts plays the Draw Chain reveal with a host and two followers) (reveal screens arrive with the modes) Phone reveal screen with host controls and follower view. Verify: Playwright with host plus 2 followers; narrow viewport screenshot check.
- [x] 2.3 (`phone-rooms.e2e.ts` attaches a TV by code and checks the unknown-room error; no drop/rejoin e2e) TV attach flow (enter code) and TV follower view. Verify: `npm run e2e:tv`, `e2e:tvbro` include attach, drop, rejoin.

## 3. Docs

- [x] 3.1 Update `docs/protocol.md`, `docs/architecture.md`, `docs/deployment.md`, `.ai/`, `AGENTS.md`, README (how to play with and without a screen). Verify: docs describe both flows; links checked.
