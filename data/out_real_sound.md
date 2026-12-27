# How the car sounds, December 2026
All sound is worked out in src/audio.js. No recording was used, copied or measured from a file; the targets below are published numbers. Nobody has listened to it on a phone yet: everything here is measured.

## What the sources say, and what became of it
| Subject | Published | In the game |
|---|---|---|
| Firing order | 1-6-2-4-3-5, even 120 degrees, banks alternate, each bank every 240; three pulses a turn [1][2] | the same, left bank in the left channel |
| Half orders | even and equal cylinders give only 3, 6, 9; differences between cylinders and paths fill in the halves [3]. A V6 with unequal branches shows 1.5, 4.5 and 7.5; making them equal takes these down 5 to 15 dB, and they are heard as rumble [4]. Late pulses act like a wrong firing angle [5] | right bank 1.0 ms late at idle, .13 ms at 6,900 rpm, other resonances in each pipe |
| Load | full load lifts the upper orders most; on the overrun orders sink towards the noise [3] | saturation, opening filter, separate loops for the overrun |
| Howl | an air box resonator lifts 4,500 to 6,000 rpm on one naturally aspirated 911 [2]; owners of the Turbo speak of a wail above about 4,000 rpm [6] | air box fed by both banks together, opens from 1,800 rpm |
| Turbo | shaft up to 120,000 to 125,000 rpm (out_sportscar.md), so once a turn is about 2 kHz | whistle .5 to 2.1 kHz (was up to 6.7 kHz) |
| Crackle | random, only while the revs fall, rarer with time [7] | bangs counted by car.js, mostly small |
| Horn | fanfare pairs 400/500, 410/510, 420/500 Hz [8]; third and fourth partial can exceed the first, large peaks 700 to 2,000 Hz, best pair found 405/505 [9]; 105 to 118 dB [8]; recordings have their centroid at 1.4 to 3.8 kHz, and two tones and roughness make it a car horn [10] | 405 and 505 Hz, 12 partials, 5 Hz beat |
| Tyre squeal | summer tyres in dry cornering 830 to 980 Hz, braking 1,100 to 1,360 Hz, rising 50 to 260 Hz as the tread heats [11] | front 900 to 1,000, rear 750 to 860 Hz (was 470 to 700) |
| Rolling | strongest at 800 to 1,200 Hz, sound power grows with the 3rd to 4th power of speed; concrete louder than asphalt above 1 kHz [12] | noise band at 930 Hz and up, amplitude with the 1.45th power |

Not found: a published order table of a 911, attack and release times of horns, squeal against slip angle and load. These are assumed. The California rule on horns (Vehicle Code 27000) was looked up but its text not opened.

## Measured
tests/engine.js renders fixed speeds and scenes without a browser, tests/orders.py prints the orders.
Before = the version of 23 December 2026. dB(A) through a small speaker that plays little below 400 Hz. "Half orders" = share of 1.5, 4.5, 7.5; "loose" = share of all other orders between.
| Full gas, rpm | loudness before / now | half orders before / now | loose before / now |
|---|---|---|---|
| 1,500 | -31.6 / -31.7 | -8 / -7 | -12 / -14 |
| 2,500 | -29.7 / -26.0 | -5 / -6 | -15 / -18 |
| 3,500 | -25.1 / -21.6 | -4 / -3 | -10 / -10 |
| 4,500 | -23.1 / -16.7 | -4 / -4 | -5 / -10 |
| 5,500 | -20.6 / -14.5 | -5 / -7 | -5 / -8 |
| 7,200 | -20.1 / -13.6 | -10 / -10 | -7 / -8 |

- Full gas against coasting at 7,200 rpm: 8 dB before, 15 now. From 1,500 to 7,200 rpm at full gas: 11.5 dB before, 18 now.
- Upshift at full gas: the level drops by 10 dB for about 70 ms (4 dB before).
- Horn: centroid 0.57 kHz before, 1.5 kHz now; share of 2 to 4.5 kHz -19 dB before, -6 now; about 30 ms to full level; the street answers for a third of a second.
- Cruising at 29 mph and 2,300 rpm: as loud as before, within 1 dB. Compressor takes at most 5 dB, limiter 3.6 dB, only at full gas above 4,500 rpm (3 and 0 before).
- No pattern of the level that repeats within 20 s of idling is stronger than .36 (.56 before).
- Preparation: 2.0 s of processor time (2.5 before); memory of all sounds 18.4 MB (18.3 before); 150 nodes (161 before).

## Sources
1 https://getcarsounds.com/engines/flat-6/ · 2 https://www.excellence-mag.com/issues/265/articles/porsche-engine-sounds · 3 https://arxiv.org/pdf/2611.06262 · 4 https://mae.osu.edu/sites/default/files/2021-12/J60.pdf · 5 HBK, How to Make an Even Firing Inline-6 Sound Rough and Uneven (assets.hbkworld.com) · 6 https://rennlist.com/forums/992-turbo-and-turbo-s/1255955-the-992-tts-exhaust-thread.html · 7 https://air.iuav.it/bitstream/11578/264484/1/SIVE15_submission_4.pdf · 8 Bosch horn catalogue 2019 (boschaftermarket.com) · 9 https://www.diva-portal.org/smash/get/diva2:1172577/FULLTEXT03 · 10 https://www.mcgill.ca/mpcl/files/mpcl/lemaitre_2009_actaacustica.pdf · 11 NOISE-CON 2019, tire braking and cornering noise (ince.publisher.ingentaconnect.com) · 12 https://www.mdpi.com/2411-9660/2/4/38 (first part read)
