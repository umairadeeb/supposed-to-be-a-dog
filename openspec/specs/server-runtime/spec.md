# server-runtime Specification

## Purpose

Define how the game server is configured, reached, and kept within resource and abuse limits, independent of the language it is written in.

## Requirements

### Requirement: Protocol parity
The server SHALL accept and emit the same JSON WebSocket messages, with the same field names, validation limits, error codes, and phase behaviour as the fork baseline (commit 694bcd0), for the drawful loop.

#### Scenario: Baseline client against new server
- **WHEN** the unchanged client plays a full party game of 3 players against the server
- **THEN** every phase transition, score, and results stage matches the baseline behaviour

### Requirement: HTTP endpoints and configuration
The server SHALL listen on the address from `SUPPOSED_DOG_BIND` (default `0.0.0.0:3000`), serve the built client from `SUPPOSED_DOG_STATIC_DIR` with SPA fallback, and answer `GET /api/health` with a success status while the process is accepting connections.

#### Scenario: Health check
- **WHEN** a client requests `/api/health`
- **THEN** it receives HTTP 200

#### Scenario: Behind a reverse proxy
- **WHEN** the page is served over HTTPS by a proxy that forwards WebSocket upgrades
- **THEN** the client connects over `wss` on the same origin and plays normally

### Requirement: Input limits and abuse resistance
The server SHALL validate every inbound message against a schema, reject oversized frames, drop malformed messages with an error to the sender without closing other sessions, and rate-limit per connection. Player names, guesses, and words SHALL be trimmed, length-limited, and stripped of control characters.

#### Scenario: Oversized frame
- **WHEN** a client sends a frame larger than the configured limit
- **THEN** that connection receives an error or is closed, and other players are unaffected

#### Scenario: Message flood
- **WHEN** a connection exceeds the message rate limit
- **THEN** excess messages are dropped and the sender is told once

### Requirement: Room lifecycle and cleanup
Rooms SHALL be held in memory only and removed 3 hours after all members disconnect. A server restart SHALL end all rooms.

#### Scenario: Idle expiry
- **WHEN** all players of a room have been disconnected for 3 hours
- **THEN** the room is deleted and its code can be reused

### Requirement: Logging
The server SHALL log connection counts and errors without logging session tokens, host tokens, player names, or guess text.

#### Scenario: Error log
- **WHEN** a malformed message is rejected
- **THEN** the log line contains the error class and room code, not the message body
