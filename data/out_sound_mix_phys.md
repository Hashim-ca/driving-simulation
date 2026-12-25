# The engine against the car's own tyres and wind, 24 December 2026
Hashim: "I just hear a lot of other bg noises as well, can we reduce if possible so I can enjoy the engine etc". This file is about the noise the player's own car makes. The city is in the sound engineer's part. No recording was used. Nobody has listened to the result yet: everything here is measured in node.

## Found
The city was not the main thing that covered the engine at a steady speed: the car's own tyre noise was. At a steady 30 mph it lay 9 dB over the engine (above 350 Hz, what a phone plays), at 40 mph 11 dB, at 70 mph 14 dB.
The game was close to a real car seen by a microphone. A driver who listens to his engine is another matter, and that is what was asked for.

## What the sources say
"Summary" means that a program read the page and answered questions about it; the text itself was not checked. Eight pages were asked, five gave something; then the reading was stopped.
| Subject | Published | Read as |
|---|---|---|
| 911 GTS of 2022 with sport exhaust, tested by a magazine | 50 dB idling quietly, 57 dB idling with the exhaust open, 98 dB at full gas | summary [1] |
| Tyres against engine, ordinary cars passing by | level at 20 to 30 km/h at a steady speed; above about 40 km/h tyres probably lead. Under 1.6 m/s2 a combustion car is 2.8 dB louder than an electric one at 30 km/h, 1.1 dB at 50 | summary [2] |
| Passing by, all cars | 61 to 67 dB(A) at 30 km/h, 68 to 72 at 50, 70 to 74 at 60 | summary [2] |
| Sports car under full load, passing by (ISO 362) | intake leads as it comes, exhaust as it goes; exhaust up to 20 dB over the intake. Tyres 500 to 2,000 Hz, engine orders below 500 Hz | summary, first two thirds of the paper [3] |
| Sport exhaust open or shut, 981 Cayman, about 5,500 rpm standing | 98 against 96 dB (GTS), 104 against 98 dB (GT4), distance not given | summary of a forum [4] |
| When a tone sticks out | about 8 dB over the noise in its own critical band, a little more below 1 kHz | summary [5] |
| Exhaust flap by load, another maker's V6 | changes the main order by about 25 dB | from `out_feel_engine.md` [12 there] |

Not found: the pass-by figure of this car under UNECE R51, its level in the cabin at 30, 50 and 70 mph, how much its body keeps out. The seat view keeps the filters it had.

## What was changed (function player() in src/audio.js)
| Part | Change | Why |
|---|---|---|
| Tyre roar, hiss, wind | 8 dB down; up to 5 dB further while the engine works, 13 in all at full load | taste, not physics: a microphone would find them louder |
| Tread hum | 9.4 dB down, same giving way | a narrow band near 400 Hz at 30 mph, the first to be heard alone |
| How they give way | about .17 s down, .6 s back | shifts and a trembling thumb must not make them breathe |
| Growth with speed and ground | the same curves | the car must not float |
| Stone setts | 3 dB down, up to 3 more under load | in step with the rest |
| Whisper of the tyres in quick corners | 4 dB down | it would stand alone over the lower carpet. Squeal and howl are untouched |
| Engine at a light foot | up to 4.5 dB louder with the foot off, none from .7 load on; idle and full gas untouched | the flaps of a sport exhaust stand open there too. How much is assumed |
| Electric motor | drive 4 dB, charging 7 dB down, from the seat 5 more | it stuck out by up to 11 dB from the seat |
| Gear whine | 5 to 6 dB down, from the seat 3 more | the same |
| Turbo whistle | from the seat 3 dB down | the same |

Not touched: pipes, air box, tone, start, overrun bangs and gurgle, ticking pipes, horn, squeal.

## Engine minus its own tyre and wind noise, dB, before > now
A-weighted, above 350 Hz, before the compressor. Gears and revs come from car.js. From behind:
| mph | foot off | steady | light (25 %) | half | full |
|---|---|---|---|---|---|
| 10 | -1 > +11 | +1 > +13 | +6 > +19 | +11 > +23 | +22 > +35 |
| 20 | -11 > +1 | -7 > +6 | +1 > +14 | +8 > +20 | +23 > +35 |
| 30 | -16 > -4 | -9 > +4 | -1 > +11 | +5 > +17 | +14 > +27 |
| 40 | -20 > -7 | -11 > +2 | -4 > +9 | +2 > +15 | +16 > +29 |
| 55 | -23 > -11 | -14 > -1 | -8 > +5 | -3 > +10 | +10 > +22 |
| 70 | -26 > -14 | -14 > -1 | -11 > +2 | -6 > +7 | +10 > +23 |

From the seat:
| mph | foot off | steady | light (25 %) | half | full |
|---|---|---|---|---|---|
| 10 | -3 > +9 | 0 > +13 | +7 > +20 | +14 > +26 | +26 > +39 |
| 20 | -13 > -1 | -8 > +5 | +3 > +16 | +11 > +23 | +26 > +38 |
| 30 | -19 > -7 | -10 > +3 | 0 > +13 | +7 > +19 | +17 > +30 |
| 40 | -23 > -11 | -12 > +1 | -3 > +10 | +4 > +16 | +18 > +31 |
| 55 | -28 > -15 | -16 > -3 | -8 > +5 | -2 > +11 | +11 > +23 |
| 70 | -31 > -18 | -15 > -2 | -12 > +1 | -6 > +7 | +11 > +24 |

- "Foot off" is in the cruising gear at 1,400 to 1,850 rpm, where a real engine is quiet too. Lifting off after full gas, at 4,600 to 6,300 rpm and 40 to 55 mph: -6 > +7.
- The band 400 to 2,000 Hz moves by the same 12 to 13 dB.
- Orders 1.5, 3, 4.5 and 6 against the noise in their own band, steady, from behind: 20 mph -14, 0, -8, -7 > -1, +13, +5, +6; 30 mph -15, -1, -11, -10 > -2, +11, +2, +3; 40 mph -16, -2, -13, -11 > -3, +10, 0, +1.

## Checks
- Depth of the pedal at 30 mph, from behind, all the car makes, foot off / steady / light / half / full: -33.9, -33.3, -31.0, -26.3, -18.2 dB > -41.0, -38.1, -32.7, -27.6, -18.4. The way from foot off to full gas grows from 16 to 23 dB. The engine by itself has 4.5 dB less way than before; what covered its quiet end is gone.
- Whines against everything else in their own band, worst case: electric motor from the seat +11 > +2 dB, from behind 0 > -4; gear -1 > -3 and -12 > -12; tread hum +2 > 0 and +1 > -2. Turbo at half pedal and 55 mph comes forward, -9 > -7 from the seat, -19 > -13 from behind. All below the 8 dB where a tone sticks out.
- Harshness at full gas, 2 to 5 kHz against 400 to 2,000 Hz: -12.6 to -15.6 > -12.7 to -16.0 dB from behind; the level of 2 to 5 kHz is the same or up to 3 dB lower. Compressor 3.7 > 3.6 dB at most, limiter 1.8 > 1.7.
- Repeats over 20 s of steady driving at 20, 30, 40 mph (1 = the same again): .36, .63, .70 > .45, .33, .20. The old one came back every 4 s: the tyre noise is a loop of about that length. No slow beat above .16 dB.
- Two test drives of 40 and 50 s, both views: the largest step from one sample to the next is the same within 4 % (it lies in the start and full gas). Four short bright moments more pass the threshold than before, all at hard shifts under full gas (4.8, 6.0, 16.6, 17.8 s), where the spark is cut and comes back over a quieter carpet. The shift itself was not changed.
- Grass, concrete and setts at 30 mph keep their order; tyres and wind 9 dB lower, the whole 3 to 5.
- Together with the sound engineer's change, merged in a scratch copy without a conflict, through the real city at one place, engine minus everything else, phone, from behind, his change alone > both: 25 mph -8.8 > +3.5, half pedal 2.6 > 14.2, full gas 13.8 > 25.7, lifting off at 70 mph -13.7 > -0.9. From the seat: -9.1 > +3.0, 5.2 > 16.1, 16.8 > 26.9, -14.2 > -1.2.
- Cost: no new sound and no new node; Sound.update .05 to .06 ms as before.

## Not proven
- How it sounds on an iPhone, by speaker or headphones. In particular whether 8 dB is too much and the car feels light at 50 mph and more: then raise `low = .40` in player() (.50 gives 2 dB back).
- The 4.5 dB of the open flaps and the giving way of 5 dB are choices, not measurements.

Repeat it: `node tests/carpet.js out.json [audio.js] [far|cabin]`, `node tests/carpet.js table before.json after.json`, `CRUISE=20 MPH=20,30,40 node tests/carpet.js out.json`.

## Sources (24 December 2026, as stored copies)
1 https://autos.yahoo.com/tested-2022-porsche-911-gts-193300043.html · 2 https://dael.euracoustics.org/confs/fa2025/data/articles/000227.pdf · 3 https://repository.lboro.ac.uk/articles/Noise_source_characteristics_in_the_ISO_362_vehicle_pass-by_noise_test_literature_review/9225638/files/16805147.pdf · 4 https://www.porscheclubgb.com/forum/threads/cayman-981-gts-static-noise-test-level.216721/ · 5 https://community.sw.siemens.com/articles/en_US/Knowledge/tone-to-noise-ratio-and-prominence-ratio
