# Tasks

## 1. Hands
- [x] 1.1 Bunched cloth, closed grip, flat wiping hand and the change between them. Verify: review rounds against photos; frames of start, end and interruption; Vitest for the budget.
- [x] 1.2 Trigger finger. Verify: frames of a spray stroke.

## 2. Sound
- [x] 2.1 Pure mapping from tool state to sound levels. Verify: Vitest for wet against dry, speed, start and stop.
- [x] 2.2 Web Audio layer, unlocking, page hidden, vibration. Verify: Vitest with a fake context; Chromium without errors, also without audio support; rendered samples checked for clipping and clicks.

## 3. Pump
- [x] 3.1 One squirt per press in `src/tools/` and the input layer; scripted stops with single squirts. Verify: Vitest for every changed scenario of `cleaning-tools`, frame-rate independence, waiting tap, two thumbs, key repeat.
- [x] 3.2 Trigger, mist, raised bottle and hiss per squirt. Verify: Vitest; frames of four quick taps; Playwright by touch and mouse at the three sizes.
- [x] 3.3 Phone test by the user: tapping, spot size, sound in silent mode.

## 4. Docs
- [x] 4.1 README. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate hands-and-sound --strict`.

## After the user's test of the full stop
- [x] Cloth at most 0.8 m/s, pump at most two squirts per second.
- [x] Phone test: does the lag feel like an arm, and is it harder to reach 100%?
