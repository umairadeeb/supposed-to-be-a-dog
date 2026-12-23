# Protocol

Wire contract between the server and TypeScript client. **Edit both sides** when changing messages or constants:

- `shared/protocol.ts`
- `server/src/messages.ts` (inbound message schema)

JSON uses `camelCase` field names. Messages are tagged with `"type"`. Limits live in `shared/constants.ts`.

After protocol changes, update this doc and run client typecheck/tests plus `npm --prefix server test`.

## Gameplay constants

From `shared/protocol.ts` (defaults and limits):

| Constant | Value | Notes |
|----------|-------|-------|
| `CANVAS_WIDTH` × `CANVAS_HEIGHT` | 1024 × 768 | Logical stroke canvas |
| `MAX_PLAYERS` | 20 | Includes spectators |
| `MIN_PLAYERS` | 2 | Party start; Practice requires exactly 1 phone |
| `DEFAULT_TOTAL_ROUNDS` | 2 | Range 1–3; Practice always uses one round |
| `DEFAULT_DRAW_SECONDS` | 75 | Range 45–120 |
| `DEFAULT_GUESS_SECONDS` | 30 | Range 20–60 |
| `DEFAULT_VOTE_SECONDS` | 20 | Range 15–40 |
| `DEFAULT_RESULTS_SECONDS` | 14 | Range 10–15; presets use 12 / 14 / 15 |
| `DEADLINE_EXTENSION_SECONDS` | 30 | Once per active timed turn |
| `DEFAULT_PROMPT_PACK_ID` | `safe-party` | Also `party-chaos`, `words-easy`, `words-medium`, `words-hard`, `words-mixed` |
| `THROW_COOLDOWN_MS` | 2000 | Per player, per item |
| `BIRD_RIDE_MS` / `MAX_BIRDS` | 8000 / 5 | One bird per player until it lands plus the cooldown; five in the sky per room |
| `CAT_ATTACK_MS` / `CAT_COOLDOWN_MS` / `MAX_CAT_ATTACKS` / `CATS_PER_ATTACK` | 4500 / 5000 / 2 / 6 | A cat attack lasts 4.5 s; one per player every 5 s; two at once, so at most 12 cats |
| `SOUND_GAP_MS` | 1000 | Pause after a sound button before the next one |
| `ROOM_TTL_MS` | 3 hours | After all participants disconnect |
| `REACTION_COOLDOWN_MS` | 1500 | Per player |
| `ALLOWED_REACTIONS` | 😂 😱 🔥 👏 | Server-enforced allowlist |
| `MAX_STROKES` | 220 | Per drawing |
| `MAX_POINTS_PER_STROKE` | 180 | Per stroke |
| `MAX_NAME_LEN` | 24 | |
| `MAX_GUESS_LEN` | 60 | |

Room settings (`RoomSettings`) carry rounds and timer fields plus `promptPackId`. The server
clamps numeric values to the ranges above before storing and broadcasting the authoritative
snapshot. This keeps one-release cached clients compatible without permitting unsafe pacing;
an unknown prompt pack is still rejected. During a suspended blank-drawing retry, changing only
timers preserves the assignment; selecting another valid prompt pack abandons that hidden retry,
promotes connected replacement spectators into the fresh lobby roster, and broadcasts settings
for a fresh next start.

## Roles and phases

- **Roles:** `display` | `player`
- **Modes:** `party` | `practice`
- **Phases:** `lobby` | `drawing` | `guessing` | `voting` | `results` | `finalScores`

## Snapshot

`RoomSnapshot` is the shared public room state (code, phase, players, settings, timers, turn token, deadlines, current artist/drawing, voting options, round result, final scores, submission id lists). Clients should treat snapshots from the server as authoritative.

Important fields:

- `turnToken` — submissions and deadline extensions must match the current turn
- `paused` — true while a running game waits for enough players; `deadlineMs` is `null` meanwhile and gameplay actions return `game_paused`
- `deadlineMs` / `serverNowMs` — client syncs countdowns to server time; in `finalScores`, the deadline is the earliest server-authorized replay time rather than an automatic phase transition
- `gameMode` — current server-authoritative Party or Practice mode
- `deadlineExtensionAvailable` — true before expiry when the timed turn has not received its one extension
- `nailedIt` — per-recipient Voting marker; true only for a player whose normalized guess matched the prompt and whose correct vote was locked by the server
- `resultPresentation` — Results-only schedule: `startedAtMs`, `tallyAtMs`, `spotlightAtMs`, `truthAtMs`, `scoresAtMs`, `continueAtMs`, and nullable `spotlightOptionId`. Times are absolute server milliseconds. The chosen fake has the most votes, with ballot order breaking ties. No fooled votes means no spotlight; truth and subsequent beats move earlier by 20% of `resultsSeconds`. `deadlineMs` remains the actual end of Results. `startGame` before `continueAtMs` returns `results_locked`.
- `gameAwards` — Final Scores-only array of `{kind, value, winners: [{playerId, name}]}`. Kinds are `masterBluffer`, `truthDetective`, and `picturePerfect`. Positive maxima win; ties share the award. Practice and other phases send an empty array.
- `players[].spectator` — mid-game watchers until promoted
- `players[].avatar`, `finalScores[].avatar` — preset character id from `shared/avatars.ts`; clients show `nervousdog` for a missing or unknown id; unique among the room's players. The server assigns a free one on join, keeping the client's preference if possible
- `screenAttached` — a display is connected; a phone plays background music only when there is none and it is the host
- `soundButtons` — host setting; `canPlaySounds` — per recipient, true while that player may press a sound button
- `players[].isHost` — derived badge for the room host phone (the first host keeps the seat and regains it on reconnect; while they are away, earliest joined connected non-spectator, else earliest joined connected)

Voting snapshots remain redacted: `isCorrect` is false for every public option, and fake authorship is hidden from other players and the display. A duplicate fake is sent as one option; each coauthor's own personalized snapshot marks that option as theirs so the controller can disable it, while the server independently rejects every coauthor's vote for it. A truth-matching guess never appears as a fake option.

## Client → server (`ClientMessage`)

| Type | Purpose |
|------|---------|
| `createRoom` | Display creates a room, or a phone creates one with optional `name` and `hostScreen`; the phone becomes host and the reply carries an empty `hostToken` |
| `joinRoom` | Player joins with `roomCode` + `name` and an optional preferred `avatar` |
| `playSound` | `sound` from `shared/sounds.ts`. One at a time per room; ignored while busy or while the player is drawing; `invalid_sound` for unknown names |
| `setSoundButtons` | `on`. TV or host phone, lobby only |
| `setAvatar` | `avatar`; errors `invalid_avatar`, `avatar_taken` |
| `throwItem` | `item`: `firework`, `tomato`, `egg`, `confetti`, `bird` or `cat`. Players only; ignored outside `finalScores` and during the cooldown |
| `setName` | Rename player with a UUID `requestId` (no server phase gate; client exposes rename in lobby). The field is optional only for compatibility with older clients. |
| `updateRoomSettings` | Display or host phone updates timers/rounds/pack (lobby only; numeric values are server-clamped) |
| `startGame` | Starts Party, Continues the current mode after Results, or starts a Party replay |
| `startPractice` | Starts/replays a one-phone, one-round, unscored Practice game |
| `extendDeadline` | `turnToken`; adds 30 seconds once to that active Drawing/Guessing/Voting turn |
| `submitDrawing` | `turnToken` + `drawing` |
| `submitGuess` | `turnToken` + `guess` |
| `submitVote` | `turnToken` + `optionId` |
| `sendReaction` | `emoji` (allowlisted) |
| `heartbeat` | Keepalive |
| `leaveRoom` | Leave |
| `endGame` | `{ close }`; TV owner or host phone only. Returns everyone to the lobby, or with `close` deletes the room and sends `roomClosed` |
| `kickPlayer` | `{ playerId }`; TV owner or host phone only, not yourself. Sends `kicked` to that phone. In the lobby before the first round the player is removed; during a game they count as disconnected and keep their points. Either way they may join again. Errors `not_authorized`, `cannot_kick_self`, `player_not_found` |
| `setHostScreen` | `{ on }`; TV owner or host phone only. Whether the host lobby shows the TV address (`hostScreen` in the snapshot) |

## Server → client (`ServerMessage`)

| Type | Purpose |
|------|---------|
| `roomCreated` | Snapshot + `hostToken` |
| `roomSnapshot` | Full state refresh |
| `phaseChanged` | Phase transition snapshot |
| `promptAssigned` | Private prompt for a player |
| `playerListChanged` | Roster update |
| `nameSet` | Request-correlated rename acknowledgement with `requestId` + authoritative `canonicalName` (including truncation or duplicate-name suffixes) |
| `drawingReveal` | Artist drawing for guess/vote |
| `votingOptions` | Shuffled options (correct flag only where allowed) |
| `roundResult` | Scores and breakdown |
| `finalScores` | End-of-game podium data |
| `reactionBurst` | Ephemeral reaction |
| `soundPlayed` | `playerId`, `name`, `sound`, `atMs`; broadcast to the room |
| `throwBurst` | `playerId`, `name`, `item`, `atMs`; broadcast to the room for the finale animation |
| `kicked` | The TV or host removed this phone; it returns to the join screen and may join again |
| `pong` | Heartbeat reply; the client samples `nowMs` alongside snapshot `serverNowMs` and keeps the least-delayed/max offset estimate for countdowns |
| `error` | `code` + `message` |

## Client guards

`shared/protocol.ts` (`isServerMessage`) validates inbound messages on the client. Unknown or malformed server messages must not mutate UI state. Prefer failing closed over optimistic local phase ownership.

`RoundResult.scoreEvents` explains every award with `kind`, recipient `playerId`/`name`, `points`, and optional related player identity. Kinds are `foundTruth`, `artistClarity`, `fooledPlayer`, `nobodyFoundIt`, and `perfectTruth`. `ScoreDelta.scoreAfter` is the authoritative resulting total; event points for each recipient sum to that recipient's delta.

Presentation and game-award fields are additive. A client talking to an older server keeps the legacy reveal timeline and omits earned awards. Supplied presentation metadata must have ordered, finite, nonnegative integer times, a valid voted-for fake reference (or null), and an unlock no later than the Results deadline. Award guards reject invalid kinds, nonpositive values, and repeated kinds or winners.

## Drawings

Drawings are compact vector stroke documents (`DrawingDoc`: width, height, strokes of color/size/points), not image data URLs. A stroke with `fill: true` and two identical points is a flood fill from that spot; clients run it on the 1024×768 canvas. Limits above are enforced on the server; the pad also respects them in `client/src/drawing.ts`.

## Game modes (framework)

| Field / message | Direction | Meaning |
|-----------------|-----------|---------|
| `snapshot.modeId` | server to client | Running mode; absent means `drawful` |
| `snapshot.modeView` | server to client | Per-viewer view of the mode (null in lobby and drawful) |
| `snapshot.modeSettings` | server to client | Saved settings per mode |
| `phase: "inGame"` | server to client | Room phase while a non-drawful mode runs |
| `setMode { modeId }` | client to server | Host or display, lobby or final scores only |
| `updateModeSettings { modeId, settings }` | client to server | Host or display, lobby only; the server clamps to the mode's definitions |
| `modeAction { action, payload? }` | client to server | Active players, mode defined; invalid input returns an `error` |

Error codes: `invalid_mode`, `too_many_players`, `game_failed` (mode crashed; room is back in the lobby).

### Draw Chain mode actions (`modeAction`)

| Action | Payload | Who |
|---|---|---|
| `submitText` | `{ text }` | player on a text step |
| `submitDrawing` | `{ drawing }` | player on a drawing step |
| `revealBack`, `revealSkip` | none | host, during the reveal |

Continuing the reveal uses `startGame`. `modeView` is `{ stage: 'step', ... }` while playing (only the viewer's previous item) and `{ stage: 'reveal', items, ... }` afterwards.


Voting: the view lists one card per story (`first`, `last`) and `waiting` names, with no drawings. A client sends `sync` to get `voteThumbs` (a rough first drawing per story), or `sync` with `story` to get `voteStory` (every item of one story). The answer is a `modeStream` sent to that client only.

### Live Draw mode actions (`modeAction`) and `modeStream`

| Action | Payload | Who |
|---|---|---|
| `chooseWord` | `{ index }` | artist, choose stage |
| `stroke` | `{ id, color, size, fill?, points: [[x, y], ...] }` | artist; same `id` as the last batch appends to that stroke |
| `clear` | none | artist |
| `guess` | `{ text }` | any other player, draw stage |
| `sync` | none | anyone watching; asks for the stroke log |

Server `modeStream` messages carry `{ kind: 'batch', seq, id, color, size, fill?, points }`, `{ kind: 'clear', seq }` or `{ kind: 'sync', seq, strokes }`. A client that sees a gap in `seq` sends `sync`.

### Prompt packs

| Message | Who | Effect |
|---|---|---|
| `setCustomPack { entries }` | host, lobby | Cleans the list (trim, 60 characters, no blanks or case-insensitive repeats), needs 10 to 500 entries, selects it |
| `setPromptSource { choice, mix }` | host, lobby | `choice` is `none`, `custom` or `server:<name>`; `mix` also uses the built-in prompts |

The snapshot carries `promptSource` (choice, mix, custom count and dropped count, server packs). A custom pack lives in the room and is deleted with it; the host's browser keeps a copy under `supposed-dog-custom-pack`. Start is refused with `pack_too_small` when a mode cannot use the pack (Live Draw needs three entries of 3 to 30 characters).
