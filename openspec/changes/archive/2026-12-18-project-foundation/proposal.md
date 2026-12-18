# Proposal

## Why

Every later change needs the same base: a TypeScript + Vite project with Three.js, a full-screen WebGL canvas that behaves on phones and desktops, a render loop, tests, and an automatic deploy to GitHub Pages. Doing this first keeps the gameplay changes focused on gameplay.

## What Changes

- Vite + TypeScript project with Vitest; Three.js as the only runtime dependency.
- Mobile app shell: a full-viewport WebGL canvas with a DOM overlay layer for HUD and menus, no page scroll, no pinch or double-tap zoom, no text selection or long-press menu, safe-area insets respected, resizes on rotation without distortion.
- Render loop with a fixed-step game update (logic ticks independent of frame rate), paused while the page is hidden.
- Device-pixel-ratio cap so phones keep their frame rate; a debug FPS readout behind a `?debug` URL flag.
- Placeholder scene (a lit cube) to prove the pipeline end to end.
- GitHub Actions workflow that builds and deploys `main` to GitHub Pages under the repository sub-path.
- README and CLAUDE.md working notes in the same style as sudoku-vibes.

## Capabilities

### New Capabilities
- `app-shell`: Full-screen canvas and overlay, touch behaviour (no zoom, selection or context menu), safe areas, resize and orientation handling.
- `game-loop`: Fixed-step update, render loop, pause when hidden, debug FPS readout.
- `static-deployment`: Build and deploy to GitHub Pages from a sub-path with relative asset URLs.

### Modified Capabilities
None.

## Impact

New repository content: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/`, `.github/workflows/deploy.yml`, README, CLAUDE.md. Adds the `three` runtime dependency. Out of scope: any game content, offline/PWA support (comes with `game-shell`).
