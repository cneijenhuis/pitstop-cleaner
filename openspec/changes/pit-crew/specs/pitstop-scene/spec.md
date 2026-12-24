# pitstop-scene

## ADDED Requirements

### Requirement: Look of the crew
Crew members SHALL look like people in loose fire suits: tapered limbs without visible balls at the joints, folds where cloth bunches, belt, cuffs, knee pads, long shoes, and gloved fingers around what they hold. Suits SHALL be clearly darker than the car, with few bright accents, helmets with a wide visor and no visible skin on those at the car. At least two kinds of helmet and visibly different heights SHALL occur. Badges and names SHALL be invented, and red SHALL NOT be a fill.

#### Scenario: Beside a photograph
- **WHEN** a picture of a mechanic at the wheel is laid beside a photograph of the same work
- **THEN** outline, weight and clothing agree, and nothing makes one think of a doll

#### Scenario: Figures and car
- **WHEN** the player looks at the car with the crew around it
- **THEN** each figure can be told apart from the car at a glance

### Requirement: Roles and poses
The crew SHALL include a car controller in front of the car, one person refuelling, one with a fire extinguisher, and people changing wheels. Working poses SHALL be unbalanced and different from each other, with a rounded back, staggered feet and the head towards the work. Feet, knees and hands SHALL stay on what they touch: no sliding, no floating, no hand beside its tool. Limbs SHALL NOT pass through the body, the car or another person.

#### Scenario: Changing a wheel
- **WHEN** a wheel is changed
- **THEN** it is seen being taken off, put down and replaced by a person whose hands are on it

#### Scenario: Waiting
- **WHEN** the crew waits for the car
- **THEN** no two people stand in the same way, and each moves a little

#### Scenario: Clear way
- **WHEN** the car comes in or leaves
- **THEN** the car controller and all others are out of its way and out of the player's way

### Requirement: Cost of the crew
With the crew at work the whole scene SHALL stay within its limits of draw calls and triangles, and moving the crew SHALL take at most 2 ms per frame on the main thread without allocating.

#### Scenario: Busiest moment
- **WHEN** all wheels are being changed while the player looks at the whole car
- **THEN** draw calls, triangles and time are within the limits
