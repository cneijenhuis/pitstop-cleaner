# start-menu

## MODIFIED Requirements

### Requirement: Difficulty
Normal SHALL be the stop as before: same dirt, same effort, 30 seconds. Hard SHALL take the same time with at least 1.5 times as many bugs, and with dirt that one soaked pass of the cloth does not remove. All dirt SHALL still be removable. Points SHALL be computed the same way for both.

#### Scenario: Several passes
- **WHEN** a soaked bug is wiped once on Hard
- **THEN** a visible part of it stays, and a second or third soaked pass removes it

#### Scenario: Comparable effort
- **WHEN** the scripted good stop of the tests is played on both
- **THEN** it gives clearly fewer points on Hard, at least 50, and the best possible script still reaches 85
