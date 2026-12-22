# Waterfront: Embarcadero, King/2nd to Bryant / Piers 26-32, and the bay (researched 2026-12-22)

Frame: game metres (x = NE toward/past 2nd St, z = SE toward King), from geo.py. Heights in metres. "NAVD88" = survey height datum.
Evidence tags: [S#] web source listed at the end. [OSM] local merged.osm. [LiDAR] local bldg.json (city footprints, NAVD88, survey appears to be 2010). [CURB] local curbs.json. [TREE] city tree list. [CALC] worked out here from those. **[ASSUMED]** = no source found, from general knowledge or a guess; check a photo if it matters.
ALL hex colours are approximate and [ASSUMED]. Sources only gave colour words where quoted. No photo was viewed or sampled.

## 1. Piers and harbor

### Layout
| Thing | Footprint corners or line (x,z) | Height | Notes |
|---|---|---|---|
| Pier 40 shed | (566,276) (664,359) (685,335) (587,251) | median 9.3, peak 11.1 [LiDAR]; OSM 9 | about 128 x 32 m. Spinnaker Sailing (582,294), City Kayak (664,327) [OSM] |
| Pier 38 | front (603,121) to (537,191), about 96 m; shed runs to (816,310)-(792,338) | median 10.8, peak 17.8 [LiDAR]; OSM 11 | |
| Brannan Street Wharf (park) | (642,86) (679,95) (691,106) (729,63) (835,-71) (829,-78) (758,-16) | deck | long triangle, between Pier 38 and Pier 30-32 [OSM] |
| Piers 30-32 deck | (839,-70) (862,-56) (1044,100) (1061,109) (1180,-30) (1179,-34) (992,-195) (982,-195) (881,-107) | open deck, no shed mapped | about 13 acres developable (5.3 ha) [S1] |
| Red's Java House | (982,-195) (987,-200) (992,-195) (998,-189) (1001,-184) (998,-180) (988,-188) | 1 storey [OSM] | about 22 x 7 m, on the inland NE corner of Pier 30 |
| Hi Dive bar | (1006,-230) (1020,-241) (1024,-235) (1010,-222) | not found | just S of Pier 28 [OSM] |
| Pier 28 shed | (1030,-244) (1049,-273) (1079,-254) (1218,-164) (1200,-135) | median 8.3, peak 11.2 [LiDAR]; OSM says 15. Prefer LiDAR | |
| Pier 26 shed | (1087,-331) (1117,-371) (1152,-355) (1312,-269) (1289,-225) | most common 14.4 [LiDAR]; OSM says 21 | the Bay Bridge crosses above this pier |
| Fishing pier | (290,499) to (430,623), 188 m | deck | public on foot [OSM] |
| South Beach Harbor building | (400,321) (410,330) (376,370) (366,361) | median 8.3, peak 9.4 [LiDAR] | 2 levels; yacht club upstairs [OSM] |

### Facades (National Register nomination [S2] unless tagged)
- **Pier 26 (1912-13):** stucco Mission Revival. Big central arch with two pairs of smaller arches beside it, curved Mission parapet (espadaña), red terracotta pent roofs. "Pier 26" is painted on the wall; the old raised metal letters are gone. Central roll-up door (1973). Shed about 229 x 49 m, nearly flat roof with a raised central monitor.
- **Pier 28 (1912-13):** reinforced concrete Mission Revival. Monumental central arch with ONE slightly smaller arch each side, espadaña, wooden pent roofs with Spanish tile, flagpole. No separate bulkhead building: the shed itself faces the street. Steel sash windows, wired glass. Substructure 46 m wide x 206 m deep.
- **Pier 36:** built 1909-10, described in the older nomination with a plywood-covered gabled extension. It is NOT a building in current OSM; Brannan Street Wharf and open water are mapped there. Do not model a Pier 36 shed.
- **Pier 38 (shed 1908-09, front 1934-36):** steel frame, stucco, Mission/Mediterranean Revival. Monumental central pavilion with arch, gabled roof with wood bargeboard, Spanish tile, flagpole. Arch filled with a roll-up metal door, a sheet-metal bar and steel sash window above it. Cast-iron "Pier 38" letters above the arch. Shed: steel frame, concrete walls and roof, monitor.
- **Pier 40 (1908-09):** same structural type as 36 and 38. Facade not confirmed.
- Hexes: stucco #e6dfcf, tile #a8523a, steel sash and doors #5c6a70, shed concrete #c9c4b8. Wall paint colour was not stated by any source.

### Red's Java House and the other Java House
- Red's trades "since 1955", has a casual patio facing the bay and a bar in the back patio [S3]. Open Mon-Fri 07:00-17:00, Sat-Sun 09:00-17:00 [OSM, checked 2026-12-20].
- Its colour and sign are not in the sources. [ASSUMED] white-painted small shack, red lettering: wall #f1efe8, sign #b3262a.
- The other one is mapped as **Frankie's Java House** (509,236), 109 m2 footprint, median height 3.2 m [OSM name checked 2023-05; LiDAR]. Current trading status not confirmed.

### Is Pier 30-32 a parking lot?
- **Yes in map data, not confirmed for today.** OSM maps an asphalt surface car park over x 839..1090, z -107..100, drawn May 2024. Fence along the street side from about (839,-70) to (982,-195).
- The Port memo of March 2026 calls the piers dilapidated, and rebuilding has not started: still in feasibility talks with Strada/Trammell Crow [S4]. None of the pages read says cars park there now.
- Safe design: cracked empty asphalt deck with faded bay lines, few cars, closed edges. That styling is [ASSUMED].

### South Beach Harbor marina
- Docks A to G run NW-SE. Dock A (484,284)-(671,444), 246 m. Dock G (314,484)-(464,612), 198 m. B to F are evenly between. 159 separate small finger piers are mapped [OSM].
- North Guest Dock (554,211)-(702,336), 193 m. South Guest Dock (528,258)-(659,370), 173 m, **closed from 14 Oct 2026 for renovation** [S5].
- Breakwater line (418,654) (537,646) (550,641) (555,635) (762,392), about 460 m long. Lights on it: green square daymark (761,395), red triangle daymark (728,383) [OSM]. Breakwater material and height not found.
- Boats: slips listed for 26, 30, 34, 38, 42, 46, 50 and 60 ft (7.9 to 18.3 m), plus side ties under 20 ft; recreational boats and charter landings [S5]. **Total berth count not confirmed.** Two boats per finger would suggest about 300 mapped spaces, but many fingers may be missing.
- Mix for the game [ASSUMED]: about 70% sailing yachts (masts 12-18 m, white hulls #f4f4f0, blue sail covers #2a4a7a), 30% motor boats.

### Public art and signs
| Item | Position | Facts |
|---|---|---|
| Sea Change, Mark di Suvero, 1995 | South Beach Harbor Park; exact point NOT in local data. [ASSUMED] about (470,245), inside South Beach Park (x 378-495, z 221-304 in OSM) | red steel, triangular, about 70 ft = 21.3 m, 10 tons [S6]. Hex #c0301f |
| Tidal Columns, 2013 | Brannan Street Wharf, exact point not found | columns float up and down with the tide, stripes mark feet [S6] |
| Bay Wheels dock, 26 bikes | (626,95) | [OSM] |
| History boards | cluster at (674..687, 86..89); also (640,88), (616,109), (857,-100) "The Bay Bridge", (768,-6) "Swings of the Tide" | [OSM] |
| Whaling monument | (486,223) | [OSM] |
| BOW, Hood Design Studio, 2021 | (1140,-469) | glass panels with historic images, by Fire Station 35 [S6, OSM] |
| Cupid's Span, 2002 | Rincon Park, north of this zone | fibreglass and steel bow and arrow [S6] |

## 2. Herb Caen Way promenade
- Centreline: (504,209) (512,203) (533,182) (574,144) (615,109) (657,74) (755,-14) (777,-32) (835,-83) (878,-121) (955,-189) (995,-223) (1033,-269) (1068,-315) (1099,-370) (1120,-434). South leg along the marina: (290,494) (344,430) (410,354) (452,305) (492,258) (504,219) [OSM].
- Width: about **7.6 m** (25 ft) between the street kerb and the next mapped curb line, sampled at x=700 [CURB, CALC]. Other samples 7.6 to 10. It widens onto Brannan Street Wharf.
- Paving: OSM tags concrete north of (512,203), and paving stones on the marina leg. Hex #bdb8ad.
- **Ribbon:** a band of white pavement 5 ft (1.52 m) wide with an 8 in (0.20 m) glass strip down the middle, fibre-optic lit at night, about 2.5 miles long. In places it rises to become a wall, bench, table or bollards [S7]. Materials: concrete, glass block [S6]. It runs from North Point St to **Townsend St** [S6], so stop it near (600,120). Whether the lighting works today is not confirmed.
  Hexes: pavement #e4e1d8, glass by day #9db8b0, lit #dff3ff.
- Raised 0.5 m walls (likely ribbon sections, not stated): (844..855,-94..-85) (856..866,-105..-95) (891..901,-136..-127) (914..925,-157..-147) (926..937,-167..-158) (938..948,-177..-168) [OSM].
- Benches [OSM]: around the marina green (538,251) to (577,241); on Brannan Wharf (699,90) (717,57) (719,55) (721,53) (723,50) (725,48) (747,21) (749,19) (751,16) (753,14) (755,12); by Red's (989,-207) (991,-208) (994,-210) (1001,-217) (1003,-219) (1005,-221). Style not found.
- Street lamps [OSM, CALC], offsets measured from the inbound (NW) track:
  - Promenade kerb line, 22 m seaward: (643,81) (673,57) (685,45) (697,34) (710,23) (722,12) (735,1) (747,-10) (760,-21) (772,-32) (786,-44) (798,-55) (810,-66) (822,-76) (837,-89) (849,-100). Spacing about **17 m**.
  - Two median lines, about 3 m and 10 m from that track (the first on its city side), each about **30 m** apart: (584,101) (606,81) (628,62) (651,40) (674,20) (695,2) (715,-15) (737,-34)... and (593,110) (615,91) (636,72) (661,51) (683,30) (703,12) (723,-6)...
  - Lamp style and height not found. [ASSUMED] 9 m dark poles in the median, 4.5 m on the promenade.
- Railing: style not found. [ASSUMED] metal rail 1.07 m high at open water edges only.

## 3. Embarcadero roadway
Section seaward from the inbound track, sampled at x=600-920 [CURB, OSM, CALC]:

| Offset (m) | What |
|---|---|
| -15.1 to -4.8 | southbound roadway, about 10.3 m kerb to kerb |
| -4.8 to +10.8 | raised median, about 15.6 m, with tracks and palms |
| 0 and about +7.3 | the two track centrelines |
| +10.8 to about +23.3 | northbound roadway, about 12.5 m |
| +23.3 to +31 | promenade |

- Inbound track: (515.9,165.7) (643.2,52.6) (760,-51.2) (937.9,-208.6) (985.4,-251.9) (1022.6,-294.8) (1067.5,-362.5) (1099.5,-449.4). Other track: (521,170.5) (646.1,59.9) (765.2,-45.6) (942.6,-203.1) (990.3,-247.6) (1035,-304.5) (1078.8,-371.5) (1107.3,-449).
- Lanes: 2 through lanes each way; 3 to 4 at junctions with left-turn/U-turn pockets and a right-turn lane. Asphalt. 30 mph [OSM, city speed data].
- Bikes: a painted lane on the right of each carriageway here [OSM]. The two-way separated track on the bay side is mapped only further north, from about z = -450. Kerb parking is tagged on parts of both sides.
- **Trains running now: the N Judah only** [OSM routes]. The E Embarcadero is tagged suspended. The S shuttle shares the N's track in OSM. No F route is mapped on these rails, and the T uses 4th St instead. Overhead wire on both tracks. Service status was not checked with SFMTA.
- Platforms: Brannan stop, main island (656..731, -21..47), smaller platforms (639..674, 33..55) [OSM].
- Signals [city list, OSM]: King/Townsend (492..521,157..198), a midblock signal (652,68), Brannan (735..756,-61..-20), Bryant at Pier 30 (932..951,-233..-194), Harrison (1092..1111,-467..-431).
- **Palms: Canary Island date palm (Phoenix canariensis), all in the median, not on the promenade.** Two rows, about 5 m NW and 10 m SE of the track middle. Spacing 20-22 m on the King St curve, 25-32 m along The Embarcadero, with gaps at junctions and stops [TREE, CALC].
  - NW row: (572,111) (595,92) (616,72) (665,31) (685,13) (707,-6) (725,-24) (813,-101) (836,-121) (857,-140) (877,-159) (899,-178) (922,-197) (1028,-306) (1041,-328) (1057,-352) (1072,-376) (1083,-399)
  - SE row: (538,162) (558,145) (581,123) (604,103) (625,84) (695,25) (786,-57) (803,-72) (823,-90) (845,-109) (978,-227) (1001,-251) (1021,-273) (1038,-298) (1053,-321) (1069,-348) (1083,-369) (1095,-393)
  - Trunk diameter field: 25-33, inches (0.64-0.84 m). Height not in data; [ASSUMED] 12-16 m. Trunk #7a6a55, fronds #5f7345.

## 4. Bay Bridge west span
- Two main spans of 2,310 ft (**704 m**); west crossing 3,141 m; height 526 ft (**160 m**); clearance 220 ft (**67 m**); five lanes 17.5 m wide [S8]. The source does not say which tower the 160 m is for; OSM also tags W2 as 160 m.
- Two decks of five lanes [OSM maps 5 lanes per direction on one alignment; stacking is general knowledge].
- Axis: straight from (744,-325) to (3874,-591). Unit direction (0.996,-0.085) [OSM].

| Point | x | z | Basis |
|---|---|---|---|
| Land structure at Rincon Hill, OSM calls it "W1" | 725 | -323 | OSM, x 699-751 |
| Concrete pier by The Embarcadero, end of the hung side span | 1006 | -348 | OSM, about 13 x 32 m |
| **Tower W2** | 1361 | -379 | OSM, base about 13 x 31 m |
| **Tower W3** | 2062 | -439 | CALC: W2 + 704 m. Not mapped locally |
| Centre anchorage | about 2417 | -469 | CALC: W3 + 356 m, assuming its side span equals the W2 one |

- Side span W2 to the concrete pier: **about 356 m** measured in OSM.
- Deck near shore: the highest LiDAR return over Pier 26's footprint is 68.2 m NAVD88, most likely the bridge.
- Cable sag: no source found. [ASSUMED] about 70 m (a tenth of the span), so the cable falls from about 160 m at the towers to about 90 m at mid-span. That is above the upper deck.
- Colour: no source found. [ASSUMED] silver-grey steel #9ea4a6; piers #b9b4a8.
- **Bay Lights: relit 20 March 2026** after three years dark [S9]. The earlier version had 25,000 LEDs on the vertical cables [S8]; white colour is [ASSUMED]. No source read confirms tonight's operation or hours. Visible only after dark: use #f4f8ff points on the hangers of the north side [side ASSUMED].

## 5. Water, sun and sky
### Levels (NAVD88) [S10]
| Level | m |
|---|---|
| Mean lower low water | 0.02 |
| Mean sea level | 0.97 |
| Mean higher high water | 1.80 |
| Highest on record (1983) | 2.66 |

- Ground at buildings beside the road and at Pier 28: about 3.9-4.0 m [LiDAR]. So the promenade sits about **3.0 m above mean sea level**, about 2.2 m at typical high tide and 3.9 m at typical low tide [CALC].
- Contours: the city contour file's zero line runs close to the road, so it appears to use the older city datum, not NAVD88. Do not mix the two.

### Water look: no source found, all [ASSUMED]
- Grey-green, #4f6a68 in sun, #5b6b70 under cloud, darker #2f4648 in shadow by the wall. Opaque with silt.
- By the seawall and inside the marina: ripples of 0.05-0.15 m. Open bay in light December wind: 0.2-0.4 m chop. Marina calmer than outside the breakwater.

### Sun, 22 Dec 2026 (computed, not from a table) [CALC]
| Local time | Altitude | Azimuth (from N) | Direction to sun (x, up, z) |
|---|---|---|---|
| 14:00 | 23.4 | 208 | (-0.88, 0.40, 0.27) |
| 14:30 | 20.3 | 214 | (-0.92, 0.35, 0.17) |
| 15:00 | 16.7 | 221 | (-0.96, 0.29, 0.08) |
| 15:30 | 12.6 | 226 | (-0.98, 0.22, -0.02) |
| 16:00 | 8.1 | 232 | (-0.98, 0.14, -0.11) |

- True north in the game frame is (0.705,-0.709); east is (0.709,0.705).
- So mid-afternoon light comes from the city side, low, along -x. Buildings throw long shadows toward the water and pier fronts facing the city are sunlit.
- Sky: no December climate source read. [ASSUMED] usually part cloud, clear winter air, sometimes rain. Clear zenith #5f8fc4, horizon #cfdbe2, overcast #b4bbc0.

## 6. Animals: nothing here was looked up; all [ASSUMED], general knowledge
| Animal | Size | Colours | Behaviour |
|---|---|---|---|
| Western gull | 0.6 m long, 1.35 m wingspan | white #f5f5f2, dark grey back #5b6068, black wingtips, yellow bill with red spot, pink legs | on rails, lamps and roofs, begging near Red's |
| Rock pigeon | 0.32 m, 0.65 m wingspan | grey #7f868d, two dark wing bars, green-purple neck, red feet | flocks on paving |
| Brown pelican | 1.2 m, 2 m wingspan | brown-grey #6f6457, pale head | single file low over water; fewer in winter |
| Double-crested cormorant | 0.8 m, 1.2 m wingspan | near black #22211f, orange throat | on piles with wings spread, diving |
| Harbor seal | 1.5-1.8 m | spotted grey #8b8a84 | only a head showing |
| California sea lion | 1.8-2.2 m | dark brown #4a3a2e | occasional swimmer here; the famous group is at Pier 39 |
| Dogs | 0.25-0.65 m at the shoulder | mixed | on leads |

## Not confirmed
- Pier 30-32 parking use today; Red's colours and sign; wall paint colours; Pier 40 facade.
- Berth count; breakwater material and height; exact position of Sea Change and the Tidal Columns.
- Lamp, bench and railing style; whether the ribbon is lit.
- Bridge colour, cable sag, which tower is 160 m, tonight's Bay Lights.
- Water colour and waves, December sky, all animal facts.
- What is open to the public inside the Pier 26, 28 and 38 sheds.

## Sources
- [S1] https://sfport.com/piers-30-32-and-seawall-lot-330
- [S2] https://www.sfport.com/files/2022-12/EmbarcaderoRegisterNominationSec7.pdf (read in part: roughly the first fifth, and Piers 26 to 38)
- [S3] https://www.redsjavahouse.com/
- [S4] https://www.sfport.com/sites/default/files/2026-03/item_11b_piers_30-32_feasibility_improvement_ideas_-_info.docx.pdf
- [S5] https://sfport.com/southbeachharbor
- [S6] https://sfport.com/art
- [S7] https://www.saitowitz.com/embarcadero-ribbon
- [S8] https://en.wikipedia.org/wiki/Oakland_Bay_Bridge (first 100,000 of 177,463 characters)
- [S9] https://abc7news.com/post/san-francisco-bay-bridge-lights-public-art-display-officially-returns-grand-relighting-ceremony/18743484/
- [S10] https://tidesandcurrents.noaa.gov/benchmarks/9414290.html (converted from MLLW: NAVD88 zero is 0.018 m below it)
- Also read, no direct answer on parking: https://sfyimby.com/2025/07/strada-delays-offices-at-piers-30-32-pursues-housing-at-seawall-lot-330-san-francisco.html
