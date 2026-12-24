# pause Specification

## Purpose
Stopping a running round and going on, by the player or when the page is left.

## Requirements

### Requirement: Pausing a round
While a round runs, a small button in a corner, Escape or P SHALL pause it: time, car, crew, dirt and sound stand still. A pause screen SHALL offer going on, in Quick Stop starting the stop again, the menu, the sound switch and the instructions. A press on the button SHALL NOT spray or wipe, and no stroke SHALL go on by itself after the pause.

#### Scenario: Going on
- **WHEN** the player pauses in the middle of a stop and goes on after a minute
- **THEN** the stop has the same time left and the same dirt, and the crew goes on where it was

#### Scenario: Finger on the glass
- **WHEN** the game is paused while a finger is wiping
- **THEN** after going on nothing is wiped until the glass is touched again

#### Scenario: In a race
- **WHEN** the player pauses a stop of a race
- **THEN** going on and the menu are offered, but not starting the stop again

### Requirement: Leaving the page
If the page was hidden during a round, the pause screen SHALL show when it is seen again. Before and after a round nothing SHALL be paused.

#### Scenario: A phone call
- **WHEN** a call covers the game during a stop and ends
- **THEN** the pause screen is there and no time was lost
