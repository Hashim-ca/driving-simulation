# Shop list changes, 22 December 2026

List: 199 before, 204 now (145 open, 27 unsure, 32 empty). Written by `shops_make.py`.

## Added
| Business | Where | Status | Source |
|---|---|---|---|
| Toyota Ventures | 525 2nd St | open | OpenStreetMap, on-site check 2026-04; registered at 533 2nd St |
| True Ventures | 501 3rd St | open | OpenStreetMap, on-site check 2026-04; registered at suite 200 |
| Black Mountain Construction | 147 South Park | open | OpenStreetMap, on-site check 2026-04; city registry |
| Spherecast | 370 Brannan St | open | OpenStreetMap, on-site check 2026-04 |
| The Wine Club | 42 Federal St | unsure | city registry since 2020-04 only; whether it is a walk-in shop was not confirmed |

## Status or name changed
- Flour & Branch, 155A South Park: unsure -> open. The Infatuation's new openings guide (read 2026-12-22) lists it for October 2026. No visit or dated review found.
- Momo's -> MoMo's, 760 2nd St.

## Source refreshed, status kept
- La Kalidad, 680A 2nd St: unsure. Registered 2026-07; theinfatuation.com 2026-09-01 still called it forthcoming.
- 448 Brannan St: empty. theinfatuation.com winter guide lists a restaurant, Lawrence, still to open.
- Frankie's Java House, Pier 40: unsure. Registered as Java House since 2024-01.
- 215 and 217 King St: empty (loopnet listing). 301 King St: two restaurant spaces for lease (commercialcafe.com, 2026-10-13).
- Rooh, Saison, Saam, Taksim, Movida, Casa Sofia, Cafe Okawari, Bar Malone's, Little Skillet, Yummy Plates: in theinfatuation.com's Oracle Park guide of 2026-09-21, none marked closed.

## Removed or newly closed
None. No source found a listed open business to have closed.

## Listed but not placed
- The Bike Hut, Pier 40: OpenStreetMap check is from 2023-05, no city registration, and the map has no wall within 14 m.

## Known, not in the list
- Giants Dugout Store: on 3rd St between King and Berry, daily 10 to 5 (mlb.com/giants/ballpark/dugout-stores). The hand-made ballpark draws its own walls there, so it has no front or sign yet.
- The Yard Gym, 236 King St: registered 2026-10, but an on-site check of 2026-11 found the space empty. Kept empty.
- Batman Gyro & Grill, 470 Brannan St: registered 2025-10 at a parking lot, probably a truck. Not placed.
- Noches at Chao Pescao, 301 King St: registered 2024-08; no confirmation that it opened.
- Black Hammer, 544 Bryant St: registered again 2026-09; the taproom closed. Kept empty.

## Positions
- The list had places measured on outlines that differ from the drawn walls, so Walgreens, Hotel VIA and Yummy Plates were hidden and Safeway and Saison half buried. `shops.js` now moves a front onto the drawn wall (38 fronts).
- Moved by hand: Earl of Sandwich, Yummy Plates, Highwire Coffee, Spherecast (`at=` in `shops_make.py`).
