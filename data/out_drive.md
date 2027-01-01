# How the car drives: numbers behind src/car.js, src/road.js and the camera

Collected 2026-12-24. Continues `out_sportscar.md` (engine, gearbox) and `out_widebody.md` (chassis, tyres, air). Kinds of number: **P** published by the maker, **M** measured by a road tester or in a study, **R** second hand, **E** assumed by us.

## Which car it stands for
The current rear-driven **Carrera GTS with the hybrid flat six (992.2)**: its engine, gears, brakes, weight and road-test times. Track, tyres and wing are of GT class, so it corners a little harder than that car and less than a GT3 on track-day tyres. The four-wheel-driven Turbo S (0-60 in 2.4 s, 1.12 g, 93 ft from 60 mph [1]) is only the yardstick for what is possible.

## New facts
| | value | kind | source |
|---|---|---|---|
| Turbo S 992.2: 0-30, 0-60, quarter mile, 60-0, skidpad, weight | 1.2 s, 2.4 s, 10.1 s at 135.8 mph, 93 ft, 1.12 g, 3,858 lb | M | [1] |
| GT3 Touring 992.2: skidpad, first and fifth lap; which end lets go first | 1.23 g, 1.17 g; the front | M | [2] |
| GTS rolling start 5 to 60 mph; 50 to 70 mph | 3.1 s; 2.5 s | M | [3] |
| Springs of the 992, front / rear: Carrera; S with sport springs; GTS | 30 / 72; 45 / 125; 63 / 150 N/mm (at the spring, not at the wheel) | R (owners) | [4] |
| Roll the maker aims at with active anti-roll bars | 1.5 degrees per g | R | [5] |
| Shift time of the GT gearbox | "less than 100 ms" | R | [6] |
| Full boost after | 0.8 s; the older car took over 3 s | R | [7] |
| Yaw inertia of cars of 1.5 to 1.66 t | 2,241 and 2,400 kg m2 | M | [8][9] |
| Side stiffness of the axles of a 1,659 kg sports coupe | 225 and 250 kN/rad | M | [9] |
| Grip lost per degree of tread heat past the best (drift car) | 0.004 | M | [8] |
| Step of the wheel, a heavy car with four-wheel steering | turning rate there in 0.14 to 0.17 s, 2 to 5 % past; without 0.11 to 0.12 s, 3 to 13 % | simulated | [10] |
| Roughness of a road that still counts as acceptable | 1.5 to 2.7 m/km | P (road office) | [11] |

## What testers say it feels like, and where that sits in the game (in our words)
- The nose of the current car bites and hardly runs wide; it turns in keenly on track [7][12]. In the game the front wheels run 0.03 s ahead of a moving thumb.
- Out of a bend the rear tyres hook up and throw it forward [13]. In the game grip returns at once after a slide, and the battery adds up to 16 % for about a second.
- With the instant torque the tail is balanced and caught with the gas more than with the wheel [7]. In the game the thumb sets the angle and the front wheels find the counter-steer themselves.
- The body settles quickly and leans on its outer tyres [13]; the ride is firm and reports every flaw of the road [7]. In the game: softer springs than before, one swing past and done, and a road with flaws.
- Off the line at full power the rear tyres scrabble before they bite [7][14].

## Real, before, now
`node tests/dynamics.js` prints the last two columns (before: the version of 23 December).

| | road | before | now |
|---|---|---|---|
| 0-60 mph | 2.5 to 2.75 s | 2.77 s | 2.67 s, since 26 Dec 2.74 s |
| 0-200 km/h | 9.7 s | 9.46 s | 9.32 s, since 26 Dec 9.73 s |
| Quarter mile | 10.4 to 10.7 s | 10.77 s | 10.65 s, since 26 Dec 10.79 s |
| 60-0 mph | 28.3 to 31.4 m | 30.1 m | 30.1 m |
| Skidpad | 1.07 to 1.23 g | 1.14 g | 1.13 g |
| Pedal down at a stand: 0.9 g after | not published | 0.47 s | 0.23 s |
| Most wheelspin off the line | seen by every tester | 2.1 m/s | 4.2 m/s |
| Shift 2 to 3 under power: push before, least, most, after | short gap, then a shove | .79 .46 .62 .62 g | .79 .24 .82 .61 g |
| Step of the wheel at 45 mph: turning rate there after; past it by | 0.11 to 0.17 s; 3 to 13 % | 0.16 s; 0 % | 0.12 s; 4 % |
| Brake and thumb together at 45 mph: tail comes round | clearly felt | 0.5 deg | 6 deg |
| Flick of the thumb at 40 mph without gas: tail swings out | the classic of this layout | 3 deg | 11 deg |
| Lift off at 45 / 70 mph near the limit | felt | 2.8 / 5.9 deg | 2.4 / 5.6 deg |
| Drift held at 30 mph; counter-steer | 28 and 15 deg (test car) | 32 and 10 deg | 30 and 17 deg |
| Right angle at 35 mph with the Drift button: room needed ahead | | 25 m | 22 m |
| Thumb let go in a drift: straight after; faster after 1 s by | | 0.76 s; 2 mph | 0.57 s; 9 mph |
| Roll | 1.5 deg/g with active bars, more without | 1.7 deg/g | 2.0 deg/g |
| Dive, squat | not published | 1.9, 1.6 deg | 2.2, 2.0 deg, since 26 Dec less, see below |
| Load of a front wheel on worn asphalt at 30 mph varies by | | 0 % | 10 % |

## What turns must be spun up too (26 December 2026)
From 60 mph up the car was too quick: 0 to 200 km/h in 9.33 s, where one test says 9.7 and the maker 10.5. Every loss was looked at, one after the other:

| | in the game | against what is published | verdict |
|---|---|---|---|
| Power at the wheels | 398 kW at 6,500 rpm, 9 % lost on the way | 398 kW [15]; the loss is assumed | right |
| Electric motor | 150 Nm up to 2,550 rpm, then 40 kW | 40 kW, 150 Nm [15]; a tester gives 53 hp for long and 64 for 10 s | right; no curve over revs was found |
| Gear changes | the push sinks by 58 % for .045 s and overshoots after it | "less than 100 ms" [6] | cost next to nothing, as in a gearbox with two clutches |
| Air | .528 v2 N | .862 m2 of a car with such a wing | right: the top speed is 193 mph, claimed 194 |
| Rolling | 180 N at any speed | grows with speed and with the push of the wing: tried with a third more at 200 km/h, it costs .08 s, but the top speed falls to 188 mph | left out |
| **Wheels, discs, shafts, crank, clutches, motor** | **had no inertia** | textbooks: the car behaves as if (1.04 + .0025 r2) times as heavy, r the whole gear ratio [16] | **the cause** |

Now `spinUp` in `src/car.js` takes that share of the push away while the car gathers speed: 3.3 % of its weight for what turns with the wheels (four wheels with tyre and disc, 1.3 and 2 kg m2 each, 54 kg in all) and .0005 r2 for what turns with the engine (.11 kg m2). Both are **E**. The textbook's .0025 is for ordinary cars with heavy flywheels and automatic gearboxes; with it 200 km/h would take 10.7 s and 60 mph 3.3 s, which no test of this car shows. Nothing was fitted to the 9.7 s alone. The whole run falls into place:

| from a stand | before | now | published |
|---|---|---|---|
| 60 mph | 2.67 s | 2.74 s | 2.5 (+ .2 for the first foot it leaves out), 2.75, 2.8 s; claimed 2.9 |
| 100 km/h | 2.79 s | 2.87 s | 2.83, 2.9 s; claimed 3.0 |
| 100 mph | 6.11 s | 6.37 s | 6.1 (+ .2), 6.3 s |
| 200 km/h | 9.33 s | 9.73 s | 9.7 s; claimed 10.5 |
| 150 mph | 14.8 s | 15.4 s | 14.5 (+ .2), 15.2 s |
| 250 km/h | 16.3 s | 16.9 s | 16.8, 17.0 s |
| quarter mile | 10.65 s, 132 mph | 10.79 s, 130 mph | 10.4 to 10.7 s, 128 to 131 mph; claimed 11.0 |
| 1 km | 19.55 s, 266 km/h | 19.78 s, 263 km/h | 19.7 s, 264 km/h |
| 100 to 120, 120 to 140 km/h | .93, 1.02 s | 1.00, 1.06 s | 1.05, 1.14 s [18] |

Published figures: the table in `out_sportscar.md` and its list [17], most of them magazine tests quoted by readers. 150 mph is now a little slow, by .2 s or more: that is the drag of the wing. Braking, grip and top speed have not moved.

**From a roll** it was quicker still, because every gear was there within five hundredths of a second and first gear let the engine up to 3,300 rpm at any speed. Now a kickdown holds the old gear for .16 s and .12 s more for each gear it goes down (less at a lighter foot, a tenth at the paddle), while the engine runs up; and in a car that already rolls the clutch bites at 1,300 rpm. Both are E, judged by the times below. A slide that was asked for has its gears at once, as before.

| | before | now | published |
|---|---|---|---|
| 30 to 50 mph, steady before | 1.12 s | 1.35 s | 2.0 s [3] |
| 50 to 70 mph | 1.66 s | 2.00 s | 2.5 s [3] |
| 5 to 60 mph | 2.53 s | 2.72 s | 3.1 s [3] |
| 30 to 70 mph held in 4th | 4.34 s | 4.53 s | 4.7 s (Autocar) |

Half of the wait is left out on purpose: whoever presses a thumb on glass wants an answer. The revs rise at once, the push follows.

**Also nearer to the real one since that evening**
- The nose dives 2.0 degrees at full braking and rises 1.75 at full gas (before 2.2 and 2.0): `NOD` in `src/car.js`. Weak ground: no figure is published, testers of a sister model only write that it hardly nods. E.
- The wing rises at 56 mph and goes down at 37 (before 38 and 29); as an air brake it stands up only from 62 mph and .7 g (before 34 and .56). The first pair is published for a sister model without so large a wing, the 62 for a track version, the .7 g is E. In town it now lies still. It is only seen, not felt.
- Braked to a stop the engine goes out while the car still rolls slower than 4 mph, as the maker says, and not 2.4 s after it stands.

## The road under each wheel (src/road.js)
Asphalt: noise with waves from 8 m to half a metre, each half as long one lower by the root of two, as the road standard ISO 8608 describes roads; its strength lies about where a worn city street does (E). On top the patches, covers, seams, concrete slabs and setts that ground.js draws, at the same spots, with heights that are assumed: patches 2 to 13 mm sunk or up to 8 mm proud, covers up to 20 mm sunk, plates 16 mm proud. A wheel dips [0.65 mm over a streetcar rail](out_road_contact.md), calculated from the 42 mm groove drawn in street.js and an assumed 34 cm radius. Steel has a fifth less grip.

## The camera and the driver's eyes (25 December 2026)
`src/lurch.js`, held by `node tests/feel.js`. The rule: the car moves, the street stands still.
- **Behind the car** it is a second car that follows with a steadied head. It falls back when the player pulls away and closes up when he brakes, a moment late and without swinging past. Hills it climbs with the car; it goes by the street under the four wheels, not by the body on its springs. On the map's hills its height over the street changes by 4 to 5 cm. It leans by a third of what it did, and the lens widens by 5 degrees at 30 mph instead of 8.
- **From the seat** the head goes forward 4 cm for each g of braking, and the eyes hold on to the street: two thirds of every dive, lean and shiver of the car are taken out of the picture. The cabin moves round the street, not the street round the cabin.
- `car.heave` and `car.tremor` are worked out in the car's own steps, so that a phone at 30 pictures a second sees the same road as one at 60.
- With "reduce motion" the eyes take out nine tenths, and the camera behind neither falls back nor leans.

## The driver's head in a crash (26 December 2026)
What is "real" here is general knowledge of crash films, not a source we could open. Besides nodding into the belt the view now shivers after a blow (12.5 times a second, 1.3 degrees at 25 mph into a wall, gone after .3 s; nothing at a parking bump), keeps back a part of the turn when the car is struck at a corner, and comes forward out of the seat after being struck from behind, about three quarters as far as it was thrown back. Only from the seat: the camera behind is not in the crash. Off with "reduce motion".

## The last yard of a stop, and standing
A light stop used to end with a jerk of .25 g, twice as hard as the braking just before it: the hold for standing came in at once. It now comes in over a quarter of a second at a crawl and holds on hills of 16 percent. A light foot presses the brake in over a tenth of a second, a full one is as quick as before (60 to 0 unchanged). While the engine idles the body shivers by a sixtieth of a degree in step with the crank.

## Not physical on purpose
- In a slide that was asked for, the thumb sets the angle; the front wheels steer against it by themselves, at most 5.5 rad/s. The Drift button also gives a tenth more grip and, above 20 mph, starts with a dab of the brake, so that the slide fits into a crossing.
- Braking and turning together, the rear tyres let go of up to 30 % until the tail is out by some 8 degrees, and the brakes keep 60 % of their force.
- A flick from one side to the other within 0.45 s above 25 mph starts a slide without any button; off the gas it ends by itself.
- The push out of a slide.

**All of these can be switched off** (31 December 2026): `car.real = 1`, key T or the reset button held down; off at first. Then nothing adds grip, lets the rear tyres go, turns the car or brakes less than asked. Stability control, traction control and ABS stay; the Drift button only switches the first two off. A rear wheel that spins then loses its side grip by the combined slip of both directions (best slip along the tyre .10, **E**; the usual way to put two Pacejka curves together). Surface grip is also differentiated in plain physics only: painted markings (crosswalks, lane lines, red/green transit and bike lanes, symbols, tracked in `Road.paint`) give 0.82 of asphalt grip (**E**), steel (rails, manhole covers, plates) 0.62 (**E**), potholes 0.82, stone setts 0.90, and concrete slabs 0.95. Same car otherwise: 0-60 mph 2.84 s, 60-0 mph 30.1 m, 1.08 g at 40 mph. `node tests/real.js` holds it. Without the switch every number of the drive is the same to the last bit as before.

## Sources
Read 2026-12-24, some as copies stored earlier.
1. Edmunds, 2026 911 Turbo S tested: https://www.edmunds.com/car-news/2026-porsche-911-turbo-s-track-tested.html
2. Edmunds, 2026 GT3 Touring tested: https://www.edmunds.com/car-news/2026-porsche-gt3-touring-track-tested.html
3. Car and Driver test of the GTS, reprinted: https://www.aol.com/articles/tested-porsche-911-carrera-gts-130000143.html
4. Rennlist, owners on spring rates: https://rennlist.com/forums/992/1296118-bilstein-evo-se-5.html
5. Motor1, 2026 911 Turbo S: https://www.motor1.com/reviews/776934/2026-porsche-911-turbo-review/
6. Rennlist on the GT gearbox: https://rennlist.com/forums/991-gt3-gt3rs-and-911r/861154-pdk-s-vs-pdk.html
7. Evo, Carrera GTS: https://www.evo.co.uk/porsche/911/206942/porsche-911-carrera-gts-t-hybrid-2024-review-the-best-992-carrera-of-all
8. Drifting with a model of tyre heat, 2024: https://arxiv.org/pdf/2407.12989
9. Stanford, speed control at the limit, 2018: https://ddl.stanford.edu/sites/g/files/sbiybj25996/files/media/file/laurense2018_speed_control_for_robust_path-tracking_for_automated_vehicles_at_the_tire-road_friction_limit_0.pdf
10. Bertoli and Rossi, rear steering, Politecnico di Milano: https://www.politesi.polimi.it/retrieve/93f6b0d3-211e-4dbc-8572-ee7188d904f9/Ealuation%20of%20Active%20Rear%20Steering%20through%20Multi-Body%20Simulation%20-%20G.%20Bertoli%20M.%20Rossi.pdf
11. Wikipedia, international roughness index: https://en.wikipedia.org/wiki/International_roughness_index
12. AutoZine on the 992: https://autozine.org/Archive/Porsche/new/992_Carrera.html
13. Evo, 992 ride and handling: https://www.evo.co.uk/porsche/911/22154/porsche-911-9921-2018-2024-the-911-of-the-digital-age/ride-and-handling
14. Porsche Club GB, first drive of the GTS: https://www.porscheclubgb.com/News-and-Events/News/2025/June/First-drive-in-the-992-2-GTS
15. Maker's data sheet, Carrera GTS: see `out_sportscar.md` [3][10]
16. The mass factor as used in traffic engineering (read 2026-12-26): https://swash17.github.io/SwashSim/ChapterMaxAccel.html
17. Fastest Laps, figures from magazine tests posted by readers (read 2026-12-26): https://fastestlaps.com/models/porsche-911-carrera-gts-992-facelift
18. CAR magazine, South Africa (read 2026-12-26; this car needed 3.32 s to 100 km/h): https://www.carmag.co.za/car-reviews/road-tests/how-fast-is-the-porsche-911-carrera-gts-coupe/

## When the car comes too fast and the wheel is right over (24 Dec, evening)
A player reported that turns are hard and that at speed the car does not turn. True: with full lock at 60 mph the front tyres are at their limit, and nothing slowed the car.
- **What real ones do.** Stability control answers a nose that runs wide with less engine and with the brakes, most on the inner rear wheel (total911.com on PSM; the 911 owner's manual says the car slows and the engine is throttled; patents US 7949454, US 9610933). `PLOW` in `src/car.js` does the same. No grip is added.
- **What it brings.** Full lock at 60 mph, foot on full gas: 90 degrees need about half the road they did before, and the car leaves the turn near 30 mph instead of 74.
- **Not touched:** the Drift button, the handbrake, a quarter of the wheel at any speed, city corners at 20 mph. `car.psm = 0` turns it off for tests.
- **Easing into corners** (`feet` in `src/touch.js`): up to .6 of the brake instead of .3, building up with the excess speed. (Changed on 26 December, see below.)
- **Arrow keys** are a thumb that goes right over; with W down the car goes round a corner on the gas. Full power slides on the keyboard: Space.
- `tests/players.js` drives every turn of the map with ordinary, late and timid players. Whoever arrives at 50 mph still runs wide in most street corners: that is physics.

## Five things from the real car's manual, and no more missions (24 Dec, late evening)
Kinds of facts: owner's manuals of 2019 and 2022, the maker's short guide for 2026, its press kits; the full manual of the current car was not to be had.
- **Down the gears on the brakes.** The harder it brakes, the earlier it goes down, one gear after the other, never up. Hard from 65 mph the mean revs rise from 1,586 to 2,814 rpm, same distance (36.0 m). In a fast bend it waits.
- **The sign that the car helps.** Blinks while stability control works and .8 s after; red and still, with two soft notes, when the car brakes for a person. In 57 corners at 30 mph it never lights, at 40 mph in 44.
- **Anti-lock in the pedal.** The filling of the Brake button and, in the seat, pedal and foot tremble with the brakes' own rhythm (11 a second). Off with "reduce motion".
- **The dial wakes up.** Six signs light for a second and go out, the bar of revs runs up and back.
- **Lively for twenty seconds** (`car.enliven()`): two quick taps on Gas, key E; again ends it. As the maker describes its own button: one gear down or more until the engine turns between 3,000 and 6,000 rpm, later shifts up, the turbo kept awake, a count in the dial. No more power. At a steady 30 mph 3,440 rpm instead of 1,680, 8 dB louder.
- **Missions are gone** (pick-ups, drop-offs, clock, money, arrow, ring on the road): the game is a drive, not a list of errands. The street's name stands at the top left. The dial shows oil temperature and the way driven instead.

## Shifting oneself (24 Dec, night)
- A flick of the steering thumb is the paddle: up is a gear up, down a gear down (`Touch.Flick`: 24 px or more, quicker than .27 px/ms, 1.8 times more along the screen than across, away from where the thumb rests; the way back never counts). Keys X and Z. The dial and the number by the speed show M and the gear.
- `car.paddle(d)`: down is refused if the engine would pass 7250 rpm, up if it would fall below 950. Six seconds after the last flick the gearbox shifts by itself again, as in the real car's automatic mode; while the car coasts on the engine that clock stands still. Full gas does not kick down in this time. The red line and lugging still shift on their own, so the engine is never hurt.
- Test: `node tests/gears.js` (flicks at 60 and 120 Hz, two hours of steering without a gear by mistake, what the gearbox takes and refuses).

## The thumb alone (26 December 2026)
Nothing turns the wheel any more but the thumb (`tests/hands.js`). What could still be made better is how it is read. All numbers simulated, none tried with people. We found no published measurement of a sliding thumb as a steering wheel whose text we could check.
- **From thumb to picture.** The front wheels have moved in the first picture after the thumb, the view in the second. The wheel follows a quick thumb by some 7 ms, half of the turn is there some 55 ms after half of the thumb's way: that is tires and weight, not waiting. The same at 30, 60 and 120 pictures a second: the way of the thumb between two pictures is walked in steps of 4 ms (largest difference .002 of the lock).
- **A nearly straight line.** The middle was softer than the rest at speed (a third of a cube). A clumsy thumb then does not go far enough and has to go again. Now a tenth. In exchange a longer way: 90 px each side on a phone 390 px wide (was 78).
- **Less lock at speed** (.85 from 36 mph on). The tires give their most at .7 to .8 of the lock; what lay beyond only made the nose run wide and stability control brake.
- **Left and right alike.** Near the edge of the screen the way to the left is shorter. Before, all of it was steeper, so left was up to 1.8 times as sharp as right. Now only its outer part is.
- **Tried and thrown away:** a middle softer by half or more; a filter that holds back a tremble of one or two pixels: both made the thumb correct more often.
- One pixel in the middle is about .013 g of side force at 25 to 50 mph, about what one degree of the wheel does in a real car on the road (assumed: general knowledge, no source opened).

### The car's own feet
With the thumb well over and no full gas the car lifts and brakes for the corner. It did so by the place of the thumb, up to .6 of the brake, within an eighth of a second. Now by what the wheel asks of the tires: nothing at all below .75 g, then first the gas goes, then up to .4 of the brake, coming in over a quarter of a second. Sliding up on Gas, full gas or the brake end it in the same picture. Holding gas for the speed, level road:
| | before: brakes for, slows by | now |
|---|---|---|
| any turn at 15 mph, a left turn at 20 | nothing | nothing |
| right turn at 25 mph | .72 s, .50 g | .95 s, .45 g |
| left turn at 25 mph | .42 s, .23 g | .97 s, .15 g |
| left turn at 30 mph | .95 s, .52 g | 1.30 s, .38 g |
| bend of 25 m radius at 35 mph | .80 s, .37 g; gas away for 2.6 s | 1.57 s, .12 g; 1.6 s |
| right turn at 35 mph, much too fast | 1.25 s, .78 g, .8 m wide | 1.73 s, .67 g, 2.1 m wide |

### The camera behind
On turns of 6.5 to 60 m radius at 12 to 50 mph the place where the car is 1.2 s later is always in an upright picture, the place 2 s ahead is missing in up to 46 % of a tight right turn. The view turns 5 to 25 % faster than the car and only when the wheel does. More look into the bend brought 5 to 10 points and a jerkier picture: left as it was. New: backing up, the lens draws back by 1.5 m and rises by 1 m.
