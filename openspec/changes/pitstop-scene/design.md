# Design

## Context
`project-foundation` left a placeholder cube in `src/scene.ts`, a fixed-step loop (`update(dt)`, `render(alpha)`) and DOM-free sizing. This change replaces the cube with the pit box. Later changes paint dirt on the windscreen (`windscreen-dirt`), use dragging on the hood for tools (`spray-and-wipe`) and drive the poses from a round state machine (`pitstop-round`).

## Goals / Non-Goals
- Goals: readable pit stop scene on a phone, a windscreen ready for a dirt texture, the two camera poses and the jump, hands, performance budget.
- Non-goals: car arriving or leaving, crew animation, dirt, tools, sound, other times of day.

## Decisions

### Units and layout
Metres, y up. The car points along -z with its nose at the camera's side of the box; the pit wall is on +x, the garage on -x. Car about 4.7 m long, 2.0 m wide, 1.05 m high; windscreen about 1.3 m wide and 0.75 m along the glass, raked about 60 degrees from vertical.

### Car geometry
- Body from a few `ExtrudeGeometry`/`LatheGeometry` pieces and boxes built from a side profile curve, merged per material (`BufferGeometryUtils.mergeGeometries`) so the car is about 5 meshes: body paint, dark trim, wheels, lights, glass.
- Windscreen: its own `BufferGeometry` built as a grid (24×12 segments) over a cylindrical patch, UVs assigned by arc length in both directions so texel size stays even. Its material starts as a slightly tinted, glossy `MeshStandardMaterial` (roughness about 0.05, metalness 0, environment map from a tiny generated `PMREM` of the sky so it reflects).
- Livery: a `CanvasTexture` drawn at startup (two colour bands and the race number in a circle). Colours: deep teal and warm yellow on dark grey; no red. Alternatives (contact sheet of liveries) deferred: the user can ask for options later.

### Surroundings
Ground plane with lane markings from one generated `CanvasTexture`; pit wall and garage front as merged boxes; floodlights as emissive boxes plus one `SpotLight` (the only shadow caster, 1024 map) and one or two non-shadow point lights; crew as merged capsule/box silhouettes in a flat dark material, with fuel rig and wheel guns as simple shapes.

### Time of day
`src/scene/time-of-day.ts`: pure `lightingFor(t: number)` (t in hours, 0–24) returning plain numbers/hex colours. Dusk = 20.5. A `applyLighting(params, rig)` adapter sets the Three.js lights. Only dusk is used now.

### Camera rig (`src/camera/`)
- Pure parts, unit tested: `pose.ts` (pose positions and directions), `framing.ts` (given aspect, vertical FOV and the windscreen's bounding points, compute the hood camera distance along the view axis so the glass fills ≥85% of the limiting dimension), `jump.ts` (position on a parabolic arc and eased direction for progress 0..1), `look.ts` (yaw/pitch from drag deltas with clamping), `bob.ts`.
- `rig.ts` owns the `PerspectiveCamera` and applies the pure results each frame; the jump runs on the fixed-step `update`, interpolated in `render`.
- FOV 60 degrees vertical in landscape. In portrait the camera keeps a 50 degree horizontal FOV (the vertical FOV widens accordingly), so on the hood it stays crouched about 1.5 m from the glass instead of rising above the car. Chosen by the user from a contact sheet of 30 (camera 2.8 m up), 50, 60 and 70 degrees horizontal.
- Hands are a separate overlay scene with its own fixed camera (same FOV), drawn after a depth clear so they never clip into the world. Built from capsules and simple shapes, placed by a function of aspect and FOV so they stay in the corners.
- On the hood in portrait the camera is about 1.4 to 1.6 m from the glass centre at about y 1.9, above the roof line, leaning over the nose; in landscape it is on the hood about 0.9 m from the glass.
- The `?debug` readout shows fps, draw calls (all passes) and triangles.

### Input for now
A small `pointer.ts` distinguishes tap (moved < 10 px, < 300 ms) from drag. Tap or Space toggles the pose; drag turns the view only in the standing pose. `pitstop-round` will replace the toggle.

## Risks / Trade-offs
- Procedural car may look toy-like → keep proportions right and use the livery and reflections to carry it; refine later.
- Reflections on mobile: a small PMREM env map is cheap; no real-time reflection probes.
- Shadow map cost on phones: one 1024 spot shadow only; can be turned off if frame rate suffers.
