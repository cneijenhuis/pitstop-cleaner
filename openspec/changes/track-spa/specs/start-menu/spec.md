# start-menu

## MODIFIED Requirements

### Requirement: Start menu
A menu SHALL show after loading, over the idle pit lane: the game's name, the track, "Quick Stop" and "Race" with the best result of each there (for a race to continue, on its track), a sound switch and the instructions. One tap on a mode SHALL start it. While a race is unfinished, it SHALL offer to continue it, naming the stop, or to start a new one; one with a finished stop is dropped only by a second tap. It SHALL fit 390x844, 375x667 and 844x390 unscrolled, with controls of 44 px or more.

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

#### Scenario: Unfinished race on another track
- **WHEN** the player continues a race that was begun on another track than the one chosen
- **THEN** the menu has named that track, and the race goes on there

#### Scenario: Best of a race elsewhere
- **WHEN** the unfinished race is on another track than the one chosen
- **THEN** "Continue race" shows the best race result of its own track, and "Quick Stop" that of the chosen one

#### Scenario: Low screen
- **WHEN** the screen is 667x375, the unfinished race is on another track and a new version is offered
- **THEN** the menu fits unscrolled

#### Scenario: Every input
- **WHEN** only touch, only a mouse or only a keyboard is used
- **THEN** every control of the menu, the choice of track included, can be reached and pressed
