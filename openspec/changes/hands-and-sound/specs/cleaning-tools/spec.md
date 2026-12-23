# cleaning-tools

## MODIFIED Requirements

### Requirement: Tools on the hood
In the hood pose the player SHALL have two tools, spray and cloth, with the cloth active at first. Pressing on the windscreen SHALL use the active tool at that point at once; dragging SHALL move the cloth along, but SHALL NOT spray. Tools SHALL do nothing in the standing pose, during a jump or when the press starts beside the windscreen and never reaches it.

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
On touch the bottle hand and the cloth hand SHALL act as tool buttons with touch targets of at least 44 px. Tapping one SHALL make it active until the other is tapped. While the bottle is held with one finger, each tap of another on the glass SHALL spray once; releasing it then returns to the tool active before. The active tool SHALL be recognisable at a glance without red.

#### Scenario: One hand
- **WHEN** the player taps the bottle and then taps the glass three times
- **THEN** it sprays three times, once at each point, and later taps spray too until the cloth is tapped

#### Scenario: Two thumbs
- **WHEN** the cloth is active and the player holds the bottle with one finger and taps the glass with another
- **THEN** each tap sprays once, and the next drag after releasing the bottle wipes

### Requirement: Mouse and keyboard
With a mouse, the left button SHALL wipe and each click of the right button SHALL spray once at the cursor on the glass, independent of the active tool. Each press of Space on the hood SHALL do the same; key repeat SHALL NOT. Spraying while the left button is held SHALL interrupt the wipe only for the length of the squirt.

#### Scenario: Spray with the right button
- **WHEN** the player clicks the right button on the glass and keeps it down
- **THEN** one squirt lands there and no context menu opens

### Requirement: Spray
The bottle has a pump: each tap, click or key press SHALL give one squirt of 0.1 to 0.2 seconds at the point aimed at, and holding SHALL give no more. A squirt SHALL wet a round area of 20 to 30 cm, strongest in the middle, which is fully wet afterwards. Squirts SHALL follow each other as fast as five per second; one tap made sooner SHALL be kept and sprayed next. Spraying SHALL NOT remove dirt.

#### Scenario: Short and long
- **WHEN** the player taps one spot briefly and presses another for two seconds
- **THEN** both are equally wet, and coverage has not changed

#### Scenario: Fast tapping
- **WHEN** the player taps four different points within one second
- **THEN** all four are sprayed, each at its own point

### Requirement: Achievable in a stop
At medium dirtiness, spraying the whole glass and wiping it with one more round for the bugs SHALL be possible within 30 seconds by a practised player.

#### Scenario: Scripted good stop
- **WHEN** a script sprays the glass with at most three squirts per second, then wipes at a steady 0.5 m/s, and does both again, for 25 seconds
- **THEN** coverage is at least 0.9 and quality at least 0.95

#### Scenario: Scripted careless stop
- **WHEN** a script wipes the whole glass for the same time without spraying
- **THEN** quality is at least 0.3 lower than in the good stop
