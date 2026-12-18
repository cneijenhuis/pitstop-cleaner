## 1. Pure camera and lighting logic
- [x] 1.1 `src/scene/time-of-day.ts` with `lightingFor(t)` and the dusk preset. Verify: Vitest checks determinism and that dusk floodlight strength exceeds sun strength.
- [x] 1.2 `src/camera/` pure modules: poses, framing, jump arc, look clamping, bob, tap-vs-drag classification. Verify: Vitest covers 60/25 degree clamps, jump duration 0.5–0.8 s and arc above both poses, framing ≥85% at aspects 390/844 and 844/390, bob ≤1.5 cm, 10 px drag threshold.

## 2. Car and windscreen
- [ ] 2.1 Procedural car with merged meshes and a canvas livery (no red). Verify: screenshot from the standing pose shows a recognisable closed-cockpit race car.
- [ ] 2.2 Windscreen mesh with arc-length UVs and a reflective material. Verify: Vitest on the geometry builder checks UV range, orientation and texel-size variation ≤15%; screenshot from the hood pose with a checker texture temporarily applied in a scratch script shows an undistorted grid.

## 3. Pit box and lighting
- [ ] 3.1 Ground with box markings, pit wall, garage front, floodlights, crew silhouettes with fuel rig and wheel guns. Verify: screenshots looking left, ahead and right from the standing pose.
- [ ] 3.2 Lighting rig driven by `lightingFor` (dusk), one shadow-casting spot light, sky env map. Verify: hood-pose screenshot shows a reflection highlight on the glass.

## 4. Camera rig, hands and input
- [ ] 4.1 Rig applying poses, jump, look-around (standing only) and bob; tap/click/Space toggles poses. Verify: Playwright taps and screenshots mid-jump and after landing; drag in hood pose leaves the view unchanged.
- [ ] 4.2 First-person hands with bottle and cloth. Verify: hood-pose screenshots at 390×844 and 844×390 show both hands in the lower corners covering ≤20% of the glass.

## 5. Budget and docs
- [ ] 5.1 Remove the placeholder cube. Verify: `renderer.info.render.calls` < 100 in both poses (read from a scratch Playwright script), `?debug` readout also shows draw calls.
- [ ] 5.2 README structure section updated. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate pitstop-scene --strict`.
