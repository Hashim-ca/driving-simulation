# Loading screen: how it works and how its pictures were made (24 December 2026)

**Screen.** `#menu` in `src/index.html`. The word, the figures and nine lane marks are part of the page itself (2.7 KB of letters inside it), so they stand in the first frame. The game reports `PROGRESS(share of the time done)`; line and figures run on one curve as browser animations (transform only), go on while the page is busy, never go back and never run more than 10 % ahead of the report. First poster with high priority; the others after `NETFREE()`.

**Pictures.** The still world is read out of the running game, given film materials and path-traced in Blender 5.3 (Cycles, 1080 x 1920, 36 to 48 samples and noise removal), then developed like film. The tools are on branch `wip-scenes`, `scripts/scenes/`: `dump.py` (world and ground), `shots.py` (one function per picture, strip by strip, resumable), `develop.py`, `publish.py`. Cars, people, trains and the cabin come from `models/`.

| Picture | Function | KB picture + cut-out |
|---|---|---|
| The Embarcadero | `ember` | 112 + 21 |
| 2nd Street | `dusk` | 116 + 39 |
| South Park | `hail` | 199 |
| South Beach | `seat` | 118 + 60 |
| King Street | `train` | 116 + 35 |
| Golden Goat | `goat` | 107 |
| Oracle Park | `oracle` | 125 + 32 |

**Learned.** Triangles of the game's trunks are wound the other way: the game draws both sides, a path tracer shows them black (the posters before this round had that). The same triangle twice crashes Blender's normals. Leaves pressed flat before a house wall look like a cut seen along the wall. Drafts not taken: the word Loading filling up, a big figure with a bar, the title filling up.
