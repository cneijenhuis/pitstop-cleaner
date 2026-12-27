# Design

- **Aim first, then lean**: the finger gives the place on the glass. The lean is worked out so that this place keeps its point on the screen (turn or shift the view after moving the eyes), otherwise a resting finger would wipe by itself.
- **Pure and slow**: position of the lean from the smoothed place of the hand, a critically damped spring, with a limit on way, speed and acceleration. Squirts pull less than wiping. No lean before landing and after hopping off.
- **Size**: chosen by looking, about 0.15 to 0.35 m; more on the GT3 than on the low prototypes. Watch for sickness: no roll above a few degrees.
- **Arm**: with the lean the enlarged hand of the GT3 on an upright phone (`FAR_GLASS`) may go back towards its real size, and the elbow bends. Landscape too.
- **Replay** records nothing new if the lean follows from the strokes alone; the same function serves player and figure.

## Risks

- Hitting a place while the view moves: spraying in quick taps must not miss.
- Reduced motion: a fifth of the lean.
