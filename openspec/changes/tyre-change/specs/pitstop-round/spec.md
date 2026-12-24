# pitstop-round

## MODIFIED Requirements

### Requirement: Round settings and record
A round SHALL be described by stop length, dirtiness and seed, and SHALL end with a record of coverage, quality, overrun, stumbles and time spent on the hood. The address parameter `stop` SHALL set the stop length from 20 to 120 seconds; invalid values SHALL be ignored.

#### Scenario: Same stop again
- **WHEN** two rounds have the same settings and the same inputs at the same times
- **THEN** their records are identical
