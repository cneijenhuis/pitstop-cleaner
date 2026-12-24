# start-menu Specification

## Purpose
The screen the game opens with: difficulty, best results, sound and the way into a round.

## Requirements

### Requirement: Start menu
After loading, a menu SHALL show over the idle pit lane: the name of the game, the two difficulties, the best result of each, a button to play, a sound switch and a way to the instructions. One tap on play SHALL start with the difficulty used last. It SHALL fit 390x844, 375x667 and 844x390 without scrolling, with controls at least 44 px high, and work with touch, mouse and keyboard.

#### Scenario: Coming back
- **WHEN** a player who last played Hard opens the game again
- **THEN** Hard is chosen, its best result is shown, and one tap starts the round

#### Scenario: From the results
- **WHEN** the player chooses "Menu" on the results screen
- **THEN** the menu shows, with a new best result if there was one

### Requirement: Difficulty
Normal SHALL be the stop as before: same dirt, same effort, 30 seconds. Hard SHALL take the same time with at least 1.5 times as many bugs, and with dirt that one soaked pass of the cloth does not remove. All dirt SHALL still be removable. Points and grades SHALL be computed the same way for both.

#### Scenario: Several passes
- **WHEN** a soaked bug is wiped once on Hard
- **THEN** a visible part of it stays, and a second or third soaked pass removes it

#### Scenario: Comparable effort
- **WHEN** the scripted good stop of the tests is played on both
- **THEN** it gives clearly fewer points on Hard, at least 50, and the best possible script still reaches an A

### Requirement: Sound switch
A switch in the menu and in the pause SHALL turn all sound off and on at once. It SHALL be remembered.

#### Scenario: Silent start
- **WHEN** sound was switched off and the game is opened again
- **THEN** nothing is heard until it is switched on
