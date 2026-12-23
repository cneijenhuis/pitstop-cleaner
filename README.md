# Pitstop Cleaner

Mobile-first 3D game in TypeScript (Vite, Three.js): you are the windscreen cleaner in an endurance-race
pit stop. Jump on the car's nose, spray, wipe, and get off before the car leaves. Behaviour is specified
in `openspec/specs/` (active proposals in `openspec/changes/`).

## Run

```
npm install
npm run dev        # dev server
npm test           # Vitest (loop, sizing, fps meter, camera, hands, scene wiring, lighting, windscreen geometry, cockpit and driver, dirt and how it is drawn, stop timetable, sound)
npm run typecheck
npm run build      # static site in dist/
```

Open the page with `?debug` to show an FPS, draw call and triangle readout in the top-left corner of the overlay.

## Controls

Standing: drag (touch or mouse) to look around; tap, click or press Space to jump onto the nose.

On the nose:

- Touch: a finger on the glass uses the active tool (cloth at first). Tap the bottle hand or the cloth hand to
  choose. The cloth wipes for as long as you drag. The bottle has a pump: each tap sprays one squirt, and holding
  or dragging adds nothing. You can also hold the bottle with one thumb and tap with the other hand.
- Mouse: drag with the left button to wipe; each right click or press of Space sprays once at the cursor, also
  in the middle of a wipe.
- Up to five squirts a second; one tap made sooner is kept and sprayed next. About 15 squirts cover the glass.
- "Hop off" (top right) or E jumps back.

Spray first and give the fluid time: dust loosens almost at once, rubber within a second, bugs within 2.5
seconds. Wiping dry takes off only part of the dirt and smears; spray and wipe again to repair it.

You hear it: each squirt hisses briefly, a cloth on wet glass rubs softly with a wet swish now and then, on dry dirt it
scratches. Sound starts with the first touch or key (it asks to play in the iPhone's silent mode too, which
pauses other music); where the browser
can vibrate, which iOS cannot, a tool starts with a short pulse.

The pit lane is heard too: a quiet background of other garages and of the crowd across the main straight, with a
distant air gun, a clank or a cheer now and then, and every 5 to 20 seconds one to five race cars passing on the
straight. Once the round hands its moment to the sound, our own stop is heard with it: the car driving in, the air
jacks, the four wheel guns, the wheels, the fuel, a beep in each of the last five seconds, and the engine firing
for the departure. All of it steps back a little while a tool is used.

## Structure

- `index.html`: a full-viewport `<canvas id="game">` and a DOM `<div id="overlay">` above it for HUD and
  menus. The overlay is padded by the safe-area insets; its children receive pointer input.
- `src/main.ts`: wires canvas, resize handling, loop and the `?debug` readout. Pauses while the page is hidden.
- `src/engine/loop.ts`: fixed-step loop (1/60 s, at most 5 steps per frame, backlog dropped after a stall),
  with an injected clock so it is unit tested. `sizing.ts` (viewport and pixel ratio, capped at 2) and
  `fps.ts` are DOM-free as well.
- `src/scene.ts`: Three.js renderer and the frame: world pass, then a second pass for the first-person hands
  (named imports only, so it tree-shakes). Reports draw calls for the `?debug` readout.
- `src/scene/`: the pit box. `car.ts` (procedural endurance prototype from lofted cross-sections, one
  vertex-coloured detail mesh, lamps, number decals), `windscreen.ts` (pure glass geometry with arc-length
  UVs: u left to right and v bottom to top as seen from the hood), `pit.ts` (ground, pit wall, garage front,
  masts, gantry, crew, fuel rig), `lighting.ts` (light rig, sky dome, PMREM reflection map),
  `time-of-day.ts` (pure `lightingFor(hours)`; only dusk, 20.5 h, is used), `textures.ts` (canvas
  livery and ground markings), `geo.ts` (loft and merge helpers).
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
  At work: `hand-reach.ts` (hand on the glass, bottle aimed at it), `hand-arm.ts` (bending wrist and sleeve),
  `hand-sheet.ts` (the cloth between fist and exactly the wiped area), `glass-surface.ts` (millimetres on the glass back to
  space) and `mist.ts` (droplets from nozzle to glass, one draw call).
- `src/tools/`: the tools as pure logic. `glass-hit.ts` (screen point to millimetres on the glass),
  `spray.ts`, `soak.ts`, `wipe.ts` and `tools.ts` (effect on the dirt, stepped with the game, and what the tools
  are doing for look, sound and hands), `controls.ts` (fingers, mouse and keys to tools),
  `reach.ts` (a hand's way between corner and aimed point), `hud-layout.ts`,
  `values.ts` (the tuned numbers) and `scripted-stop.ts` (a scripted player for tests and tuning). The DOM side
  is `src/camera/input.ts` and `hud.ts`.
- `src/audio/`: sound made in code, no files. For the tools: `levels.ts` (pure: what the tools do to loudness and
  pitch) and `engine.ts` (one looped noise buffer through Web Audio filters). `sound.ts` makes and wakes the context
  inside a gesture, sleeps while the page is hidden, vibrates and holds the master `volume` for the sound switch to
  come; `src/main.ts` feeds it after every step. Around them, stepped by `pit.ts` and the same for a live and an
  offline context:
  - pure: `schedule.ts` (seeded events and groups of cars), `pass.ts` (pitch, loudness and side of a passing car),
    `own-car.ts` (our engine from the round's moment), `crew-cues.ts` (what is heard when, from
    `src/round/stop-plan.ts`), `motors.ts` (harmonics of the engines), `stereo.ts`, `samples.ts` (gun, knocks, fuel,
    beeps, sample by sample) and `balance.ts` (group levels, ducking, limiter curve);
  - nodes: `background.ts`, `traffic.ts`, `stop-sounds.ts`, `motor-voice.ts` (one engine) and `nodes.ts`.
- `src/dirt/`: the windscreen's dirt as pure logic. `grid.ts` (176 x 106 cells over the glass
  UVs: dust, bugs, rubber, smear, fluid, soak), `generate.ts` (seeded dust, bug marks and rubber specks), `random.ts`,
  `sight-zone.ts` (the driver's sight zone from `DRIVER_EYE`), `measure.ts` (coverage and quality) and `params.ts`
  (`seed` and `dirt` address parameters).
- `src/camera/`: pure logic (`pose`, `framing`, `jump`, `look`, `bob`, `pointer`, `hand-layout`, `hand-motion` = dip
  on jumps and lag on turns, `swing` = loose ends of the cloth, `controller` = pose state machine) plus `rig.ts` (owns the `PerspectiveCamera`),
  `input.ts` (canvas and key events) and `hud.ts` (the buttons over the hands and hop off).
  The hood view is fixed; its distance is computed from the aspect so the glass fills at least 85% of the
  limiting screen dimension (90% targeted), and the field of view is 60 degrees vertical in landscape and 50 degrees horizontal in portrait (`fovFor`).

## Address parameters

- `?seed=7`: a fixed windscreen (whole number up to 4294967295) instead of a new one per page load.
- `?dirt=0.8`: how dirty it is, 0 to 1 (0.6 without it). Invalid values are ignored.
- `sounds.html`: every sound of the game on its own, numbered, to listen and compare (`src/sounds-page.ts`).
- `?debug`: frame rate, draw calls, triangles and the state of the sound (`running` when it plays).

## Deployment

Static build with relative asset URLs (`base: './'`), served from `/pitstop-cleaner/` on GitHub Pages.
`.github/workflows/deploy.yml` runs typecheck, tests and build on every push to `main`, then deploys `dist/`.
