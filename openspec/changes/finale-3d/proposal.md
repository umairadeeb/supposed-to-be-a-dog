# Proposal

## Why

The final results page is the party's payoff moment, but its characters and effects are flat SVG moved by CSS. Live 3D gives the podium depth, light and weight, and makes the avatars feel like toys the players own.

## What Changes

- The final results stage (podium, characters, backdrop, all six throwables) renders as live 3D on phones and on the shared screen, with lower graphics quality on phones.
- 24 new avatars replace the current 24. The user approved 14 on a review page; the other 10 are waiting for approval there.
- Every avatar gets a 3D head and its own outfit on a shared body, with champion, cheer and stand animations.
- The four existing outdoor photos stay as distant backdrops behind a 3D ground and podium.
- Lobby, avatar picker and scoreboard faces become pre-rendered pictures of the 3D heads, so faces match everywhere without running 3D there.
- The current 2D finale stays as the automatic fallback when 3D is missing, fails or runs too slowly.
- Names, scoreboard, awards and buttons stay HTML.
- A prototype gate comes first. If the target devices cannot hold the frame-rate floor with 20 players, the change stops or shrinks before the rest is built.

### Out of scope

- Per-round results, reveal, lobby and drawing screens (except the face pictures).
- Protocol messages, scoring, throw limits, sounds and effect timing. Only the list of allowed avatar ids changes.
- Photorealism, full 3D locations, user-made avatars.

### Questions to settle

- Are the last 10 characters approved as shown on the review page?
- Assumed frame-rate floor: 30 fps with 20 players. Not yet confirmed.

### Risks

- The iPad Air 2 (2014) and the old MacBook Air that mirrors to the TV over AirPlay may be too slow for 20 characters plus effects.
- Characters modelled on existing cartoons, film stills or photos could infringe rights in a public repository. The new avatars are original designs that keep only the general idea.
- 24 heads are mostly art work, so quality depends on review rather than on tests.
- Phones download more the first time they reach the finale.

## Capabilities

### New Capabilities

- `finale-show`: the final results stage: who stands where, how it renders in 3D, its throwables, quality levels, fallback and accessibility.

### Modified Capabilities

None.

## Impact

- **Client code:** `client/src/components/finale/`, `client/src/design/finale.css`, finale and TV Playwright tests.
- **Dependencies:** adds `three` and `@react-three/fiber` (client), `@types/three` (dev).
- **Download:** an extra lazy-loaded script, estimated at 200-300 KB compressed, plus 24 small face pictures.
- **Shared code:** the avatar list in `shared/avatars.ts`, which the server uses to validate and assign avatars.
- **Server:** no new port, environment variable or volume, and no meaningful CPU or RAM change. It only serves more static files.
- **Docs:** `docs/architecture.md`, `docs/design.md`, `docs/client-ui.md`, `docs/contributing.md`.
