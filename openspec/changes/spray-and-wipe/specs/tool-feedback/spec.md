# tool-feedback

## ADDED Requirements

### Requirement: Cloth grip and wiping hand
The right hand SHALL hold the cloth in a closed grip whenever it is not touching the windscreen, with fingers and thumb closed around bunched cloth and loose ends hanging free. Only while wiping SHALL the hand open flat, with the cloth spread between glove and glass. The change between both SHALL be animated and SHALL take 0.1 to 0.25 seconds without delaying the wipe itself.

#### Scenario: Cloth at rest
- **WHEN** the player stands beside the car, jumps, sprays, or is on the hood without wiping
- **THEN** the fingers and thumb are closed around the cloth and it looks held, not balanced on or under an open hand

#### Scenario: Start of a wipe
- **WHEN** the player starts wiping
- **THEN** the hand moves to the touched point and opens flat, the cloth spreads between glove and glass, and cleaning starts at once without waiting for the animation

#### Scenario: During a wipe
- **WHEN** the player drags across the windscreen
- **THEN** the flat hand and cloth follow the stroke on the surface of the glass, and neither the hand, the cloth nor the forearm passes through it

#### Scenario: End of a wipe
- **WHEN** the player stops wiping
- **THEN** the hand closes around the cloth again and returns to its corner

#### Scenario: Interrupted animation
- **WHEN** wiping starts or stops while the hand is still opening or closing
- **THEN** the hand continues from its current shape without a jump
