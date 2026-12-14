# phone-reveal Specification

## Purpose

Define how finished drawings are revealed one by one on phones and on an optional shared screen.

## Requirements

### Requirement: One by one reveal
After a round or game, drawings SHALL be revealed one at a time. Every connected client (phones and display) SHALL show the same current item.

#### Scenario: Step forward
- **WHEN** the host steps to the next item
- **THEN** all clients show that item within one second

### Requirement: Host controls position
Only the host SHALL step, go back, or skip. Other players SHALL see the host's position and SHALL NOT control it. The host MAY enable auto-advance with a per-item time.

#### Scenario: Non-host steps
- **WHEN** a non-host sends a step message
- **THEN** it is rejected and the position is unchanged

### Requirement: Reconnect and late join
A client that connects or reconnects during reveal SHALL receive the current item and any earlier items it is allowed to review.

#### Scenario: Reconnect
- **WHEN** a phone reconnects at item 4 of 10
- **THEN** it shows item 4

### Requirement: Empty submissions
An item with no drawing or no text because the player never submitted SHALL be shown as a labelled blank, not skipped silently.

#### Scenario: Missing drawing
- **WHEN** a player never submitted
- **THEN** the reveal shows an empty frame labelled with their name and "no drawing"
