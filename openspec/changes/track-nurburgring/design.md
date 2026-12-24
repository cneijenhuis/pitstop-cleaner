# Design

## Decisions

- **Same sides as Le Mans**: garages right, track left. To be confirmed on a satellite picture.
- **First sight** has to tell it from Le Mans: the glass front reflecting the sky, the round tower at the end of the row in the player's view, blue instead of yellow on the ground, the bridge across the picture, the stand much closer.
- **Mood**: cooler and greyer materials; the light of the hours stays as it is.
- **Pumps**: a row of two or three, a few boxes away from ours, so that nobody waits for our car there.

## Risks

- Glass without real reflections looks dead: use the reflection map of the hour, no new draw call per pane.
- The bridge must not cover the arriving car or our board.
- Pictures of the pumps and of the lane at eye level are still missing.
