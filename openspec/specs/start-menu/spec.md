# start-menu Specification

## Purpose
The screen the game opens with: the two ways to play, best results, sound and the way into a round.

## Requirements

### Requirement: Start menu
A menu SHALL show after loading, over the idle pit lane: the name of the game, "Quick Stop" and "Race" with the best result of each, a sound switch and a way to the instructions. One tap on a mode SHALL start it. While a race is unfinished, it SHALL offer to continue it, naming the stop, or to start a new one; one with a finished stop is dropped only by a second tap. It SHALL fit 390x844, 375x667 and 844x390 unscrolled, with controls of 44 px or more, for touch, mouse and keyboard.

#### Scenario: Coming back
- **WHEN** a player opens the game again
- **THEN** the best results of both modes are shown, and one tap starts either

#### Scenario: Dropping a race
- **WHEN** the player taps "New race" while an unfinished race has a finished stop
- **THEN** the button asks to be tapped again, and the race is kept until a tap at least 0.4 s later

#### Scenario: Nothing to lose
- **WHEN** the unfinished race has no finished stop
- **THEN** one tap on "New race" starts a new one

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

### Requirement: Sound switch
A switch in the menu and in the pause SHALL turn all sound off and on at once. It SHALL be remembered.

#### Scenario: Silent start
- **WHEN** sound was switched off and the game is opened again
- **THEN** nothing is heard until it is switched on
