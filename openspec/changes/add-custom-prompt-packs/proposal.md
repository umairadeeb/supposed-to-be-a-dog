# Proposal

## Why

Prompts and words come only from built-in packs (`promptPackId` in room settings, static data in the server). The owner wants to play with their own: family jokes, themes, in-jokes.

## What Changes

- The host can add a **custom pack** in the lobby by pasting one entry per line, or importing a `.txt`/`.json` file. It is a room setting, selectable next to the built-in packs.
- **Server packs:** the operator drops pack files (`.txt` one entry per line, or `.json`) into a folder named by new env var `SUPPOSED_DOG_PACKS_DIR`. The server loads them at start and lists them next to the built-in packs for every host. Read-only for the app; no in-app editing.
- A host-entered pack lives in room memory only and ends with the room. The host's browser also saves it in local storage so it can be re-added with one tap next game. No server storage.
- All modes draw from the selected pack: drawful prompts, skribbl words, chain start prompts (when offered).
- Server validates every entry (trim, length, control chars, duplicates, count limits).
- English only stays; the pack is whatever text the host enters.

## Capabilities

### New Capabilities
- `custom-prompt-packs`: creating, validating, selecting, and using a host-provided pack.

### Modified Capabilities

## Impact
- `shared/` protocol (settings carry the custom list or a `setCustomPack` message), server settings and prompt selection, client lobby settings UI and storage, docs. Depends on `add-game-mode-framework` (per-mode settings and shared prompt source). **New env var `SUPPOSED_DOG_PACKS_DIR` (optional, unset means built-in packs only) and an optional read-only volume mounted there. Tell the deployment repo.** No new port. Memory: capped pack size per room and per server pack (small).

## Assumptions (as questions)
- Is paste/import per game, saved only in the host's browser, enough? Or do you want packs saved on the server (needs a new volume in the deployment repo)? (Assumed browser-only.)
- Confirmed: host-browser saving, plus server packs. Is operator-managed files in a folder what you meant by "add serverside"? Saving from inside the app would need a writable volume and a host login, which is not planned. (Assumed files.)
- Should any player be able to add entries, or only the host? (Assumed host only.)
- Mix custom entries with a built-in pack, or custom only? (Assumed a "mix in built-in" checkbox, default off.)
- Limits confirmed: 10 to 500 entries, 60 characters each, same for server packs.
- Per-mode fit: a long sentence is a bad skribbl word. Warn and allow, or filter by mode? (Assumed filter by mode length rules, with a count shown.)

## Risks
- Offensive or spoiling entries come from the host, who is trusted in a private room; internet exposure widens this. Mitigation: length and character validation only; no moderation.
- Too few valid entries for the player count. Mitigation: refuse start with a clear message, or fall back to mixing the built-in pack.
- Large pastes block the event loop. Mitigation: frame size and entry-count caps.

## Out of scope
- Writing server packs from the app, sharing host packs between rooms, other languages, per-player packs, moderation tools.
