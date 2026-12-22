# SoMa street life: 2nd-4th St, Bryant-King St (compiled 2026-12-22)

Tags: [S] web source opened, [D] City/OSM dataset in this folder, [A] assumption or general knowledge, not checked.
All hex values are [A] approximations unless the line says otherwise. No source gave paint codes.
Frame: SCHEMA.md metres. In `out_streets.json`, `lanes` run left to right looking along `facing` (+x for x streets, -z for z streets), i.e. from low to high z or x. `span_m` is the stretch along the axis, `kerb_pos_m` the two kerb positions.
Kerb widths are measured from the City kerb layer. Lane COUNTS come from OSM, signs and meters. Lane WIDTHS are arithmetic: parking 2.4 m, bike 1.8 m, buffer 0.9 m [A], and the rest shared equally.

## Streets
- 2nd: one-way raised cycletrack each side, Bryant to Townsend (bike.json: Class IV, raised=YES) [D]. South of Townsend: painted lane northbound, sharrow southbound [D].
  - SF Public Works lists one-way cycle tracks both ways, sidewalks widened Harrison-Townsend, boarding islands with planted medians, pedestrian lighting, granite tree-well pavers Brannan-Harrison [S] https://sfpublicworks.org/node/34974
  - 2013 design article: green lanes a half-step up toward kerb height, sloped buffer, 15 ft sidewalks, 8 ft islands, one side loses parking [S] https://sf.streetsblog.org/2013/05/28/details-on-2nd-street-protected-bike-lanes-ped-upgrades-come-into-focus . This is the design stage, not proof of the built widths.
  - Raised crosswalks at all alley crossings, utility wires undergrounded [S] https://mail.sfpublicworks.org/sites/default/files/Second%20Street_Construction%20Fact%20Sheet%20FINAL.pdf ; striping finished 2021 [S] https://sfcta.org/blogs/celebrating-completion-second-street-improvements-project
  - Parking alternates sides. OSM tags it on both sides Bryant-Townsend, but the bike layer and active meters show one side at a time; the JSON follows those two.
- Townsend: painted Class II lanes both ways between 2nd and 4th; the protected (Class IV) section starts WEST of 4th [D]. The SFMTA project covered 3rd-8th [S] https://sfmta.com/Townsend
- Brannan: painted Class II lanes both ways, 2019, centre two-way left-turn lane [D].
- 3rd, Townsend to King: two-way protected bikeway on the +x side [D]; quick-build finished March 2024 [S] https://www.sfmta.com/projects/3rd-street-quick-build-project
- Bus lanes: 3rd (one lane in from the kerb lane, buses and taxis, all times) and Townsend eastbound centre lane, about Lusk to 3rd (signs 2023) [D]. Red paint #A63A2E [A]. No bus lane found on Bryant or 4th in the data.
- Green bike paint #3F8F4F [A], asphalt #4A4B4D, worn asphalt #5C5D5E, concrete #B4B0A7, white line #E8E8E2, yellow line #D9A928 [A].
- Speed: 25 mph on Bryant/Brannan/Townsend/3rd, 20 on 4th, 30 on King [D speed.json]; 15 mph signs on Taber, Welsh, Freelon, Zoe [D signs.json]. 2nd has no posted value in the data; 25 used [A].

## Rail
- T Third runs in the middle of 4th from the portal just north of Bryant (z<-280), over King, south to 4th & King. Tracks at x -279/-276 north, -282/-275 around the 4th & Brannan platform and south of it [D OSM].
- 4th & Brannan: island platform x -281.0..-276.6, z -142.3..-92.9, 2'10" (0.86 m) high, concrete, shelter, bench, real-time board [D].
- T stop at 4th & King: island platform x -280.6..-275.6, z 278.0..322.9, south of King, same height [D].
- King tracks: about z 245 and 252, 1435 mm gauge, 600 V overhead wire, median [D].
- King platforms [D]: 2nd & King island x 145.3..242.4, z 248.1..252.8, shelters. Low side platforms without shelter x 91..121, z 255.9..259.9 and x 89..115, z 241.3..245.7, with small raised blocks at x 86..90. West of 4th: x -330..-301, z 241.1..243.6 and z 254.3..257.0.
- Services in OSM: N Judah on King; T on 4th only (not on King); S Shuttle also mapped to Caltrain. No E Embarcadero route is mapped, though old "MUNI (E)" signs remain on King and 2nd. The T no longer passes 2nd & King.
- Route colours in OSM (these hexes are data): N #004988, T #D40843, S #FFCC00.
- N runs every 9 min at peak from 29 Aug 2026 [S] https://www.sfmta.com/ja/node/45716

## Muni vehicles
- All non-historic buses and rail cars are silver with red striping [S] https://www.sfmta.com/blog/muni-color-schemes-through-years . Suggested silver #B9BDC1, red #C8102E, window band #1E2226 [A].
- Light rail (Siemens S200) about 22.9 m x 2.65 m x 3.5 m, one articulation, two-car trains common [A].
- Buses: 40 ft (12.2 m) and 60 ft articulated (18.3 m), 2.6 m wide; roof trolley poles on trolleybuses [A].
- Routes mapped here [D OSM]: 30 and 45 (down 4th, along Townsend, up 3rd), 15 (3rd/4th), 8, 8AX, 8BX (Bryant to 3rd), 91 Owl, N Owl/N Bus, T Bus. Also SamTrans EPX and FCX on Bryant/3rd, Mission Bay shuttles, Flixbus.
- 45 is a trolleybus and so is the 30 in the evening; the daytime 30 is mapped as a plain bus. Overhead trolley wire is on 3rd (north of Townsend), Townsend and 2nd (north of Townsend); 4th has none south of Bryant, so buses run off-wire there [D].
- No current route is mapped on 2nd between Bryant and King, although islands and trolley wire exist there. Do not run a 10 or 12 on it without checking.
- Stops [D muni.json]: 4th & Townsend (-286,121) and (-288,153); Townsend & 4th (-241,139); Townsend & Lusk (-149,137) and (-130,137); 3rd & Brannan bus bulb (6,71).

## Signals and streetlights
- 16 full signals [D signals.json], all with pedestrian signals: 2nd at Bryant, South Park, Brannan, Townsend, King; 3rd at Bryant, Brannan, Townsend, King; 4th at Bryant, Brannan, Townsend, King; Townsend at Lusk; and two King mid-block crossings (x~-136 and x~148). Two extra points are message signs: 3rd & King (-14,237) and King (89,236).
- Poles: round tapered metal, 22, 25 or 28.5-30 ft (6.7/7.6/8.7-9.1 m); pedestrian lights 16 ft (4.9 m); LED cobra heads, 3000 K (#FFD9A8 glow [A]). The finish "should match the area", with no single standard colour [S] https://sfpuc.gov/sites/default/files/documents/StreetlightGuidlines_25JAN2021.pdf
- 85 lamps are mapped here, mostly bent-mast arms [D]. Not every lamp is mapped.
- Colours [A]: galvanised pole #8E9396, signal head #1F2A24 or yellow #D8A21B, cobra head #A9ADAF. SF signal colour not confirmed.

## Crosswalks
- All 27 logged crosswalk locations here are continental (thick white bars) [D xwalk.json], including 2nd, 3rd and 4th at the cross streets and many alley mouths. Bars 0.6 m wide with 0.6 m gaps, 3-4.5 m deep [A]. Kerb ramp pads: yellow domes #E0B020 [A].

## Fire hydrants
- Low-pressure: slim, white, some with a ball on top. High-pressure: thick, with a coloured top for the source: blue Jones St tank, red Ashbury tank, black Twin Peaks. Green top near cisterns [S] https://www.foundsf.org/Why_Are_San_Francisco_Fire_Hydrants_Different_Colors%3F
- 57 hydrants are mapped here [D OSM]. Top colour in this area not confirmed. White #ECEBE6, blue #1F5FA8, red #B3261E, black #1C1C1C [A]. Height about 0.8 m [A].

## Bins, racks, meters
- 28 waste baskets and 26 benches mapped [D]. Bin design and colour NOT confirmed (no source opened). Placeholder: dark green #2F4A3A cylinder/box, 1.1 m high [A].
- 51 City bike-rack records, 84 racks [D racks.json, partly 2020 data]. Inverted-U steel, 0.9 m high, #8A8F92 [A].
- 616 meter records flagged M, P or T [D meters.json, 12 Dec 2026; read as metered, pay station, temporarily off, and U (not counted) as removed, flag meanings [A]]: 431 single-space IPS M5, 120 MacKay Tango, 35 MacKay Elite, 30 MacKay mkBeacon. 64 are pay stations.
- Cap colours in that file: grey 443, black 73 (motorcycle), yellow 65 (commercial loading), green 24 (short-term), red 11 (truck loading). Colour names are data; the meanings are [A].
- Look [A]: 1.4 m grey post #7D8285, dark domed head, coloured cap: yellow #F2C230, green #3E9B4F, red #C4312B, black #222222, grey #9A9DA0.

## Scooters and bikes
- LIME IS NOW THE ONLY RENTAL SCOOTER COMPANY IN SF. Spin removed its California fleet after being bought by Bolt Mobility (article 2 Dec 2026). Lime may run up to 3,250 scooters [S] https://abc7news.com/post/spin-ceases-scooter-bike-operations-california/20109328/ . Leave Spin out.
- Lime Gen4: swept-back handlebars, dual hand brakes, larger front wheel, fat pneumatic tyres, two-legged kickstand, low deck, swappable battery, reflectors on deck, stem and rear fender [S] https://www.li.me/en-at/blog/limes-gen4-e-scooter-rolls-into-cities-worldwide
- Lime colours and size [A]: white stem/body #F2F4F1, lime green #00DD00 accents, black deck and tyres #1B1B1B; 1.2 m long, 1.2 m high, 0.55 m wide. Whether Lime runs Gen4 in SF was not confirmed.
- Placing Limes beside racks on 2nd, Townsend, King and South Park is [A]; there is no live location data.
- Bay Wheels docks [D OSM]: Bryant & 2nd (298,-249) 24 docks; South Park east (246,-166) 29; 4th near King (-290,217) 12. OSM notes another on King by 4th.
- Bay Wheels look [A]: grey/blue pedal bikes, white or silver e-bikes with dark battery; dock posts dark grey. Not confirmed.

## Robotaxis
- Waymo: over 1,000 in the Bay Area, mostly WHITE Jaguar I-Pace SUVs, plus newer BABY-BLUE Ojai vans: bigger, minivan shape, sliding side doors, four seats [S] https://sfstandard.com/2026/08/30/waymo-ojai-blue-vans-here/ . White #F4F5F5, baby blue #A9CBE6 [A].
- Zoox: "toaster-shaped" vans, testing in SF for almost two years. Tesla Robotaxis: gold-brown, with a human driver [S, same article]. As of 30 Aug 2026 neither ran a driverless commercial service in SF.
- Sizes [A]: I-Pace 4.68 x 1.90 x 1.57 m plus a black roof dome; Ojai about 4.7 x 2.0 x 1.9 m; Zoox 3.6 x 1.9 x 1.9 m, dark green/black, four corner wheels, no front or back.

## I-80 viaduct north of Bryant
- Decks lie at about z -332 to -376, about 75-120 m north of Bryant's centreline, several carriageways of 3-4 lanes, 50 mph [D OSM].
- Clearance posted where 4th passes under: 13'10" (4.22 m) main roadway, 12'6" (3.81 m) on the +x roadway [D OSM].
- Off-ramp of 4 lanes lands at 4th & Bryant from the north-west (x -321,z -288 to x -284,z -256) [D].
- NOT confirmed: deck height above ground, column shape and spacing. Placeholder: deck underside 6-10 m, grey concrete #9C9A94, round or rectangular columns 1.5 m wide, 20-25 m spacing [A].

## Street trees (544 City records in the box) [D trees.json]
| Count | Species | Look [A] |
|---|---|---|
| 94 | London plane (71 of them on King) | 10-15 m, mottled cream/olive bark #B9B49A, big maple-like leaves #6E8B3D; mostly bare or brown in late December |
| 78 | Brisbane box | 8-12 m upright oval, evergreen, glossy #3F6B35, reddish-tan trunk |
| 63 | Indian laurel fig 'Green Gem' | 6-9 m dense round evergreen crown #2F5A2B, smooth grey trunk |
| 33 | Cherry plum | 4-6 m, purple leaves #5A2A3A in season, bare in December |
| 31 | Glossy privet (26 in South Park) | 6-9 m evergreen, dark green |
| 22 / 21 / 20 | Southern magnolia / olive / ornamental pear | big glossy leaves / grey-green #8A9A7B / narrow crown |
Others: Zelkova 15 (Townsend), Ginkgo 15 (9 on Clarence Pl), Kwanzan cherry 12 (8 on Jack London Al), Mexican fan palms on King.

## People on a weekday (types only, all [A]; no source opened)
- Commuters walking to and from Caltrain at 4th & King, mornings and evenings: backpack, dark puffer or fleece vest, jeans or chinos, white trainers, earbuds, badge on lanyard.
- Office workers at lunch around South Park and 2nd: coffee cup, hoodie, light jacket.
- Cyclists in helmets on 2nd and Townsend; Lime riders, usually without helmets.
- Dog walkers, parents with prams near South Park and King St flats.
- Delivery riders with square insulated bags, van drivers, building workers in hi-vis yellow #D7E34A.
- On Giants home dates (spring to autumn only): crowds in orange #FD5A1E and black on King and 3rd.
- December: about 8-14 C, layers and light raincoats.

## Not opened or not confirmed
Bin design, signal pole colour, Bay Wheels colours, viaduct height and columns, pedestrian clothing, red paint on bus lanes, built widths on 2nd. The web budget (25 calls) was used up.
