# What a broken car looks like close up, and how ours gets there

**How sure this is.** The search tool gave titles only (see the end), no page was read. What follows is general knowledge of body shops, crash tests and materials, checked against the
reviewer's table (depth by speed and obstacle). Numbers are the middle of a range.

## Sheet metal
| What is true | What it means for us | Where |
|---|---|---|
| A sheet bends easily and stretches hardly at all. Shortened in its own plane by the share e, it stands up in folds: height about L / pi * sqrt(e) for folds of length L | The height of a fold is reckoned from the crush, not chosen. 30 % crush in folds of 25 cm gives 4 to 5 cm | `dented.js: stand` |
| A fold is two flat faces with a straight ridge between, radius a few millimetres; ridges cross and make diamonds | Triangles are cut along the ridges; at a sharp ridge each side has its own normals. No sine waves, no round bowls | `phases`, `cutEdges`, `turn` |
| The next blow folds the sheet where it is folded already | The places of the folds belong to the sheet (its place when new), the crush adds up | `squeeze` |
| Hems, corners and flanges are stiffer than fields | Folds are a fifth as high at the edge of a panel | `hems` |
| A wall flattens, a pole cuts a groove and pulls the corners inwards, a car's corner leaves a facetted dent | Everything before the face of the thing goes back to the face; beside it the sheet is dragged along at a slope of its own | `dent: late, field` |
| Damage fades from the front; the cabin keeps its shape | The body is shortened over about twice the depth of the crush, never as far as the seats | `reach, free` |
| A bonnet is held by hinges and lock: against a wall it folds straight across like a tent, round a pole along its middle | Its own rule | `dent: bonnet` |
| Gaps open because others shut; one sees an edge, not paper | Every panel has a rim turned inwards by 12 mm and, once loose, a back | `hems`, `pack` |

## Paint
- Layers: clear coat, colour, primer, metal; together about a tenth of a millimetre. First the clear coat goes dull and pale, then the colour is off and pale primer shows, last bright metal.
- Scratches run the way the car slid, level, long, in bundles of unequal depth; they begin and end thin. Stiff things touch only what stands out: arches first, the door between them hardly.
- Struck without sliding: a dull patch with pits, a little of the wall's dust, no lines.
- Along sharp folds the paint springs off in flakes with a pale rim of primer. Not on smooth faces.
- Bumper covers and mirror shells are plastic: black all through, whitened where bent, **never metal**.
- Crumpled lacquer mirrors the street less sharply than flat lacquer.
- No rust: it is today's damage.
- `look.js: LKHURT`. Each point carries scrape depth, the other thing's colour, crack and crumple; one picture of 256 x 256 gives what is finer. Meant for every car (ATTR7 to 10).

## Glass and lamps
- Windscreen: two sheets with a film between. Where something struck it: a star, rings from ray to ray, crushed white in the middle, long runners. If only the frame was bent: one to three
  long arcs from the lower edge. It stays in. Pieces of a crack flash one after the other as the eye moves (`cracks`, `Look.CRACK`).
- Side and rear windows are hardened: whole, or gone at once with a fringe of crumbs in the seal (`fringe`).
- A smashed lamp: cover out but for splinters in the rim, the hollow and its cables behind, and it is dark. A lamp only knocked askew still burns.

## Wheels
- Flat: the rim sinks by 5 to 6 cm, the wall folds outwards at the foot, the tread lies flat. Driven on, the rubber tears off in rags, then the rim is bare.
- A kerb beats the lip of the rim flat in one place; the wheel then wobbles. A bent arm: the wheel leans and points aside.

## Behind the panels (models/coupe_in.py, a file of its own that is fetched after the start)
Light metal beam with foam on two crash boxes, three coolers (two in the corners), the frame of the lock, inner wings with the tops of the springs, a tub for luggage, lamp buckets, black and
orange cables; behind, beam, silencer, end of the engine; at the doors hinges, lock and loom.

## Titles the search gave, not read
Sheet metal: [the different types of automotive bodywork jobs](https://cartechbooks.com/blogs/techtips/the-different-types-of-automotive-bodywork-jobs), [sheet metal basics](https://www.oldcarsweekly.com/news/sheet-metal-basics).
Glass: [laminated glass](https://Www.Wikipedia.org/wiki/Laminated_glass), [internal stresses across windshields](https://www.glassonweb.com/article/distribution-internal-stresses-across-automotive-windshields).
Paint: [types of scratches by depth](https://www.drbeasleys.com/blog/2011/04/28/surface-science-car-scratches), [paint as trace evidence](https://apps.mshp.dps.mo.gov/MSHPWeb/PatrolDivisions/CLD/TraceEvidence/paint.html).
