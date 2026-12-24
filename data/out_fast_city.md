# The city's geometry, round "fast", 24 December 2026

Numbers come from the shared test machine (2 cores, usually 8 to 12 jobs at once), so shares and alternating runs count, not seconds.

| Tried | Result |
|---|---|
| Finished meshes as a download | dropped: 54 MB of corners, 9 MB of triangles, 22.6 MB as gzip |
| Cheaper code, same numbers: corners, boxes and pipes without lists on the way, grid filled row by row, squares with a ramp marked, fewer look-ups | about 13% less processor time for the whole build in node after two of three rounds. The profile is flat, no function above 5%, so it ends there |
| Geometry in a worker (`src/builder.js`) | works; how many seconds it saves on a phone is not known, see below |

**The worker.** `City.plan` works out triangles, walls and places, `City.finish` paints and makes the engine's meshes. The worker runs the first half with the same files. Meshes are moved, not copied, one by one, at most 16 MB under way. What the game asks later goes over as plain lists (`save` and `load` in each file). Signs need the width of their words while they are planned, so the worker records the strokes and the page paints them. If the worker cannot start, breaks or gives no sign in 40 waits of a second each, the page builds the city itself. Time in which the page itself is busy does not count: it once made a healthy worker look dead in WebKit, and everything was done twice.

**A mistake to learn from.** The worker lacked `water.js`. `ground.js` asks it for the water level and `buildings.js` for the bridge deck, and both have a fallback, so the foot of the sea wall stood 2.1 m too high and the freeway up to 6 mm off. The node check left `water.js` out too and saw nothing; the browser comparison (`same.py`) found it. Now anything else the worker lacks throws, and then the page does the work.

**Checks.** `node tests/builder.js` (in `npm test`) builds the city both ways and compares 281 lists: meshes, strokes, map, walls, heights, state. A new builder state that is not handed over fails there.

**Not known.** Seconds saved on a real iPhone; whether the claude.ai page allows this worker (it is started from a Blob, as in `cabin.js`; if not, the page does the work).

**Tried and left out: the page lays the ground while the worker works** (branch fast-city, e85dfb9 and after). The city comes out the same (283 lists in node, both ways). The worker's own processor time falls from about 3.7 to 4.2 s to about 2.8 s, but the page has to do that part, and the lists behind it (heights, kerbs, layers) are made twice. Release against new build, two alternating loads each on a machine that was not quiet:

| | Drive starts | City stretch | Processor seconds |
|---|---|---|---|
| release | 34.9 / 32.3 s | 27.9 / 24.1 s | 48.2 / 48.0 |
| page lays the ground | 32.2 / 33.6 s | 23.8 / 24.0 s | 53.3 / 55.5 |

On average 0.7 s earlier, while two loads of the same build differ by up to 2.6 s: no proven gain, and about 13% more work for the phone. Peak memory was the same (renderer 802 against 810 MB). What would help further is less work, not more sharing: the profile is flat, and page and worker already fill two cores.
