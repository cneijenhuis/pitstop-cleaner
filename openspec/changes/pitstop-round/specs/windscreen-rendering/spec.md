# windscreen-rendering

## MODIFIED Requirements

### Requirement: Windscreen for this session
Each round SHALL show a new dirty windscreen at medium dirtiness. The address parameters `seed` and `dirt` SHALL select a fixed seed and a dirtiness from 0 to 1. Invalid values SHALL be ignored.

#### Scenario: Fixed windscreen
- **WHEN** the page is opened twice with `?seed=7&dirt=0.8`
- **THEN** both show the same windscreen

#### Scenario: Invalid parameters
- **WHEN** the page is opened with `?dirt=abc`
- **THEN** it loads normally with medium dirtiness

#### Scenario: Fixed seed over several rounds
- **WHEN** several rounds are played with `?seed=7`
- **THEN** each has the same windscreen
