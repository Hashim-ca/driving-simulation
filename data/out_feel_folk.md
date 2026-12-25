# People and the player's car: what they do, and the measures behind src/folk.js and the block "people and the player's car" in src/sim.js

Collected 2026-12-24. Kinds of number: **M** measured in a study, **E** assumed by us.

## Facts used
| | value | kind | source |
|---|---|---|---|
| Stepping back from a car while walking: slows from about 1 m/s and is going back at about 1 m/s after | 1.0 s | M | [1] |
| Highest push of the hip in it: braking, then backwards | 10.9 and 6.4 m/s2 | M | [1] |
| Hurrying on ahead instead: from about 1 to about 2 m/s, with up to | 7.3 m/s2 | M | [1] |
| Time to the car that was enough to get away: backwards, forwards | about 1.6 s, 1.8 s | M | [1] |
| Knee of the leg on the car's side when stepping back; pelvis turns to the car by | 48 and 22 degrees | M | [1] |
| Muscles are active before the hip moves by | 0.18 to 0.55 s | M | [1] |
| A start (shoulders, neck, blink) after | 0.2 to 0.35 s | E, brief | |
| A decision after | 0.35 to 1.2 s, with a phone in hand 0.4 s later | E, brief | |
| Two feet off the ground in a jump clear | 0.32 to 0.46 s | E | parabola: 13 to 26 cm of rise |
| Highest push sideways in that jump | 14 m/s2 | E, a little above [1] | |

The subjects of [1] were young men in a laboratory: older people are slower, which the game does not show.

## What people do
- **Hear and look.** A car that revs or slides is looked at by many within 34 m, one that rolls by quietly by few. A phone in hand makes two in three miss it. People at a kerb look anyway.
- **The car's way is worked out 2.6 s ahead** (bend, slide, braking included) and compared with where each person will be if they go on. No meeting: nothing happens, however fast it is. Passing within a metre: a start, half of them take a step away.
- **It will meet them:** standing still, if that is enough; a quicker step, if that is enough; else the best of sixteen directions, in steps if there is time, in a jump if there is not. Walls, posts, parked and moving cars, tables and other people are in the reckoning. Who is with somebody rather goes the same way.
- **A pram** never jumps: it moves ahead or back in time, and the car brakes earlier.
- **The car's own emergency brake** (`Sim.care`, `Sim.save`): only when a person's best way out still meets the car.
- **The last tenths of a second:** what is missing to the side is added to stride or flight, a little each picture. If even that is not enough (a wall behind), `shove` keeps the bodies apart.
- **Afterwards:** they look after the car, most turn round in small steps; one in four throws up an arm, others spread both, shake the head, put a hand on the chest, hold up the phone. About a third just look.
- **A loud crash:** heads turn after 0.15 to 0.5 s (sound, then reaction), near ones start, many stop, some take a step nearer, whoever has a phone may film.
- **Someone who likes it:** a car that is loud or slides within sight (`car.thrill`) gets a phone held up, an arm that points along the line to the car, or an arm thrown high. Near and not yet tired of it (`car.sore`: a crash or a fright ends all that for 14 s). At most two at a time begin, at most five are at it; a calm drive gets nothing.

## How it is made
No stored clips. Every picture the body is worked out: feet that stand stay on their spot, legs are solved from the feet, the hip flies on a parabola, trunk and arms go through a few poses, differently for each person. So it fits all 18 figures, every distance and direction, and adds only its script to the download.

## Tests
- `node tests/fans.js`: how many react to a calm drive (nobody), to a loud one, and to a crash.
- `node tests/folk.js`: 1968 moves on all figures: no sliding, no sinking, knees within limits, nothing jerks.
- `node tests/clear.js 2000`: the real car driven at the real crowd on purpose, 5 to 60 mph: straight, chasing with the wheel, swerving off the road, sideways in a slide, in reverse, into the coffee line and the tables. Last run (2027 as the seed): 2000 approaches, 2 hours, nobody touched. In 12 of them (0.6 %) somebody had to be moved by more than 9 cm in one picture, mostly between the car and a wall.
- In 23 minutes of ordinary driving through the crowd without a stop at any light: 5 people stepped aside, 10 started, the car never braked by itself.

## Sources
1. Li et al. 2021, Kinetic and kinematic features of pedestrian avoidance behavior in motor vehicle conflicts: https://www.frontiersin.org/articles/10.3389/fbioe.2021.783003 (read in part, through a summary tool; the tables in the supplement were not seen)
