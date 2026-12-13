# Design

## Context
Built-in packs are static server data, chosen by `promptPackId` in room settings. Prompt length is bounded by `MAX_GUESS_LEN`. After the framework change, modes get prompts from one shared prompt source.

## Goals / Non-Goals
**Goals:** custom lists with no server storage or new volume; one validation path; one prompt source for all modes.
**Non-Goals:** account-bound or shared packs; moderation.

## Decisions
- **Pack sent by the host client over the WebSocket, validated on the server, held in the room object.** Alternative: files on a mounted volume. Rejected: new volume for the deployment repo and cleanup logic, for a small gain.
- **Persistence in the host's local storage** (key `supposed-dog-custom-pack`), re-sent with one tap. Alternative: re-paste each game. Rejected: poor use.
- **Pack id `custom`** added to the pack list; built-in ids unchanged. A "mix with built-in" flag (default off) is a room setting.
- **Shared `PromptSource` selects distinct entries per game**, shuffled with the injected RNG. Mode length rules filter entries (skribbl words 3 to 20 letters).
- **Sanitisation reuses `sanitizeText`** from the chain change; if that lands later, this change owns it and chain imports it.
- **Limits** in shared constants: 10 to 500 entries, 60 chars each, total pack size under 32 KB so a frame cap covers it.

- **Server packs are plain files read at start from `SUPPOSED_DOG_PACKS_DIR`** (`.txt` or `.json` array of strings), validated by the same function as host packs. Operator edits the file and restarts the container. Alternatives: an in-app save feature (needs a writable volume, host auth and an edit UI, so rejected for now); a database (violates the no-database constraint). Optional hot reload is skipped: restart is enough.
- **Deployment impact:** optional env var `SUPPOSED_DOG_PACKS_DIR` and an optional read-only volume mount. Unset means no change for the existing deployment.
- **Server pack ids** are `server:<filename without extension>` so they cannot clash with built-in or `custom` ids. File names are not trusted: only read direct children of the directory, no symlink follow outside it, size limit 32 KB per file.

## Risks / Trade-offs
- Path traversal or huge files in the packs directory → read only direct children, resolve and check the path stays inside, cap file size and count (50 files).
- Local storage may be cleared → user re-imports; nothing breaks.
- Filtering per mode can leave too few entries → show per-mode usable counts in the UI.

## Open Questions
- None open. 60 characters per entry is confirmed.
