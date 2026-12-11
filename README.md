# It's Supposed to Be a Dog

Open-source Drawful-style party drawing for a TV and phones.

The TV browser creates a room and shows a join code. Each player joins from a phone, draws a prompt, submits fake guesses for other drawings, votes for the real prompt, and scores points for correct votes and convincing fake answers.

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

GitHub Actions runs server and client typecheck, Vitest, client build, and Playwright on pull requests and pushes to `main`.

## License

MIT — see [LICENSE](LICENSE).

## Origin

Fork of [AstralDrift/draw-party-game](https://github.com/AstralDrift/draw-party-game) at commit `694bcd0`, under the MIT license. The upstream `LICENSE` and copyright line are kept unchanged.

## Playing with or without a shared screen

- **With a TV:** open the site on the TV, then join from phones with the room code.
- **Without a TV:** on a phone, enter a name and choose **Host a new game**. Everyone else joins with the code. If you tick the shared-screen box, open `/tv/CODE` on any screen to watch.

## Game modes

- **Fake It** (default): draw a prompt, write fake answers, vote for the truth.
- **Live Draw**: one player draws live, everyone else types guesses against the clock. Faster guesses score more.
- **Draw Chain**: write a word, pass it on to be drawn, pass the drawing on to be described, and so on. At the end the host steps through each chain. Choose the *Whispers* style for long sentences.

## Your own prompts

The host can paste or import a list of prompts (one per line, or a JSON array) in the lobby. They stay in the room for that game, and the browser remembers the last list for one-tap reuse. Server owners can also offer packs from files, see `docs/deployment.md`.
