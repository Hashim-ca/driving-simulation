# What turns the car on Bryant

At 34 mph with zero steering input the car hits the long face of B104. The kerb comes first. The parked car comes later. The pedestrian forecast extrapolates speed, deceleration, turn and yaw from recent poses. It has no contact solver for the future path. A change in direction this large in 1/60 s invalidates the earlier prediction that walking faster could clear the car.

## Reproduction

On b0ab3cc, log the first record of each new `car.knock` after the two 120 Hz physics steps in `tests/clear.js`, then the pedestrian after `Sim.pedStep`. Seed 5, approach 200, walker index 33. Count frames from zero. The car starts at (148.897, −255.069) m at 15.089 m/s, with 30% gas and no steering. Coordinates are game metres, +x toward the bay, +z toward King. The heading of the velocity is measured from +z toward +x. Positions below are the centre of the test rectangle, offset from the physics origin by `car.aft`.

| Frame | Car x, z (m) | Velocity x, z (m/s) | Body gap (m) | Event |
|---:|---:|---:|---:|---|
| 84 | 134.218, −237.544 | −10.476, 12.465 | 2.252 | Before contact |
| 85 | 134.047, −237.336 | −10.113, 12.475 | 2.005 | Right wheel at kerb |
| 87 | 133.712, −236.921 | −10.072, 12.367 | 1.518 | Last frame before wall |
| 88 | 133.621, −236.724 | −2.442, 9.650 | 1.339 | Right side at wall |
| 90 | 133.567, −236.398 | −2.274, 9.229 | 1.124 | Sliding along wall |
| 98 | 133.309, −235.220 | −2.510, 8.100 | 0.207 | Jump begins |
| 112 | 132.836, −233.511 | −1.411, 6.324 | 0.066 | Largest forced step |

The first wall record starts at physics step 177 (1.475 s from reset). Its normal is (+0.9999994, −0.0010616). The 10.017 m/s closing speed and 5.392 m/s estimated change in the knock record describe one contact. The measured velocity change over both steps in frame 88 is (+7.630, −2.717) m/s. The car meets the wall again at frame 110 and a parked car at 117.

The [city footprint query](https://data.sf.gov/resource/ynuv-fyni.json?%24where=within_circle%28shape%2C37.782040%2C-122.394618%2C30%29) and local rotation are documented in [the earlier investigation](out_earlyavoidance.md). In `src/city.json`, index 423, B104, the segment runs from (13166, −23707) to (13168, −21823) cm. Its right normal (1884, −2) normalized matches the knock. The adjacent 38 cm return has a different normal. This identifies the simulated wall independently of the [2010 footprint data](https://data.sf.gov/d/ynuv-fyni). Neither establishes current street conditions.

The walker moves 1.042 m in frame 112, including 0.958 m of emergency separation. The equivalent 62.53 m/s is a displacement diagnostic. [Li et al., section 3.3.1, figure 5](https://www.frontiersin.org/journals/bioengineering-and-biotechnology/articles/10.3389/fbioe.2021.783003/full) measured human pelvis motion during avoidance, with forward speeds around 1 to 2 m/s. The study does not set the game's clearance or reaction thresholds.

## Matched control

Run `flock /tmp/lock node tests/avoidance.js`. The fixture keeps the real car and the live pedestrian brake coupled. It assigns one walker to loop 23 with the original speed scale and the 1.251 m/s base for walker 33. At frame 50 it supplies the observed near-pass response (look, keep walking) with timers rounded to hundredths of a second. Otherwise the isolated random draw picks a short step and the first brake pulse changes. No recorded trajectory or brake command is fed to the main car.

A second car receives identical controls including the live brake. Only its collision query skips the long B104 face. The pedestrian sees the original city and the first car only. Both player poses and velocities agree through frame 87. At 88 the control still moves at (−10.014, 12.286) m/s. That single face accounts for 7.57 m/s difference along x. Removing a wall for this control would be unsafe as game behavior.

| Frame | Full crowd vx (m/s) | Isolated vx (m/s) | Control vx (m/s) |
|---:|---:|---:|---:|
| 84 | −10.476 | −10.476 | −10.476 |
| 87 | −10.072 | −10.072 | −10.072 |
| 88 | −2.442 | −2.442 | −10.014 |
| 90 | −2.274 | −2.274 | −9.858 |
| 98 | −2.510 | −2.510 | −8.632 |
| 112 | −1.411 | −1.411 | −7.465 |

The original and isolated runs both reach 3.17 mm minimum sampled clearance, 12 steps over 9 cm and 62.53 m/s peak displacement rate. Gap is the signed distance from the walker centre to the oriented 4.56 × 1.90 m rectangle less 0.28 m. The rectangle is the safety test shape, distinct from the car's contact outline.

Measured plan views. Each column is 0.25 m, each row 0.50 m, +z down. `#` samples the safety rectangle, `|` marks the long wall and `o` the walker's centre. The control shows the second car only. The sampled overlap with the line is too coarse to measure contact.

```text
84                      90                      90 without face         112
               ###
             ########
            ##########              ###                     #
          ##########              ########                #####
        ##########               #########              ##########
   |   ##########          |    #########          |   ##########          |
   | ##########            |  ##########           | ##########            |
   |   ######              | #########             ##########              |
   |     ##                |#########             ##########               | ########
   |                       #########             #########                 | ########
   |                       |  ####                 |####                   | #######
   |                       |                       |  #                    |########
   |                       |                       |                       |########
   |o                      | o                     |                       |#######
   |                       |                       |                       ########
   |                       |                       |                       ########
   |                       |                       |                       #######
   |                       |                       |                       |       o
   |                       |                       |                       |
```

## Which steps went into walls

The earlier [probe totals](out_earlyavoidance.md) lacked the encounter identities. To recover them, I instrumented temporary copies of the archived conditions only, recording the pedestrian index, previous open state, jump, player pose and forced movement at each update. The aggregate counts, brake shares and reported peaks matched the earlier runs. These are reconstructions from the description. Neither probe is in the fixture or game.

| Original probe, seed | Approach, walker | Frame | Before x, z (m) | After x, z (m) | Correction (m) |
|---|---|---:|---:|---:|---:|
| 2.28 m, 5 | 169, 3, 42 mph swerve | 151 | 66.078, −242.764 | 65.546, −242.070 | 0.835 |
| 0.95 m, 2027 | 63, 4, 53 mph chase | 104 | −290.097, −217.445 | −290.452, −217.149 | 0.431 |

In each case the walker receiving the largest correction enters a closed cell in that very step. The chase has two preceding corrections of 0.191 and 0.244 m. The local faces are B308 from (65.19, −242.59) to (75.43, −242.62) m and the [B013 corner](out_escape_clearance.md) at (−290.16, −217.60) m. Both final centres are exactly 1.25 m sideways from the car axis. In `push`, when no acceptable candidate is within 0.5 m, the last resort puts the centre 0.95 + 0.28 + 0.02 m sideways without another ground check. Suppressing this move could leave a person inside the car.

The two one-step tests start from the preceding jump and the arriving player pose, rounded to six decimals. As in the corner test in `clear.js`, a held walker isolates the active clip from routing. These cases check separation once the car has arrived. They cannot evaluate how an earlier brake might have altered its arrival. The default test checks body clearance and reports the existing failures, bounding corrections at the observed values rounded up. A changed closed landing more than 1 mm away fails. Use `node tests/avoidance.js --strict` to require zero Bryant steps over 9 cm and both landings open.

## Cost and limits

Two instrumented runs of `tests/clear.js`, 200 approaches each, 216 frames per approach, unchanged simulation. Both had zero reported car contacts and zero wall entries. Times are measured inside the pedestrian update on a shared host.

| Seed | Minimum gap (m) | Steps over 9 cm | Peak (m/s) | Steps over 5.6 m/s | Auto brake | Mean pedStep (ms) |
|---:|---:|---:|---:|---:|---:|---:|
| 5 | 0.003 | 12 | 62.5 | 24 | 34.6% | 0.299 |
| 2027 | 0.009 | 2 | 23.4 | 29 | 34.8% | 0.305 |

The seed 2027 baseline corrections come from approach 97, a 57 mph swerve with a pole strike. An earlier changed decision can alter every subsequent encounter. Aggregate counts alone do not tell us whether a new prediction is safer. No change to prediction, brake force, separation, safety thresholds or runtime cost. The views above are sampled simulation data. No renderer, browser or device measurements.

Two standalone fixture runs gave identical measurements. They took 30.88 and 31.27 s with 682,972 and 638,580 KiB peak resident memory respectively with Node 24.24.0 and GNU time, including the full city build in the Node harness. This is host test cost, unrelated to the phone's loading budget.
