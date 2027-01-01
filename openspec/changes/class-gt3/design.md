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
- **Plain model** (task 1.1, `src/cars/gt3-rough.ts`, `src/scene/gt3-rough.ts`, not in any build). Measures that work: glass base z -0.40 y 0.89, centreline 0.55 m at 33 degrees, 1.14 x 0.54 m unrolled (1.57 times the LMP2's area), flat 0.36, corners at phi 35.5 / 32.5 degrees; eyes at y 1.02, 0.5 m behind the foot of the glass and just behind its top (further back, the roof hides the helmet); hood about 0.9 high under the glass. In the picture the glass is then 0.47 as high as wide at 390x844. The camera comes to 1.98 m in portrait (1.41 in landscape), well above a kneeling head: accepted in the first person, or to be lowered in task 1.3.
- **Found with it**: (1) the scripted good stop has 95 points against 100 on the LMP2, so "GT3 above LMP2" and the spec's 4 points from GT3 to LMP2 cannot both be had with this script; to be decided in task 1.4. (2) Cells are 6.5 mm wide: the grid needs more of them. (3) Jump, landing, crew paths, pats, fuel hose and the car controller's board need places of their own for this class; on the hardest strokes the cleaner's hand is 0.49 m short of the far corners.
- **Body** (task 1.2, `src/cars/gt3.ts`, `src/scene/gt3/`, `tools/pack-car.py`): the glass family follows the windscreen of the model (3 mm on average, 10 mm at most), so the body around the opening is moved by up to 5 mm onto our surface and frame and glass meet. The part that is wiped is smaller than the opening: about 1.25 m wide at the foot, else it would be less than 45% as high as wide on an upright phone; the rest, up to 10 cm at the lower corners, is the black print of a real windscreen. The fuel port sits in the quarter window as in the model, not in the hood. Light from the sky is baked into the vertices; no texture besides the paint.
- **Loading**: a car is built at once, so the mesh is fetched before: 1.5 s after the start, or when the class is chosen earlier. A start waits for it; if it does not come, the former car stays, as when a car cannot be built.
- **Plain model** (`src/cars/gt3-rough.ts`, `src/scene/gt3-rough.ts`, not in any build), to the measures of the chosen car: glass 1.47 x 0.67 m unrolled, foot z -0.90 y 0.87, 27 degrees, 2.4 times the LMP2's area; cells 246 x 113, at most 6 mm. To be replaced by the body; two places differ from the car so that they work: the glass is curved a little more (`flat` 0.65), the fuel filler sits at z 0.45 (not 0.63), so that the fuel man reaches it beside the rear pair.
- **Framing** (measured): a glass this wide is at most 0.43 as high as wide on an upright phone when flat. 45% needs the curve above and the usual 45 degree look (0.48 here), with the eyes 2.19 m up; a kneeler's height (about 1.7 m) gives 0.32 to 0.35. The spec's 45% is met; the eye height is not a kneeler's. The glass sits below the middle, the hands on a wide screen at its edges.
- **Open with the plain model** (its tests, run with this shape): rear wheel and fuel man touch at 4 to 7 s of the stop; the cleaner's foot goes 6 cm into the front wing on the way up and down, his hand misses by up to 45 cm on one hard stroke, and limb speeds pass the limits by 15%; the drawn cloth and nozzle are up to 3 mm and some degrees past theirs on the far glass.

## Risks

- Finger too coarse in portrait: see above; if the limit cannot be met, ask the user before building on.
- Replay angles that look over a low car do not look over a GT3: test hidden subjects, move angles for this class only.
- More glass costs more in the shader and the grid: measure, budget as before.

- **More time** (the user's wish after playing): 32.5 s, and the second new wheels come five seconds later. The carriers wait at the garage with the wheel ready; the gun mechanics do not stand about at the far side for it, but go round shortly before them.
- **No lean of the view**: body and camera leaning to the working hand was built for all classes, played by the user and taken out again: calm, but the arm looked no shorter (commits bc6375c to 9cfce4c).

## Open

- `phiBottom` stays at 47.6°: from 48.2° the lower corners of the glass are under the resting hands in landscape.
- Second wheels: put off by 5 s where the stop has room (less in a short `?stop=`, none at 20 s). The carriers fetch the wheel when they did before and wait a step further out. At 32.5 s about 1 stop in 800 has no time for a hand to come down before the release; it then stays up.
- LMP2: in a 20 s stop (seed 5, 15.5 s) the rear gun mechanic's raised arm goes up to 0.7 cm past the limit into the old rear left wheel, for a split second. Its plan is left as it is.
- Not verified: iPhone.

Decided while fitting (in effect):
- Fuel filler at z 0.45 (0.63 on the real car), so that the fuel man reaches it beside the rear pair.
- The GT3 has its own crew places (`GT3_PLACES` in `crew-plan.ts`), its own axles for the way through the pit (`way.ts`) and a hidden edge of 10 mm (`glass.lip`).
- The player's arm on an upright phone (`FAR_GLASS` in `hand-reach.ts`): from 1.8 m a straight arm to the glass was a thin pole across half the screen. Only there hand and forearm are 1.4 times as large and the arm has an elbow above the hood, with the upper arm coming in from the lower corner of its own side. The cloth is drawn 1.25 times as large as what it wipes, 5 to 7 pixels past it at each edge; what is wiped stays the same, so the difficulty does too. A closer camera with a wider angle was not used: the hand's size against the glass would stay the same.
- The brisk script keeps rows of squirts at most 180 mm apart, so a taller glass is sprayed as densely as a lower one (LMP2 as before).
- Where the GT3 is allowed more than the LMP2 the limit says why, in its test: its glass a quarter wider on a hood 23 cm higher, the player's eyes up to 1.8 m from it (distance and height of that view, the jump to it, the reach and squirt of the hands, strokes as hectic as the hardest, the cleaner's head on the hop and behind those eyes), axles closer together (standing by the front tyre), wider body (jog round it).
- The GT3's crew paths were found by counting every fault over eight lengths and seeds (`play.test.ts`), its cleaner's elbow, trunk and hop are its own (`cleaner-moves.ts`, `cleaner-pose.ts`), and the spraying hand has more room beside the aim (`hand-reach.ts`).
