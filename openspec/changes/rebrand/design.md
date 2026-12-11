# Design

## Context
Old name appears in strings, `package.json`, `Cargo.toml`, Dockerfile, env vars (`DRAW_PARTY_BIND`, `DRAW_PARTY_STATIC_DIR`), and 13 storage key families: client-id, session-token, name, host-token-*, active-host-room, active-player-room, pending-rename, turn-draft, audio, sound, podium, tab, shell-v*.

## Decisions
- **Migrate storage on boot with one table** (`oldKey -> newKey`, prefix match for `host-token-*`). Alternative: keep old keys forever. Rejected: leaves the old name in the code for good.
- **Env vars: new names plus old fallback.** Alternative: hard rename. Rejected: breaks any existing deployment on upgrade; the fallback costs one function. Remove the fallback in a later change once the deployment sets new names.
- **Do rebrand before the TypeScript port** so the port copies final names.
- **Service worker cache name** (`draw-party-shell-v*`) changes: old cache is deleted on activate.

## Risks / Trade-offs
- Migration code is dead weight after everyone migrates → mark with a removal note in the file.
