# Efficiency, 23 December

How it was measured. No phone and no graphics chip here, so three gauges:

- **reads**: texture reads per pixel of the screen, counted by the shaders themselves at 11 places (390 x 844). Branches that are not taken do not count, hidden layers do. No noise.
- **maths**: arithmetic in a shader after optimising it (SPIR-V), all branches counted.
- **chip ms**: processor time of the software renderer. Noisy, and it runs both sides of every branch, so it does not see savings behind an `if`.

Pictures: 16 still views, 5 drives of 8 pictures, one slide with smoke, before against after.

| What | Before | After | Seen in the pictures |
|---|---|---|---|
| Reads per pixel, middle of 11 places | 12.3 | 10.3 | less than one level of 255 on average |
| 2nd Street | 9.5 | 6.0 | |
| 3rd Street | 9.4 | 7.0 | |
| 4th Street | 9.0 | 5.7 | |
| Brannan Street, under trees | 16.0 | 14.6 | |
| Mirror image on rough and shiny things | 3 to 4 reads, two arcs | 1 read of a small cube | same blur steps |
| Sun filter | 9 reads always | 5 where they settle it and no tree is near | same edges |
| `Math.hypot` | 88 ns | 4.5 ns | |
| Driver's seat, 2nd Street, reads per pixel | 5.18 | 5.11 | |
| Driver's seat, the Embarcadero | 7.88 | 7.02 | |
| Driver's seat, 3rd Street | 4.94 | 4.79 | |
| Script memory at its highest while loading, limit 230 MB | 259 to 271 MB (4 loads) | 231 to 277 MB (4 loads): **limit missed** | |
| Of that really in use (rubbish collected four times a second) | 197 MB | 145 MB | |
| In use once loaded | 153 MB | 130 MB | |
| Longest loading task, processor time | 904 ms | 161 ms | |
| Rubbish while the shaders are made | 730 MB | 135 MB | all 156 shader texts the same, letter for letter but for indentation |
| Rubbish per frame after 40 s of driving, 2nd / 3rd Street | 332 / 259 KB | 204 / 131 KB | |

Draw order: solid things first (car, walls, ground), then what has holes, leaves last. The engine began with the leaves. A phone's chip can skip hidden pixels only in this order. How much that saves cannot be known without a phone.

Found on the way: in the driver's-seat view all other cars had lost most of their mirror image. They took over the dimming meant for the player's hood. They are brighter now.

Memory: `src/resolve.js` resolves the shaders' `#include` and `#if` lines before the engine does, with the engine's own event `shader:generate`; so it works with the CDN copy too. The build only rewrites 54 Japanese marks in our own engine copy (5.8 to 2.9 MB of text). Normals are kept in bytes while the city is built, and the plans the streets are drawn from are dropped as soon as the ground stands. `tests/diag.py` measures the page that players get.

The highest value is mostly rubbish that the browser has not collected yet. It swings by 60 MB from load to load and grows when the machine is quick, so it did not improve with the savings above:

| Highest script memory while loading, CDN build, 8 loads each | lowest | middle | highest |
|---|---|---|---|
| main ef14090 | 231 | 274 | 295 |
| day-fast | 230 | 266 | 288 |

What the game needs is less: with Chrome's old-object heap held to 96 MB, as on a small phone, it still loads, in 26 instead of 21 seconds, and the highest value is 176 MB (main: 166; one load each). How Safari on an iPhone behaves cannot be known here.

Shaders made on the road: none left at 53 places outside the car (before: one shadow program, of the plain painted-brick wall). The warm-up skipped shadows of walls that stand behind the shadow box, and gave up on a batch after 1.5 seconds, which a slow phone can need.

Left alone:
- Texture compression: the pictures are painted while loading, so they would have to be compressed on the phone, or be downloaded.
- The windows' and roads' newer shading is arithmetic, 900 to 1600 steps in the longest shaders with every branch counted. What it costs on a phone cannot be told here.
- Smoke, shadow map size and heat after 30 minutes were not measured.
