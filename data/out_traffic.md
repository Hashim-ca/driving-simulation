# What drives and parks in SoMa on a weekday afternoon (compiled 2026-12-22)

Tags: [S] web source opened, [D] City/OSM data in this folder, [A] assumption or judgement, not measured. No source gave a counted vehicle mix for SoMa streets, so every percentage in "Mix used" is [A], steered by the facts above it.

## Facts
- EVs: 20.7% of vehicle-owning households in the San Francisco metro area had one in 2025 (California 15.0%, US 6.0%) [S] https://www.axios.com/local/san-francisco/2026/11/17/bay-area-san-francisco-electric-vehicle-ownership-rate-2025
- Hybrids: 22.1% of new registrations in California in the first half of 2026. The same page gives EVs as 17.8% in one place and figures that work out to 15.9% in another [S] https://gcn.com/hybrids-claim-record-california-new-vehicle/20107/
- Colours, new retail registrations in California, 2023: white 27, grey 26, black 18, silver 8, dark blue 6% [S] https://stacker.com/stories/california/most-popular-car-colors-california . Four in five cars are white, grey, black or silver.
- Robotaxis: one operator had about 15% of rideshare spending in San Francisco and Los Angeles together in June 2026, and about 4,000 cars nationally in September, 80% in California and Texas [S] https://research.contrary.com/cutting-edges/2026/robotaxis-reached-commercial-scale-expanding-fast . Over 1,000 in the Bay Area [out_streetlife.md]. No San Francisco count found.
- Stand-up scooters: permits for two companies, up to 3,250 each, to 30 June 2027; one of them, whose scooters were orange, suspended service on 1 December 2026, so one fleet is left [S] https://www.sfmta.com/projects/powered-scooter-share-permit-and-pilot-program and https://scootradar.com/guides/e-scooters-san-francisco . The game shows yellow and orange ones all the same, a choice.
- Where they may stand: locked to a rack, inside its footprint; without a rack to a sign or meter pole; without a pole upright in the strip by the kerb. Not near corners or ramps, not on sidewalks under 9 ft, not in the street except in corrals [S] https://www.sfmta.com/reports/mobility-device-parking-guidelines-summary
- Corrals: racks in the street against the kerb, in red zones by an intersection; the first named one is at 16th & Sanchez, 2019 [S] https://www.sfmta.com/blog/bike-rack-effort-ramps-tandem-safety . No list for SoMa found, no source for paint and posts.
- Seated share scooters: up to 500 of the fleet left [S, scootradar]. No permit or count for share mopeds in 2026 found; the mopeds at the black meters are [A].
- Photos: none could be opened large enough to measure from; the look of racks and rows is [A].
- Bike share: over 4 million trips in 2026 with three months to go, 364 stations, commute-hour cycling up 52% in 2025 over 2024 [S] https://www.sfmta.com/press-releases/press-release-san-francisco-riders-take-4-million-lyft-bike-trips-2026-topping-last-years-record-months-spare . The page gives no e-bike share of the fleet.
- Loading: the City says goods loading is needed far more Downtown and on commercial streets than in homes areas, and that trucks, taxis and drop-offs double-park when there is no room [S] https://www.sfmta.com/node/21317
- A model study of San Francisco takes 22 minutes per truck stop, 1 minute per ride-hail stop, and assumes trucks double-park every time; these are inputs of the model, not counts [S] https://www.escholarship.org/uc/item/3jn371hw.pdf (read in part)
- Meters inside the map: 81 yellow (commercial loading), 11 red (truck loading), 93 black (motorcycle), 29 green, 862 grey [D meters.json; meanings of the colours A].
- Food truck permits: none marked approved or issued inside the map [D foodtrucks.json]. The three trucks in the game stand at assumed spots.

## Mix used (sim.js)
- A choice, not a count, steered by the facts above.
- Moving, % (31 December 2026): robotaxi 6, robotaxi van 2, small shuttle 1, crossover 16, sedan 15, SUV 9, hatchback 6, van 5, pickup 4, boxy 2, parcel step van 3, box truck 2, garbage truck 1, coach 1, electric moped 1; from 1985 to 2012: SUV 8, sedan 8, hatchback 5, pickup 2, van 2, estate 1. Driverless together 9 [A]: before, 36 in a hundred of the draw and a third of those seen were driverless, far more than a fleet of some 1,000 in the whole Bay Area can put on these few streets; 9 is still several times its share of the city, because they gather here. City buses are added on 3rd, 4th and Bryant as before. No taxis in taxi yellow. How it is counted: `node tests/flow.js`.
- At the kerb, %: electric crossover 36, electric sedan 28, SUV 12, hatchback 8, pickup 4, van 4, boxy 4, robotaxi 2, robotaxi van 2.
- Bike lanes, %: own bicycles 38, share e-bikes 28, stand-up scooters 28 (3 in 7 riders with a helmet), cargo bikes 6; about one rider for every three motor vehicles.
- Trucks at the kerb stand at yellow and red meters; box trucks and step vans take turns at the red ones. Electric mopeds stand nose out at the black meters, about 7 in 10 spaces tried.
- Scooters stand in rows of 1 to 5 beside every second City rack, in rows of 3 to 6 set back from the corners of the grid, and in seven corrals (spots [A], checked against lanes, bike lanes, crosswalks and parked cars). Six in ten rows are yellow, the rest orange; one scooter in six stands askew.
- Driverless cars [A]: hold 99% of the limit, keep 2.6 m and 1.7 s behind others, stop 2 m before the line, wait for people who only stand at a crossing without a signal (7 s at most), pull in at 86 clear kerb stretches with hazard lights for 9 to 14 s. All shapes, names and markings are our own.
- Not modelled: ambulances, fire engines, dockless bikes left loose.

## Bike lanes ridden
Centre lines come from the paint survey in ground.js: 2nd both ways (southbound ends at Townsend), Brannan both ways (eastbound to about x 360), Townsend both ways between 4th and 2nd and on to the west, Embarcadero both ways.

## Where they drive to
- Each car has a way out of the map as its goal and keeps to it: `Route.fields` (route.js) works out once how many seconds every lane is from every way out, and at each junction the driver takes the turn with the least; he changes into the lane it needs 95 to 195 m ahead of the line. Whoever misses his lane takes another goal that lies ahead rather than drive round the block.
- People: a second to three after the walk sign before they step off (the design manuals reckon with about 3 s, studies measured means near 2 s; the spread here is [A], no source was opened for it). Three in ten cross against the light where nothing that drives can be there two seconds after they are over; about one crossing in forty is one of these [A].
- Weights [A], judged from the size of the streets, no counts: Bay Bridge ramp at Sterling 20, King west to I-280 past the station 20, 3rd to downtown 19, King and the Embarcadero north 17, 2nd north 8, Brannan west 6, Townsend west 5, 4th south to Mission Bay 5.

## People far away
- The crowd reaches 81 m. Beyond that `Sim.far` keeps 34 (phone) or 48 people on the pavements up to 235 m, each a place and a pace, drawn as 70 triangles with the cars' plain material: 3 draws, under 1,000 triangles, no program more, 0.02 ms a step. Somebody of the crowd takes over on the spot from the one who is seen there.

## Double-parking
- Vans stop in the lane for 50 to 90 s, private cars (somebody gets in or out) for 14 to 30 s [A; a delivery really takes some 20 minutes, see above], hazard lights on. Only on Bryant, King and 3rd, in the outer lane, where a second lane leads the same way, beside a kerb or a parked row without a gap, never in the red lane; two at a time in the whole map. Some six an hour near the player. Who comes up behind stops 6.5 m short and goes round as soon as the next lane is free: held up 12 to 15 s on average.
