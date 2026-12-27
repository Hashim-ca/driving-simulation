# Engine, gearbox, turbo and tyres under an analog pedal, 24 December 2026
Continues `out_sportscar.md` (published data of the car), `out_drive.md`, `out_real_sound.md`. **P** published by the maker, **M** measured, **R** press or owners, **E** assumed by us. No recording was used or measured. Nobody has listened to the result yet; everything here is measured or read.

## What was found, and what became of it
| Subject | Found | Kind | In the game |
|---|---|---|---|
| Torque and who gives it | engine 570 Nm, with the gearbox motor 610 Nm from under 2,000 rpm and 500 Nm at 1,500; motor 150 Nm from idle, up to 40 kW; it is also the starter | P [1] | engine without boost 52 % of its torque (E), boost only for what is missing, the motor fills the gap at once |
| Turbo | no wastegate, its own motor spins it up at any revs and brakes it as a generator, up to 11 kW | P [1] | no wastegate noise; a short sigh from the air side when the pedal is let go |
| Full boost, floored at 2,000 rpm | just under 1 s; the older car over 3 s | R [2] | nine tenths after .67 s |
| Tip-in | immediate already at a light press; in town a slight squeeze is answered at once | R [3][4] | .1 g after .07 to .12 s (before .13 to .19) |
| Upshifts at light load, Normal | about 1,500 to 1,800 rpm; 1,200 rpm in 8th at 65 mph | R, owners [5][6] | about 2,000: between Normal and Sport (E), because this is a drive for fun |
| Upshifts at light load, Sport | second at 18 to 19 mph, third at 24 to 26 mph; more pedal, later | R, owner of a 992.2 GTS [7] | light: 11 and 18 mph; half pedal: 19 and 30 mph |
| Kickdown | instant, never a pause; two gears at the press of Sport Response | R [8][9] | one shift over up to three gears |
| Low gears when creeping | second gear at 1,000 to 2,000 rpm, first only near a stand | R, owner [10] | second down to about 7 mph |
| Character at low revs and part pedal | gruff, gnawing growl | R [11] | the sound filter leans on its edge there; half orders stay strong |
| Turbo and motors to be heard | whirr of the turbo as it builds, a hiss on lifting [3]; whistle behind the head [9]; faint whirring of the electric motor when slowing down [4] | R | all three |
| Intake and exhaust valves by load | an exhaust valve that opens with pedal and revs changes the main order by about 25 dB; an intake resonance near 450 Hz makes the throaty middle | M, another maker's V6 [12] | loudness and brightness by load, intake box 300 to 730 Hz |
| Tyres against engine | equal near 20 to 30 km/h at steady speed, higher when accelerating; tyres 500 to 2,500 Hz | M [13][14] | at 30 mph steady the tyres are as loud as the engine or louder; under half a pedal the engine leads |
| Air inside the tyre | 200 to 250 Hz, about 15 dB above its neighbours on a test rig, hardly moves with speed | M [15] | from the seat a band at 218 Hz |
| Rear tyres | constant drone | R [8] | tread hum that climbs with speed, one block every 33 mm (E) |
| Squeal | 830 to 980 Hz in dry corners, rises with tread heat (`out_real_sound.md` [11]) | M | from about .95 g a quiet singing that grows, past the limit the howl. The onset is E |
| Restart by an electric motor | .15 to .30 s, spun to 900 to 1,100 rpm before it fires | R, study guide [16] | warm .16 s, cold .30 s, 1,000 rpm |
| High idle after a cold start | about 30 to 60 s | R, owners of a related model [17] | 1,210 rpm, sinks within 32 s |

Not found: shift maps and shift times of this car, an order table of its sound, slip at which this tyre begins to sing. These are assumed.

## Before and now (`node tests/throttle.js [old car.js]`)
Push after half a second, g, and gear:
| pedal | from 0 | 15 mph | 25 mph | 35 mph | 50 mph |
|---|---|---|---|---|---|
| 20 % | .07 > .08 | .09 > .08 | .03 > .08 | .03 > .07 | .01 > .04 |
| 35 % | .23 > .22 | .23 > .22 | .09 > .22 | .09 > .21 | .05 > .13 |
| 50 % | .42 > .41 | .41 > .41 | .18 > .41 | .17 > .37 | .11 > .26 |
| 70 % | .70 > .72 | .72 > .72 | .47 > .72 | .32 > .58 | .22 > .41 |
| 100 % | 1.15 > 1.14 | 1.14 > 1.15 | 1.11 > .89 | .88 > .85 | .59 > .58 |

- Steady speed, gear and revs: 15 mph 1st 2,661 > 2nd 1,726; 25 mph 3rd 1,933 > 3rd 1,942; 30 mph 3rd 2,318 > 4th 1,689; 35 mph 3rd 2,703 > 4th 1,968.
- At 25 mph on the floor it now takes second, not first: less push (.89 against 1.11 g), one shift instead of three.
- Unchanged: 0-60 mph 2.67 s, quarter mile 10.65 s, skidpad 1.13 g. A start from a stopped engine takes exactly as long as from a running one (`wake` in car.js; the motor alone could not really do that at full gas: not physical on purpose).
- Shifts a minute with a trembling thumb at 12 to 50 mph steady: at most 1.

Engine alone, dB(A) through a small speaker, before > now (`ALONE=1 GRID=... node tests/engine.js`):
| revs | coasting | light | half | full | brightness light to full |
|---|---|---|---|---|---|
| 1,600 | | -46 > -46 | -38 > -33 | -33 > -28 | 1,000 to 870 Hz > 780 to 1,110 Hz |
| 3,200 | -40 > -42 | -31 > -30 | | -22 > -21 | 800 to 810 > 730 to 850 Hz |
| 7,200 | -29 > -30 | -20 > -19 | | -14 > -14 | 950 to 980 > 960 to 980 Hz |

"Light" is load .05 at 1,600 rpm and .30 above. Cost: same number of nodes while driving, two sounds more in the bank (about 0.2 MB), the engine's loops rest while it is out.

## Sources (read 24 December 2026, some as stored copies)
1 https://newsroom.porsche.com/en/press-kits/911/Drive-technology--engine-and-gearbox.html · 2 https://autos.yahoo.com/things-must-know-porsches-911-133000049.html · 3 https://jalopnik.com/2025-porsche-911-carrera-gts-t-hybrid-is-so-good-it-mak-1851583769 · 4 https://carmagazine.co.uk/car-reviews/porsche/992-911-hybrid · 5 https://rennlist.com/forums/992/1242487-question-about-engine-lugging.html · 6 https://rennlist.com/forums/992/1285678-pdk-in-normal.html · 7 https://rennlist.com/forums/992/1507728-999-2-gts-pdk-gearing.html · 8 https://www.pistonheads.com/news/ph-driven/2025-porsche-911-carrera-gts-t-hybrid--uk-review/49436 · 9 https://www.engadget.com/transportation/porsche-911-gts-review-the-first-hybrid-911-is-better-with-a-battery-120038613.html · 10 https://rennlist.com/forums/992/1260188-is-anyone-else-frustrated-at-low-speed-driving-4.html · 11 https://www.porscheclubgb.com/News-and-Events/News/2025/June/First-drive-in-the-992-2-GTS · 12 https://global.honda/en/technical-review/PDF/029-1/29-1_74e.pdf · 13 https://dael.euracoustics.org/confs/fa2025/data/articles/000227.pdf · 14 https://vejdirektoratet.dk/sites/default/files/publications/noise_from_electric_vehicles_0.pdf · 15 https://core.ac.uk/download/288371176.pdf · 16 https://open-exam-prep.com/study-guides/ase-l3/ice-hybrid-powertrains/auto-stop-start-restart · 17 https://rennlist.com/forums/718-gts-4-0-gt4-gt4rs-spyder-25th-anniversary/1322303-elevated-idle-for-60-seconds-on-cold-start.html
