# game-loop Specification

## Purpose
How game time advances: fixed logic steps independent of frame rate, pausing while hidden, and a debug frame-rate readout.

## Requirements

### Requirement: Fixed-step update
Game logic SHALL advance in fixed steps of 1/60 s independent of the display frame rate, with at most 5 steps per frame so a long frame cannot stall the game; rendering happens once per frame.

#### Scenario: Slow device
- **WHEN** frames take 33 ms
- **THEN** logic advances two steps per frame and simulated time keeps pace with real time

#### Scenario: Long stall
- **WHEN** a frame arrives 1 s after the previous one
- **THEN** logic advances at most 5 steps and the remaining time is dropped

### Requirement: Pause when hidden
The loop SHALL stop updating and rendering while the page is hidden and SHALL resume without a time jump when it becomes visible.

#### Scenario: Switch apps
- **WHEN** the player switches away for 10 s and comes back
- **THEN** the loop resumes and simulated time has advanced by less than one step during the absence

### Requirement: Debug FPS readout
With the `debug` URL parameter present, the app SHALL show the frames per second in a corner of the overlay; without it nothing is shown.

#### Scenario: Debug flag
- **WHEN** the app is opened with `?debug`
- **THEN** an FPS readout is visible and updates at least once per second
