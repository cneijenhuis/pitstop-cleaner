# Design

- **All in code** with Web Audio, like the tools: noise, oscillators and filters. No files, works offline, no licences.
- **Pure scheduling** in `src/audio/`: a seeded generator hands out events (kind, time, strength, side) and passing groups; the audio layer only plays them. Tested without audio.
- **Crowd**: several bands of noise around 300 to 2500 Hz whose loudness wanders slowly and independently; a cheer lets the upper bands swell for two to four seconds. Muffled, since it is 40 m away.
- **Garages**: a low hum, murmur without words, single events through a low-pass filter and a short, simple echo.
- **Passing cars**: a sum of harmonics with slight roughness (four engine types chosen by the user by ear: a hoarse V6 turbo, a rougher one, a flat six and a very deep V8, which is also the own car; engines firing more than about 460 times a second sounded synthetic and were dropped) plus tyre and wind noise. Position on a straight line about 25 m away at 60 to 80 m/s; distance, side and pitch (Doppler, about 1.25 down to 0.8) follow from it. The side takes the player's view direction into account; the player mostly faces along the straight, where true hearing would leave a car on one side throughout, so the sweep is turned towards left and right. Each car's voice is planned whole when it sets off and removed when it has gone, at most five at a time.
- **Own car and crew**: pure functions of `RoundMoment` and the timetable in `src/round/stop-plan.ts`, which the picture follows too: jacks up (hiss), four guns loosening and tightening, wheels off and on (dull knocks), fuel, jacks down (hiss and thud), ignition; engine pitch from the speed. The engine is switched off during the stop, as the rules demand while refuelling, and starts again just before it leaves: a useful signal that the car is ready.
- **Balance**: groups for tools, own stop, background and passing cars, each with its own level; background and cars step back a little while a tool is used. A limiter (a soft clipper that leaves everything below -3 dBFS alone, so no make-up gain) at the end.
- **Short sounds** (gun, knocks, fuel, beeps) are worked out sample by sample once and played from buffers. What lasts is cut to end with its stretch and short sounds play only within 0.05 s of their time, so that a stall or a sleeping page leaves nothing running and nothing late.
- Phone speakers hardly play anything below 400 Hz: engines need strong harmonics above that.
- Audio nodes cost processor time on the audio thread: measured with everything playing; target under 5% on this machine.

## Risks

- Synthetic engines can sound like a mosquito or a lawnmower. Judged by ear by the user; levels and character are constants in one place.
