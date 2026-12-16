# Contributing

Thanks for helping with It's Supposed to Be a Dog. Keep changes small, reviewable, and tested near the behavior you touch.

## Prerequisites

- **Node.js 22** (matches CI)
- npm (comes with Node)

## Repo layout

| Path | Role |
|------|------|
| `server/` | Authoritative TypeScript game server |
| `client/` | Vite + React + TypeScript TV/player app |
| `docs/` | Progressive documentation |
| Root `package.json` | Thin script facade (`client:dev`, `server:dev`, `e2e`, `test`) |

Prefer root scripts when they exist; app packages still live under `client/`.

## Local development

```bash
npm --prefix client ci
npm --prefix client run e2e:install   # Playwright browsers, once
npm run server:dev                    # server on :3000
npm run client:dev                    # Vite; proxies /ws and /api to :3000
```

Open the display at the Vite URL or `http://localhost:3000` after a full build. See [deployment.md](deployment.md) for production-like runs.

## Validation

Full matrix (same as CI):

```bash
npm --prefix server run typecheck
npm --prefix server test
npm --prefix client run typecheck
npm --prefix client test -- --run
npm --prefix client run build
npm run e2e
```

Match blast radius for narrow PRs:

| Change | Validate with |
|--------|----------------|
| Engine / scoring | `npm --prefix server test` (+ engine tests) |
| WebSocket / reconnect / health / static | `npm --prefix server test` (incl. `app-tests/`) |
| Client logic / protocol | `npm --prefix client test -- --run` + typecheck |
| UI / layout / touch | Relevant Playwright e2e (include mobile phone contexts) |
| Couch loop UX (join → rematch on phones + TV) | `npm run e2e:couch-loop` before a living-room playtest |
| Living-room playtest (real phones + TV on LAN) | `npm run playtest:local` — binds `0.0.0.0:3000`; open the printed LAN URL on the TV so QR join works on phones |
| Live deploy smoke (production URL) | `npm run playtest:live` — checks `/api/health`, then runs `e2e:couch-loop` against `PLAYTEST_URL` (default production) |
| TV / display layout | `npm run e2e:tv` (geometry) + `npm run e2e:tvbro` (WebView-shaped pixel baselines). Optional: `npm run review:tv` / `review:tvbro` galleries; local APK truth via `npm run review:tvbro:device` |
| Protocol constants/messages | `shared/` + `server/src/messages.ts` + tests above |
| Docs only | Link walk + constant accuracy vs code |

`npm run e2e` builds the client, starts the server on `127.0.0.1:3100`, and runs Playwright. Chromium runs the full suite; WebKit runs the focused phone smoke. Set `E2E_PORT` or `E2E_BASE_URL` as needed.

The phone smoke covers joining, optional lobby help, drawing draft recovery after refresh, drawing submission, fake titles, voting, and results with external requests blocked. Run it in both engines after phone flow changes:

```bash
npm --prefix client run e2e:install  # Chromium and WebKit, once
npm run e2e -- phone-smoke.e2e.ts
```

WebKit phone contexts exercise the browser engine with a touch viewport. Real phone keyboard behavior, background sleep, and network switching still require a physical-device playtest.

### TV layout gate (living-room / TV Bro)

Geometric Playwright checks catch the failure modes that pixel snapshots miss on glass UI: clipped hero type, overlapping Players copy, oversized QR/code, and mid-game panels that force page scroll.

A separate **TV Bro pixel preview** suite runs Chromium profiled like TV Bro’s default Android System WebView (Blink) — 4K included — and asserts against committed Linux screenshot baselines. That is WebView-shaped CI preview, **not** the TV Bro APK. For APK truth, use the local Android TV emulator harness.

```bash
npm run e2e:tv              # geometric empty + populated lobby + drawing/guessing
npm run e2e:tvbro           # WebView-shaped pixel baselines (incl. 4K)
npm run review:tv           # geometry + client/artifacts/tv-review/index.html
npm run review:tvbro        # pixels + same gallery path when TV_REVIEW=1
open client/artifacts/tv-review/index.html

# Optional local APK preview (Android SDK + Android TV AVD required; not CI / not a git hook):
npm run review:tvbro:device
open client/artifacts/tvbro-device/index.html
```

Regenerate Linux pixel baselines after intentional display CSS changes:

```bash
npm run e2e:tvbro -- --update-snapshots
```

Commit only Linux (`*-chromium-linux.png`) baselines — they are what CI compares. If local Linux still drifts from `ubuntu-latest`, download `playwright-test-results` from a failing CI run and replace the mismatched `*-actual.png` files into `client/e2e/tv-bro-visual.e2e.ts-snapshots/` (rename to `*-chromium-linux.png`). Do not commit macOS snapshots as CI truth. Pixel assertions are soft, so a single failing CI run attaches an `*-actual.png` for every changed shot, not just the first.

CI runs the full e2e suite (geometry + pixel preview) with `TV_REVIEW=1` and uploads the gallery as the `tv-layout-review` artifact.

Device harness setup: [`scripts/tvbro-device/README.md`](../scripts/tvbro-device/README.md) (requires Android TV AVD + an already-running It's Supposed to Be a Dog server).

### 3D finale

Open `/?finale3d` on any device to measure the finale stage without a room: choose 3 or 20 characters and a quality level, throw everything, wait two seconds, and read the frame rate. The target is 30 fps or more with 20 characters.

After changing a head in `client/src/components/finale3d/cast.ts`, render the still faces again and commit them:

```bash
node scripts/faces/render.mjs
```

Browser tests use the flat stage, because CI has no graphics card. `client/e2e/finale-3d.e2e.ts` switches 3D on.

## Design and protocol

- UI work: follow [design.md](design.md) and [client-ui.md](client-ui.md). CSS belongs under `client/src/design/`.
- Protocol work: update `shared/` (and `server/src/messages.ts` for inbound messages), then [protocol.md](protocol.md).
- Architecture / scoring: keep [architecture.md](architecture.md) aligned with the engine.

## Pull requests

- Prefer focused PRs with tests close to the changed behavior.
- Use the GitHub PR template checklist.
- Do not reintroduce client-owned phase transitions or peer-to-peer room authority.
- Spectators consume `MAX_PLAYERS` seats; disconnected players must not block progress once connected eligible players have submitted.

## Security

See [../SECURITY.md](../SECURITY.md). v1 is ephemeral (no accounts or database).
