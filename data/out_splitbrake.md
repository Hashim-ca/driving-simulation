# Braking with one side on something slippery

Looked up and measured on 1 January 2027. [S] source opened and read, [M] measured in the game, [A] assumed. Continues `out_rain.md` ("Braking with one side on water") and `out_wet_grip.md`. Friction coefficients have no unit; yaw is how far the car turns away from its line.

## What was wrong

The ABS already eases the brake on the side with more grip, so that the car does not turn towards it. It only knew about water. Steel, painted lines, slabs and setts take grip too, but were left out of its comparison, and in the dry game, which hands the car no map of water, it never ran at all.

So a small difference turned the car more than a big one. [M] Plain physics, full braking from 60 mph, hands off:

| one side asphalt, the other | grip missing there | fastest turn | yaw |
|---|---|---|---|
| a full film of water | 25 to 47 % | 2.4 deg/s | 2.6 deg |
| dry paint | 18 % | 3.5 deg/s | 3.4 deg |
| dry steel | 38 % | 8.1 deg/s | 6.3 deg |

On wet asphalt with one side on wet steel it turned 10.5 degrees and ended 6.7 m to the side.

## Sources

- [S] [Automotive engineering lecture, chapter 9, pages 194 to 196](https://www.euromotor.org/pluginfile.php/1477/mod_resource/content/0/pdf_script/lecture3.pdf#page=97). The rear axle of a car is normally controlled "select-low": the wheel with less grip sets the brake pressure for both, because a rear axle that loses its side force breaks away. At the front the wheel with more grip gets its pressure more slowly (yaw moment reduction), so that the driver has time to steer against it. No numbers on the axes of its figure.
- [S] [NHTSA, 49 CFR 571, 10 March 1995](https://www.govinfo.gov/content/pkg/FR-1995-03-10/html/95-5410.htm), section on control strategies. Written for lorries and buses. Select-low leaves the gripping wheel side force to spare and steadies the vehicle, and lengthens the stop on a split road. Steering axles start that way and then pass smoothly to each wheel on its own.
- [S] [UN Regulation 13-H, 2026/502, Annex 6](https://eur-lex.europa.eu/eli/reg/2026/502/oj/eng), 5.3.4 to 5.3.7. Passenger cars, 50 km/h, full brake, kH at least 0.5 and at least twice kL. No more than 15 degrees of yaw, inside a lane of 3.5 m. The driver may turn the steering wheel 120 degrees in the first two seconds, 240 in all. The formula in Appendix 3 is a picture there; it was read in [an older print of the same regulation](https://gsa.gov.gh/wp-content/uploads/2019/07/GS-4013H-2019.pdf) (page 69): braking rate at least 0.75 (4 kL + kH) / 5, and at least kL, laden.
- [S] [Karyotakis and others, Vehicle System Dynamics 2026](https://research.chalmers.se/publication/551046/file/551046_Fulltext.pdf), section 4. Calculated, no road test: 70 km/h, high side 1.0. Select-low at the rear steadies the car but costs distance where the difference is large. Up to a difference of 0.8 in friction it hardly matters whether slip is held under its peak. The best stop needs steering against the pull.
- [S] [Harlow, Skid Resistance and Pavement Marking Materials](https://saferroadsconference.com/wp-content/uploads/2016/05/2-HARLOW-A-Skid-resistance-and-pavement-FP.pdf), section 7. Pendulum readings (BPN) of markings 9 to 13 below the road beside them, for example 62 against 75, 54 against 63; alkyd paint 19 to 22 below. Supports that paint has less grip than the road. A pendulum number is not a tyre's friction, so the game's 18 % stays [A].

Not read: NHTSA's own split-road tests of cars (DOT HS 809 747, SAE 1999-01-1287); the site refuses automatic downloads. No measurement of a tyre on steel plates was found: 0.62 dry (0.80 in the normal handling) stays [A].

## What the game does now

The rear axle compares everything the road takes: water and surface. The front axle compares water only, as before. One sum per wheel (`w.poor`), no new number: the 90 % at the rear, its ceiling and the 2 m/s are those of `out_rain.md` and remain [A]. It only ever takes brake force away. No grip, no steering and no pedestrian stop was touched.

**Why not the front as well.** Tried. It turns least, but holds the front brake back for the whole stop, and the lecture describes only a slower rise there. It costs twice the distance (plain, steel, 60 mph: 44.45 m instead of 40.71). That the front already does so for water is an older choice [A], left alone.

## Before and after

[M] One side asphalt, the other as named; level road, 120 steps a second, boundary under the middle of the car. Hands off: yaw and way to the side. Stopping distance: with a simple driver who holds the line [A], so that the car does not slide off the bad side.

| | yaw, deg | to the side, m | stop, m | both sides good / both bad, m |
|---|---|---|---|---|
| plain, 25 mph, steel | 1.9 to 1.3 | .09 to .07 | 6.57 to 7.22 | 5.33 / 8.54 |
| plain, 40 mph, steel | 4.7 to 3.1 | .59 to .43 | 16.71 to 18.39 | 13.58 / 21.70 |
| plain, 60 mph, steel | 6.3 to 4.1 | 2.24 to 1.52 | 37.03 to 40.71 | 30.11 / 47.95 |
| plain, 40 mph, paint | 1.7 to 1.2 | .19 to .13 | 14.88 to 15.44 | 13.58 / 16.47 |
| plain, 60 mph, paint | 3.4 to 2.4 | .90 to .62 | 32.98 to 34.22 | 30.11 / 36.48 |
| plain, 40 mph, wet paint on a wet road | 2.0 to 1.2 | .36 to .22 | 23.13 to 24.17 | 21.07 / 25.64 |
| plain, 40 mph, wet steel on a wet road | 4.5 to 3.3 | 1.22 to .97 | 30.81 to 34.46 | 21.07 / 41.56 |
| plain, 60 mph, wet steel on a wet road | 10.5 to 3.8 | 6.71 to 2.83 | 75.26 to 84.17 | 50.74 / 101.26 |
| normal, 40 mph, steel | 2.0 to 1.3 | .22 to .15 | 15.04 to 15.68 | 13.59 / 16.87 |
| normal, 60 mph, steel | 3.7 to 2.8 | 1.02 to .72 | 33.33 to 34.76 | 30.11 / 37.37 |
| either, 60 mph, water | 2.6, same | 1.10, same | 46.49, same | 30.11 / 50.74 |

Even ground: the same stop to the centimetre. Paint has no effect in the normal handling, before or after.

[M] The conditions of R13-H, plain physics, 50 km/h, dry asphalt against wet steel (kH 1.19, kL .41, both from the mean of a whole stop, car without load): it asks for a rate of .42; .60 before, .57 now. With the driver 0.8 degrees of yaw, front wheels turned by at most 1.5. Both states pass; this only shows that the longer stop is within what real cars are allowed.

[M] On the map: 413 full stops spread over the traffic lanes, in the middle and 0.8 m to either side, from 40 mph, hands off:

| | stop, mean | stop, worst twentieth from | yaw, worst twentieth from |
|---|---|---|---|
| plain, dry | 14.26 to 14.46 m | 15.07 to 15.53 m | 1.73 to 1.15 deg |
| plain, after rain | 18.44 to 18.61 m | 20.63 to 21.14 m | 1.87 to 1.18 deg |
| normal, dry | 13.62 to 13.62 m | 13.69 to 13.73 m | .12 to .09 deg |

- In plain physics paint matters most: on 24 % of the places sampled on the lanes the two sides differ, nearly all by paint. That share is too high, because the map keeps paint in squares of 1 m, wider than a 12 cm line.
- Steel under one side only is rare (0.25 %) and short, 5.5 m at most on Bryant. The long steel strips in the first table are a test, not a street.
- [M] To the last bit as before, over two minutes of random driving in both kinds of handling: dry road, puddles, even rain, and mixed ground with `care` at .5 or with neither brake nor stability control. When stability control brakes a nose that runs wide, it goes through the same rule and so differs on steel or paint.
- [M] A light foot: up to three tenths of the pedal the stop changes by less than 10 cm.
- Cost: 7.25 us a step before, 7.06 now, in Node on a busy machine, so no difference that could be measured. No garbage, no draws, no textures, no shader.

`node tests/splitbrake.js` holds the table's order, the side it pulls to, left and right alike, that a split stop lies between the two even ones, and repeats to the last bit.

## Limits

- **It is a trade**: straighter, but 4 % longer on paint and 10 % on steel for a driver who steers anyway.
- The comparison uses the friction under the wheels of the step before, which a real ABS has to guess from wheel speeds over some tenths of a second. So over a small cover it reacts sooner than a real one.
- Grass against asphalt, a flat tyre and hot tyres on one side are still not in the comparison.
- The front keeps its pull. Real yaw moment reduction lets pressure rise slowly; no measured rise was found, so none was invented.
- Not tried: a phone, a browser, and how it feels to a thumb.
