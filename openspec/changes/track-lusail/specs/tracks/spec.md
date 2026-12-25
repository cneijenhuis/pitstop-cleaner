# tracks

## ADDED Requirements

### Requirement: Loosail
It SHALL be modelled on the pit lane of Lusail: on the right a white pit building in several blocks, with sandstone between white garage doors, screens above them and wide roofs reaching out over two open floors; broad pale concrete, a narrow dark lane, on the left a low wall with a high wire fence and a long stand. Around it SHALL lie flat sand under tall floodlight masts, with purple-red kerbs at both ends.

#### Scenario: Waiting for the car
- **WHEN** the player stands at the box and looks towards the arriving car, in either format
- **THEN** roofs of the building, screens, pale concrete, fence and desert sky are in view

#### Scenario: Night
- **WHEN** the last stop of a race is played there
- **THEN** the sky is black, the lane is floodlit, and building and screens shine in colour

### Requirement: From afternoon into the night
A race at Loosail SHALL take ten hours, with stops at 14:30 in high sun, 17:15 at sunset, 18:10 at dusk, 19:15 at nightfall and 23:30 at night. The light SHALL only ever go from day towards night. The five SHALL be told apart at a glance.

#### Scenario: Side by side
- **WHEN** pictures of the five stops from the standing pose are laid side by side without their times
- **THEN** everybody can tell them apart and put them in the right order

#### Scenario: Naming the race
- **WHEN** the menu or the result of a race at Loosail is read
- **THEN** it says 10 hours, not 24, and names the times above

## MODIFIED Requirements

### Requirement: Names of the tracks
The tracks SHALL be called "Me Lons" in France, "Spank-Old-Champs" in Belgium, "Neubürgerring" in Germany, "Nightona" in the USA and "Loosail" in Qatar. Name and country SHALL be shown where a track is chosen. No text, sign, sound or description that a player meets SHALL use the name of a real track, race, team or sponsor.

#### Scenario: Reading everything
- **WHEN** all texts of the menu, the results, the instructions, the signs in the picture and the app's description are read
- **THEN** none of the real names occurs

### Requirement: The same game on every track
Car, crew, dirt, tools, time and points SHALL be the same on every track, and so SHALL the dusk of Quick Stop. The five times of day SHALL be the same on all tracks but Loosail. Dirt SHALL be nowhere more than 20% harder to see from the hood than at Me Lons at dusk. Every track SHALL keep the limits of draw calls and triangles.

#### Scenario: Equal chances
- **WHEN** the same inputs are played with the same windscreen on two tracks
- **THEN** they give the same points

#### Scenario: Told apart
- **WHEN** pictures of the tracks in Quick Stop, as the standing player sees them, are laid side by side
- **THEN** everybody can tell them apart without reading
