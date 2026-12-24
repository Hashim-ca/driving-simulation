# The joy of driving: pedal, eyes, steering (24 December 2026)
Numbers behind Touch.Foot and Touch.key (src/touch.js), the stop (src/car.js, pedals), the look into a bend (src/main.js camera, src/cabin.js Cabin.view). M = measured by others, S = simulated by us, E = assumed.

## What we read
| | kind | source |
|---|---|---|
| Drivers' guiding looks go to a point 1 to 2 s ahead | M | [1] |
| Drivers in a slalom with a late picture steer more and keep more room, without slowing down | M | [2] |
| A picture as wide as the real field of view makes speed look about 10 % too low; best at 1.22 times as wide | M | [3] |
| Up and down swaying (2 Hz) of the seen path makes it look faster, by more than half in one experiment | M | [4] |
| A maker of a racing game puts a buffer between stick and physics that depends on how fast and how far the stick moves, tuned differently for out and back | said by the maker | [5] |
| Safari on iPhones knows coalesced and predicted touch events from 18.2 on; the coalesced ones came without pointerId at first | documented | [6][7] |
We did not find published limits for steering delay or gain that we could use; the older target of 80 ms stands without a source. Predicted touches are not used: the front wheels already run a little ahead of the thumb.

## The pedal
Range .34 of the short side of the screen (112 to 150 px). Place 0 to .88 stands for a speed up to 65 mph, then power, from .95 everything. A thumb trembling by about 1.5 px that corrects late and misses (node tests/pedal.js, S), off by rms: old pedal with two halves 2 to 4 mph, now .4 to .85 mph at 10 to 60 mph. Full gas to nine tenths of the brake: 250 ms, as before.
Foot off at speed: gas again within 30 px. Keys: all of it after .32 s; slower ramps lose the wheelspin of the start.
Tried and thrown away: a speed range that ended at 49 mph (nobody could hold 50); full gas again when the thumb came back to its old spot from the edge.

## Eyes in a bend
57 real turns at 20 and 30 mph (S): how often the place where the car is 1.2 s later lay outside a phone's upright picture (17 degrees to either side).
| | before | now |
|---|---|---|
| driver's seat | 57 % | 21 % |
| behind the car | 74 % | 53 % |
| fastest turn of the view, seat | 88 deg/s | 113 deg/s |
The head turns at most 24 degrees and no faster than 34 degrees a second. In a slide the eyes stay on the way the car goes. All off with "reduce motion". Whether anybody feels sick from it was not tested with people.

## Steering
Yaw follows a slow movement of the thumb by 30 to 45 ms, side force by 70 to 115 ms (without the screen's own delay). Let go in a bend: the car swung the other way by 13 % at 30 mph and 10 % at 45, now 6 and 3 %; it is straight 20 to 35 ms later. Left alone otherwise: gain and evenness were good.

## Sources
1. https://pmc.ncbi.nlm.nih.gov/articles/PMC6694758
2. https://research.chalmers.se/publication/245427
3. https://pureportal.coventry.ac.uk/en/publications/geometric-field-of-view-manipulations-affect-perceived-speed-in-d/
4. https://pmc.ncbi.nlm.nih.gov/articles/PMC3961335
5. https://pcgamer.com/the-secrets-behind-the-exquisite-handling-of-forza-motorsport
6. https://caniuse.com/mdn-api_pointerevent_getpredictedevents
7. https://dart.googlesource.com/external/github.com/flutter/engine/+/23447c4674b0837ada66d29099147e05a695cec4
