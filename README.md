# It's Supposed to Be a Dog

A self-hosted drawing party game. Phones are the controllers, and a TV or any other shared screen is optional. Everyone plays in the browser: no app, no accounts.

- **2 to 20 players**, in the same room or over the internet
- **Three game modes:** Fake It, Live Draw and Draw Chain
- **You need:** a computer or home server running one Node.js or Docker service. Use HTTPS to keep phone screens awake.
- **Language:** English interface and built-in prompts; you can add your own prompts
- **Kid friendly:** every mode can use single easy words
- **A finale worth staying for:** an animated podium with cartoon faces, fireworks, tomatoes and eggs to throw at it, birds to ride that leave their mark, and a pack of cats to set on everyone else

<p align="center"><img src="docs/screenshots/live-draw.gif" alt="Live Draw on the TV: a balloon appears stroke by stroke while players guess" width="640"></p>

## Screenshots

The pictures come from real games with scripted players and doodles.

### Join

<img src="docs/screenshots/tv-lobby.png" alt="TV lobby with a QR code, a room code and three players" width="640"> <img src="docs/screenshots/phone-faces.png" alt="Phone lobby: picking one of 24 cartoon faces" width="200">

### Draw

Phones draw sideways, with fill and erase buckets and your own colors.

<img src="docs/screenshots/phone-drawing.png" alt="Phone drawing screen with a sailing boat" width="420"> <img src="docs/screenshots/phone-colors.png" alt="Drawing tools: colors, brush sizes, fill and erase buckets, undo, close button" width="420">

### Fake It: bluff and vote

<img src="docs/screenshots/tv-guessing.png" alt="A drawing of a snail on the TV while players invent fake titles" width="420"> <img src="docs/screenshots/tv-voting.png" alt="Three possible titles to vote on" width="420">

<img src="docs/screenshots/tv-results.png" alt="Points for the round" width="420">

### The finale

The winner lifts the trophy, second and third place cheer, and everyone else stands beside the podium. Every phone gets buttons for fireworks, tomatoes, eggs, confetti guns and a bird ride (five birds in the sky at most) and a cat attack (six cats, gray and white striped ones included, claw at the other players). The podium stands in front of one of four outdoor photos (Paris, a mountain lake, a beach or a park), picked per game; credits are in `client/src/assets/scenes/CREDITS.md`.

<img src="docs/screenshots/tv-final-scores.png" alt="TV finale: cartoon players on a podium beside a large scoreboard, with a bird overhead and cats attacking, in front of an outdoor photo" width="640"> <img src="docs/screenshots/phone-final-scores.png" alt="Phone finale with the throw and bird buttons" width="200">

### Live Draw: guess against the clock

<img src="docs/screenshots/tv-live-draw.png" alt="The TV showing the live drawing and the guesses" width="640"> <img src="docs/screenshots/phone-guessing.png" alt="Phone guessing screen" width="200"> <img src="docs/screenshots/phone-sounds.png" alt="Sound buttons for players who are not drawing" width="200">

### Draw Chain: see how it went wrong

<img src="docs/screenshots/tv-draw-chain.png" alt="A chain: a boat, its drawing, and what the next player thought it was" width="640">

Then vote for the story that got the most mixed up: tap one to see it, then vote.

<img src="docs/screenshots/tv-chain-vote.png" alt="Three story cards on the TV with thumbnails" width="640"> <img src="docs/screenshots/phone-chain-story.png" alt="A whole story opened on a phone with a vote button" width="200">

## Playing with or without a shared screen

- **With a TV:** open the site on the TV, then join from phones with the room code.
- **Without a TV:** on a phone, enter a name and choose **Host a new game**. Everyone else joins with the code. If you tick the shared-screen box, open `/tv/CODE` on any screen to watch.

## Game modes

- **Fake It** (default): draw a prompt, write fake answers, vote for the truth.
- **Live Draw**: one player draws live, everyone else types guesses against the clock. Faster guesses score more.
- **Draw Chain**: write a word, pass it on to be drawn, pass the drawing on to be described, and so on. At the end the host steps through each chain. Choose the *Whispers* style for long sentences.

**Heckling:** players who are not drawing get a 📢 button with drumrolls, a sad trombone and more, one sound at a time. The host can switch it off in the lobby.

**Easier words for children:** Fake It has word packs under **Prompt pack**, Live Draw has a **Words** setting, and Draw Chain has **Suggested words**. Each offers easy, medium, hard and mixed.

## Your own prompts

The host can paste or import a list of prompts (one per line, or a JSON array) in the lobby. They stay in the room for that game, and the browser remembers the last list for one-tap reuse. Server owners can also offer packs from files, see `docs/deployment.md`.

## Architecture

- `server/` is a TypeScript WebSocket server. It owns rooms, phase transitions, deadlines, prompt assignment, scoring, reconnects, and cleanup.
- `client/` is a Vite + TypeScript app. It has two roles: TV display and phone player.
- Drawings are compact vector stroke documents, not image data URLs.
- Rooms are in-memory and ephemeral. No accounts or database are required for v1.

## Documentation

| Doc | Audience |
|-----|----------|
| [AGENTS.md](AGENTS.md) | AI agents (canonical map + rules) |
| [docs/](docs/README.md) | Architecture, protocol, design, deploy, contributing |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to develop and validate changes |
| [SECURITY.md](SECURITY.md) | Vulnerability reporting |

## Prerequisites

- Node.js 22
- npm

## Local Development

```bash
npm --prefix client ci
npm --prefix client run e2e:install
npm run server:dev
npm run client:dev
```

The Vite dev server proxies `/ws` and `/api` to the server on port `3000`. Open the Vite URL on the TV/display; phones join with the QR/code.

Production-like local run (server serves the built client):

```bash
npm --prefix client run build
npm --prefix server run dev
```

Then open `http://localhost:3000`. Root `package.json` also exposes `client:test`, `client:typecheck`, `server:test`, `e2e`, and `test`.

## Screenshots for this page

Regenerate them after a design change (needs [ImageMagick](https://imagemagick.org)):

```bash
npm --prefix client run build && npm --prefix server run build
node scripts/screenshots/capture.mjs
```

## Validation

Full CI matrix, blast-radius table, and e2e notes: [docs/contributing.md](docs/contributing.md#validation).

```bash
npm run test   # or follow the contributing matrix for a narrower PR
```

## Deployment

The server serves the built client from `client/dist`. Env vars, Docker, deploy health metadata, and PWA cache rules: [docs/deployment.md](docs/deployment.md).

```bash
npm --prefix client ci
npm --prefix client run build
npm --prefix server run build
SUPPOSED_DOG_STATIC_DIR=client/dist node server/dist/server.mjs
```

`GET /api/health` returns server status plus deploy metadata when the host provides it. `GET /` opens the TV display. `GET /join/:roomCode` opens the phone join flow.

To verify a deployed instance:

```bash
curl https://<your-host>/api/health
E2E_BASE_URL=https://<your-host> npm run e2e
```

GitHub Actions runs server and client typecheck, Vitest, client build, and Playwright on pull requests.

## Sounds

The crowd in the finale mixes two CC0 recordings from Freesound: [Loud Applause and Cheering](https://freesound.org/s/480691/) by craigsmith and [Cheering, Whistling](https://freesound.org/s/764164/) by ShangusBurger. The effects (farts, trombone, drumroll and so on) are CC0 recordings listed in [client/src/assets/sfx/CREDITS.md](client/src/assets/sfx/CREDITS.md). Music and the heartbeat are generated in the browser.

## License

MIT — see [LICENSE](LICENSE).

## Origin

Fork of [AstralDrift/draw-party-game](https://github.com/AstralDrift/draw-party-game) at commit `694bcd0`, under the MIT license. The upstream `LICENSE` and copyright line are kept unchanged.

