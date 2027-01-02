# A wet tyre slides sooner, but is not softer

Looked up and measured on 1 January 2027. [S] source opened, [B] only the abstract read, [M] measured in the game, [A] assumed. Continues `out_rain.md`, whose braking figures stay as they are.

## What was wrong

The side force of a tyre is its limit times a curve of the slip angle. Water lowered the limit, and the whole curve shrank with it: at 40 mph on a full film a tyre was 41 % softer at every angle, also far below what even a wet road can hold. In a bend of 0.19 g a car lost 42 % of its side force within one step at the edge of the water, and gained 71 % on the way out. Nothing was near sliding.

## Sources

- [S] [Svendenius, Validation of the Brush Model towards VTI-measurement data recorded at Hällered 2005, Lund TFRT-7616](https://lup.lub.lu.se/search/files/4374572/8627410.pdf). A truck presses one car tyre on a test track, all tests at 70 km/h; lateral sweeps from 0 to 20 degrees. Stiffness is side force over load and slip (no unit, slip as a tangent), fitted between 0.2 and 10 degrees:

| tyre | road | stiffness, raw | corrected for sweep | friction |
|---|---|---|---|---|
| summer, ContiSportContact 225/45 R17, 4 kN | dry | 29 to 35 | 21 to 24 | 1.1 |
| the same | wet | 29 to 33 | 22 to 23 | 1.0 |
| winter, TS810 215/55 R16, 4 kN | dry | 24 to 28 | 18 to 20 | 1.1 to 1.2 |
| the same | wet | 27 to 29 | 20 to 21 | 1.0 to 1.1 |

  Ranges are those of its Table 3; its Table 1 lists the dry summer tyre at 2 kN, but the log of the tests at its end says 4 kN. The report warns that its slip and force sensors drift. The depth of the water is not given.
- [S] The brush model in the same report, equation 1: the slope at no slip is the stiffness alone; the slip at which everything slides is 3 x friction x load / stiffness. Less friction at the same stiffness moves the limit to a smaller angle.
- [B] [Salaani, Heydinger and Grygier, SAE 2006-01-0559](https://saemobilus.sae.org/content/2006-01-0559). Tyres shaved to 4/32 inch (3.2 mm) on a machine with a wetted belt. The side stiffness did fall as speed rose, and lowering only the friction of a dry model was not enough for their simulator. So "never softer" would be wrong too. NHTSA refused the slides with the curves, so no percentage is taken from them.
- [B] [SAE 2010-01-0770](https://saemobilus.sae.org/content/2010-01-0770), Dinges and others, seven radial tyres on a flat belt. Speed, load and depth of water have a significant effect on their forces; the abstract gives no number.

## What the game does

The grip lost to a film already had two parts: one at any speed (25 % on asphalt) and one that grows with speed (to 22 % at 24 m/s). The first now lowers the limit and brings it to a smaller angle by the same share, so the stiffness stays. The second, water wedged under the tread, costs limit and stiffness alike, as before. In plain physics under a raining or foggy sky there is only an even loss of up to 18 %, without speed; there all of the stiffness stays.

- [A] That split. The sources give its direction: stiffness kept at a thin film, lost with speed and depth. They do not give its size for this tyre or this film. The game's loss at 70 km/h (43 %) is far more than VTI's (about 9 %), so its water counts as deeper.
- [A] The same rule on wet steel and setts, with their own shares.
- [M] Grass uses a separate grip limit. Applying the pavement correction there increased side force by 20.6 % in the first step of the 40 mph gentle bend when uniform rain began. Excluding grass keeps that step identical to the dry run. This preserves the existing grass model. The track measurements cover asphalt only.
- No grip is added: no wet limit, no braking force and no dry number changed. Traction, ABS and the safety stop for people are untouched.

## Before and after

[M] Side force (all four tyres, steady speed, stability control off) in the first step on the other surface, as a share of the force before. Steering a tenth of the thumb, 0.16 g at 20 mph and 0.19 g at 40. Both kinds of handling agree to the second digit.

| | before | after |
|---|---|---|
| 20 mph, onto a full film | 0.67 | 0.88 |
| 20 mph, off it | 1.50 | 1.13 |
| 40 mph, onto it | 0.58 | 0.78 |
| 40 mph, off it | 1.71 | 1.29 |
| 40 mph, onto an evenly wet road, plain physics | 0.82 | 1.00 |

Turning rate one second after driving onto the film, as a share of before, default handling / plain physics:

| | before | after |
|---|---|---|
| 40 mph, 0.37 g | .975 / .977 | .989 / .989 |
| 60 mph, 0.22 g | .964 / .959 | .983 / .979 |
| 60 mph, 0.43 g | .936 / .935 | .965 / .963 |
| 60 mph, full lock (beyond the limit) | .417 / .280 | .525 / .364 |

[M] Straight stops from 30, 50, 80, 100 and 130 km/h, dry, half wet and wet, patches and even rain, both kinds of handling: the same to the centimetre. 80 to 5 km/h on a full film stays 33.61 m.

[M] Ten minutes of random thumbs over patches, full film and rain, both kinds of handling: no spin before or after. The average slide is the same or smaller (plain physics on full film 2.39 before, 2.09 degrees after).

[M] Hill starts on water, both sides or one side wet, at 6 and 15 %: not rolled back, before or after.

`node tests/real.js` holds the steps at the edge, the even rain and that two runs through puddles agree to the last bit. Its dry trace of the default handling is unchanged. `node tests/rain.js` holds stops, split roads and circles.

## Limits

- Thumb hard over on a full film, the front tyres now pass their best angle: the steering aid still aims for the dry one. The circle at 40 mph grows from 47.22 to 47.92 m. A real driver who turns too far on water runs wide as well.
- Braking hard in a wet bend with the thumb at six tenths, the largest slide goes from 10.9 to 11.1 degrees in the default handling and from 10.9 to 7.4 in plain physics. Lifting there: 8.0 to 8.1, and 8.6 to 9.1.
- Smoke, spray and squeal read the slip as a share of the best one, so near the limit on water they start a little sooner.
- Not mended: plain physics under falling rain stops from 80 to 5 km/h in 25.2 m, while the drying road and the track test need 33.6. No source here says how deep a light rain stands on this asphalt.
- No aquaplaning, no water carried in the tread onto a dry road. Not tried: a phone, or the picture.


## Hydroplaning evidence and next calibration gate (2 January 2027)

- [S] The U.S. Federal Highway Administration notes that water-film thickness has little effect below 20 mph but becomes more important above 40 mph; thicker films can cause hydroplaning, and tire design and condition change the result: https://highways.dot.gov/safety/speed-management/guidelines-use-variable-speed-limit-systems-wet-weather/chapter-2-driver
- [S] FHWA HEC-22 describes full dynamic hydroplaning as a water wedge lifting the tread and gives 89 km/h (55 mph) at 2 mm (0.08 in) as a possible onset, while warning that speed and depth can be lower or higher with different tires, loads, inflation, tread and pavement: https://www.fhwa.dot.gov/engineering/hydraulics/pubs/10009/10009.pdf
- [A] These measurements do not justify changing the current rain multiplier. The game presently exposes a wetness scalar and a mapped film, but not water depth, tread depth or drainage state. Any hydroplaning implementation must add those inputs and first hold a deterministic test for a measured puddle case.
- [M] The 25.2 m falling-rain stop and the 33.65 m full-film stop are intentionally separate scenarios: the former uses the global uniform rain/fog wetness assumption, while the latter uses a wheel-sampled full-film patch. They must not be compared as one calibration target.
