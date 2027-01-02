# A second jump at Fourth near Bryant

## Evidence and scale

- [Li et al., section 3.3.1 and figure 5](https://www.frontiersin.org/journals/bioengineering-and-biotechnology/articles/10.3389/fbioe.2021.783003/full) measured pelvis motion during avoidance. Their backward group took about 1 s to go from 1 m/s forward to 1 m/s backward. The forward group went from about 1 to 2 m/s. These observations support checking the transition between moves. They do not establish safe jump speeds or a universal stopping time.
- [FHWA, Capacity Analysis of Pedestrian and Bicycle Facilities, chapter 2](https://www.fhwa.dot.gov/publications/research/safety/pedbike/98107/section2.cfm) recommends a 50 by 60 cm standing ellipse for design. The game's 28 cm radius is an existing circular approximation. It represents neither outstretched limbs nor the space needed for comfortable walking.
- [San Francisco Building Footprints](https://data.sf.gov/d/ynuv-fyni), records 201006.0005770 and 201006.0006370, read from the [city API](https://data.sf.gov/resource/ynuv-fyni.json?$where=area_id%20in%20(%275770%27,%276370%27)). With the rotation and origin in `data/tools/geo.py`, nearby vertices round to (−290.16, −217.60) and (−290.99, −217.70) m. These match B013 and B015 in `src/city.json`. The city describes footprints derived from a 2010 model. The wall segments below measure the game, not a survey of today's street.

## Replay

On 3fa0b8d, `node tests/clear.js 500 5` reported one wall entry with no car contact. Approach 161 (chasing, initial speed 22.805 m/s), pedestrian index 2, frame 129 counting from zero, 60 frames/s with two physics steps per frame. The center moved from (−290.403, −217.835) to (−290.376, −217.748) m. This 9.16 cm step (5.50 m/s) crossed the z = −217.75 m cell boundary. The player was moving at 10.79 m/s.

`City.open` rounds to the nearest 0.5 m grid point. The first closed cell came before the center crossed the wall. At frame 129 the center was already just 0.160 m from the segment (−314.42, −216.19) to (−290.16, −217.60) m. The other face runs from that corner to (−289.39, −193.28) m. Both are returned by `City.near`. Distances here are Euclidean to the closest point on a finite segment, including its ends.

The second jump started at frame 119 with a nominal 2.30 m reach, rate 1.6 and inherited velocity (−1.429, +2.766) m/s in clip time. The first three emergency corrections shifted its origin from (−290.270, −218.455) to (−290.344, −218.367) m. Both the old landing check and the tests of ground at the instantaneous sidestep missed the intervening arc. The center crossed the first face between frames 130 and 131 and emerged through the second between 136 and 137. Five closed samples, frames 129–133, count as one entry. No grid or counter change is needed.

## Correction and tradeoff

At each active step, use the closest point on each nearby segment to get the outward direction from the wall to the previous center. Allow motion toward it up to the remaining radial clearance, preserving motion parallel to the wall. If already pressed closer than 28 cm, allow no further inward movement from the clip. Move the clip origin and landing by the same correction so the next sample cannot spring back. The brake, emergency sidestep, final separation from the car and decision to jump are unchanged. Vetoing a sidestep on the strength of a future wall conflict can leave too little room for the car.

This adds one local segment query per active step, with a shared callback and no new per-step objects. A tangent at the previous position can shorten a stride near a wall end. Contact with multiple walls is resolved in segment order. This is a constraint on the simulated center, not a guarantee about hands, feet, every emergency push or a physically realistic flight.

## Checks

The random run diverges when an earlier encounter changes, so approach 161 on the revised build is a different drive. For a matched measurement I recorded the original player poses and velocities, replayed the forecast from frame 0 and started the pedestrian at the end of frame 118. I isolated the movement and car separation routines against the two B013 segments above and B015 from (−290.90, −232.86) to (−290.99, −217.70) m, with level ground and no bystanders. The original center coordinates matched the full run exactly at all 52 samples from 119 through 170. Both paths matched through 127. The committed regression starts there with rounded values, the real city and a distant stationary car. It checks each step and requires a finish beyond the corner, body clearance and speed.

Measured over frames 119–170, with car gap measured from the 28 cm circle to the oriented 4.56 by 1.90 m test rectangle.

| Quantity | 3fa0b8d | With wall constraint |
|---|---:|---:|
| Path length (m) | 2.767 | 1.970 |
| Minimum sampled center distance to wall (m) | 0.010 | 0.280 |
| Minimum car gap (m) | 0.068 | 0.068 |
| Peak step speed (m/s), frame 120 | 6.852 | 6.852 |
| Peak step speed after frame 127 (m/s) | 5.602 | 5.245 |
| Center at frame 132 (x, z in m) | −290.284, −217.486 | −290.307, −217.872 |

The original path crossed the segments between samples, so its continuous minimum was zero. The unchanged early peak exceeds the test's 5.6 m/s reporting threshold. The corrected path comes closer to the car during the turn (minimum gap after frame 127 falls from 0.166 to 0.144 m). The full-city fixture checks the radius within 1 nm for floating point roundoff.

## Stress and cost

`node tests/clear.js 500 5` and `node tests/clear.js 500 2027` cover 30 simulated minutes each. I used a temporary copy with extra frame logging for seed 5. These are replay totals, not matched pairs of approaches.

| Build and seed | Contacts | Wall entries | Closest car gap (m) | Frames pushed over 9 cm | Frames over 5.6 m/s | Automatic brake | Mean pedStep (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| 3fa0b8d, 5 | 0 | 1 | 0.000 | 0 | 81 | 32.2% | 0.292 |
| Revised, 5 | 0 | 0 | 0.033 | 0 | 40 | 31.5% | 0.285 |
| Revised, 2027 | 0 | 0 | 0.006 | 7 | 66 | 32.3% | 0.288 |

`node tests/folk.js` passed 1,968 moves on 18 figures. `node tests/flow.js 4` measured 5.11 m/s mean speed and no stuck or overlapping vehicles in 16 simulated minutes. The Node timings on a shared host do not establish a speedup or phone frame time. No renderer, shader or asset changes. No browser or device measurement.

Seed 2027 remains a stress limitation. A 57 mph swerve (approach 97) and 58 mph straight approach (388) triggered emergency pushes, up to 0.405 m in one frame, with peak observed movement of 23.4 m/s. A second run counted each step changed by the wall callback from the start of each approach. Neither approach had any correction for any pedestrian through the last push. This isolates the immediate cause to the existing separation behavior, though earlier moves can change the subsequent random encounters. These speeds are implausible. The test thresholds and emergency protection remain intact.

## Recess at B290

Independent review found a second case in the game geometry. A synthetic 9 cm step from (146.699813, −196.817164) m by (−0.088271, +0.017558) m starts with 29 cm clearance. Sliding along the second face reduced clearance at the first to 24.68 cm. The fixture in tests/clear.js failed on that single-pass correction. After a slide, check the same tangent planes again and shorten the displacement toward the starting point as needed. Both ends of the shortened step satisfy each earlier plane, so every point between them does too. This keeps at least the 28 cm model radius in this fixture and still permits movement.

Only corrected steps incur the second query. The 500 approaches with seed 2027 still had no contacts or wall entries, with the same seven large emergency pushes and 6 mm minimum gap. This geometric correction can abruptly redirect motion. In the Fourth Street replay the velocity changed by about 3.1 m/s in one frame near the corner. Neither that acceleration nor the artificial B290 step is a measured human response.
