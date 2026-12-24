# pitstop-scene

## ADDED Requirements

### Requirement: Changing the tyres in pairs
Two pairs SHALL change the wheels, one at the front and one at the rear, each made of a gun mechanic and a tyre carrier. Both pairs SHALL wait on the garage side and SHALL change the wheel there first, then the one on the lane side. The gun mechanic SHALL loosen the nut and pull the old wheel off; the carrier SHALL put the new wheel on and carry the old one to the garage side; the gun mechanic SHALL tighten the nut and go round the car to the next wheel, where the carrier SHALL arrive with a new one.

#### Scenario: One wheel
- **WHEN** a pair changes a wheel
- **THEN** gun, old wheel off, new wheel on, gun follow each other, each done by the right person with the hands on gun or wheel, and the old wheel is carried away and does not stay beside the car

#### Scenario: To the other side
- **WHEN** the first wheel of a pair is tight
- **THEN** the gun mechanic walks round the car with the gun and starts at the other side as the carrier arrives there with the next wheel, and nobody waits there for long

#### Scenario: Around the player
- **WHEN** the pairs go round the car while the player stands beside it, jumps on or hops off
- **THEN** nobody passes through the player, the car, another person, a hose or the board

#### Scenario: Ways of the wheels
- **WHEN** the stop is over
- **THEN** four new wheels are on the car, four old ones lie or stand on the garage side, and no wheel appeared or vanished in view

### Requirement: Board of the car controller
The board SHALL look like those used at Le Mans: a black board with rounded corners with the team's name and number, a long red arrow with a black edge pointing down from it, and a pole fixed at its side. While the car arrives and stands, the arrow's tip SHALL be close to the ground in front of the car, easy to read for the player; to release the car the controller SHALL swing it up and away. This arrow is the one exception to the rule that red is not used as a fill.

#### Scenario: Beside the photograph
- **WHEN** the board is laid beside the user's photograph
- **THEN** shape, proportions and colours agree, with the invented team and its number

## MODIFIED Requirements

### Requirement: Roles and poses
The crew SHALL include a car controller in front of the car, one person refuelling, one with a fire extinguisher, and two pairs changing wheels. Working poses SHALL be unbalanced and different from each other, with a rounded back, staggered feet and the head towards the work. Feet, knees and hands SHALL stay on what they touch: no sliding, no floating, no hand beside its tool. Limbs SHALL NOT pass through the body, the car or another person.

#### Scenario: Changing a wheel
- **WHEN** a wheel is changed
- **THEN** it is seen being taken off, put down and replaced by a person whose hands are on it

#### Scenario: Waiting
- **WHEN** the crew waits for the car
- **THEN** no two people stand in the same way, and each moves a little

#### Scenario: Clear way
- **WHEN** the car comes in or leaves
- **THEN** the car controller and all others are out of its way and out of the player's way

### Requirement: Signals at the end of the stop
Each gun mechanic SHALL raise a hand clearly above the head when the second wheel is tight, and SHALL keep it up until the car controller lifts the board. Both hands SHALL be up before the car is let down. The car controller SHALL look at the mechanics and hold the board in front of the car until all are done and the player is off the car, and SHALL lift it before the car moves.

#### Scenario: In time
- **WHEN** a stop ends and the player hopped off in time
- **THEN** both hands are up first, then the car is let down, then the board is lifted, and then the car goes

#### Scenario: Player still on the car
- **WHEN** the crew is done and the player goes on cleaning
- **THEN** the hands stay up and the board stays down until the player is off

#### Scenario: No arms for an empty box
- **WHEN** the car has left the box
- **THEN** no arm is up any more
