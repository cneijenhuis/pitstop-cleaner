# pitstop-scene

## ADDED Requirements

### Requirement: Ends of the pit lane
Pit lane and main straight SHALL go on believably as far as they can be seen. To the south, where cars come from, the pit entry SHALL come out of a right turn off the track. To the north the lane SHALL run on past the end of the pit wall and SHALL follow, with the track, a very wide right turn with gravel on its outside, fences, stands, trees and low hills. A tall leaning sign SHALL stand at the end of the pit wall and an arch over the lane, with invented names only.

#### Scenario: Looking along the lane
- **WHEN** the player looks south or north from any pose, during arrival and departure, in both formats
- **THEN** no end of the ground, no gap and no thing hanging in the air is seen

#### Scenario: Beside the photographs
- **WHEN** pictures towards both ends are laid beside the user's photographs and satellite pictures
- **THEN** turns, widths, order of the surfaces and the main landmarks agree

#### Scenario: From the replay's cameras
- **WHEN** any camera of the replay looks along the lane
- **THEN** the same holds

### Requirement: Way of the car beyond the box
The arriving car SHALL come into sight in or out of the entry turn, and the leaving car SHALL drive into the exit turn, leaning on its steering, until it is hidden or too small to notice. Timing of arrival, stop and departure SHALL NOT change for the player.

#### Scenario: Driving off
- **WHEN** the car has left the box
- **THEN** it follows the lane, does not vanish while it can be seen, and is not in the scene any more when the next stop begins
