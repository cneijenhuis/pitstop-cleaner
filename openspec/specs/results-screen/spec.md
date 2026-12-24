# results-screen Specification

## Purpose
What is shown after a stop: points and where they come from, the windscreen before and after with the sight zones, and the ways on.

## Requirements

### Requirement: Result of the stop
Within one second after the car has left, a results screen SHALL show over the scene the total, the driver's line and the three parts: share cleaned with its points, share smeared with the points lost, overrun in seconds with the points lost. The parts SHALL add up to the total, unless it was limited to 0. Red SHALL NOT be used. Nothing of it SHALL be shown before. There SHALL be no grade.

#### Scenario: Adding up
- **WHEN** a stop ends with 96% cleaned, no smears and 1.2 seconds of overrun
- **THEN** the screen shows 75 for the glass, nothing lost to smears, 20 lost to overrun and a total of 55

#### Scenario: On the phone
- **WHEN** the screen is 390x844, 375x667 or 844x390
- **THEN** everything is visible without scrolling and nothing is cut off

### Requirement: Windscreen before and after
The results screen SHALL show a picture of the whole windscreen as the player sees it, with its dirt and smears after the stop, and SHALL allow switching to how it was before. Leftover dirt SHALL be easy to find, also small specks. The driver's two sight zones SHALL be outlined and named with their weight; only here they are ever shown.

#### Scenario: Where it was missed
- **WHEN** a few bugs and a strip at the edge were left
- **THEN** both can be seen in the picture at the place where they are on the glass

#### Scenario: Switching
- **WHEN** the player taps "Before" and then "After"
- **THEN** the picture shows the windscreen as it came in, and then as it left

### Requirement: On to the next stop
The results screen SHALL offer "Same again", with the same windscreen and stop length, "Next stop", with a new windscreen, and "Watch replay". In a race "Same again" SHALL NOT be offered, and after the last stop "Result of the race" SHALL take the place of "Next stop". Buttons SHALL be at least 44 px high and SHALL take no input for the first 0.4 seconds. Enter or Space SHALL start the next stop unless another control has the focus.

#### Scenario: Same again
- **WHEN** the player chooses "Same again"
- **THEN** the round is ready to start with the identical dirt as before

#### Scenario: A late tap
- **WHEN** a finger that was wiping taps where a button appears within 0.4 seconds
- **THEN** nothing happens

#### Scenario: Replay
- **WHEN** the player chooses "Watch replay" and comes back from it
- **THEN** the same results are shown again, and all ways on are still there

#### Scenario: In a race
- **WHEN** the results of the second stop of a race show
- **THEN** they say which stop of the race it was and at what time, and "Next stop" leads to the third
