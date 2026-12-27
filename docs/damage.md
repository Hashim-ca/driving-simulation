# How cars break

The laws are in `src/damage.js`, what they do to the drive is in `src/car.js` (`ail`, `meet_`), and `node tests/damage.js` checks both.

## How sure this is
The web search for this page (25 December 2026) gave titles and addresses only, and no page was opened. So **no number here was read from a source on that day.** Each one is marked:

- **K** general knowledge of crash tests, reconstruction and repair, from memory. Right in kind, good to about a third.
- **J** judgement: chosen so that the result looks and drives right, or because a drive in the game lasts minutes and not hours.

Whoever wants to replace a K by a fact can start with these. They were found, not read:

| For | Title |
|---|---|
| Stiffness of fronts | [Vehicle Frontal Crush Stiffness Coefficients Trends](https://jsheld.com/uploads/Vehicle-Frontal-Crush-Stiffness-Coefficients-Trends.pdf); [NHTSA crash test data against CRASH3, SAE 900101](https://saemobilus.sae.org/content/900101); [Stiffness Parameters for Vehicle Collision Analysis, SAE 910119](https://saemobilus.sae.org/papers/stiffness-parameters-vehicle-collision-analysis-910119) |
| Poles | [NHTSA crash database applied to pole impacts, SAE 920605](https://saemobilus.sae.org/content/920605); [Pole impact speeds, body on frame, SAE 2004-01-1615](https://saemobilus.sae.org/content/2004-01-1615) |
| Bumpers | [49 CFR Part 581](https://www.ecfr.gov/current/title-49/subtitle-B/chapter-V/part-581) |
| Pole into the side | [FMVSS 214P test procedure](https://www.nhtsa.gov/document/laboratory-test-procedure-fmvss-214p-rigid-pole-side-impact) |
| Tyres without air | [Steering and handling when a tire loses its air, SAE 2013-01-0748](https://saemobilus.sae.org/content/2013-01-0748); [Drag and steering effects from disablements of run flat tires, SAE 2000-01-1316](https://saemobilus.sae.org/content/2000-01-1316) |
| Sliding | [Friction applications in accident reconstruction, SAE 830612](https://saemobilus.sae.org/content/830612) |

## Crush
**The rule** (K) is the straight line of crash reconstruction. Below a speed b0 a car springs back. Above it, each metre of lasting crush C takes b1 more speed: v = b0 + b1 C. In forces per metre of width that is A + B C, with A = m b0 b1 / w and B = m b1² / w. The outline of a car is cut into 96 stations. Each one follows this line, and the thing that was struck is pushed in until the energy of the blow is used up.

| | b0, m/s | b1, 1/s | |
|---|---|---|---|
| Our car, front, side, rear | 2.2, 1.2, 2.2 | 25, 30, 27 | front K, side and rear J: the engine sits right behind the rear bumper |
| Usual car | 2.2, 1.2, 2.2 | 24, 27, 21 | K |
| Old car | 1.8 to 1.9, .9, 1.8 | 20 to 23, 23 to 24, 18 to 19 | J: softer than new ones |
| Truck, bus | 2.4, 1.4, 2.4 | 32, 38, 32 | J |

- The line ends where a car stops folding: past 78 cm at our nose and tail and 36 cm at the side the force climbs steeply (J).
- **Added hits** (K): energies add, not depths. Ten hits at 15 mph are like one at 47.
- **Two vehicles** (K): the force is the same on both, so the work goes to each in proportion to 1 / B. Where the bumpers do not meet in height, only sheet metal holds, down to half the stiffness (J): a van rides over our low nose.
- **A pole** has the same energy on a narrow strip. The sheet beside it is dragged along in a V (its slope is J, set to about 1.6 to 2 times the depth of a wall).
- **A shop window** takes about two thirds of the work itself (J).
- Marks on both vehicles lie at the same height, where their bumpers overlap.
- What others touch is the bent outline, so the nose ends up at the wall and a post stands in its groove.

What comes out, in metres (`tests/damage.js` holds these within bands; the pictures are made from the same laws):

| mph | wall | pole, middle | wall, tail first |
|---|---|---|---|
| 5 | .01 | .06 | .01 |
| 15 | .19 | .39 | .18 |
| 30 | .45 | .73 | .42 |
| 45 | .70 | 1.00 | |

A pole into the door at 20 mph: .59.

## The blow
Everything is settled at the first touch (`meetings` in `src/car.js`): the direction, the levers on both bodies, the change of speed and the time. It is then carried out as half a sine of force, in each step the same push on both, with friction along the surface. While it lasts nothing else counts between the two.

Before 26 December each step was solved by itself. Struck off its middle a car could then gain energy, and the other vehicle flew off three to six pictures before ours felt the blow. That is why the whole blow is now one event.

- **Bounce** (K): e = .08 + .26 exp(-v / 3.5), v in m/s: about .3 at a walk, .1 at 20 mph, .08 above 35.
- **Time**: 2.2 (deep + give) / (v (1 + e)), with 2.6 instead of 2.2 between two cars, kept between .05 and .18 s. give is what folds on both sides, deep what springs back, 5 to 11 cm (J). A car stops in a wall in some 85 ms, at a post in 110 to 150.
- **Weight** (K): both masses and both turning inertias count. Struck off its middle a car turns away and so weighs less.
- **Friction** (J): .4 between cars that fold into each other, 1 in the groove of a post, .26 to .34 for paint on paint or plaster.
- **A post** is left only the way the car came in. It never bends or breaks.
- **Lorries**: under their side there is nothing up to 95 cm. The nose goes in below and the screen cracks. Buses have a side.
- **The nose dives** by 1 degree at 5 mph, about 5 at 35 (J, on the low side: real ones lift the tail by 4 to 8).

`node tests/blows.js` holds the change of speed of both bodies within 15 % of a table of 17 crashes. That table, too, is K: an examiner's figures from memory, no page was opened. What the test holds exactly: what one body loses the other gets, no energy comes from nothing, nobody ends up beyond a post or in a house.

## What gives way
Every part looks at how deep the outline is pushed in where it is held. Strain .2 is loose, .6 hanging, 1 off. The thresholds are J, set to a reviewer's table of what 5, 15, 30 and 45 mph do.

| Part | loose | hanging | off |
|---|---|---|---|
| Bumper cover | 3 cm, or a kerb at 10 mph | 18 cm, or a kerb at 25 | about half a metre, sooner if struck at one end |
| Lamp | 4 cm | 13 cm | 21 cm |
| Plate | 6 cm | 17 cm | 28 cm |
| Lids, wings, doors | 9 to 17 cm | 27 to 50 cm | never |
| Mirror | a touch | brushed at 15 mph | brushed at 25 mph |

What hangs is shaken off while driving: a bumper after roughly half a minute at town speed (J).

- **Windscreen** (K): laminated, it cracks when the frame bends (from 42 cm in front) or when something high reaches it. It never falls out.
- **Side and rear glass** (K): tempered, whole or in crumbs. The side goes at 13 cm (J).
- **Our car** (K for the layout): radiators in the front corners, engine behind the rear axle. A hit in front loses water, a hit in the tail oil. Other cars have both in the nose. An electric one cuts its battery off after a heavy hit.
- **Heat** (K that it happens, J how fast): without water the engine boils after one to four minutes of driving. Without oil the bearings go within a minute or two under load. Our car then drives on its electric motor.

## Wheels
- **Kerb and pothole** (J): the speed at right angles to the edge counts. From 9 mph the rim is marked, from 13 it leaks slowly, from 26 the tyre bursts. At an angle, a part of the speed along the kerb is added. A dropped kerb does nothing.
- **Bent** (K in kind): pushed back, a front wheel turns its front edge out. Struck at the side, the top leans in.
- **Without air** (K in kind, J in size): the wheel stands 6 cm lower and holds about 40 % less, a rim on the road about 60 % less. It drags with a tenth of its load, more at speed. The rubber comes off within half a kilometre.
- **Pull**: a flat front tyre or a bent wheel makes the car run to one side. The driver holds four fifths of it with the wheel askew, the rest is felt.
- **A deep front** (J): from 32 cm the frame stands askew, the wheels point up to 3 degrees aside and the wings rub. From there our car does 25 mph at most, less the deeper it is. A car in traffic with more than 35 cm of nose or 45 of tail gone stays and is towed.
- **It always limps on**: four bare rims, bent wheels and a dead engine still give about 20 mph.

## What lies on the road
Boxes with the size and weight of the part, thrown off with the speed the car had. Friction .55 (K: about .5 to .7 for things that slide on asphalt). They come to rest after about 5 m from 15 mph and 14 m from 30. A part lets go when half the depth is folded, with the speed the car then has. What is caught between car and wall falls back on this side. At most 24, asleep at rest, cleared away after a minute when the car is more than 90 m away.

## What is left out
- The dent has no height of its own: the outline is seen from above, and a dent carries one height.
- A car that is pushed into the next one strikes it in one step, not over a tenth of a second.
- No airbags.
- The car cannot be crushed from above.
- Traffic plans its way with the uncrushed length.
- Heat from scraping is not reckoned in the energy sum.

## Two vehicles never stand in one another 
Found in the last crash film: offset hit on a parked SUV, half a second later its tail came through our windscreen. Two causes. Our car reckoned the other's turning by its own pushes only; one that is held (by a kerb, its tyres, a neighbour)
turned on in the books and gave way there for ever: now its turning is read from how it really stands (`bodies`, car.js). And the outlines met as circles against a box with a dent: now they meet as they are drawn, station by station
(`hull`, `clear`, `apart`): the way out is the shortest along the sides of either body, read at 33 places across what they share. During a blow the metal folds as far as the two come closer, a corner that swings in folds what it meets, and
`FULL` (8 cm) is the room beyond that. The blow lasts as long as the way the metal gives allows: (ROOM + give) / (.47 v), 50 to 110 ms over 1.5 g; longer would mean drawing one in the other. J.
Held by tests/blows.js: 282 crashes, overlap of the drawn outlines in every step. Not counted: sheet of a side that stands ahead of a nose that is gone.

## Held against published tests (26 December 2026)
Full frontal wall at 35 mph: tests/blows.js gives 52 cm of lasting crush, 30 g at the peak, 83 ms above 1.5 g, 2.5 mph of rebound.
- Peak and length: 86 vehicles, mean 28.7 g and 120 ms at 35 mph, 22.6 g and 122 ms at 30 mph (Glass 2002, quoted in PMC3503406). Ours is as hard and somewhat shorter.
- Lasting crush at 35 mph in single NHTSA reports: 447 mm (Nissan Murano 2025), 499 mm (Ford Mustang 2005), 504 mm (Dodge Durango 2019), 558 mm (Ford Explorer 2002).
Not held against a source: poles, offset hits, flanks, rebound at low speed.

## Nothing torn stands in another vehicle (26 Dec)
A part that lies on the road met only cars that drive, and a door swung open whatever stood beside it. Now `rid` (damage.js) pushes a part that reaches above the belly of any vehicle, standing or driving, out over the shortest way
(3 m/s, 7 in the first moment; caught between two it slips out along them), and `Damage.room` says how far a door may swing before its edge would be inside the outline beside it (wreck.js for ours, bodies.js for the others).
What lies flat under a car, lower than 25 cm, may lie there. Not covered: crumpled sheet that is still fast to its own car. J.

## Lorries (26 Dec)
Which panel a triangle belongs to goes by its place (`parter` in `src/bodies.js`). By the rule for cars everything far out between bonnet and roof was a mirror, and on a lorry that is the side of its box: a blow tore half a wall off as "mirror". A lorry's mirror is now what stands on arms beside the cab (`cab` in `Damage.TYPES`: half the width of the cab, metres, read off the model) and ahead of 40 cm behind the front axle. Its lamps are found by their colours, so nothing else on a lorry may be glossy red, amber or white near its ends: markers and tape are dull (part `matte`).
