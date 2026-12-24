# What a contact shakes loose: numbers behind the second half of src/smoke.js

Collected 24 December 2026. Kinds of number: **S** from a study, **W** worked out by us from known physics, **E** set by eye.

## Sparks
| | value | kind | source |
|---|---|---|---|
| Steel dragged on concrete lights petrol vapour reliably from | 10 mph and 20 psi | S | [1] |
| Aluminium on concrete, up to 45 mph and 1455 psi | no ignition | S | [1] |
| Asphalt against concrete | fewer sparks | S | [1] |
| Radius of a spark from soft steel | 50 ± 20 µm | S | [2] |
| Its speed when it leaves the disc | about the speed of the disc (30 to 40 m/s at 34) | S | [2] |
| Typical way it flies | 24 to 31 cm, falling off exponentially; it glows up after the first centimetres | S | [2] |
| Time in which the air stops such a grain | 0.24 s after Stokes, less at speed; 0.17 s used | W | |

So: nothing below 2.6 m/s of sliding, full number from 10 m/s. The most on a steel rail or a train, fewer on a truck, few on a car or a wall (the thin steel of a car door is soft and painted; our own body is plastic and
aluminium, which gives none). Metal bites and lets go, so they come in bursts of 0.04 to 0.15 s with pauses of up to a third of a second (E). A spark is drawn as long as its way in a fiftieth of a second, seen from the
car that rides along, never thinner than a dot of the screen, only weaker. It bounces once. In the sun it is half as strong for the eye (E).

## Dust
| | value | kind |
|---|---|---|
| Fall of a grain of 30 µm, 50 µm, 100 µm (2650 kg/m³) in still air | 7, 20 and 50 cm/s | W |
| Way of a small puff thrown at 2 m/s | about half a metre in 0.3 s, then it only drifts and widens | W |
| Dirt wiped off and glass flour mark the place of the impact: they hardly travel | | S [3] |

No measured amount of dust against speed was found; how much there is was set by eye (E): nothing below 1.1 m/s of change of speed, a breath at 2, a clear puff at 6, a cloud of 5 m at 12.
- Road and brake dust comes out of the wheel arches and from under the bumper. The car stops, the dust keeps a tenth to four tenths of the speed, so it appears ahead of the wheels, runs against the wall and rolls out along
  it. After a hard blow some comes from the other axle too.
- The powder of the wall is the wall's own colour, mixed with raw brick (three quarters) or grey (three fifths), from the map: 517 houses, looked up once per contact. The road dust takes on two fifths of it, so that the
  cloud has one tone: two clearly different colours side by side looked like coloured powder. Glass and iron fronts give none.
- A puff thrown into still air takes in a fifth of its way as width, so nothing flies about as a small hard ball. Dust has a softer edge than smoke.
- A body that lies flat against a wall gives off dust and sparks along the whole flank, not only at the corner in front.
- A tree gives bark and leaves of its kind in December: green ones from ficus, magnolia, box; red ones from sweetgum and pear; tan ones from planes; bare trees and palms none.
- Crumbs and splinters are 6 to 20 mm long, fall within a metre or two, bounce once or twice and are gone 0.7 s after they lie still. Leaves lie for 3 s.
- Nothing small ever goes through the car: what comes down on roof, glass or lids slides off them.
- Steam: from the coolers in the corners of the front bumper, only after 23 mph and more head on, 7 s, blown away above walking pace. `Smoke.steam` (0..1) says how much, for the hiss.

## What it costs
| | value |
|---|---|
| Draws, programs | none new: everything is one more kind in the smoke's own draw, which is not made when nothing flies |
| Puffs for a hit at 30 mph, 15 mph, a scrape | 32, 25, up to 25 at once, of the 288 there are; small things 80 at most |
| Reads per pixel | a puff 4, as before; sparks, crumbs, leaves none |
| Fill, share of the screen, from behind and from the seat | up to 1.2 and 2.3 for some tenths of a second (a drift: 1.5 to 2.0) |
| Processor, node on this machine, per picture | 0.02 ms in the cloud, 0.001 when nothing happens |
| At loading | one list of 6,600 wall edges: 117 KB of memory, about 1 ms; 4.7 KB more on the line |

## Sources
1. University of Washington, vehicle fire ignition, mechanical sparks: https://depts.washington.edu/vehfire/ignition/mechanical/mechanical.html
2. Sparks from an angle grinder, tracked by camera, Emergent Scientist 2019: https://emergent-scientist.edp-open.org/articles/emsci/pdf/2019/01/emsci180006.pdf
3. Accident reconstruction guidelines, TU Graz: https://graz.pure.elsevier.com/files/76520811/D4_Accident_Reconstruction_Guidelines.pdf
