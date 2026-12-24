# pitstop-scene

## ADDED Requirements

### Requirement: Pace of the crew
Mechanics SHALL jog whenever they go more than two steps, with a wheel too, and SHALL work briskly. They SHALL go on to the second side at most 1.5 seconds after the first wheel is tight, so that both pairs are done well before the refuelling, which takes longest. Longer stops SHALL NOT make them slower.

#### Scenario: Round the car
- **WHEN** a pair changes sides
- **THEN** it jogs at 2 to 3.5 m/s with both feet off the ground for a moment in each stride, speeds up and slows down believably, and is there within about 2.5 seconds

#### Scenario: Waiting for the fuel
- **WHEN** all wheels are tight and fuel still flows
- **THEN** each gun mechanic has raised a hand when done, has lowered it after about 3 seconds once the controller has nodded, and waits like the carriers clear of the car; when the hose is off both raise a hand again, and only then is the car let down

### Requirement: Small mishaps
In every stop one to four small things SHALL go wrong at the wheels, chosen from the seed of the stop: the gun does not catch when loosening or tightening and has to be put on again; the old wheel sticks and has to be rocked loose; the new one does not go onto the hub at first. Each SHALL cost 0.5 to 1.5 seconds, be seen and heard, and move the rest of that pair's work. The length of the stop SHALL NOT change.

#### Scenario: Gun does not catch
- **WHEN** this mishap happens
- **THEN** a short rattle is heard, the mechanic takes the gun back, sets it again and the second burst works

#### Scenario: Putting on a wheel
- **WHEN** any new wheel is put on
- **THEN** it is wiggled onto the hub, a little every time and clearly longer when it goes wrong

#### Scenario: No two stops alike
- **WHEN** ten stops with different seeds are watched
- **THEN** kind, place and moment of the mishaps differ, and "Same again" repeats those of its stop

#### Scenario: Bad luck
- **WHEN** all mishaps meet one pair
- **THEN** it still has its hand up before the car is let down

## MODIFIED Requirements

### Requirement: Signals at the end of the stop
Each gun mechanic SHALL raise a hand clearly above the head for about 3 seconds when the second wheel is tight, and again when the fuel hose is off, then until the car controller lifts the board. Both hands SHALL be up before the car is let down. The car controller SHALL look at the mechanics and hold the board in front of the car until all are done and the player is off the car, and SHALL lift it before the car moves.

#### Scenario: In time
- **WHEN** a stop ends and the player hopped off in time
- **THEN** both hands are up first, then the car is let down, then the board is lifted, and then the car goes

#### Scenario: Player still on the car
- **WHEN** the crew is done and the player goes on cleaning
- **THEN** the hands stay up and the board stays down until the player is off

#### Scenario: No arms for an empty box
- **WHEN** the car has left the box
- **THEN** no arm is up any more
