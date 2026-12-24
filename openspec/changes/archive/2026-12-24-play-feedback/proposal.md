# Proposal

## Why

Feedback of the user after playing on the phone.

## What Changes

- **No grades**: S to D suggests that S can be reached on Hard. Only the points count.
- **Sound comes back** after the browser or app was left and opened again. Today it stays silent on the iPhone.
- **The bottle is ready** when a stop starts, since every stop starts with spraying.

## Out of scope

- How hard Hard is: the user finds it very tough and asked only for the grades to go.

## Capabilities

### Modified Capabilities
- `scoring`, `results-screen`, `start-menu`, `game-persistence`: No grades.
- `tool-feedback`: Sound after coming back.
- `cleaning-tools`: Bottle active at the start.

## Impact

`src/score/`, `src/ui/`, `src/storage.ts`, `src/audio/sound.ts`, `src/scene.ts`.
