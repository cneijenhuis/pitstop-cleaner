# Tasks

## 1. Tool logic
- [ ] 1.1 Field `soak` in `src/dirt/grid.ts`. Verify: Vitest that measurements ignore it and limits hold.
- [ ] 1.2 `src/tools/`: screen point to glass, spray, soaking, wipe, smears. Verify: Vitest for every scenario of `cleaning-tools` that needs no input, including frame-rate independence and gaps.
- [ ] 1.3 Tune against the scripted good and careless stop. Verify: Vitest for both; report the numbers.

## 2. Controls
- [ ] 2.1 Tool state and input mapping (pure state, thin DOM layer): touch with one and two fingers, mouse, Space. Verify: Vitest for the state; Playwright for touch and mouse.
- [ ] 2.2 Hop-off button and E key; a tap on the hood no longer jumps. Verify: Vitest, Playwright, screenshots at 390x844, 844x390 and 1280x800.

## 3. First playable version
- [ ] 3.1 Look of fluid, soaking and smears. Verify: contact sheet dry, wet, soaking, wiped, smeared; cost under 3 ms per frame.
- [ ] 3.2 Existing hands follow the tools; mist. Verify: frames of a spray and a wipe in all three sizes.
- [ ] 3.3 Phone test by the user: feel, soaking times, finger hiding the spot.

## 4. Hands and sound
- [ ] 4.1 Bunched cloth, closed grip, flat wiping hand and the change between them. Verify: review rounds against photos; Vitest for the budget of 18,000 triangles.
- [ ] 4.2 Bottle hand aims and squeezes the trigger. Verify: frames of a spray stroke.
- [ ] 4.3 Sounds and vibration. Verify: Vitest for starting and stopping with a fake audio context; the user judges the sound.

## 5. Docs
- [ ] 5.1 README controls and structure. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate spray-and-wipe --strict`.
