# windscreen-dirt Specification

## Purpose
The windscreen's dirt as pure logic: a grid of cells, three dirt types, a seeded generator, the driver's sight zone and the measurements the score is based on.

## Requirements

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

### Requirement: Dirt types
A dirty windscreen SHALL combine three types: dust as a thin uneven film over the whole glass, bugs as small marks of at most 20 mm, most of them under 10 mm, some with a thin trace towards the roof, and rubber as small dark specks and short smudges scattered over the glass. No type SHALL form long stripes. Bugs SHALL be densest in the lower and middle part of the glass.

#### Scenario: All types present
- **WHEN** a windscreen is generated at dirtiness 0.3 or higher
- **THEN** it has dust on at least 90% of the cells on the visible glass, at least 8 separate bug marks and at least 20 separate rubber specks

#### Scenario: Where the bugs are
- **WHEN** the bug marks of 50 seeds are added up
- **THEN** the lower half of the glass holds more bug dirt than the upper half, and the middle third more than either side third

#### Scenario: Nothing oversized
- **WHEN** 50 seeds are generated at dirtiness 1
- **THEN** no bug mark is wider than 20 mm without its trace, and no rubber smudge is longer than 40 mm

### Requirement: Seeded generator
A pure function SHALL create the windscreen from a seed and a dirtiness from 0 to 1. The same inputs SHALL give the identical grid on every device. Dirtiness 0 SHALL give clean glass, and more dirtiness SHALL give more dirt. Different seeds at the same dirtiness SHALL be comparably hard, so that scores can be compared.

#### Scenario: Same stop again
- **WHEN** the generator runs twice with the same seed and dirtiness
- **THEN** both grids are identical

#### Scenario: Fair seeds
- **WHEN** 50 seeds are generated at the same dirtiness
- **THEN** the weighted total dirt of each differs from their average by at most 15%

#### Scenario: Harder stops
- **WHEN** the dirtiness rises from 0 to 1 in steps of 0.25 with the same seed
- **THEN** the weighted total dirt is 0 at the start and rises with every step

### Requirement: Driver's sight zones
The model SHALL define two nested sight zones from the shared eye position, both fully on the visible glass. The direct zone, 20% to 30% of the glass, is where the driver looks straight ahead and where the player sees the visor; it SHALL count three times. The wider zone, 50% to 65% including the direct one, is looked through in corners and over crests and dips; it SHALL count twice. The rest SHALL count once. Weights SHALL fade at the edges. No zone SHALL be shown while cleaning.

#### Scenario: Dirt in front of the driver
- **WHEN** the same amount of dirt is removed in the direct zone, in the wider zone and near the passenger's edge of the glass
- **THEN** coverage rises three times and twice as much in the zones as at the edge

#### Scenario: Passenger side
- **WHEN** the zones are compared with the glass
- **THEN** the outer part on the passenger's side and the outermost strips at the roof and the base are in neither zone

#### Scenario: Follows the driver
- **WHEN** the eye position moves 5 cm sideways
- **THEN** the centre of both zones moves the same way

#### Scenario: Hidden during play
- **WHEN** the player looks at the windscreen from either pose
- **THEN** nothing marks the sight zones

### Requirement: Coverage and quality measurements
Coverage SHALL be the weighted share of the starting dirt that is gone, from 0 for an untouched windscreen to 1 when no dirt is left. Dust, rubber and bugs SHALL count by how much they block the view. Quality SHALL be 1 minus the weighted average smearing on the glass. Fluid SHALL NOT affect either.

#### Scenario: Untouched and spotless
- **WHEN** coverage is measured on a fresh windscreen and again after all dirt is removed
- **THEN** it is 0 the first time and 1 the second time

#### Scenario: Leftover fluid
- **WHEN** fluid is added to any cells
- **THEN** coverage and quality do not change

#### Scenario: Smears
- **WHEN** cells are smeared without removing dirt
- **THEN** quality falls and coverage stays the same

#### Scenario: Clean start
- **WHEN** a windscreen was generated with dirtiness 0
- **THEN** coverage is 1 and quality is 1, without an error
