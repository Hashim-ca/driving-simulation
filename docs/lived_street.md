# What a lived-in SoMa street carries, and how the game places it

The files are `src/lived.js` (what lies flat on walls and pavements), `src/clutter.js` (what stands about) and, for the models, `src/detail.js`.

## Where the knowledge comes from

Nearly all of this is **general knowledge of these streets, not measured**. Web search on 25 December 2026 gave titles and addresses only, and no page was opened, so no figure below comes from one. Pages that would hold real figures, for whoever wants to check:

- City Controller, Street and Sidewalk Maintenance Standards, yearly: `media.api.sf.gov/documents/FY26_Street__Sidewalk_Maintenance_Standards_Annual_Report.pdf` (litter, graffiti, defects by neighbourhood)
- Graffiti service requests: `sf.gov/data/graffiti-service-requests`
- Kerb colours: `sf.gov/get-color-curb`, `sf.gov/report-faded-color-curbs`
- Sidewalk defects and who repairs them: `sfpublicworks.org/node/35273`

What the repository already knew and this builds on: where people reported graffiti to 311 between June and December 2026, the litter bins, the racks (`src/art.js`, `data/out_art.md`), and the shops (`data/out_shops.json`).

## Rough and cared for (GUESS, by street)

`STREET` in `lived.js` gives every street two numbers, rough and busy, 0 to 1. One house is looked after and the next is not, so squares of 16 m go up or down by up to 0.15.

| Rough | Where |
|---|---|
| 0.85 to 1 | Bryant, under the freeway, Taber, Welsh, Freelon |
| 0.7 to 0.8 | Ritch, Zoe, Clarence, Stanford, Bluxome |
| 0.5 to 0.6 | 3rd, 4th, Brannan, Clyde, Lusk, Varney |
| 0.3 to 0.4 | Townsend, 2nd |
| about 0.1 | King, The Embarcadero, South Park, Delancey |

## What, where, why

| Mark or thing | Its cause, and so its place |
|---|---|
| Names on walls, big letters | More with the square of rough; smooth shutters first; one brings the next; a third of the owners paint over every week. Four in ten are old and bleached |
| Squares of not quite the same paint | Where the tags were (shader in `light.js`) |
| Dirt under sills, rust under vents | Rain and what is above |
| Torn paper, stickers | Blind walls; beside doors at the height of a hand |
| Leaves and paper along walls | Most in corners, where the wind drops them |
| Weeds, moss in joints | Rough places, by the kerb and at the foot of walls |
| Gum | Where many walk |
| Grease, coffee, a rinsed patch | Before kitchens, by bins |
| Stain at the foot of a post | Every other post |
| Droppings | Only near lamps and wires, only on rough streets |
| Split slabs | Round tall trees; along rough kerbs |
| Tyre marks | Out of garages |

Groups of things, each an answer to "what happened here?":

| Group | Story | Place |
|---|---|---|
| kitchen, bakery | carts, oil tank, crates, mop bucket | within 26 m of a place that cooks |
| warehouse, parcels | pallets, cardboard tied up, cartons | by roller doors |
| bulk | a dumpster and what did not fit | lanes, roller doors |
| moving, office | sofa with a sign, office chair, bookcase, lamp, old set | lanes, rough streets |
| flat | a mattress and what came down with it: four on the map, each with other things | rough streets |
| works | ladder, dust sheet, somebody at the wall; a scaffold | lanes; a front without shops |
| pause | a cook on two crates with a phone | by a back door, within 60 m of a place that cooks |
| unload | boxes by the kerb, one person at them, one reaching into the van | yellow meters where sim.js parks a van (`VANS`, checked by tests/stand.js) |
| carts, spilt | the three carts; a planter knocked over | between the others |
| fuel | hoses, squeegee tub, full bin, stains | the two fuel stations |
| wait | bicycles, people who wait | Townsend by the station |

## Rules

- 1.3 m of way stays free beside everything, doors, ramps, crossings and trees stay clear, and all that stands on a pavement has a post (`addPost`), so people walk round it.
- Quiet stretches between the loud ones: 14 to 32 m in lanes, 40 to 80 m on streets. No two groups alike in one view (52 m).
- Nobody is shown suffering, and no group suggests that somebody lives there. People at a group work there; nobody lingers by things that were thrown out.
- Effects have a cause too: pigeons settle first where food was dropped, vapour comes from kitchen vents and from a few covers in the road.
- The first thing of a group is always there, the others by chance. Kinds that catch the eye have a highest number for the whole map (`MOST`).
- All words, names and signs are invented.

## Tried and dropped

- Round stains and gum in the picture of the pavement flags: they came back on every twelfth flag. They are strewn by the shader now.
- Droppings in pure white with sharp edges: they read as torn paper.
- Torn paper as single shreds: they read as clouds. A sheet has straight edges and keeps its print.
- Things placed at the walls of the map data: some walls are drawn elsewhere. `Walls.stands` asks where a wall really is.
- A person reaching towards the kerb at every yellow meter: at half of them no van stood. Now only where one does.
- One plain upright box for the far shape: it came through things that lean or taper. `Clutter.plain` leans and tapers with them.
