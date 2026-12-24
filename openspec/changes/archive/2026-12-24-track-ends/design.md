# Design

## Decisions

- **Measure** from the satellite pictures (north is up): the pit building is about 300 m long; estimate widths of lane, wall, straight and gravel from the cars and the road markings. Place our box so that both turns are in view but far enough to need little detail.
- **Compass**: -z is north, +x east (garages), as in the model already. Right turns bend towards +x on the way out; on the way in the car comes from the west side of the entry, turning right into the lane.
- **Detail falls with distance**: near parts reuse what exists; far parts are few large faces and one painted backdrop ring for trees, hills and stands. No new texture above 1024 px.
- **Way of the car** is a line that goes on into both turns; the law of speed stays.
- Photographs stay outside the repository; no real names, logos or mascots (the tall sign shows CHRONOVA or another invented brand).

## Risks

- Budget: 36 draw calls and 200,000 triangles. About 13,000 triangles are free; hidden faces are left out as before, for player and replay separately.
- Fog hides much at dusk but not in the daylight that `race-mode` brings: judge the ends without fog.
