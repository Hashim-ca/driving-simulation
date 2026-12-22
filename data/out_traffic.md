# What drives and parks in SoMa on a weekday afternoon (compiled 2026-12-22)

Tags: [S] web source opened, [D] City/OSM data in this folder, [A] assumption or judgement, not measured. No source gave a counted vehicle mix for SoMa streets, so every percentage in "Mix used" is [A], steered by the facts above it.

## Facts
- EVs: 20.7% of vehicle-owning households in the San Francisco metro area had one in 2025 (California 15.0%, US 6.0%) [S] https://www.axios.com/local/san-francisco/2026/11/17/bay-area-san-francisco-electric-vehicle-ownership-rate-2025
- Hybrids: 22.1% of new registrations in California in the first half of 2026. The same page gives EVs as 17.8% in one place and figures that work out to 15.9% in another [S] https://gcn.com/hybrids-claim-record-california-new-vehicle/20107/
- Colours, new retail registrations in California, 2023: white 27, grey 26, black 18, silver 8, dark blue 6% [S] https://stacker.com/stories/california/most-popular-car-colors-california . Four in five cars are white, grey, black or silver.
- Robotaxis: one operator had about 15% of rideshare spending in San Francisco and Los Angeles together in June 2026, and about 4,000 cars nationally in September, 80% in California and Texas [S] https://research.contrary.com/cutting-edges/2026/robotaxis-reached-commercial-scale-expanding-fast . Over 1,000 in the Bay Area [out_streetlife.md]. No San Francisco count found.
- Stand-up scooters: two permits of up to 3,250 each; one operator stopped on 1 December 2026, so one fleet is left [S] https://www.sfmta.com/projects/powered-scooter-share-permit-and-pilot-program . The page says badly parked scooters are cited; it does not state a lock-to rule.
- Bike share: over 4 million trips in 2026 with three months to go, 364 stations, commute-hour cycling up 52% in 2025 over 2024 [S] https://www.sfmta.com/press-releases/press-release-san-francisco-riders-take-4-million-lyft-bike-trips-2026-topping-last-years-record-months-spare . The page gives no e-bike share of the fleet.
- Loading: the City says goods loading is needed far more Downtown and on commercial streets than in homes areas, and that trucks, taxis and drop-offs double-park when there is no room [S] https://www.sfmta.com/node/21317
- A model study of San Francisco takes 22 minutes per truck stop, 1 minute per ride-hail stop, and assumes trucks double-park every time; these are inputs of the model, not counts [S] https://www.escholarship.org/uc/item/3jn371hw.pdf (read in part)
- Meters inside the map: 81 yellow (commercial loading), 11 red (truck loading), 93 black (motorcycle), 29 green, 862 grey [D meters.json; meanings of the colours A].
- Food truck permits: none marked approved or issued inside the map [D foodtrucks.json]. The three trucks in the game stand at assumed spots.

## Mix used (sim.js)
- Moving, %: crossover 20, SUV 15, sedan 14, hatchback 10, robotaxi 9, robotaxi van 4, small shuttle 2, pickup 5, boxy 4, van 5, parcel step van 3, box truck 2, garbage truck 1, coach 1, parking cart 1, motorcycle 2, moped 2. City buses are added on 3rd St as before. No taxis in taxi yellow.
- At the kerb, %: crossover 27, sedan 21, SUV 20, hatchback 15, pickup 6, van 5, boxy 5, robotaxi van 1.
- Bike lanes, %: own bicycles 42, share e-bikes 32, stand-up scooters 19, cargo bikes 7; about one rider for every three motor vehicles.
- Trucks at the kerb stand at yellow and red meters; box trucks and step vans take turns at the red ones. Motorcycles and mopeds stand nose out at the black meters, about 7 in 10 spaces tried.
- Not modelled: double-parked trucks (traffic here cannot overtake, one would block the street), ambulances, fire engines, dockless bikes left loose.

## Bike lanes ridden
Centre lines come from the paint survey in ground.js: 2nd both ways (southbound ends at Townsend), Brannan both ways (eastbound to about x 360), Townsend both ways between 4th and 2nd and on to the west, Embarcadero both ways.
