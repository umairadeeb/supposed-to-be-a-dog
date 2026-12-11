# Spec Delta

## Purpose
Define the visual and interaction rules every screen follows, for phone controllers and the shared screen.

## ADDED Requirements

### Requirement: Tokens and consistency
All screens SHALL use shared design tokens for colour, type, spacing, radius, and motion. No screen SHALL define its own one-off colour values.

#### Scenario: Token usage
- **WHEN** the style lint runs
- **THEN** raw colour literals outside the token file are reported

### Requirement: Phone layout
Phone screens SHALL present one primary action, tap targets of at least 44 px, and work from 320 px width in portrait. The drawing canvas SHALL fit the width without scrolling.

#### Scenario: Narrow phone
- **WHEN** the viewport is 320 by 640
- **THEN** all controls on the drawing screen are reachable without horizontal scroll

### Requirement: Shared screen layout
The TV layout SHALL be readable at 3 metres: body text at least 28 px at 1080p, room code and timers prominent. It SHALL work on constrained TV browsers.

#### Scenario: TV browser
- **WHEN** the TV layout loads in the TV test browser profile
- **THEN** no layout is clipped and the room code is visible

### Requirement: Motion and accessibility
Animations SHALL be disabled or reduced when the user prefers reduced motion. Text contrast SHALL meet WCAG AA. Timers SHALL not rely on colour alone.

#### Scenario: Reduced motion
- **WHEN** the OS requests reduced motion
- **THEN** transitions are reduced to fades or none

### Requirement: Offline assets
The client SHALL load fonts, images and sounds from its own origin with no external network requests.

#### Scenario: No internet
- **WHEN** the client loads on a network without internet access
- **THEN** every asset loads and no request goes to another origin
