# first-person-camera

## MODIFIED Requirements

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
