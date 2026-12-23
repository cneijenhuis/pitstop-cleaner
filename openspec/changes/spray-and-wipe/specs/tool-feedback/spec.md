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

### Requirement: Bottle hand
While spraying, the left hand SHALL raise the bottle, point its nozzle at the aimed point and squeeze the trigger, and a fine mist SHALL travel from the nozzle to the glass. The hand SHALL NOT cover the aimed point.

#### Scenario: Aiming
- **WHEN** the player sprays while dragging across the glass
- **THEN** the nozzle follows the aimed point and the mist lands where the glass gets wet

### Requirement: Visible fluid and soaking
Wet glass SHALL be clearly different from dry dirt and from clean glass, with droplets and a wet sheen. Dirt SHALL visibly dissolve as it soaks, so that the player can see when it is ready to wipe. Smears SHALL run along the stroke that made them or look like wipe marks across the glass. Fluid SHALL add no draw calls.

#### Scenario: Ready to wipe
- **WHEN** a bug mark has soaked for 2.5 seconds
- **THEN** it looks clearly paler and softer than a dry one beside it at 390x844

#### Scenario: Cost
- **WHEN** the player sprays and wipes continuously while the whole glass is wet
- **THEN** logic and upload together take less than 3 ms per frame on the main thread

### Requirement: Sounds and vibration
Spraying SHALL make a hiss, wiping wet glass a soft squeak that follows the speed of the stroke, and wiping dry dirt a rougher rub. Sounds SHALL be made without downloaded files, start only after the first touch or key, and stop within 0.1 seconds after the tool and when the page is hidden. Where vibration is supported, starting a tool SHALL give a short pulse.

#### Scenario: Hearing the mistake
- **WHEN** the player wipes a dry area and then a soaked one
- **THEN** the two sound clearly different

#### Scenario: No sound available
- **WHEN** the browser blocks or lacks audio or vibration
- **THEN** the game plays normally without errors
