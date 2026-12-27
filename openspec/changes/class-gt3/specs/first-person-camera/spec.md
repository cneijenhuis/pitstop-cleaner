# first-person-camera

## MODIFIED Requirements

### Requirement: Hood pose framing
On the hood the camera SHALL be low before the windscreen, at a place that suits the class, with a view that only the lean to the working hand moves (no look-around). The whole windscreen SHALL be visible and fill at least 85% of the screen dimension that limits it: the width in portrait, the height on phones in landscape, and on wider-than-tall desktop windows whichever of the two the glass reaches first.

#### Scenario: Portrait framing
- **WHEN** the hood pose is shown at 390x844
- **THEN** the whole windscreen is visible and spans at least 85% of the screen width

#### Scenario: Landscape framing
- **WHEN** the hood pose is shown at 844x390
- **THEN** the whole windscreen is visible and spans at least 85% of the screen height

#### Scenario: Drag on the hood
- **WHEN** the player drags in the hood pose
- **THEN** the view does not turn

#### Scenario: Wide glass on an upright phone
- **WHEN** the hood pose of the GT3 is shown at 390x844
- **THEN** the windscreen is at least 45% as high as it is wide in the picture

#### Scenario: Aiming on every class
- **WHEN** the player touches any point of the glass of any class in either format
- **THEN** cloth and spray meet the glass at that point
