## 1. Project setup
- [x] 1.1 `package.json`, `tsconfig.json` (strict), `vite.config.ts` with `base: './'`, `three` dependency, scripts `dev`, `build`, `typecheck`, `test`, `preview`. Verify: `npm run build` and `npm run typecheck` succeed.
- [x] 1.2 `.gitignore`, README (what it is, how to run, how it deploys), CLAUDE.md working notes. Verify: files present.

## 2. App shell
- [x] 2.1 `index.html` with viewport meta (`viewport-fit=cover`, no scaling), root canvas and overlay layer, CSS for no scroll/selection/callout/zoom and safe-area padding. Verify: Playwright at 390×844 and 844×390 shows a full-viewport canvas with no scroll.
- [x] 2.2 Renderer setup with DPR cap and resize handling. Verify: unit test of the sizing function; Playwright resize keeps canvas size equal to viewport.

## 3. Game loop
- [x] 3.1 Fixed-step loop class with injectable clock. Verify: Vitest covers 33 ms frames, 1 s stall, pause/resume without time jump.
- [x] 3.2 Placeholder lit, rotating cube driven by the loop; `?debug` FPS readout. Verify: screenshot shows the cube; readout only with `?debug`.

## 4. Deployment
- [x] 4.1 `.github/workflows/deploy.yml`: install, typecheck, test, build, deploy to Pages on push to `main`. Verify: build served from `/pitstop-cleaner/` in a local static server loads without 404s.
