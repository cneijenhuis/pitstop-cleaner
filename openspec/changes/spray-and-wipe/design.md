# Design

## Context

The dirt grid, its look and the hands exist; nothing changes the grid yet. The hood view is fixed, so a screen point maps to one point on the glass. The glass is about 88 cm wide and fills about 370 of 390 points in portrait: a 20 cm cloth is about 84 points wide, larger than a fingertip, so the player sees its edges beside the finger.

## Decisions

### Controls
- The hands are the buttons. No extra HUD in the way, and the thumbs rest where the hands are. Alternative (two drawn buttons) rejected: they would cover the hands on a phone. The buttons are transparent DOM buttons over the hands, so they are reachable for assistive technology; the active hand is held higher and lit, the other lowered.
- Holding the bottle gives a two-thumb style without switching. One tool at a time; the bottle wins while held.
- A tap on the glass can no longer mean "jump off": a small dab would throw the player off the car. Hence the hop-off button at the top edge beside the glass, inside the safe area, and the E key. `pitstop-round` keeps both.

### Tools (`src/tools/`, pure)
- Screen point to glass: a ray from the hood camera onto the cone (`windscreen.ts`), solved directly, giving millimetres on the unrolled glass. Tools work in those millimetres.
- New field `soak` (0 to 1, where 1 is 2.5 s on fully wet glass). It grows with fluid x time and is cleared when the fluid is wiped away. A type is loosened by `min(1, soak / need)`, with need 0.12 for dust and smears, 0.4 for rubber, 1 for bugs.
- Spray: radius 85 mm, soft edge, full in the middle after 0.4 s.
- Wipe: the cloth is a rounded rectangle, 200 x 140 mm, long side across the stroke. A cell's removal grows with the length of the path that passes over it, as `1 - (1 - rate)^(length / 140 mm)`, so that events, frame rate and speed do not matter. Loosened dirt: rate 0.97. Dry dirt: dust 0.35, rubber 0.25, bugs 0.1. Smear added in proportion to the dry dirt met. A press that does not move cleans like 40 mm of path, so that a dab counts. Start values, tuned against the scripted stops.
- Smears clean like dust: wet them and wipe. The mistake costs time, not the round.

### Look
- Fluid and soak go into a second small texture (two channels) in the same shader: droplets from the existing noise, wet sheen, darker dust; soaked bugs and rubber fade and blur. No extra draw call. Uploaded only when changed.
- Mist: one small particle mesh, one draw call, only while spraying. It belongs to the bottle, not the fluid on the glass.

### Hands
- Second cloth shape (bunched in the fist) and a second pose for the right hand, blended over 0.18 s; both are built once and mixed by morphing or by swapping at the moment the motion hides it. The hand budget rises from 14,000 to 18,000 triangles (scene now 66,000).
- Wiping: the hand sits on the glass, oriented to its normal, the forearm towards the lower right. Hands are drawn in their own pass on top of the scene, so nothing clips, but the pose must look plausible.
- First a simple version (the current hand follows the stroke), so that the feel can be tested on the phone before the modelling work.

### Sound
- Web Audio, made in code: filtered noise for hiss and rub, a gliding filtered tone for the squeak. No files to load, so it works offline. The iPhone's silent switch mutes it; that is accepted.

## Risks

- The finger hides the spot being cleaned on a phone. The cloth is wider than a fingertip; if that is not enough, the tool gets a small offset above the finger. Decide after a phone test.
- Whole glass wet and soaking changes many cells per frame: only wet cells are visited, soak stops at 1.
- Feel, sound and vibration can only be judged on the user's iPhone.
