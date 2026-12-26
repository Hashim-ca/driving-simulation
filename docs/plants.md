# Plants: how they are made to look like those of the street, and what to keep in mind

The file is `src/plants.js`, the test `tests/plants.js`. Measures come from ten photos of these streets (Wikimedia Commons, for looking and measuring only); what is a judgement says so.

## Colour
| | darkest tenth | middle | lightest tenth |
|---|---|---|---|
| Ficus on Brannan, sun behind the eye | 22 34 15 | 79 101 45 | 155 179 107 |
| Plane tree in South Park, against the sun | 14 22 3 | 34 46 11 | 184 197 103 |

Lit leaves have about twice as much green as blue. The inside of a crown is nearly black, single outer leaves shine beside it. So: light from the sky takes the leaf's own colour on its way in (`COMBINE`), one blade takes the sun full and its neighbour hardly (`plTap`), and leaves with the sun behind them are yellow-green (`LAMBERT`). Dry leaves are dull and let little through.

## One model, many trees
Each tree has its own brightness, warmth, dust and gaps, packed two to a number (`tintOf`, `warmOf`). `plHoles` takes sprays away in patches, `plLean` bends the trunk. How bare a kind can be stands in `BARE` (a judgement for late December).

## Leaves on the twig
Evergreens carry their leaves in whorls at the twig ends (`span` in `shoots`), at the size of life: Victorian box 8 to 13 cm, magnolia 14 to 20 cm with rust-brown felt below (`felt`). Small leaves strung along the whole twig, as before, made every crown a fir. The row round the oval of South Park stands as Victorian box, as the city's list has it, wide and with sky between the boughs. The photo of summer 2025 shows lobed leaves there: plane trees in green were tried and thrown out, because on 22 December, beside the brown old planes, they looked like two kinds in one tree.

## Traps
- A picture seen aslant is squeezed one way only, and the chip reads the level that fits the other way: palm leaflets, thinner than a pixel, then blink against the sky. `OPACITY` adds the squeezed way to the level. That took three quarters of the flicker from the palms of the Embarcadero.
- Far pictures against the sun need light in them (`FAR_POS`, `vPl.z`), or they stand before the sky like black card. Compare them with the sparse model at the distance where the two change places.
- A hedge is a row of metres: blunt noses, few differences of brightness from one to the next (`even` in `bush`), or one sees the boxes.
- The two broad sprays in the heart of each bough (`s.core`) are twice as large as the others. They always show the ficus picture, whose leaves are smallest; with the tree's own picture the leaves came out a foot long, and against the sky they were black cut-outs.
- The heart of a crown is deep green (16 to 20 on screen in the photo of South Park, against the sun), not black.
- The far sheet holds 25 trees. A 26th was once drawn from outside it, as a plane tree.
- Only crowns give way to walls and traffic (`give` in `TREE_POS`). When trunks did, one by the kerb was drawn up into a curtain.
- `plants.js` also runs in the worker that builds the city. There is no `Sky` there: read the sun in `finish`, not when the file loads.
- Casters need a wide box (`setCustomAabb`). The engine takes the box of the one mesh, at the middle of the map, for all the trees.
- Holes between leaves blink against a bright sky. `knit` closes them in the coarse levels of the leaf pictures; the shadow pass reads finer levels, or the shade would lose its dapples.
- A tree goes over to its picture by time (half a second, `SWAPS`), not by distance: else it stands half dissolved when the car stops.
- Coverage is rounded to quarters at the end of `OPACITY`; anything between two quarters shows as a chequer.
- Far pictures: 18 triangles each, and only those in view are sent. With 50 each and all 2,024 always drawn they were the dearest thing in the picture.
- Leaves are overdraw. `tests/plants.js` holds the leaf area of each tree to what it was before the leaves were made smaller.
