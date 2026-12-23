# Tasks

## 1. Hands
- [x] 1.1 Bunched cloth, closed grip, flat wiping hand and the change between them. Verify: review rounds against photos; frames of start, end and interruption; Vitest for the budget.
- [x] 1.2 Trigger finger. Verify: frames of a spray stroke.

## 2. Sound
- [x] 2.1 Pure mapping from tool state to sound levels. Verify: Vitest for wet against dry, speed, start and stop.
- [x] 2.2 Web Audio layer, unlocking, page hidden, vibration. Verify: Vitest with a fake context; Chromium without errors, also without audio support; rendered samples checked for clipping and clicks.

## 3. Docs
- [x] 3.1 README. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate hands-and-sound --strict`.
