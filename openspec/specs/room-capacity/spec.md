# room-capacity Specification

## Purpose

Define the seat limit of a room and how joining at the limit behaves.

## Requirements

### Requirement: Twenty seats
A room SHALL hold at most 20 members. Spectators and players both consume a seat.

#### Scenario: Room full
- **WHEN** a 21st client tries to join
- **THEN** the join is refused with a "room full" error and existing members are unaffected

#### Scenario: Seat freed
- **WHEN** a member leaves permanently
- **THEN** the seat can be taken by a new joiner

### Requirement: Duplicate names
Names SHALL be unique within a room, compared case-insensitively after trimming. A joiner with a taken name SHALL be rejected with a message, not renamed silently.

#### Scenario: Duplicate name
- **WHEN** a second player joins as "sam" while "Sam" is present
- **THEN** the join is rejected with a name-taken error

### Requirement: Reconnect keeps the seat
A disconnected member SHALL keep their seat for the grace period.

#### Scenario: Seat reserved
- **WHEN** a member disconnects in a full room and a new client tries to join
- **THEN** the new client is refused until the grace period ends
