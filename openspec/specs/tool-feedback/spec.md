# tool-feedback Specification

## Purpose
What the player sees and hears of the tools: hands, mist, wet glass and dissolving dirt.

## Requirements

### Requirement: Wiping hand
While wiping, the right hand SHALL reach the aimed point within 0.1 seconds and follow the stroke on the surface of the glass. The visible cloth SHALL match the cleaned area within 1 cm once the stroke runs straight. The active tool's hand SHALL be held higher than the other one at rest.

#### Scenario: Trusting the cloth
- **WHEN** the player wipes along the edge of a dirty area
- **THEN** the glass is clean where the cloth passed and dirty beside it

### Requirement: Bottle hand
While spraying, the left hand SHALL raise the bottle and point its nozzle at the aimed point, and a fine mist SHALL travel from the nozzle to the glass. The hand SHALL NOT cover the aimed point.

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
