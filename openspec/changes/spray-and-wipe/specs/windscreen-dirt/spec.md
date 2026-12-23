# windscreen-dirt

## MODIFIED Requirements

### Requirement: Dirt grid
The windscreen's state SHALL be a grid of square cells of at most 6 mm over the windscreen's UV space. Each cell SHALL store the amounts of dust, bugs, rubber, smearing, cleaning fluid and soaking, each from 0 to 1. Cells off the visible glass, including those under its seal, SHALL always be empty and SHALL NOT count in any measurement. The model SHALL NOT depend on the DOM or WebGL.

#### Scenario: Cells off the visible glass
- **WHEN** a windscreen is generated at the highest dirtiness
- **THEN** every cell whose centre is beside the glass or under the lip of its seal, as seen from the hood pose, holds nothing, and all measurements use only the other cells

#### Scenario: Amount limits
- **WHEN** several bug marks and rubber smudges overlap in one cell
- **THEN** no amount in that cell exceeds 1 or falls below 0

#### Scenario: Soaking is not dirt
- **WHEN** cells are wet and soaking
- **THEN** coverage and quality are the same as before they were sprayed
