# The city's geometry, round "fast", 24 December 2026

Numbers come from the shared test machine (2 cores, usually 8 to 12 jobs at once), so shares and alternating runs count, not seconds.

| Tried | Result |
|---|---|
| Finished meshes as a download | dropped: 54 MB of corners, 9 MB of triangles, 22.6 MB as gzip |
| Cheaper code, same numbers: corners, boxes and pipes without lists on the way, grid filled row by row, squares with a ramp marked, fewer look-ups | about 13% less processor time for the whole build in node after two of three rounds. The profile is flat, no function above 5%, so it ends there |
| Geometry in a worker (`src/builder.js`) | works; how many seconds it saves on a phone is not known, see below |

**The worker.** `City.plan` works out triangles, walls and places, `City.finish` paints and makes the engine's meshes. The worker runs the first half with the same files. Meshes are moved, not copied, one by one, at most 16 MB under way. What the game asks later goes over as plain lists (`save` and `load` in each file). Signs need the width of their words while they are planned, so the worker records the strokes and the page paints them. If the worker cannot start, breaks or is silent for 20 s, the page builds the city itself.

**A mistake to learn from.** The worker lacked `water.js`. `ground.js` asks it for the water level and `buildings.js` for the bridge deck, and both have a fallback, so the foot of the sea wall stood 2.1 m too high and the freeway up to 6 mm off. The node check left `water.js` out too and saw nothing; the browser comparison (`same.py`) found it. Now anything else the worker lacks throws, and then the page does the work.

**Checks.** `node tests/builder.js` (in `npm test`) builds the city both ways and compares 281 lists: meshes, strokes, map, walls, heights, state. A new builder state that is not handed over fails there.

**Not known.** Seconds saved on a real iPhone; whether the claude.ai page allows this worker (it is started from a Blob, as in `cabin.js`; if not, the page does the work).
