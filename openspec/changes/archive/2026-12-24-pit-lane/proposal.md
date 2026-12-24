# Proposal

## Why

The surroundings are a generic pit lane. The user wants to feel at Le Mans: its pit lane, seen from the box, has a clear order of layers that everybody who watches the race knows. In ours the garages are also on the wrong side: seen in the driving direction they have to be on the right, so for the player facing the car on the left.

## What Changes

- **Sides swapped**: garages on the car's right, pit wall and main straight on its left. Fuel rig, fuel port, fuel man, wheels lying ready, view limits and the direction of the sounds move with them.
- **Modelled on the pit lane of Le Mans** from photographs. From the garage to the far side:
  - dark open garages with team panels, number boards above, the glazed gallery over them, and the grandstand with its large sloping roof lit warm from below;
  - steel trusses over the working area with lamps, booms and hanging hoses;
  - light, worn concrete with painted box marks, then the wide yellow and blue band, then the dark asphalt of the lane with its double dashed white lines;
  - the pit wall with the teams' stands and fence, the main straight, and the open grandstands with people on the other side;
  - the row of neighbouring boxes with their own rigs, people and tyres, getting smaller into the distance.
- Dusk stays: deep blue sky with a warm horizon, the working area bright as day under the lamps.

## Out of scope

- The look of the crew (own change after this one).
- Seeing the passing cars on the main straight, other times of day.

## Capabilities

### Modified Capabilities
- `pitstop-scene`: Surroundings and their sides.
- `pit-sounds`: Sides.

## Impact

`src/scene/pit.ts` and new modules beside it, `textures.ts`, `car.ts` (fuel port), `crew-plan.ts`, `lighting.ts`, `src/audio/stereo.ts` and places of sounds. No model files, no photographs in the repository or the build, no real names or logos.
