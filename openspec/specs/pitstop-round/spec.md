# pitstop-round Specification

## Purpose
One pit stop from the tap that starts it to the end card: arrival, jumping on and off, the length of the stop, overrun and what is recorded.

## Requirements

### Requirement: Round flow
A round SHALL run through ready, arriving, stopped, leaving and over. It SHALL start with a tap, click or key, and after it a button SHALL start the next one. The flow SHALL be a pure state machine driven by fixed time steps, so that the same settings and inputs give the same round. The round SHALL stand still while the page is hidden.

#### Scenario: A full stop
- **WHEN** the player starts a round, jumps on after the car has stopped, cleans and hops off in time
- **THEN** the car leaves as soon as the crew is done, and the round is over once it has left the box

#### Scenario: Next stop
- **WHEN** the player presses the button after a round
- **THEN** a new round with a new dirty windscreen is ready without reloading the page

#### Scenario: Switching apps
- **WHEN** the page is hidden for a minute during a stop
- **THEN** the stop continues with the same time left

### Requirement: Jump timing and stumble
Jumping on SHALL be possible from the moment the car stands still. Trying it while the car is still arriving SHALL make the player stumble, visibly, and land on the hood one second later than a jump at the moment of stopping would have. A short note SHALL say that it was too early. Further attempts during the stumble SHALL do nothing.

#### Scenario: Perfect jump
- **WHEN** the player taps just after the car has stopped
- **THEN** the jump starts at once

#### Scenario: Too early
- **WHEN** the player taps one second before the car stops
- **THEN** they stumble and land on the hood one second later than with a perfect jump, the round records the stumble, and a note says why

### Requirement: Stop length
The crew's work SHALL take a set time per stop, 30 seconds by default, counted from the moment the car stands still. The time left SHALL NOT be shown on the screen, neither as a number nor as a gauge: the player judges it by the work of the crew. The end SHALL be announced by the fuel hose leaving two to three seconds before it and the car being let down, clear without sound. Nothing about the result SHALL be shown during the stop.

#### Scenario: Knowing the time
- **WHEN** the player is cleaning with the sound off and three seconds are left
- **THEN** the fuel hose is taken away and then the car is let down, and no timer is on the screen

### Requirement: Hopping on and off
The player SHALL be able to hop off at any time while the car stands. While the crew is still working they SHALL be able to jump back on. Leaving early SHALL bring no advantage. If the player is not on the car when the crew is done, the car SHALL be released.

#### Scenario: Never jumped
- **WHEN** the player stays beside the car until the crew is done
- **THEN** the car leaves with the dirt still on the windscreen

#### Scenario: Back on
- **WHEN** the player hops off with ten seconds left and jumps on again
- **THEN** they can go on cleaning with the time that is left

### Requirement: Overrun
The car SHALL never leave while the player is on it. From the moment the crew is done until the player has landed beside the car, the extra time SHALL be counted, told only by the crew and not shown as a number, and recorded for the score. After 15 seconds the crew SHALL pull the player off and the round SHALL end.

#### Scenario: Three seconds too long
- **WHEN** the player lands beside the car three seconds after the crew is done
- **THEN** the round records an overrun of three seconds and the car leaves

#### Scenario: Pulled off
- **WHEN** the player is still on the hood 15 seconds after the crew is done
- **THEN** they are taken off without doing anything, and the recorded overrun is 15 seconds

### Requirement: Round settings and record
A round SHALL be described by stop length, dirtiness and seed, and SHALL end with a record of coverage, quality, overrun, stumbles and time spent on the hood. The address parameter `stop` SHALL set the stop length from 10 to 120 seconds; invalid values SHALL be ignored.

#### Scenario: Same stop again
- **WHEN** two rounds have the same settings and the same inputs at the same times
- **THEN** their records are identical

### Requirement: Provisional end card
Until the results screen exists, a small card SHALL show after the car has left how much was cleaned, how much is smeared, the overrun and the button for the next stop.

#### Scenario: After the stop
- **WHEN** the car has left the box
- **THEN** the card appears within one second with those values
