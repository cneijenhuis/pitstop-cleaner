# pitstop-scene Specification

## Purpose
The pit box the player works in: a generic LMP2 car with a windscreen ready for dirt and cleaning, the crew and garage around it, and lighting driven by a time of day, all built in code within a phone performance budget.

## Requirements

### Requirement: Original procedural car
The scene SHALL contain an endurance prototype car built in code from primitives and curves (no model files): low body, closed cockpit with a curved raked windscreen, four wheels, headlights, rear wing and an original livery with a race number. It SHALL NOT resemble a real team, sponsor or car model, and SHALL NOT use red as a fill colour.

#### Scenario: Car in the box
- **WHEN** the scene loads
- **THEN** the car stands in the pit box, recognisable as a closed-cockpit race car from the standing pose

#### Scenario: No model files
- **WHEN** the production build is inspected
- **THEN** it contains no 3D model files and the car is created by code

### Requirement: Windscreen mesh with UVs
The windscreen SHALL be its own mesh with its own material. Its UVs SHALL lie within 0 to 1, with u running left to right (0.5 on the centreline) and v from base to roof as seen from the hood pose, and texel size SHALL vary by at most 15% across the glass. The glass tapers, so it need not fill the UV square; a pure function SHALL tell whether a UV point lies on the glass.

#### Scenario: UV layout
- **WHEN** the windscreen geometry is created
- **THEN** its UVs reach 0 and 1 in both directions without exceeding them, u increases from left to right on screen as seen from the hood pose (from the car's right side to its left, because the player faces the car), and v increases from the base of the glass to the roof

#### Scenario: Even texel size
- **WHEN** the world-space size of a UV step is measured at the centre and at the corners of the glass
- **THEN** the sizes differ by at most 15%

#### Scenario: Points beside the glass
- **WHEN** the on-glass function is asked about the centre of the UV square and about a corner that the tapered glass does not reach
- **THEN** it answers yes for the centre and no for the corner

### Requirement: Pit box surroundings
The scene SHALL show a pit lane modelled on that of Le Mans, all built in code. In the driving direction of the car the garages SHALL be on its right, the lane, the pit wall and the main straight on its left. The box SHALL have painted marks, a fuel rig and at least four crew members with wheel guns. Advertising SHALL be invented: no real names, logos or sponsors.

#### Scenario: Looking around while standing
- **WHEN** the player looks around from the standing pose
- **THEN** pit lane markings, pit wall, garage front with lights and crew figures are visible

#### Scenario: Which side
- **WHEN** the player stands in front of the car and faces it
- **THEN** the garages are on the left and the pit wall with the main straight is on the right

### Requirement: Time-of-day lighting
Lighting SHALL be derived from a time-of-day value by a pure function returning sun direction and colour, sky colours, ambient strength and strength of the lamps. The sun SHALL stand where it stands over Le Mans in mid-June, with the pit lane running from south to north and the garages in the east. Quick Stop SHALL keep the present dusk. Lamps SHALL be the strongest light from dusk to dawn, and off or unnoticed in daylight.

#### Scenario: Dusk preset
- **WHEN** the scene is built with the dusk preset
- **THEN** the floodlights are brighter than the sun and the windscreen shows a reflection highlight from the hood pose

#### Scenario: Pure lighting parameters
- **WHEN** the lighting function is called with the same time of day twice
- **THEN** it returns identical parameters, without touching Three.js objects

#### Scenario: Five times of day
- **WHEN** the player, who looks south, sees the five stops of a race
- **THEN** the light comes high from the west at 18:00, low from the north-west at 21:45, from lamps under a dark sky at 1:30, low from the north-east at 6:20 with the garages throwing a long shadow, and high from the south-east at 12:30

#### Scenario: Looks of the hours
- **WHEN** pictures of the five stops are laid side by side
- **THEN** everybody can tell afternoon, dusk, night, dawn and noon apart, shadows agree with the sun, and headlights, lamps and lit windows are on when it is dark

#### Scenario: Fair at any hour
- **WHEN** the contrast of dirt against clean glass is measured from the hood at all five
- **THEN** it is nowhere more than 20% weaker than at the present dusk

### Requirement: Performance budget
The scene SHALL render with fewer than 100 draw calls from either pose, at most one shadow-casting light, and static scenery merged into few meshes.

#### Scenario: Draw calls
- **WHEN** a frame is rendered from the standing pose or the hood pose
- **THEN** the renderer reports fewer than 100 draw calls and at most one light casts shadows

### Requirement: Arrival and departure
The car SHALL come along the driving lane, turn into the box within 3 to 5 seconds, brake and stand straight at its mark. It SHALL turn out and drive off at pit speed, seen until far down the lane. It SHALL point where it drives, front wheels steering, wheels turning with its speed, and pass through no crew, equipment, neighbour or player. The resting view SHALL follow the arriving car part of the way on a narrow screen, and turn after the leaving one unless motion is reduced.

#### Scenario: Stopping at the mark
- **WHEN** the car has stopped
- **THEN** it stands exactly where the hood pose expects it and does not move until it is released

#### Scenario: Seen coming in portrait
- **WHEN** the car drives in on an upright phone
- **THEN** it is in the picture from the way in on, and a drag by the player still turns the view as usual

#### Scenario: Seen leaving
- **WHEN** the car turns out and drives away
- **THEN** the view turns after it evenly over about two and a half seconds, letting go of the player's own turn, so that the car is in the picture until it is far down the lane, also while the results come up

#### Scenario: Drag during the departure
- **WHEN** the player drags while the car leaves
- **THEN** the turn stops where it is, and the view is the player's from then on

#### Scenario: Reduced motion
- **WHEN** the device asks for reduced motion
- **THEN** the view does not turn after the leaving car

#### Scenario: Turning in and out
- **WHEN** the car arrives and later leaves
- **THEN** it is seen in the driving lane first, crosses the painted band into the box, and crosses the band again into the lane when it leaves, without sliding sideways

### Requirement: Air jacks
Right after the car has stopped, its built-in air jacks SHALL lift it by 6 to 12 cm with a quick, soft movement; wheels SHALL only be changed while it is up. It SHALL be let down again before the crew is done. The view of a player on the hood SHALL move with the car, and aiming at the windscreen SHALL stay exact during the movement.

#### Scenario: Cleaning while the car goes down
- **WHEN** the car is let down while the player wipes
- **THEN** the view sinks with it, and the cloth stays at the point the player touches

#### Scenario: Jumping on while it goes up
- **WHEN** the player jumps on at the moment the car stops
- **THEN** they land on the raised hood without a jolt

### Requirement: Crew at work
The crew SHALL wait clear of the car's path, step up when it stands, work with moving wheel guns and the fuel hose connected for the length of the stop, and step back when they are done. While the player then still keeps the car waiting, one of them SHALL pat the car beside the windscreen, seen and heard, until the player hops off. Nobody SHALL be in the car's path when it leaves.

#### Scenario: Seen from the hood
- **WHEN** the crew finishes while the player is on the hood
- **THEN** the mechanics have stepped back within one second, and a hand pats the car next to the windscreen, twice and again after a pause, in view in portrait and landscape and never on the glass

#### Scenario: Making room
- **WHEN** the player hops off after the crew is done
- **THEN** the patting ends, and the crew member is clear of the car before it moves

### Requirement: Layers of the pit lane
From the garage outwards the player SHALL recognise: garages with panels and number boards under a glazed gallery and a grandstand with a large sloping roof lit from below; steel trusses with lamps and hose booms over light concrete; a wide yellow and blue band; dark asphalt with double dashed white lines; the pit wall with stands and fence; the main straight and open grandstands with people. Neighbouring boxes SHALL continue into the distance.

#### Scenario: Beside a photograph
- **WHEN** a picture from the standing pose is laid beside photographs of the pit lane of Le Mans at dusk
- **THEN** a person who knows the race recognises the place without being told

#### Scenario: In a narrow picture
- **WHEN** the player stands in front of the car on an upright phone without turning the view
- **THEN** the garage side with trusses and grandstand roof, the band and the lane can be seen beside the car

### Requirement: The car stays the main thing
The surroundings SHALL NOT compete with the car, the crew and the windscreen: the box SHALL be the brightest place, distant parts SHALL lose contrast, and what is reflected or seen past the windscreen SHALL NOT make dirt harder to see from the hood. Red SHALL NOT be used as a fill.

#### Scenario: Cleaning
- **WHEN** the player looks for leftover dirt from the hood pose
- **THEN** it is as easy to see as before the change

### Requirement: Cost of the surroundings
The whole scene SHALL render with at most 36 draw calls and 200,000 triangles in any frame, with one shadow-casting light, and the surroundings SHALL cost no work on the main thread per frame while nothing in them moves.

#### Scenario: Counting
- **WHEN** a whole stop is played in both formats, looking around while standing
- **THEN** no frame has more than 36 draw calls or 200,000 triangles

### Requirement: Look of the crew
Crew members SHALL look like people in loose fire suits: tapered limbs without visible balls at the joints, folds where cloth bunches, belt, cuffs, knee pads, long shoes, and gloved fingers around what they hold. Suits SHALL be clearly darker than the car, with few bright accents, helmets with a wide visor and no visible skin on those at the car. At least two kinds of helmet and visibly different heights SHALL occur. Badges and names SHALL be invented, and red SHALL NOT be a fill.

#### Scenario: Beside a photograph
- **WHEN** a picture of a mechanic at the wheel is laid beside a photograph of the same work
- **THEN** outline, weight and clothing agree, and nothing makes one think of a doll

#### Scenario: Figures and car
- **WHEN** the player looks at the car with the crew around it
- **THEN** each figure can be told apart from the car at a glance

### Requirement: Roles and poses
The crew SHALL include a car controller in front of the car, one person refuelling, one with a fire extinguisher, and two pairs changing wheels. Working poses SHALL be unbalanced and different from each other, with a rounded back, staggered feet and the head towards the work. Feet, knees and hands SHALL stay on what they touch: no sliding, no floating, no hand beside its tool. Limbs SHALL NOT pass through the body, the car or another person.

#### Scenario: Changing a wheel
- **WHEN** a wheel is changed
- **THEN** it is seen being taken off, put down and replaced by a person whose hands are on it

#### Scenario: Waiting
- **WHEN** the crew waits for the car
- **THEN** no two people stand in the same way, and each moves a little

#### Scenario: Clear way
- **WHEN** the car comes in or leaves
- **THEN** the car controller and all others are out of its way and out of the player's way

### Requirement: Cost of the crew
With the crew at work the whole scene SHALL stay within its limits of draw calls and triangles, and moving the crew SHALL take at most 2 ms per frame on the main thread without allocating.

#### Scenario: Busiest moment
- **WHEN** all wheels are being changed while the player looks at the whole car
- **THEN** draw calls, triangles and time are within the limits

### Requirement: Signals at the end of the stop
Each gun mechanic SHALL raise a hand clearly above the head for about 3 seconds when the second wheel is tight, and again when the fuel hose is off, then until the car controller lifts the board. Both hands SHALL be up before the car is let down. The car controller SHALL look at the mechanics and hold the board in front of the car until all are done and the player is off the car, and SHALL lift it before the car moves.

#### Scenario: In time
- **WHEN** a stop ends and the player hopped off in time
- **THEN** both hands are up first, then the car is let down, then the board is lifted, and then the car goes

#### Scenario: Player still on the car
- **WHEN** the crew is done and the player goes on cleaning
- **THEN** the hands stay up and the board stays down until the player is off

#### Scenario: No arms for an empty box
- **WHEN** the car has left the box
- **THEN** no arm is up any more

### Requirement: Changing the tyres in pairs
Two pairs SHALL change the wheels, one at the front and one at the rear, each a gun mechanic and a tyre carrier. Both SHALL start on the garage side and change the wheel there first, then the one on the lane side. The gun mechanic SHALL loosen the nut, pull the old wheel off, and tighten the new one. The carrier SHALL put the new wheel on, carry the old one to the garage side, and bring the next new one to the other side.

#### Scenario: One wheel
- **WHEN** a pair changes a wheel
- **THEN** gun, old wheel off, new wheel on, gun follow each other, each done by the right person with the hands on gun or wheel, and the old wheel is carried away and does not stay beside the car

#### Scenario: To the other side
- **WHEN** the first wheel of a pair is tight
- **THEN** the gun mechanic walks round the car with the gun and starts at the other side as the carrier arrives there with the next wheel, and nobody waits there for long

#### Scenario: Around the player
- **WHEN** the pairs go round the car while the player stands beside it, jumps on or hops off
- **THEN** nobody passes through the player, the car, another person, a hose or the board

#### Scenario: Ways of the wheels
- **WHEN** the stop is over
- **THEN** four new wheels are on the car, four old ones lie or stand on the garage side, and no wheel appeared or vanished in view

### Requirement: Board of the car controller
The board SHALL look like those used at Le Mans: a black board with rounded corners with the team's name and number, a long red arrow with a black edge pointing down from it, and a pole fixed at its side. While the car arrives and stands, the arrow's tip SHALL be close to the ground in front of the car, easy to read for the player; to release the car the controller SHALL swing it up and away. This arrow is the one exception to the rule that red is not used as a fill.

#### Scenario: Beside the photograph
- **WHEN** the board is laid beside the user's photograph
- **THEN** shape, proportions and colours agree, with the invented team and its number

### Requirement: Pace of the crew
Mechanics SHALL jog whenever they go more than two steps, with a wheel too, and SHALL work briskly. They SHALL go on to the second side at most 1.5 seconds after the first wheel is tight, so that both pairs are done well before the refuelling, which takes longest. Longer stops SHALL NOT make them slower.

#### Scenario: Round the car
- **WHEN** a pair changes sides
- **THEN** it jogs at 2 to 3.5 m/s with both feet off the ground for a moment in each stride, speeds up and slows down believably, and is there within about 2.5 seconds

#### Scenario: Waiting for the fuel
- **WHEN** all wheels are tight and fuel still flows
- **THEN** each gun mechanic has raised a hand when done, has lowered it after about 3 seconds once the controller has nodded, and waits like the carriers clear of the car; when the hose is off both raise a hand again, and only then is the car let down

### Requirement: Small mishaps
In every stop one to four small things SHALL go wrong at the wheels, at least one of them at a gun, chosen from the seed of the stop: the gun does not catch when loosening or tightening and has to be put on again; the old wheel sticks and has to be rocked loose; the new one does not go onto the hub at first. Each SHALL cost 0.5 to 1.5 seconds, be seen and heard, and move the rest of that pair's work. The length of the stop SHALL NOT change.

#### Scenario: Gun does not catch
- **WHEN** this mishap happens
- **THEN** a rattle clearly different from a working gun is heard over the noise of the pit, the mechanic takes the gun well back, sets it again and the second burst works; a player notices it without knowing of it

#### Scenario: Putting on a wheel
- **WHEN** any new wheel is put on
- **THEN** it is wiggled onto the hub, a little every time and clearly longer when it goes wrong

#### Scenario: No two stops alike
- **WHEN** ten stops with different seeds are watched
- **THEN** kind, place and moment of the mishaps differ, and "Same again" repeats those of its stop

#### Scenario: Bad luck
- **WHEN** all mishaps meet one pair
- **THEN** it still has its hand up before the car is let down

### Requirement: Surroundings for the replay
The surroundings SHALL be complete for all places of the replay's cameras. What the player can never see SHALL still cost nothing while playing: it SHALL be made before the first replay without a pause of more than 50 ms, and shown only in replays. During a replay the scene SHALL stay within 36 draw calls and 210,000 triangles.

#### Scenario: From the other side
- **WHEN** a replay shows garages, wall and neighbours from any of its angles
- **THEN** there are no holes and no missing backs

#### Scenario: While playing
- **WHEN** a stop is played after a replay was watched
- **THEN** draw calls and triangles are as before it

### Requirement: Ends of the pit lane
Pit lane and main straight SHALL go on believably as far as they can be seen. To the south, where cars come from, the pit entry SHALL come out of a right turn off the track. To the north the lane SHALL run on past the end of the pit wall and SHALL follow, with the track, a very wide right turn with gravel on its outside, fences, stands, trees and low hills. A tall leaning sign SHALL stand at the end of the pit wall and an arch over the lane, with invented names only.

#### Scenario: Looking along the lane
- **WHEN** the player looks south or north from any pose, during arrival and departure, in both formats
- **THEN** no end of the ground, no gap and no thing hanging in the air is seen

#### Scenario: Beside the photographs
- **WHEN** pictures towards both ends are laid beside the user's photographs and satellite pictures
- **THEN** turns, widths, order of the surfaces and the main landmarks agree

#### Scenario: From the replay's cameras
- **WHEN** any camera of the replay looks along the lane
- **THEN** the same holds

### Requirement: Way of the car beyond the box
The arriving car SHALL come into sight in or out of the entry turn, and the leaving car SHALL drive into the exit turn, leaning on its steering, until it is hidden or too small to notice. Timing of arrival, stop and departure SHALL NOT change for the player.

#### Scenario: Driving off
- **WHEN** the car has left the box
- **THEN** it follows the lane, does not vanish while it can be seen, and is not in the scene any more when the next stop begins
