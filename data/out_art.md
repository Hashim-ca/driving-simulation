# Murals, sculptures and things at the kerb (compiled 2026-12-22)

What `src/art.js` is based on. [S] source opened, [D] city data or OpenStreetMap, [A] assumption. The subjects painted in the game are ours; from the real works only wall, size, main colours and mood were taken down.

## Painted walls found
Positions in the game's frame, metres. "Photo" is Panoramax, sequence of 17 July 2026 along Brannan (x -396 to -13) and 3rd (z -352 to -68); its positions are about 11 m too far east.

| Wall | Size | What is there | Sources | In the game |
|---|---|---|---|---|
| 466 Brannan and 41 Freelon, side towards the parking lot (x -196, z -74 to -124) | 49 m, 5.7 to 6 m high | one painting end to end: pale aqua, white, black outline, dense and curling | photo; StreetSmArts list 2011/12 and 2013/14 (data.sf.gov wg8w-68vc) [D]; OSM ways 1176297578, 779427854, 1176619837 [D] | "What lived here before the fill": eelgrass, rays, herring, an egret |
| 466 Brannan, street front | 7.7 x 6 m | black, grey, teal, white, a little lime, round a steel window and a shop door | photo; OSM way 1176619836 [D] | a pelican |
| 466 Brannan, side above the post office | about 2.5 m of wall over the lower roof | a grey figure near the front corner | photo | not made: our heights leave under a metre of this wall |
| 450 Brannan, side above the post office (x -174.6) | 24 x 3.6 m | blue and black, long rays, a head in close-up | photo; OSM way 1176619835 [D] | a welder at a ship's hull |
| 426 Brannan (Brickhouse), side towards the lot (x -89.5) | 10 to 12 m of 22 m, about 5.5 m high | pale pink and aqua figures on black | photo | an octopus with tools, camellias |
| 521 3rd, wall on Taber Place (z -212.5, x 11.4 to 22) | 10.6 x 4 m | blue and turquoise on beige | found by "middle" in its photos | two sea lions and a sun |
| 510-516 Brannan, shutters (x -337 to -321) | 16 x 2.8 m | roller shutters covered in throw-ups; building boarded and for sale | photo | shutters with words of ours |
| 580 4th, recess by the door | about 4 x 3 m | white line drawing on black, signed 2019 | https://missionlocal.org/2025/08/sf-photos-port-of-san-francisco/ (21 Aug 2025) [S]; the photo gives "Fourth and Brannan" and shows the company's name, which is registered at 580 4th; which bay is [A] | pipes, a cat, a plant |

Looked for and not found: any other mural on the main streets. Photos of July 2026 cover only Brannan west of 3rd and 3rd north of Brannan; KartaView pictures of 2nd, Townsend, King, Bryant and 4th are from 2016 to 2019 and show none. The city's art lists and OpenStreetMap have none there either. So 2nd Street, Townsend, King, South Park and the alleys are "none known", not "none".

The four murals that used to be drawn on assumed walls (505 Brannan, Local Tap's yard, another wall near Taber Place, Lusk) were taken out: no source has them, and at two of them the photos show bare walls.

## Sculptures
- Brannan Street Wharf, south end of the lawn: a steel sculpture 18 ft high and 45 ft long, chosen for autumn 2025 [S] https://www.sfport.com/media/11028/download and https://www.sfport.com/about/news/big-art-loop-portside-port-san-francisco-partners-big-art-loop ; still on the list of the Big Art Loop, https://www.bigartloop.org/map (copy of December 2026) [S]. Ours: three links of a chain, same size and metal.
- South Beach Harbor, behind the yacht club: a flat red pop-art piece on a steel plate since July 2026 [S] https://www.bigartloop.org/fnnch-lips . About 5 x 3.3 m, judged from a picture [A]. Ours: a crab.
- Already in the game: the pole piece at the 4th and Brannan platform, the two at 4th and King, Sea Change, the tidal columns, the ballpark's statues. In the city's list but not drawn: history signs along the Embarcadero, 1995.

## City data used (data.sf.gov, fetched 22 December 2026)
| Set | What | In the game |
|---|---|---|
| 5buk-jp7b Trash Can Locations | 56 cans in the area, 43 "Renaissance / metal", 13 concrete; the corner names are read with "north" towards Market Street [A] | the ones street.js did not have |
| hn4j-6fx5 Bicycle Parking Racks | 98 sidewalk addresses, 190 racks | up to 5 at each address, half of them round hoops as in the photos |
| b6tj-gt35 Street-Use Permits | 22 small phone antennas in force | cans and boxes on the nearest pole |
| b6tj-gt35, permit 25EXC-04464 | sewer replacement until 25 December 2026: Bryant from 3rd to Ritch, Federal, Delancey | steel plates and barriers; the exact spots are [A] |
| vw6y-z8j6 311 cases, graffiti, June to December 2026 | 665 reports, 162 on poles, 74 on signal boxes, 108 on commercial buildings | cabinets with tags at the reported spots; tags and painted-over patches on windowless side walls near reported buildings |
| jczu-j2ku Parklet Permits | none in the area | the two terraces in the kerb lane seen in photos stay with the shops' owners |
| dpch-7nr4 Tables and chairs | 21st Amendment, Underdogs Cantina, Lucky Strike, Subway (177 Townsend), The Yard Gym | for the shops' owners |
| xu5w-5kgd Surface Mounted Facilities | 10 permits, all placed only to the block | not used |

The game's solar bins (3 of 5 in `street.js`) do not match: the city's list has only metal and concrete cans here.
A permit for a stall with hats and shirts on 2nd between Townsend and King runs until November 2027; not drawn, as a stall needs a seller.
