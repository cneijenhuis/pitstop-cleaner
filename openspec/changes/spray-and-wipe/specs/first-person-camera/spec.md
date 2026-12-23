# first-person-camera

## MODIFIED Requirements

### Requirement: Jump transition
Moving between poses SHALL be a smooth jump of 0.5 to 0.8 seconds along an arc that rises above both poses, easing the view direction from one pose to the other. Until a round flow exists, a tap or click without dragging, or the Space key, SHALL jump onto the hood, and a hop-off button of at least 44 px or the E key SHALL jump back. The button SHALL only show on the hood and SHALL NOT cover the windscreen.

#### Scenario: Jump onto the hood
- **WHEN** the player taps in the standing pose
- **THEN** the camera arcs onto the nose within 0.8 seconds and ends in the hood pose

#### Scenario: Jump back
- **WHEN** the player presses the hop-off button or the E key in the hood pose
- **THEN** the camera arcs back to the standing pose

#### Scenario: Drag is not a tap
- **WHEN** the player drags more than 10 pixels in the standing pose
- **THEN** the view turns and no jump starts

#### Scenario: Tap on the glass
- **WHEN** the player taps the windscreen or presses Space in the hood pose
- **THEN** a tool is used and no jump starts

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
