# scoring Specification

## Purpose
How a stop is turned into 0 to 100 points and one line from the driver.

## Requirements

### Requirement: Points for clean glass
A stop SHALL give 0 to 100 whole points for the cleaned share of the dirt (coverage), rising with it and more steeply near the end: 0 for an untouched windscreen, 50 at 90%, 75 at 96%, 88 at 98% and 100 only from 99.8% on. Points SHALL be rounded down.

#### Scenario: The last few percent
- **WHEN** two stops without smears and overrun clean 90% and 96%
- **THEN** they give 50 and 75 points

#### Scenario: Almost spotless
- **WHEN** 99.5% is cleaned without smears and overrun
- **THEN** the total is above 95 and below 100

### Requirement: Points lost to smears
Smears SHALL cost points as if the smeared share of the glass (1 minus quality) had not been cleaned: the points left are those for coverage times quality. An untouched windscreen SHALL therefore give 0 although it has no smears.

#### Scenario: Smeared glass
- **WHEN** 98% is cleaned and 2% is smeared
- **THEN** fewer points are given than for 98% without smears, and the difference is reported as the cost of the smears

#### Scenario: Never touched
- **WHEN** the player stays beside the car
- **THEN** the total is 0

### Requirement: Points lost to overrun
Every second of overrun that has begun SHALL cost 10 points. The total SHALL NOT go below 0. An early jump SHALL cost no points: it costs time.

#### Scenario: A little too long
- **WHEN** the car is held for 2.3 seconds
- **THEN** 30 points are taken off

#### Scenario: Pulled off
- **WHEN** the crew pulls the player off after 15 seconds
- **THEN** the total is 0 however clean the glass is

### Requirement: Grade
The total SHALL give a grade: S from 95, A from 85, B from 70, C from 50 and D below.

#### Scenario: Limits
- **WHEN** the totals are 95, 94, 70 and 49
- **THEN** the grades are S, A, B and D

### Requirement: Driver on the radio
Each result SHALL come with one short line from the driver that fits it. If something cost many points the line SHALL be about the costliest fault: being held, smears, dirt left in the direct sight zone, or dirt left elsewhere. Otherwise it SHALL fit the grade. The same record SHALL give the same line.

#### Scenario: Held too long
- **WHEN** a clean stop has four seconds of overrun
- **THEN** the driver complains about the time and not about the glass

#### Scenario: Dirt in front of the eyes
- **WHEN** the glass is mostly clean but the direct sight zone is clearly dirtier than the rest
- **THEN** the driver says that it is right in front of them

#### Scenario: Spotless
- **WHEN** the grade is S
- **THEN** the driver is full of praise
