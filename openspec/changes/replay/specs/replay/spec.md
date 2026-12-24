# replay

## ADDED Requirements

### Requirement: Recording a stop
Every stop SHALL be recorded from the car's arrival until it has left: what the player did with body and tools at each fixed step. The recording SHALL stay on the device in memory, only for the last stop, and SHALL NOT be noticeable while playing: at most 0.1 ms per frame and 2 MB.

#### Scenario: The same again
- **WHEN** a recorded stop is played to its end
- **THEN** car, crew, cleaner and dirt are at each moment as they were, and the windscreen ends exactly as in the results

#### Scenario: Paused stop
- **WHEN** the player paused during the stop
- **THEN** the pause is not part of the replay

### Requirement: Cut
A replay SHALL last 20 to 30 seconds. It SHALL always show the car pulling in and stopping, the jump onto the hood, at least three parts of the cleaning, at least one part of the tyre change, the hop off and the car leaving. Time SHALL run at its real speed within a shot and SHALL only jump forward, and only at a cut. Moments that tell more SHALL be preferred: a stumble, an overrun, much spraying or wiping.

#### Scenario: Usual stop
- **WHEN** a stop of 30 seconds is replayed
- **THEN** those parts are shown in their order within 20 to 30 seconds

#### Scenario: Never on the car
- **WHEN** the player never jumped on
- **THEN** the replay shows arrival, crew, the waiting cleaner and departure, without an error

### Requirement: Camera angles
There SHALL be at least ten prepared angles, still or slowly moving, among them: low beside the arriving car, the cleaner from the side, over the cleaner's shoulder, from inside through the windscreen, from above, and one for each pair at the wheels. Each shot SHALL choose at random among those that suit its moment, and no angle SHALL follow itself. Shots of 2 to 5 seconds SHALL be used.

#### Scenario: Focus on the cleaner
- **WHEN** the shots between jump and hop off are added up over 100 replays
- **THEN** the cleaner is the main subject in at least 60% of the time

#### Scenario: Another look
- **WHEN** the same stop is replayed three times
- **THEN** the order of angles differs

### Requirement: Clear pictures
In every shot its subject SHALL be in the picture and not hidden for most of the time, in portrait and in landscape. A camera SHALL NOT be inside or cut into the car, a person or a thing, and no missing back of the surroundings SHALL be seen.

#### Scenario: All angles
- **WHEN** each angle is tried at all moments it may be chosen for, on both formats
- **THEN** its subject is visible, and nothing comes closer to the camera than 25 cm

### Requirement: Watching and leaving
The replay SHALL show no numbers and no gauge, only a small label "Replay" and a button to end it. A tap anywhere, the button or Escape SHALL lead back to the results at once, as its end does. The results SHALL be unchanged. If the page is hidden, the replay SHALL stand still until it is seen again.

#### Scenario: Skipping
- **WHEN** the player taps in the middle of the replay
- **THEN** the results are back at once with the same points and pictures, and "Next stop" works as before

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion
- **THEN** all cameras stand still

### Requirement: Sound of the replay
Guns, wheels, engine, squirts and strokes SHALL be heard in step with the picture and from the side where they are seen. At a cut the sound SHALL NOT click or stop.

#### Scenario: Another place
- **WHEN** a shot shows the car from the lane side
- **THEN** the garages are heard from the other side than for the player
