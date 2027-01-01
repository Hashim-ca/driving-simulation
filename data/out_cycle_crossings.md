# Starting speed on the Second Street cycle track

[San Francisco Public Works](https://sfpublicworks.org/project/second-street-improvements-project) describes one-way tracks in both directions, including work between Bryant and Brannan. The northbound line in the game follows [the Second Street survey](out_second_track.md).

For scale, [FHWA-HRT-05-137, chapter 5](https://www.fhwa.dot.gov/publications/research/safety/pedbike/05137/chapter5.cfm) reports 443 adult bicyclists averaging 20.62 km/h (5.73 m/s), standard deviation 5.49 km/h. Most study segments had at least 0.80 km without intersections or turnouts. These were shared paths elsewhere. They give little evidence about braking at a SoMa signal or the speeds of scooters and electric bikes. A single cyclist at 28 km/h is plausible. Five at exactly that speed, all immediately braking, drew attention.

## Reproduction

Use the initial traffic in `node tests/riders.js 200` before its 30 s warm-up (34 motor vehicles requested, no pedestrians). For the first second, call `away()`, `Sim.placeAll(P)`, then `Sim.step(1 / 60, P)` 60 times with the observer fixed at (170, −139) m. Speeds below are game measurements.

At 0a06a1d, 8 of 12 riders exceeded their own cruising pace at placement. All five cyclists heading north on Second started at 7.84 m/s, 70% of the road speed cap. Their individual targets ranged from 5.33 to 5.88 m/s. The rider at (284.10, −201.95) m was 40.08 m from the end of the link approaching Bryant. After one second that rider had slowed to 6.55 m/s.

Placement and re-entry share the same rule. Use the lower of the existing initial speed and the rider's assigned pace. Keep the existing 4 m/s ceiling within 40 m of the end of the link. These thresholds and the variation by rider are game assumptions. Slower entries can shift arrival times, gaps and subsequent traffic choices. No extra random draw or per-step calculation is needed.

With the cap, 0 of 12 exceeded their pace. All five on Second held their own 5.33–5.88 m/s through the first second, including 5.37 m/s approaching Bryant. An electric bike re-entering on Second reached the one-second sample at 5.81 m/s against a 5.81 m/s target, previously 7.71 m/s.

In `node tests/flow.js 4` (four locations, 16 simulated minutes), mean motor speed went from 5.21 to 5.11 m/s and junctions passed per hour from 3,206 to 3,083. Both runs had zero stuck or overlapping vehicles and 0.10 hard brakes/km. The traffic mix also changed, so this single run cannot isolate an effect on capacity.

## A false start in the rider test

With the revised speeds, approach 111 of seed 5 placed the stationary player at (243.36, 134.08) m on Townsend. An SUV at (239.63, 133.52) m going 8.19 m/s was only 3.77 m away, already overlapping the player. The impact launched the car at about 4.8 m/s in the first frame with automatic braking already on. It touched the waiting cyclist. Keep the test's ordinary 7 m clearance to motor traffic during creeping starts too. Only riders need the shorter 3.6 m exclusion radius. This changes the sampled encounters. The test still counts every contact after placement and does not establish safety when a vehicle materializes inside another.
