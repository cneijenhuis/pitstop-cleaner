# tracks

## ADDED Requirements

### Requirement: Choosing a track
The player SHALL be able to choose the track in the menu, for Quick Stop and Race alike. Me Lons SHALL be the first choice, and the last choice SHALL be remembered. The pit lane behind the menu SHALL be that of the chosen track. A change SHALL take less than one second on a recent phone and work without a connection.

#### Scenario: Another track
- **WHEN** the player changes the track in the menu
- **THEN** its name and its best results are shown, its pit lane appears behind the menu, and both modes are played there

#### Scenario: Coming back
- **WHEN** the game is opened again
- **THEN** the track chosen last is still chosen

#### Scenario: Many changes
- **WHEN** the track is changed twenty times
- **THEN** the game needs no more memory than after the first round of changes

### Requirement: Names of the tracks
The tracks SHALL be called "Me Lons" in France, "Spank-Old-Champs" in Belgium, "Neubürgerring" in Germany and "Nightona" in the USA. Name and country SHALL be shown where a track is chosen. No text, sign, sound or description that a player meets SHALL use the name of a real track, race, team or sponsor.

#### Scenario: Reading everything
- **WHEN** all texts of the menu, the results, the instructions, the signs in the picture and the app's description are read
- **THEN** none of the real names occurs

### Requirement: The same game on every track
Car, crew, dirt, tools, time and points SHALL be the same on every track, and so SHALL the five times of day and the dusk of Quick Stop. Dirt SHALL be nowhere more than 20% harder to see from the hood than at Me Lons at dusk. Every track SHALL keep the limits of draw calls and triangles.

#### Scenario: Equal chances
- **WHEN** the same inputs are played with the same windscreen on two tracks
- **THEN** they give the same points

#### Scenario: Told apart
- **WHEN** pictures of the tracks at the same hour, as the standing player sees them, are laid side by side
- **THEN** everybody can tell them apart without reading

### Requirement: Spank-Old-Champs
It SHALL be modelled on the lower pit lane of Spa-Francorchamps: downhill in driving direction, with a wide red and white stripe along the lane, a low dark pit building with a glazed upper floor on the right, wall and track on the left, wooded hills close around and a large covered stand. In front of the leaving car the track SHALL dip and climb steeply through a left and right bend with red and yellow kerbs.

#### Scenario: Leaving
- **WHEN** the player looks after the leaving car
- **THEN** it drives down the lane, and the hill rises in front of it between the woods

#### Scenario: Level box
- **WHEN** the car stands in the box
- **THEN** the ground under car, crew and player is level, and the slope before and behind it shows no kink

#### Scenario: Red paint
- **WHEN** the stripe and the kerbs are red
- **THEN** this is part of the place and marks no error, like the arrow of the car controller's board
