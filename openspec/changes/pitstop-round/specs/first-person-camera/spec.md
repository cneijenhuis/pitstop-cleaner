# first-person-camera

## MODIFIED Requirements

### Requirement: Standing pose with look-around
The camera SHALL start in a standing pose at eye height (about 1.7 m) beside the car's path, facing the car, at least 50 cm clear of it when it drives in or out. Dragging on touch or with the mouse SHALL turn the view, limited to 60 degrees left or right and 25 degrees up or down from the resting direction.

#### Scenario: Drag to look
- **WHEN** the player drags horizontally across the screen in the standing pose
- **THEN** the view turns in the drag direction and stops at 60 degrees from the resting direction

#### Scenario: Car drives past
- **WHEN** the car arrives or leaves
- **THEN** it stays in view without passing through the player

### Requirement: Jump transition
Moving between poses SHALL be a smooth jump of 0.5 to 0.8 seconds along an arc that rises above both poses, easing the view direction from one pose to the other. While the round allows it, a tap or click without dragging, or the Space key, SHALL jump onto the hood, and a hop-off button of at least 44 px or the E key SHALL jump back. The button SHALL only show on the hood and SHALL NOT cover the windscreen.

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
