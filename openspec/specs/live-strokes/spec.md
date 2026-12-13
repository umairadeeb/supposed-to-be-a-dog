# live-strokes Specification

## Purpose

Define how in-progress drawing is streamed from the artist to everyone else in the room.

## Requirements

### Requirement: Stroke streaming
The artist's client SHALL send stroke points in batches with a sequence number. The server SHALL validate and relay each batch to all other room members in order.

#### Scenario: Live viewing
- **WHEN** the artist draws
- **THEN** guessers and spectators see the stroke appear within 300 ms on a LAN

### Requirement: Authority and limits
Only the current artist SHALL be able to send strokes. The server SHALL cap points per batch, batches per second, total points per turn, and coordinate range (1024 by 768 logical canvas). Excess SHALL be dropped.

#### Scenario: Non-artist sends strokes
- **WHEN** a guesser sends a stroke batch
- **THEN** it is rejected and not relayed

#### Scenario: Flood
- **WHEN** the artist exceeds the rate limit
- **THEN** excess batches are dropped and the artist is warned once

### Requirement: Catch-up
The server SHALL keep the current turn's strokes and send them to any client that joins or reconnects mid-turn.

#### Scenario: Reconnect
- **WHEN** a guesser reconnects 20 seconds into a turn
- **THEN** it receives the strokes drawn so far, then live batches

### Requirement: Clear and undo
The artist SHALL be able to clear the canvas; the clear SHALL be relayed and stored so catch-up matches.

#### Scenario: Clear
- **WHEN** the artist clears
- **THEN** all clients clear and later joiners see an empty canvas
