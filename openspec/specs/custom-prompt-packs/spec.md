# custom-prompt-packs Specification

## Purpose

Let a host play with their own list of prompts and words instead of, or mixed with, the built-in packs.

## Requirements

### Requirement: Create a custom pack
The host SHALL be able to supply a custom pack in the lobby by entering or importing entries, one per line. Only the host SHALL be able to set or clear it.

#### Scenario: Host adds pack
- **WHEN** the host submits 30 valid entries
- **THEN** the room settings show a custom pack with 30 entries and it can be selected

#### Scenario: Non-host adds pack
- **WHEN** a non-host submits entries
- **THEN** the server rejects the request and the pack is unchanged

### Requirement: Validation
The server SHALL trim each entry, strip control characters, drop blanks, merge duplicates case-insensitively, and reject entries longer than the limit. It SHALL accept between 10 and 500 entries and SHALL report how many were kept and dropped.

#### Scenario: Duplicates and blanks
- **WHEN** the list contains "Dog", "dog", and an empty line
- **THEN** one "Dog" entry is kept and the result reports the dropped count

#### Scenario: Too few
- **WHEN** fewer than 10 valid entries remain
- **THEN** the pack is rejected with the minimum shown

### Requirement: Use across modes
Every mode SHALL draw its prompts or words from the selected pack. Entries SHALL be used at most once per game until the pack is exhausted; exhaustion SHALL either reuse entries or mix in the built-in pack, as the host chose. Entries outside a mode's length rules SHALL be skipped for that mode.

#### Scenario: Enough for the game
- **WHEN** a game needs 12 prompts and the pack has 40 valid entries
- **THEN** 12 distinct entries are used

#### Scenario: Not enough
- **WHEN** a game needs more entries than the pack holds and mixing is off
- **THEN** start is refused with the number needed

### Requirement: Lifetime
A custom pack SHALL exist only in room memory and be deleted with the room. The server SHALL NOT write it to disk and SHALL NOT log entry text.

#### Scenario: Room expires
- **WHEN** the room is removed
- **THEN** its custom pack is gone

### Requirement: Host reconnect and transfer
If the host leaves, the pack SHALL stay with the room and the new host SHALL be able to see and change it.

#### Scenario: Host transfer
- **WHEN** host role passes to another player
- **THEN** the new host sees the pack's entry count and can replace it

### Requirement: Server packs
The server SHALL load every valid pack file from the directory in `SUPPOSED_DOG_PACKS_DIR` at start and offer each, named by its file name, to every host. Files SHALL follow the same validation and limits as host packs. An invalid file SHALL be skipped with one log line naming the file and the reason, not its contents. The server SHALL NOT write to the directory.

#### Scenario: Pack file present
- **WHEN** the directory holds `family.txt` with 40 valid lines
- **THEN** every host sees a pack "family" with 40 entries

#### Scenario: Directory unset or missing
- **WHEN** the variable is unset or the directory does not exist
- **THEN** only built-in packs are offered and the server starts normally

#### Scenario: Bad file
- **WHEN** a file has 3 valid entries
- **THEN** it is skipped, others load, and startup is not blocked

#### Scenario: Name clash
- **WHEN** a file name equals a built-in pack id
- **THEN** the file is skipped and the clash is logged
