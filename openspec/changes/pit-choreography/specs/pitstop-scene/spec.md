# pitstop-scene

## ADDED Requirements

### Requirement: Signals at the end of the stop
Each mechanic SHALL raise a hand clearly above the head when the work at the wheel is done, and SHALL keep it up until the car controller lifts the board. All hands SHALL be up before the car is let down. The car controller SHALL look at the mechanics and hold the board in front of the car until all are done and the player is off the car, and SHALL lift it before the car moves.

#### Scenario: In time
- **WHEN** a stop ends and the player hopped off in time
- **THEN** all hands are up first, then the car is let down, then the board is lifted, and then the car goes

#### Scenario: Player still on the car
- **WHEN** the crew is done and the player goes on cleaning
- **THEN** the hands stay up and the board stays down until the player is off

#### Scenario: No arms for an empty box
- **WHEN** the car has left the box
- **THEN** no arm is up any more

## MODIFIED Requirements

### Requirement: Arrival and departure
The car SHALL come along the driving lane, turn into the box within 3 to 5 seconds, brake and stand straight at its mark. It SHALL turn out and drive off at pit speed, seen until far down the lane. It SHALL point where it drives, front wheels steering, wheels turning with its speed, and pass through no crew, equipment, neighbour or player. The resting view SHALL follow the arriving car part of the way on a narrow screen, and turn after the leaving one unless motion is reduced.

#### Scenario: Stopping at the mark
- **WHEN** the car has stopped
- **THEN** it stands exactly where the hood pose expects it and does not move until it is released

#### Scenario: Seen coming in portrait
- **WHEN** the car drives in on an upright phone
- **THEN** it is in the picture from the way in on, and a drag by the player still turns the view as usual

#### Scenario: Seen leaving
- **WHEN** the car turns out and drives away
- **THEN** the view turns after it evenly over about two and a half seconds, letting go of the player's own turn, so that the car is in the picture until it is far down the lane, also while the results come up

#### Scenario: Drag during the departure
- **WHEN** the player drags while the car leaves
- **THEN** the turn stops where it is, and the view is the player's from then on

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion
- **THEN** the view does not turn after the leaving car

#### Scenario: Turning in and out
- **WHEN** the car arrives and later leaves
- **THEN** it is seen in the driving lane first, crosses the painted band into the box, and crosses the band again into the lane when it leaves, without sliding sideways
