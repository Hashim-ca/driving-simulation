# Roads that have been lived on

What wear lies in the roadway of the game, where, how often, and why there. Built in `src/ground.js` (what lies where, and how it looks), felt through `src/road.js` and `src/car.js`, heard in `src/audio.js`, checked by `tests/potholes.js`.

## Where it comes from
- **How bad each block is**: the city's own pavement scores and paving years (DataSF "Pavement Condition Index", read 24 December 2026), in the table `BLOCKS`. 100 is new, under 50 poor. Bryant 63, Federal 57, Lusk and Clyde 58, Bluxome 61, Ritch south of Brannan 62; Townsend from 2nd to 3rd 100, South Park 93, Brannan 84 to 95. `worn()` turns the score into 0 (like new) to 1 (broken up). Alleys paved before 2016 get .18 more: rubbish trucks turn in them and the asphalt is thin [assumed].
- **How the surfaces look**: `data/out_real_ground.md`, from street panoramas of July 2026: repairs with straight hard edges, thin cracks along the seams and across the lane, no large loops, differences of grey that end in a line.
- **Kinds of damage**: the usual names of the road trade (cracks in the wheel tracks, patches, potholes, joints), as in the FHWA "Distress Identification Manual". This round's web search gave titles only, not the texts, so sizes and shares below are from general knowledge and are [assumed].
- **The sewer works** on Bryant and Federal: excavation permit, see `src/art.js`.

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

A hole is one of three kinds: no cracks round it, cracks on one side, cracks all round. The deep part lies to one side, a step of the top layer remains. A few hold water; in one of four the bricks of the first paving show [assumed].

## How it is drawn
Nothing lies on top of the road. The road itself is cut along the outline of each repair, and its corners say what it is; the shader does the rest, only inside these pieces. So there is nothing to flicker, no new mesh and no new material.
A pothole has real depth to the eye: the shader follows the look down to the bottom, and from there towards the sun, so the far wall shows, the near one hides and the shadow lies right. From about 40 pixels a metre down it melts into its mean colour, so that it does not glitter in the distance.
One picture is new, `crackTex` (512 x 512, drawn in the worker): the net of cracks.

## How it feels
`Road.hole` gives the wheel the hole's shape as a tyre of 34 cm sees it. At 25 mph the body moves with under half a g for a moment, the car keeps its line; numbers from `node tests/potholes.js`. Traffic near the player rocks over the holes too (`bounce` in `sim.js`).
