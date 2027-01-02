# Rain heard through the windshield

The visible beads use signed speed, but the cabin used absolute speed. In reverse the glass could sound three times louder in amplitude as the windshield stopped collecting rain.

[Rabiei et al., Eq. 6 and Fig. 8](https://hess.copernicus.org/articles/17/4701/2013/hess-17-4701-2013.pdf) give the relative flux on an inclined plane. The same [measured model slope and representative fall speed](out_windshield.md) give a ratio to parked of r = max(0, 1 + 0.47 v / 5.5), for forward velocity v in m/s. A 5 m/s retreat gives r = 0.573. This is a geometric estimate for vertical rain in still air. The rotating sensor data flatten above about 20 km/h. Reversing is a prediction, not a measured case.

[Rainfall energy characteristics, pp. 561–562](https://www.tucson.ars.ag.gov/unit/publications/PDFfiles/464.pdf) sum energy over measured drop sizes and counts. For the game's single representative size, normal impact energy per drop is half its mass in kg times normal speed squared in m²/s². Relative to parked, the rate increases by r and energy per impact by r². Assuming a constant share of that power excites the glass, use r√r for the amplitude of the existing fixed-density loop. This is mix tuning, not a measurement of cabin sound pressure. Cap gain at the previous 4.6 times parked. The hiss uses forward speed only. Roof gain is independent of speed. The individual accent sounds retain the assumed 65/35 parked roof/glass weighting, scaling the glass part by r up to 4, with a 50 ms minimum gap. They represent a few audible impacts, not the full drop count. No rear-window, runoff or wind model.

## Matched offline drive

Run node tests/sound.js. With the same 48 kHz weather sequence and a seated listener in open rain, read the smoothed glass gain four seconds into each five-second speed plateau relative to parked. These are linear gains before mixing, not perceived loudness. The same test on b0ab3cc failed both the gain and reverse checks.

| Signed speed (m/s) | Before | After |
|---:|---:|---:|
| −5 | 1.63 | 0.43 |
| +5 | 1.63 | 1.71 |
| −12 | 3.11 | 0.00 |
| +12 | 3.11 | 2.88 |
| +30 | 4.60 | 4.60 |

The −12 m/s interval retained the roof sound and triggered no glass accents. One extra square root and scalar arithmetic per sound update, no added nodes or frame allocations. Compressed audio.js grew 143 bytes with gzip -9n. Physical phone playback and CPU time unmeasured.
