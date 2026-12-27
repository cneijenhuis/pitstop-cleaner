# first-person-camera

## ADDED Requirements

### Requirement: Lean to the working hand
On the hood, body and camera SHALL lean softly towards the place where the hand wipes or sprays, and back to the middle once it rests. The arm SHALL stay as short and bent as this allows. The place on the glass under the finger SHALL stay under it while the view moves. The lean SHALL NOT change what a stroke cleans, and SHALL be much smaller for players who asked their device for reduced motion.

#### Scenario: Far corner
- **WHEN** the player wipes the far upper corner of the GT3's glass on an upright phone
- **THEN** the view has moved towards that corner, and the visible arm is clearly shorter than without the lean

#### Scenario: Finger held still
- **WHEN** the player touches the glass and does not move the finger
- **THEN** the cloth stays on the same place of the glass, within 5 mm, while the view leans, and nothing beside it is wiped

#### Scenario: To and fro
- **WHEN** the player wipes quickly from side to side or taps to spray at changing places
- **THEN** the view follows calmly without shaking or jumping

#### Scenario: Whole glass in reach
- **WHEN** the view is at its furthest lean
- **THEN** at least 80% of the glass is still in the picture, the rest comes back by itself, and every place of the glass can be reached without waiting

#### Scenario: Same cleaning
- **WHEN** the scripts of the tests are played with and without the lean
- **THEN** their points differ by at most 1
