# Design

## Context

The windscreen is a tapered patch of a cone, unrolled flat into UVs of 878 × 531 mm; the glass covers about 71% of that area. It is clear, with the dimly lit cockpit and the driver behind it (`cockpit`). The phone runs the current scene at 60 fps.

## Goals / Non-goals

- Goals: a tested dirt model, fair seeds, measurements for the score, dirt that reads well on a phone.
- Non-goals: tools, soaking, smearing strokes, the look of fluid and smears (`spray-and-wipe`); score and results (`scoring-and-results`).

## Decisions

### Model (`src/dirt/`, pure)
- Grid 176 × 106 square cells of 5 mm (18,656 cells, about 12,900 on the visible glass). A cloth is about 20 cm wide, a bug mark 5 to 20 mm, so this is fine enough for cleaning; detail inside a mark comes from the shader. Finer grids cost more per wipe without showing on a phone, where one cell is about 2 points wide. Alternative (painting straight into GPU textures) rejected: scoring would have to read back from the GPU, and it could not be unit tested.
- One `Float32Array` per field: dust, bugs, rubber, smear, fluid. A precomputed mask and weight per cell.
- Visible glass: the mask holds only cells that the player can see and clean. The rubber seal lies 8 mm over the edge of the glass; dirt under it could never be wiped but would cost score. `sealOutline` in `windscreen.ts` is the one outline that both the seal's geometry and the mask (`isOnVisibleGlass`) are made from. The black border below the glass and the wiper do not count as covers: dirt lies on top of the first, and the second is thin and parked.
- How much each type blocks the view, used by measurements and fairness: dust 0.35, rubber 0.7, bugs 1.
- The game keeps the weighted starting total. Coverage = 1 − current / starting total. Consequence for `scoring-and-results`: an untouched windscreen has quality 1, so quality must only earn points in proportion to coverage.
- Sight zone: an ellipse of about 25% of the glass, centred where a line from `DRIVER_EYE` (`src/scene/driver-eye.ts`), pointing forward and 10 degrees up, crosses the glass. That is higher than the driver's level gaze, which still lies inside the zone: the player looks in from above and sees the visor through the upper part of the glass, and the zone must be where a player would guess it. With the first idea, 5 degrees down, the centre sat at the dashboard edge and a quarter of the ellipse fell off the glass. The driver sits on the car's left, which is on the right of the screen for the player facing the car; the player can see the driver (`cockpit`), but nothing marks the zone. Weight 3 inside, fading to 1 over 3 cm.

### Generator
- A small integer random generator (mulberry32) from the seed; no `Math.random`, no engine-dependent functions in anything that decides a cell.
- Dust: base amount from the dirtiness, varied by smooth value noise, a little thicker towards the edges and corners.
- Bugs: many small marks (most under 10 mm, at most 20 mm), more of them with rising dirtiness; some with a thin trace, because the air pushes it up the glass. The first version (8 to 40 mm with thick tails) looked like bird droppings to the user, and a close-up photo of real marks shows translucent sprays of fine specks with thin lines. Positions are drawn from a density that favours the lower middle.
- Rubber: small dark specks and short smudges scattered over the glass. The first version had long dark streaks; none of 16 photos of LMP2 cars in races shows any, only an even haze. The specks follow from tyre crumbs in general, not from a photo.
- Fairness: after placing, the amounts of each type are scaled to the target total for that dirtiness (limited, so nothing exceeds 1), which keeps seeds within 15%.

### Rendering
- The four visible fields (dust, bugs, rubber, smear) go into one RGBA8 texture of 176 × 106 with linear filtering; about 75 kB, uploaded only when a version counter changes. Fluid gets its own texture in `spray-and-wipe`. In the texture only, the empty cells next to the visible glass repeat their nearest neighbour on it, so that filtering does not leave a clean rim along the seal.
- The windscreen keeps its standard material, extended through `onBeforeCompile`. The dirt patch is chained after the glass patch: it sets the dirt colour and opacity and lowers `glassClean`, about `pow(1 - dirt, 3)`, so that dirty glass loses its mirrored lights. No extra mesh or pass.
- A small tiling noise texture, made in code, shifts the lookup by less than a cell, so the 5 mm grid does not show. It also draws what is finer than a cell: the amount of bugs in a cell sets how densely 1 to 2 mm specks appear, while rubber is drawn as small solid flecks over a faint smudge (as clouds of dots it looked like mould). The slope of the bug amount points to the middle of a mark, which gives the angle for its rays; stretched noise gives the thin lines. All of it depends on the amount, so it goes when the cell is wiped.
- Colours: dust dry grey-brown, uneven and heavy (look C, chosen by the user); bugs off-white to grey, translucent; rubber near black and matt. Risk: dark specks vanish in front of the dark dashboard and passenger side, and pale dust burns out to white (start with a dark dust colour, about 0.05 linear). This needs judging by eye, so the look is chosen from a contact sheet with three variants.

### Wiring
- `scene.ts` creates the windscreen from the seed and dirtiness and hands the grid to the material. `src/dirt/params.ts` parses the address parameters (pure). Medium dirtiness is 0.6.

## Risks

- Readability at dusk (above). Fallback: brighten the interior slightly under the dirt.
- `onBeforeCompile` depends on Three.js shader chunk names; a test checks that the replaced chunks exist.
- Frame rate on the iPhone can only be confirmed by the user.
