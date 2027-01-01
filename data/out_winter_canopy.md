# Street trees in the last third of December (1 January 2027)

Marks: [M] measured here, [P] published, [A] assumed or judged by eye.

## What was wrong
From the driver's seat the most conspicuous false thing about the trees was the London planes: whole rows on King, 2nd and Delancey stood in full, even, gold to orange crowns. Two causes:
1. A third of the sprays of one plane model and two thirds of another carried leaves, spread evenly, in tans that the light turned orange.
2. **The shader took every card of a crown for leaves that let light through, the twigs on it too.** Grey wood got a leaf's transmitted sunlight, its warmth and its deep colour, so bare trees glowed gold as well.

## What is there
- City tree list, 1,307 records in latitude 37.7755 to 37.7835, longitude -122.4010 to -122.3870 (wider than the map). Most frequent: London plane (*Platanus x hispanica*) 194, southern magnolia 170, Brisbane box 132 [P] https://data.sfgov.org/resource/tkzw-k3nq.json (rows updated 1 January 2027, read the same day). The list says nothing about leaves. No tree was added, moved or changed in kind or size.
- Dated pictures on iNaturalist, looked at and measured, none of them in the game. Address: https://www.inaturalist.org/observations/ and the number. Many are all rights reserved or CC BY-NC.

| Number | Day | Where | Crown |
|---|---|---|---|
| 332657748 | 2025-12-29 | Golden Gate Park, pollard | bare |
| 332255024 | 2025-12-26 | Sacramento St, pollard | bare |
| 332255017 | 2025-12-26 | Music Concourse, pollard | a few green-yellow leaves |
| 332360737 | 2025-12-27 | Golden Gate Park | a few leaves, seed balls |
| 255635080, 255634852, 255634597, 255634174, 255633896 | 2024-12-19 | Berkeley streets | bare or nearly |
| 255632982, 255632954 | 2024-12-19 | Shattuck Ave, Berkeley | olive leaves at the ends of some branches, others bare |
| 260068697 | 2024-12-19 | Berkeley, pollard | bare |
| 66938699 | 2020-12-22 | San Pablo Ave, Berkeley | thin, brown |
| 255794326 | 2024-12-21 | Los Altos | bare |
| 36945847 | 2019-12-25 | Palo Alto | bare |
| 254755056, 330002390 | 2024-12-08, 2025-12-08 | San Francisco | a third to a half, in patches, olive and brown |

So of 15 crowns between 19 and 29 December ten are bare or nearly, five keep some leaves, none is full.

- Colour of the leaves that are left, sRGB of the photo, sky and grey wood masked out [M]:

| Picture | darkest tenth | middle | lightest tenth | green : red (middle, 10 to 90 %) |
|---|---|---|---|---|
| 254755056 | 47 43 14 | 81 71 36 | 152 137 76 | .91 (.76 to 1.05) |
| 330002390 | 50 40 17 | 80 64 39 | 172 146 106 | .83 (.69 to .95) |
| 332255017 | 43 38 21 | 52 47 28 | 82 81 38 | .88 (.78 to 1.12) |

- Light: green leaves reflect 6 to 8 % (darkest) up to 20 to 25 % (lightest) at 540 to 560 nm; yellow autumn leaves up to 42 %, highest at 580 to 660 nm, not in the green [P] Shull 1929, Botanical Gazette 87(5), https://www.journals.uchicago.edu/doi/10.1086/333965 (summary read, not the tables). No measured transmittance of old plane leaves was found; what they let through stays [A]. That a twig lets nothing through is plain.

## How it is now (`src/plants.js`)
- `last` in `SPEC`: the picture of a spray that still has leaves, and the share of sprays that do: P1 none, P2 12 %, P3 26 %, the old planes of South Park (Q) 16 % [A, after the table]. They sit in patches toward the ends of branches (`held`).
- `twPlaneLf`: fewer and larger leaves (28 points of 256 on a card of about 1.25 m: 14 cm; before 9 cm), olive to brown.
- `plWood` in `DIFFUSE`: a texel whose blue is more than 38 to 52 % (linear) of its strongest colour is wood. It gets no transmitted light and no leaf's warmth. This works for every bare kind: planes, elms, lindens, plums, cherries, and in the far pictures.
- A dry leaf with the light in it is less deep in colour than a green one (`own` in `COMBINE`).

## Cost, old (6e9db11) and new [M]
Pixels painted by all leaf and far-tree cards, 390 x 844, one sample, seat view (`tests/work.py`, `WORK_AT`); triangles and draws of the plants are the same to the last one.

| Place (x, z, heading) | old | new |
|---|---|---|
| King, 60, 233, 1.57 | 28,521 | 23,388 |
| 2nd, 278, 110, 0 | 154,218 | 152,744 |
| King, -120, 240, -1.57 | 360,810 | 361,486 |

The seven places of `tests/scenes/perf.jsx`: at most 183 draws and 824 thousand triangles before, 183 and 832 after. Traffic differs from run to run, hence the small differences. Textures in the chip 219.91 MB both times. No new shader program, no new texture read; a few sums more for each leaf pixel (not counted: the tools for it are not on this machine).

Film, 16 pictures 4 cm apart (`tests/film.py`), parts per 10,000 that surely flash: 2nd 10.35 before, 11.38 after; King 35.68 and 36.70. Pops 5 and 4, jerks 3 and 2, none in a crown. Thin twigs before a white wall flicker a little more than broad leaves did. The large flash on King is a patch in the road and is in both builds.

## Trap
Wood turned from the sun gets neither thrown-back nor let-through light: `plThin = T / (R + T)` was 0 / 0 and made chalk-white brooms of single sprays. In whole pictures it hardly showed; a crop did. The divisor has a floor now, and `tests/plants.js` holds it.

## Limits
- Observers choose what they photograph, pollards are over-represented, and Berkeley and the Peninsula are not SoMa. No dated December picture of the King Street planes was found.
- Years differ by weeks: three weeks earlier a third to a half of the leaves hang.
- Photos have no colour card and differ in exposure; ratios of colours are safer than their brightness.
- The light bake reads place, height, kind, chance number and warmth of each tree (`scripts/light/export.py`); none of these changed, so it still fits.
- Not tried: a real iPhone, Safari's engine, rain, fog and night.
