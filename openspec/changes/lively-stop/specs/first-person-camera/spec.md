# first-person-camera

## MODIFIED Requirements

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
