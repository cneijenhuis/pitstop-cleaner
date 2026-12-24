# pitstop-scene

## ADDED Requirements

### Requirement: Surroundings for the replay
The surroundings SHALL be complete for all places of the replay's cameras. What the player can never see SHALL still cost nothing while playing: it SHALL be made when a replay is first opened, in at most 0.5 seconds, behind a short dark moment. During a replay the scene SHALL stay within 36 draw calls and 210,000 triangles.

#### Scenario: From the other side
- **WHEN** a replay shows garages, wall and neighbours from any of its angles
- **THEN** there are no holes and no missing backs

#### Scenario: While playing
- **WHEN** a stop is played after a replay was watched
- **THEN** draw calls and triangles are as before it
