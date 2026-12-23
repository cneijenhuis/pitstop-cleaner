# Tasks

## 1. Tool logic
- [x] 1.1 Field `soak` in `src/dirt/grid.ts`. Verify: Vitest that measurements ignore it and limits hold.
- [x] 1.2 `src/tools/`: screen point to glass, spray, soaking, wipe, smears. Verify: Vitest for every scenario of `cleaning-tools` that needs no input, including frame-rate independence and gaps.
- [x] 1.3 Tune against the scripted good and careless stop. Verify: Vitest for both; report the numbers.

## 2. Controls
- [x] 2.1 Tool state and input mapping (pure state, thin DOM layer): touch with one and two fingers, mouse, Space. Verify: Vitest for the state; Playwright for touch and mouse.
- [x] 2.2 Hop-off button and E key; a tap on the hood no longer jumps. Verify: Vitest, Playwright, screenshots at 390x844, 844x390 and 1280x800.

## 3. First playable version
- [x] 3.1 Look of fluid, soaking and smears. Verify: contact sheet dry, wet, soaking, wiped, smeared; cost under 3 ms per frame.
- [x] 3.2 Existing hands follow the tools; mist. Verify: frames of a spray and a wipe in all three sizes.
- [x] 3.3 Phone test by the user: feel, soaking times, finger hiding the spot.

## 4. Docs
- [x] 4.1 README controls and structure. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate spray-and-wipe --strict`.
