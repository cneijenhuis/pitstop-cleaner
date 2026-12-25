# car-classes

## ADDED Requirements

### Requirement: Choosing a class
The player SHALL be able to choose the class of the car in the menu, for Quick Stop and Race alike and on every track. The classes SHALL be called "GT3", "LMP2" and "Hypercar" and SHALL be listed in this order; one SHALL be offered only when its car is built. LMP2 SHALL be the first choice, and the last choice SHALL be remembered. A change SHALL take less than one second on a recent phone and work without a connection.

#### Scenario: Another class
- **WHEN** the player changes the class in the menu
- **THEN** its name and its best results on the chosen track are shown, and both modes are played with its car

#### Scenario: Coming back
- **WHEN** the game is opened again
- **THEN** the class chosen last is still chosen

#### Scenario: Many changes
- **WHEN** class and track are changed twenty times in turn
- **THEN** the game needs no more memory than after the first round of changes

#### Scenario: A car that cannot be built
- **WHEN** building the car of a class fails
- **THEN** the former car and class stay, and the menu can still be used

### Requirement: Harder with speed
The faster the class, the harder SHALL be its windscreen: LMP2 harder than GT3, Hypercar harder than LMP2. This SHALL come only from size of the glass, amounts of dirt and how firmly it holds. All dirt SHALL be removable in every class. A very good stop SHALL be able to reach 90 points in each.

#### Scenario: The same work
- **WHEN** the scripted good stop of the tests is played with the same 20 seeds in each class offered
- **THEN** the average falls by at least 4 points from each class to the next faster one

#### Scenario: Within reach
- **WHEN** the best script of the tests is played in any class
- **THEN** it reaches at least 90 points

### Requirement: The same stop in every class
Length of the stop, work and timing of the crew, tools, speed of the arm, weights of the sight zones and rules of the points SHALL be the same in every class. Crew and player SHALL take their places from the shape of the car: hands at the wheels, hose in the fuel port, no one inside the body. Every class SHALL keep the limits of draw calls and triangles on every track.

#### Scenario: Equal time
- **WHEN** stops with the same settings are played in two classes
- **THEN** car, crew and board do each step at the same time after arrival

#### Scenario: Clear of the car
- **WHEN** a whole stop is followed in each class, on a normal and on the mirrored track
- **THEN** no person passes through the car, and wheels, guns and hose meet it where they belong

#### Scenario: Replay
- **WHEN** the replay shows a stop of any class
- **THEN** its car is seen, and every angle shows its subject as clearly as with LMP2

### Requirement: LMP2
LMP2 SHALL be the car, the windscreen, the dirt and the effort of the game before there were classes.

#### Scenario: Unchanged
- **WHEN** a stop is played with the same settings and inputs before and after the change
- **THEN** pictures and record are the same

### Requirement: Hypercar
The Hypercar SHALL be a closed prototype, wider and longer than the LMP2, with higher wheel arches on both sides of the player, a sharper nose, a fin on the back and lights of its own. Its windscreen SHALL be strongly curved and no more than 25% larger. It SHALL carry at least 1.2 times as many bugs as LMP2, and they SHALL hold more firmly. It SHALL be modelled on a real Hypercar, without its names, badges and livery.

#### Scenario: Told apart
- **WHEN** pictures of the Hypercar and the LMP2 from the standing pose are laid side by side
- **THEN** everybody can tell them apart without reading

#### Scenario: Beside a photograph
- **WHEN** pictures of the Hypercar are laid beside photographs of its model from the same angles
- **THEN** somebody who knows the class recognises the model by its shape, and reads no real name

#### Scenario: Baked on
- **WHEN** a bug on the Hypercar is soaked fully and wiped once
- **THEN** a visible part of it stays, and a second or third soaked pass removes it

#### Scenario: Dirt of the other kinds
- **WHEN** fully wet dust on the Hypercar is wiped once after it has soaked
- **THEN** at least 90% of it is gone
