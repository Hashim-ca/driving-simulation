# Roads that have been lived on

What wear lies in the roadway of the game, where, how often, and why there. Built in `src/ground.js` (what lies where, and how it looks), felt through `src/road.js` and `src/car.js`, heard in `src/audio.js`, checked by `tests/potholes.js`.

## Where it comes from
- **How bad each block is**: the city's own pavement scores and paving years (DataSF "Pavement Condition Index", read 24 December 2026), in the table `BLOCKS`. 100 is new, under 50 poor. Bryant 63, Federal 57, Lusk and Clyde 58, Bluxome 61, Ritch south of Brannan 62; Townsend from 2nd to 3rd 100, South Park 93, Brannan 84 to 95. `worn()` turns the score into 0 (like new) to 1 (broken up). Alleys paved before 2016 get .18 more: rubbish trucks turn in them and the asphalt is thin [assumed].
- **How the surfaces look**: `data/out_real_ground.md`, from street panoramas of July 2026: repairs with straight hard edges, thin cracks along the seams and across the lane, no large loops, differences of grey that end in a line.
- **Kinds of damage**: the usual names of the road trade (cracks in the wheel tracks, patches, potholes, joints), as in the FHWA "Distress Identification Manual". This round's web search gave titles only, not the texts, so sizes and shares below are from general knowledge and are [assumed].
- **The sewer works** on Bryant and Federal: excavation permit, see `src/art.js`.

- **How pale**: asphalt gives back .086 of the light when new and at most .145 when old (`bleach`, `tone`). Paler than that, King Street against the sun looked like concrete. Paver strips differ from their neighbours and run into each other over about 25 cm. The spread of brightness inside 8 x 8 pixels was 2 to 4 before and is 3 to 5 now; in photos of these streets it is 3 to 8.
- **Embarcadero trackway**: dark oval stones set apart in grey sandy mortar, as in the photo of the station at Brannan.

## What, where, how often
| What | Where | How often |
|---|---|---|
| Trench: straight strip .55 to 1.05 m wide, 6 m a piece | along the block, 1.6 m or more from the kerb | none under .08 worn; one on most blocks; two on the worst |
| Side cut from the trench to a house | to one kerb, .55 to .9 m wide | every 12 to 30 m of trench |
| Patch with sawn edges, darker or paler than the street | in the lane | every 3 m of lane a throw of the dice, about one in five on Bryant; now and then a whole lane, 4 to 12 m |
| Patch shovelled in by hand, ragged, a little proud | in the lane | one patch in four, more on bad blocks |
| Square or ring of other asphalt round a cover | big covers and valve boxes | a third to four fifths |
| Net of cracks | both wheel tracks | grows with the wear; none on new streets |
| One long crack with two branches, open or run full of tar | along the lane, never in a junction | one lane has tar, the next open cracks |
| Seam between two paver strips, some run full of tar | along the strips and, on worn blocks, across | tar is about 1.5 to 5 cm wide, uneven, with gaps, dark grey and not black, worn thin in the wheel tracks |
| Pothole, 25 to 80 cm, 6 to 11 cm deep | most where water gets in (end of a patch or trench), the rest in the wheel tracks. Not on crossings, not under parked cars, not on King Street by the ballpark | about 75 on the map, a third of them on Bryant, most others in alleys |
| The ten worst holes, 1.1 to 1.4 m wide, with loose stones and a smaller one beside each; two have a sprayed ring | Bryant (5), Lusk, Ritch, Stanford, Federal, Bluxome; the list is in `ground.js` [places assumed] | 10 |
| Ghost of an older line a foot beside the new one | white lines on worn blocks, never where red or green lies | three lines in five |
| Corners of a box in spray paint: the next hole to be dug | beside older repairs | one repair in twenty |
| Rubber where somebody braked hard; two sets of circles | before stop lines; 4th and Bryant, Delancey and Bryant | two stops in five |
| Water in the gutter | uphill of a drain, 6 to 20 m | one drain in four |
| Slab broken across | concrete lanes and bus pads | two slabs in five |
| Oil | under the front of parked cars, in the middle of the lane, darkest before the stop line | two parked cars in three |
| Dark line beside the rails | 3rd, 4th, King, the Embarcadero | everywhere |
| Coloured lanes worn in the wheel tracks | red and green lanes wider than 2.4 m | everywhere, uneven |
| Water standing | by the storm drains | one drain in four |
| Steel plates in a bed of cold asphalt | sewer works on Bryant and Federal, three other places | 13 |

A hole is one of three kinds: no cracks round it, cracks on one side, cracks all round. The deep part lies to one side, a step of the top layer remains. A few hold water; in one of four the bricks of the first paving show [assumed]. The edge is torn, dirt and loose stones lie round it, and the walls get sun or shade from the game's own sun.

## How it is drawn
Nothing lies on top of the road. The road itself is cut along the outline of each repair, and its corners say what it is; the shader does the rest, only inside these pieces. So there is nothing to flicker, no new mesh and no new material.
A pothole has real depth to the eye: the shader follows the look down to the bottom, and from there towards the sun, so the far wall shows, the near one hides and the shadow lies right. From about 40 pixels a metre down it melts into its mean colour, so that it does not glitter in the distance.
One picture is new, `crackTex` (512 x 512, drawn in the worker): the net of cracks.

## How it feels
`Road.hole` gives the wheel the hole's shape as a tyre of 34 cm sees it. At 25 mph the body moves with under half a g for a moment, the car keeps its line; numbers from `node tests/potholes.js`. Traffic near the player rocks over the holes too (`bounce` in `sim.js`).

## After a collision
What falls, flies, runs out, smokes and is heard when a car breaks. Built in `src/debris.js` (small pieces, and what goes on afterwards), `src/smoke.js` (sparks, dust, steam, water, oil and scratches, in the draws that were there for smoke and rubber) and `src/audio.js`; the laws of breaking are in `src/damage.js`. Checked by `tests/debris.js`. The rules are the judge's table of a real collision; nothing here was measured on real wrecks [assumed].

| What | When | How much, where to |
|---|---|---|
| Dry dirt from arches and sills | any blow over about 1.5 kJ | up to 95 clods, straight down where the cars met |
| Flakes of paint, one in six pale primer | from a light knock on | 1 at 5 mph, up to 45; light, so the air stops them soon |
| Splinters of bumper, black, some painted | blows on an end from 9 kJ (about 8 mph) | 5 to 32, one in three of them 10 to 30 cm long |
| Lamp | when `damage.js` breaks it | 20 clear, red or amber shards of 3 to 12 cm, 7 bits of housing and mirror |
| Side window | in one instant | 260 crumbs of 5 to 12 mm, in a heap under the window |
| Rear window | in one instant | 240 crumbs off the end of the boot lid; the rest is on the seats |
| Windscreen | cracks, stays in | a pinch of glass dust |
| Tyre | cut, then run flat | dust and 5 bits of rubber; later strip after strip until the rim is bare |

All pieces keep the speed the car had, less a little, so half of them lie within 1.5 m after 15 mph, 3.5 m after 30 and 6 m after 45; one in ten flies farther than 4, 13 and 24 m. They fall, bounce, slide with the friction of their material and come to lie flat; walls hold them back, wheels scatter them. A thousand at most: then the oldest far away make room.

**What rubs on the road** is read off the wreck in every picture, not told by events: a bare rim and a hanging exhaust throw sparks and leave a pale line; the end of a plastic bumper leaves a wider dull one and never sparks. The line gets the light of its place, so it does not glow in the shade.

**What runs out**: a gush at the blow, drops along the way (closer together the slower the car goes), a pool where it stands that spreads ever more slowly, downhill, with the road showing through. Coolant comes from the struck front corner, thin and greenish; oil from the rear, where the engine is, dark and slow. White steam rises from the front corner while there is water; thin grey smoke from the tail only when the engine is overheated or dry. No fire, no black smoke.

**What is heard**, all of it made in the browser: a thump with a crunch by energy, for a second bits that fall, the burst and trickle of hardened glass, the bang of a tyre, a flat that slaps once a turn, the rim grinding, a bumper dragging, loose parts that rattle over bumps, an engine that misses, knocks and hisses, wind through a missing window.

**Cost**: 15 KB packed, one more draw while anything lies about (at most 12,000 triangles); in `tests/debris.js` a step takes about .3 ms with a thousand pieces in the air and under .01 ms once they lie (node on the test machine, not a phone).
