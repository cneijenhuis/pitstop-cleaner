# Design

## Hands
- A second cloth shape (bunched in the fist) and a closed pose for the right hand. The change to the flat hand takes about 0.18 s, during the 0.1 s reach and just after it; cleaning never waits for it. On the way back the hand closes while it returns to its corner.
- Blend the finger joints, and morph or swap the cloth where the motion hides it. Interrupting at any point continues from the current shape.
- Hand budget 18,000 triangles (now 13,994), no extra draw call.
- The left index finger pulls the trigger; it returns by its spring.

## Pump
- `Controls` turns presses into squirts: a queue of at most one waiting point besides the running squirt. Points are fixed at the press; neither holding nor dragging adds anything. While spraying is active every new touch on the glass counts, also with another finger still down, so two thumbs can alternate.
- `Tools` plays a squirt over 0.15 s in fixed steps with the total amount independent of the step length. The state for look, hands and sound keeps `action: 'spray'` for just that time, with a visible gap of at least 0.05 s before the next, so that trigger, mist and hiss restart.
- A finger that was wiping when the bottle is taken stops wiping and sprays only with a new tap.
- With the spray active, a tap on the raised bottle where it hides the glass sprays there.
- The raised bottle waits about 0.5 s on the glass before it returns (cloth: 0.18 s).
- Radius (100 to 150 mm) and overlap are tuned with the scripted stop: about 15 squirts cover the glass.

## Sound
- Web Audio, made in code: filtered noise for hiss and rub, a broad gliding filter for the wet swish (a narrow one, meant as a squeak, sounded like whistling to the user). No files, works offline. `src/audio/` maps the state of the tools (action, speed, dryness) to levels in a pure function; a thin layer drives the audio nodes.
- The audio context starts with the first touch or key and is suspended while the page is hidden. The user heard nothing on the iPhone, most likely because of silent mode, so the game sets `navigator.audioSession.type` to `playback` where it exists. That also pauses music from other apps; the sound switch in `game-shell` should give it back.
- Quiet by default: the engine and crew join later (`pitstop-round`).

## Risks
- The sound itself can only be judged by ear, on the user's phone.
- iOS suspends audio after calls or when switching apps: resume on the next touch.

### Limits of the arm (after the user's test of the full stop)
- Reaching 100% was too easy. The cloth is limited to 0.8 m/s and the pump to two squirts per second. In a simulation one round over the whole glass now takes about 12 instead of 4 seconds, but still cleans about 98%: if it stays too easy, the next step is dirt that needs several sprays and passes.
- The limit is in `Tools`, so that dirt, hand and sound all follow the cloth and not the finger.
