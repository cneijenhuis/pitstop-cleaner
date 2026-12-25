# Design

## Decisions

- **Name**: "Loosail", id `loosail`; an assumption in the manner of the user's other names, easily changed.
- **Race**: called "10 hours" instead of "24 hours" in the menu and the result. Start 14:00, end at midnight.
- **Five lights**, further apart than the real evening, because telling them apart matters more than the clock:

| Stop | Word | Light |
|---|---|---|
| 14:30 | Afternoon | high white sun, pale hazy sky, short hard shadows, bleached concrete |
| 17:15 | Sunset | low golden sun, long shadows, building glowing |
| 18:10 | Dusk | sun gone, orange to violet sky, lamps and screens come on |
| 19:15 | Nightfall | deep blue sky with a last turquoise strip at the horizon, floodlights on |
| 23:30 | Night | black sky, floodlit lane, building lit blue, violet and warm white, screens in colour |

- **Where the light is described**: the present function of the hour belongs to a June day in the north and stays untouched, with the four tracks unchanged to the pixel. A track may bring its own lights for its hours, in the same parameters.
- **Sun**: like elsewhere chosen for the picture and not by the compass; it stands on the west side, over the wall, and sinks there.
- **Quick Stop** at Loosail has the dusk of the other tracks, as their rule says.
- **Place**, from the user's pictures: broad pale concrete before white garage doors with a strip of small windows and black numbers, between piers of sandstone; a screen over each door; two upper floors with round columns, dark glass and glass railings, and white roofs that reach far out, with lamps beneath, in several blocks one behind the other; narrow dark lane with white lines; a low concrete wall and a high wire fence on the left; long stand opposite; flat sand, floodlight masts and purple-red kerbs and run-off at both ends. The track turns right at the end of the straight.
- **Red**: the purple-red of kerbs, run-off and boards is part of the place, like the stripe at Spank-Old-Champs. It stays away from the box.
- **Pictures** in the scratchpad only, never in the repository.

## Risks

- Afternoon on pale concrete can hide dust on the glass and dazzle: measure the contrast of dirt from the hood at all five.
- Dusk and nightfall can look alike: compare the five at a small size, with colours reduced to grey as well.
- A stored race of an older version has no hours of its own: they always follow from the track.
- Budget as before: 36 draw calls, 200,000 triangles playing, 210,000 in the replay.
