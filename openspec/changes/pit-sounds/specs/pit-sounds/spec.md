# pit-sounds

## ADDED Requirements

### Requirement: Background of the pit lane
From the first touch or key on, a quiet background SHALL be heard all the time while the page is visible: work and murmur from other garages, and the crowd across the main straight. It SHALL vary, with single events such as a distant air gun, a clank or a cheer at irregular times, and SHALL NOT be recognisable as a short loop. No sound files SHALL be downloaded.

#### Scenario: Listening for a while
- **WHEN** the player does nothing for one minute
- **THEN** the crowd and the garages are heard without a break, and at least four single events happen at irregular intervals

#### Scenario: Hidden page
- **WHEN** the page is hidden
- **THEN** all sounds stop, and they come back when the player returns

### Requirement: Cars on the main straight
Race cars SHALL pass on the main straight at irregular intervals of 5 to 20 seconds, sometimes one alone and sometimes two to five close together. Each SHALL be heard coming, SHALL drop in pitch as it goes by and SHALL move from one side to the other in stereo. Cars SHALL differ in engine sound.

#### Scenario: A group
- **WHEN** a group of cars passes
- **THEN** the single cars can be told apart, less than two seconds after each other

#### Scenario: Turned head
- **WHEN** the player faces the other way
- **THEN** the cars pass in the opposite direction in stereo

### Requirement: Own car and crew
The engine of the own car SHALL follow its arrival, stop and departure. The air jacks, the air guns, the wheels and the fuel flow SHALL be heard at the moment they are seen, within 0.05 seconds. In each of the last five seconds of the stop a short beep SHALL be heard.

#### Scenario: Up and down
- **WHEN** the car is lifted at the beginning of the stop and let down at its end
- **THEN** a hiss of compressed air accompanies each movement, with a dull thud when the wheels touch the ground

#### Scenario: Ready to leave
- **WHEN** the crew finishes
- **THEN** guns and fuel flow have fallen silent, the car is down and its engine starts

#### Scenario: Last five seconds
- **WHEN** five seconds are left
- **THEN** five beeps follow, one per second, and a different one when the time is up

### Requirement: Balance
The tools SHALL stay clearly audible over everything else: on average the background SHALL be at least 10 dB quieter than wiping or spraying, and a passing car SHALL NOT be louder than the spray for longer than one second. Nothing SHALL clip when all sounds play together.

#### Scenario: Wiping while a group passes
- **WHEN** the player wipes dry dirt while five cars pass
- **THEN** the scratching can still be heard
