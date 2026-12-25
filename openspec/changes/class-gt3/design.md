# Design

## Decisions

- **Shape**: the user's choice is a Porsche 911 GT3 R, from a Blender model of their own (made in another project). Engine in the rear, short sloping hood between two raised lamps, upright cabin with a roof, wide arches, splitter, large wing on swan necks. No badge, name or team livery.
- **From the Blender file to the game**: a script turns the parts into one small packed mesh of our own (positions in 16 bits, triangles, a material for each part), reduced to about 40,000 triangles with the wheels, at most 300 kB compressed. No loader and no textures; paint and lettering as on the other cars. The Blender file stays out of the repository. The windscreen is not taken over: dirt, wiping and soaking need our curved surface, which is fitted to the frame of the model.
- **Pose**: the cleaner kneels on the hood instead of lying on the nose, and hops off to the side as before. Standing pose, jump and landing get new heights; their times stay.
- **Large glass on a narrow phone** is the main risk. Fitted to the width of an upright phone, a wide screen becomes a low strip, and a finger covers much of it. Therefore the camera sits high and looks at the glass squarely, and the glass itself is tall for its width: at least 45% as high as wide in the picture. This is tried with a plain model before the car is built.
- **Dirt**: dust and rubber as on LMP2 for each area, about half the bugs for each area, all with a looser grip. First values are tuned with the scripts. The good script already gets 100 on LMP2, so the order is measured with the brisk one (LMP2 89): at least 4 points more on GT3, although the area is larger, and the good one at least 97. A perfect result stays rare: reaching all of the glass takes nearly the whole stop.
- **Driver** sits on the left side of the car as in the prototypes, further from the glass and lower in it. The sight zones follow from the eye as before, with the same shares of the glass.
- **Grid**: cells stay at 6 mm or less, so there are more of them. Cost for each step is measured on the largest glass.
- **Sound**: a flat six, hoarse and loud, on the sound page beside the others.
- **Plain model** (`src/cars/gt3-rough.ts`, `src/scene/gt3-rough.ts`, not in any build), to the measures of the chosen car: glass 1.47 x 0.67 m unrolled, foot z -0.90 y 0.87, 27 degrees, 2.4 times the LMP2's area; cells 246 x 113, at most 6 mm. To be replaced by the body; two places differ from the car so that they work: the glass is curved a little more (`flat` 0.65), the fuel filler sits at z 0.45 (not 0.63), so that the fuel man reaches it beside the rear pair.
- **Framing** (measured): a glass this wide is at most 0.43 as high as wide on an upright phone when flat. 45% needs the curve above and the usual 45 degree look (0.48 here), with the eyes 2.19 m up; a kneeler's height (about 1.7 m) gives 0.32 to 0.35. The spec's 45% is met; the eye height is not a kneeler's. The glass sits below the middle, the hands on a wide screen at its edges.
- **Open with the plain model** (its tests, run with this shape): rear wheel and fuel man touch at 4 to 7 s of the stop; the cleaner's foot goes 6 cm into the front wing on the way up and down, his hand misses by up to 45 cm on one hard stroke, and limb speeds pass the limits by 15%; the drawn cloth and nozzle are up to 3 mm and some degrees past theirs on the far glass.

## Risks

- Finger too coarse in portrait: see above; if the limit cannot be met, ask the user before building on.
- Replay angles that look over a low car do not look over a GT3: test hidden subjects, move angles for this class only.
- More glass costs more in the shader and the grid: measure, budget as before.
