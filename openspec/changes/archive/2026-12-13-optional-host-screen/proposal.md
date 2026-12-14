# Proposal

## Why

Only a TV display can create a room today (`display_only` error). The owner wants a phone to create a room and choose whether a shared host screen is used. Without a screen, players must see reveals on their own phones.

## What Changes

- Any phone can create a room. At creation the creator picks **host screen mode**: with TV (a display joins and shows the shared view) or without (phone-only).
- The creator is the host. The TV, when used, joins by room code as a display role and is not a controller.
- Phone-only play: each phone shows what the TV would show (lobby, timers, reveals, standings).
- Reveal is shown **one drawing at a time**. The host phone steps through (next/back/skip); everyone follows the host's position. With a TV, the TV shows the same position.
- A TV can join, leave, or be absent at any time without ending the game. The host can attach a TV later with the room code.
- Display-originated `createRoom` stays supported (TV creates, a phone claims host), so the old flow is not removed.
- **BREAKING (protocol)**: `createRoom` is allowed from phone role and carries `hostScreen: boolean`.

## Capabilities

### New Capabilities
- `room-creation`: who may create a room, host screen choice, display attach/detach.
- `phone-reveal`: shared, host-driven step-by-step reveal viewable on any client.

### Modified Capabilities

## Impact
- Server session roles and room creation; `shared/` protocol; client home screen (create vs join), lobby, reveal screens on phone layout; e2e (mobile only flow); docs. No new port, env var, or volume.
- CPU/RAM: reveal drawings sent to up to 20 phones; reuse existing stroke documents (small).

## Assumptions (as questions)
- Can a display join later in a phone-only room? (Assumed yes.)
- Does a TV-mode room let players also see the reveal on their phones? (Assumed yes, mirrored, so a failed TV never blocks play.)
- Should the host be able to hand the host role to a chosen player? (Assumed yes: simple "make host" action.)
- Is the room code the only join secret? (Assumed yes for LAN; for internet exposure see design.)

## Risks
- Phones with small screens render drawings poorly. Mitigation: fit-to-width canvas, tested on narrow viewport.
- Reveal pacing stalls if the host phone idles. Mitigation: host can enable auto-advance with a timer; host loss triggers host transfer (game-modes spec).
- Room-code guessing on the internet. Mitigation: rate limit joins per IP and code entropy check (see design).

## Out of scope
- Accounts, persistent rooms, new modes, visual redesign.
