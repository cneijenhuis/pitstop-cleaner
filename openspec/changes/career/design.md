# Design

## Decisions

- **Championships** (the user's):

  | | Races in order | Needed | Trophy |
  |---|---|---|---|
  | GT3 | Neubürgerring (May), Me Lons (June), Spank-Old-Champs (end of June) | two of 90, one of 85 | bronze |
  | LMP2 | Nightona (January), Me Lons (June), Spank-Old-Champs (end of June) | two of 90, one of 85 | silver |
  | Hypercar | Nightona (January), Loosail (March), Me Lons (June) | three of 90 | gold |

- **Order** follows the calendars of the real races. Loosail stands where that race usually is and is again in 2027; in 2026 it was moved to October. Neubürgerring is before Me Lons as in 2026 and 2027; in 2025 it was a week after it.
- **"Above 90"** means 90 or more, of the rounded race result that the player sees.
- **A season is always finished**, also when the target can no longer be reached: the race can still give a best result, and the user wants it so. The screen says plainly that it is out of reach.
- **No second try within a season.** A race once finished stands. A stop broken off starts again with the same windscreen, as in every race: iOS may close the app at any moment, and losing a race to a phone call would be worse than a repeated stop.
- **New windscreens** in every season, so that a missed season cannot be learned by heart.
- **Hypercar stays as hard as it is.** The user played it, calls it very tough, and wants gold to be so.
- **Bests**: a career race also counts as a best of its track and class. Results from before the career do not count for it.
- **Kept apart**: the race of the career and a race outside it are both kept, each with its own "continue". Own storage key, so that a version without a career leaves it alone.
- **After gold** the trophies stay, and the player may begin again with GT3.
- **Screens**: one for the career (championship, the three races with month, result and what is needed, trophies), one for the end of a season. Both in up to three designs on a sheet for the user. The menu has little room on low screens: the place of the entry is part of those designs.
- **No red** for a missed season; words and an empty outline tell it.

## Risks

- Frustration: 15 stops of a season can be lost in the last one. The need is shown before each race, and a missed season says by how much.
- Order of storage writes: a race result, the season and a trophy are written in one go.
