# Design

## Hands
- A second cloth shape (bunched in the fist) and a closed pose for the right hand. The change to the flat hand takes about 0.18 s, during the 0.1 s reach and just after it; cleaning never waits for it. On the way back the hand closes while it returns to its corner.
- Blend the finger joints, and morph or swap the cloth where the motion hides it. Interrupting at any point continues from the current shape.
- Hand budget 18,000 triangles (now 13,994), no extra draw call.
- The left index finger pulls the trigger; it returns by its spring.

## Sound
- Web Audio, made in code: filtered noise for hiss and rub, a gliding resonant filter for the squeak. No files, works offline. `src/audio/` maps the state of the tools (action, speed, dryness) to levels in a pure function; a thin layer drives the audio nodes.
- The audio context starts with the first touch or key and is suspended while the page is hidden. The user heard nothing on the iPhone, most likely because of silent mode, so the game sets `navigator.audioSession.type` to `playback` where it exists. That also pauses music from other apps; the sound switch in `game-shell` should give it back.
- Quiet by default: the engine and crew join later (`pitstop-round`).

## Risks
- The sound itself can only be judged by ear, on the user's phone.
- iOS suspends audio after calls or when switching apps: resume on the next touch.
