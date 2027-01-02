# Emergency separation at B308 and B013

The [matched replays](out_deflection.md) start one pedestrian update before the closed landing. The arriving player pose is fixed. The two cases came from discarded forecast experiments. They are regression fixtures for the final correction, not evidence of how often this happens in normal play.

## Scale and sources

- [FHWA, section 2.1 and figure 2](https://www.fhwa.dot.gov/publications/research/safety/pedbike/98107/section2.cfm) recommends a 50 × 60 cm standing ellipse. The existing game circle has diameter 56 cm. The 6 cm pressed clearance and 3 mm tolerance in `press` are simulation assumptions, unsuitable as estimates of human thickness.
- [Manufacturer dimensions, page 3](https://newsroom.porsche.com/dam/jcr:1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf) give 4,572 × 1,900 mm before mirrors. For all measurements I used the game's safety rectangle, twice the half lengths in `sim.js`, 4.56 × 1.90 m. Gap is signed distance from the centre to that rectangle less 0.28 m.
- [DataSF building footprints](https://data.sf.gov/d/ynuv-fyni) derive from a 2010 model. I converted longitude and latitude with the origin, metre scales and rotation in `data/tools/geo.py`, rounding to the game's centimetres. The [B308 query](https://data.sf.gov/resource/ynuv-fyni.json?%24where=within_circle%28shape%2C37.781665%2C-122.395217%2C30%29) gives area 16267 with vertices (65.19, −242.59) and (75.43, −242.62) m. [Areas 5770 and 6370](https://data.sf.gov/resource/ynuv-fyni.json?$where=area_id%20in%20(%275770%27,%276370%27)) give the B013 corner (−290.16, −217.60) m and shared vertex (−290.99, −217.70) m. The game simplifies the outline. I used its actual wall segments and the 0.5 m flood grid in `city.js` for clearance. A closed cell can begin before the wall.

## Choice of displacement

Both walkers are past the front bumper but still inside the clearance band after their own motion. The six existing candidates miss a diagonal exit. When none is within half a metre, the old sideways correction can put the walker inside a building.

For a closed sideways exit beyond either bumper and between the sides, let c be the distance past the end. The old sideways position lies 0.30 m beyond the side and c past the end. Its distance to the corner is hypot(c, 0.30). Move out to that distance past the end, then search in both directions parallel to the bumper in 1 cm increments. The first feasible sample minimizes displacement on that sampled line. Moving farther along the car axis or around a rounded corner is outside this search. Retaining the old corner gap can cost more movement than using the minimum body radius.

Require a shorter move than the sideways exit and under 0.5 m. Check the landing for crowding and use the existing pressed clearance, parked car, ground and open cell checks at the endpoint and every centimetre along the correction. Sampling can miss very short intersections. If no candidate survives, car separation still takes priority. This preserves the existing fallback, including its risk of a closed landing elsewhere. No prediction, car motion or safety constants change.

## Matched results

Compared with bb091d4 using the unchanged inputs from 06b821b. Coordinates are metres, +x toward the bay and +z toward King. Each row covers one 1/60 s update. Correction starts after the clip and sidestep. It differs from total movement since the previous frame.

| Case | Before correction x, z | Old landing x, z | Revised landing x, z | Correction (m) | Body gap both (m) |
|---|---|---|---|---|---|
| B308 | 66.01017, −242.76417 | 65.54594, −242.06976 | 66.19272, −242.75039 | 0.8353 → 0.1831 | 0.0820 |
| B013 | −290.09483, −217.39044 | −290.45227, −217.14944 | −290.10001, −217.68433 | 0.4311 → 0.2939 | 0.0258 |

Both landings changed from closed to open. Corrections fell 78% and 32%. The 2 µm allowance in the test covers the recorded six-decimal coordinates. Sampling the correction at 1,001 evenly spaced points against the recorded finite wall segments gave minimum centre distances of 0.15745 and 0.05850 m. B013 starts pressed against the wall and ends 0.10349 m away. B308 lands just 0.39 mm inside the open grid boundary. A different input can select the next sample.

Matched plan views from the Node replay, 5 cm per column and 10 cm per row, +z down. Each pair uses the same player and map. `#` is the car rectangle, `X` a closed cell, `s` the previous frame and `o` the landing. The grid is too coarse to infer body clearance.

```text
B308 before                B308 after
#############              #############
############               ############
###########                ###########
#########      s           #########      s o
XXXXXXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX
XXXXoXXXXXXXXXXXXXXXXXX    XXXXXXXXXXXXXXXXXXXXXXX

B013 before                B013 after
XXXXXXXXXX                 XXXXXXXXXX
XXXXXXXXXX                 XXXXXXXXXX   o
XXXXXXXXXX          ###    XXXXXXXXXX          ###
XXXXXXXXXX   s   ######    XXXXXXXXXX   s   ######
XXXXXXXXXX     ########    XXXXXXXXXX     ########
XXXXXXXXXX  ###########    XXXXXXXXXX  ###########
XXXXXXoXXX    #########    XXXXXXXXXX    #########
XXXXXXXXXX     ########    XXXXXXXXXX     ########
XXXXXXXXXX      #######    XXXXXXXXXX      #######
XXXXXXXXXX        #####    XXXXXXXXXX        #####
XXXXXXXXXX         ####    XXXXXXXXXX         ####
```

## Checks and cost

Run `flock /tmp/lock node tests/avoidance.js` and `flock /tmp/lock node tests/clear.js 200 SEED`. The default replay requires both open landings and retains the earlier gap and displacement checks. B104 remains at 3.2 mm minimum gap, 12 corrections over 9 cm and 62.53 m/s peak. The optional `--strict` condition still fails there. The revised corrections also exceed 9 cm. Neither is a human-speed solution.

The search uses scalar locals and existing neighbourhood storage. In an isolated Node check I alternated the old and revised push functions on the two recorded neighbourhoods, with level ground, no traffic or parked cars, and a single grid boundary per case. Both reproduced the measured displacements. Median times over three batches of 5,000 calls after one warm-up batch were 5 → 19 µs for B308 and 8 → 46 µs for B013. These timings exclude gathering nearby geometry and full city queries. No browser, rendering or phone measurements.

Across 200 approaches per seed, both runs reported zero touches and zero wall entries. Minimum gaps, large corrections, peaks and brake shares matched the [recorded baseline](out_deflection.md). These aggregate runs do not establish a reduction in the frequency of closed exits.

| Seed | Minimum gap (m) | Corrections over 9 cm | Peak (m/s) | Auto brake | Mean pedStep (ms) |
|---|---|---|---|---|---|
| 5 | 0.003 | 12 | 62.5 | 34.6% | 0.299 |
| 2027 | 0.009 | 2 | 23.4 | 34.8% | 0.292 |

The standalone replay took 31.36 s and 648,532 KiB peak RSS including the Node city build (Node 24.24.0, GNU time, shared host).
