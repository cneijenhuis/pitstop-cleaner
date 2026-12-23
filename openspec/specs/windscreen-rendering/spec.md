# windscreen-rendering Specification

## Purpose
How the dirt grid is drawn on the windscreen: recognisable, natural looking and cheap enough for a phone.

## Requirements

### Requirement: Visible dirt on the windscreen
The windscreen SHALL show the grid's dirt in the right place and amount from the standing and the hood pose. Dust, bugs and rubber SHALL be told apart at a glance on the dark glass at dusk. Dirt SHALL look matt and SHALL dull the reflections under it, while clean glass keeps its reflection. Dirt SHALL reach the visible edge of the glass without a clean rim. Dirt SHALL NOT use red.

#### Scenario: Telling the types apart
- **WHEN** the hood pose is shown at 390x844 with dirtiness 0.6
- **THEN** a grey-brown film, separate pale bug marks and dark specks are recognisable without zooming in

#### Scenario: Clean against dirty
- **WHEN** a patch of the grid is emptied while the rest stays dirty
- **THEN** that patch clearly stands out as clean glass with its reflection, at the matching place on the windscreen

#### Scenario: Right place
- **WHEN** dirt is put in a single cell near the lower left of the glass as seen from the hood pose
- **THEN** it appears at the lower left, within 1 cm of that cell

### Requirement: Organic look
Dirt edges SHALL look irregular and natural. Bug marks SHALL look like thin sprays of fine specks with the glass showing through, not like solid blobs. Individual grid cells SHALL NOT be recognisable as squares or steps from either pose, on phones and on desktop.

#### Scenario: Close view
- **WHEN** the hood pose is shown at 1280x800
- **THEN** bug marks and specks have smooth or irregular edges and no cell pattern is visible

### Requirement: Dirt drawing cost
Drawing the dirt SHALL add no draw calls. The grid SHALL be sent to the graphics chip only in frames where it changed. Changing the grid every frame SHALL cost less than 2 ms per frame on the main thread, including the measurements when they are requested.

#### Scenario: Nothing changes
- **WHEN** the scene is shown for several seconds without changes to the grid
- **THEN** no dirt data is uploaded after the first frame and the draw calls equal those of a clean windscreen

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
