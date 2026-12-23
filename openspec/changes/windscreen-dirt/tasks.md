# Tasks

## 1. Dirt model
- [x] 1.1 `src/dirt/grid.ts`: fields, glass mask, clamping, version counter. Verify: Vitest for cells off the visible glass (none under the seal from the hood pose), limits, cell size at most 6 mm.
- [x] 1.2 `src/dirt/sight-zone.ts` and `src/dirt/measure.ts`. Verify: Vitest for zone share 20 to 35%, triple weight, coverage 0 and 1, fluid ignored, smears lower quality only, clean start.

## 2. Generator
- [x] 2.1 `src/dirt/random.ts` and `src/dirt/generate.ts` with dust, bugs and rubber film. Verify: Vitest for determinism (including a stored checksum for one seed), all types present, bug distribution, monotonic dirtiness, 50 seeds within 15%.
- [x] 2.2 `src/dirt/params.ts`. Verify: Vitest for valid, missing and invalid `seed` and `dirt`.

## 3. Rendering
- [x] 3.1 `src/scene/windscreen-material.ts`: grid texture, shader extension, noise. Verify: Vitest that the replaced shader chunks exist and that nothing uploads without a change; screenshot with one marked cell at the lower left.
- [x] 3.2 Three looks for the dirt in one contact sheet (hood pose at 390×844 and 844×390, standing pose, labelled A to C). The user picked C, with smaller bug marks and without the dark stripes.
- [ ] 3.4 Rework bugs and rubber after the photos, on look C; remove looks A and B. Verify: Vitest for sizes and counts, before/after sheet, approved by the user.
- [x] 3.3 Wire into `scene.ts`. Verify: screenshots from both poses at 390×844, 844×390 and 1280×800, one with an emptied patch; draw calls equal to a clean windscreen.

## 4. Budget and docs
- [x] 4.1 Measure a full-grid change with upload and measurements. Verify: under 2 ms in Node or Chromium, reported with the machine it ran on.
- [x] 4.2 README structure, tests and address parameters. Verify: `npm run typecheck && npm test && npm run build`, `openspec validate windscreen-dirt --strict`.
