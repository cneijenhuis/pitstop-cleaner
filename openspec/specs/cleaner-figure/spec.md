# cleaner-figure Specification

## Purpose
The player's own figure as others see it: how the cleaner looks and moves in the replay.

## Requirements

### Requirement: The cleaner from outside
In the replay the cleaner SHALL be a whole person in the team's suit and helmet, of the same quality as the crew, told apart from it by the yellow cloth, the bottle and lighter shoulders. While playing the figure SHALL NOT be drawn, nor cast a shadow.

#### Scenario: Beside the crew
- **WHEN** cleaner and mechanics are in one picture
- **THEN** they look like people of one team, and the cleaner is found at a glance

### Requirement: Moves of the cleaner
The figure SHALL wait beside the car, jump onto the hood, kneel there, spray and wipe, and hop off, at the recorded moments. The cloth SHALL lie on the glass where the player wiped, and the bottle SHALL point at the place sprayed. Knees and feet SHALL rest on the hood without sinking in, body and arms SHALL follow without jerks, and nothing SHALL pass through glass or car. A stumble SHALL be seen as such.

#### Scenario: Wiping across the glass
- **WHEN** the player wiped from one edge of the windscreen to the other
- **THEN** the figure leans and reaches along, with the hand on the cloth and the elbow bent as a person's

#### Scenario: Quick changes
- **WHEN** the player sprayed and wiped in quick turns
- **THEN** the hands move at the speed of a person and are at the glass when fluid or cloth touch it
