# Side glass and upper doors of other cars (1 January 2027)

An outside judge saw one even wash over the side windows and upper doors of parked cars, worst on a red sedan on Townsend Street. Before this: [the colour other cars mirror](out_car_reflections.md).

## Cause
The mirror cube was right. Drawn raw, the red sedan's glass shows the brick houses opposite, their stepped roof line and the sky, in the right places. Four things after it made one tone of them (`src/look.js`):
1. `lkPane` squeezed the brightness (`0.8 / (1 + 0.55 l)`), halved it at flat angles, where glass mirrors most, and took 78 % of the colour out of houses.
2. Paint had a second, blurred mirror under its lacquer, and that one grew at flat angles too. On red it was a pink haze.
3. Near the horizon paint was read 3.0 steps down the cube's copies and drawn panes 2.8, some 3 degrees a point: a house over the way is hardly wider.
4. A tinted rear window mirrored as much as a clear one, and the black glass of a pillar as much as a pane.

## What is known
| Fact | Kind | Source |
|---|---|---|
| Grey metallic car paint under clear coat: the mirror peak is taken for a perfect mirror, 4 % seen straight on, laid to the clear coat; 27 % broad shine from metal flakes; 32 % matt | measured, fitted | [NIST](https://math.nist.gov/~FHunt/brdf/) |
| What lies under a smooth layer is met at the bent angle, not at the outer one. Glossy plain paint is a matt colour under a smooth layer, without a mirror of its own; metallic paint is rough metal (12 degrees) under lacquer of 0.1 degrees and n = 1.45 | published model, matched to samples by eye | [Weidlich, Wilkie 2007](https://www.cg.tuwien.ac.at/research/publications/2007/weidlich_2007_almfs/weidlich_2007_almfs-paper.pdf), 3.2 and 6.1 |
| Clear window glass: n about 1.52 | published measurement (Rubin 1985) | [refractiveindex.info](https://refractiveindex.info/?shelf=glass&book=soda-lime&page=Rubin-clear) |
| Glazing subject to ANSI Z26.1 Test 2 must transmit at least 70 % of visible light at normal incidence | test requirement | [NHTSA on FMVSS 205](https://www.nhtsa.gov/interpretations/08-007826-testlabs-may-15-09) |
| Lacquer is a little wavy, at 0.1 to 30 mm. No slopes in degrees found | measured, no number to use | [Filip and others 2023](https://link.springer.com/article/10.1007/s11998-023-00775-6) |

**Under lacquer.** sin a / 1.5 is at most 0.667: no light gets there flatter than 41.8 degrees from straight on. Schlick's gain there is (1 - 0.745)^5 = 0.001. Nothing under lacquer may grow at a flat angle. The game added up to 0.095 of the light at 80 degrees.

**A pane.** With f for one face and t for what the glass itself lets through: R = f + (1 - f)^2 f t^2 / (1 - f^2 t^2). `wrFaces` in `src/wear.js` has it, with Schlick's f and t = what the pane lets through / 0.92:

| Degrees from straight on | 0 | 60 | 75 | 80 |
|---|---|---|---|---|
| clear | .082 | .136 | .409 | .583 |
| front side window (60 %) | .060 | .100 | .319 | .477 |
| dark rear window (19 %) | .045 | .075 | .263 | .418 |
| before, any of them | .082 | .136 | .409 | .583 |

`lkPane` then cut the last line by 0.91 at 70 degrees, 0.60 at 80 and 0.51 at 85, besides the squeeze.

## On the spot
Looked at, not in the game:
- [Grey Nissan on 3rd Street](https://commons.wikimedia.org/wiki/File:Unmarked_Nissan_Rogue_-_Possible_Test_Autonomous_Vehicle_-_San_Francisco,_May_2025_01.jpg), 9yz, CC BY 4.0: at a flat angle the side glass and doors hold clear shapes, posts as bright stripes, a palm, the line of a kerb.
- [White car on Potrero](https://commons.wikimedia.org/wiki/File:Waymo_Jaguar_I-Pace_-_Rear_Quarter_View_01.jpg), 9yz, 31 May 2025, CC BY 4.0: front window pale with sky, rear one dark, black pillar between them. **Where only sky stands opposite, glass really is one smooth tone.**
- [White car on the Embarcadero](https://commons.wikimedia.org/wiki/File:Waymo_Jaguar_I-Pace_in_San_Francisco_January_2026.jpg), 4300streetcar, 29 January 2026, CC BY 4.0: single twigs in the side glass.

## What it is now
- Panes: brightness as the cube has it, strength by `wrFaces`; houses keep 45 % of their colour (was 22).
- Black glass has one face. Paint under lacquer: only its metal shines, and not more at a flat angle. Where lacquer is worn or dusty the old way comes back by as much.
- Blur at most 2.0 steps, about 1.4 degrees a point.
- No detail was added and no texture is read more often.

Old and new build, the same frozen moment, Lab L and b (below 0 is blue):

| Townsend, red sedan | L | b |
|---|---|---|
| At 8 m: front window | 16 to 19 | -12 to -14 |
| pillar behind it | 14 to 14 | -14 to -14 |
| rear window, sky | 15.5 to 15.5 | -14 to -14 |
| rear window, brick | 14 to 13 | -2 to -2 |
| upper door | 26 to 21 | -8 to -3 |
| lower door | 17 to 16 | 20 to 20 |
| From the next lane: front window, rear window | 17 to 19, 10 to 9 | -12 to -14, -3 to -4 |
| upper door | 30 to 26 | -7 to -1 |
| Flat, from 14 m: front window, rear window | 28 to 39, 40 to 53 | -10 to -12, -18 to -21 |

Between front window and pillar lay 2.3 L, now 5.1; between sky and brick in the rear window 1.3, now 2.4. The player's roof and the road: the same to the digit.

## Assumed, and limits
- The 60 % front and 19 % rear transmission values are game inputs. Neither comes from a measurement of the cars in the photos. The front value falls below the 70 % benchmark above.
- **Seen flat from far off, windows are paler than before, not richer.** The mirrored ray climbs some 11 degrees there and passes over the roofs: it is low sky, and glass mirrors nearly half of it. Right by Fresnel, but still an even tone.
- The street in the cube is simple: its windows are hardly darker than its walls, for the sake of the player's paint. That now limits what glass can show more than the glass does.
- Houses at 45 %: glass would keep all. 45 is the most at which a brick house turns no window more than twice as red as blue (`tests/mirror.js`). By eye, as is the blur of 2.0. Houses in paint keep their 30 to 36 %.
- Resin of colour coat and clear coat: taken to be equally dense. n = 1.5 for both is usual, no measurement found.
- What is seen through a cabin is dimmed as before. The player's own glass and paint are untouched.

## Cost and movement
Brannan, old and new: clear 151 draws and 425 thousand triangles in both; golden hour 153 and 450 in both. Night 123 in both, 375 and 386 thousand; rain 110 and 102 draws: there traffic had moved on differently. No program was made after the start. In movement (`tests/film.py`, 16 pictures at each of two rows of parked cars): flashes 8.17 and 8.30, no pops, no jerks in either. Not tried: a real phone, Safari, pixel cost by clock.
