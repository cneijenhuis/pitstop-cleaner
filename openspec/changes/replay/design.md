# Design

## Decisions

- **Recording inputs, not pictures.** A round is a pure function of settings, seed and inputs. Per fixed step the squirts and strokes on the glass, the tool and the player's stance are kept. The replay runs the same cleaning rules on a copy of the starting dirt, so that the glass gets clean before the viewer's eyes; at a cut the steps in between are worked off quickly without being drawn. The results' windscreen is put back at the end.
- **Behind the results by itself** (the user's idea): everybody sees it, and nobody is held up, since the buttons are there from the start. The first cut happens when the car has driven off, behind a short dark flash as between stops. The results stay readable: the card keeps its dark ground.
- **Loop**: each run is cut anew from the same recording, with other angles.
- **Cut** is a pure function of recording and a random seed: list of shots with start, length and angle. Fixed parts first (arrival, jump, hop off, departure), then the liveliest parts of the middle.
- **Angles** are data: place, target, lens for either format, slow move, moments and subject they suit. An angle whose subject is hidden at the chosen moment is left out before choosing. The view through the windscreen from inside shows the cloth coming towards the camera and is preferred once per replay.
- **Where the cameras look** is taken from the figure itself: the cleaner is posed for the moment (helmet, chest, palms, cloth), and a gun mechanic's place from his timetable. What goes wrong at a wheel and a raised hand are moments of the summary; the cut prefers a shot of the pair concerned.
- **Making a replay** takes two steps after the car has left: first all the cleaner's moves (tens of milliseconds, not split up), then the cut.
- **Cleaner**: built and moved like the crew (same bones and material). Hands are led by the recorded cloth and bottle, the rest of the body follows with a limit on speed, looking a little ahead in the recording so that the hand is there in time.
- **Backs of the surroundings** are a second mesh, shown only in a replay: the faces the surroundings leave out, kept as a second list over the same corners when the box is built. So nothing has to be made later, and it uses the same material, whose shader is there already.
- **Inside the car** there is less than 25 cm of room: the camera behind the windscreen keeps at least 15 cm (the near plane is at 10 cm).
- **Looks**: thin dark bars at top and bottom in portrait, label "Replay", no red.

## Risks

- The body has to look right for every way of playing, also hectic ones: the most work is here.
- The first replay after opening the game may start a moment later than the others.
- Battery: the scene goes on being drawn at full rate behind the results; it is now, too.
- Frame rate: one more figure and more backs; far less is on the glass side (no hands of the player).
- Angles from the lane side look into the garages, which were built to be seen from one place only.
