# How contacts sound, 24 December 2026
All in src/audio.js ("contacts" in the bank, knock(), contacts()). Synthesised; no recording was used, copied or measured. **Nobody has listened to it yet.** Everything here is calculated or measured by program.

## What is published, and what became of it
| Subject | Published | In the game |
|---|---|---|
| Hardness of a blow | heard mainly from how long the push lasts; the shape matters little [1] | `push(f, T)`: T from 2 ms (tyre, body) to .2 ms (grit) decides how high a mode still answers |
| Dying away | a mode lives a fixed number of swings, by material, so high ones go first [2] | N per material: 4 wet wood, 5 to 7 plastic, 11 felted door, 27 and up a rim, 80 to 230 a post (N: assumed) |
| Light bump without damage | peak near 400 Hz, little above [3] | `knock`: centroid 350 to 400 Hz with the idle around it |
| Damage, scratches | plastic deformation 600 Hz to 20 kHz [4]; a scratch 1,000 to 1,600 Hz, long and even [3] | `crush` from 340 Hz to 5.4 kHz and noise above; `rasp` through fixed resonances at 430 and 1,280 Hz |
| Length | bumper to bumper at .8 to 2.9 m/s: 108 to 215 ms, whatever the speed [5] | the folding lies within the first tenth to fifth of a second; rare late snaps |
| Large panel closing (a door) | broad 500 Hz to 5 kHz in the first tenth of a second, 30 to 70 Hz longer, over in half a second [6] | `sheet`: 180 Hz to 6.4 kHz, -20 dB after about .12 s |
| Air in the cabin | 72.6, 136.4, 141.8, 159.5, 176.9, 188.7, 196.1 Hz, damping 4.4 to 1.4 % (one small car) [7] | `body`: these seven, bent so that a phone has overtones to play |
| Rim | 335 to 342, 427, 715, 825, 1,305 Hz [8]; air in the tyre 200 to 250 Hz [9] | `rim`: the same, 225 Hz for the air |
| Rattle, squeak inside | 200 to 2,000 Hz, 200 to 10,000 Hz [10] | `cabin` |
| Scraping | loudness goes with the .6th to 1.1th power of the speed [11]; amplitude with the root of speed times pressure; the surface is read at the speed of sliding [1] | amplitude v^.62 and the root of the pressure; rate v^.72 |
| Heavy against light | slow crashes let you hear the car fold, fast ones are one great push with less detail; there is not much debris [12] | `crush` leads from 2 to 5 m/s, `wreck` above |
| Phone speaker | an iPhone's response rises from about 400 Hz [13] | figures below also through a small-speaker filter |

Calculated here: a steel tube 20 cm wide, wall 5 mm, rings as an oval at 335 Hz, then 950, 1,820, 2,940 Hz. Assumed: all levels, the mix of layers, the creaks, hiss and ticks afterwards, the depth of the dip (engine 11 dB, city further).
Not found: a spectrum of a real collision with figures, sound levels of low-speed bumps, damping of a body panel in place. So "beside figures of real ones" is true for the parts, not for a whole crash.

## Measured (node tests/knocks.js, python3 tests/knocks.py; loudest 50 ms, dB(A); idling engine -34, full gas at 7,000 rpm -12.5)
| | change of speed m/s | outside | phone speaker | driver's seat |
|---|---|---|---|---|
| bumper tap | .22 | -26 | -26 | -26 |
| | .45 | -22 | -22 | -23 |
| | 1.3 | -20 | -20 | -19 |
| wall | 2.4 | -17 | -17 | -17 |
| | 5.6 | -12 | -12 | -13 |
| | 13 | -11 | -11 | -11 |
The last step is hardly louder, because the limiter's ceiling (.97) is reached: it differs by length, folding and the quiet afterwards.
- tests/sound.js: heard .2 ms after the call; no node made in the frame of a hit; peak .970; four variations, never one twice in a row; scrape begins and ends without a jump; .6 s or so after a heavy hit it is over 4 dB quieter than the idle before, and back 3 s later.
- Bank +2.95 MB (3.38 new, .43 gone), +.36 s of processor time in the worker, +9 KB on the line (gzip).
- Frame of a hit: .09 ms of script, an ordinary frame .03 ms (node, median).
- 12 strips and the scrape voice are about 60 sound nodes that stand by.

## Open
- The hiss follows Smoke.steam (dust), so it sounds as long as steam is seen.
- The voices ("hey", three) are built but silent in the game: `Sound.voices = true` turns them on. They must be judged by an ear first.
- With the iPhone's silent switch on, web sound may stay silent. We do not override it: that is the owner's choice.

## Sources
1 van den Doel, Kry, Pai, FoleyAutomatic, https://www.cs.mcgill.ca/~kry/pubs/foleyautomatic/foleyautomatic.pdf · 2 https://www.cs.ubc.ca/labs/lci/papers/docs2000/pai-KlaPai00.pdf · 3 patent US11932187, https://patents.google.com/patent/US11932187 · 4 https://www.msc-ee.hs-bremen.de/internet/research/abstracts/2012/Thesis_Abstract_Hellbernd.pdf · 5 SAE 2002-01-0540 · 6 Niermann, Walsh, Becker, wavelet analysis of door closure sounds, https://www.ioa.org.uk/system/files/proceedings/j_niermann_sj_walsh_k_becker_wavelet_analysis_of_vehicle_door_closure_sounds.pdf · 7 Whear 1994, https://radar.brookes.ac.uk/radar/file/128fcc46-56e5-4728-b73b-6bb3c3bd15f3/1/whear1994investigationRADAR.pdf (first part read) · 8 Korkut 2020, J. of Achievements in Materials and Manufacturing Engineering 99/2 · 9 https://core.ac.uk/download/235050498.pdf · 10 https://koreascience.kr/article/JAKO201219240565815.pdf · 11 https://arxiv.org/pdf/1310.5252 · 12 https://epicsound.com/2013/04/car-crashes · 13 https://audiokinetic.com/en/blog/loudness-and-frequency-response-on-popular-smart-phones
