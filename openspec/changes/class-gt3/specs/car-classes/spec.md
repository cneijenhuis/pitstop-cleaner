# car-classes

## ADDED Requirements

### Requirement: GT3
The GT3 SHALL be a sports car made for racing: a sloping hood between two raised headlamps, an upright cabin with a roof, wide wheel arches and a large rear wing, taller than the prototypes. Its windscreen SHALL be flatter and more upright than that of the LMP2, with at least 1.4 times its area. It SHALL be modelled on a real GT3 car, without its names, badges and livery.

#### Scenario: Told apart
- **WHEN** pictures of the three classes from the standing pose are laid side by side
- **THEN** everybody can tell them apart without reading, and names the GT3 as the one closest to a road car

### Requirement: Large glass, loose dirt
The windscreen of the GT3 SHALL carry mostly dust and rubber, and for its area at most 60% of the bugs of the LMP2. Its dirt SHALL hold less firmly than on the LMP2.

#### Scenario: One wipe
- **WHEN** fully wet glass of the GT3 is wiped once one second after spraying
- **THEN** at least 90% of all dirt under the cloth is gone

#### Scenario: Nothing for free
- **WHEN** a script wipes only the direct sight zone clean and hops off
- **THEN** it gets fewer points than the scripted good stop over the whole glass

#### Scenario: Easiest of the three
- **WHEN** the brisk script of the tests is played with the same 20 seeds on GT3 and LMP2
- **THEN** the average on GT3 is at least 4 points higher, and the scripted good stop gets at least 97 on GT3

### Requirement: More time with the GT3
A stop with the GT3 SHALL take 32.5 seconds, those of the other classes 30 as before. With the GT3 the tyre carriers SHALL set out with the second new wheels five seconds later than with the other classes. All else that belongs to the end of a stop SHALL keep its distance to that end: hose, hands raised, car let down, engine.

#### Scenario: Longer stop
- **WHEN** the GT3 and the LMP2 stand in the box with the same seed
- **THEN** the crew of the GT3 is done 2.5 seconds later after the car stands still

#### Scenario: Second wheels
- **WHEN** a stop with the GT3 runs with any seed
- **THEN** the carriers wait five seconds longer beside the box, both second wheels are on in time, and nobody walks through anybody or anything

#### Scenario: Length from the address
- **WHEN** the address sets a stop length
- **THEN** it holds for every class
