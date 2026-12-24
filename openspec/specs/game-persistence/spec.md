# game-persistence Specification

## Purpose
What the game remembers on the device between visits: best results and settings.

## Requirements

### Requirement: Remembered on the device
The best points per difficulty, the difficulty used last, the sound switch and whether the instructions were seen SHALL be kept on the device. Rounds changed by address parameters SHALL NOT count as best results. Missing, damaged or refused storage SHALL NOT disturb the game: it then starts with defaults.

#### Scenario: New best
- **WHEN** a stop gives more points than the best on its difficulty
- **THEN** the results screen says so, and the menu shows it after a restart

#### Scenario: Damaged storage
- **WHEN** the stored text is unreadable or storage is blocked
- **THEN** the game starts with defaults and without an error

#### Scenario: Stored by an older version
- **WHEN** the device holds a best result that was stored with a grade
- **THEN** its points are kept and shown
