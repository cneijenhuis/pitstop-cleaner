# Proposal

## Why

The score counts the glass in front of the driver's eyes most, but the windscreen is black: the player cannot see where the driver sits and could only guess. A visible driver turns the hidden sight zone into something to work out by looking. It also makes the car feel occupied and gives dark dirt something to stand out against.

## What Changes

- The windscreen becomes see-through: from the hood the player looks into the cockpit, while the reflections on the glass stay.
- A driver in helmet, race suit and gloves sits on the car's left, strapped in, hands on the steering wheel.
- A simple cockpit around the driver: steering wheel with a lit display, dashboard, seat and belts, roll cage tubes, dark empty passenger side.
- The driver's eye position is one shared value; `windscreen-dirt` derives the sight zone from it.

## Out of scope

Driver animation and reactions (possible later, for example a thumbs up on the results screen), a detailed interior behind the seats, transparent side windows.

## Capabilities

### New Capabilities
- `cockpit`: The visible interior, the driver, and the shared eye position.

### Modified Capabilities
None.

## Impact

New `src/scene/cockpit*.ts` and `src/scene/driver*.ts`; the glass material, the canopy opening and the interior layer in `src/scene/car.ts`. Comes before the rendering part of `windscreen-dirt`, whose look depends on what is behind the glass.
