# Proposal

## Why

The fork is called "Draw Party" everywhere. The product is "It's Supposed to Be a Dog". Renaming first keeps all later changes from touching names twice.

## What Changes

- Replace the visible name in UI, share card, web manifest, page titles, README, docs, `.ai/`, `AGENTS.md`, `DESIGN.md`, `CLAUDE.md`.
- Rename package and binary names (`draw-party-*` to `supposed-to-be-a-dog-*`).
- Add new env vars `SUPPOSED_DOG_BIND` and `SUPPOSED_DOG_STATIC_DIR`. Keep `DRAW_PARTY_BIND` and `DRAW_PARTY_STATIC_DIR` as fallbacks.
- Rename `draw-party-*` browser storage keys to `supposed-dog-*`. On first load, migrate old values to new keys, then remove old keys.
- Remove Railway-specific deployment text (not the owner's deployment).
- Keep `LICENSE` untouched.

## Capabilities

### New Capabilities
- `branding`: product name, identifiers, env var and storage-key compatibility.

### Modified Capabilities

## Impact

- Client: `client/src` (strings, storage keys), `client/public` (manifest), `client/index.html`, `package.json`.
- Server: `server/Cargo.toml`, env var reading in `server/src/main.rs`, Dockerfile.
- Docs: README, `docs/`, `.ai/`, `AGENTS.md`, `DESIGN.md`, `scripts/playtest-live/run.sh`.
- No new port, volume, or CPU/RAM. New env var names (old ones still work), so existing deployments keep running.
- Browser-visible: existing players keep name and session through storage migration.

## Assumptions (as questions)
- Is the short name "Supposed to Be a Dog" acceptable in tight UI spots? 
- Is the logo/wordmark part of this change, or of redesign-ui? (Assumed: redesign-ui.)

## Risks
- Missed storage key loses a reconnect token: players drop out of a live room once. Mitigation: one migration table covering every key, with a unit test per key.
- Docs and e2e tests with hard-coded old strings fail. Mitigation: grep gate in tasks.

## Out of scope
- Visual redesign, new logo, new features, server language port.
