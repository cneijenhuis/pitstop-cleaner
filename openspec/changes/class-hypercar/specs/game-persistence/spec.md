# game-persistence

## MODIFIED Requirements

### Requirement: Remembered on the device
For each track and class the best points of Quick Stop and of a race, and the chosen track and class, an unfinished race with its track and class, the sound switch and whether the instructions were seen SHALL be kept on the device. Rounds changed by address parameters SHALL NOT count as best results. Missing, damaged or refused storage SHALL NOT disturb the game: it then starts with defaults.

#### Scenario: New best
- **WHEN** a stop gives more points than the best of its mode
- **THEN** the results screen says so, and the menu shows it after a restart

#### Scenario: Damaged storage
- **WHEN** the stored text is unreadable or storage is blocked
- **THEN** the game starts with defaults and without an error

#### Scenario: Stored by an older version
- **WHEN** the device holds a best result that was stored with a grade
- **THEN** its points are kept and shown

#### Scenario: Best of before
- **WHEN** the device holds a best result on Normal from an older version
- **THEN** it is shown as the best of Quick Stop, and one on Hard is kept but not shown

#### Scenario: Best of the time with one track
- **WHEN** the device holds best results or an unfinished race from a version without tracks
- **THEN** they belong to Me Lons, and the other tracks have none yet

#### Scenario: An older version in between
- **WHEN** a version from before the tracks has been used after bests were set on other tracks
- **THEN** those bests are still there

#### Scenario: Best of the time with one class
- **WHEN** the device holds best results or an unfinished race from a version without classes
- **THEN** they belong to LMP2 on their track, and the other classes have none yet

#### Scenario: A version without classes in between
- **WHEN** a version from before the classes has been used after bests were set in other classes
- **THEN** those bests are still there
