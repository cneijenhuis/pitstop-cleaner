# Design

## Context
New, empty repository. Same working style as sudoku-vibes (Vite, TypeScript, Vitest, plain DOM, GitHub Pages), but this is a 3D game, so it needs a WebGL engine.

## Decisions

### Three.js as the only runtime dependency
- **Chosen:** `three` (tree-shaken imports, no addons beyond what we use).
- **Alternatives:** raw WebGL2 (far more code for lights, materials, raycasting); Babylon.js (heavier bundle, more than we need); PlayCanvas (editor-centric).
- **Why:** mature, small enough when tree-shaken, good mobile support, raycasting and custom shaders built in.

### Fixed-step loop with accumulator
- `requestAnimationFrame` drives frames; an accumulator runs `update(1/60)` up to 5 times per frame, then `render(alpha)`.
- The loop is a small class with injected `now()`, `update`, `render`, so it is unit tested without a browser.
- `visibilitychange` stops the loop and resets the accumulator on resume.

### Viewport sizing
- Size from `visualViewport` when available, else `innerWidth/innerHeight`; `ResizeObserver` on the root plus `orientationchange` as a fallback.
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`.
- CSS: `touch-action: none` on the canvas, `user-select: none`, `-webkit-touch-callout: none`, `overscroll-behavior: none`, viewport meta with `viewport-fit=cover` and no user scaling; overlay padded with `env(safe-area-inset-*)`.

### Sub-path
- `base: './'` in `vite.config.ts`; workflow copied from sudoku-vibes (`actions/deploy-pages`) with test and typecheck steps.

## Risks
- iOS home-screen mode viewport quirks (seen in sudoku-vibes): handled in `game-shell`; this change only needs a canvas that follows the reported viewport.
- Bundle size: Three.js is ~150 kB gzipped when tree-shaken; acceptable, checked in the build output.
