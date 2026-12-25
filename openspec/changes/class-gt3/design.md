# Design

## Decisions

- **Shape**: front engine, long and fairly high hood, upright cabin with roof, wide arches, front splitter, large rear wing. Modelled closely on one real GT3 car, to be chosen with the user's pictures; no badge, name or team livery.
- **Pose**: the cleaner kneels on the hood instead of lying on the nose, and hops off to the side as before. Standing pose, jump and landing get new heights; their times stay.
- **Large glass on a narrow phone** is the main risk. Fitted to the width of an upright phone, a wide screen becomes a low strip, and a finger covers much of it. Therefore the camera sits high and looks at the glass squarely, and the glass itself is tall for its width: at least 45% as high as wide in the picture. This is tried with a plain model before the car is built.
- **Dirt**: dust and rubber as on LMP2 for each area, about half the bugs for each area, all with a looser grip. First values are tuned with the scripts. The good script already gets 100 on LMP2, so the order is measured with the brisk one (LMP2 89): at least 4 points more on GT3, although the area is larger, and the good one at least 97. A perfect result stays rare: reaching all of the glass takes nearly the whole stop.
- **Driver** sits on the left side of the car as in the prototypes, further from the glass and lower in it. The sight zones follow from the eye as before, with the same shares of the glass.
- **Grid**: cells stay at 6 mm or less, so there are more of them. Cost for each step is measured on the largest glass.
- **Sound**: a loud, deep engine, on the sound page beside the others.

## Risks

- Finger too coarse in portrait: see above; if the limit cannot be met, ask the user before building on.
- Replay angles that look over a low car do not look over a GT3: test hidden subjects, move angles for this class only.
- More glass costs more in the shader and the grid: measure, budget as before.
