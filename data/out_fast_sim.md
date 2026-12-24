# Loading faster: the simulation, people, cars and trains (24 December 2026)

All times are processor time in node on the shared machine (2 cores, busy). Trust the ratios more than the milliseconds.

## What was done
| What | Before | After |
|---|---|---|
| `Sim.steps`, all of it, on one processor | 1650 ms | 850 to 900 ms |
| the same on the page, when the worker did the first half | 1050 ms | 550 ms (one run) |
| `Sim.blocks` for all parked cars | 59 ms | 19 ms |

- `Path.near` skips eight pieces at a time by their box. `within` and `far` answer yes or no and stop early. The boxes are private fields: comparisons that walk over all fields must not see them.
- Parked cars and bicycle paint are looked up by neighbourhood. Bicycle lanes, lane nudging and crossings are plain loops on typed arrays.
- `City.flood` looks round only from the edge of the roadway and no longer allocates a list of 14.7 MB. It is not measurably faster.
- `Fade.stream` reads a mesh back by plain copies. `Fade.thin`, train riders, lamps, wheels and birds' roof map use typed arrays.
- `Sim.give` / `Sim.take`: parking, bicycle lanes, lanes, rails and the flood are worked out in the builder's worker after the city is done. If nothing comes, the page does it itself.
- `Trains.early`, `Animals.early` and `people()` need only the models and run in the garage.

## Two traps
- Whatever `City.save` hands over must be on `window`. `Road` was not, and the wheels felt no covers, seams or patches (1960 of them). No picture shows that; the car's state after two steps does.
- Packing the map turns -0 into 0 (7 parked cars). The values are equal, sums over the bits are not.

## Not done
- Ready-made lanes from the build: about 90 KB of download for 400 to 450 ms (estimate). Dropped, the worker does it for nothing.
- Meshes straight from the unpacked arrays, past the engine's glb parser: its share looked small in the profile, not tried.

## How it was compared
Hashes of standing cars, lanes, rails, bicycle lanes, links, junctions, crossings, loops, doors, scenes and people, and of all cars and people over 20 to 60 s of driving, old against new; the car's state step by step; the roughness of the road at 1.5 million points; buffers sent to WebGL (first piece only, commit bff4ded).
