# pitstop-scene

## ADDED Requirements

### Requirement: Believable movement
People, hoses, tools, wheels and car SHALL move without jumps, flipping joints or sliding feet, and SHALL NOT visibly pass through each other, in play and in the replay, for every class, on normal and mirrored tracks. Hoses SHALL hang, lie and follow like hoses, with both ends where they are fixed. Hands SHALL be at what they hold.

#### Scenario: Waved off
- **WHEN** the crew is done and the player is still on the hood
- **THEN** a crew member beside the car waves them off with a natural arm, touching neither glass, car nor camera, until the player leaves or is pulled off

#### Scenario: Hoses
- **WHEN** a hose is picked up, carried, pulled or put down
- **THEN** it follows without stretching or jumping and passes through no body, wheel, car or ground

#### Scenario: Many stops
- **WHEN** stops with many seeds, with and without mishaps, are swept on every class
- **THEN** no two bodies or things overlap by more than the limits of the tests, and no joint or hose point moves faster than its limit
