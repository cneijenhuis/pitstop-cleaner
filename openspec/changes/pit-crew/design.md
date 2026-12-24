# Design

## Decisions

- **Reference first**: the brief from the user's photographs (outside the repository) holds proportions, kit, colours and joint angles for each job.
- **Process**: building and review in rounds against the photographs, until 8.5 out of 10 or two rounds without gain.
- **Bodies**: one mesh per person with skinned or per-segment blended joints, extra rings at knees and elbows, folds in the shape and in vertex colours, rough material. One shared material and shared geometry variants, so that draw calls stay low.
- **Colours**: suit #16474d, yoke #0f2226, teal panel #1fa6a8, yellow #f0b020, black lower legs, gloves and shoes; they may be lightened for dusk, as long as the figures stay darker than the car.
- **Red armband** of the real car controller becomes orange: red is only for errors.
- **Timing** stays as in `crew-plan.ts`, since the sounds and the player's sense of time hang on it. Poses change, moments do not.
- **Car controller** stands in front of the car on the garage side, never between player and windscreen, and leaves before the car does.

## Risks

- Figures close to the camera take the most triangles: far crews stay simple.
