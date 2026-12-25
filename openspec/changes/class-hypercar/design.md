# Design

## Decisions

- **What a class is**: one description behind one interface: id, name, builder of body, windscreen, cockpit and lights, wheelbase and track width, heights of nose and glass, eye position of the driver, places of jacks and fuel port, engine, amount and grip of each kind of dirt. Crew, player, replay and round read it and know no class by name. LMP2 moves behind it first, without any visible change; only then is the Hypercar built.
- **Ids**: `lmp2`, `hypercar`, `gt3`; address parameter `?class=`, like `?track=`. A class is offered once its car is built.
- **Names**: "GT3", "LMP2" and "Hypercar" are the user's decision. No maker, model or team is named.
- **Shape**: modelled closely on one real Hypercar, as the LMP2 is on a real LMP2 (the user's decision). Which one follows from the user's pictures. Livery, number, badges and names are our own.
- **Order of difficulty** (the user asked, agreed): GT3, LMP2, Hypercar, by speed. Size of the glass does not decide it, because effort is area times how firmly the dirt holds, and the second is free to choose.
- **Hypercar dirt** is a little more of everything than the LMP2's, every kind between `LEVELS.normal` and `LEVELS.hard` (the old Hard, which the user found very tough): bugs x 1.4, grip dust .94, rubber .62, bugs .48. Over 50 seeds on its glass the good scripted stop has 95 points (LMP2 100), the best script 94 and at least 91 (LMP2 98), cleaning 99% in 30 s. To be tuned by the user's play. The guide for a practised player is about 95 in GT3, 90 in LMP2, 80 in Hypercar.
- **Hard** (`?hard`) stays for LMP2 only and is not combined with other classes.
- **One car in memory.** It is built when the class is chosen, before the former one is disposed of, behind the same short dark moment as a change of track. If building fails, the former stays.
- **Crew**: the plan is laid out from the wheels, jacks and fuel port of the class. Roles, order, times and mishaps are the same, so that no class has a shorter or longer stop.
- **Hybrid**: the Hypercar leaves on its electric motor with a quiet whine; the engine fires a little way down the lane. This gives the player less to hear, not less time: board, jacks and hose tell the end as on every car.
- **Storage**: LMP2 stays under the two present keys, the other classes get a key of their own, so that an older version used in between loses nothing. A race without a class is one of LMP2.
- **Menu**: track and class have to fit together at 667x375 in the worst case (race elsewhere, new version offered). The user chose design B: a bar with the names of the classes side by side below the track, one tap each, the chosen one filled. On low screens "New version" stands at the bottom left, outside the panel.
- **Sound**: new engines are put on the sound page, numbered, for the user to judge. No playing node is rewired and no channel setting changed; checked in WebKit as well as Chromium.

## Risks

- Moving LMP2 behind the interface can change it by accident: compare pictures pixel by pixel and records number by number, on a normal and on the mirrored track.
- Wider wheel arches may cover glass, cleaner or mechanics from some replay angle: run the visibility tests for each class.
- Budget as before with every car on every track: 36 draw calls, 200,000 triangles playing, 210,000 in the replay.
- A true shape brings real details along: the look reviewer checks that no badge, name or team livery comes with it.
- Pictures for modelling stay in the scratchpad, never in the repository.
