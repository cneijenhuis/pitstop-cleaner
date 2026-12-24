# first-person-camera Specification

## Purpose
What the player sees and controls as the windscreen cleaner: standing beside the car's nose, jumping on and off the hood, looking around, and the gloved hands with spray bottle and cloth.

## Requirements

### Requirement: Standing pose with look-around
The camera SHALL start in a standing pose at eye height (about 1.7 m) on the side of the garages, within 2.5 m of the car's front tyre on that side, facing the car, at least 50 cm clear of it when it drives in or out. The mechanic at that tyre SHALL NOT hide the windscreen. Dragging on touch or with the mouse SHALL turn the view, limited to 60 degrees left or right and 25 degrees up or down from the resting direction.

#### Scenario: Drag to look
- **WHEN** the player drags horizontally across the screen in the standing pose
- **THEN** the view turns in the drag direction and stops at 60 degrees from the resting direction

#### Scenario: Car drives past
- **WHEN** the car arrives or leaves
- **THEN** it does not pass through the player, and stays in view unless motion is reduced

#### Scenario: Near the tyre
- **WHEN** the car stands and the player has not turned the view
- **THEN** front tyre, windscreen and the way onto the hood are in the picture in portrait and landscape

### Requirement: Hood pose framing
On the hood the camera SHALL crouch on the car's nose looking at the windscreen with a fixed view (no look-around). The whole windscreen SHALL be visible and fill at least 85% of the screen dimension that limits it: the width in portrait, the height on phones in landscape, and on wider-than-tall desktop windows whichever of the two the glass reaches first.

#### Scenario: Portrait framing
- **WHEN** the hood pose is shown at 390x844
- **THEN** the whole windscreen is visible and spans at least 85% of the screen width

#### Scenario: Landscape framing
- **WHEN** the hood pose is shown at 844x390
- **THEN** the whole windscreen is visible and spans at least 85% of the screen height

#### Scenario: Drag on the hood
- **WHEN** the player drags in the hood pose
- **THEN** the view does not turn

### Requirement: Jump transition
Getting onto the hood SHALL be a step or two up to the car and a low jump forward, 0.8 to 1.1 seconds in all; the eyes SHALL rise at most 0.25 m above the higher pose. Hopping off SHALL be the same the other way in 0.6 to 0.9 seconds. While the round allows it, a tap or click without dragging, or the Space key, SHALL jump onto the hood, and a hop-off button of at least 44 px or the E key SHALL jump back. The button SHALL only show on the hood and SHALL NOT cover the windscreen.

#### Scenario: Jump onto the hood
- **WHEN** the player taps in the standing pose
- **THEN** the view walks up to the car, goes forward and a little up onto the nose, and is in the hood pose within 1.1 seconds

#### Scenario: Jump back
- **WHEN** the player presses the hop-off button or the E key in the hood pose
- **THEN** the view goes down beside the car and a step back to the standing pose

#### Scenario: Drag is not a tap
- **WHEN** the player drags more than 10 pixels in the standing pose
- **THEN** the view turns and no jump starts

#### Scenario: Tap on the glass
- **WHEN** the player taps the windscreen or presses Space in the hood pose
- **THEN** a tool is used and no jump starts

#### Scenario: Somebody in the way
- **WHEN** a mechanic is passing just where the player wants to go
- **THEN** the player sets off at once but lets them pass, at most 0.6 seconds longer, and goes through nobody; when hopping off, this wait counts as no overrun

### Requirement: Head bob
The camera SHALL move with a subtle idle motion in both poses, at most 1.5 cm of displacement, so the view feels alive without making the windscreen hard to aim at.

#### Scenario: Idle on the hood
- **WHEN** the player stays in the hood pose for 5 seconds
- **THEN** the camera moves slightly and never more than 1.5 cm from the pose position

### Requirement: First-person hands
Two gloved hands SHALL be attached to the camera: the left holding a spray bottle in the lower-left corner, the right holding a cloth in the lower-right corner. They SHALL stay in view in both poses and orientations and, at rest, SHALL NOT cover more than 20% of the windscreen in the hood pose. While a tool is used its hand SHALL move to the glass, and SHALL return afterwards.

#### Scenario: Hands in portrait on the hood
- **WHEN** the hood pose is shown at 390x844
- **THEN** the bottle and cloth hands are visible in the lower corners and cover at most 20% of the windscreen

#### Scenario: Hands on a wide screen
- **WHEN** the game is shown in landscape on a phone or desktop
- **THEN** the hands are at most a body's width apart (about 56 cm) and do not move further out as the screen gets wider

#### Scenario: Hands follow the body
- **WHEN** the player jumps on or off the hood
- **THEN** the hands dip briefly at take-off and landing, stay in view and settle back in their corners

#### Scenario: Back to the corner
- **WHEN** the player stops using a tool
- **THEN** its hand is back in its corner within 0.4 seconds
