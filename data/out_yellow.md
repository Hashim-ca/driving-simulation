# Braking for a yellow light

## What the numbers mean

- Published timing rules, [California MUTCD 2026, Ch. 4F, yellow change intervals, paragraphs 13c–d](https://dot.ca.gov/-/media/dot-media/programs/safety-programs/documents/ca-mutcd/nmutcd/part4/2026-camutcd-2026-4f-a11y.pdf). For through movements use free-flow 85th percentile speed rounded up to a multiple of 5 mph, subject to the posted or prima facie floor. Without those observations add 10 mph at limits up to 25 mph, 7 at 30 mph or above. This sizes a warning interval. It does not prescribe how a driver brakes.
- Published local practice, [SFMTA, 22 October 2019, signal timing table](https://www.sfmta.com/sites/default/files/reports-and-documents/2019/10/10-22-19_red_light_camera_presentation.pdf). At 25 mph posted the table gives 35 mph for calculation, 3.6 s by the state equation and 4.0 s in San Francisco in 2014. No controller records for these approaches. The game's 3.5 s yellow and 1.5 s all-red are assumptions. Changing them would also move the walk windows and coordination.
- Measured, [NCHRP Report 731, Table 14](https://www.redlightrobber.com/red/links_pdf/north-carolina/NCHRP-Guidelines-for-Timing-nchrp_rpt_731.pdf#page=41). Among 263 observations at 20–30 mph, median brake response 1.02 s, median and 85th percentile deceleration 7.52 and 10.68 ft/s² (2.29 and 3.26 m/s² at 0.3048 m/ft). These rates are not instantaneous peak limits. A simulated driver starts easing onto the brake immediately. Adding a second of delay without revisiting the go decision would consume another 10 m at 10 m/s.
- Measured at higher speeds, [El-Shawarby et al., Evaluation of Driver Deceleration Behavior at Signalized Intersections](https://doi.org/10.3141/2018-05), abstract. At 45 mph, 60 participants and 821 braking events, mean 3.27 m/s², range 1.51–7.47. Useful evidence of variation with time to the line, unsuitable as a target for these slower streets.

## Experiment

Run `node tests/yellow.js` (or set SRC to an older source directory). Real map, first qualifying straight approach on 2nd at Townsend, 3rd at Brannan and Brannan at 2nd, no other traffic or walkers. Assumed sedan, 1.3 s headway, desired speed factor 1, dry. One green step to obtain permission, then the actual phase clock and vehicle controller at 60 Hz. Nominal speeds 9, 10, 11 m/s and front bumper distances 10 through 28 m inclusive in 1 m steps. The green step can change speed slightly. The sample deliberately straddles the decision boundary within reservation range. Equal weighting repeats the same conditions on three streets. These are stress cases, not estimated city frequencies.

Measure entry at the bumper, not when the vehicle centre changes links. Check that the active movement lasts until the rear clears and is released on the following step. At a stop check that the movement was returned. Peak is maximum one-step speed loss divided by step length, including any hard position clamp. Mean is nominal speed divided by time from yellow to rest, including the slow final crawl. Quantiles use nearest index on the sorted sample.

## Why the spike

The decision tests v²/(2g) against 2.7 m/s² for an ordinary driver, with g the bumper distance. After returning permission the following model treats the line as a stationary lead vehicle. Its time headway and closing-speed terms can demand emergency braking even with room left. That also selects a faster pedal ramp (40 instead of 7 m/s³ above 3.5 m/s²). These are simulation assumptions.

Keep the decision. When that line is the nearest constraint, limit the initial demand to the existing ordinary 3.2 m/s² or the rate required over the remaining distance, whichever is greater. Recompute every step, allowing for the existing 0.8 m stand-off (2.1 minus 1.3 m) and flooring distance at 0.1 m for division. This can use more of the approach before slowing. A closer constraint replaces the line, and explicit emergency braking still applies afterwards. No change to riders, rail, autonomous or LONG vehicles, phase lengths, red turns, priority or junction reservations.

## Simulated results

Baseline a776ce8 and change, 171 trials each. Both gave 87 stops and 84 entries, zero red entries, zero reversals. No evidence here for changing who goes. The regression allows up to 3.5 m/s² peak and 0.6–1.0 m stand-off on this grid (assumed tolerances).

| Stops only, min / median / p85 / p95 / max | Before | After |
|---|---|---|
| Peak braking, m/s² | 1.90 / 3.60 / 5.01 / 5.73 / 5.82 | 1.90 / 3.20 / 3.20 / 3.20 / 3.20 |
| Mean braking through rest, m/s² | 1.09 / 1.30 / 1.42 / 1.46 / 1.48 | 1.09 / 1.32 / 1.54 / 1.65 / 1.72 |
| Bumper gap, m | 0.81 / 0.81 / 0.81 / 0.81 / 0.81 | 0.81 / 0.81 / 0.81 / 0.82 / 0.82 |
| Peak over 4 m/s² (flow test threshold) | 33 | 0 |

2nd at Townsend, 10 m/s from 21 m. Each cell gives remaining metres, speed in m/s, signed acceleration in m/s².

| Seconds after yellow | Before | After |
|---|---|---|
| 1 | 12.77, 6.63, −2.76 | 12.00, 7.53, −3.20 |
| 2 | 7.39, 4.30, −2.00 | 6.09, 4.33, −3.20 |
| 3 | 4.01, 2.56, −1.50 | 3.08, 2.06, −1.52 |
| 4 | 2.13, 1.31, −1.00 | 1.65, 0.93, −0.82 |
| 5 | 1.25, 0.55, −0.54 | 1.06, 0.35, −0.38 |
| 6 | 0.92, 0.18, −0.23 | 0.86, 0.10, −0.14 |

`node tests/flow.js`, 24 simulated minutes at 30 Hz, before → after. Mean 5.13 → 5.27 m/s, 3093 → 3193 junctions/h, 0.12 → 0.09 hard brakes/km, no stuck vehicles or overlaps either run. Node 0.115 → 0.112 ms/step on a shared machine. Traffic diverges (driverless share 6.1 → 7.7%), so neither timing nor throughput establishes a speedup. One scratch number reused across vehicles, no new per-step allocations or rendering work. No phone measurement. The sweep covers reserved straight movements only. It cannot establish behavior for every queue, turning conflict, approach speed or time step.

Other checks on the change: `clear.js` (2,000 approaches), `riders.js` (200), `across.js` and `check.js map` passed. The separate `node tests/traffic.js` crash stress test **failed on both builds** (50 crashes, default seed 5). Before: oldhatch near (−288, 231) on the kerb twice. After: hatch near (265, −55) on the kerb twice. Both runs had zero rider knocks and zero vehicles still in trouble at the end. The crashes diverged (77 vs 104 knocks), so equal failure counts cannot prove equivalent collision behavior. No change to the crash test or kerb handling.

## Following the curve after a crash

Parent replay on 7079176, then with the yellow change, reproduced both failures above. Each pair of reports is one car observed in two 20 s counting windows. The Brannan hatchback was nearly stationary, about 3.97 m off its lane. Adding a second set of kerb samples at the stress test's exact offsets still failed. The checker was sampling a different body position from the one the game displayed.

The drawn car follows a chord between two points on the path. The old clearance prediction used the tangent at a single point, including when the path bends sharply under a displaced vehicle. For example, on an assumed circular bend of radius 5 m, the centre of a chord joining points 1.266 m each way along the path is 5 × (1 − cos(1.266 / 5)) = 0.159 m inside the arc. That is enough to cross a boundary of the 0.25 m kerb grid. This is an illustration, not a measurement of that junction.

For scale, [Volkswagen's 2012 Golf dimensions](https://www.volkswagen-newsroom.com/en/the-new-golf-das-auto-international-driving-presentation-2797/the-new-golf-overview-quick-facts-2854) give 2,637 mm between axles over 4,255 mm overall (62%). The game's 4.22 m hatch has 2.58 m between modelled axles in `models/cars.py` (61%). The existing path approximation uses 60%, or 2.532 m. No dimensions were retuned.

The clearance check and the drawn car now sample the same two positions, including lane changes and pulls to the kerb. This costs another path lookup and an angle calculation per prediction. Two scratch vectors are reused. The pose used for drawing, the kerb grid and the crash test thresholds are unchanged. The default 50-crash replay passed with 104 knocks, no rider contacts and no vehicles still in trouble. Trajectories diverge after a different clearance decision, so this replay alone cannot prove that every wheel stays clear.
