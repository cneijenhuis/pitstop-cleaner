# Design

## Context

Everything stands still today: the car is in the box, the crew is one merged mesh, the shadow map is rendered once, and the player stands almost in front of the nose, 1.2 m to the side.

## Decisions

### State machine (`src/round/`, pure)
- `Round` holds the settings, the phase and the clock. Inputs: `start`, `jump`, `hopOff`, `next`. It is stepped with the fixed 1/60 s update, and the camera, tools, car, crew and sounds only read it.
- Times: arriving 4 s, stop 30 s, leaving 3 s, jump 0.65 s. The crew is done exactly at the end of the stop. The hop-off counts until the landing.
- Stumble: the attempt is stored; the jump starts by itself 1 s after the car has stopped. The camera trips forward, dips and recovers. One stumble per arrival.
- Tools work only on the hood; strokes end with the hop-off.

- Shared contract: `src/round/phase.ts` and the timetable of a stop in `src/round/stop-plan.ts` (jacks, wheels, guns, fuel, ignition). Picture and sound follow the same timetable. `carLift` gives the height of the car; camera poses on the hood stay in the car's coordinates and get the lift added at the end, so that aiming needs no change. The round hands out a `RoundMoment`; car and crew derive everything they show from it, as pure functions of phase and time, so that any moment can be drawn directly.

### Player position
- Standing about 2.3 m beside the centre line, level with the nose, looking at the car and up the lane. In portrait the whole car must still be in the picture; checked at the three sizes. The jump arc starts there; its length stays 0.65 s.

### Car and crew
- The car group moves along z with a braking curve and a slight dive of the nose; wheels become their own mesh (one more draw call). The shadow map is rendered only in frames where something with a shadow moves; its cost is measured, and crew motion while the car stands uses at most every second frame.
- Crew: each figure is one part of a single skinned or instanced mesh, or a few small meshes; at most 8 more draw calls in total. Three states per figure (waiting, working, done) with short steps between. Working is a small repeating motion.
- Ready signal: raised arms are outside the steep view from the hood, so in an overrun the fuel man pats the edge of the roof beside the glass. `RoundMoment.off` says since when the player is on the way off, so that he is clear of the lane by the landing. The pats (`patting`, `patHeight`, `lastPat` in `stop-plan.ts`) are shared by picture and sound.
- The change to the next stop, where old wheels and dirt are replaced, lies under a dark layer that fades out in about 0.2 s; it takes no input and is left out with reduced motion.
- The hose is connected only while refuelling; before and after it hangs at the rig.

### No timer, and the card
- First built with a ring that ran empty and counted the overrun; removed after the user's test: a countdown on the screen is not wanted. The time is told by the crew's work, the hose leaving, the car coming down, a beep for each of the last five seconds, the engine and the pat on the car.
- Plain DOM over the canvas, updated at most ten times a second.

### Sound
- Engine, air guns, fuel flow and the beeps of the last five seconds are part of `pit-sounds`, which goes live together with this change.

### Bugs and soaking
- First played as it is (2.5 s). If waiting feels like dead time under the clock, candidates are 1.5 s, or bugs that need a second pass instead of waiting. Decided by the user after a test.

## Risks

- Rendering shadows every frame may cost frame rate on the phone: fallback is a simple blob shadow under the moving car.
- 30 seconds may be too long or too short; `?stop=` allows trying without a new version.
