# Proposal

## Why

The game is played in one pit lane, modelled on Le Mans. Three more tracks with famous 24-hour races shall follow: Spa, the Nürburgring and Daytona. What matters is that they look clearly different, not that they are true to the hour. Spa comes first: it has the best pictures and lies closest to what is there.

## What Changes

- **Choice of track** in the menu, for Quick Stop and Race alike, with a best result for each track. The last one chosen is remembered.
- **Le Mans** stays as it is and is the first choice. Results so far are kept as those of Le Mans.
- **Spa**: the lower of the two pit lanes, downhill towards Raidillon, with a wide red and white stripe, a low dark pit building with glazed upper floor, wooded hills close by and a large covered stand.
- **A race** is driven on one track from its first stop to its last. The five times of day and their light are the same on every track.
- Scenery is separated from box, car and crew, so that a further track is only scenery.

## Out of scope

- The Nürburgring and Daytona (changes `track-nurburgring` and `track-daytona`).
- Real race times, weather, other cars or crews, other rules, a different length of the stop.
- Real logos, sponsors and names of teams.

## Capabilities

### New Capabilities
- `tracks`: Which tracks there are, choosing one, and what makes each recognisable.

### Modified Capabilities
- `start-menu`: Choice of track.
- `game-persistence`: Best results for each track, the track chosen.
- `race`: One track for a whole race.
- `pitstop-scene`: Surroundings depend on the track.

## Impact

`src/scene/pit/*`, `src/scene/daylight.ts`, `src/round/bends.ts`, `src/round/way.ts`, `src/replay/angles.ts`, `src/ui/menu.ts`, `src/app/*`, `src/storage.ts`, `src/race/course.ts`.
