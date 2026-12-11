# Proposal

## Why

The owner wants a skribbl-style mode: one player draws live, the rest type guesses against a clock. The protocol has no live strokes today.

## What Changes

- New `skribbl` mode (assumed: one artist draws live; others guess by typing; faster correct guess scores more; artist scores per correct guesser).
- New live-stroke messages: the artist streams stroke points in small batches; the server validates and relays to all other clients in the room.
- Word selection: artist picks 1 of 3 words (timeout picks random). Word shown to guessers as blanks with timed letter hints.
- Guess handling: server checks guesses, hides correct guesses from chat, marks "close" guesses privately, rejects duplicate guesses from the same player.
- Turn order: every player draws once per round; rounds configurable.
- Reveal uses the room-wide reveal (one drawing at a time, with word and who guessed).

## Capabilities

### New Capabilities
- `skribbl-mode`: turn flow, word choice, guessing, hints, scoring.
- `live-strokes`: streaming and relay of in-progress drawing data.

### Modified Capabilities

## Impact
- `shared/` protocol (new messages), server mode, client drawer and guesser screens, docs. Depends on `add-game-mode-framework` and `optional-host-screen` (phone reveal).
- CPU/RAM: stroke relay is the heaviest traffic in the app. Budget: batch at 20 to 30 Hz, up to 19 receivers, bounded per-turn point count. No new port, env var, or volume.

## Assumptions (as questions)
- Is the model above right (one live artist, typed guesses, timer)? **Confirm.**
- Word source: server prompt packs (same as drawful)? Custom packs excluded for now. (Assumed.)
- Scoring like skribbl (time-based for guessers, a share for the artist)? (Assumed.)
- Do spectators see the live drawing? (Assumed yes, but cannot guess.)
- Is chat between players wanted, or guesses only? (Assumed guesses only.)

## Risks
- Late joiners/reconnects miss earlier strokes. Mitigation: server keeps the current turn's stroke list and sends it on join.
- Flood or oversize strokes from a malicious client. Mitigation: per-turn point cap, per-message size cap, rate limit, drop and notify.
- Guess spoilers via chat. Mitigation: no free chat; guesses visible only when wrong, hidden when correct.
- Lag on slow Wi-Fi. Mitigation: batching and client-side smoothing, sequence numbers for ordering.

## Out of scope
- Voice, free-text chat, custom word lists, drawing tools beyond the current pen/colour/size set (check what exists), undo of streamed strokes beyond "clear".
