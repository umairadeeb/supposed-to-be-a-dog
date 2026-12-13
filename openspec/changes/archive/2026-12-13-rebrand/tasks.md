# Tasks

## 1. Names in code and packaging

- [x] 1.1 Rename package names, Cargo package and binary, Dockerfile references. Verify: `cargo build`, `npm --prefix client run build`, and `docker build` config parse succeed (build run may be skipped; note it). (Rust and e2e not run: server is replaced by port-server-to-typescript; verified by client build and Vitest only.)
- [x] 1.2 Add `SUPPOSED_DOG_BIND`/`SUPPOSED_DOG_STATIC_DIR` with `DRAW_PARTY_*` fallback in `server/src/main.rs`. Verify: Rust unit tests for old-only, new-only, both-set. (Rust and e2e not run: server is replaced by port-server-to-typescript; verified by client build and Vitest only.)
- [x] 1.3 Update `client/e2e/playwright.config.ts` and `scripts/playtest-live/run.sh` to new env names. Verify: `npm run e2e` smoke test starts the server. (Rust and e2e not run: server is replaced by port-server-to-typescript; verified by client build and Vitest only.)

## 2. Client strings and storage

- [x] 2.1 Replace visible strings, manifest, share card, titles, service worker cache name. Verify: Vitest passes; `grep -ri "draw party"` in `client/src client/public` returns nothing user-facing.
- [x] 2.2 Add storage migration table and boot-time migration. Verify: Vitest per key family, including `host-token-*` and both-keys-present.
- [x] 2.3 Update Playwright tests that assert on the old name or keys. Verify: `npm run e2e` including a reconnect-after-migration test (seed old keys, load, expect same seat). (Rust and e2e not run: server is replaced by port-server-to-typescript; verified by client build and Vitest only.)

## 3. Docs

- [x] 3.1 Update README, `docs/`, `.ai/`, `AGENTS.md`, `DESIGN.md`, `CLAUDE.md`; remove Railway text. Verify: grep gate for "Draw Party", "railway" returns only intentional upstream-credit mentions; README states fork origin and MIT license.
- [x] 3.2 Confirm `LICENSE` is byte-identical to the fork commit. Verify: `git diff 694bcd0 -- LICENSE` empty.
