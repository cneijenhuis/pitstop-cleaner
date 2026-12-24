# cleaning-tools Specification

## Purpose
How the player cleans: choosing and aiming spray and cloth by touch, mouse and keys, and what spraying, soaking and wiping do to the dirt.

## Requirements

### Requirement: Tools on the hood
In the hood pose the player SHALL have two tools, spray and cloth, with the cloth active at first. Pressing on the windscreen SHALL use the active tool at that point at once; dragging SHALL move the cloth along as fast as the arm can, but SHALL NOT spray. Tools SHALL do nothing in the standing pose, during a jump or when the press starts beside the windscreen and never reaches it.

#### Scenario: Drag with the cloth
- **WHEN** the cloth is active and the player drags across the glass
- **THEN** the glass is wiped without gaps along the way of the cloth, which is the finger's way up to the speed of the arm

#### Scenario: Leaving the glass
- **WHEN** a drag leaves the windscreen and comes back
- **THEN** nothing happens beside the glass and the tool continues where the drag returns

#### Scenario: Standing beside the car
- **WHEN** the player drags in the standing pose
- **THEN** the view turns and the dirt does not change

### Requirement: Choosing the tool by touch
On touch the bottle hand and the cloth hand SHALL act as tool buttons with touch targets of at least 44 px. Every stop SHALL start with the bottle active. Tapping one SHALL make it active until the other is tapped. While the bottle is held with one finger, each tap of another on the glass SHALL spray once; releasing it then returns to the tool active before. The active tool SHALL be recognisable at a glance without red.

#### Scenario: One hand
- **WHEN** the player taps the bottle and then taps the glass three times
- **THEN** it sprays three times, once at each point, and later taps spray too until the cloth is tapped

#### Scenario: Two thumbs
- **WHEN** the cloth is active and the player holds the bottle with one finger and taps the glass with another
- **THEN** each tap sprays once, and the next drag after releasing the bottle wipes

#### Scenario: First tap
- **WHEN** the player has jumped on in a new stop and taps the glass without choosing a tool
- **THEN** it sprays there

### Requirement: Mouse and keyboard
With a mouse, the left button SHALL wipe and each click of the right button SHALL spray once at the cursor on the glass, independent of the active tool. Each press of Space on the hood SHALL do the same; key repeat SHALL NOT. Spraying while the left button is held SHALL interrupt the wipe only for the length of the squirt.

#### Scenario: Spray with the right button
- **WHEN** the player clicks the right button on the glass and keeps it down
- **THEN** one squirt lands there and no context menu opens

### Requirement: Spray
The bottle has a pump: each tap, click or key press SHALL give one squirt of 0.1 to 0.2 seconds at the point aimed at, and holding SHALL give no more. A squirt SHALL wet a round area of 20 to 30 cm, strongest in the middle, which is fully wet afterwards. Squirts SHALL follow each other at most twice per second; one tap made sooner SHALL be kept and sprayed next. Spraying SHALL NOT remove dirt.

#### Scenario: Short and long
- **WHEN** the player taps one spot briefly and presses another for two seconds
- **THEN** both are equally wet, and coverage has not changed

#### Scenario: Fast tapping
- **WHEN** the player taps four different points within half a second
- **THEN** the first and the last are sprayed, half a second apart, each at its own point

### Requirement: Soaking
Fluid SHALL loosen the dirt under it over time: on fully wet glass dust within 0.3 seconds, rubber within 1 second and bugs within 2.5 seconds; with less fluid it takes longer. Fluid SHALL stay until it is wiped away.

#### Scenario: Bugs need patience
- **WHEN** fully wet glass is wiped once half a second after spraying
- **THEN** the dust is gone, while more than half of the bugs remain

#### Scenario: Soaked long enough
- **WHEN** fully wet glass is wiped once 2.5 seconds after spraying
- **THEN** at least 95% of all dirt under the cloth is gone and no smears are left

### Requirement: Wiping and smearing
One pass of the cloth, 18 to 22 cm wide, SHALL take away the fluid, all loosened dirt and existing smears that are wet. Of dirt that is not loosened it SHALL take only a part, dust the most and bugs the least, and SHALL leave smears in proportion to the dry dirt it met. The result SHALL depend on the way of the cloth, not on frame rate or speed.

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
- **WHEN** a script sprays the glass with at most two squirts per second, then wipes at a steady 0.5 m/s, and does both again, for 25 seconds
- **THEN** coverage is at least 0.9 and quality at least 0.95

#### Scenario: Scripted careless stop
- **WHEN** a script wipes the whole glass for the same time without spraying
- **THEN** quality is at least 0.3 lower than in the good stop

### Requirement: Speed of the arm
The cloth SHALL move over the glass no faster than 0.8 m/s. Up to that it SHALL be exactly under the finger or cursor. When they are quicker it SHALL fall behind and take the straight way to them, visibly, and SHALL stop where it is when they are lifted. A new press SHALL put it down at that point.

#### Scenario: A quick swipe
- **WHEN** the player swipes 60 cm in 0.2 seconds and keeps the finger down
- **THEN** the hand with the cloth arrives there about 0.75 seconds after the start, and everything on its way is wiped

#### Scenario: Hectic scrubbing
- **WHEN** the finger goes to and fro over 50 cm ten times a second
- **THEN** the cloth moves less than 12 cm to and fro
