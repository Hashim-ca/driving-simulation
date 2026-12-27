# Fronts on Townsend, 4th, King and 3rd: 26 December 2026

Photos were only looked at and measured; none is in the project. KA = KartaView (photo number), JLL = leasing brochure of The Beacon, August 2026 (address in `out_s_3rd4th.json`), CP = clarkpacific.com, The Palms Condominiums, CF = cityfeet.com, listing 665 3rd Street. Heights: lidar of 2023. Everything stands in `src/heroes_fifth.js`; what is a guess is said at each building there.

| Address | Id | Photos, year | What they show | Bays and storeys as built |
|---|---|---|---|---|
| 200 to 250 King, 710 3rd (The Beacon, east half) | B135 K449 K450 K451 K454 | JLL 2026; KA 2047333, 4587331, 2289341, 6146895, 6676983, 1944692, 824401, 6677002, 1944699, 4879632, 1943175 to 1943178, 2016 | pale concrete, dark thin eaves; glass corner at 3rd and King, wide windows beside it; small deep windows in three rows and a dark top row on 3rd and Townsend; louvres, loading doors; tower with glass strip and relief panels; planted terrace on King | corner 6 storeys over 9.4 m; wings 4 over 8.5 m, 12 windows a row; tower 13 over 9 m, 6 columns; terrace 7 framed bays |
| 555 4th (The Palms, 2007) | K443 B000 | CP; KA 3848759, 4586909, 5007617, 3623144, 1943065, 2016 | orange tile, white boxes with aqua glass, balconies, white top storey behind a ledge, slatted shades at the corners, thin canopies | 4th Street bay by bay from CP (places good to 0.5 m), 5 storeys over 5.7 m, top storey |
| 665 3rd (1916) | B152 | CF (undated, after 2016); KA 4587359, 4879685, 2912401, 5006120, 2016 | grey-beige concrete, nine bays, five storeys, taupe piers in the top row, toothed cornice, stepped parapet, fire escape, tall pale blue sign | 9 bays of 4.5 m, windows 3.05 x 2.35 m of 16 panes |
| 685 3rd (1906) | B237 | CF; KA 4587359, 4582834, 2047341, 2016 | pale blue-grey now, cream in 2016; three windows a storey, fire escape, charcoal foot, blind buff side with two boards | 3 bays, 5 storeys |
| 201 King (2003) | B139 | KA 2637040, 2637044, 2637045, 2637050, 2637052, 4582758, 4582760, 5005932, 2016 | orange-tan brick, windows in threes, dark metal bays, dark arcade; grey link; red block at 3rd | 9 bays, 4 storeys over 4.6 m; link 3 x 3 windows |
| 255 King, low part (2003) | B144 K464 | KA 2637039, 2637036, 4582751, 4582757, 5005894, 2284211, 2016 | pale plaster, grey metal boxes of three storeys, stone piers under a glass roof | 7 bays, 3 of them boxes |
| 244 Townsend (1909) | B196 | KA 2912379, 6146890, 4879668, 2016 | cream plaster, tall dark windows, dark roof edge; ficus hide the rest | 5 shop bays, 15 windows above |
| 115 Townsend (1911) | B215 | KA 556706826, 2019 | pale blue-grey, three pairs of tall sashes, bracketed cornice, charcoal foot | 3 bays, 3 storeys |
| 340 Townsend | K024 | KA 3623224, 3621787, 2016 | red brick, iron arms at the parapet, wide steel windows high up | 8 bays |
| 360 Townsend | K227 | KA 3623224, 3621787, 1944708, 2016 | beige concrete, deep openings with a dark red slanting half | 7 bays, 4 storeys |
| 2 Townsend, west tower (1989) | W002 | KA 369989951, 369989959, 2019; 1944667, 4587072, 5010838, 2016 | rose-brown grooved foot of two storeys, pale walls, green window frames, balconies with white bars | 14 storeys on Colin P Kelly, 8 towards Townsend (survey) |
| 160 Freelon, 639 Bryant (being built) | none (free-standing, x -398 to -374, z -182 to -133) | sfyimby.com, 16 January 2026; sgc.ca.gov, 1 May 2026; Panoramax 96befe1d, 761001d6, e7eedda5, 17 July 2026; city parcel 3777176, permit 202209283327 | in January five storeys of concrete under a yellow crane; by May the last beam; in July the whole house in scaffolding under dark brown netting, a white roof edge above, no crane. So "raw concrete" no longer holds | nine storeys, 27 m and a roof edge of 2 m. That the netting still hangs in December is a GUESS |

Repainted since 2016 and drawn as now: The Beacon (its dark foot at 3rd and the orange bays on King are pale grey in JLL), 685 3rd. For the others nothing newer than the year given was found.

Garage entrances of The Beacon, east, and of 555 4th are no longer a picture on the wall: opening, steel frame, shutter of slats, room with lamps behind (`garage()`; `how: 'room'` in `lots_data.js`). KartaView answered for about half of its photos of these streets; Panoramax has nothing there.

## Left as they are
- No photo that shows the front: 310 Townsend (B188) and the house behind it (B231), the house from x -437 to -416 (outline 239).
- Outside the part one can drive in, seen from afar only: 3rd and 4th beyond the freeway (outlines 0, 1, 266, 280), Berry Street and beyond (9, 10, 23).
- Not houses: roofs and stops of the station and of the streetcar on King (B259 B260 B291 B320, outlines 171, 207, 212, 213, 502 to 504).
- Already modelled before: W003, W005, W023, the west half of The Beacon, 301 King, the tower of 255 King.

## Gaps one could look through, 26 December 2026
`tests/holes.js` counted 1.86 looks in a thousand, now 1.10. Looked at in pictures first:

| Place | What one saw | What it was |
|---|---|---|
| Station, glass corridor towards 4th and King (x -314, z 197 to 225) | a roof band floating in the air | the side to the plaza was missing: now clear glass in yellow frames, two pairs of doors (places GUESS) |
| Station, brick walls under the arcade | sky and street through the end of a wall | walls drawn from one side only |
| Pier 38, south corner | two white posts standing alone | the street side of the corner block was missing |
| Ballpark, step of the brick front at x 205.6 and its end at the 2nd Street gate | hardly to be seen against dark steel | one wall faced the wrong way, one was missing |
| Patio fence at 4th and Bryant | nothing wrong: boards with gaps | the inner side was one closed sheet, now boards as well |
| 200 King, 201 King, corners towards 3rd | slits of 35 cm and a metre | closed |

Left: slits of centimetres, and places behind trees and in lanes.
