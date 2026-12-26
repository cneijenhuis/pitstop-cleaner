# replay Specification

## Purpose
The stop just played, seen again from outside: what is recorded, how it is cut and from which angles, how it shows behind the results and in full, and how it sounds.

## Requirements

### Requirement: Recording a stop
Every stop SHALL be recorded from the car's arrival until it has left: what the player did with body and tools at each fixed step. The recording SHALL stay on the device in memory, only for the last stop, and SHALL NOT be noticeable while playing: at most 0.1 ms per frame and 2 MB.

#### Scenario: The same again
- **WHEN** a recorded stop is played to its end
- **THEN** car, crew, cleaner and dirt are at each moment as they were, and the windscreen ends exactly as in the results

#### Scenario: Paused stop
- **WHEN** the player paused during the stop
- **THEN** the pause is not part of the replay

### Requirement: Cut
A replay SHALL last 20 to 30 seconds. It SHALL always show the car pulling in and stopping, the jump onto the hood, at least three parts of the cleaning where the time on the car allows it, at least one part of the tyre change, the hop off and the car leaving. Time SHALL run at its real speed within a shot and SHALL only jump forward, and only at a cut. Moments that tell more SHALL be preferred.

#### Scenario: Usual stop
- **WHEN** a stop of 30 seconds is replayed
- **THEN** those parts are shown in their order within 20 to 30 seconds

#### Scenario: What tells more
- **WHEN** there is a stumble, an overrun, much spraying or wiping, a wheel going wrong or a raised hand
- **THEN** a shot of it is preferred to one of nothing much

#### Scenario: Never on the car
- **WHEN** the player never jumped on
- **THEN** the replay shows arrival, crew, the waiting cleaner and departure, without an error

### Requirement: Camera angles
There SHALL be at least ten prepared angles, still or slowly moving, among them: low beside the arriving car, the cleaner from the side, over the cleaner's shoulder, from inside through the windscreen, from above, and one for each pair at the wheels. Each shot SHALL choose at random among those that suit its moment, and no angle SHALL follow itself. Shots of 2 to 5 seconds SHALL be used.

#### Scenario: Focus on the cleaner
- **WHEN** the shots between jump and hop off are added up over 100 replays
- **THEN** the cleaner is the main subject in at least 60% of the time

#### Scenario: From close up
- **WHEN** a stop with a normal time on the car is replayed, however the player pumps and wipes
- **THEN** nearly every replay (95 of 100) has a view over the cleaner's shoulder, on his hands or through the windscreen

#### Scenario: Another look
- **WHEN** the same stop is replayed three times
- **THEN** the order of angles differs

### Requirement: Clear pictures
In every shot its subject SHALL be in the picture and not hidden for most of the time, in portrait and in landscape. This holds for the full view; behind the results the picture need not avoid the card. A camera SHALL NOT be inside or cut into the car, a person or a thing, and no missing back of the surroundings SHALL be seen.

#### Scenario: All angles
- **WHEN** each angle is tried at all moments it may be chosen for, on both formats
- **THEN** its subject is visible, and nothing comes closer to the camera than 25 cm, or 15 cm for the view from inside the car

### Requirement: Behind the results and in full
The replay SHALL start by itself behind the results once the car has left, and SHALL start again with newly chosen angles when it is over. "Watch replay" SHALL hide the results and start it from the beginning in full view, with only a small label "Replay" and a button "Results"; no numbers, no gauge. A tap anywhere, the button or Escape SHALL bring the results back at once, while the replay goes on behind them.

#### Scenario: Straight on
- **WHEN** the player chooses "Next stop", "Same again" or "Menu" while the replay runs
- **THEN** it starts as fast as without a replay, and nothing of the replay is left in the scene

#### Scenario: In full and back
- **WHEN** the player hides the results and taps after a few seconds
- **THEN** the same results are back, unchanged, and that tap presses no button

#### Scenario: Watched to the end
- **WHEN** a replay in full view is over
- **THEN** the results come back by themselves

#### Scenario: Hidden page
- **WHEN** the page is hidden during a replay
- **THEN** it stands still and silent until the page is seen again

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion
- **THEN** no replay starts by itself behind the results, and in full view all cameras stand still

### Requirement: Sound of the replay
Guns, wheels, engine, squirts and strokes SHALL be heard in step with the picture and from the side where they are seen. Behind the results the replay SHALL be clearly quieter than a stop; in full view it SHALL be as loud as one. At a cut, and when the results are hidden or shown, the sound SHALL NOT click or stop. "Sound off" SHALL hold for the replay too.

#### Scenario: Another place
- **WHEN** a shot shows the car from the lane side
- **THEN** the garages are heard from the other side than for the player
