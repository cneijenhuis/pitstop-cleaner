# Pitstop Cleaner

Mobile-first 3D game in TypeScript (Vite, Three.js): you are the windscreen cleaner in an endurance-race
pit stop. Jump on the car's nose, spray, wipe, and get off before the car leaves. Behaviour is specified
in `openspec/specs/` (active proposals in `openspec/changes/`).

## Run

```
npm install
npm run dev        # dev server
npm test           # Vitest (loop, sizing, fps meter)
npm run typecheck
npm run build      # static site in dist/
```

Open the page with `?debug` to show an FPS readout in the top-left corner of the overlay.

## Structure

- `index.html`: a full-viewport `<canvas id="game">` and a DOM `<div id="overlay">` above it for HUD and
  menus. The overlay is padded by the safe-area insets; its children receive pointer input.
- `src/main.ts`: wires canvas, resize handling, loop and the `?debug` readout. Pauses while the page is hidden.
- `src/engine/loop.ts`: fixed-step loop (1/60 s, at most 5 steps per frame, backlog dropped after a stall),
  with an injected clock so it is unit tested. `sizing.ts` (viewport and pixel ratio, capped at 2) and
  `fps.ts` are DOM-free as well.
- `src/scene.ts`: Three.js renderer and the placeholder lit cube (named imports only, so it tree-shakes).

## Deployment

Static build with relative asset URLs (`base: './'`), served from `/pitstop-cleaner/` on GitHub Pages.
`.github/workflows/deploy.yml` runs typecheck, tests and build on every push to `main`, then deploys `dist/`.
