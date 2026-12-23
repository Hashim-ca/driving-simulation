# The wide-body car: numbers behind models/coupe.py and src/car.js

Collected 2026-12-23. Body, arches, lamps, wing and wheels are our own design; only figures are taken from real cars. The drivetrain, gearbox and brakes keep the figures in `out_sportscar.md`.

Kinds of number: **P** published by a maker, **M** measured by a road tester, **S** from a study or a textbook, **R** reported second hand, **E** assumed by us, **W** worked out.

## Road and track versions of rear-engined cars
| | value | kind | source |
|---|---|---|---|
| 992 GT3 RS: power, torque, top revs | 386 kW at 8,500; 465 Nm at 6,300; 9,000 rpm | P | [1] |
| Weight, DIN empty | 1,450 kg | P | [1] |
| Wheelbase; track front / rear | 2,457 mm; 1,630 / 1,582 mm | P | [1] |
| Length / width / height | 4,572 / 1,900 / 1,322 mm | P | [1] |
| Tyres | 275/35 ZR 20 and 335/30 ZR 21 on 10 and 13 inch rims | P | [1] |
| Gears 1 to 7, final drive | 3.75 2.38 1.72 1.34 1.11 0.96 0.84; 4.27 | P | [1] |
| Discs | 408 x 36 and 380 x 30 mm | P | [1] |
| Drag coefficient, area, product | 0.39, 2.21 m2, 0.862 m2 | P | [1] |
| Steering ratio, turning circle | 14.1:1; 10.5 m | P | [1] |
| 0-100, 0-200 km/h, top speed | 3.2 s, 10.6 s, 296 km/h | P | [1] |
| Downforce at 200 and 285 km/h | 409 and 860 kg | P | [2] |
| Its low-drag setting | 306 kg | R | [3] |
| Downforce, front : rear | 30 : 70 | R | [3][4] |
| 991.2 GT3 springs, front / rear | 45 / 120 N/mm | R (owners) | [5] |
| 991.2 GT3 RS springs | 100 / 160 N/mm | R (owners) | [5] |
| 992 GT3 RS springs against the GT3 | about half as stiff again | R | [4] |
| Locking of the rear differential, GT3 manual | 30 % driving, 37 % overrun | P | [6] |
| 2016 GT3 RS: weight, split | 1,431 kg; 38.3 : 61.7 | M | [7] |
| 2016 GT3 RS: 0-60, quarter mile, 70-0, skidpad | 3.0 s; 11.1 s at 127 mph; 140 ft (42.7 m); 1.08 g | M | [7] |
| 2018 GT2 RS (700 hp): 0-60, quarter mile, skidpad | 2.6 s; 10.3 s at 140 mph; 1.12 g | M | [8] |
| GT3 Touring on the softest road-legal track tyre: 60-0, skidpad | 102 ft (31.1 m); 1.23 g, down to 1.17 g by the fifth lap | M | [9] |

Not found published: roll and dive in degrees per g, height of the centre of mass, inertia. Ours are assumed.

## Tyres
- Our sizes, 285/35 R 19 and 345/35 R 19, follow from the size code: 682 and 724 mm across (W). We did not look for a maker who sells both today.
- Friction falls with load. Textbook data of one tyre: 1.10 at 900 lb, 1.08 at 1,350 lb, 0.97 at 1,800 lb, and the best slip angle grows from 5.6 to 6.7 degrees (S) [10]. In the model: at twice the load a tyre is made for, 11 % less friction and a best angle 20 % larger.
- Side force follows the wheel with a delay: it needs 0.12 to 0.45 m of rolling, roughly a wheel's radius (S) [11]. In the model 0.32 m in front, 0.36 m behind.
- Heat: a sports tyre's grip against tread temperature is close to a parabola, best near 80 degrees in one study (S) [12]. In the model: 2 % less at 40 degrees, 8 % less at 160.
- Curve: Pacejka's formula. Past its top the side force falls slowly, 6 % at twice and 14 % at four times the best angle. How fast it falls is assumed (E).
- Braking or driving takes away from cornering: a friction ellipse, 16 % longer along the tyre when driving (E, fitted to the launch).

## How a rear-engined car behaves, and what makes it so in the model
- **It pushes on the way in.** Testers find it unwilling to turn into slow corners, and at the skidpad's limit it runs wide in a harmless way [7][8]. In the model: 38 % of the weight on the front wheels, and anti-roll stiffness in front that nearly lifts the inner front wheel.
- **It comes round when you lift or trail the brake.** Road testers felt this strongly on the fastest version [8]. In the model the engine now brakes the rear wheels only, and all of the load transfer reaches the tyres.
- **The pendulum.** An engine behind the axle means much inertia about the upright axis: it starts to turn late and stops turning late [13]. Yaw inertia 2,400 kg m2 (E).
- **It hooks up on the way out.** Under power up to four fifths of the weight sits on the 345 mm tyres (W).
- **A held drift** is a balance that falls apart unless somebody steers it. Stanford's test car, 1,724 kg, held 27.7 degrees at 8 m/s with 15 degrees of counter-steer (S) [14]. Near it the throttle steers too, because drive force takes side force away from the sliding tyres. Ours holds 31 degrees with 10 of counter-steer at 32 mph.

## What wide arches, wide tyres and a wing change (our assumptions)
Weight with driver 1,640 kg (E: 1,565 empty). Track 1,645 mm at both ends (our design). Drag from the published 0.862 m2, which gives 0.528 v2 newtons; before, 0.52 had only been fitted to the top speed. Downforce 293 kg at 200 km/h, 31 : 69, close to the low-drag setting above; at 30 mph that is 17 kg, so in town the wing is there for its looks. Wheel rates 48 and 78 N/mm (E).

## Before and after, against the road
`node tests/dynamics.js` prints these. "Road" is the nearest published or measured figure above.

| | before | now | road |
|---|---|---|---|
| 0-60 mph | 2.72 s | 2.77 s | 2.6 to 3.0 s |
| 0-200 km/h | 9.64 s | 9.46 s | 9.7 to 10.6 s |
| Quarter mile | 10.78 s | 10.77 s | 10.3 to 11.1 s |
| 60-0 mph | 29.6 m | 30.1 m | 31.1 m |
| 70-0 mph | 40.1 m | 40.5 m | 42.7 m |
| Skidpad | 1.04 g | 1.14 g | 1.08 to 1.23 g |
| Side force at 120 mph | 1.01 g | 1.25 g | more than at the skidpad |
| Downforce at 200 km/h | none | 293 kg | 306 to 409 kg |
| Front share of the load, hard braking | 55 % | 61 % | 60 % (W, from the split and an assumed height of 0.46 m) |
| Roll | 1.9 deg/g | 1.7 deg/g | not published |
| Understeer below half a g | 1.6 deg/g | 0.9 deg/g | not published |
| Lift off at 70 mph near the limit: tail comes round | 0.7 deg | 5.9 deg | clearly felt [8] |
| the same at 45 mph | 0.5 deg | 2.8 deg | |
| A third of the brake in a corner, 70 mph | 13 deg, by a trick | 11 deg, mostly by load transfer | clearly felt [8] |
| Drift button: 15 degrees of angle after | 0.47 s | 0.43 s | |
| Drift angle held, counter-steer | 31 and 9 deg | 32 and 10 deg | 28 and 15 deg [14] |
| Tightest line at 30 / 20 / 12 mph with the town help | 14.8 / 7.5 / 4.6 m | 13.9 / 6.7 / 4.2 m | |

`tests/check.js` starts its stops with a foot still on the gas and gets about a metre more: 31.5 m from 60 mph.

## Not physical on purpose
- The thumb asks for a share of the tightest line, not for an angle of the wheel; some counter-steer is added when the tail is out by more than 5 degrees.
- Stability control brakes the outer front wheel when the tail comes round by more than 7 degrees unasked. Real cars have it too; ours also damps the turning a little.
- A slide that is asked for (Drift button, full gas with the thumb well over) loosens the rear tyres until the angle the thumb wants is reached, then holds it.
- In town, eased off the gas, the tyres get up to 18 % more grip, so that corners fit between the kerbs.

## Sources
Read 2026-12-23, some as copies stored earlier.
1. Maker's data sheet, 911 GT3 RS, EU, 08/2022: https://newsroom.porsche.com/dam/jcr:1d390f77-93c3-49c0-89c7-634f5f02b26a/S22_3515_en.pdf
2. Maker's press kit, 992 GT3 RS: https://newsroom.porsche.com/dam/jcr:46a23375-e7ee-4507-a577-d9761b784d33/992%20911%20GT3%20RS%20Press%20Kit%201.pdf
3. Excellence, aero of the 992 GT3 and GT3 RS: https://www.excellence-mag.com/issues/299/articles/992-gt3-gt3-rs-aero-tech
4. Evo India, 2022-09-13: https://www.pressreader.com/india/evo-india/20220913/281818582676122
5. Rennlist, owners on spring rates: https://rennlist.com/forums/991-gt3-gt3rs-gt2rs-and-911r/1160482-spring-rates-for-991-1-gt3-and-gt3rs-991-2-gt3-and-gt3rs.html
6. Maker's press release, 992.2 GT3 (the file is named GT3 RS, the text gives the GT3's figures): https://newsroom.porsche.com/dam/jcr:fe2fb6d3-d0e3-44d8-8f2d-d82a66674718/PAG-911-GT3-RS-EN.pdf
7. Car and Driver test of the 2016 GT3 RS, reprinted: https://autos.yahoo.com/2016-porsche-911-gt3-rs-215700971.html
8. Car and Driver test of the 2018 GT2 RS, reprinted: https://autos.yahoo.com/2018-porsche-911-gt2-rs-150000632.html
9. Edmunds, 2026 GT3 Touring: https://www.edmunds.com/car-news/2026-porsche-gt3-touring-track-tested.html
10. Milliken and Milliken's data as quoted on Wikipedia: https://en.wikipedia.org/wiki/Tire_load_sensitivity
11. Wikipedia, relaxation length: https://en.wikipedia.org/wiki/Relaxation_length
12. Study of driver actions and tyre heat in a rear-driven race car: https://www.academia.edu/36799804/Optimisation_of_driver_actions_in_RWD_race_car_including_tyre_thermodynamics
13. Motor1 on where the engine sits: https://www.motor1.com/features/771613/motor101-mid-engine-cars-handle-better/
14. R. Hindiyeh, Dynamics and Control of Drifting in Automobiles, Stanford 2013: https://ddl.stanford.edu/sites/g/files/sbiybj25996/files/media/file/2013_thesis_hindiyeh_dynamics_and_control_of_drifting_in_automobiles_0.pdf
