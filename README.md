# Pitstop Cleaner

Mobile-first 3D game in TypeScript (Vite, Three.js): you are the windscreen cleaner in an endurance-race
pit stop. Jump on the car's nose, spray, wipe, and get off before the car leaves. Behaviour is specified
in `openspec/specs/` (active proposals in `openspec/changes/`).

## Run

```
npm install
npm run dev        # dev server
npm test           # Vitest (loop, sizing, fps meter, round, score, stop timetable, camera, hands, scene wiring, lighting, windscreen geometry, cockpit and driver, car and crew in motion, dirt and how it is drawn, sound, screens, race, storage, service worker)
npm run typecheck
npm run build      # static site in dist/
```

Open the page with `?debug` to show an FPS, draw call and triangle readout in the top-left corner of the overlay.

## Menu, pause and offline

- The menu lies over the empty pit box and has two tabs (arrow keys, Home and End change them), "Free drive" and "Career" (see
  below); it opens on the one used last. Free drive: the track (arrows, arrow keys or a swipe; only tracks that are built are
  offered, `src/track/list.ts`), the class of the car (GT3, LMP2 or Hypercar) as a bar of names, "Quick Stop"
  (one pit stop) and "Race", each with its best points there, the sound
  switch and "How to play". Before the first stop the instructions come by themselves, once. On a low screen a
  new version is offered in the bottom left corner, and the tabs stand above it; the smallest screens have sound and "How to
  play" only under Free drive.
- A tap on a way to play whose car is still to be fetched says so in its line and starts when it is there; after 15 s (or without
  a network) Free drive is back with its former car and says so, and the career waits.
- A button in the top left corner, Escape or P pauses: time, car, crew, dirt and sound stand still. Hiding the page
  does the same. The pause offers going on, in Quick Stop starting the stop again, the menu, the sound switch and the
  instructions.
- Kept on the device: for each track and class the best points of Quick Stop and of a race (older ones are Me Lons'
  and the LMP2's), the track and class chosen, an unfinished race with its track and class, the sound switch and whether
  the instructions were seen; under a key of its own the career with its unfinished race, and the tab.
  Two browser tabs keep each other's bests, trophies and finished races. A best on Normal from an older version is Quick Stop's. Rounds (and races) with `seed`,
  `dirt`, `stop` or `hard` in the address set no best.
- The game can be added to the home screen and then plays without a network. A new version is fetched in the
  background and offered in the menu ("New version: load it"); else it takes over once the game has been closed.

## A pit stop

1. "Quick Stop" in the menu: the car comes along the pit lane and turns into the box, which takes 4 seconds. You stand on
   the side of the garages, beside its front tyre.
2. Once it stands, tap again: two steps up to the car and a low hop onto the nose. If a mechanic is just passing
   there, it takes up to 0.6 s longer, so that nobody is run into. Trying while it still drives in makes you stumble, and you
   land one second later than you could have.
3. The crew works for 30 seconds (32.5 with the GT3). No time is shown: the pit tells it, the car coming down and the fuel hose
   coming off near the end.
4. Hop off before the crew is done. You may jump back on while they still work. Staying on holds the car, and
   after 15 seconds of that the crew pulls you off. A jump just before the end is
   allowed; its landing already counts as overrun. While you hold the car, the fuel man pats it beside the glass.
5. Two pairs change the wheels, one at the front, one at the rear: the gun mechanic takes the old wheel off, the
   carrier puts the new one on, then they jog round to the other side. In every stop one to four small things go
   wrong, as its seed will have it. The first is always a gun that does not catch: it stutters, he takes it back,
   shakes it and sets it again. Besides, an old wheel may stick, or a new one not go on at once.
   They work straight through and are done after about 16 to 20 seconds. Each gun mechanic then raises a hand for
   about 3 seconds, until the car controller has nodded to him, and waits. When the fuel hose is off both raise a hand
   again: the end is near. Then the car is let down, and the car controller, who watches them, lifts the board before the
   nose; while you are still on the car it stays down. The car turns out into the lane again and drives off, and
   the view turns after it, letting go of where you had looked. Drag during that and the view stays yours; with
   "reduce motion" set on the device it does not turn at all.
6. When the car has left, the results show (see below). "Next stop" (or Enter or Space) brings a new
   windscreen, "Same again" the same one; either starts at once. "Menu" goes back.

The car is lifted on its air jacks after it has stopped and let down before the crew is done; the player on
the nose goes up and down with it.

## A race

24 hours from 16:00 with five stops: 18:00 (afternoon), 21:45 (dusk), 1:30 (night), 6:20 (dawn) and 12:30 (noon).
Each is a stop as above with a windscreen of its own and starts at once, without a screen before it; the light tells
the hour, the results name stop and time.
It cannot be done a second time. The replay
works as in Quick Stop. After the fifth, "Result of the race" shows the average of the five and each stop's points;
that average is the race's best. A race that is left is continued from the menu with the first stop not finished (a
stop broken off starts again with the same windscreen; its points count once the car has been let go), and "New race"
starts over (a race with a finished stop is dropped only by a second tap). "Menu" on the way out of the fifth stop
shows the race's result first. The course is pure logic in `src/race/course.ts`.

A track may have a race of its own: Loosail has 10 hours from 14:00, from a white afternoon at 14:30 over sunset (17:15), dusk
(18:10) and nightfall (19:15) into the night (23:30). `src/race/course.ts` holds the hours and words, the track its lights.

## Career

Three championships of three races, in the order of the real racing year (`CHAMPIONSHIPS` in `src/career/career.ts`):

| | Races | Needed | Trophy |
|---|---|---|---|
| GT3 | Neubürgerring (May), Me Lons (June), Spank-Old-Champs (June) | 90 points in two, 85 in the third | Bronze Spray Bottle |
| LMP2 | Nightona (January), Me Lons (June), Spank-Old-Champs (June) | 90 points in two, 85 in the third | Silver Spray Bottle |
| Hypercar | Nightona (January), Loosail (March), Me Lons (June) | 90 points in all three | Gold Spray Bottle |

A race is one as above; its result, as shown, counts for the season and for the best of its track and class. The page shows the
trophies, the season and what the next race needs. A result stands as long as the season can be won. If it puts the
season out of reach, that race can be done again (new windscreens, as often as wanted, the better result counts), or the player
begins a new season or drives on, after which the race cannot be done again; what would throw results or the trophy away asks for
a second tap. The result of a race says whether it was enough. A won season shows its trophy, to a cheer of the crew, and opens the
next championship; after gold the career can begin anew, and the trophies stay. The career has its own unfinished race
beside the one of Free drive, and never changes the track and class chosen there. Races changed by the address do not count.
`src/career/` is pure: `career.ts` the seasons, `page.ts` what the page says of them.

## Results

Points from 0 to 100 and one line from the driver
on the radio about the costliest fault.

- Clean glass: 50 points at 90% cleaned, 75 at 96%, 88 at 98%, 100 from 99.8%.
- Smears count as if that share of the glass were still dirty.
- Every second of overrun that has begun costs 10 points.

A picture shows the whole windscreen after and before the stop, with the driver's two sight zones: straight
ahead (dirt counts three times) and the wider one for corners, crests and dips (twice). The rest counts once.
The zones are never shown while cleaning, nor is anything else about time or result.

Once the car has left, a replay of the stop starts behind the results, cut like a television broadcast from
cameras around the box, and starts again with other angles when it is over. "Watch replay" hides the results and
shows it from the beginning; a tap, "Results" or Escape bring them back. Behind the results it is heard quietly.
With reduced motion it only runs when asked for, and its cameras stand still.

## Controls

Standing: drag (touch or mouse) to look around; tap, click or press Space to jump onto the nose. Escape or P pauses.

On the nose:

- Touch: a finger on the glass uses the active tool. Every stop starts with the bottle. Tap the bottle hand or
  the cloth hand to choose. The cloth wipes for as long as you drag. The bottle has a pump: each tap sprays one squirt, and holding
  or dragging adds nothing. You can also hold the bottle with one thumb and tap with the other hand.
- Mouse: drag with the left button to wipe; each right click or press of Space sprays once at the cursor, also
  in the middle of a wipe.
- Up to two squirts a second; one tap made sooner is kept and sprayed next. About 15 squirts cover the glass.
- The arm wipes at most 0.8 m/s. A quicker finger leaves the cloth behind, which then takes the straight way to it.
- You lean over to where the hand works, and back by yourself; the place under a resting finger stays under it.
- "Hop off" (top right) or E jumps back.

Spray first and give the fluid time: dust loosens almost at once, rubber within a second, bugs within 2.5
seconds. Wiping dry takes off only part of the dirt and smears; spray and wipe again to repair it.

You hear it: each squirt hisses briefly, a cloth on wet glass rubs softly with a wet swish now and then, on dry dirt it
scratches. Sound starts with the first touch or key (it asks to play in the iPhone's silent mode too, which
pauses other music); where the browser
can vibrate, which iOS cannot, a tool starts with a short pulse.

The pit lane is heard too: a quiet background of other garages and of the crowd across the main straight, with a
distant air gun, a clank or a cheer now and then, and every 5 to 20 seconds one to five race cars passing on the
straight, GT3s, LMP2s and Hypercars whatever is played. Once the round hands its moment to the sound, our own stop is heard with it, from where you stand or, on the car, from its nose: the car driving in, the air
jacks, the two wheel guns (eight bursts), the wheels, the fuel, and the engine firing
for the departure. The engine is that of the class: the Hypercar rolls away with a soft electric whine, and its
engine fires on the way down the lane. All of it steps back a little while a tool is used.

## Structure

- `index.html`: a full-viewport `<canvas id="game">` and a DOM `<div id="overlay">` above it for HUD and
  menus. The overlay is padded by the safe-area insets; its children receive pointer input.
- `src/main.ts`: wires canvas, resize handling, loop and the `?debug` readout. Pauses while the page is hidden.
- `src/app/`: the screens around the round: `flow.ts` (pure: which screen follows which) and `app.ts` (tells scene
  and sound). `src/ui/menu.ts`, `pause.ts`, `howto.ts`,
  `tabs.ts`, `career-page.ts`, `season-cards.ts`, `won.ts`, `trophies.ts` (their pictures),
  `race-result.ts`, `signs.ts` and `press.ts` are their DOM; `src/storage.ts` what is kept.
- `src/pwa/zoom.ts`: refuses pinch and double tap, and fits the game into what is seen if Safari has enlarged the page all the same.
- `src/pwa/`: `sw-source.ts` (the service worker, as text), `register.ts` (registers it, offers new versions) and
  `standalone.ts` (full height in iOS home-screen mode). `build/sw-plugin.ts` writes `dist/sw.js` with the list of
  built files. `public/`: manifest and icons (placeholders: replace the four PNGs in `public/icons/`).
- `src/engine/loop.ts`: fixed-step loop (1/60 s, at most 5 steps per frame, backlog dropped after a stall),
  with an injected clock so it is unit tested. `sizing.ts` (viewport and pixel ratio, capped at 2) and
  `fps.ts` are DOM-free as well.
- `src/scene.ts`: Three.js renderer and the frame: world pass, then a second pass for the first-person hands
  (named imports only, so it tree-shakes). Reports draw calls for the `?debug` readout.
- `src/cars/`: the classes of car, pure. `shape.ts` says what everyone but its builder knows of a car: glass, hood,
  driver's eyes and posture, wheels, size, fuel port, lamps, jacks, engine, pose of the cleaner and how much dirt it
  brings; `lmp2.ts` is the LMP2, `hypercar.ts` the Hypercar with
  `hypercar-dirt.ts` and `hypercar-engine.ts` (its body is in `src/scene/hypercar/`: `form.ts` its skin as functions, `body.ts`
  the painted parts, `trim.ts` carbon and lamps, `livery.ts` the paint), `gt3.ts` the GT3. `current.ts` holds the one there is: a module that works anything out from the measures
  hands that work to `onShape`, which does it again for every other car. `fit.ts` is how far a car differs from the
  LMP2, around which crew, player and replay were planned; `list.ts` the classes, those offered and their names.
- `src/scene/trophy.ts`: the trophies in three metals. It is not in the built game: `tools/draw-trophies.mjs` makes the pictures in
  `src/ui/trophies/` with it (run by hand after a change; how is said at its top).
- `src/scene/classes.ts`: each class with what builds its car, and the freeing of one. `setClass(id)` on the
  scene changes the car between stops: built first (on failure the former one stays), and its shaders compiled
  before the former one is freed. A new class needs a shape, a builder, its line here and in `list.ts`.
- `src/scene/gt3/`: the GT3 from a packed mesh. `body.bin` is that mesh (156 kB), `pack.ts` reads it, `data.ts` fetches it: after
  the start, or when the class is chosen before that (`CarClass.load`); `body.ts` is the painted parts and the black border between
  our own windscreen and the opening, `car.ts` the rest, `livery.ts` the paint. The build lists the mesh for offline use by itself.
  `tools/pack-car.py` makes the file from a Blender model that is not in the repository; it is run by hand and says how at its top.
  Run it again after a change to the windscreen's measures in `gt3.ts`: it fits the opening to them.
- `src/scene/`: the pit box. `car.ts` (procedural endurance prototype from lofted cross-sections, one
  vertex-coloured detail mesh, lamps, number decals), `windscreen.ts` (pure glass geometry with arc-length
  UVs: u left to right and v bottom to top as seen from the hood), `lighting.ts` (light rig, sky dome, PMREM reflection map),
  `time-of-day.ts` (pure `lightingFor(hours)`: the light of six hours, mixed in between; Quick Stop and menu use dusk, 20.5 h, a race five others),
  `daylight.ts` (the hour in the shaders of all that has no real lights: surroundings, shadow of the garages on the lane, glow, sky with
  clouds; one shared set of values, so another hour paints and compiles nothing but the small sky). The one light that throws shadows is the sun by day and
  the lamp over the box otherwise. At noon the garages are counted lower than they are (`paint.shade`), or the box would lie in their shade, `textures.ts` (canvas
  livery), `geo.ts` (loft and merge helpers).
- `src/sides.ts`: which side the garages are on (`GARAGE`, on the car's right) and which the lane, the pit wall and the main
  straight (`TRACK`). The fuel port, the fuel man, the player's place, lights and the direction of sounds follow it. A track may have its box on the other side (`mirrored` in its description):
  the stop is still planned with the box on the right, and the results are mirrored where they are handed out (the pit's
  group, the car's place, the camera, the replay's figure and camera, the two channels of sound). The car, the driver,
  anything written and the player's hands are not mirrored; the car has a fuel filler on the far side for it.
- `src/scene/tracks/`: the tracks, modelled on photographs of famous ones, with invented names only. `track.ts` says what a
  track is: the shape of its lane, the picture on the ground, what stands around, its signs, the glow at night and what
  shades the lane. `index.ts` finds one by its id. `lons/`: garages with gallery and grandstand roof, track side, both ends.
  `spank/`: low building with a tower, wide red stripe, bridge, stands, the climb with its painted edges (`track-side.ts`), valley
  and woods (`hills.ts`). `neubuerger/`: white building with glass bays and lit panels over its doors, round towers, broad
  blue band, white bridge, teams' stands at the wall, long dark stand, a ruin far off (`country.ts`).
  `nightona/`: a mirrored track without garages: low wall with canopies behind it (`pit-wall.ts`), banked track and great
  stand (`track-side.ts`), and what stands inside the oval (`infield.ts`); masts light its lane at night (`flood`). `loosail/`: white roofs in blocks over sandstone with screens over the doors, pavilions on slanting columns, wire fence, desert
  (`desert.ts`), and the five lights of its race (`hours.ts`); all other tracks share those of `time-of-day.ts`. `setTrack(id)` on the scene changes it: the new one is built completely, then the old one is
  given back; meshes and materials stay, so no shader is compiled. If building fails, the old one stays and the error is thrown.
- `src/track/`: the list of tracks, and the way of each lane: turns at both ends, and heights (`lane.ts`), level at the box.
- `src/scene/pit.ts` and `src/scene/pit/`: what the tracks share. `layout.ts` (lines and edges), `ground.ts` and
  `ground-picture.ts` (one picture per 15 m, and the light of the lamps as a light map), `workplace.ts` (trusses, booms,
  boards, neighbouring crews), `strips.ts` (walls, fences and strips along the lane), `country.ts` (open ground and trees), `signs.ts` (one picture with all signs, windows and
  spectators) and `paint.ts`, which leaves out faces the player can never see (`EYES`) and keeps material, lamplight and direction of every corner for `daylight.ts`: apart from the ground, nothing around the
  box uses lights or shadows. Budget for a whole frame: 36 draw calls, 200,000 triangles; a test holds both, with the coarser body that throws the crew's shadow.
- `src/scene/play.ts`: draws the moment of the round, any moment directly. `drive.ts` (pure: where the car is on its way, dive and lift), `headlights.ts`, `wheels.ts`
  (old and new wheels, hubs, jacks), `crew-plan.ts` (pure: what each crew member does when, from the timetable of the stop; the rear pair is planned like the
  front one and turned over), `crew-walk.ts` (pure: planted steps along a way),
  `crew.ts` (nine figures, their tools, wheels in their hands, hose), `crew-body.ts` (pure: skeleton, and how a pose bends it),
  `crew-shape.ts` (bodies and helmets), `crew-kit.ts` (their clothes, drawn with folds; all badges invented) and `bones.ts` (many moving parts in
  one draw call). `play.shadowsChanged` tells when the shadow map has to be drawn again.
- `src/scene/cleaner.ts`: the player as others see him, for the replay only (not drawn while playing). `cleaner-track.ts` (pure) works
  out from a recording where he, cloth and bottle are at every step, `cleaner-moves.ts` (pure) makes the pose of a moment from it,
  `cleaner-pose.ts` (pure) kneeling, reaching and holding.
- `src/scene/cockpit.ts`: what is behind the glass (dark tub, dashboard, `steering.ts`, seat, cage) and `driver.ts` with
  `driver-helmet.ts`: the strapped-in driver, a node `driver` with the child node `driver-head`. `driver-eye.ts` holds the one
  shared eye position. `cockpit-mesh.ts` has the mesh and baked-shading helpers, `canopy.ts` the canopy surface and the outline
  of its opening, `cut.ts` cuts holes and paint edges into surfaces, `glass.ts` makes the material of the clean windscreen.
- `src/scene/windscreen-material.ts`: draws the dirt grid on the glass, in the same draw call: a small texture of the cells (sent
  only when the grid changed), tiling noise and a shader patch on top of `glass.ts`. The shader draws the
  specks and hair-thin lines inside the 5 mm cells. `createScene` returns the grid as `grid`; whatever is changed there shows in the next frame.
- `src/scene/hands.ts`: the first-person hands, built from pure modules in millimetres: `hand-skeleton.ts` (joint
  angles to bones), `hand-poses.ts` (grip on the bottle, fist round the cloth, flat hand), `hand-skin.ts` (control cage) and `hand-subdivide.ts`
  (smoothing), `hand-glove.ts` (glove, sleeve, contact shading, `GloveTrack` for the trigger pull and the opening hand), `hand-bottle.ts`,
  `hand-cloth.ts` (one cloth in two shapes: bunched and flat), `hand-mesh.ts` (vector and mesh helpers) and `hand-textures.ts` (canvas glove and weave).
  At work: `hand-reach.ts` (hand on the glass, bottle aimed at it), `hand-arm.ts` (bending wrist and sleeve, and the elbow; hand and cloth are drawn a little larger for the GT3 on an upright phone),
  `hand-sheet.ts` (the cloth between fist and exactly the wiped area), `glass-surface.ts` (millimetres on the glass back to
  space) and `mist.ts` (droplets from nozzle to glass, one draw call).
- `src/round/`: the pit stop as pure logic. `round.ts` (phases, jumps, stumble, overrun, record), `phase.ts`
  (what car, crew and sounds are told), `stop-plan.ts` (the timetable of a stop with its
  mishaps, from length and seed: the one source for picture, sound and the player's way), `passing.ts` (how long a jump takes so
  that the front pair can pass), `bends.ts` (the turns at both ends of the lane: ground, walls and the car are planned along a straight lane and laid around them; the exit
  turn has 300 m instead of the real 850 m, so that it is seen from the box) and `way.ts` (the car's way in and out:
  the rear axle runs along a line, heading and steering follow, so that nothing slides). `src/score/`: points (`score.ts`) and the
  radio line (`radio.ts`). `src/ui/`: the hint and the results (`round-ui.ts`) with the picture of the glass
  (`glass-picture.ts`); the time left is not shown, only heard and seen in the box.
- `src/replay/`: the last stop kept as inputs (`recording.ts`), run again on a windscreen of its own (`player.ts`,
  `ahead.ts`), cut into shots (`summary.ts`, `cut.ts`) with cameras that are data (`angles.ts`, checked against the
  real box in `angles.test.ts`). `show.ts` runs it, with a second player ahead for the next cut. All these are pure;
  `stage.ts` puts it into the scene, with the cleaner's figure (`scene/cleaner.ts`).
- `src/tools/`: the tools as pure logic. `glass-hit.ts` (screen point to millimetres on the glass),
  `spray.ts`, `soak.ts`, `wipe.ts` and `tools.ts` (effect on the dirt, stepped with the game, and what the tools
  are doing for look, sound and hands), `controls.ts` (fingers, mouse and keys to tools),
  `reach.ts` (a hand's way between corner and aimed point), `hud-layout.ts`,
  `values.ts` (the tuned numbers) and `scripted-stop.ts` (a scripted player for tests and tuning). The DOM side
  is `src/camera/input.ts` and `hud.ts`.
- `src/audio/`: sound made in code, no files. For the tools: `levels.ts` (pure: what the tools do to loudness and
  pitch) and `engine.ts` (one looped noise buffer through Web Audio filters). `sound.ts` makes and wakes the context
  inside a gesture, sleeps while the game is paused or the sound off, closes it when the page is left (the next gesture
  makes a new one, with the buffers kept from before), and vibrates; `src/main.ts` feeds it after every step. Around them, stepped by `pit.ts` and the same for a live and an
  offline context:
  - pure: `schedule.ts` (seeded events and groups of cars), `pass.ts` (pitch, loudness and side of a passing car),
    `own-car.ts` (our engine from the round's moment), `crew-cues.ts` (what is heard when, from
    `src/round/stop-plan.ts`), `motors.ts` (harmonics of the engines), `stereo.ts`, `samples.ts` (gun, knocks, fuel,
    sample by sample) and `balance.ts` (group levels, ducking, limiter curve);
  - nodes: `background.ts`, `traffic.ts`, `stop-sounds.ts`, `motor-voice.ts` (one engine) and `nodes.ts`.
- `src/dirt/`: the windscreen's dirt as pure logic. `grid.ts` (176 x 106 cells over the glass
  UVs: dust, bugs, rubber, smear, fluid, soak), `generate.ts` (seeded dust, bug marks and rubber specks), `random.ts`,
  `sight-zone.ts` (the driver's two sight zones from `DRIVER_EYE`), `measure.ts` (coverage and quality) and `params.ts`
  (`seed` and `dirt` address parameters).
- `src/camera/`: pure logic (`pose`, `framing`, `jump`, `look`, `bob`, `pointer`, `hand-layout`, `hand-motion` = dip
  on jumps and lag on turns, `swing` = loose ends of the cloth, `stumble`, `lean` = how the player leans over to the hand, `controller` = draws the poses the round asks for, in the car's coordinates) plus `rig.ts` (owns the `PerspectiveCamera`),
  `input.ts` (canvas and key events) and `hud.ts` (the buttons over the hands and hop off).
  The hood view turns with nothing but the lean: the eyes go up to 0.45 m over to where the hand works, turned so that the place
  under the finger keeps its point on the screen; at least 80% of the glass stays in the picture, and reduced motion leaves a fifth.
  The view's distance is computed from the aspect so the glass fills at least 85% of the
  limiting screen dimension (90% targeted), and the field of view is 60 degrees vertical in landscape and 50 degrees horizontal in portrait (`fovFor`).

## Address parameters

- `?seed=7`: a fixed windscreen (whole number up to 4294967295) instead of a new one for every stop.
- `?stop=45`: seconds the crew works, 20 to 120 (without it 30, and 32.5 with the GT3). Invalid values are ignored.
- `?dirt=0.8`: how dirty it is, 0 to 1 (0.6 without it). Invalid values are ignored.
- `?track=spank`: chooses the track (`lons`, `spank`, `neubuerger`, `nightona`, `loosail`); by itself it changes no best.
- `?class=hypercar`: chooses the class of the car, `lmp2` or `hypercar` (`src/cars/list.ts`).
- `?mirror`: in the development server only, the box of the chosen track on the left of the car (scenery roughly mirrored).
- `?hard`: for tests only, the harder dirt that is not offered at present.
- `sounds.html`: every sound of the game on its own, numbered, to listen and compare (`src/sounds-page.ts`).
- `?debug`: frame rate, draw calls, triangles and the state of the sound (`running` when it plays).

## Deployment

Static build with relative asset URLs (`base: './'`), served from `/pitstop-cleaner/` on GitHub Pages.
`.github/workflows/deploy.yml` runs typecheck, tests and build on every push to `main`, then deploys `dist/`.
