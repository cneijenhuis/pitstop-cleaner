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
- **Out of reach is no dead end** (the user's decision): nobody has to drive ten stops for nothing. When a result makes the target impossible, the career offers to do that race again, to begin a new season, or to drive on. As often as needed, always with new windscreens; the better result counts. Only the race driven last can be repeated, and only while that can bring the season back; as long as the season can be won, a result stands. So every season stays open to the end, and the first two races still matter: a weak one leaves no room for the last.
- A stop broken off starts again with the same windscreen, as in every race: iOS may close the app at any moment, and losing a race to a phone call would be worse than a repeated stop.
- **New windscreens** in every season, so that a missed season cannot be learned by heart.
- **Hypercar stays as hard as it is.** The user played it, calls it very tough, and wants gold to be so.
- **Bests**: a career race also counts as a best of its track and class. Results from before the career do not count for it.
- **Kept apart**: the race of the career and a race outside it are both kept, each with its own "continue". Own storage key, so that a version without a career leaves it alone.
- **After gold** the trophies stay, and the player may begin again with GT3.
- **Screens** (the user's choice, design B): the menu gets two tabs, "Free drive" on the left and "Career" on the right; Free drive is the menu as it is. The career tab shows the three trophies, the season as three calendar cards (month, track, result, the due one yellow with what it needs) and one button. No screen of its own besides. The menu opens on the tab used last, at first on Free drive. The end of a won season shows the trophy large, with the three cards and the way on.
- **Trophy** (the user's choice): the trigger bottle that the player holds, in metal on a plinth, between two low laurel branches that leave trigger and nozzle clear (take E). It is called Spray Bottle. Icons of 40 px may leave out small leaves.
- **No red** for a missed season; words and an empty outline tell it.
- **Where it is driven** follows the tab (`goal()` in `app.ts`): the career's track and class, or those chosen in Free drive. So nothing of the choice is ever overwritten. An address with a track or class opens Free drive.
- **A career race is a race** to the flow; only its last screen leads on ("Go on") to the season or, through one more screen, to the trophy.
- **A car that is still to be fetched** (GT3 in the first moments, or without a network before its first loading): the line of the button that was tapped says "Fetching the car…". After 15 s, counted from when it was first asked for, or when it fails, nothing starts. Free drive then goes back to the track and car it last showed itself (never to the career's) and says what could not be loaded; the career stays as it was and says so. Any other choice drops the start.
- **Two browser tabs**: before writing, what another tab has written meanwhile is taken in. Bests: the better one. Trophies: all of both. The career: the one further on since both last agreed (a won season, then races driven, then stops); one tab's race may so be lost to the career, never to the bests. The race outside the career: the one driven here, else the stored one. A page in a stop plays on with its own and takes the rest over in the menu.
- **Pictures, not a scene**: the trophies are files, small ones (metals and outline, for two and three pixels to one) and large ones, about 250 kB together, kept for offline use with the rest. So neither the Career tab nor the winning screen needs a second WebGL context, and what moves there (rising, glow, gleam) is CSS.
- **Cheer**: the crew calls and claps for 2 s when the trophy comes up, and the crowd swells with it. Worked out by the game like all its sounds, started by the tap that leads there, silent with the sound switch off.
- **Low screens** (320x568 and phones on their side): sound and "How to play" stand only under Free drive; "New version" is on both tabs everywhere.

## Risks

- Repeating makes the career milder: with patience every season is won in the end. The targets themselves stay, and gold asks for three of 90 all the same.
- Order of storage writes: a race result, the season and a trophy are written in one go.
