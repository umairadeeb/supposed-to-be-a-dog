# Design

## Context
Roles today: `display` and `player`; `createRoom` accepted from display only; the first connected phone is host. Results already stage tally, best fake, truth, standings.

## Goals / Non-Goals
**Goals:** phone-created rooms; screen optional; same reveal for all clients.
**Non-Goals:** new reveal content per mode (modes supply items); auth.

## Decisions
- **Reveal cursor lives in room state** (`reveal: {items, index, autoAdvance}`), set by host events and broadcast in snapshots. Modes provide `revealItems(state)`; drawful, chain and skribbl each return their items. Alternative: client-local cursor. Rejected: clients drift and the TV cannot follow.
- **Host screen flag** is a room property (`hostScreen: boolean`) used only for UI hints and lobby text. The server does not depend on it; a display can attach either way. Alternative: enforce one display. Rejected: unneeded.
- **Display role** keeps its own connection class, excluded from seat count, receives the same viewer-scoped snapshot as a spectator.
- **Creation rate limits and code space:** 4-letter codes from a reduced alphabet are guessable on the internet. Use at least 5 characters and per-source join throttling; keep codes short enough to type on a phone. Needs confirmation of acceptable length (question below).
- **Internet exposure:** reverse proxy provides TLS; the app adds origin allow-list via an optional env var `SUPPOSED_DOG_ALLOWED_ORIGINS` (default: same origin only). This is a new env var to flag to the deployment repo; default needs no change.

## Risks / Trade-offs
- Mirrored reveal on phones doubles render work → render canvases only for the current item.
- Host idle blocks reveal → auto-advance option and host transfer.

## Open Questions
- Room code length (4, 5, or 6)? Deferrable: start at 5, adjustable by constant.


## Implementation notes

- Room codes stay four letters. Join throttling per source (10 failures a minute, then a one-minute block), a creation limit of 6 rooms a minute per source and a 200-room cap replace longer codes.
- Attach is `/tv/CODE` and needs no token. A viewer display cannot control the room.
