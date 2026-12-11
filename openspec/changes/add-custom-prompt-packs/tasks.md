# Tasks

## 1. Server

- [x] 1.1 (implemented as `Room.promptPool` and `ModeHost.prompts`, plus `shared/packs.ts`) Add shared `PromptSource` (distinct picks, injected RNG, mode length filter) and constants. Verify: unit tests for distinctness, exhaustion, mix-in, filter.
- [x] 1.2 Add `setCustomPack` message (host only) with validation and result counts; store in room; clear on room delete; no entry text in logs. Verify: tests for non-host, duplicates, blanks, too few, too many, oversized frame, host transfer keeps pack.
- [x] 1.3 Make drawful, skribbl and chain take prompts from `PromptSource`; refuse start when the pack is too small. Verify: per-mode test with a 10-entry pack and a game needing more.

- [x] 1.4 Load server packs from `SUPPOSED_DOG_PACKS_DIR` at start (direct children, size and count caps, symlink check, safe logging); expose in the pack list. Verify: tests for unset dir, missing dir, valid `.txt` and `.json`, too-few-entries file, name clash, oversized file, symlink escape.
- [x] 1.5 Document the env var and read-only volume in `docs/deployment.md`; mark clearly as a note for the deployment repo. Verify: doc lists name, default, and example mount.

## 2. Client

- [x] 2.1 (no Playwright test yet) Lobby UI: paste or import `.txt`/`.json`, show kept/dropped counts, select custom or server packs, mix-in toggle. Verify: Playwright mobile test adds a pack and starts a game using it.
- [x] 2.2 Save pack in local storage and re-add with one tap. Verify: Vitest for storage, including cleared storage.

## 3. Docs

- [x] 3.1 Update `docs/protocol.md`, `docs/architecture.md`, README, `.ai/`. Verify: docs describe limits and lifetime.
