# Design

- **Aim first, then lean**: the finger gives the place on the glass. The lean is worked out so that this place keeps its point on the screen (turn or shift the view after moving the eyes), otherwise a resting finger would wipe by itself.
- **Pure and slow**: position of the lean from the smoothed place of the hand, a critically damped spring, with a limit on way, speed and acceleration. Squirts pull less than wiping. No lean before landing and after hopping off.
- **Size**: chosen by looking, about 0.15 to 0.35 m; more on the GT3 than on the low prototypes. Watch for sickness: no roll above a few degrees.
- **Arm**: with the lean the enlarged hand of the GT3 on an upright phone (`FAR_GLASS`) may go back towards its real size, and the elbow bends. Landscape too.
- **Replay** records nothing new if the lean follows from the strokes alone; the same function serves player and figure.

## Risks

- Hitting a place while the view moves: spraying in quick taps must not miss.
- Reduced motion: a fifth of the lean.

## As built

- `src/camera/lean.ts` (pure). The place worked at and the amount go through three equal low passes in a row (0.2 s each): soft at both ends, never past the end. A turn makes up exactly for what is left between finger and place while the finger is down; it goes away under the moving finger or, once lifted, critically damped. 
- **A press while still leaned** (review): the hold has to fit another view than the resting one, and following the lean all the way swung the view by up to 30 degrees and more. The view as it is always fits, so the eyes go on only as far as the exact hold needs at most 0.4 rad/s, 14 degrees from the resting view and a shift of the glass's middle by 0.11 (tangent; reduced motion a third of both), and wait otherwise. What is missing comes with the next moving stroke. `lean-hold.test.ts`: 81 pairs of places, lifts of 6 to 60 frames, finger still and circling. Before 462 of 3042 holds failed (view more than 20 degrees off or faster than 0.6 rad/s, or under 80% of the glass), after none of about 3100, at stricter limits.
- **Rubbing after a stroke** (review): eyes and turn blocked each other, and the eyes stayed with the old place. While the finger moves both now go to the lean together, the glass slipping under the cloth by at most 10 cm/s and half of what the finger does. `lean-rub.test.ts`: after 1.5 s the eyes are at most 8 cm off, 2 cm and less in half of the cases (34 cm at most before).
- **Left as it is**: a finger that lies still on the other side soon after a far hold can keep the eyes on the old side (at most 45 cm short on the GT3 upright; 4 cm and less in half of the cases). The limits of the hold leave no way there: a search along each axis gained 3 cm and pushed a hold under 80% of the glass. The first movement of the finger frees it.
- **Head bob**: goes within 0.25 s when a hand works and comes back over 1.5 s; the cloth is aimed without it.
- **Size**: the way to the side is given by the turn it brings (13 degrees at the edge of the glass, 11 when kneeling), so that low places before the player do not whirl the view; towards the place 19% of the distance upright, 10 to 12% in landscape. Squirts get 0.4 of it. No roll.
- **Points**: the scripts played with a finger on the screen, 20 windscreens, differ by 0.05 to 0.2 points with and without the lean (all classes, both scripts). The suite holds it with six.
- **Arm**: every class has an elbow. The GT3's hand on an upright phone is 1.2 times real size (was 1.4), its cloth 1.1 times (was 1.25).
- **Shoulder** (look review): pinned outside the lower corner it let the arm cross the whole picture. Upright, the wiping arm's now goes along with a hand on the other side by 0.46 of its way. 0.21 of the distance for the low cars, as the review proposed, left 79% of the glass in a few holds, so it is 0.19. `hand-stroke.test.ts` follows strokes from side to side: no ring of the sleeve jumps. In landscape one did, by 36 pixels, where the elbow lies beside the wrist.
- **Replay**: nothing new is recorded. `cleaner-track.ts` runs the same `Lean` over the recorded strokes and adds half of the player's way to the trunk, on top of the reach of the hands. More (0.7) made the GT3's hectic hands move faster than the figure may. The knees stay where they were without it.
- **Tests of the arm**: they now cover all classes. The GT3 keeps its limits. The two prototypes, whose glass is near, have wider ones: the elbow may lie just below the picture. With the shoulder that goes along, the wiping arm of all classes may end 140 px beside the middle if that is below the picture, and cross the lower edge 5 px beside it; for the prototypes at the edge of the far side that is not asked.
- **Cost**: draw calls and triangles as before; 1 microsecond per step.
