# Design

## Decisions

- **Sun** (Le Mans, 48 degrees north, middle of June, summer time; height / compass direction): 18:00 37/265, 21:45 1/304, 1:30 -18/353, 6:20 2/56, 12:30 60/136. In the model -z is north and +x east. The player looks south: evening sun from behind on the right, morning sun from behind on the left over the garages, noon sun from the front on the left.
- **Quick Stop stays at dusk**, the light the user knows and likes.
- **Light painted into the surroundings** (lit roof, lamps' pools, windows) was made for dusk. It has to follow the hour: either painted parts separated into daylight and lamplight and mixed in the shader, or repainted between stops behind the card. No extra draw calls while playing, no pause of more than 0.3 s on a phone.
- **One shadow-casting light**: the sun in daylight, the lamps of the box otherwise.
- **Points of a race** are the average, so that 0 to 100 means the same everywhere.
- **The race's course** is pure logic (`src/race/`): seeds, times, results, continuing.
- **Hard** stays reachable for tests only.

## Risks

- Daylight shows every weakness of model and ends of the track: `track-ends` comes first.
- Reflections on the windscreen in low sun can hide dirt; the measure decides.
- Eyes get used to dusk; night must be darker but still readable on a phone outdoors.
