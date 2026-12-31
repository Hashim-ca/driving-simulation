# Riding north on Second Street

[San Francisco Public Works](https://sfpublicworks.org/project/second-street-improvements-project) describes one-way cycle tracks in both directions. The [SFCTA completion photos](https://www.sfcta.org/blogs/celebrating-completion-second-street-improvements-project) show riders on the green track by the boarding islands. The street survey and the sources for the white posts are in [the street notes](out_soma_2026.md). The photos are references only.

In the game, the kerb check pushed riders into the gutter. At the driver’s eye on Second looking north from Townsend, both wheels ran beside a clear green lane. The posts relied on the same path, so moving it also displaced the posts.

The posts keep their original alignment. The rider follows a separate line through the eight solid green sections on the east side, easing around poles and utility boxes. This adjustment runs after either the packed or locally built street network has arrived. Cars and bikes elsewhere keep the ordinary kerb rules.

## What is estimated

The line through the paint, the detours and the transition lengths are game choices. Each wheel follows the local road height plus a profile of the track above the road. At three detours around street hardware, the raised green mesh extends past the kerb mask. The profile uses the mesh height there, 168 mm above the modelled road. The packed green triangles span the small depressions beneath them. Along the three detours, 1,498 samples taken every 5 cm on the mesh were within 2 mm of that height. The simulation stores the height profile every 25 cm. A triangular filter extends 1.25 m either way so a change in the kerb mask acts like a short ramp. A rider swerving toward the road also descends over an assumed 80 cm lateral transition. This approximates the transition in motion. The wheel can briefly be above or below the sharp edge of the mesh. It does not change the pavement, the collision surface for cars or the heights of other streets.

## Repeating the checks

Run `node tests/riders.js 200` and `node tests/posts.js`. The first checks the path against each solid strip every 12.5 cm, then measures a bicycle and a cargo bike every 10 cm along the links and straight crossings. The second checks that the posts clear traffic. On the game map at 356f196, the previous route was inside the green bounds at 491 out of 1,716 cross sections. The revised route was inside at all 1,716. Mean lateral distance from the middle changed from 1.05 m to 0.18 m. These are measurements of the game map.
