# Pitstop Cleaner – working notes

Stack, theme and product constraints are in `openspec/config.yaml`; behaviour is in `openspec/specs/`.
This file only holds how we work and what is easy to get wrong.

## Workflow
- A behaviour change is an OpenSpec change (proposal/specs/design/tasks, `openspec validate --strict`),
  archived after merge. Tiny styling or debugging tweaks may go direct, but then update the main spec and
  README if documented behaviour changed.
- Delegated flow: I write the change, a Sonnet subagent implements it, a separate Sonnet subagent reviews
  it. REQUEST_CHANGES goes back to the same implementer; larger fixes get a fresh re-review.
- Never commit a running subagent's work in progress.
- Dev branch `claude/jolly-fermat-mpei43`. Shipping = push it and also
  `git push origin claude/jolly-fermat-mpei43:main` (GitHub Pages deploys `main` via Actions). Always ship a
  checked, testable version without asking first: the user can only test on the live site. No PRs unless asked. The user owns repo and environment settings (Pages, branch rules).

## OpenSpec traps
- MODIFIED must repeat the whole requirement including every existing scenario. Keep requirement text
  under 500 characters or `--strict` fails.
- A renamed requirement needs RENAMED plus MODIFIED. Deltas cannot change `## Purpose`.

## Browser testing
- Chromium and Playwright are pre-installed; never run `playwright install`. For WebGL in headless
  Chromium pass `--use-gl=swiftshader` (or `--enable-unsafe-swiftshader`). Serve `dist/` under the
  `/pitstop-cleaner/` sub-path to catch 404s. Keep throwaway scripts out of the repo.

## Facts
- Logic (loop, sizing, later dirt/scoring) stays DOM- and WebGL-free and is unit tested with injected
  clocks and inputs. Import Three.js with named imports so it tree-shakes.
- Only runtime dependency: `three`. Dev: Vite, TypeScript, Vitest.
- The user tests on an iPhone (iOS 18.5, installed PWA), not in a desktop browser. Chromium emulation
  cannot show real iOS Safari, notch or vibration behaviour; say what was not verified.
- The built site has a service worker (`src/pwa/sw-source.ts`, cache first, only our own `pitstop-cleaner-*`
  caches). It takes over on the menu's button or after the app is closed; say so when shipping. Test an update twice
  in a row before shipping a change to it. The icons in `public/icons/` are placeholders until the user's come.
- iOS home-screen mode reports a viewport shorter than the screen: `src/pwa/standalone.ts` sets `--canvas-h`. Keep
  its decision the same in both states, or it flickers. Taps may not arrive below that viewport: anything to
  press keeps `--below` from the bottom (src/style.css).
- iOS leaves an audio context dead after the browser or app was left, whatever `resume()` says. `src/audio/sound.ts`
  closes it when the page is hidden and makes a new one in the next gesture (confirmed on the user's iPhone).
- WebKit silences an audio node for good when its `channelCount`/`channelCountMode` change while it plays; Chromium does
  not show it. Never rewire a playing graph: build every way at the start and change gains. Check sound changes in
  WebKitGTK too (apt `gir1.2-webkit2-4.1`, `/usr/bin/python3.12`, xvfb, a pulseaudio null sink).

## Preferences
- Red is only for errors (never a fill elsewhere; the one exception is the arrow of the car controller's board). Short answers. When a sensible default exists, state
  the assumption instead of asking.
- No timer, gauge or meter on the screen while playing: time and result are told by the pit itself, the numbers
  come at the end.
- For creative choices (designs, looks) produce options in one contact sheet, then ask for a letter.
