# skribbl-mode Specification

## Purpose

Define the skribbl-style game: one live artist per turn, everyone else guessing by typing before the timer ends.

## Requirements

### Requirement: Turn flow
Each round SHALL give every player one turn as artist, in a fixed order, skipping players who are disconnected at turn start. A turn SHALL have a word-choice stage, a drawing stage with a deadline, and a short summary.

#### Scenario: Word choice timeout
- **WHEN** the artist does not choose a word before the choice deadline
- **THEN** the server picks one of the offered words at random

#### Scenario: Artist disconnects
- **WHEN** the artist stays disconnected for more than the grace period during drawing
- **THEN** the turn ends with no artist score and the next turn starts

### Requirement: Guessing
Non-artist players SHALL submit text guesses during drawing. The server SHALL compare guesses to the word after trimming, case-folding and removing accents. A correct guess SHALL be hidden from other guessers. A near-miss SHALL be reported only to the guesser. A player SHALL NOT guess after being correct; the artist SHALL NOT guess.

#### Scenario: Correct guess
- **WHEN** a guesser sends the right word
- **THEN** others see "guessed it" without the word, and the guesser gains points

#### Scenario: Duplicate guess
- **WHEN** a player repeats an earlier guess in the same turn
- **THEN** it is ignored and not counted against rate limits twice

#### Scenario: All guessed
- **WHEN** every guesser has guessed correctly
- **THEN** the drawing stage ends early

### Requirement: Hints and secrecy
The word SHALL be visible only to the artist until the turn ends. Guessers SHALL see the word length and progressive letter hints at configured times.

#### Scenario: Spectator view
- **WHEN** a spectator is in the room during a turn
- **THEN** they see blanks and hints only

### Requirement: Scoring
A correct guess SHALL score more the earlier it arrives. The artist SHALL score from the number and speed of correct guesses. Nobody scoring SHALL NOT make the artist lose points. Final scores SHALL be ranked, with ties shared.

#### Scenario: Nobody guesses
- **WHEN** the timer ends with no correct guess
- **THEN** the word is revealed and no points are awarded

### Requirement: Never-submit and limits
A player who never guesses SHALL simply score zero for the turn. The mode SHALL work with 3 to 20 players.

#### Scenario: Twenty players
- **WHEN** 20 players play one round
- **THEN** all 20 turns complete and scores are ranked
