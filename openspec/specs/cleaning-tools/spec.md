# cleaning-tools Specification

## Purpose
How the player cleans: choosing and aiming spray and cloth by touch, mouse and keys, and what spraying, soaking and wiping do to the dirt.

## Requirements

### Requirement: Tools on the hood
In the hood pose the player SHALL have two tools, spray and cloth, with the cloth active at first. Pressing on the windscreen SHALL use the active tool at that point at once, and dragging SHALL move it along. Tools SHALL do nothing in the standing pose, during a jump or when the press starts beside the windscreen and never reaches it.

#### Scenario: Drag with the cloth
- **WHEN** the cloth is active and the player drags across the glass
- **THEN** the glass is wiped along the whole path, without gaps even in a fast drag

#### Scenario: Leaving the glass
- **WHEN** a drag leaves the windscreen and comes back
- **THEN** nothing happens beside the glass and the tool continues where the drag returns

#### Scenario: Standing beside the car
- **WHEN** the player drags in the standing pose
- **THEN** the view turns and the dirt does not change

### Requirement: Choosing the tool by touch
On touch the bottle hand and the cloth hand SHALL act as tool buttons with touch targets of at least 44 px. Tapping one SHALL make it active until the other is tapped. Holding the bottle while another finger drags on the glass SHALL spray for as long as it is held and then return to the tool active before. The active tool SHALL be recognisable at a glance without red.

#### Scenario: One hand
- **WHEN** the player taps the bottle and then drags on the glass
- **THEN** the drag sprays, and later drags spray too until the cloth is tapped

#### Scenario: Two thumbs
- **WHEN** the cloth is active and the player holds the bottle with one finger and drags with another
- **THEN** the drag sprays, and the next drag after releasing the bottle wipes

### Requirement: Mouse and keyboard
With a mouse, the left button SHALL wipe and the right button SHALL spray at the cursor on the glass, independent of the active tool. Holding Space on the hood SHALL spray at the cursor. If both are pressed, the one pressed last SHALL be used.

#### Scenario: Spray with the right button
- **WHEN** the player holds the right button on the glass
- **THEN** fluid is sprayed there and no context menu opens

### Requirement: Spray
Spraying SHALL add fluid in a round area of 14 to 20 cm on the glass around the aimed point, strongest in the middle, for as long as it is held. The middle SHALL be fully wet after 0.3 to 0.5 seconds. Spraying SHALL NOT remove dirt.

#### Scenario: Short and long
- **WHEN** the player sprays one spot briefly and another for half a second
- **THEN** both are wet, the second more, and coverage has not changed

### Requirement: Soaking
Fluid SHALL loosen the dirt under it over time: on fully wet glass dust within 0.3 seconds, rubber within 1 second and bugs within 2.5 seconds; with less fluid it takes longer. Fluid SHALL stay until it is wiped away.

#### Scenario: Bugs need patience
- **WHEN** fully wet glass is wiped once half a second after spraying
- **THEN** the dust is gone, while more than half of the bugs remain

#### Scenario: Soaked long enough
- **WHEN** fully wet glass is wiped once 2.5 seconds after spraying
- **THEN** at least 95% of all dirt under the cloth is gone and no smears are left

### Requirement: Wiping and smearing
One pass of the cloth, 18 to 22 cm wide, SHALL take away the fluid, all loosened dirt and existing smears that are wet. Of dirt that is not loosened it SHALL take only a part, dust the most and bugs the least, and SHALL leave smears in proportion to the dry dirt it met. The result SHALL depend on the path, not on frame rate or speed of the stroke.

#### Scenario: Wiping dry
- **WHEN** a dry dirty windscreen is wiped once all over
- **THEN** coverage is between 0.25 and 0.6, and quality falls below 0.7

#### Scenario: Repairing a smear
- **WHEN** a smeared area is sprayed and wiped again
- **THEN** the smears there are gone

#### Scenario: Frame rate
- **WHEN** the same stroke is made at 30 and at 120 input events per second
- **THEN** the amounts left on the glass differ by at most 2%

### Requirement: Achievable in a stop
At medium dirtiness, spraying the whole glass and wiping it with one more round for the bugs SHALL be possible within 30 seconds by a practised player.

#### Scenario: Scripted good stop
- **WHEN** a script sprays and wipes at a steady 0.5 m/s with spray first, for 25 seconds
- **THEN** coverage is at least 0.9 and quality at least 0.95

#### Scenario: Scripted careless stop
- **WHEN** a script wipes the whole glass for the same time without spraying
- **THEN** quality is at least 0.3 lower than in the good stop
