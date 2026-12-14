# drawful-mode Specification

## Purpose

Preserve the existing Drawful-style game (draw a prompt, write fake answers, vote, score) as a selectable mode.

## Requirements

### Requirement: Behaviour preserved
The `drawful` mode SHALL follow the baseline loop (drawing, guessing, voting, results, final scores), scoring rules, timers, and results staging (tally, best fake, truth with drawing, standings) of the fork baseline.

#### Scenario: Baseline game
- **WHEN** 3 players play one round in `drawful`
- **THEN** phases, scores, and staging equal the baseline

### Requirement: Larger rooms
`drawful` SHALL work with up to 20 players. Each drawing SHALL be shown one by one in results, and the results screen SHALL remain usable on a phone-only room.

#### Scenario: 20 players
- **WHEN** 20 players play one round
- **THEN** every drawing is revealed once, in order, with its guesses and votes

### Requirement: Duplicate guesses
A fake answer equal (case-insensitive, trimmed) to the true prompt SHALL be rejected, and two identical fake answers SHALL be merged into one voting option.

#### Scenario: Guess equals truth
- **WHEN** a player submits the true prompt as their fake
- **THEN** they are asked to enter another answer
