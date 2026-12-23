# Design

## Context
`project-foundation` left a placeholder cube in `src/scene.ts`, a fixed-step loop (`update(dt)`, `render(alpha)`) and DOM-free sizing. This change replaces the cube with the pit box. Later changes paint dirt on the windscreen (`windscreen-dirt`), use dragging on the hood for tools (`spray-and-wipe`) and drive the poses from a round state machine (`pitstop-round`).

## Goals / Non-Goals
- Goals: readable pit stop scene on a phone, a windscreen ready for a dirt texture, the two camera poses and the jump, hands, performance budget.
- Non-goals: car arriving or leaving, crew animation, dirt, tools, sound, other times of day.

## Decisions

### Units and layout
Metres, y up. The car points along -z with its nose at the camera's side of the box; the pit wall is on +x, the garage on -x. Car 4.75 m long, 1.9 m wide, 1.1 m high above ground with a 3.0 m wheelbase; windscreen about 0.75 m wide at the base, 0.58 m at the roof and 0.53 m along the glass, raked 30 degrees above horizontal.

### Car geometry
- Body lofted from smooth cross-sections (`loft.ts`), merged per material into 4 meshes and about 29k triangles.
- Proportions follow photos of real LMP2 cars (Oreca 07, Ligier JS P217, Dallara P217), compared through cameras fitted to the photos and reviewed in five rounds. The first two versions looked wrong mainly because the cockpit sat too far back (screen base at 34% of the length instead of about 26%) and the hood was too low (it must reach fender height, about 0.67 m, at the screen). The car stays a generic blend: no maker's exact nose or headlights, no logos.
- Windscreen: its own `BufferGeometry` built as a grid over a patch of a cone, which unrolls flat, so UVs keep an even texel size on a tapered glass. The glass covers about 71% of the UV square; `isOnGlass(u, v)` masks the rest for the dirt grid. Alternative (stretching each row to u 0..1) rejected: it limits the taper to 15% and made the cockpit too wide. Its material starts as a slightly tinted, glossy `MeshStandardMaterial` (roughness about 0.05, metalness 0, environment map from a tiny generated `PMREM` of the sky so it reflects).
- Livery: a `CanvasTexture` drawn at startup (two colour bands and the race number in a circle). Colours: deep teal and warm yellow on dark grey; no red. Alternatives (contact sheet of liveries) deferred: the user can ask for options later.

### Surroundings
Ground plane with lane markings from one generated `CanvasTexture`; pit wall and garage front as merged boxes; floodlights as emissive boxes plus one `SpotLight` (the only shadow caster, 1024 map) and one or two non-shadow point lights; crew as merged capsule/box silhouettes in a flat dark material, with fuel rig and wheel guns as simple shapes.

### Time of day
`src/scene/time-of-day.ts`: pure `lightingFor(t: number)` (t in hours, 0–24) returning plain numbers/hex colours. Dusk = 20.5. A `applyLighting(params, rig)` adapter sets the Three.js lights. Only dusk is used now.

### Camera rig (`src/camera/`)
- Pure parts, unit tested: `pose.ts` (pose positions and directions), `framing.ts` (given aspect, vertical FOV and the windscreen's bounding points, compute the hood camera distance along the view axis so the glass fills ≥85% of the limiting dimension), `jump.ts` (position on a parabolic arc and eased direction for progress 0..1), `look.ts` (yaw/pitch from drag deltas with clamping), `bob.ts`.
- `rig.ts` owns the `PerspectiveCamera` and applies the pure results each frame; the jump runs on the fixed-step `update`, interpolated in `render`.
- FOV 60 degrees vertical in landscape. In portrait the camera keeps a 50 degree horizontal FOV (the vertical FOV widens accordingly), so on the hood it stays crouched instead of rising above the car. Chosen by the user from a contact sheet of 30 (camera 2.8 m up), 50, 60 and 70 degrees horizontal.
- Hands are a separate overlay scene with its own fixed camera (same FOV), drawn after a depth clear so they never clip into the world. Placed by a function of aspect and FOV so they stay in the corners.
- Hand model: a skeleton with joint angles drives one closed glove skin (`hand-*.ts`), mirrored for the right hand, so later changes can animate it. `setTrigger(0..1)` plays a precomputed track without per-frame allocations; `setPose` allocates and is not for every frame. `nozzle()` gives the spray origin; the cloth is its own node. Budget: 14k triangles (6 left) and 6 draw calls.
- The hands dip at take-off and landing and lag slightly behind a turn (`hand-motion.ts`, pure, fixed steps with interpolation).
- Known limit: the cloth shows slits between its layers from the little-finger side. Not visible while the hand is fixed to the camera; revisit when wiping tilts it.
- On the hood the camera is about 0.75 m from the glass centre in portrait and 0.55 m in landscape; the framing solver moves it with the glass size.
- The `?debug` readout shows fps, draw calls (all passes) and triangles.

### Input for now
A small `pointer.ts` distinguishes tap (moved < 10 px, < 300 ms) from drag. Tap or Space toggles the pose; drag turns the view only in the standing pose. `pitstop-round` will replace the toggle.

## Risks / Trade-offs
- Procedural car may look toy-like → keep proportions right and use the livery and reflections to carry it; refine later.
- Reflections on mobile: a small PMREM env map is cheap; no real-time reflection probes.
- Shadow map cost on phones: one 1024 spot shadow only; can be turned off if frame rate suffers.
