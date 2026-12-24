# results-screen

## MODIFIED Requirements

### Requirement: On to the next stop
The results screen SHALL offer "Same again", with the same windscreen and stop length, "Next stop", with a new windscreen, and "Watch replay". In a race "Same again" SHALL NOT be offered, and after the last stop "Result of the race" SHALL take the place of "Next stop". Buttons SHALL be at least 44 px high and SHALL take no input for the first 0.4 seconds. Enter or Space SHALL start the next stop unless another control has the focus.

#### Scenario: Same again
- **WHEN** the player chooses "Same again"
- **THEN** the round is ready to start with the identical dirt as before

#### Scenario: A late tap
- **WHEN** a finger that was wiping taps where a button appears within 0.4 seconds
- **THEN** nothing happens

#### Scenario: Replay
- **WHEN** the player chooses "Watch replay" and comes back from it
- **THEN** the same results are shown again, and all ways on are still there

#### Scenario: In a race
- **WHEN** the results of the second stop of a race show
- **THEN** they say which stop of the race it was and at what time, and "Next stop" leads to the third
