# The other drivers: before a hit and after one (24 December 2026)

Code: the block "trouble" in `src/sim.js`. Test: `node tests/traffic.js [crashes] [seed]`. Kinds of number: **M** measured in a study, **P** published by an authority or maker, **R** reported, **A** assumed by us.

## Facts, and what the game does with them
| Fact | Kind | In the game |
|---|---|---|
| Time until a driver brakes: .7 s when he expects it, about 1.25 s for brake lights ahead, 1.5 s for something from the side. Steering comes .15 to .3 s sooner [1] | M | .45 to .8 s for who follows the player, .75 to 1.5 s for everything else, swerve .2 s before the brake. Cut short when waiting would mean a hit that can be avoided |
| In near-crashes behind a braking car 99 % braked; the hardest moment was .74 g in the middle case, .94 g in one of ten; reaction 1.3 s [2] | M | 4.2 to 8.4 m/s2, as much as is needed and a fifth more |
| Of 286 crashes and near-crashes 89 % were answered by braking, 11 % by steering; who did both braked first [3] | M | everybody brakes; the swerve stays inside the lane, half a metre at most |
| Bodies of ordinary cars bounce, pitch and roll at 1.2 to 2 Hz [4] | R | roll 1.2 Hz, pitch 1.25 Hz, quiet after two or three swings, 2.6 degrees at most |
| After a knock without injuries: stop, move the car out of the way, exchange data; otherwise it is hit and run [5] | P | a tap (under .5 m/s): 2 to 5 s, then on. A knock: hazard lights after 1 to 2 s, on after 7 to 14 s. A hard one: stands with hazard lights until the player has gone, 48 s at most. In a crossing 5 to 9 s |
| Real drivers take minutes for that | A | shortened, or the street would be blocked for good |
| A driverless car after a collision may go on to a safer place, tells its support, and staff come [6]. The city takes some 20 minutes to answer a call about a blocked street, clearing one can take an hour [7] | P, R | stops at once, hazard lights after a quarter of a second, 34 to 54 s, 16 s in a crossing |
| Driverless cars honk with a quick double chirp, mostly when somebody backs into them, seldom [8] | P | kind 'chirp', three times in ten |
| At a green light half to 84 % of drivers honked within 12 s at a car that did not move [9] | M | not everybody honks: about half after a knock, one in three after a cut in; one horn at a time, 5 to 10 s of rest after it |
| A factory alarm: horn in pulses and hazard lights for about 30 s [10] | P | 8 to 18 s, three in ten from .6 m/s on, never two in a row, 45 s of rest |
| Tyres on dry asphalt hold .7 to .8 g | A | a pushed car slides against 7.2 m/s2 |

## How it works
- Whoever is not within 50 m of the player and not off his line costs one comparison. The dice are their own: 60 s of traffic without the player are bit for bit the same as before (two places, places, speeds, tilt, lamps and people).
- The player's car is looked 2.5 s ahead (3.25 s for riders) by how it really moves, not where its nose points. From this come reaction, brake, swerve, flash or horn.
- Offset and heading against the lane are carried like a car's: it gets sideways only by rolling, with a turning circle of 5.3 m. A push, the swerve, the way round and the way back are the same few lines.
- Going round: the whole way is tried in thought against kerbs, posts, parked cars, rails and everybody who could come within a good second. If it does not work, the car backs off up to 4 m, or waits.
- Riders move aside up to 1.5 m and stay there until the player is past. If the player's car would still touch, `Sim.save` = 1: it brakes by itself, as new cars do for cyclists.
- A slide is at most what the free ground allows: every step is checked against kerb, posts, parked and moving vehicles.

## Not physical on purpose
- A push counts in full (since 25 Dec): see out_feel_crash.md.
- The wheels tilt with the body (they are one model): hence the limit of 2.6 degrees, 3 cm at the wheel.
- Trains do not answer, buses hardly.

## Sources
Read 24 December 2026, partly as stored copies; [2] only its first third.
1. Visual Expert: https://visualexpert.com/Resources/reactiontime.html
2. NHTSA, rear-end crashes and near-crashes: https://www.nhtsa.gov/sites/nhtsa.gov/files/analyses20of20rear-end20crashes20and20near-crashes2028dot20hs208102084629.pdf
3. Sarkar and others, steer or brake, 2021: https://eprints.whiterose.ac.uk/171780/1/Steer%20or%20Brake_Sarkar%20et%20al%20_AAP_Feb2021.pdf
4. AutoSpeed on natural frequencies: https://autospeed.com.au/cms/a_112686/article.html
5. California DMV: https://dmv.ca.gov/portal/driver-education-and-safety/educational-materials/fast-facts/vehicle-collisions-ffdl-16
6. Waymo help, after a collision: https://support.google.com/waymo/answer/15510171?hl=en
7. Fast Company on blocked streets: https://fastcompany.com/91501807/waymo-robotaxis-san-francisco-uncovered-records-exclusive
8. Cruise on honking, 2023: https://getcruise.com/news/blog/2023/to-honk-or-not-to-honk-that-is-the-question
9. Doob and Gross 1968, told by PsyBlog: https://www.spring.org.uk/?p=17426
10. Mazda owner's manual: https://owners-manual.mazda.com/gen/en/mx-5/mx-5_8ja8ee19k/contents/04080301.html

## The player's horn (25 Dec, `beeps`, `giveWay` in src/sim.js; people: `called`, `answer`)
- Drivers ahead in the same direction, up to 34 m and more with speed, within 2.7 m of the car's line: after .5 to 1.3 s they go to the side as far as there is room (2.3 m to the right down to .65, or .6 to the left), signal, and slow until the player is past. Without room they go on a little quicker. Nobody drives through a red light for it.
- People: in the car's path they hurry on (1.7 times) or step out of it, about to walk into it they wait up to 2.4 s, at the kerb they stay there. On the pavement heads turn, somebody close starts. Whoever is honked at again and again shakes the head.
- Pigeons within 13 m go up.
- Test: `node tests/horn.js`: 53 of 54 cars made way (1.9 m, first after 1.1 s); people were out of the way after 1.7 s instead of 2.5.
- Assumed: all distances, shares and times; no study of drivers who are honked at from behind was used.

## Heads of their own (26 Dec: `nature`, `wake`, `beep`, `letIn`, `gape`, `barred` in src/sim.js)
Before, everybody was the same driver: 95 of 100 pairs of first cars left the line within a quarter of a second of each other, always .4 s after the green, and cars stood 2.10 m apart, nine in ten between 2.09 and 2.12.

| Fact | Kind | In the game |
|---|---|---|
| Seconds after the green until a car moves, by its place in the line, middle values: 2.2, 3.95, 5.75, 6.85, 7.95 [11] | M | the first after .6 to 2.8 s, middle 1.7; each next one 1.5 later. Seven in a hundred have their mind elsewhere (4 s and more), and whoever stands behind taps the horn |
| Room between cars that stand at a light in three US cities: 1.25 m in 5 of 100, 2.7 in the middle, 6.4 in 95 [12] | M | 1.25 to 5.4 m, middle 2.7; driverless always 3.0 |
| Of 123 drivers behind a car that slept at a green light 79 % honked within 12 s, half of them within 6.4 s [13] | M | a tap after 3 to 6 s from about seven in ten, again after 6 to 20 s, one horn at a time. Nobody honks at somebody who waits in a line or at a red light |
| At crossings without a signal 75 % of drivers stopped for people where they drove 20 mph, 40 % at 30 mph (Boston) [14] | M | 55 % of people at the wheel, all driverless cars |
| Hand signs and nods, mostly thanks to a driver, in about 15 % of crossings [15] | M | 40 % where nobody had to stop, 6 % at a signal: chosen so that one sees it at all |
| One crash in eight changes the traffic on the other side of the road too [16]; how much slower people drive there was not found | M, A | past a crash 4.6 to 8.6 m/s within 34 m, for 16 to 40 s |
| Who lets others in when they signal: no share found | A | two in three, one lorry in three, every driverless car |
| Driverless cars now drive "confidently assertive", by their maker's own words [17] | R | not followed: here they stay the polite ones |

Also: nobody enters a crossing in which the player's car or a wreck stands in the way, and after 4 to 9 s one turns off another way; whoever is held up behind a car that creeps changes lanes; whoever stands does not creep after a hand's breadth.

11. Queue discharge study, 2012: https://eprints.qut.edu.au/49880/32/1-s2.0-S1877042812009706-main.pdf (table 3)
12. SAE 2016-01-1466: https://saemobilus.sae.org/papers/a-survey-vehicle-separation-distances-stopped-traffic-2016-01-1466 (only the summary; that the figures mean bumper to bumper is assumed)
13. Jann and others, horn-honking experiment: https://boris.unibe.ch/69451/1/HONK4.pdf
14. Streetsblog on the Boston study: https://sf.streetsblog.org/2015/04/22/study-drivers-much-more-likely-to-yield-to-pedestrians-on-20-mph-streets
15. Rasouli and others 2017: https://arxiv.org/pdf/1702.03555
16. Virginia study of rubbernecking: https://rosap.ntl.bts.gov/view/dot/29634/dot_29634_DS1.pdf (84 to 102 of 840 crashes)
17. NPR, 7 Dec 2025: https://www.npr.org/2025/12/07/nx-s1-5630888/do-waymo-self-driving-vehicles-need-way-more-driving-ettiquete
[11], [13], [15] and [16] were read through a summary tool. No share of drivers who stop for people in San Francisco itself was found.

## Riders and the car (27 Dec, test: `node tests/riders.js [approaches] [seed]`)
- Riders and the automatic brake look 2.5 s ahead in steps of an eighth of a second, by how the car moves, turns and gains speed. Before, the forecast took the speed as constant: a car that backed out faster and faster was seen 0.4 s before the contact.
- A rider tries every way out in thought (aside by up to 1.5 m to either side, brake, both, or ride on) and takes the one that ends farthest from the car. Before, the side with more room won, even if it led in front of the car. When the car brakes, a rider also reckons with the place where it will stop.
- The car brakes fully by itself for every rider it would come within 0.2 m of (more at speed) once it needs the time to stop. It learns while braking how well it brakes: a wreck with broken wheels starts earlier. When it creeps, it stops half a metre before a rider and is held there; driving the other way is always free.
- A long vehicle that swerves, and a car that backs into a place, checks the whole way there, not only its end. A car whose flank would push the player's standing car waits.
- Assumed: all times and distances. Braking of the car: measured in the game, 11 to 12 m/s2 when it is whole.
- Known: two cars that were struck may still overlap by a hand's breadth now and then (tests/traffic.js allows 0.12 m).

## Coming and going (26 Dec: the block of that name in src/sim.js, test: `node tests/comings.js`)
- A passer-by, or somebody out of a house, goes up to a parked car 14 to 72 m from the player: two winks of the lamps, through the gap in the row, a wait at its edge until nobody comes for 6.5 s, round to the driver's side, in. Then lamps, indicator, wheels turned out, and off when the whole way is free. The place stays empty.
- The other way: a car stops beyond a free place, backs in, the driver gets out when nobody comes, walks round, one wink, off along the pavement.
- The way of the wheels: two bends at the rear axle, 4.9 to 8 m of radius at the kerb and 2.3 times as wide at the lane, at most 41 degrees, tried against kerbs, posts and the row before anybody is chosen; if it is tight up to a metre back first.
- Whoever drives waits for a person who stands in the street by a car's door.
- Three dozen places are empty from the start, on top of the one in five that parking() leaves out. One coming or going at a time, 12 to 38 s of rest between two.
- Assumed: all times and shares. The doors do not open yet: the person fades beside the car.
