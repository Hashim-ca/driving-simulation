# Sound: every law, and how far the game is from it

All sound is worked out in `src/audio.js`; there is no recording in the game and none was used or measured to make it. This page says what each sound has to obey, where the figure comes from, and what the game does.
**A program can prove pitch, level, spectrum, timing and decay. It cannot prove that something sounds like the real thing.** Nobody with ears has judged this page yet.

    node tests/acoustics.js /tmp/a              renders each sound by itself (a minute or two)
    python3 tests/acoustics.py /tmp/a --more    measures it against the laws below; a second folder prints before and after

## The laws

### A car passing in traffic

The [FHWA noise guide](https://www.fhwa.dot.gov/environMent/noise/regulations_and_guidance/polguide/polguide02.cfm) gives about 6 dB loss per doubling of distance for one point source. The 3 dB rule for a continuous line of traffic would underestimate the change for a single passing car.

In `tests/sound.js` two identical sedans travel at 13.4 m/s on dry pavement. The same tyre channel switches from the car 30 m away horizontally to the one 5 m away. The test ear is 1.6 m up and the model places the source at 0.5 m. The expected rise in direct gain is 20 log10(√(30² + 1.1²) / √(5² + 1.1²)), about 15.36 dB. The 0.1 dB tolerance checks the calculation. Reflections, shielding and the phone speaker can change what a listener hears.

Five channels are a phone budget. Giving an existing sound a 10% advantage in selection is a tuning choice to avoid repeated fades when cars nearly tie. It does not amplify the signal.

Levels are compared, never absolute: a phone has no fixed loudness. "Opened" means the figure was read on the page itself on 26 December 2026 by a program that reads pages; "not opened" means that it is quoted from knowledge of the document.

| Key | Law | Figures | Source |
|---|---|---|---|
| order | An engine sounds at k n / 60 Hz, k = 1/2, 1, 3/2 ...; a four-stroke six fires at k = 3 | f = 3 n / 60: 40 Hz at 800 rpm, 360 at 7,200. Tolerance 1 % | [SonoDyno](https://arxiv.org/pdf/2611.06262), opened |
| sonodyno | Full load leaves 1.3 to 1.8 times as many orders 6 dB over the noise as the overrun does (six of seven engines, 1,500 to 3,000 rpm), and the top grows most | "most" read as 3 dB or more, 1 to 5 kHz against 60 to 400 Hz (our reading) | the same, opened |
| osu | Headers of unlike length bring out the orders 1.5, 4.5, 7.5; like ones take them 5 to 15 dB down | -12 to -2 dB of all orders (our reading) | [Ohio State, V6](https://mae.osu.edu/sites/default/files/2021-12/J60.pdf), opened |
| priede | Engine noise grows with a power of the revs | third power, 30 log10(n) ([NCHRP 173](https://onlinepubs.trb.org/Onlinepubs/nchrp/nchrp_rpt_173.pdf), opened, diesels); 50 log10(n) for petrol (Priede, not opened). In a V6 made to sound sporty the 3rd order rises 5 dB per 1,000 rpm ([DAGA 2004](https://pub.dega-akustik.de/DAGA_1999-2008/data/articles/001540.pdf), opened) | as named |
| cnossos | Rolling L = A + B log10(v / 70), engine L = A + B (v - 70) / 70, km/h, octaves 63 Hz to 8 kHz, cars | A rolling 79.7 85.7 84.5 90.2 97.3 93.9 84.1 74.3; B 30 41.5 38.9 25.7 32.5 37.2 39 40; A engine 94.5 89.2 88 85.9 84.2 86.9 83.3 76.1; B -1.3 7.2 7.7 8 8 8 8 8 | [Directive 2015/996, table F-1](https://www.parlament.gv.at/dokument/XXV/EU/52347/imfname_10522800.pdf) and [equations](https://doku.datakustik.com/CadnaA/en/Str_CNOSSOS.html), opened |
| tnm | L at 15 m = 10 log10(s^(A/10) 10^(B/10) + 10^(C/10)), s in mph | cars 41.740807, 1.148546, 50.128316; medium trucks 33.918713, 20.591046, 68.002978; buses 23.47953, 38.006238, 68.002978 | [FHWA TNM 3 manual, eq. 3, table 10](https://rosap.ntl.bts.gov/view/dot/48763/dot_48763_DS1.pdf), opened; the table came without row names, so which row is which vehicle is from knowledge |
| staiano | City buses at a steady speed at 15 m | hybrid 80 + 25 log10(v / 50), diesel 79 + 9 log10(v / 50); idle 64 to 65 dB(A) | [Ross, Staiano 2007](https://staianoengineering.com/images/NC07_Ross_Staiano_-_A_comparison_of_green_and_conv.pdf), opened |
| nhtsa | Electric against petrol at 6 mph: 2 to 8 dB(A) quieter, no difference from 20 mph on. Petrol cars: idle 55.2, 10 mph 63.6, 20 mph 70.2 dB(A) | idle lies 15 dB under 20 mph, so about 21 under 30; TNM gives 13 | [DOT HS 811 304](https://rosap.ntl.bts.gov/view/dot/9474/dot_9474_DS1.pdf), [811 496](https://www.govinfo.gov/content/pkg/GOVPUB-TD8-PURL-gpo16910/pdf/GOVPUB-TD8-PURL-gpo16910.pdf), opened |
| fa2025 | Electric and petrol differ by under .5 dB at every steady speed from 30 km/h; cars at 7.5 m: 61 to 67 dB(A) at 30 km/h, 68 to 72 at 50 | | [Forum Acusticum 2025](https://dael.euracoustics.org/confs/fa2025/data/articles/000227.pdf), opened |
| wind | Flow noise of a body grows with U^6; measured in cars between U^4 and U^6 | 60 log10(v); it leads above some 100 km/h | [Durham](https://durham-repository.worktribe.com/OutputFile/1355073), opened |
| iso | Air keeps back alpha(f) d, from the relaxation of oxygen and nitrogen | formula in `absorb()`: at 15 degrees and 70 % it gives 4.08, 8.78, 26.6 dB/km at 1, 2, 4 kHz, the table of the standard 4.08, 8.75, 26.4. At 14 degrees: 3.95, 8.86, 27.6 and 99 at 8 kHz | [ISO 9613-1, table](https://cdn.standards.iteh.ai/samples/17426/12264691d9ef4da4a78ff7cec41bb534/ISO-9613-1-1993.pdf), [formula](https://gorbatschow.github.io/SonarDocs/sound_absorption_air_iso.en), opened |
| geometry | 6 dB for each doubling; f' = f c / (c + v_r); t = d / c; first echo (sqrt(4 D^2 + r^2) - r) / c | c = 331.3 sqrt(1 + 14 / 273.15) = 339.7 m/s | textbook |
| odeon | Fronts of streets keep and scatter .10 to .25 of the sound, two thirds of 53 measured streets .15 to .20 | .18 a throw; mirror images summed; dying away by Sabine with the sky as an open window: 1.4 to 1.6 s for 14 to 30 m. Tolerance .8 to 2 s, because no table of measured times could be opened | [Onaga, Rindel 2007](https://odeon.dk/pdf/A16-ApplAc%20Onaga%20Rindel%202007.pdf), opened |
| howard | A closed car keeps out over 30 dB above 1 kHz and only moderately near 100 Hz | 5 to 15 dB at 125 Hz (our reading of "moderate") | [Acoustics Australia 39-2](https://www.acoustics.asn.au/journal/2011/2011_39_2_Howard.pdf), opened |
| r28 | Horns: 87 to 112 dB(A) at 7 m on the car; 105 dB(A) or more between 1.8 and 3.55 kHz, and more there than above; there within .2 s | against a car at 30 mph at 7.5 m (69 dB(A)): +18 to +43 dB | [UN R28](https://www.marklines.com/statics/unece/pdf_201805/R028am5e.pdf), opened |
| horn | Best fanfare pair found 405 and 505 Hz | ratio 1.25 | data/out_real_sound.md, 9 |
| mutcd | Walk: 8 to 10 ticks a second, 880 Hz strongest. Locator: .15 s or less, once a second. At most 5 dB over the street, heard 2 to 4 m away | | [MUTCD 2009, 4E.11, 4E.12](https://mutcd.fhwa.dot.gov/htm/2009/part4/part4e.htm), opened |
| bell | A cup has no harmonic series. Thin half sphere 1 : 2.81 : 5.43; bells measured 1 : 2.56 : 4.56 : 6.92 : 9.61 | 12 % about 1 : 2.6 : 4.8 : 7 | [Rayleigh 1890](https://www.hibberts.co.uk/on-bells-lord-rayleigh-1890/), [Hibbert](https://www.hibberts.co.uk/hemispherical-bells/), opened |
| fta | Rail transit: SEL 82 dB(A) at 15 m and 50 mph, 20 log10(v) | turned into the highest level for one train at 20 mph: 12 dB over a car | [FTA manual, 5-1, 5-2](https://www.transit.dot.gov/sites/fta.dot.gov/files/docs/FTA_Noise_and_Vibration_Manual.pdf), opened; the last step is ours |
| en1793 | Spectrum of road traffic | thirds of EN 1793-3 in octaves without the A-weighting, less 300 m of air | not opened |
| squeal | Summer tyres in dry corners 830 to 980 Hz, higher when hot | the front pair of the game may go to 1,100; rear ones, wider, from 700 (assumed) | data/out_real_sound.md, 11; the paper could not be opened again |
| crash | The 30 mph test applies a 105 ms force pulse. The sound can persist as panels vibrate and street reflections arrive. | Last 10 dB crossing at .08 to .2 s (assumed) | [Impact measurements and test method](../data/out_impact_decay.md) |
| peak | Headroom for converters and coders | under -1 dBFS between the samples too | EBU R128, not opened |
| own | No source: our own demand | a loop must not be recognised | - |

Also read, no law made of it: noise in Central SoMa 66 to 78 dB(A) Ldn, Bluxome Street 66, Fourth south of Bryant 74, Second and Bryant 76 ([EIR, table IV.E-2](https://sfplanning.s3.amazonaws.com/sfmea/CentralSoMaPlanDEIR_11-iv-e-noise.pdf)); a 911 GT3 Touring at 70 mph 79 dB(A) inside, quiet cars 64 to 68 ([Car and Driver](https://www.aol.com/articles/fortunate-sones-were-changing-way-140000619.html)); squeal of trams about 500, 1,250 to 1,600 and 2,500 Hz, flanges 5 to 10 kHz ([Thompson](https://eprints.soton.ac.uk/421407/1/P246_Thompson_A_state_of_the_art_review_of_curve_squeal_noise_FINAL.pdf)); sirens wail 800 to 1,700 Hz in 4.92 s (Howard); an iPhone's speaker rises from about 400 Hz ([Audiokinetic](https://audiokinetic.com/en/blog/loudness-and-frequency-response-on-popular-smart-phones)); US minimum sounds of electric cars ([FMVSS 141](https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-571/subpart-B/section-571.141)).

## Measured, before and after 26 December 2026

"rms": over all points of the curve; "most": the largest single error and where. Error now: distance from the target, "inside" where the target is a range. Before = the version of the morning of 26 December 2026.

| Sound | Law | Target | Before | | Now | | Error now | Source |
|---|---|---|---|---|---|---|---|---|
| own engine, idle | 3rd order = 3 rpm / 60 | 40.0 Hz at 800 rpm | 40 Hz | ok | 40 Hz | ok | -0.021 | order |
| own engine, idle | revs hunt | .2 to 1.5 % | 0.72 % | ok | 0.72 % | ok | inside | own |
| own engine, idle | no loop comes round (likeness) | under .3 | 0.097  | ok | 0.096  | ok | inside | own |
| own engine, full load, 1,500 to 7,200 rpm | firing note f = 3 rpm / 60 | rms under 1 % | 0.13 % (most -0.24 % at 5500) | ok | 0.13 % (most -0.24 % at 5500) | ok | 0.13 | order |
| own engine, 1,500 to 3,000 rpm | more orders clear the noise at full load than on the overrun (6 dB, up to the 12th) | 1.3 to 1.8 times | 1.13 x | OUT | 1.21 x | OUT | -0.094 | sonodyno |
| own engine, full load, 2500 rpm | half orders 1.5, 4.5, 7.5 of unlike headers | -12 to -2 dB of all orders | -5.84 dB | ok | -5.9 dB | ok | inside | osu |
| own engine, full load, 4500 rpm | half orders 1.5, 4.5, 7.5 of unlike headers | -12 to -2 dB of all orders | -7.92 dB | ok | -7.93 dB | ok | inside | osu |
| own engine, 2500 rpm | load lifts the top most: 1-5 kHz against 60-400 Hz | 3 to 15 dB more | -0.47 dB | OUT | 5.13 dB | ok | inside | sonodyno |
| own engine, 4500 rpm | load lifts the top most: 1-5 kHz against 60-400 Hz | 3 to 15 dB more | -0.11 dB | OUT | 3.9 dB | ok | inside | sonodyno |
| own engine, full load, 2,500 to 7,200 rpm | level grows with 30 to 50 log10(rpm) | 30 to 50 | 36.3 dB/dec | ok | 36.3 dB/dec | ok | inside | priede |
| own engine, pulled from 1,000 to 7,400 rpm | firing note follows the revs | rms under 1.5 % | 0.99 % (most -2.8 % at 1.0 s) | ok | 1 % (most -2.8 % at 1.0 s) | ok | 1 | order |
| own tyres, 20 to 70 mph | level against speed: CNOSSOS rolling noise, category 1, A-weighted | rms under 1.5 dB | 1.27 dB (most +2.1 at 20) | ok | 0.7 dB (most +1.0 at 40) | ok | 0.7 | cnossos |
| own tyres, 30 mph, from behind | octaves 125 Hz to 4 kHz: CNOSSOS rolling noise | rms under 4 dB | 5.78 dB (most +8.9 at 250) | OUT | 3.87 dB (most +6.7 at 250) | ok | 3.87 | cnossos |
| own wind, 40 to 80 mph | level against speed: U^6, that is 60 log10(v) | rms under 2 dB | 0.86 dB (most -1.4 at 40) | ok | 0.86 dB (most -1.4 at 40) | ok | 0.86 | wind |
| passing car, 10 to 40 mph, at 7.5 m | level against speed: FHWA TNM, automobiles | rms under 1.5 dB | 1.14 dB (most +1.7 at 20) | ok | 0.78 dB (most -1.3 at 10) | ok | 0.78 | tnm |
| passing hybrid bus, 20 mph | over a car at that speed: 80 + 25 log10(v / 50) at 15 m | 13.5 dB (±4) | 3.08 dB | OUT | 9.83 dB | ok | -3.7 | staiano |
| passing lorry, 30 mph | over a car at that speed: TNM, medium truck | 9.5 dB (±3) | 2.26 dB | OUT | 8.68 dB | ok | -0.85 | tnm |
| electric car, 10 mph | against petrol | -8 to -2 dB | -0.12 dB | OUT | -4.43 dB | ok | inside | nhtsa |
| electric car, 30 mph | against petrol: tyres alone | -1.5 to 0.5 dB | 0.22 dB | ok | -0.14 dB | ok | inside | fa2025 |
| passing car, 30 mph, second by second | point source: -10 log10(1 + (v t / d)^2) | rms under 1.5 dB | 0.65 dB (most +1.6 at 0.25) | ok | 0.69 dB (most +1.6 at 0.25) | ok | 0.69 | geometry |
| passing car, 30 mph | octaves 125 Hz to 4 kHz: CNOSSOS rolling and engine | rms under 3 dB | 1.65 dB (most -3.0 at 125) | ok | 0.79 dB (most -1.7 at 1000) | ok | 0.79 | cnossos |
| waiting car, engine idling | no loop comes round (likeness) | under .4 | 1  | OUT | 0.38  | ok | inside | own |
| waiting car, engine idling | against the same car at 30 mph | -13 (TNM) to -21 dB (NHTSA) | -31.2 dB | OUT | -20 dB | ok | inside | nhtsa |
| passing car, 30 mph | Doppler: f' = f c / (c + v_r), c = 339.7 m/s | rms under .5 % | 0.36 % (most +0.77 % at +0.6 s) | ok | 0.33 % (most +0.74 % at +0.6 s) | ok | 0.33 | geometry |
| car heard from 15, 30, 60 m | 20 log10(d) and ISO 9613-1 at 14 deg C, 70 %, octaves 500 Hz to 8 kHz | rms under 1.5 dB | 0.93 dB (most +2.4 at 60 m, 4000 Hz) | ok | 0.48 dB (most +1.2 at 60 m, 8000 Hz) | ok | 0.48 | iso |
| somebody's horn, 7.5 to 102 m | arrives after d / c | rms under 25 ms | 188 ms (most -300.3 at 102) | OUT | 8.66 ms (most -8.7 at 7.5) | ok | 8.66 | geometry |
| somebody's horn at 7.5 m | over a car at 30 mph (R28: 87 to 112 dB(A) at 7 m) | 18 to 43 dB | 15.2 dB | OUT | 18.7 dB | ok | inside | r28 |
| street 14 m wide | first echo: (sqrt(4 D^2 + r^2) - r) / c, 6 m behind the car | 27 ms (±5) | 39.9 ms | OUT | 26.2 ms | ok | -0.93 | geometry |
| street 14 m wide | direct sound over all mirror images, 18 % lost at each front | 4.4 dB (±2) | 4.62 dB | ok | 3.98 dB | ok | -0.46 | odeon |
| street 14 m wide | time to die away by 60 dB: Sabine with the sky as an open window, fronts 12 m | 1.4 s, .8 to 2 | 1.07 s | ok | 1.03 s | ok | inside | odeon |
| street 22 m wide | first echo: (sqrt(4 D^2 + r^2) - r) / c, 6 m behind the car | 49 ms (±5) | 63.2 ms | OUT | 48.5 ms | ok | -0.92 | geometry |
| street 22 m wide | direct sound over all mirror images, 18 % lost at each front | 8.0 dB (±2) | 10.5 dB | OUT | 9.64 dB | ok | +1.6 | odeon |
| street 22 m wide | time to die away by 60 dB: Sabine with the sky as an open window, fronts 12 m | 1.6 s, .8 to 2 | 0.76 s | OUT | 1.02 s | ok | inside | odeon |
| street 30 m wide | first echo: (sqrt(4 D^2 + r^2) - r) / c, 6 m behind the car | 72 ms (±5) | 86.5 ms | OUT | 71.5 ms | ok | -0.92 | geometry |
| street 30 m wide | direct sound over all mirror images, 18 % lost at each front | 10.6 dB (±2) | 13.4 dB | OUT | 12.6 dB | ok | +1.9 | odeon |
| street 30 m wide | time to die away by 60 dB, fronts 12 m | 1.6 s, .8 to 2 | 0.7 s | OUT | 1.81 s | ok | inside | odeon |
| own horn | fanfare pair a major third apart | 1.25 (±.02) | 1.25  | ok | 1.25  | ok | -0.0031 | horn |
| own horn | R28: 1.8 to 3.55 kHz louder than all above | over 0 dB | 12.5 dB | ok | 12.5 dB | ok | inside | r28 |
| own horn | R28: speaks within .2 s | under 200 ms | 48.8 ms | ok | 48.8 ms | ok | inside | r28 |
| walk signal, Walk | ticks a second | 8 to 10 | 9.99 /s | ok | 9.99 /s | ok | inside | mutcd |
| walk signal, Walk | strongest note | 880 Hz | 879 Hz | ok | 879 Hz | ok | -1.1 | mutcd |
| walk signal, waiting | one tone each second | 1 s | 1 s | ok | 1 s | ok | +0 | mutcd |
| walk signal, waiting | length of the tone | at most .15 s | 0.1 s | ok | 0.1 s | ok | inside | mutcd |
| tram bell | partials of a cup-shaped bell: 1 : 2.4-2.8 : 4.2-5.4 : 6.4-7.6 | within 12 % | 43.1 % (most 1.00 2.01 2.76 3.98) | OUT | 2 % (most 1.00 2.58 4.70 6.96) | ok | 2 | bell |
| tram passing, 20 mph | over a car at that speed: FTA 82 dB(A) SEL at 50 mph, 20 log10(v) | 12 dB (±4) | 10.6 dB | ok | 11.4 dB | ok | -0.16 | fta |
| the city far off | octaves 125 Hz to 4 kHz: traffic noise of EN 1793-3 behind 300 m of air | rms under 3 dB | 2.86 dB (most -5.1 at 125) | ok | 2.86 dB (most -5.1 at 125) | ok | 2.86 | en1793 |
| the city far off | no loop comes round (likeness) | under .3 | 0.08  | ok | 0.039  | ok | inside | own |
| cabin, windows shut | keeps out above 1 kHz | over 30 dB | 21.7 dB | OUT | 31.6 dB | ok | inside | howard |
| cabin, windows shut | keeps out at 125 Hz | moderate: 5 to 15 dB | 5.95 dB | ok | 5.96 dB | ok | inside | howard |
| front tyres sliding | note of the squeal on dry road | 830 to 1100 Hz | 914 Hz | ok | 914 Hz | ok | inside | squeal |
| rear tyres sliding | note of the squeal on dry road | 700 to 980 Hz | 858 Hz | ok | 858 Hz | ok | inside | squeal |
| crash into a wall, outside, 30 mph | the blow itself (pulse 105 ms): 10 dB down | .08 to .2 s after the touch | 0.19 s | ok | 0.2 s | ok | inside | crash |
| crash into a wall, outside | 45 mph lasts longer than 15 (20 dB down) | 1.2 to 4 times | 1.88 x | ok | 1.53 x | ok | inside | own |
| crash into a wall, outside | true peak, four times oversampled | under -1 dBFS | -0.21 dBTP | OUT | -1.14 dBTP | ok | inside | peak |
| crash into a wall, from the seat, 30 mph | the blow itself (pulse 105 ms): 10 dB down | .08 to .2 s after the touch | 0.096 s | ok | 0.096 s | ok | inside | crash |
| crash into a wall, from the seat | 45 mph lasts longer than 15 (20 dB down) | 1.2 to 4 times | 1.59 x | ok | 1.59 x | ok | inside | own |
| crash into a wall, from the seat | true peak, four times oversampled | under -1 dBFS | -0.25 dBTP | OUT | -1.28 dBTP | ok | inside | peak |
| a drive of 50 s, from behind | true peak, four times oversampled | under -1 dBFS | -0.61 dBTP | OUT | -1.4 dBTP | ok | inside | peak |
| a drive of 50 s, from the seat | true peak, four times oversampled | under -1 dBFS | -2.61 dBTP | ok | -2.81 dBTP | ok | inside | peak |

**On 26 December, 58 of 59 checks passed**, up from 36.

On 1 January the [fuel-cut comparison](../data/out_engine_overrun.md) passed 57 of 59 checks on both builds. The outside crash at 30 mph took 0.21 s to drop 10 dB against a 0.20 s ceiling. The ratio of engine orders above the noise under load versus on overrun was 1.21 against a target of 1.3 to 1.8. Four other random seeds on the baseline gave 1.32 to 1.41. The change reduces pulsing above 2.5 kHz, while this count measures frequencies below 600 Hz.

How to read this honestly:

- 59 laws are those that somebody could be found to have measured, or that follow from geometry; they are not all that makes a sound real.
- Where the key is own, or the law says "our reading", the limit is ours. Laws were sharpened and faults of the test were mended while it was written: the length of a crash is counted from the touch and is the mean of four, which showed that it had been right before; the older version was measured again with the final test.
- The bus remains 3.7 dB under its target. The corrected width-dependent tail now measures 1.02 s at 22 m and 1.81 s at 30 m; both remain within the 0.8–2 s tolerance.

The offline Node harness rendered the four echo scenes (`echo7`, `echo`, `echo15`, `echo99`) in about 0.5 s each on GitHub Actions with the current graph, the same as the pre-feed baseline. Peak resident memory was 179,432 KB current versus 191,768 KB baseline. This is a deterministic runner comparison, not a real-phone CPU measurement.
Does the engine still stand out, now that buses and lorries are as loud as they should be? `tests/mix.js`, 2nd Street, from behind, engine minus everything else above 350 Hz, before > now: idling 11.7 > 11.4, 25 mph 6.2 > 8.1, half pedal 13.0 > 14.5, full gas 23.9 > 24.8, lifting off -2.5 > -1.7 dB. The city with the engine out: +.2 dB. One place, one drive.

Cost: 240 nodes at the start (245 before), 21.55 MB of sounds as before. The time in a browser's sound thread was not measured.

## Weather

| What | Known | In the game |
|---|---|---|
| Wet road | [3 dB(A) louder than a dry one at 70 km/h](https://trid.trb.org/View/42858); [1.6 dB(A) for one car, 45 to 90 km/h](http://www.conforg.fr/internoise2000/cdrom/data/articles/001040.pdf); [nearly all of it above 1 kHz](https://www.ioa.org.uk/system/files/proceedings/sj_butler_rn_vasudevan_the_effect_of_road_surfaces_on_vehicle_noise_in_dry_and_wet_conditions.pdf) | own tyres +4 dB, others' +2.8 dB of gain and a brighter band; heard as far as the car itself |
| Fog | [keeps back next to nothing](https://www.ioa.org.uk/system/files/publications/MR%20DELANY%20A%20REVIEW%20OF%20SOUND%20PROPAGATION%20IN%20THE%20LOWER%20ATMOSPHERE.pdf) | no filter for it |
| Horns in the fog | [Coast Guard Light List VI, 2022](https://navcen.uscg.gov/sites/default/files/pdf/lightLists/LightList_V6_2022.pdf), nos. 4420 and 4425, piers A and B of the Bay Bridge. The remarks stand apart from the names in the text that was read; by their order pier A gives one blast of 1 s every 30 s, pier B two with 1.5 s between | both, at their places. Pitch (320 Hz) and level ASSUMED; [a maker's horn for half a mile](https://sabik.com/wp-content/uploads/2024/10/sabik_marine_datasheet_sfh_1__sfh_6.pdf) has 653 Hz and 120.5 dB at 1 m |
| Rain | no measured level of a light rain found | levels ASSUMED: outside some 5 dB under the idling engine, from the seat about level with it |
| Birds | small ones are silent after dark [ASSUMED]; [some gulls call at night](https://yalerecord.org/?p=5723) | no chirping at night, a third of it in rain, a third of the gulls at night |

`node tests/sound.js` holds the coming and going of all of it, `WEATHER=rain node tests/mix.js` measures the balance.

## All sounds, and what is known of each

| Sound | State |
|---|---|
| Own engine: idle, load, overrun, limiter, shifts, intake, exhaust, turbo, start | orders, load and revs measured above. Limiter, shift and overrun bangs follow car.js; no published level found. Turbo and gear pitch assumed |
| Own tyres, wind | measured above. Kept 8 dB and more under what a microphone would find, because the engine is to be enjoyed |
| Squeal, scrub, parking groan | the notes measured; how it swells with slip is assumed |
| Joints, potholes, kerbs, rattles, brakes | tyre air 225 Hz and rim 335 to 1,305 Hz from sources in data/out_feel_bang.md; levels assumed. Braking has no sound of its own but the tyres': a sound car's brakes have none |
| Indicators | 87 a minute; the US rule allows 60 to 120 (FMVSS 108, not opened) |
| Horns, bells, walk signals | measured above |
| Crash, its parts, scraping, a broken car | the blow measured above. For the spectrum of a whole crash, and for glass, plastic and sheet metal in place, no figure was found: assumed |
| Cars, electric cars, buses, lorries, trams | measured above. Mopeds and bicycles are silent in the game |
| City, sea, voices, steps, birds, sea lions, sirens | the city's spectrum measured; steps 1.85 a second and the pitch of birds and sea lions without a source |
| Aeroplane, dogs, ballpark | silent in the game, and left so: no new sounds were to be added |
| Menu, guidance | made up on purpose; no law |

## Where the game leaves the truth on purpose

- The city lies some 18 dB under a car passing at 30 mph; in the real SoMa, by the levels above, perhaps 5 to 15 (our estimate). The engine comes first.
- The real way from idling quietly to full gas is about 48 dB (a magazine's 50 and 98 dB, data/out_sound_mix_phys.md); in the game it is 31, before the compressor. Everything between is pressed together, in the right order.
- Own tyres and wind stand lower against the engine than in a real car.
- A stereo pan and a darker tone stand for direction. There is no model of the outer ear, so on headphones front and back are told apart by tone only.
