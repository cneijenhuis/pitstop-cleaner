# Design

## Decisions

- **Shape**: front engine, long and fairly high hood, upright cabin with roof, wide arches, front splitter, large rear wing. Modelled closely on one real GT3 car, to be chosen with the user's pictures; no badge, name or team livery.
- **Pose**: the cleaner kneels on the hood instead of lying on the nose, and hops off to the side as before. Standing pose, jump and landing get new heights; their times stay.
- **Large glass on a narrow phone** is the main risk. Fitted to the width of an upright phone, a wide screen becomes a low strip, and a finger covers much of it. Therefore the camera sits high and looks at the glass squarely, and the glass itself is tall for its width: at least 45% as high as wide in the picture. This is tried with a plain model before the car is built.
- **Dirt**: dust and rubber as on LMP2 for each area, about half the bugs for each area, all with a looser grip. First values are tuned with the scripts. The good script already gets 100 on LMP2, so the order is measured with the brisk one (LMP2 89): at least 4 points more on GT3, although the area is larger, and the good one at least 97. A perfect result stays rare: reaching all of the glass takes nearly the whole stop.
- **Driver** sits on the left side of the car as in the prototypes, further from the glass and lower in it. The sight zones follow from the eye as before, with the same shares of the glass.
- **Grid**: cells stay at 6 mm or less, so there are more of them. Cost for each step is measured on the largest glass.
- **Sound**: a loud, deep engine, on the sound page beside the others.
- **Plain model** (task 1.1, `src/cars/gt3-rough.ts`, `src/scene/gt3-rough.ts`, not in any build). Measures that work: glass base z -0.40 y 0.89, centreline 0.55 m at 33 degrees, 1.14 x 0.54 m unrolled (1.57 times the LMP2's area), flat 0.36, corners at phi 35.5 / 32.5 degrees; eyes at y 1.02, 0.5 m behind the foot of the glass and just behind its top (further back, the roof hides the helmet); hood about 0.9 high under the glass. In the picture the glass is then 0.47 as high as wide at 390x844. The camera comes to 1.98 m in portrait (1.41 in landscape), well above a kneeling head: accepted in the first person, or to be lowered in task 1.3.
- **Found with it**: (1) the scripted good stop has 95 points against 100 on the LMP2, so "GT3 above LMP2" and the spec's 4 points from GT3 to LMP2 cannot both be had with this script; to be decided in task 1.4. (2) Cells are 6.5 mm wide: the grid needs more of them. (3) Jump, landing, crew paths, pats, fuel hose and the car controller's board need places of their own for this class; on the hardest strokes the cleaner's hand is 0.49 m short of the far corners.

## Risks

- Finger too coarse in portrait: see above; if the limit cannot be met, ask the user before building on.
- Replay angles that look over a low car do not look over a GT3: test hidden subjects, move angles for this class only.
- More glass costs more in the shader and the grid: measure, budget as before.
