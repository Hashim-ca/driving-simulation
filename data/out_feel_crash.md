# Knocks: numbers behind the contact in src/car.js, src/lurch.js and tests/crash.js

Collected 2026-12-24. **M** measured in a study, **E** assumed or chosen by us.

## What real ones do, and what the game does
| | real | kind | game |
|---|---|---|---|
| Part of the closing speed that comes back, bumper to bumper, 0.8 to 5.8 m/s | from .73 at 0.8 m/s down to .20 at 2.9 m/s, falling with speed | M [1] | .29 at 0.8, .12 at 7, .09 at 13 m/s; nothing below .15 m/s. Less than measured at a crawl on purpose: a car that hops off a wall looks like rubber on a screen |
| Time of the touch, same tests | 98 to 215 ms, not tied to speed | M [1] | 80 to 110 ms at walking pace, 25 ms at 15 mph, one or two steps at 30. Real cars get their long stop by crushing half a metre; ours stay whole, so bumper and wall together give 3 to 7.5 cm |
| Peak in such a tap | .6 to 8.8 g | M [1] | 1 to 3 g at walking pace |
| Belted people sideways, 4 g sled at 6 km/h: head | 27 to 36 cm, furthest after .20 s | M [2] | 1 cm at a tap, 6 at 15 mph, 9 at most, after .10 to .15 s. Far smaller, because on a phone the whole picture moves with the head |
| Friction of paint and plastic on a wall, on another car; a pole bites in | not found openly | E | .34, .26, .55 to .60; less at a crawl with the foot down, so nobody stays stuck |
| Mass of what is struck | | E | 1,850 kg car, 2,400 van, 9,000 truck, or Sim.mass; train and wall do not move |

## Twelve standard crashes and a wedge, before (b0ac831) -> now
`node tests/crash.js [car.js]`, flat ground, no driver reaction beyond what the name says.

| crash (touch, m/s) | stopped after, ms | comes back, m/s | turned after 1.5 s, deg | peak, g | dive / rise, deg | roll, deg | swings pitch, roll | knocks told |
|---|---|---|---|---|---|---|---|---|
| parking tap, nose, 2 mph (0.8) | 8 -> 83 | 0.00 -> 0.03 | -0 -> 0 | 10.2 -> 1.6 | 0.0/0.1 -> -0.5/0.2 | -0.1/0.0 -> -0.0/0.0 | 0/0 -> 1.5/0 | 1 |
| parking tap, tail, 2 mph (0.6) | 8 -> 108 | 0.00 -> 0.03 | 0 -> 0 | 7.5 -> 0.7 | -0.1/0.0 -> -0.2/0.3 | -0.0/0.0 -> -0.0/0.0 | 0/0 -> 1/0 | 1 |
| wall head on, 15 mph (5.6) | 8 -> 25 | 0.70 -> 0.76 | -0 -> -0 | 76.9 -> 37.2 | -0.0/0.8 -> -2.1/0.8 | -0.5/0.2 -> -0.2/0.1 | 2/2 -> 2.5/1.5 | 1 |
| wall head on, 30 mph, foot stays down (14.2) | 8 -> 17 | 1.79 -> 1.25 | -0 -> 0 | 195.8 -> 96.0 | -0.6/1.6 -> -2.8/0.9 | -1.1/0.6 -> -0.5/0.4 | 2.5/2.5 -> 2.5/2.5 | 2 |
| wall head on, 50 mph (21.7) | 8 -> 8 | 2.73 -> 1.88 | -1 -> 1 | 298.8 -> 266.9 | -0.8/2.4 -> -2.7/1.0 | -1.5/0.7 -> -0.6/0.5 | 2/2.5 -> 2/2.5 | 1 |
| wall at 30 degrees, 30 mph (13.8) | - -> - | 0.00 -> 0.00 | -30 -> -30 | 43.4 -> 23.1 | -0.1/0.3 -> -1.3/0.2 | -0.6/1.0 -> -0.6/1.1 | 1.5/2 -> 1.5/3 | 1 |
| corner into a pole, 25 mph (10.5) | 8 -> 17 | 0.65 -> 0.70 | -5 -> -13 | 137.7 -> 67.8 | -0.2/1.2 -> -2.4/1.0 | -1.4/2.2 -> -0.9/1.2 | 3/3 -> 2.5/4.5 | 1 |
| side swipe of a parked car, 25 mph (11.5) | 8 -> - | 0.46 -> 0.00 | -5 -> -1 | 149.9 -> 45.8 | -0.4/1.1 -> -2.6/0.7 | -1.2/2.3 -> -1.1/1.5 | 2/4 -> 2/3.5 | 4 |
| into the back of a car at 10 mph, 25 mph (10.0) | - -> 1058 | 0.00 -> 0.00 | -0 -> -0 | 74.8 -> 21.7 | -0.1/0.6 -> -1.6/0.3 | -0.4/1.0 -> -0.2/0.5 | 1.5/2 -> 2.5/2 | 2 |
| kerb at 20 degrees, 20 mph (9.0) | - -> - | 0.00 -> 0.00 | 1 -> 1 | 0.3 -> 1.3 | -1.1/1.3 -> -1.1/1.3 | -0.8/1.2 -> -0.8/1.0 | 3.5/4.5 -> 3.5/4.5 | 4 |
| nose into a passing train (2.9) | 8 -> 42 | 0.38 -> 0.34 | 0 -> -0 | 41.5 -> 11.8 | 0.0/0.4 -> -1.2/0.6 | -0.7/1.2 -> -0.7/1.0 | 1/2.5 -> 2/2.5 | 1 |
| scrape along a wall, 30 mph (13.6) | - -> - | 0.00 -> 0.00 | 6 -> 6 | 6.3 -> 1.6 | -0.1/0.0 -> -0.3/0.0 | -0.3/0.1 -> -0.5/0.0 | 0/1 -> 1/1 | 1 |
| wedged between two cars, 12 mph (6.8) | 8 -> 50 | 0.00 -> 0.00 | -1 -> -1 | 82.8 -> 31.2 | -0.2/0.7 -> -2.4/0.5 | 0.0/0.3 -> -0.0/0.1 | 1.5/0.5 -> 2/0 | 2 |

Before, every stop took one step of 8 ms, whatever the speed, and the nose rose instead of dipping.

## How it works
- What the body touches is gathered into meetings, one for each thing and direction. A meeting has a beginning (the blow: the car is stopped evenly over the few centimetres), a moment of coming back, and after that rest or scraping. So one touch is one knock, a wall of many short pieces is one wall, and nothing buzzes.
- A blow turns the body by its lever arm: a corner hit swings the car, at 30 degrees along a wall the nose is thrown round until the tail touches. The blow comes low, so the nose dips and the roof leans towards what was struck; the springs of the car do the rest.
- After a knock the drive is cut (car.jar, back within .4 s), the wheels do not spin against a wall (car.against), and reverse is taken at once when the brake is pressed.
- The front wheels are tugged towards the corner that was struck or the kerb that was climbed (car.tug, up to 2.5 degrees at the wheels, some 20 at the rim, over in .15 s).
- The camera behind and the driver's head get the speed the car lost and are caught by a spring: one way on, back, done. No random shaking. In a scrape a tremble of about a pixel, faster with speed. All off with reduced motion.

## Sources
Read 2026-12-24.
1. SAE 2002-01-0540, low speed collinear impacts, appendix C: https://assets.noviams.com/novi-file-uploads/tbtla/Documents/Biomechanics_Defense_Experts_Referenced_Materials/12_sae_2002-01-0540_low_speed_collinear_impact_severity-d0dd0663.pdf
2. Volunteer and dummy head, lateral sled tests, TU Graz: https://graz.pure.elsevier.com/files/70005641/Volunteer_and_Dummy_Head.pdf
