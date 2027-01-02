# A walker beside Bryant, approaching the corner of a building

**Investigation only.** Both wall probes cleared the matched approach. Each produced a wall entry in a fresh stress run. The prediction and its test were removed.

## What was measured

On 2e6f5b1, `node tests/clear.js 200 5` reaches pedestrian 33 on approach 200. This is a straight steering input, initially 34 mph. The car does not stay on a straight line. At frames 84 and 90 its horizontal velocities are (−10.48, +12.46) and (−2.27, +9.23) m/s. Frames start at zero, with 60 pedestrian updates and 120 car steps per second. Positions are game metres, x toward the bay and z toward King.

The walker initially moves at 1.37 m/s beside a wall. At frame 30 they have accelerated to 1.68 m/s. At 36 they are back at 1.37 m/s. The simulation asks whether a faster walk would clear the car. Once that looks safe, the instruction to hurry expires and the walker returns to their normal pace. The sharp change in car direction leaves little room for a second decision. The jump starts at frame 98 with only 21 cm between the body circle and the car.

The emergency correction exceeds 9 cm in every frame from 101 through 112. The reported peak of 9.6 m/s misses the worst step. The stress harness excludes speeds of 60 m/s and above to omit placements elsewhere in the city. Here the body actually moves 1.04 m in frame 112, including 0.958 m of forced separation. The walker stays active throughout.

## Sources and limits

[Li et al., section 3.3.1](https://www.frontiersin.org/journals/bioengineering-and-biotechnology/articles/10.3389/fbioe.2021.783003/full) report forward pelvis speed increasing from roughly 1 to 2 m/s. Backward avoidance took about 1 s to reverse from +1 to −1 m/s. These laboratory observations motivate checking whether a decision lasts long enough to change position. They do not specify how long to hurry in this street or how to respond to a car deflected along a wall.

The [city footprint query](https://data.sf.gov/resource/ynuv-fyni.json?%24where=within_circle%28shape%2C37.782040%2C-122.394618%2C30%29) returns area 12312. Using the rotation and origin in `data/tools/geo.py`, three vertices round to (132.10, −242.93), (132.04, −237.07) and (131.66, −237.07) m, matching the segments returned by City.near. The [city metadata](https://data.sf.gov/api/views/ynuv-fyni.json) describes footprints from a 2010 model. This verifies the source of the game's corner, not current pedestrian space or the cause of the car's change of direction.

## A false improvement

In a temporary copy I used the existing rush timer to hold the quicker walk until the predicted conflict. A fresh 200 approaches with seed 5 then showed zero large corrections. Earlier changes alter the crowd, random draws and later approaches. Enabling this rule only at approach 200 instead gave 12 large corrections, the same count as before. In that run the near-pass reaction picked a short step and the car arrived faster. I discarded the change.

## Prediction

The car can be deflected even when the walker would clear its current line. On a kerbed surface, look half a car width (0.95 m) beyond a moving walker along the car velocity. If that point is closed, test the car forecast against the walker's present position as well. Request the existing brake if the forecast reaches the 28 cm body circle within the existing braking horizon, at least 1.2 s. The original moving forecast and all escape decisions still ran.

The extra probe is a game assumption. A closed half-metre cell is a warning, not a collision simulation. It can brake unnecessarily if the walker would get clear or the car turns away. It can miss oblique corners and posts. The cutoffs reuse the normal walk test (0.15 m/s), unusual car motion test (1.5 m/s) and braking horizon. The 3 m range allowance rounds up the car half-diagonal plus the body radius. One extra grid lookup and up to 24 forecast samples for qualifying walkers, no new per-frame objects. No changes to wall constraints, last-resort separation, brake force or test thresholds.

## Matched replay

In a temporary test copy I enabled the extra check only for approach 200, after the same 199 approaches. I recorded the player pose, velocity, walker position, clearance, brake request and emergency displacement after each update. The same straight input runs for 216 frames in both cases. Player samples match through frame 25. Braking changes the car path from frame 26. Freezing the original path would prevent the brake from affecting the result.

Sampled car clearance in metres, from the body circle to the oriented 4.56 by 1.90 m test rectangle. Each bar rounds to the nearest 0.25 m. A dot marks positive clearance below half a division.

```text
Frame   2e6f5b1                      With wall prediction
 84     #########  2.252             ########################  5.999
 96     ##         0.470             ##################        4.466
100     .          0.003             ################          3.949
106     .          0.020             #############             3.231
112     .          0.066             ##########                2.544
120     ##         0.592             #######                   1.816
145     ######     1.482             ####                      0.903
```

| Approach 200, walker 33 | 2e6f5b1 | With wall prediction |
|---|---:|---:|
| First frame with Sim.care above zero | 53 | 25 |
| Closest car gap (m) | 0.003 | 0.769 |
| Closest centre distance to the wall (m) | 0.432 | 0.283 |
| Peak speed including frame 112 (m/s) | 62.53 | 2.90 |
| Frames corrected over 9 cm | 12 | 0 |

The walker comes closer to the wall, staying just outside the model radius. The distance is measured perpendicular to the face from (131.66, −237.07) to (131.68, −218.23) m. A temporary regression used a single rounded approach near frame 25, with an isolated walker and two controls. It checked the decision independently of the sequence of random encounters.

## Stress results and decision

Each row covers 200 approaches, 12 simulated minutes, with zero reported car contacts. Run with `node tests/clear.js 200 5` or `node tests/clear.js 200 2027`. The probe distances below are measured along the car velocity from the walker. Both probes gave identical recorded positions and brake requests in the matched replay.

| Seed | Probe | Wall entries | Frames over 9 cm | Reported peak (m/s) | Frames over 5.6 m/s | Brake time | Mean pedStep (ms) |
|---|---|---:|---:|---:|---:|---:|---:|
| 5 | Baseline | 0 | 12 | 9.6 | 23 | 34.6% | 0.307 |
| 5 | 2.28 m | 1 | 1 | 52.5 | 18 | 31.6% | 0.288 |
| 5 | 0.95 m | 0 | 0 | 6.7 | 32 | 32.7% | 0.293 |
| 2027 | Baseline | 0 | 2 | 23.4 | 29 | 34.8% | 0.296 |
| 2027 | 0.95 m | 1 | 3 | 27.7 | 22 | 31.5% | 0.271 |

The longer probe had a 0.84 m correction during a 42 mph swerve on seed 5. With the shorter probe, seed 2027 had corrections of 0.19, 0.24 and 0.43 m during a 53 mph chase. Its baseline had two corrections in a 57 mph swerve. These are different encounters. The summary counts entries into closed cells separately and cannot establish whether the push and the wall entry involved the same person. Neither comparison isolates a causal regression, but neither candidate established wall safety across these runs. All exited successfully because wall entries are reported separately from the failure condition.

The 0.95 m probe passed the isolated brake check near the wall and did not request braking in open space or for a departing car. A matched replay of the wall entries would be needed to separate the effect of the rule from the changed encounters. Node timings on a shared host include run-to-run variation and do not establish a speedup. The visual above uses simulation data. No browser, device or renderer measurements.

The stress summary now includes frames with a recorded separation even above the 60 m/s placement cutoff. It measures simulated displacement, not human running speed. No safety threshold or behavior changed.
