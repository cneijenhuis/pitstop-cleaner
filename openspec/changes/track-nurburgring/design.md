# Design

## Decisions

- **Same sides as Le Mans**: garages right, track left. Confirmed by the satellite picture: the cars drive south-west, building in the north-west, stand in the south-east.
- **First sight** has to tell it from Le Mans: the glass front reflecting the sky, the round tower at the end of the row in the player's view, blue instead of yellow on the ground, the bridge across the picture, the stand much closer.
- **Mood**: cooler and greyer materials; the light of the hours stays as it is.
- **At night** (the user's picture): lit white and green panels above every garage door, dark glass above them, coloured light on the ground.
- **Pumps**: a row of two or three, a few boxes away from ours, so that nobody waits for our car there.

## Risks

- Glass without real reflections looks dead: use the reflection map of the hour, no new draw call per pane.
- The bridge must not cover the arriving car or our board.
- Pumps are only seen in the user's picture of the night, between the garage doors.
