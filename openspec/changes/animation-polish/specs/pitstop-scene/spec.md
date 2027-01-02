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

## MODIFIED Requirements

### Requirement: Crew at work
The crew SHALL wait clear of the car's path, step up when it stands, work with moving wheel guns and the fuel hose connected for the length of the stop, and step back when they are done. While the player then still keeps the car waiting, one of them SHALL wave them off beside the windscreen, seen and heard, until the player hops off. Nobody SHALL be in the car's path when it leaves.

#### Scenario: Seen from the hood
- **WHEN** the crew finishes while the player is on the hood
- **THEN** the mechanics have stepped back within one second, and a hand beckons the player off beside the windscreen, twice and again after a pause, more urgently the longer they stay, reaching for them before they are pulled off at 15 seconds; it is in view in portrait and landscape, never on the glass and touching neither car nor camera

#### Scenario: Making room
- **WHEN** the player hops off after the crew is done
- **THEN** the waving ends, and the crew member is clear of the car before it moves
