# Design

## Decisions

- **Sound**: pausing inside the game wakes the same audio context without trouble, leaving the browser does not: iOS interrupts the context, and `resume()` then may never settle, or it reads "running" and stays silent. So the context is closed when the page is hidden, and a new one is made inside the first gesture after coming back, with the audio session claimed again. Finished sound buffers are kept and used again, so that this costs little.
- A context that is not running shortly after a gesture is also replaced, at most once per gesture.
- **Points**: the radio line keeps its limits (95 and 85 points). Stored grades of older versions are ignored.
- **Bottle**: chosen when a round starts, not each time the player jumps back on.
