# race Specification

## Purpose
The second way to play: a race of 24 hours with five pit stops at different times of day, its result, and leaving and continuing it.

## Requirements

### Requirement: Course of a race
A race SHALL consist of five stops in one race of 24 hours that starts at 16:00: at about 18:00 in daylight, 21:45 at dusk, 1:30 at night, 6:20 at dawn and 12:30 in full daylight. Each SHALL be a stop as in Quick Stop, with a windscreen of its own, equally dirty. Each SHALL start at once, without a screen before it.

#### Scenario: Five stops
- **WHEN** the player starts a race and chooses "Next stop" after each stop
- **THEN** the car of the next stop comes in at once, the five times of day follow in this order, and after the fifth the result of the race shows

#### Scenario: While playing
- **WHEN** a stop of the race runs
- **THEN** no time, number or gauge is on the screen, as in Quick Stop

### Requirement: Result of a race
After the fifth stop the results of that stop SHALL lead on to the result of the race: the average of the five stops from 0 to 100, large, and the five stops with time of day and points. It SHALL say so when it is a new best. "New race" and "Menu" SHALL be offered. Once the fifth stop counts, "Menu" on the way out of it SHALL lead to the result of the race first. No grade and no red.

#### Scenario: Adding up
- **WHEN** the stops gave 80, 90, 70, 60 and 100 points
- **THEN** the result is 80, and all five are listed with their time of day

#### Scenario: Menu after the fifth stop
- **WHEN** the player chooses "Menu" on the results of the fifth stop, or in the pause while its car leaves
- **THEN** the result of the race shows, and its "Menu" leads to the menu

#### Scenario: On the phone
- **WHEN** the screen is 390x844, 375x667 or 844x390
- **THEN** everything is visible without scrolling and nothing is cut off

### Requirement: Leaving and continuing a race
The course of a race SHALL be kept on the device after each stop. If the player leaves, or the game is closed, the race SHALL be continued with the next stop not yet finished. A stop broken off SHALL start again from its beginning with the same windscreen. A new race SHALL be possible at any time.

#### Scenario: Closed between stops
- **WHEN** the game is closed after the second stop and opened the next day
- **THEN** the menu offers to continue with stop 3 of 5 or to start a new race
