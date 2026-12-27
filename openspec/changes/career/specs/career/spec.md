# career

## ADDED Requirements

### Requirement: Three championships
The career SHALL lead through three championships of three races each: GT3 at Neubürgerring, Me Lons and Spank-Old-Champs; LMP2 at Nightona, Me Lons and Spank-Old-Champs; Hypercar at Nightona, Loosail and Me Lons. The races SHALL be driven in this order, which is that of the real racing year. The career SHALL begin with GT3, and each further championship SHALL open by winning the one before.

#### Scenario: Beginning
- **WHEN** a player opens the career for the first time
- **THEN** the GT3 championship stands before its first race at Neubürgerring, and no other race of it can be chosen

#### Scenario: Next race
- **WHEN** a race of the season is finished
- **THEN** the next one in the order is due, with the track and class of the championship

### Requirement: Season
Each race of a season SHALL be a race of five stops as outside the career. Its result SHALL stand while the season can still be won. A season SHALL be won in GT3 and LMP2 with at least 85 points in every race and at least 90 in two of them, in Hypercar with at least 90 in all three. Every season SHALL have new windscreens.

#### Scenario: Won
- **WHEN** a GT3 season gives 91, 85 and 90 points
- **THEN** it is won, in whatever race the 85 was

#### Scenario: Just missed
- **WHEN** a GT3 season gives 100, 100 and 84 points, or 95, 89 and 89
- **THEN** it is not won, and no trophy is given

#### Scenario: A result stands
- **WHEN** the first GT3 race gives 86 points
- **THEN** it cannot be done again, since the season can still be won

#### Scenario: Gold
- **WHEN** a Hypercar season gives 90, 90 and 89 points
- **THEN** it is not won

### Requirement: Out of reach
When a result makes it impossible to win the season, the career SHALL say so and offer to do that race again, to begin a new season of the same championship, or, while races are left, to drive on. A repeated race SHALL have new windscreens, and the better of its results SHALL count. It SHALL be offered as often as needed, but only for the race driven last and only if it can bring the season back.

#### Scenario: Again
- **WHEN** the first race of a season gives 60 points, is done again and gives 88
- **THEN** 88 counts, and the season goes on with the second race

#### Scenario: Worse than before
- **WHEN** the last race of a GT3 season gave 84 points, is done again and gives 70
- **THEN** 84 counts, and the race can be done again

#### Scenario: Driven on
- **WHEN** the player drives on after 60 points in the first race
- **THEN** that race cannot be done again, and after the season a new one is offered

#### Scenario: Broken off
- **WHEN** a repeated race is left after two stops
- **THEN** it can be continued, and the former result is kept until it is finished

### Requirement: Trophies
Winning a championship SHALL give a trophy in the shape of the player's spray bottle between laurels, called Spray Bottle: bronze for GT3, silver for LMP2, gold for Hypercar. It SHALL be shown large when it is won, and in the career ever after. Trophies not yet won SHALL be shown as an outline. The trophies SHALL carry no real brand.

#### Scenario: Handed over
- **WHEN** the third race completes a won season
- **THEN** its result leads on to the trophy, and from there to the next championship

#### Scenario: Movement
- **WHEN** the trophy is shown large
- **THEN** it rises and light runs over it now and then, and with reduced motion it stands still

#### Scenario: After gold
- **WHEN** the Hypercar championship is won
- **THEN** all three trophies are shown, and the player can begin a new career with GT3 without losing them

### Requirement: Career screen
The menu SHALL have two tabs, Free drive on the left and Career on the right, and SHALL open on the one used last. Career SHALL show the championship, its three races in order with month, track and result, what is still needed, and the trophies. One tap SHALL start or continue the race that is due. It SHALL fit 320x568, 375x667, 667x375, 390x844 and 844x390 unscrolled, with controls of 44 px or more. A missed race SHALL NOT be shown in red.

#### Scenario: What is needed
- **WHEN** the first two GT3 races gave 92 and 86 points
- **THEN** the screen says that the last race needs 90

#### Scenario: End of a season
- **WHEN** the third race is finished
- **THEN** the three results are shown together with whether the season is won and, if not, what was missing and how to go on

#### Scenario: Enough or not
- **WHEN** a race of the career has ended
- **THEN** its result says whether the trophy is won, in reach, out of reach or missed

#### Scenario: A slip of the finger
- **WHEN** "Drive on", or "New season" with results that could still be saved, is tapped once
- **THEN** the button says what would be lost, and only a second tap does it

#### Scenario: While playing
- **WHEN** a stop of a career race runs
- **THEN** no target, number or gauge is on the screen, as in every race

### Requirement: Career beside the other modes
Quick Stop and Race SHALL stay open with every track and class, whatever the career has reached. A career race and a race outside it SHALL both be kept while unfinished. The track and class chosen in the menu SHALL NOT be changed by the career. A career race SHALL also count as a best result of its track and class.

#### Scenario: Two unfinished races
- **WHEN** a career race and a race outside the career are both left after two stops
- **THEN** each can be continued with its third stop, and a new race outside leaves that of the career alone

#### Scenario: All open
- **WHEN** the career has not been begun
- **THEN** the Hypercar can be driven at Loosail in Quick Stop and Race

### Requirement: Career kept on the device
Championship, season, results, unfinished race and trophies SHALL be kept on the device after each stop. A stop broken off SHALL start again with the same windscreen. Races changed by the address parameters `seed`, `dirt`, `stop` or `hard` SHALL NOT count for the career; `debug` SHALL change nothing. Damaged storage SHALL NOT disturb the game, and an older version used in between SHALL NOT lose the career.

#### Scenario: Closed in the season
- **WHEN** the game is closed during the fourth stop of the second race and opened the next day
- **THEN** the career continues with that stop, with the results before it

#### Scenario: Damaged
- **WHEN** the stored career is unreadable
- **THEN** a new career begins, and best results and settings are untouched
