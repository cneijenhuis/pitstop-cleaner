# Proposal

## Why

To be a game you open again, it needs a start screen, difficulty choice, remembered best scores, a short how-to, and it should install to the home screen and work offline like Sudoku Vibes does.

## What Changes

- **Start menu** over the idle pit-lane scene: play, difficulty (Normal: the stop as it is today; Hard: more bugs, and dirt that needs several passes, in the same 30 seconds), best score per difficulty, and a sound toggle.
- **How to play**: a first-run overlay showing jump, spray, wipe and hop off for the current input type (touch or mouse), dismissable and reachable again from the menu.
- **Pause** with a small button, Escape or P, or when the page was hidden, with resume and back to the menu.
- **Persistence** in `localStorage`: best scores, settings, whether the how-to was seen.
- **Offline PWA** with an offer to load a new version from the menu: web app manifest, app icon supplied by the user, service worker that precaches the build so the game runs without network after the first visit; home-screen mode with the overlay respecting the shorter viewport.

## Out of scope

- Night and changing time of day: they come with the later 24-hour race mode.

## Capabilities

### New Capabilities
- `start-menu`: Menu, difficulty choice, best scores, settings.
- `how-to-play`: First-run and on-demand instructions per input type.
- `pause`: Pausing and resuming a round.
- `game-persistence`: Stored best scores and settings.
- `offline-pwa`: Manifest, icon, service worker and installed-app behaviour.

### Modified Capabilities
- `pitstop-round`: Rounds start from the menu, difficulty sets the round settings, rounds can be paused.

## Impact

`src/ui/menu.ts`, `src/ui/howto.ts`, `src/storage.ts`, `public/manifest.webmanifest`, icons, a service worker build step. Depends on `scoring-and-results`.
