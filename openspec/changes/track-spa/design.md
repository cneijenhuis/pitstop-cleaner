# Design

## Decisions

- **What a track is**: a description (name, id, bends, heights, order of the layers, colours, builders of its scenery) behind one interface. Box, car, crew, player, timetable, dirt and score do not know the track. Le Mans is moved behind it first, without any visible change; only then is Spa built.
- **One track in memory.** Its scenery is built when it is chosen and the former one is disposed of. Building takes about 0.25 s; it happens behind the short dark moment that already covers a change of the box. The code of all tracks belongs to the app and works offline.
- **Light**: the five hours and the dusk of Quick Stop are used unchanged, also the sun's direction in relation to the box. The compass of the other places is not followed: the user wants settings that look different, not real times.
- **Slope at Spa**: the box stays level (car, jacks, crew, dirt and the player's view depend on it). The lane rises gently towards the south, where the cars come from, and falls towards the north, where Raidillon then climbs like a wall. A height as a function of the way along the lane is applied to ground, walls, scenery and car alike, beginning at least 12 m from the box, with no visible kink.
- **What the player sees**: looking south, the lane climbing towards La Source with woods behind it, the building on the left and wall, track and stand on the right. Raidillon lies behind the player and is seen when turning after the leaving car, in the replay and behind the results: the car drives down and up the hill, so this view deserves the most care.
- **Choice in the menu**: one row above the two modes with the track's name and a small drawn outline of its course, changed by a tap on either side or by swiping; the scenery behind the menu changes with it, which is the best preview there is. No extra screen.
- **Best results**: stored for each track; the old ones without a track belong to Le Mans. An unfinished race keeps its track; choosing another track shows whether a race is unfinished there: there is one unfinished race in all, and "Continue race" goes to its track.
- **Names** (the user's, because there is no licence for the real ones): Me Lons, France; Spank-Old-Champs, Belgium; Neubürgerring, Germany; Nightona, USA. Ids in code and storage: `lons`, `spank`, `neubuerger`, `nightona`. In these documents the real places are named only as models. Outlines of the courses are simplified drawings of our own. Boards show our invented brands; each track may have a leading brand and colour of its own.
- **Pictures** for modelling: scratchpad only, never in the repository.

## Risks

- Budget as before: 36 draw calls, 200,000 triangles playing, 210,000 in the replay, per track.
- Raidillon needs height and may show the edge of the scenery from the replay's low cameras: search for holes on each track.
- Dirt must be equally visible on every track: the woods are darker than the stands of Le Mans. Measure from the hood.
- Moving Le Mans behind the interface can change it by accident: compare pictures pixel by pixel.
