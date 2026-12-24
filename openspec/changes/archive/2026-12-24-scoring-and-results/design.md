# Design

## Decisions

### Points
- `src/score/score.ts`, pure: `score(record)` returns `{ clean, smears, overrun, total, grade }`, whole numbers, `smears` and `overrun` zero or negative.
- Curve: straight lines between (0, 0), (0.9, 50), (0.96, 75), (0.98, 88), (0.998, 100). Agreed with the user; easy to change in one table.
- `clean = floor(curve(coverage))`, `smears = floor(curve(coverage * quality)) - clean`, `overrun = -10 * ceil(seconds)`, `total = max(0, sum)`. Sums of fixed steps are not exact: a hair above a whole second or below a point must not tip it.

### Radio line
- `src/score/radio.ts`, pure, chosen from a small table by the main fault and the round's seed, so that several stops do not repeat one line while the same record gives the same line.
- The record gets the cleaned share of the direct sight zone and of the rest, measured when the car is released.
- Short, dry motorsport radio; nothing about the player's person; no real drivers, teams or series.

### Picture of the glass
- A 2D canvas, drawn once from the grid's cells when the screen opens or the view is switched, never per frame: outline of the visible glass, dark behind it, then dust, rubber, bugs and smears in the colours of the game. No second WebGL picture.
- Leftover dirt after a good stop is a few cells of 5 mm: contrast is raised in the picture, and single marks get a minimum size, so that they are found at 300 px width.
- u grows from left to right as the player sees it, v towards the roof: the picture is the view from the hood.
- For "Before", dust, bugs and rubber are copied when the windscreen is made.
- Sight zones: thin outlines, the direct one stronger, with small labels such as "straight ahead ×3" and "corners ×2".
- The wider zone is a rounded shape around the direct one, longer sideways and shifted towards the middle of the car, where the driver looks into corners on both sides; up for crests, down for dips. Cut off at the visible glass.

### Layout
- One centred panel in upright format: total and grade, radio line, picture with the switch, parts, buttons. In landscape two columns: picture left, the rest right. Safe areas respected. Plain DOM like the card it replaces, with its input rules (a finger presses on its release, guard of 0.4 s).

## Risks

- The curve may feel harsh: the table is the only place to change.
