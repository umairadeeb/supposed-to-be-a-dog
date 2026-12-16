# Architecture

It's Supposed to Be a Dog is a TV display + phone controllers party game. The server is authoritative for rooms, phases, deadlines, scoring, reconnects, and cleanup. The Vite + TypeScript client renders TV/player UI, captures drawings, validates server messages, and stages some presentation polish.

See also: [protocol.md](protocol.md) for the wire contract.

## Authority split

| Concern | Owner |
|---------|-------|
| Room lifecycle, host token, roster, settings | Server (`server/src/engine.ts`, `server/src/app.ts`) |
| Phase transitions and deadlines | Server engine |
| Prompt assignment and scoring | Server engine |
| Reconnect / dropout progress rules | Server engine |
| WebSocket auth, static serving, `/api/health` | Server (`server/src/app.ts`) |
| TV/phone rendering and drawing input | Client |
| Protocol guards (reject unknown/malformed) | Client (`shared/protocol.ts`); server inbound schema (`server/src/messages.ts`) |
| Results schedule and Continue unlock | Server (`server/src/show.ts`); client renders the current server-timed beat |
| PWA shell cache (not `/api/*` or `/ws`) | Client (`client/public/sw.js`) |

Do not reintroduce peer-to-peer room authority or client-owned phase transitions. The display may request Continue early during Results; the engine still owns whether and when the phase advances.

## Game phases

```mermaid
stateDiagram-v2
  [*] --> Lobby
  Lobby --> Drawing: StartGame / StartPractice
  Drawing --> Guessing: all drawings in or deadline
  Guessing --> Voting: guesses in or deadline
  Voting --> Results: votes in or deadline
  Results --> Guessing: next artist turn
  Results --> Drawing: next round
  Results --> FinalScores: rounds complete
  FinalScores --> Drawing: Party / Practice replay
```

1. **Lobby** — display creates room + QR/code; phones join; the host phone picks a pace and prompt pack. Party requires two connected phones; one phone can explicitly start unscored Practice.
2. **Drawing** — each connected non-spectator draws an assigned prompt and submits once they have ink.
3. **Guessing** — one drawing at a time; non-artist players submit titles; reactions allowed. The server accepts every sanitized title without revealing whether it matches the truth or another player's title.
4. **Voting** — non-artists pick the real prompt; artist watches; reactions allowed. A normalized truth match is omitted from the fake list and becomes that player's locked correct vote. Normalized duplicate fakes share one option, and every coauthor is blocked from voting for it. If no fake remains, the server skips the trivial truth-only ballot: truth matchers keep their locked correct votes, non-submitters receive no vote, and a turn with no guesses awards nothing.
5. **Results** — server publishes `RoundResult` and the snapshot's `resultPresentation`. Clients render hold → tally → best-fake spotlight → truth with drawing → standings → complete. Without a voted-for fake, the spotlight is skipped and the actual duration shortens by 20%. The engine rejects Continue until the score beat finishes and auto-advances at `deadlineMs`.
6. **FinalScores** — podium after configured rounds; host phone restarts after a server-enforced three-second celebration window; display can export a share card as a TV remote fallback after that window. Practice always finishes after one drawing round and must be explicitly replayed as Practice.

During Drawing, Guessing, or Voting, the display or host phone may extend the current server deadline by 30 seconds once. Extension is rejected after expiry and resets only when the engine begins the next timed turn.

## Scoring (engine)

Values live in `server/src/engine.ts` (`finish_voting`):

| Event | Points |
|-------|--------|
| Correct vote | +200 to voter, +100 to artist |
| Vote for a fake answer | +50 total to that fake's author(s) |
| Nobody found it (at least one vote, no correct votes) | +50 to artist |
| Perfect truth (every eligible voter picks correct) | +25 to artist per eligible voter |

Spectators are not eligible voters. The artist is never an eligible voter for their own turn. At Results close, the eligible cohort contains assigned non-artists who are still connected plus anyone whose vote was already accepted before disconnecting. A disconnected non-voter neither blocks progress nor denies perfect truth. Practice produces the reveal result but never awards points.

When normalized duplicate fakes are merged, Results names every coauthor. Each fooled voter's +50 award is split once across those coauthors: player IDs are sorted, integer division supplies the base share, and any remainder is assigned in that order. The related `fooledPlayer` events therefore total exactly 50 for each fooled voter.

Answer matching folds straight and smart apostrophes (`'`, `‘`, `’`) together before the existing Unicode, whitespace, and case normalization. Truth matches, fake grouping, authorship, and scoring use this same comparison; original answer wording is preserved for the reveal. Player-name comparisons and prompt-freshness keys keep their existing normalization.

Every award also produces a typed causal score event. Per-player event sums equal `ScoreDelta.delta`, and `ScoreDelta.scoreAfter` is the authoritative post-award total.

## Reconnect and dropout

- Disconnected players remain on the roster with `connected: false`.
- A silent socket (no heartbeat for 45 seconds, for example a locked phone) is dropped by the server. While fewer than two players are connected during a game (none, in Practice), the game is paused: the snapshot says `paused`, `deadlineMs` is `null`, gameplay actions return `game_paused`, and the host screen offers to end the game. Timers resume with their remaining time when enough players are back. After 10 minutes paused the room returns to the lobby on its own. Pages hold a screen wake lock (HTTPS only) so phones and TVs do not auto-lock.
- Progress does not wait forever on disconnected players: once all **connected** eligible players have submitted (draw / guess / vote), the engine can advance. Deadline transitions and manual or automatic Results transitions apply the same readiness check, so turns with no connected guessers or voters go directly to their timed Results reveal.
- Player re-join sets `connected: true`; display re-attach re-registers the display via host token. Heartbeats are keepalive only (`Pong`); they do not flip `connected`.
- While visible, clients reconnect after 45 seconds without valid inbound traffic, including a stalled connection handshake. Hidden tabs pause this watchdog. Returning to the foreground or coming online sends an immediate heartbeat with a five-second reply window; repeated events share one probe. Recovery uses the existing reconnect backoff, identity, and turn drafts without auto-submitting.
- During a pending join or retry, **Change room** cancels the socket and retry and returns the editable form with the name retained. Terminal session errors settle the attempt, clear the pending room and drafts, and show the appropriate other-tab or original-device guidance. They preserve the device identity and session token.
- The first connected phone is the room host (`players[].isHost`) and may change lobby settings, start the game, add 30 seconds to a timed turn, Continue results, or Play Again. Host is sticky while that player stays connected; if they disconnect for a while, the engine hands the seat to someone else, but the first host takes it back when they reconnect. While the first host is away, the engine promotes the earliest-joined connected non-spectator, otherwise the earliest-joined connected player. The client renders the +30 control only on the host phone. The TV display remains server-authorized as an optional remote / e2e fallback, but party play should not require a TV remote after the room code appears.
- If a display reconnects to an expired room (`room_not_found`), the client clears the stale host token and creates a fresh lobby.
- A between-round Results deadline that cannot advance because every player is disconnected becomes quiescent instead of retrying and logging every maintenance tick. A returning player re-arms the transition deadline; without one, failed deadline work does not refresh activity and the fully disconnected room remains eligible for normal TTL cleanup.
- Player controllers may keep one optional, tab-scoped `sessionStorage` draft for the current Drawing or Guessing turn. Drafts expire after 5 minutes, are capped at 1 MiB, and are bound to room, player, phase, and server turn (plus artist for guesses). Votes are never cached, drafts are never auto-submitted, and a draft never becomes pending server state. An authoritative snapshot that shows acceptance, a phase/turn/artist or identity mismatch, or an explicit room/session exit clears the draft.
- Explicit renames are the separate pending-mutation exception. A controller may keep one tab-scoped, room/client-bound rename intent for up to 3 hours and 2 KiB, replay its UUID-correlated request after reconnect, and coalesce a later edit behind it. The client clears the intent only after its matching `nameSet` acknowledgement, the documented older-server snapshot fallback, or a terminal room/session exit; stale acknowledgements cannot settle a newer rename.
- A blank Drawing timeout suspends that mode's assignments for a same-mode retry. Explicitly starting the other mode abandons the suspended assignment and begins a fresh game at round one with the currently connected roster. Selecting another valid prompt pack in this retry lobby also abandons the hidden assignment, promotes connected replacement spectators into the active fresh-lobby roster, and makes the next start fresh.

## Spectators and seat limits

- `MAX_PLAYERS` (20) includes spectators. Late joiners still consume a seat.
- A new identity joining a full fresh lobby (round zero, no suspended drawing retry) may reclaim one seat whose player has been disconnected for at least 60 seconds. The longest-disconnected player is replaced first, with join time then player ID breaking ties. Reconnects clear that private disconnect timestamp; repeat disconnect notifications do not restart it. Available-capacity lobbies and active games retain their seats, and suspended retries keep their existing assignment-replacement rules.
- Mid-game joiners arrive as `PlayerPublic.spectator: true` until the next drawing round, when the engine promotes them. A replacement waiting on a suspended blank-drawing retry remains a spectator only while that retry is preserved; abandoning it promotes connected replacements in the resulting fresh lobby.
- Practice never promotes a late joiner during that game; it remains a one-player drawing round.
- Lobby readiness and progress panels should count **active** (non-spectator) players only. Client helpers live in `client/src/spectator.ts`.

## Client vs server on Results

The server decides scores and when Results ends. The client only stages presentation:

- Hold → tally (vote counts) → best fake and its authors/voters → truth with drawing → standings → complete via `client/src/hooks/useRevealStage.ts`. Server boundaries use 4%, 20%, 40%, 65%, and 90% of the configured duration. Missing spotlight removes its 20% allocation. Reduced motion changes movement, never information timing. Refresh resumes the active beat without replaying missed audio. Results displays current room participants while computing their ranks from all authoritative scores; departed players keep their scores for the finale.
- Outcome copy, podium titles, and action hints live in `client/src/polish.ts` (not reveal timing)

Changing reveal theater does not change scoring; changing scoring requires engine + tests updates and usually a docs touch here.

## Prompt freshness

Each pack has 240 unique, family-friendly prompts, all short enough to fit a submitted title. Party Safe favors familiar visual situations; Party Chaos uses more surreal combinations.

Prompt keys remain used across Play Again so consecutive games do not immediately repeat prompts. When the selected pack has fewer unused prompts than the next complete assignment needs, the engine clears that history and draws a unique full round from the complete pack. A suspended empty-drawing retry keeps its original assignments and never consumes a second set. If the host abandons that retry by switching between Party and Practice or selecting another prompt pack, those already-seen prompt keys remain used while the fresh game receives new assignments.

## Earned awards and audio

The engine accumulates only per-player award counters from accepted score events: bluff points, correct answers, and correct votes attracted as artist. Final Scores exposes positive leaders, including ties and retired players on the game's scoreboard. Shared fakes count their existing split points. A fresh game clears counters; between-round retries retain them. Awards never add points and Practice earns none.

Audio is Web Audio plus short CC0 recordings in `client/src/assets/sfx/` (see `CREDITS.md` there). `supposed-dog-audio` stores off/effects/full; the default is full, and a browser stays silent until the first tap. Effects play on the TV and every phone. Background music plays on the TV, or on the host phone when no screen is attached. A heartbeat runs through the last 20 seconds of drawing and guessing on the TV and on phones that still have to act (`client/src/heartbeat.ts`).

**Finale.** All three modes end on `client/src/components/finale/`: podium, scoreboard, one of four photo backdrops picked from the room code and turn token, and throw effects. The podium is a live 3D scene (`client/src/components/finale3d/`, Three.js with React Three Fiber) that loads only when a finale starts:

- `layout.ts` turns standings and the shape of the screen into places for characters, name labels, cats and the camera. Names and ranks are DOM text on top of the canvas.
- `cast.ts` builds the 24 characters from simple shapes. Lobby, picker and scoreboard show still pictures of the same heads (`client/src/assets/faces/`).
- The flat SVG stage shows while 3D loads, and replaces it when WebGL 2 is missing, the code cannot load, drawing fails, or the graphics context is lost (`use3D.tsx`).
- Quality starts at High on the shared screen and Medium on players' devices. Two slow measurements in a row (two seconds each, under 30 fps) drop one level: High, Medium, Low, then the flat stage. It never goes back up until the page reloads (`quality.ts`).
- `sessionStorage['supposed-dog-stage']` set to `2d` or `3d` picks the stage by hand; `3d` also ignores slow frames.

The crowd recording and fanfare play on the shared screen, or on the host phone when no screen is attached. Throws are cosmetic: the server only checks phase, item and cooldown.

## Key source map

| Area | Path |
|------|------|
| Room/phase/scoring | `server/src/engine.ts` |
| Engine unit tests | `server/src/engine-tests/` |
| Reveal schedule / awards | `server/src/show.ts` |
| Prompt packs | `server/src/prompts.ts` |
| HTTP/WS/static/health | `server/src/app.ts` |
| Protocol types | `shared/protocol.ts`, `shared/constants.ts`, `server/src/messages.ts` |
| Client WS + state | `client/src/app/GameProvider.tsx` |
| Pending rename recovery | `client/src/pending-rename-cache.ts` |
| Phase router | `client/src/app/App.tsx` |
| Display / player screens | `client/src/views/` |
| Drawing pad | `client/src/drawing.ts` |

## Game modes

A room runs one **mode**. `shared/modes.ts` lists the modes and their host-editable settings; `modeId` and `modeSettings` ride in every snapshot.

- **Drawful** (`modeId: "drawful"`, default) is built into `Room` (`server/src/engine.ts`) and keeps its own phases (`drawing`, `guessing`, `voting`, `results`, `finalScores`), settings and scoring.
- **Every other mode** implements `ModeGame` (`server/src/modes/types.ts`) and registers in `server/src/modes/registry.ts`. The room core keeps seats, host, reconnect, spectators, deadlines and cleanup. While a mode game runs, the room phase is `inGame` (then `finalScores`); the mode reports its own stage in `modeView`.
- `modeView` is built per viewer (`Room.modeView(viewerId, role)`), so a secret word or unfinished drawing never reaches a client that must not see it.
- Mode messages: `setMode`, `updateModeSettings` (host or display, lobby only) and `modeAction` (any active player, mode defined).
- A mode that throws an unexpected error ends only that room's game: the room returns to the lobby and everyone gets a `game_failed` error.
- Client: `client/src/modes/ModeScreen.tsx` maps `modeId` to its Player and Display screens; `ModePicker` is the host's mode and settings control (hidden while only one mode exists).

To add a mode: see `.ai/workflows.yaml` (`add_game_mode`).

## Rooms without a shared screen

A phone can create a room (`createRoom` with `hostScreen`). It becomes host and no host token exists. A screen can attach later at `/tv/CODE` by room code alone as a view-only display: it holds no seat and cannot control the game. Display-created rooms keep the host-token flow. Join attempts are throttled per source address, room creation is limited per minute, and at most 200 rooms exist at once. Room codes stay four letters; throttling replaces longer codes.

`server/src/modes/reveal.ts` provides `RevealCursor`, which modes use to step through reveal items with host back/skip and an optional auto-advance timer.

## Draw Chain mode

`server/src/modes/chain.ts` runs the chain game. At step `s` the player in seat `p` works on chain `(p - s) mod n`, so nobody repeats a chain or gets their own after step 0. Step 0 is text, odd steps are drawings, even steps describe the previous drawing. Steps are capped at the player count. A player who misses a step leaves a placeholder (`blank` or `autoText`). The reveal walks every chain with a `RevealCursor`; the host steps with the normal continue button (`startGame`) or `revealBack` / `revealSkip` mode actions, and an optional timer advances it. Presets: `drawAndGuess` (40 characters, suggested start word) and `whispers` (120 characters). After the reveal comes a favourite vote (`voteSeconds`, default 30, 0 skips it). Each player votes for one chain except the one they started, using the `vote` mode action, and can change their vote until it closes. The vote ends when every connected player has voted, at the deadline, or when the host presses continue. Each vote gives every real author in the chosen chain 100 points (`POINTS_PER_VOTE`); placeholders earn nothing. During the reveal each player may also star up to 3 items (`star` mode action with the item index; toggles; never your own, only items already shown). Each star gives that item's author 50 points (`POINTS_PER_STAR`). The vote list shows each chain's first and last word, not its drawings, to keep the snapshot small.

## Live Draw mode (skribbl-style)

`server/src/modes/skribbl.ts`. The words are single drawable words from `server/src/words.ts` in three levels (Easy for kids, the default; Medium; Hard) or Mixed, chosen by the `difficulty` setting; a custom or server prompt pack replaces them. Each player is the artist once per round. A turn has three stages: the artist picks one of three words (15 s, random pick on timeout), drawing with a deadline, and a six-second summary. Strokes are relayed with the `modeStream` server message (not part of any snapshot): the artist sends `stroke` batches (at most 64 points, 20 batches a second, 6000 points and 300 strokes a turn, coordinates inside 1024x768) and `clear`; the server keeps the turn's stroke log, numbers every change with `seq`, and answers a `sync` action (any viewer, including the TV) with the whole log. Guesses are normalised (accents, case, spacing, punctuation); a correct guess is shown to others only as "got it"; near misses (one letter off, words of 5+ letters) are private. Hint letters appear at 40% and 70% of the time, never more than half. Scoring constants and formulas are at the top of the file. The artist is skipped if offline at turn start and the turn ends after a 10 second absence. Strokes show on guessers' screens when the artist lifts the pen, not mid-stroke. Guesses are listed below the canvas on an upright screen and to its right on a sideways one, TV included.

## Prompt packs

`Room.promptPool(builtin)` returns the room's prompts: the chosen custom or server pack, plus the built-in list when mixed in. Drawful uses it for its prompt draw, and every other mode reads `ModeHost.prompts()`. Validation is in `shared/packs.ts`; server packs load in `server/src/packs.ts`.
