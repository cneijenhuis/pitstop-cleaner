# pitstop-round

## MODIFIED Requirements

### Requirement: Round flow
A round SHALL run through ready, arriving, stopped, leaving and over. It SHALL start from the menu; after it, buttons SHALL lead to the next one, the same again or the menu. The flow SHALL be a pure state machine driven by fixed time steps, so that the same settings and inputs give the same round. The round SHALL stand still while it is paused or the page is hidden.

#### Scenario: A full stop
- **WHEN** the player starts a round, jumps on after the car has stopped, cleans and hops off in time
- **THEN** the car leaves as soon as the crew is done, and the round is over once it has left the box

#### Scenario: Next stop
- **WHEN** the player presses the button after a round
- **THEN** a new round with a new dirty windscreen is ready without reloading the page

#### Scenario: Switching apps
- **WHEN** the page is hidden for a minute during a stop
- **THEN** the stop continues with the same time left
