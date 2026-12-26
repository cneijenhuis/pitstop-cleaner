# Proposal

## Why

Tracks and classes are there to choose from, but nothing leads through them. A career gives them an order and a goal: from the easiest car to the fastest, with a trophy for each step.

## What Changes

- **Career** as a third way to play, beside Quick Stop and Race, which stay open with every track and class.
- **Three championships** one after the other: GT3, LMP2, Hypercar, each a season of three races on given tracks in the order of the real racing year.
- **A result stands**, unless it puts the season out of reach: then the race just driven may be done again, or a new season begun, or the season driven on. Won: a trophy and the next championship.
- **Trophies**: a Spray Bottle in bronze, silver and gold, handed over after the season and shown in the career from then on.

## Out of scope

- Opponents, points tables, money, upgrades, other lengths of race.
- Locking tracks or classes outside the career.

## Capabilities

### New Capabilities
- `career`: championships, seasons, trophies, their screens and what is kept.

## Impact

New pure logic in `src/career/`, `src/app/flow.ts`, `src/app/app.ts`, screens in `src/ui/`, `src/storage.ts` (own key), a trophy built in code. Depends on `class-gt3`, since the career begins with that car.
