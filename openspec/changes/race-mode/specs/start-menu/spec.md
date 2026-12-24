# start-menu

## MODIFIED Requirements

### Requirement: Start menu
After loading, a menu SHALL show over the idle pit lane: the name of the game, "Quick Stop" and "Race" with the best result of each, a sound switch and a way to the instructions. One tap on a mode SHALL start it. While a race is unfinished, it SHALL offer to continue it, naming the stop, or to start a new one. It SHALL fit 390x844, 375x667 and 844x390 without scrolling, with controls at least 44 px high, and work with touch, mouse and keyboard.

#### Scenario: Coming back
- **WHEN** a player opens the game again
- **THEN** the best results of both modes are shown, and one tap starts either

#### Scenario: From the results
- **WHEN** the player chooses "Menu" on the results screen
- **THEN** the menu shows, with a new best result if there was one

### Requirement: Difficulty
Normal SHALL be the stop as before: same dirt, same effort, 30 seconds. Hard SHALL take the same time with at least 1.5 times as many bugs, and with dirt that one soaked pass of the cloth does not remove. All dirt SHALL still be removable. Points SHALL be computed the same way for both. Hard SHALL stay in the code and its tests, but SHALL NOT be offered to the player at present.

#### Scenario: Several passes
- **WHEN** a soaked bug is wiped once on Hard
- **THEN** a visible part of it stays, and a second or third soaked pass removes it

#### Scenario: Comparable effort
- **WHEN** the scripted good stop of the tests is played on both
- **THEN** it gives clearly fewer points on Hard, at least 50, and the best possible script still reaches 85

#### Scenario: Not offered
- **WHEN** a player who last played Hard opens the game after the update
- **THEN** no choice of difficulty is shown, and both modes are played on Normal
