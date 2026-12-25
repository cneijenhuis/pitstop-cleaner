# Proposal

## Why

A fifth track, in the Middle East: desert light, a white pit building with far-reaching roofs, and a race that ends in the night. Its model, Lusail, has no 24-hour race but one of about ten hours that starts in the afternoon and is decided under floodlights.

## What Changes

- **Loosail, Qatar** as a fifth track, with the garages on the car's right as on most tracks.
- **A race of its own shape**: five stops from the bright afternoon through sunset, dusk and nightfall into the night, instead of around the clock. The five lights stay clearly different from each other.
- **Hours of the stops** become a property of the track. The four other tracks keep theirs.

## Out of scope

- A longer or shorter race in play: five stops everywhere. Fireworks, sandstorms, weather.
- Quick Stop keeps its dusk. Real names, logos and sponsors.

## Capabilities

### Modified Capabilities
- `tracks`: Loosail and its name; the times of day may differ by track.
- `race`: Stops at the hours of the track.

## Impact

`src/scene/tracks/*`, `src/track/*`, `src/race/course.ts`, `src/scene/time-of-day.ts`, `src/ui/menu.ts`, `src/ui/race-result.ts`. Independent of `class-hypercar` and `class-gt3`.
