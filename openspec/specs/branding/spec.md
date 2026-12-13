# branding Specification

## Purpose

Define the product name shown to users and the compatibility rules for configuration names and stored browser data across the rename.

## Requirements

### Requirement: Product name
The product SHALL present itself as "It's Supposed to Be a Dog" in the page title, web manifest, header, share card, and docs. The string "Draw Party" SHALL NOT appear in user-facing text.

#### Scenario: Page title
- **WHEN** a user opens the client
- **THEN** the browser tab title and manifest name show "It's Supposed to Be a Dog"

### Requirement: Environment variable compatibility
The server SHALL read `SUPPOSED_DOG_BIND` and `SUPPOSED_DOG_STATIC_DIR`. If a new variable is unset and its `DRAW_PARTY_*` counterpart is set, the server SHALL use the old value. If both are set, the new variable wins.

#### Scenario: Old variable only
- **WHEN** only `DRAW_PARTY_BIND` is set
- **THEN** the server binds to that address

#### Scenario: Both set
- **WHEN** both are set to different values
- **THEN** the server uses `SUPPOSED_DOG_BIND`

### Requirement: Storage key migration
On first load the client SHALL copy every `draw-party-*` storage value to its `supposed-dog-*` key when the new key is absent, then delete the old key. An active room session (client id, session token, host token, active room) SHALL survive the migration.

#### Scenario: Returning player
- **WHEN** a browser holding `draw-party-session-token` loads the new client during a live room
- **THEN** the player reconnects to the same seat

#### Scenario: Both keys present
- **WHEN** old and new keys both exist
- **THEN** the new value is kept and the old key is deleted
