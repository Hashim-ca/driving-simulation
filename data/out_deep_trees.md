# Trees (25 December 2026)

## What was wrong
Crowns were nine balls of equal size, filled with 760 cards of one metre that all showed the same clump of ovals; the shade inside was painted into the leaf's colour three times over (picture, depth, bough), and the baked light counted the crown a fourth time: near black. Far trees were drawn card by card on a canvas and cut off at the top of their cell: the flat caps.

## How it is now (src/plants.js)
- **Boughs** (`skeleton`): 11 to 15 a crown, unlike in size, longer than wide, rising outward; air between them. Each species has its own numbers (`SPEC`).
- **Cards**: 210 to 290 branches of a metre and 260 to 520 sprigs of half a metre on the skin of the boughs, which break the outline. A sprig is only set where a twig can carry it.
- **Leaves** (`shoots`): a twig with side shoots, worked out in three dimensions; every blade is drawn as it is seen (broad, narrow, from below: paler), folded along the midrib, lit by how it lies. Sizes from life: ficus 6 to 9 cm, Brisbane box 9 to 14 in whorls at the twig ends, Victorian box 8 to 13, magnolia 14 to 22, New Zealand Christmas tree 4 to 6.
- **Light through the crown** (`crownLight`): leaves are counted in cubes of 40 cm; for each card the share of the open sky's light and of a low sun from four sides that gets there. A quarter of the points of a dense crown see less than a fifth of the sky, the darkest about a tenth, and what arrives is green.
- **A leaf in the sun** (`LAMBERT`, `COMBINE`): with the sun behind the eye one sees blades lit from the front, against it blades with the light in them, in the leaf's own colour, deeper and warmer.
- **Far pictures** (`paintFar`): the model itself, drawn into a small depth buffer with the light of its crown. Cells of 128 points: beyond 100 m a tree is 40 to 130 points high on a phone.
- **Fan palms** at the ballpark: small round head, thin trunk, folded leaves, a short skirt.

## Cost, one near tree, old and new (tests in node, `cards m2` = area of all leaf cards, half of it on average turned to the eye)
| | old | new |
|---|---|---|
| ficus | 681 | 551 |
| Brisbane box | 620 | 408 |
| Victorian box | 533 | 438 |
| magnolia | 612 | 354 |
| plane | 484 | 481 |
Per leaf pixel: one picture read less for the leaf, four shadow reads instead of five to nine.

## Judgement, not measured
Season: planes late in December with a fifth of their leaves left, brown; sweetgums thinning; callery pears red. Leaf figures (reflects 6 to 10 %, lets through 4 to 8 %) are the ones the light is reckoned with (`data/out_deep_light.md`).
