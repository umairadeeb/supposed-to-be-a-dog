# game-modes Specification

## Purpose

Define how a room selects, configures, runs and ends a game mode so new modes can be added without changing room behaviour.

## Requirements

### Requirement: Mode registry and selection
The server SHALL expose the available modes (`drawful`, and later `skribbl`, `chain`) with their display name, description, min and max players, and settings. The host phone SHALL choose the mode in the lobby; `drawful` SHALL be the default.

#### Scenario: Default mode
- **WHEN** a room is created
- **THEN** its mode is `drawful`

#### Scenario: Non-host selects mode
- **WHEN** a non-host player sends a mode change
- **THEN** the server rejects it and the mode is unchanged

### Requirement: Player limits per mode
The host SHALL NOT be able to start a game when the connected player count is below the mode minimum or above the mode maximum. The server SHALL report the reason.

#### Scenario: Too few players
- **WHEN** the host starts a 3-minimum mode with 2 players
- **THEN** start is refused with an error that names the minimum

### Requirement: Viewer-scoped snapshots
Each client SHALL receive only the data its role may see. A secret word or an unsubmitted drawing SHALL NOT be sent to a client that must not see it.

#### Scenario: Secret word hidden
- **WHEN** a mode has a secret word known only to one player
- **THEN** snapshots for every other player and spectator do not contain it

### Requirement: Mode lifecycle isolation
A mode SHALL be started, ticked, and ended by the room core. A mode failure (invalid state) SHALL end that game with an error to the room, not crash the server or other rooms.

#### Scenario: Mode throws
- **WHEN** a mode raises an internal error during a tick
- **THEN** the room returns to the lobby with an error message and other rooms are unaffected

### Requirement: Disconnect, late join, and non-submission
The core SHALL treat a player who disconnects, joins late, or never submits uniformly across modes: a reconnect within the grace period restores the seat and mode state; a late joiner is a spectator for the current game; a missing submission is skipped at the deadline without blocking the phase.

#### Scenario: Player never submits
- **WHEN** a phase deadline passes and a player has not submitted
- **THEN** the phase advances and that player's turn is recorded as empty

#### Scenario: Reconnect mid-phase
- **WHEN** a player reconnects with a valid session token during a phase
- **THEN** they receive the current snapshot and can continue

### Requirement: Host role transfer
When the host phone leaves for longer than the grace period, the host role SHALL pass to the next connected player and the room SHALL announce it.

#### Scenario: Host leaves
- **WHEN** the host stays disconnected beyond the grace period
- **THEN** another connected player becomes host and can start, continue, and change settings
