# Sound: every law, and how far the game is from it

All sound is worked out in `src/audio.js`; there is no recording in the game and none was used or measured to make it. This page says what each sound has to obey, where the figure comes from, and what the game does.
**A program can prove pitch, level, spectrum, timing and decay. It cannot prove that something sounds like the real thing.** Nobody with ears has judged this page yet.

    node tests/acoustics.js /tmp/a              renders each sound by itself (a minute or two)
    python3 tests/acoustics.py /tmp/a --more    measures it against the laws below; a second folder prints before and after

## The laws

Levels are compared, never absolute: a phone has no fixed loudness. "Opened" means the figure was read on the page itself on 26 December 2026 by a program that reads pages; "not opened" means that it is quoted from knowledge of the document.

| Key | Law | Figures | Source |
|---|---|---|---|
| order | An engine sounds at k n / 60 Hz, k = 1/2, 1, 3/2 ...; a four-stroke six fires at k = 3 | f = 3 n / 60: 40 Hz at 800 rpm, 360 at 7,200. Tolerance 1 % | [SonoDyno](https://arxiv.org/pdf/2611.06262), opened |
| sonodyno | Full load leaves 1.3 to 1.8 times as many orders 6 dB over the noise as the overrun does (six of seven engines, 1,500 to 3,000 rpm), and the top grows most | allowed here 1.15 to 2; "most" read as 3 dB or more, 1 to 5 kHz against 60 to 400 Hz (our reading) | the same, opened |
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
| howard | A closed car keeps out over 30 dB above 1 kHz and only moderately near 100 Hz | -2 dB tolerance at the top, 5 to 15 dB at 125 Hz (our reading of "moderate") | [Acoustics Australia 39-2](https://www.acoustics.asn.au/journal/2011/2011_39_2_Howard.pdf), opened |
| r28 | Horns: 87 to 112 dB(A) at 7 m on the car; 105 dB(A) or more between 1.8 and 3.55 kHz, and more there than above; there within .2 s | against a car at 30 mph at 7.5 m (69 dB(A)): +18 to +43 dB | [UN R28](https://www.marklines.com/statics/unece/pdf_201805/R028am5e.pdf), opened |
| horn | Best fanfare pair found 405 and 505 Hz | ratio 1.25 | data/out_real_sound.md, 9 |
| mutcd | Walk: 8 to 10 ticks a second, 880 Hz strongest. Locator: .15 s or less, once a second. At most 5 dB over the street, heard 2 to 4 m away | | [MUTCD 2009, 4E.11, 4E.12](https://mutcd.fhwa.dot.gov/htm/2009/part4/part4e.htm), opened |
| bell | A cup has no harmonic series. Thin half sphere 1 : 2.81 : 5.43; bells measured 1 : 2.56 : 4.56 : 6.92 : 9.61 | 12 % about 1 : 2.6 : 4.8 : 7 | [Rayleigh 1890](https://www.hibberts.co.uk/on-bells-lord-rayleigh-1890/), [Hibbert](https://www.hibberts.co.uk/hemispherical-bells/), opened |
| fta | Rail transit: SEL 82 dB(A) at 15 m and 50 mph, 20 log10(v) | turned into the highest level for one train at 20 mph: 12 dB over a car | [FTA manual, 5-1, 5-2](https://www.transit.dot.gov/sites/fta.dot.gov/files/docs/FTA_Noise_and_Vibration_Manual.pdf), opened; the last step is ours |
| en1793 | Spectrum of road traffic | thirds of EN 1793-3 in octaves without the A-weighting, less 300 m of air | not opened |
| squeal | Summer tyres in dry corners 830 to 980 Hz, higher when hot | the front pair of the game may go to 1,100; rear ones, wider, from 700 (assumed) | data/out_real_sound.md, 11; the paper could not be opened again |
| crash | A crash is over in under 200 ms, about 145 dB in the car; the game's own car needs 84 to 105 ms at 30 mph | 10 dB down after .08 to .2 s | [Air bags and hearing](https://pmc.ncbi.nlm.nih.gov/articles/PMC3217582/), opened |
| peak | Headroom for converters and coders | under -1 dBFS between the samples too | EBU R128, not opened |
| own | No source: our own demand | a loop must not be recognised | - |

Also read, no law made of it: noise in Central SoMa 66 to 78 dB(A) Ldn, Bluxome Street 66, Fourth south of Bryant 74, Second and Bryant 76 ([EIR, table IV.E-2](https://sfplanning.s3.amazonaws.com/sfmea/CentralSoMaPlanDEIR_11-iv-e-noise.pdf)); a 911 GT3 Touring at 70 mph 79 dB(A) inside, quiet cars 64 to 68 ([Car and Driver](https://www.aol.com/articles/fortunate-sones-were-changing-way-140000619.html)); squeal of trams about 500, 1,250 to 1,600 and 2,500 Hz, flanges 5 to 10 kHz ([Thompson](https://eprints.soton.ac.uk/421407/1/P246_Thompson_A_state_of_the_art_review_of_curve_squeal_noise_FINAL.pdf)); sirens wail 800 to 1,700 Hz in 4.92 s (Howard); an iPhone's speaker rises from about 400 Hz ([Audiokinetic](https://audiokinetic.com/en/blog/loudness-and-frequency-response-on-popular-smart-phones)); US minimum sounds of electric cars ([FMVSS 141](https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-571/subpart-B/section-571.141)).

## Measured, before and after 26 December 2026

"most": the largest error and where. Before = live version 0fe1cc2.

TABLE

## All sounds, and what is known of each

| Sound | State |
|---|---|
| Own engine: idle, load, overrun, limiter, shifts, intake, exhaust, turbo, start | orders, load and revs measured above. Limiter, shift and overrun bangs follow car.js; no published level found. Turbo and gear pitch assumed |
| Own tyres, wind | measured above. Kept 8 dB and more under what a microphone would find, because the engine is to be enjoyed (24 December) |
| Squeal, scrub, parking groan | the notes measured; how it swells with slip is assumed |
| Joints, potholes, kerbs, rattles, brakes | tyre air 225 Hz and rim 335 to 1,305 Hz from sources in data/out_feel_bang.md; levels assumed. Braking has no sound of its own but the tyres': a sound car's brakes have none |
| Indicators | 87 a minute; the US rule allows 60 to 120 (FMVSS 108, not opened) |
| Horns, bells, walk signals | measured above |
| Crash, its parts, scraping, a broken car | the blow measured above. For the spectrum of a whole crash, and for glass, plastic and sheet metal in place, no figure was found: assumed |
| Cars, electric cars, buses, lorries, trams | measured above. Mopeds and bicycles are silent in the game |
| City, sea, voices, steps, birds, sea lions, sirens | the city's spectrum measured; steps 1.85 a second and the pitch of birds and sea lions without a source |
| Aeroplane, dogs, ballpark | silent in the game, and left so: nothing new was asked for |
| Menu, guidance | made up on purpose; no law |

## Where the game leaves the truth on purpose

- The city lies some 18 dB under a car passing at 30 mph; in the real SoMa, by the levels above, perhaps 5 to 15 (our estimate). The user asked for less of it.
- The real way from idling quietly to full gas is about 48 dB (a magazine's 50 and 98 dB, data/out_sound_mix_phys.md); in the game it is 31, before the compressor. Everything between is pressed together, in the right order.
- Own tyres and wind stand lower against the engine than in a real car.
- A stereo pan and a darker tone stand for direction. There is no model of the outer ear, so on headphones front and back are told apart by tone only.
