# A van looking for an address

A courier slows alongside an occupied kerb, puts the hazards on and waits for a moment before going on. In the adjacent lane a driver who has room can go by. The next one might have to wait. A beep from behind can shorten the stop.

## What is known

- [Parking observations](out_real_truth.md#kerbs-and-parking) count 358 double-parking tickets in these blocks since June 2025. They establish that it happens here. They do not measure the time spent standing.
- [Traffic notes](out_traffic.md#facts) link the city's observations about deliveries and occupied loading space. The six stationary vans and trucks in `DOUBLE` are still there. This is a separate, brief stop in traffic.

## What is assumed

All distances, timings and frequencies below are choices for the game. The driver stays in the van. A whole unloading round takes much longer.

- At most once in 65 to 100 seconds, a vehicle already being brought up the road by `company` can be a van. Its normal lane must have parked vehicles to its right, no bus stop, and space away from corners and crossings. The destination is 40 to 77 m up that lane and at least 38 m from the far end. The full length of the van is checked for a 2.25 m buffer from bike paths, with the stop at least 13 m from a crossing. Drivers already parking, picking up passengers or making a delivery and vehicles disabled by a crash keep their place.
- The van signals right within 46 m and puts the hazard lamps on within 32 m. It slows with the ordinary following model. A queue that prevents it reaching this stop for 28 seconds cancels the plan. Damage takes priority too.
- The driver looks for the address for 7 to 12 seconds on a single lane, 13 to 18 seconds where passing is possible. After the first 3 seconds a horn from behind can cut that to a further 3 to 4 seconds. The left indicator comes on for the last 1.5 seconds.
- The driver immediately behind can signal and merge left early if going straight, with room to finish the move. The usual checks on both lanes still apply after signalling. A blocked driver stays in line. Nobody needs to go over the centre line, onto the pavement or through the bike lane.
- Once the van is within 6 m of the stop and below 2.5 m/s, passing drivers ease off the throttle. They aim for the same speed they would use past a crash. They keep watching for two seconds after release, longer if someone is still crossing. They check where a walker or rider within 13 m may be up to 1.25 seconds ahead and use the normal following brake to yield. The van's own driver checks too as the van starts moving.

Run `node tests/delivery.js` for a dispatch on Bryant, a pass, a queue, a horn and pedestrians and cyclists crossing at four update rates. It also checks that a person pausing in front of the van can finish crossing before it moves off. The test uses the real city and holds the surrounding traffic fixed between runs.

## Flashers

Each vehicle has its own clock for turn signals and hazards. The first flash comes on immediately. Both sides of a van blink together, and a car keeps the same beat as it pulls out of a parking space. The assumed rate is 82 to 92 flashes per minute. The rate varies with the trip without using any of the random choices that control how traffic moves. Run `node tests/indicators.js` to check timing, recycling, parked vehicles and pause.
