# Spec Delta

## Purpose

Defines the final results stage that closes every game: the podium, its animated characters, the things players throw at it, and how it behaves on weak devices.

## ADDED Requirements

### Requirement: Final results stage renders in 3D
The client SHALL render the podium, characters, ground and thrown items of the final results page as a live 3D scene, on player phones and on the shared screen, in every game mode.

#### Scenario: Game ends with a shared screen
- **WHEN** a game reaches the final scores and a shared screen is attached
- **THEN** the shared screen and every capable phone show the 3D stage

#### Scenario: Game ends without a shared screen
- **WHEN** a game reaches the final scores and no shared screen is attached
- **THEN** every capable phone shows the 3D stage

#### Scenario: Other result screens
- **WHEN** the results of a single round are shown
- **THEN** no 3D scene is loaded or rendered

### Requirement: Standings decide the place and mood of each character
The stage SHALL place the top three score groups on the first, second and third steps and everyone else beside the podium. First place holds the trophy, second and third cheer, and the rest stand calmly.

#### Scenario: Tied players share a step
- **WHEN** two or more players have the same score
- **THEN** they stand on the same step with the same mood

#### Scenario: Full room
- **WHEN** 20 players are in the final standings
- **THEN** all 20 characters are inside the visible stage

#### Scenario: Everyone ties
- **WHEN** 20 players finish with the same score
- **THEN** all 20 stand on the first step inside the visible stage

#### Scenario: Duplicate names
- **WHEN** two players have the same name
- **THEN** each has their own character and name label

### Requirement: Every avatar has a 3D character
The client SHALL provide a distinct 3D head and outfit for each preset avatar. The player's accent colour SHALL appear on the name label.

#### Scenario: Missing or unknown avatar
- **WHEN** a player has no avatar or an id the client does not know
- **THEN** the nervous dog character is shown

### Requirement: Enough avatars for a full room
The game SHALL offer 24 preset avatars, so that each of the 20 players in a full room can have a different one.

#### Scenario: Full room
- **WHEN** 20 players are in a room
- **THEN** no two of them have the same avatar

#### Scenario: Saved avatar no longer exists
- **WHEN** a returning player's device remembers an avatar that was removed
- **THEN** the player joins normally and gets a free avatar

### Requirement: Faces match outside the stage
The lobby, avatar picker and scoreboard SHALL show still pictures of the same 3D heads without running a 3D scene for them.

#### Scenario: Avatar picker
- **WHEN** a player opens the avatar picker
- **THEN** all 24 faces appear as still pictures and no 3D code is downloaded

### Requirement: Same backdrop on every screen
The stage SHALL show one of the four outdoor photos behind the 3D ground, chosen so that every screen of the same game shows the same one.

#### Scenario: Two screens in one game
- **WHEN** a phone and the shared screen show the same finale
- **THEN** both show the same backdrop

#### Scenario: Reload during the finale
- **WHEN** a player reloads or reconnects during the finale
- **THEN** the same backdrop and standings appear again

### Requirement: Throwables play in the 3D scene
Fireworks, tomatoes, eggs, confetti, the bird ride and the cat attack SHALL appear in the 3D scene with their existing limits, sounds and durations.

#### Scenario: Cat attack
- **WHEN** a player unleashes the cats
- **THEN** the cats run at the characters of other players and never at the sender's

#### Scenario: Cat attack without targets
- **WHEN** the sender is the only character on the stage
- **THEN** the cats still run across the stage and no error occurs

#### Scenario: Bird ride
- **WHEN** a player rides a bird
- **THEN** their character leaves the podium, flies, and returns when the ride ends

#### Scenario: Heavy use
- **WHEN** more than 30 effects are active
- **THEN** the oldest are removed first

### Requirement: Automatic 2D fallback
The client SHALL show the 2D stage with the same standings and throwables whenever the 3D stage cannot run, without any player action.

#### Scenario: No 3D support
- **WHEN** the browser cannot create a 3D graphics context
- **THEN** the 2D stage is shown

#### Scenario: 3D code fails to load
- **WHEN** the 3D code cannot be downloaded or throws an error
- **THEN** the 2D stage is shown and the scoreboard and buttons keep working

#### Scenario: Graphics context is lost
- **WHEN** the device takes the graphics context away during the finale
- **THEN** the 2D stage replaces the 3D stage

#### Scenario: 3D is still loading
- **WHEN** the finale starts before the 3D code is ready
- **THEN** the 2D stage is shown until the 3D stage can draw

### Requirement: Quality adapts to the device
The client SHALL start phones at a lower graphics quality than the shared screen, lower the quality when frames are slow, and use the 2D stage when the lowest quality stays below 30 frames per second.

#### Scenario: Slow device
- **WHEN** a device stays below 30 frames per second at its current quality
- **THEN** the quality drops one level, and after the lowest level the 2D stage is shown

#### Scenario: No switching back and forth
- **WHEN** the quality was lowered during a finale
- **THEN** it is not raised again during that finale

#### Scenario: Page in the background
- **WHEN** the page is hidden
- **THEN** the scene stops drawing, and the hidden time does not count as slow frames

### Requirement: Reduced motion
The stage SHALL respect the device's reduced-motion setting.

#### Scenario: Reduced motion is on
- **WHEN** a device asks for reduced motion
- **THEN** characters hold a still pose, the camera does not move, and throws show only their end result

### Requirement: Results stay readable and operable
Names, standings, awards and buttons SHALL be text and native controls outside the 3D scene, and the 3D scene SHALL be hidden from assistive technology.

#### Scenario: Screen reader
- **WHEN** a screen reader user reaches the finale
- **THEN** they can read the full standings and use every button without the 3D scene

#### Scenario: Spectator or late joiner
- **WHEN** a spectator or late joiner is in the room at the finale
- **THEN** they see the same stage, and only players in the standings have characters

### Requirement: Rematches do not leak
The client SHALL release the graphics resources of the 3D stage when the finale closes.

#### Scenario: Ten rematches
- **WHEN** ten games are finished in a row without reloading
- **THEN** at most one 3D graphics context exists at any time and no earlier scene keeps drawing
