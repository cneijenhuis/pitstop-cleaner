# Design

## Decisions

- **Recording inputs, not pictures.** A round is a pure function of settings, seed and inputs. Per fixed step the squirts and strokes on the glass, the tool and the player's stance are kept. The replay runs the same cleaning rules on a copy of the starting dirt, so that the glass gets clean before the viewer's eyes; at a cut the steps in between are worked off quickly without being drawn. The results' windscreen is put back at the end.
- **Button instead of an automatic replay**: whoever wants to play again at once is not held up.
- **Cut** is a pure function of recording and a random seed: list of shots with start, length and angle. Fixed parts first (arrival, jump, hop off, departure), then the liveliest parts of the middle.
- **Angles** are data: place, target, lens for either format, slow move, moments and subject they suit. An angle whose subject is hidden at the chosen moment is left out before choosing. The view through the windscreen from inside shows the cloth coming towards the camera and is preferred once per replay.
- **Cleaner**: built and moved like the crew (same bones and material). Hands are led by the recorded cloth and bottle, the rest of the body follows with a limit on speed, looking a little ahead in the recording so that the hand is there in time.
- **Backs of the surroundings** are a second mesh, made on demand and shown only in a replay.
- **Looks**: thin dark bars at top and bottom in portrait, label "Replay", no red.

## Risks

- The body has to look right for every way of playing, also hectic ones: the most work is here.
- Frame rate: one more figure and more backs; far less is on the glass side (no hands of the player).
- Angles from the lane side look into the garages, which were built to be seen from one place only.
