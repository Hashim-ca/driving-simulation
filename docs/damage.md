# How cars break

The laws are in `src/damage.js`, what they do to the drive is in `src/car.js` (`ail`, `meet_`), and `node tests/damage.js` checks both.

## How sure this is
The page was first written (25 December 2026) without opening a single source. A day later the numbers that matter most were looked up and the game was corrected: the pulse of a frontal crash, its rebound, posts in front and in the side, the sled of the side test. Those stand under [Held against published tests](#held-against-published-tests) with their sources, marked **P** in the text. All others are still marked:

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
| Our car, front, side, rear | 2.2, 1.2, 2.2 | 25, 36, 27 | front and side set to P, rear J: the engine sits right behind the rear bumper |
| Usual car | 2.2, 1.2, 2.2 | 24, 33, 21 | side set to P, the others K |
| Old car | 1.8 to 1.9, .9, 1.8 | 20 to 23, 28 to 29, 18 to 19 | J: softer than new ones |
| Truck, bus | 2.4, 1.4, 2.4 | 32, 38, 32 | J |

- The line ends where a car stops folding: past 78 cm at our nose and tail and 36 cm at the side the force climbs steeply (J).
- **Added hits** (K): energies add, not depths. Ten hits at 15 mph are like one at 47.
- **Two vehicles** (K): the force is the same on both, so the work goes to each in proportion to 1 / B. Where the bumpers do not meet in height, only sheet metal holds, down to half the stiffness (J): a van rides over our low nose.
- **A pole** has the same energy on a narrow strip. The sheet beside it is dragged along in a V (its slope is J, set to about 1.6 to 2 times the depth of a wall). In a flank it does not meet the door alone but the sill, the roof rail and the floor too, so there the side holds 2.5 times as much (set to P).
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

A pole into the door at 20 mph: .34.

## The blow
Everything is settled at the first touch (`meetings` in `src/car.js`): the direction, the levers on both bodies, the change of speed and the time. It is then carried out as one pulse of force, in each step the same push on both, with friction along the surface. While it lasts nothing else counts between the two.

Before 26 December each step was solved by itself. Struck off its middle a car could then gain energy, and the other vehicle flew off three to six pictures before ours felt the blow. That is why the whole blow is now one event.

- **Shape** (fitted to P): three swells, one over the other (`PULSE`): bumper and crash boxes, then the frame and what lies behind it, then the metal that springs back. Half a sine, as it was before, has too little to choose: with the right depth its peak came out a quarter too low and it ended too soon. Against a post the force comes later, because at first only a narrow strip holds.
- **Bounce**: e = .14 + .22 exp(-v / 3.5) against walls and posts, .08 instead of .14 between two cars (measured .12: with that the two turn into each other at the corners), v in m/s (P from 25 mph up against walls; at a walk less than was measured, on purpose: see [knocks](../data/out_feel_crash.md)).
- **Time**: not chosen, it follows. The two come closer by what folds on both sides plus what springs back (5 to 8 cm, less than the fifth of the way that was measured, because it is not drawn: J), and the shape says how long that takes. Kept between .05 and .18 s. Into a wall the car stands after some 72 ms and is free of it after 92. Where two cars share less than a meter of width their corners slip past each other before all their metal is used up, so there the time is capped at 90 ms (J).
- **Weight** (K): both masses and both turning inertias count. Struck off its middle a car turns away and so weighs less.
- **Friction** (J): .4 between cars that fold into each other, 1 in the groove of a post, .26 to .34 for paint on paint or plaster.
- **A post** is left only the way the car came in. It never bends or breaks.
- **Lorries**: under their side there is nothing up to 95 cm. The nose goes in below and the screen cracks. Buses have a side.
- **The nose dives** by 1 degree at 5 mph, about 5 at 35 (J, on the low side: real ones lift the tail by 4 to 8).

`node tests/blows.js` holds the change of speed of both bodies within 15 % of a table of 17 crashes. The walls, posts and flanks in it agree with published tests, the rest is K: an examiner's figures from memory. What the test holds exactly: what one body loses the other gets, no energy comes from nothing, nobody ends up beyond a post or in a house.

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
`FULL` (8 cm) is the room beyond that. The blow lasts as long as the way the metal gives allows (ROOM + give); longer would mean drawing one in the other. Until the evening of 26 December the way that lay behind the two when the touch was noticed, up to 13 cm, was forgotten, so a blow against the tail of a parked car at 35 mph was over in 53 ms. Now it takes 66.
Held by tests/blows.js: 282 crashes, overlap of the drawn outlines in every step. Not counted: sheet of a side that stands ahead of a nose that is gone.

## Held against published tests
Looked up and read on 26 December 2026. "Before" is the half sine of that morning. `tests/blows.js` holds the walls, the doors and the sled inside the published figures; `npm run charts` draws it.

| Wall, whole width, 35 mph | before | now | published |
|---|---|---|---|
| Peak, through a 30 Hz filter | 31 g | 42 g | 43.5, 40.6, 38.1 g: means of 130 small, 130 midsize, 57 large cars [1] |
| Length, until 5 % of the peak | 83 ms | 92 ms | 91, 99, 106 ms, the same cars [1] |
| Highest force after | 46 ms | 46 ms | 48, 52, 55 ms [1] |
| The car stands after | 69 ms | 72 ms | 68 to 79 ms, eight cars [2] |
| It is free of the wall after | 83 ms | 92 ms | 77, 88, 92 ms [3][4][5] |
| It comes back with | 8 % of its speed | 14 % | 15.2 % (spread 2.8), passenger cars [6]; 14 % [1] |
| How far it goes in | 54 cm | 59 cm | 62 cm (a van) [7], 75 cm (a sedan) [8] |
| How much shorter it stays | 52 cm | 51 cm | 45, 58, 58, 59, 61 cm [9][4][10][3][5]; 50, 50, 56 cm [11] |
| Stays shorter by, of the way in | .97 | .87 | .76 to .83, seven tests [7]; .65 [8] |

| Other crashes | before | now | published |
|---|---|---|---|
| Wall, 30 mph: peak, length | 27 g, 83 ms | 35 g, 92 ms | 36 to 38 g, 94 to 100 ms (cars) [1] |
| Wall, 25 mph: peak, length | 22 g, 83 ms | 29 g, 100 ms | 28 to 33 g, 93 to 104 ms (cars) [1] |
| Post, middle of the nose, 25 and 35 mph | 61, 82 cm | 60, 81 cm | 60, 83 cm, a line through many tests [12] |
| Post, 22 mph: way in, stands after | 52 cm, 101 ms | 55 cm, 99 ms | 52 cm, 76 ms: one small car of 1987, 873 kg [13] |
| Post into the door, 20 mph | 57 to 61 cm | 34 to 36 cm | 28, 38, 39, 40 cm [14][15][16] |
| Sled of the side test, 62 km/h | 26 to 29 cm | 19 to 22 cm | 20, 22, 22, 25 cm [15][17][18] |
| The same, 53 km/h | 21 to 24 cm | 16 to 18 cm | 19 cm [15] |
| Two cars, 40 mph closing: bounce | .08 | .08 | .12 [19] |
| Two cars, square, 25 and 35 mph: length | 50 to 73 ms | 51 to 68 ms | mostly 75 to 125 ms until 30 mph are lost [20] |

What this says and what it does not:
- An often quoted mean, 28.7 g and 120 ms at 35 mph (Glass 2002, 86 vehicles, quoted in [1]), was made by laying all curves over each other and averaging them point by point. Peaks at different moments wash out that way, and the sum is longer than any of its parts. No single car stops like that, so it is not what the game is held against any more.
- The published cars carry their engine in front, where it is stopped by the wall early. Ours has it behind. **No pulse of a rear-engined car was found**; it gets the pulse of the others. Three swells are a fit, not a recording: the names given to them are J.
- The sled of the side test is 1,368 kg with a face of aluminum honeycomb. The test in the game gives its energy to the nose of a sedan.
- Two cars still part a little too soon. A longer blow would need more way, and there is none: the two would be drawn inside each other.
- What springs back is not drawn: for three or four hundredths of a second the nose stands up to 11 cm deep in the wall (18 when it strikes at 20 degrees and 70 mph). That is why it is kept smaller than measured.
- Against a post the car stands later than the one small car that was found, 99 ms and not 76. A pulse that fits it exactly would peak higher than a wall.
- **Not found:** force and length of the pulse in a side hit or against a post (reports print depths only), depth of offset hits, posts beside the middle, anything on the tail at these speeds.

1. Locey et al. 2012, 1,094 full frontal tests: https://pmc.ncbi.nlm.nih.gov/articles/PMC3503406
2. Occupant response in flat, full frontal rigid barrier tests, table 3 (Scion iA, Fit twice, Mazda3, Prius, Malibu three times): https://rosap.ntl.bts.gov/view/dot/56343/dot_56343_DS1.pdf
3. Ford Mustang 2015: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v09000/v09059R001.pdf
4. Toyota Camry 2012: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v07500/v07520R001.pdf
5. Honda CR-V 2023: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v14400/v14439R001.pdf
6. Monson and Germane, quoted in: https://www.jhscientific.com/downloads/CrushAndRestitution.pdf
7. Restitution modeling for crush analysis, seven Astro vans: https://www.jsheld.com/uploads/Restitution-Modeling-for-Crush-Analysis-Theory-and-Validation.pdf
8. Crash pulse modeling, ESV 18-000501: https://www.nhtsa.gov/sites/nhtsa.gov/files/18esv-000501.pdf
9. Nissan Murano 2025: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v15400/v15406R001.pdf
10. Honda Fit 2009: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v06500/v06517R004.pdf
11. Mustang 2005, Durango 2019, Explorer 2002: single reports, noted earlier without their addresses
12. Chen et al., in a comparison of equations for narrow objects: https://www.4n6xprt.com/Equation_Comparison-Frontal_Narrow_Object_Impacts.pdf
13. Models for a localized impact, Ford Fiesta into a rigid cylinder: https://scispace.com/pdf/development-of-lumped-parameter-mathematical-models-for-a-2pp8s0p24d.pdf
14. Chevrolet Camaro 2012, 40 cm: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v07400/v07489R001.pdf
15. Toyota Camry, 38 and 25 cm, Nissan Rogue, 39, 22 and 19 cm, ESV 27-000036: https://index.mirasmart.com/27esv/PDFfiles/27ESV-000036.pdf
16. Chevrolet Camaro 2017, 28 cm: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v09900/v09967R001.pdf
17. Ford Mustang 2012, 20 cm: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v07400/v07465R001.pdf
18. Chevrolet Camaro 2010, 22 cm: https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v06700/v06746R001.pdf
19. Bounce of two cars, from Kerkhoff's test 1: https://arxiv.org/pdf/physics/0601168
20. Review of test procedures for FMVSS 208: https://www.nhtsa.gov/sites/nhtsa.gov/files/nprm_208_0.pdf

## Nothing torn stands in another vehicle (26 Dec)
A part that lies on the road met only cars that drive, and a door swung open whatever stood beside it. Now `rid` (damage.js) pushes a part that reaches above the belly of any vehicle, standing or driving, out over the shortest way
(3 m/s, 7 in the first moment; caught between two it slips out along them), and `Damage.room` says how far a door may swing before its edge would be inside the outline beside it (wreck.js for ours, bodies.js for the others).
What lies flat under a car, lower than 25 cm, may lie there. Not covered: crumpled sheet that is still fast to its own car. J.

## Lorries (26 Dec)
Which panel a triangle belongs to goes by its place (`parter` in `src/bodies.js`). By the rule for cars everything far out between bonnet and roof was a mirror, and on a lorry that is the side of its box: a blow tore half a wall off as "mirror". A lorry's mirror is now what stands on arms beside the cab (`cab` in `Damage.TYPES`: half the width of the cab, metres, read off the model) and ahead of 40 cm behind the front axle. Its lamps are found by their colours, so nothing else on a lorry may be glossy red, amber or white near its ends: markers and tape are dull (part `matte`).
