# Deployment

The server serves the built client from `client/dist`. Static-only hosting is not enough: gameplay requires the WebSocket server.

## Environment variables

| Variable | Purpose | Default / notes |
|----------|---------|-----------------|
| `SUPPOSED_DOG_BIND` | Listen address | `127.0.0.1:3000` locally; Docker sets `0.0.0.0:3000` |
| `SUPPOSED_DOG_STATIC_DIR` | Built client directory | `client/dist` (Docker: `/app/client/dist`) |
| `SUPPOSED_DOG_ALLOWED_ORIGINS` | Optional comma-separated list of extra browser origins allowed to open a WebSocket. Same-origin only when unset | Needed only if the page and server are on different origins |
| `SUPPOSED_DOG_TRUST_PROXY` | Set to `1` to take the client address from `X-Forwarded-For` for join and room-creation throttling | Set behind a reverse proxy, otherwise all players share the proxy address |
| `DRAW_PARTY_BIND`, `DRAW_PARTY_STATIC_DIR` | Legacy names, read only when the matching `SUPPOSED_DOG_*` variable is unset | Remove once deployments use the new names |
| `RAILWAY_GIT_COMMIT_SHA` / `GIT_SHA` | Health `gitSha` | Optional |
| `RAILWAY_GIT_BRANCH` / `GIT_BRANCH` | Health `gitBranch` | Optional |
| `RAILWAY_DEPLOYMENT_ID` / `DEPLOYMENT_ID` | Health `deploymentId` | Optional |
| `RAILWAY_ENVIRONMENT_NAME` / `ENVIRONMENT_NAME` | Health `environmentName` | Optional |

E2E helpers (client scripts, not the game server):

| Variable | Purpose |
|----------|---------|
| `E2E_PORT` | Local server port for Playwright (default `3100`) |
| `E2E_BASE_URL` | Run e2e against an already-running deployment |

## Local production-like run

```bash
npm --prefix client ci
npm --prefix client run build
npm --prefix server run build
SUPPOSED_DOG_STATIC_DIR=client/dist node server/dist/server.mjs
```

Open `http://localhost:3000` for the TV display. Phones use the QR/code or `/join/:roomCode`.

## Docker

Root `Dockerfile` builds the client (Node 22), bundles the Node server with esbuild, and runs `node server.mjs` as the non-root `node` user with:

- `SUPPOSED_DOG_STATIC_DIR=/app/client/dist`
- `SUPPOSED_DOG_BIND=0.0.0.0:3000`
- port `3000` exposed

## Docker Compose and Komodo

`compose.yaml` builds the root `Dockerfile` and runs one container, with a healthcheck on `/api/health` and a read-only filesystem.

| Variable (set in the Komodo stack environment) | Purpose | Default |
|---|---|---|
| `SUPPOSED_DOG_PORT` | Host port that Nginx Proxy Manager forwards to | `3000` |
| `SUPPOSED_DOG_PACKS_HOST_DIR` | Host folder of prompt packs, mounted read-only | `./packs` |

1. In Komodo, create a Stack from this Git repository with `compose.yaml` as the compose file, and deploy it. Komodo builds the image on the server.
2. Set `SUPPOSED_DOG_PACKS_HOST_DIR` to an absolute path outside the stack's checkout, so a fresh clone cannot remove your packs. See [Server prompt packs](#server-prompt-packs-optional) for the file format.
3. In Nginx Proxy Manager, add a Proxy Host that forwards `http` to the Docker host and `SUPPOSED_DOG_PORT`. Turn on **Websockets Support**, request a certificate and turn on **Force SSL**.

Every screen shows the deployed commit (short SHA) bottom right, read from `.git` at image build time. It says `dev` if the build had no `.git`.

HTTPS is needed for phones to keep their screens awake. The stack trusts `X-Forwarded-For`, so the published port must be reachable only by the proxy and your own network.

## HTTP routes

| Route | Role |
|-------|------|
| `GET /` | TV display SPA |
| `GET /join/:roomCode` | Phone join SPA shell |
| `GET /api/health` | Liveness + optional deploy metadata |
| `GET /ws` (upgrade) | Game WebSocket |

## PWA and caching

Production should serve `client/dist` from the same origin as `/ws` and `/api/*` so `sw.js`, `manifest.webmanifest`, and hashed assets share origin.

The build includes the game's WOFF2 fonts as hashed `/assets/` files, so typography needs no external Google Fonts access. Serve `/font-licenses.txt` with the built client to retain the fonts' SIL Open Font License notices. Font assets use the existing built-asset cache behavior.

Local HTTP play on a LAN uses cryptographically random UUIDs through `crypto.getRandomValues` when the browser's secure-context-only `crypto.randomUUID` is unavailable. HTTPS remains the production setup; this fallback does not change session-token validation.

The service worker may cache the app shell and built assets. It must keep live game routes **network-first**:

- do not cache `/api/*`
- do not cache `/ws`

## Deployment smoke

Confirm the deployed commit, then optionally run e2e against the public URL:

```bash
curl https://<your-service>/api/health
E2E_BASE_URL=https://<your-service> npm run e2e
```

GitHub Actions runs server and client typecheck/Vitest, client build, and Playwright on pull requests.

## Load check (TypeScript server)

`scripts/soak/soak.mjs` plays full games with bots against a running server:

```bash
cd server && npm run build && SUPPOSED_DOG_BIND=127.0.0.1:3198 node dist/server.mjs &
SERVER_PID=$! node scripts/soak/soak.mjs ws://127.0.0.1:3198/ws 5 8
```

`MODE=skribbl` or `MODE=chain` plays those modes.

One room of 20 bots on the same laptop: Live Draw took 52 s with **peak RSS about 120 MB** and 3 s CPU; Draw Chain (4 steps, 80 reveal items) took 82 s with **peak RSS about 280 MB** and 2.5 s CPU.

Measured on a laptop (Node 26, macOS), 5 rooms of 8 bots each, one full round with dense drawings (40 strokes of 150 points per player): 74 s wall time, **peak RSS about 260 MB**, **about 3.4 s CPU** in total. Treat the RSS as an upper bound: V8 does not collect garbage eagerly when memory is free. If the host is tight on memory, cap the heap with `NODE_OPTIONS=--max-old-space-size=128`.

## Server prompt packs (optional)

Note for the deployment repository. Set `SUPPOSED_DOG_PACKS_DIR` to a directory of `.txt` files (one prompt per line) or `.json` files (an array of strings). The server reads direct children at start, up to 50 files of at most 32 KB each, with at least 10 entries and 60 characters per entry; symlinks, folders and other extensions are skipped, and problems are logged by file name only. Each pack appears to hosts as `server:<file name>`. Edit the file and restart to change a pack. Unset means no change. Example read-only mount: `-v /srv/dog-packs:/packs:ro -e SUPPOSED_DOG_PACKS_DIR=/packs`.
