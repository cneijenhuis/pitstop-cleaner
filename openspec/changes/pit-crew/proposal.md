# Proposal

## Why

The crew looks like dolls: limbs are tubes of one thickness with balls as joints, everybody is the same bright teal as the car, and nobody has a belt, folds or real shoes. Beside the new pit lane this stands out. In photographs the crews are dark figures in loose fire suits with a few bright accents, each in a different, unbalanced working pose.

## What Changes

- **Bodies**: tapered limbs in one skin with elbows and knees that bend, loose cloth with folds, belt, cuffs at wrists and ankles, knee pads, long shoes with a light sole line, gloves whose fingers close around the tool.
- **Kit**: dark petrol suits with a darker yoke, slanted stripes and yellow accents, darker than the car; full-face and peaked helmets in dark colours with a wide visor, balaclava; green armbands. The player's own sleeves and gloves match.
- **People differ** in height, build and helmet.
- **Poses** after the photographs: kneeling and deep lunges at the wheels, a round back, a wheel carried against the belly, the long lunge of the person refuelling, and changes of weight while waiting.
- **Roles** as in endurance racing: car controller with a board in front of the car, refueller, one person with a fire extinguisher, people at the wheels, one or two of the team with headsets at the garage.
- The hand that pats the car becomes a real glove.

## Out of scope

- The rule that only two wheel guns may be used and that wheels wait for the fuel: the busy stop around the player stays.
- Timing of the stop and its sounds.

## Capabilities

### Modified Capabilities
- `pitstop-scene`: Look, roles and poses of the crew.

## Impact

`src/scene/crew-body.ts`, `crew.ts`, `crew-plan.ts`, the player's sleeves, far crews in `src/scene/pit/`. No model files. Depends on `pit-lane`.
