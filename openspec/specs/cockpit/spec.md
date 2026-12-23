# cockpit Specification

## Purpose
What the player sees through the clean windscreen: the glass with its reflections, a dimly lit cockpit and the driver whose view the player is cleaning.

## Requirements

### Requirement: See-through windscreen
From the hood pose the player SHALL see into the cockpit through the clean windscreen, and the glass SHALL still show reflections of the pit lights. The reflections SHALL NOT hide the driver's helmet.

#### Scenario: Looking in from the hood
- **WHEN** the hood pose is shown with clean glass at 390x844, 844x390 or 1280x800
- **THEN** helmet, steering wheel and dashboard are recognisable at a glance and at least one reflection is visible on the glass

#### Scenario: From the standing pose
- **WHEN** the car is seen from the standing pose
- **THEN** the helmet can be made out behind the windscreen, and there are no holes through which the ground or sky shows

### Requirement: Driver in the car
A driver SHALL sit on one side of the cockpit, clearly off the centreline, in a closed helmet with visor, race suit, gloves and belts, with both hands on the steering wheel. The driver SHALL be original, without real names, sponsors or helmet designs, and without red.

#### Scenario: Which side the driver sits
- **WHEN** a player looks at the clean windscreen from the hood for one second
- **THEN** they can tell on which side of the glass the driver sits and where the driver looks through it

### Requirement: Shared eye position
The driver's eye position SHALL be a single value outside the rendering code. The driver model SHALL be placed so that the middle of its visor opening lies within 3 cm of it, with a free line of sight forward through the windscreen.

#### Scenario: Eyes and model agree
- **WHEN** the visor position of the driver model is compared with the eye position
- **THEN** they are at most 3 cm apart

#### Scenario: Free view
- **WHEN** a line is drawn from the eye position straight ahead and 5 degrees down
- **THEN** it leaves through the windscreen and hits neither steering wheel, dashboard nor roof

### Requirement: Cockpit budget
Cockpit and driver together SHALL use at most 9,000 triangles and add at most 4 draw calls, built in code without model or image files, and SHALL NOT add a shadow-casting light.

#### Scenario: Measured in the game
- **WHEN** the `?debug` values are compared before and after this change in the hood pose
- **THEN** there are at most 4 more draw calls and at most 9,000 more triangles
