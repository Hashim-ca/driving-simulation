# Road contact: streetcar rails

Looked up and measured on 1 January 2027. Marks: **M** measured, **P** published, **C** worked out here, **A** assumed. "Read" means that the page or file itself was opened.

## What was wrong

`Road.rails` lowered the wheel by 9 mm wherever it met a rail. The groove that `src/street.js` draws is 42 mm wide. A round wheel of 34 cm cannot sink 9 mm between two edges 42 mm apart: that would take a gap of 2 x sqrt(2 x 0.34 x 0.009) = 156 mm. The number had no source. On 4th Street it now and then took a wheel off the road (2 of 60 crossings at 25 mph), and it unloaded the wheels on one side for as long as they ran along a rail.

## What was read

| Fact | Value | Mark | Source |
|---|---|---|---|
| Groove of rail 59R1 (Ri59), width C2 in the drawing | 42.00 mm | P | [1], page 3, drawing and table |
| The same of 59R2 / 60R1 / 60R2 | 42.35 / 36.00 / 36.35 mm | P | [1] |
| Gap for the flange at light rail crossings in California, typical | 2.5 in (64 mm) | P | [2], chapter 8E |
| Widest gap allowed where a path crosses tracks | 2.5 in (64 mm) | P | [3], "Rail Flangeway Gap", citing Caltrans DIB 82-03, 4.3.6 |
| A tyre swallows short unevenness. What reaches the axle is an "effective road surface", found with two elliptical cams, one behind the other | 10 to 15 mm bumps, 4,000 N, 39 km/h, measured and simulated forces agree closely | M | [4], slides 44 to 57 |
| Size of the cams: length R0 - xi a, height sqrt(R0² - a²), distance 2 xi a; the road height is the mean of the two | R0 free radius, a half the contact length, xi share of the footprint | P | [5], section 2.1, equations 3 to 12 |
| Rails at 4th and King lie in the paving, in concrete | photo of the works, November 2015 | P | [6], photo looked at |

None of these gives the rail section or the width of the groove on King or 4th Street. 42 mm is the width of a common section and what the game draws; that it is right for San Francisco is **A**.

## What a tyre does over 42 mm

| Way | How far the wheel sinks | Mark |
|---|---|---|
| Rigid round wheel, g² / 8R, front 0.341 m and rear 0.362 m | 0.65 and 0.61 mm | C |
| One cam of [5], a 50 to 70 mm, xi 0.6 to 1 | 0.72 to 1.00 mm | C |
| Both cams, the effective road surface | 0.36 to 0.50 mm | C |
| The game before | 9.00 mm | |
| The game now, `SAG` in `src/road.js` | 0.65 mm | C |

Half contact length, footprint share and the plain ellipse (exponent 2) are **A**; the ranges show how little hangs on them. With a gap of 64 mm a round wheel sinks 1.5 mm, still a sixth of the old figure. The rubber that bulges into the groove is left out. Running along a rail a tyre is several times wider than the groove, so there even 0.65 mm is too much.

## Browser and test setup

The comparisons below use the Node world, which already built the tracks before indexing the road. The browser used to call `Road.rails` before `Sim.steps` supplied any paths. It recorded zero steel samples on the 25 mph crossing. With the order corrected, Chromium found all four rails (`python3 tests/shot.py tests/scenes/rails.jsx`). Replaying the level-ground crossing from `tests/potholes.js` against the browser road gave 27, 17, 10 and 8 steel samples at 15, 25, 40 and 60 mph, matching Node. The old 9 mm results below describe the test model only.

## Before and after

The real `Car` and `Road`, 120 steps a second, level street. Largest change of any wheel's load against the same street without rails, as a share of `w.n0`, over 15, 25, 40 and 60 mph (`tests/feel.js`):

| | Before | Now |
|---|---|---|
| Depth under the wheel | 9.00 mm | 0.65 mm |
| Across two rails | 35.0 % | 2.5 % |
| Along, left wheels on a rail | 43.3 % | 2.8 % |

On the real map, straight across both tracks of 4th Street at z = 46, ground held level (`tests/potholes.js`): what the lightest wheel still carries, as a share of `w.n0`. The worn street alone is in both columns.

| | 15 mph | 25 mph | 40 mph | 60 mph |
|---|---|---|---|---|
| Before | 0.27 | 0.25 | 0.24 | 0.24 |
| Now | 0.56 | 0.52 | 0.50 | 0.49 |

Sixty crossings at each speed, each started 2 cm further on and over ten places 1 m apart:

| | 15 mph | 25 mph | 40 mph | 60 mph |
|---|---|---|---|---|
| Before: crossings with a wheel in the air | 0 | 2 | 4 | 3 |
| Now | 0 | 0 | 0 | 0 |
| Before: least share a wheel carried | 0.24 | 0.00 | 0.00 | 0.00 |
| Now | 0.46 | 0.38 | 0.30 | 0.31 |

Steps on steel are the same before and now: 27, 17, 10, 8. The body, jolt and lean figures for potholes did not change; the heading after one moved by 0.001 degrees.

## What stays as it was

Where the rails lie, `Road.on` 5 (steel) and with it the grip of steel, wet or dry, painted lines, every other height in `road.js`, the 120 steps a second. No operation more per step: one constant changed.

## Not settled

- **A real crossing can still thump**, because rail and paving are seldom at one height. No measurement of that was found for these streets, so none was invented. The 9 mm may have stood in for it; if so it has to come back as a step with a source, not as a groove.
- The knock that `w.jolt` hands to the sound at a rail comes from the same height, so the shallower groove should sound quieter than the 9 mm test model. Nobody has listened to it yet.
- The dip is centred on the head of the rail, the drawn groove lies 57 mm further in. At 0.65 mm this cannot be felt.
- Joints between concrete slabs (6 mm) and seams (5 mm) have the same look about them: a round wheel sinks 0.15 mm into a joint of 20 mm. But slabs also stand at different heights, which was not looked up, so they were left alone.
- The doctoral thesis behind this tyre model (Zegelaar, Delft 1998, resolver.tudelft.nl/uuid:c623e3fc-b88a-4bec-804a-10bcb7e94124) and the TCRP 57 track handbook could not be opened from here: only the thesis' record page was read.

## Sources

1. ArcelorMittal, Grooved rails for tramways: https://rails.arcelormittal.com/wp-content/uploads/2023/10/ArcelorMittal-GROOVED-Rails-EN.pdf
2. California MUTCD 2026, chapter 8E: https://dot.ca.gov/-/media/dot-media/programs/safety-programs/documents/ca-mutcd/2026/camutcd-2026-8e.pdf
3. CPUC, Pedestrian-Rail Crossings in California, May 2008: https://files.cpuc.ca.gov/rail/RCEB/Misc/2008%2005%20-%20CPUC%20Pedestrian%20Rail%20Crossings%20Guidance.pdf
4. A. Schmeitz, TNO, MF-Tyre/MF-Swift, 2013: https://publications.tno.nl/publication/34606988/ORSVMS/schmeitz-2013-mftyre-presentatie.pdf
5. Politecnico di Torino, master's thesis, Envelope-Based Rigid Ring Model of E-Scooter Tires. Its own tests are of scooter tyres; only the general equations of the two cams, which it takes from the car tyre work, are used here: https://webthesis.biblio.polito.it/34994/1/tesi.pdf
6. SFMTA, 4th and King works: https://www.sfmta.com/node/13388, photo https://www.sfmta.com/files/teaser-images/2020/01/central_subway_7_-_4th_and_king_finish_11.20.15.jpg
