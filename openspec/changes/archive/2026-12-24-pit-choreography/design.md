# Design

## Decisions

- **Way of the car**: one pure function of time gives place, heading and steering angle, for the way in and the way out. The rear axle follows the front one, as in a real car, so that nothing slides. Before and after the box it is in the driving lane; at the mark position and heading are exact.
- **Room**: whatever stands in the swept area of the car moves: waiting mechanics, wheels, hoses, neighbours' things. People may wait nearer to the garages and step to the lane side once the car stands, as real crews do.
- **Player**: garage side, near the front tyre. Jump, stumble and hop off start and end there. Portrait may stand a little further back.
- **Car controller**: in front of the car on the side of the lane, as in the photograph with the board, where the player sees them; steps away as the board is lifted, clear of the turn out.
- **Timetable**: hands go up between the last wheel being tight and the car being let down; only small shifts in the last three seconds. Sounds follow the same plan.
- **Hidden faces** left out of the pit were worked out for the old standing place: the range of eyes is widened.

## Risks

- The mechanic at the front tyre is close to the camera: his figure is seen from near by.
- The picture of the pit lane changes with the standing place: garages, lit roof, band and lane should still be seen.
- **Departure**: one law of speed (`way.ts`) for picture and sound; the car is drawn for two seconds into the results. The view turns evenly in 2.4 s and fades the player's look; a drag or reduced motion stops the turn.
- **Ear**: at the standing place, on the car's nose only while aboard.
