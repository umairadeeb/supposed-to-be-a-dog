# chain-mode Specification

## Purpose

Define the chain game in which each player starts a chain and chains pass between players, alternating between drawing and describing, then all chains are revealed.

## Requirements

### Requirement: Chain assignment
Each player SHALL own one chain. At each step every player SHALL work on exactly one chain, not their own after step 0, and no player SHALL work on the same chain twice. The number of steps SHALL not exceed the player count.

#### Scenario: Rotation
- **WHEN** 5 players play 5 steps
- **THEN** every chain receives one contribution from each player and no player touches a chain twice

#### Scenario: Capped steps
- **WHEN** 20 players play with the default cap
- **THEN** each chain has the capped number of steps and no player repeats a chain

### Requirement: Step flow
Step 0 SHALL ask every player for a start word or phrase within a deadline. Later steps SHALL alternate: draw the previous text, then describe the previous drawing. A player SHALL see only the immediately preceding item of the chain.

#### Scenario: Hidden history
- **WHEN** a player works on step 3 of a chain
- **THEN** they see only step 2 of that chain

### Requirement: Presets
The mode SHALL offer `drawAndGuess` and `whispers` presets that set the start-stage prompt and the allowed text length for descriptions.

#### Scenario: Preset chosen
- **WHEN** the host chooses `whispers`
- **THEN** the start stage asks for a sentence and description limits follow the preset

### Requirement: Missing submissions and disconnects
If a player does not submit before a step deadline, the server SHALL insert a placeholder (a blank drawing or a stock text) and continue. A reconnecting player SHALL get the current step and any draft saved by the server. A player disconnected beyond the grace period SHALL be skipped with placeholders for the rest of the game.

#### Scenario: Never submits
- **WHEN** a player submits nothing at step 2
- **THEN** their contribution is a placeholder and the next player sees it labelled

### Requirement: Duplicate and invalid text
Text SHALL be trimmed, length-limited and stripped of control characters. An empty text SHALL be rejected before the deadline; at the deadline it becomes a placeholder. Two players writing the same text SHALL both be accepted (chains are independent).

#### Scenario: Empty text
- **WHEN** a player submits only spaces
- **THEN** the submission is rejected with a message

### Requirement: Reveal order
After the last step, chains SHALL be revealed one at a time, each from the start text to the final item, one item per host step. Each item SHALL show who made it.

#### Scenario: Reveal a chain
- **WHEN** the host starts chain 2
- **THEN** all clients show its start text, then each following item in order on each host step

### Requirement: Limits
The mode SHALL support 3 to 20 players.

#### Scenario: Two players
- **WHEN** the host starts with 2 players
- **THEN** start is refused with the minimum shown
