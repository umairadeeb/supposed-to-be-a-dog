# room-creation Specification

## Purpose

Define who can create a room and how the optional shared host screen attaches to it.

## Requirements

### Requirement: Phone creates room
A phone client SHALL be able to create a room and become its host. The creator SHALL choose, at creation, whether a host screen is used. The server SHALL return the room code.

#### Scenario: Phone-only room
- **WHEN** a phone creates a room with host screen off
- **THEN** a room code is returned, the phone is host, and the game can be played with phones alone

#### Scenario: Room with screen
- **WHEN** a phone creates a room with host screen on
- **THEN** the lobby shows the code and an "open TV" hint, and a display joining by that code shows the shared view

### Requirement: Display attach and detach
A display SHALL be able to join an existing room by code at any phase, and leave at any time. The game SHALL continue unchanged when a display joins, leaves, or is absent. A display SHALL NOT consume a player seat.

#### Scenario: TV drops mid-round
- **WHEN** the display disconnects during drawing
- **THEN** the round continues and phones keep working; the display can rejoin and receive the current snapshot

#### Scenario: TV joins late
- **WHEN** a display joins during voting
- **THEN** it shows the current stage

### Requirement: Display-created rooms remain
A display SHALL still be able to create a room; the first phone to claim host becomes host.

#### Scenario: Legacy flow
- **WHEN** a display creates a room and a phone joins first
- **THEN** that phone is host

### Requirement: Join protection
Joining by code SHALL be rate-limited per connection source. Room codes SHALL NOT be sequential.

#### Scenario: Guessing codes
- **WHEN** one source tries many wrong codes quickly
- **THEN** further attempts are refused for a cool-down period
