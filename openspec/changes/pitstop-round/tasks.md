# Tasks

## 1. Round
- [ ] 1.1 `src/round/`: state machine, settings, record, `stop` parameter. Verify: Vitest for every scenario of `pitstop-round` that needs no picture.
- [ ] 1.2 Connect camera, input, tools and a fresh windscreen per round. Verify: Vitest; Playwright through a full round with a short stop, twice in a row, by touch and by mouse.

## 2. Scene
- [ ] 2.1 New standing pose and stumble. Verify: Vitest for the clearance; screenshots at the three sizes.
- [ ] 2.2 Car arrives and leaves: wheels, shadow, dive. Verify: frame strips; Vitest for the final position; draw calls and frame cost.
- [ ] 2.3 Crew waits, works and steps back; hose. Verify: frame strips from both poses; no figure in the car's path.

## 3. Gauge, card, sound
- [ ] 3.1 Gauge, last five seconds, overrun counter, end card. Verify: screenshots at the three sizes, nothing over the windscreen.
- [ ] 3.2 Engine, air guns, fuel, beeps. Verify: Vitest with a fake context; rendered samples.

## 4. Test and docs
- [ ] 4.1 Phone test by the user: length, stumble, soaking, frame rate.
- [ ] 4.2 README. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate pitstop-round --strict`.
