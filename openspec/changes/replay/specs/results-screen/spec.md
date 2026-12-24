# results-screen

## MODIFIED Requirements

### Requirement: On to the next stop
The results screen SHALL offer "Same again", with the same windscreen and stop length, and "Next stop", with a new windscreen. Both SHALL be at least 44 px high. For the first 0.4 seconds they SHALL take no input, so that no tap meant for the game presses them. Enter or Space SHALL start the next stop unless another control has the focus. It SHALL also offer "Watch replay".

#### Scenario: Same again
- **WHEN** the player chooses "Same again"
- **THEN** the round is ready to start with the identical dirt as before

#### Scenario: A late tap
- **WHEN** a finger that was wiping taps where a button appears within 0.4 seconds
- **THEN** nothing happens

#### Scenario: Replay
- **WHEN** the player chooses "Watch replay" and comes back from it
- **THEN** the same results are shown again, and all ways on are still there
