# South Park (post-2017 Fletcher Studio redesign)
Frame as in SCHEMA.md: metres, +x toward 2nd St, +z toward King St. [S] = stated by a published source, [M] = measured from map.osm in this folder, [G] = gap, nothing found.

## Size and level
- [M] Oval 159.8 m x 23.6 m, x 57.3 to 217.1, z -171.4 to -147.8, 3,492 m2. Published area is larger: 1.2 acres (4,856 m2) [1][2], and what it includes is not stated. Use the mapped oval.
- [S] East (2nd St) end is higher than the west. About 18 ft / 5.5 m [3][4]; other project pages say over 22 ft / 6.7 m [1][2]. Check contours.json for the real slope.
- [S] No fences; open on all sides [1][2].

## Path
- [S] One meandering concrete path runs end to end, with crossings to the sides. It widens into plazas at key junctions and is fully accessible, flattening at the wide spots [1][3].
- [S] Site-cast concrete made to look like separate long "tablet" pavers with rounded ends (the Chronicle likens them to oversized popsicle sticks), arrayed on the north/south axis so the path edge steps in and out; narrower "slider" bands sit between [1][2][3][4].
- [M] Centreline about 188 m long. Clear width sampled every 2 m is mostly 2 to 5 m, up to about 11 m at plazas. This is an estimate from map polygons, not a published figure.
- [G] Tablet size and concrete colour.

## Walls, benches, furniture
- [S] Long low concrete walls hold grade, edge the planting, give seating and screen the street [1][2]; the Chronicle calls them angled [3]. OSM maps six as concrete benches with backs (outlines below).
- [S] Six Yves Behar benches with wide flat armrests that double as laptop tables; bike racks with tabletops [3]. OSM tags several free-standing benches as wood.
- [M] Tables, picnic tables, drinking fountain, metal bins and small bike racks: positions below.
- [G] Wall height, lighting.

## Playground
- [S] Custom structure (made by Berliner [2]): a pair of very large linked metal tube hoops with netting slung between them, plus play elements and a tyre hammock. Form is based on two connecting circles and a nudibranch. Rounded berms rise from the play surface to meet it [1][2][3].
- [M] Structure footprint about 11.8 x 11.9 m, centred near (101,-161); play area about 24 x 17 m, 306 m2. OSM also tags the play area as grass, which conflicts with a berm play surface; do not rely on that tag.
- [G] Colour and height of the hoops, surfacing material and colour.

## Lawns, plazas, planting
- [S] Large sloping meadows [1], with big lawns on the east side and a grassy hillock near the centre [3]. [M] Four lawn areas, largest 372 m2 at the east end.
- [S] Planted infiltration basins, swales and drought-tolerant colourful planting; kerb bulb-outs at the street [1][2]. [G] Species.
- [M] Two picnic plazas, one at each end.

## Trees
- [S] 18 old elm and sycamore trees remain; about 30 were removed in the renovation [3]. Mission Local describes London planes around the oval [5].
- [M] Tree points below. trees.json covers street trees: 46 in the zone around the oval, 27 of them glossy privet (Ligustrum lucidum) and 5 Kwanzan cherry.

## Ring road
- [M] South Park around the oval is one-way asphalt with no lane markings. Zebra crossings reach the park at the 2nd St end, the 3rd St end and Jack London Alley (south side).
- [S] Sidewalk plaque near 164 South Park: OSM records it as marking Twitter and Instagram's founding here.

## Alleys
- Jack London Alley, Taber Place, Varney Place: OSM gives asphalt for the first two and nothing for Varney. No published facade descriptions found except 95 Jack London Alley (B285).

## Building notes that did not fit the JSON
- Hex values in out_southpark.json approximate a colour word in a source (red panels at 164, green Caffe Centro sign, green and gold South Park Cafe front). Match to photos before final art.
- Shops with src "dataset" come from OpenStreetMap; those marked open were surveyed 2026-04-26.
- One South Park (B064) is dated 2007 in the assessor data, but the building is a converted 1920s warehouse [6].
- 95 Jack London Alley (B285) shares a parcel with 45-49 South Park and inherits its "1909, 3 storeys". It is 1951, 2 storeys [7].
- 164 (B235): neighbours are described only as "red brick" with no addresses [8].
- A Perkins&Will project on South Park (1920s brick, arched metal-clad windows, roof deck, finished 2023) has no published address, so it is not assigned to a building [9].
- Flour & Branch (155A, B319): registered at the address 2026-02-17 (biz.json) and hoped to open July 2026 [5]; no source confirms it opened.

## Sources
1. https://archello.com/project/south-park
2. https://mooool.com/en?p=33935
3. https://preview-prod.w.sfchronicle.com/bayarea/article/Latest-South-Park-rendition-a-place-for-all-11027159.php
4. https://www.fletcher.studio/blog/2017/5/26/the-parametric-park
5. https://missionlocal.org/2026/07/south-park-offices-overshadow-the-only-operating-restaurant/
6. https://www.levydesignpartners.com/renovation-southpark.html
7. https://www.somapilipinas.org/s/Gran-Oriente_Landmark-Designation-Report.pdf
8. https://www.saitowitz.com/164-south-park
9. https://perkinswill.com/project/south-park-venture-capital-firm/
Other building facts: 123 South Park https://loopnet.com/Listing/123-S-Park-St-San-Francisco-CA/33846050 ; 164 https://www.loopnet.ca/Listing/164-S-Park-Ave-San-Francisco-CA/39173370/ ; 181 https://www.commercialcafe.com/commercial-property/us/ca/san-francisco/181-south-park-street/ ; 86-96 https://architizer.com/projects/86-96-south-park

## Mapped geometry (OpenStreetMap, x,z in metres; ready to extrude)

### seat wall (6)
- way 549848245, 14 m2: (194.2,-165.3) (194.1,-165.4) (194.1,-165.7) (194.3,-165.9) (201.5,-163.7) (204.1,-156.1) (204.1,-155.9) (203.9,-155.8) (203.7,-155.8) (200.8,-162.3) (194.2,-165.3)
- way 549848248, 33 m2: (167.5,-156.8) (167.8,-156.6) (167.9,-156.2) (163.6,-153.8) (153.3,-152.9) (150.9,-153.0) (149.7,-153.3) (148.5,-153.8) (147.3,-154.7) (138.3,-166.6) (138.7,-166.9) (147.7,-155.0) (148.8,-154.2) (149.9,-153.6) (151.0,-153.4) (153.2,-153.4) (156.4,-153.7) (158.5,-154.7) (162.6,-156.7) (167.5,-156.8)
- way 549848250, 24 m2: (85.6,-154.7) (88.0,-154.2) (82.3,-163.8) (81.7,-164.5) (80.9,-165.0) (79.6,-165.2) (68.2,-164.4) (67.1,-164.1) (66.3,-163.5) (64.7,-162.5) (65.0,-162.0) (66.4,-163.1) (67.3,-163.5) (68.3,-163.9) (79.7,-164.6) (80.7,-164.5) (81.3,-164.2) (81.7,-163.8) (85.0,-154.9) (85.6,-154.7)
- way 549848251, 26 m2: (111.4,-163.2) (112.1,-163.6) (114.2,-164.8) (114.1,-162.5) (107.8,-154.0) (106.5,-152.9) (104.5,-152.1) (93.3,-153.2) (92.4,-153.7) (91.6,-154.4) (90.8,-155.3) (87.9,-164.3) (88.3,-164.4) (90.8,-156.5) (91.2,-155.5) (91.9,-154.6) (92.7,-153.9) (93.4,-153.5) (104.4,-152.5) (106.1,-153.1) (107.5,-154.3) (108.8,-156.0) (109.9,-158.5) (111.4,-163.2)
- way 549848253, 33 m2: (134.2,-156.5) (137.0,-155.8) (136.9,-159.0) (132.7,-164.2) (132.0,-165.0) (130.9,-165.5) (129.7,-165.6) (122.8,-165.7) (121.0,-165.2) (119.9,-164.6) (118.7,-163.7) (117.9,-162.8) (113.0,-155.0) (112.3,-153.8) (112.5,-153.5) (112.8,-153.5) (113.8,-155.2) (118.3,-162.4) (119.8,-164.0) (122.4,-165.1) (130.6,-165.0) (131.7,-164.6) (132.3,-163.9) (134.2,-156.5)
- way 549848259, 18 m2: (88.4,-168.1) (88.4,-168.7) (94.6,-167.8) (99.6,-169.8) (112.2,-167.8) (112.2,-167.2) (99.8,-169.2) (95.0,-166.7) (88.4,-168.1)

### lawn (4)
- way 549848274, 372 m2: (168.3,-152.0) (177.8,-161.3) (187.3,-165.2) (194.2,-165.3) (200.8,-162.3) (203.7,-155.8) (203.9,-155.8) (204.5,-154.2) (204.3,-152.9) (203.0,-151.8) (201.9,-151.5) (196.5,-151.0) (190.7,-150.4) (181.8,-151.0) (168.3,-152.0)
- way 549848275, 170 m2: (68.3,-163.9) (79.7,-164.6) (80.7,-164.5) (81.7,-163.8) (85.0,-154.9) (85.6,-154.7) (85.5,-151.4) (85.5,-150.5) (81.4,-150.4) (76.4,-150.3) (73.2,-151.1) (74.3,-155.5) (74.1,-156.3) (72.8,-158.0) (69.1,-160.2) (68.4,-160.8) (68.3,-163.9)
- way 549848276, 251 m2: (113.9,-151.3) (113.9,-153.1) (113.8,-155.2) (118.3,-162.4) (119.8,-164.0) (122.4,-165.1) (130.6,-165.0) (131.7,-164.6) (132.3,-163.9) (134.2,-156.5) (134.3,-152.6) (134.3,-152.1) (133.8,-151.6) (125.0,-150.6) (119.2,-150.0) (118.0,-150.1) (114.5,-150.4) (114.1,-150.8) (113.9,-151.3)
- way 549848277, 328 m2: (158.5,-154.7) (157.6,-155.6) (156.6,-156.1) (154.7,-156.4) (151.7,-156.4) (150.5,-156.7) (149.7,-157.4) (144.8,-163.8) (144.5,-164.8) (144.7,-165.9) (145.3,-166.7) (146.3,-167.5) (147.5,-167.5) (155.3,-168.1) (167.8,-168.9) (176.8,-168.1) (178.4,-168.0) (179.0,-167.8) (179.7,-167.0) (179.6,-166.6) (167.5,-156.8) (162.6,-156.7) (158.5,-154.7)

### planting (13)
- way 549848244, 143 m2: (76.5,-171.4) (76.5,-168.3) (81.6,-169.5) (88.4,-168.7) (94.6,-167.8) (99.6,-169.8) (112.2,-167.8) (117.5,-167.1) (128.6,-169.3) (128.7,-171.2) (76.5,-171.4)
- way 549848246, 76 m2: (193.2,-171.0) (193.3,-168.8) (195.8,-169.0) (208.8,-165.8) (214.0,-160.4) (217.0,-160.0) (216.3,-162.6) (214.8,-164.4) (213.2,-166.0) (211.0,-167.4) (208.3,-169.0) (204.7,-170.2) (200.0,-171.0) (193.2,-171.0)
- way 549848247, 61 m2: (208.5,-153.1) (212.5,-152.5) (210.4,-151.4) (208.0,-150.0) (205.3,-148.8) (202.7,-148.2) (195.4,-148.2) (196.5,-151.0) (201.9,-151.5) (203.0,-151.8) (204.3,-152.9) (204.5,-154.2) (203.9,-155.8) (204.1,-155.9) (204.1,-156.1) (201.5,-163.7) (203.3,-163.1) (203.6,-160.9) (206.3,-153.1) (208.5,-153.1)
- way 549848252, 158 m2: (131.4,-171.2) (131.3,-168.9) (137.7,-167.9) (138.7,-166.9) (147.7,-155.0) (148.8,-154.2) (149.9,-153.6) (151.0,-153.4) (153.2,-153.4) (156.4,-153.7) (158.5,-154.7) (157.6,-155.6) (156.6,-156.1) (154.7,-156.4) (151.7,-156.4) (150.5,-156.7) (149.7,-157.4) (144.8,-163.8) (144.5,-164.8) (144.7,-165.9) (145.3,-166.7) (146.3,-167.5) (147.5,-167.5) (155.3,-168.1) (156.9,-171.1) (131.4,-171.2)
- way 549848255, 7 m2: (136.9,-159.0) (137.8,-159.1) (137.7,-160.5) (132.2,-165.2) (132.0,-165.0) (132.7,-164.2) (136.9,-159.0)
- way 549848257, 94 m2: (181.8,-151.0) (180.9,-148.2) (145.2,-148.0) (145.1,-149.2) (159.0,-150.7) (164.1,-150.0) (168.3,-152.0) (181.8,-151.0)
- way 549848258, 40 m2: (62.6,-167.3) (64.4,-165.6) (74.7,-168.0) (74.7,-171.4) (73.4,-171.4) (69.0,-170.7) (66.0,-169.3) (62.6,-167.3)
- way 549848260, 26 m2: (72.3,-148.2) (66.6,-149.6) (63.0,-151.8) (63.0,-154.0) (64.1,-153.5) (64.5,-153.1) (71.5,-151.6) (72.0,-151.1) (72.3,-148.2)
- way 549848261, 57 m2: (142.3,-148.0) (142.3,-149.5) (141.2,-150.3) (134.3,-152.6) (134.3,-152.1) (133.8,-151.6) (125.0,-150.6) (123.6,-148.0) (142.3,-148.0)
- way 549848262, 3 m2: (112.8,-153.5) (112.9,-152.9) (111.0,-152.0) (111.0,-153.1) (112.8,-155.2) (113.0,-155.0) (112.3,-153.8) (112.5,-153.5) (112.8,-153.5)
- way 549848263, 52 m2: (101.0,-147.9) (101.1,-150.2) (94.0,-150.6) (87.6,-150.1) (85.5,-151.4) (85.5,-150.5) (81.4,-150.4) (80.7,-148.7) (80.0,-147.8) (101.0,-147.9)
- way 549848264, 36 m2: (119.3,-148.0) (118.0,-150.1) (114.5,-150.4) (114.1,-150.8) (113.9,-151.3) (110.6,-149.3) (107.3,-150.5) (102.8,-150.1) (102.8,-147.9) (119.3,-148.0)
- way 549848265, 40 m2: (176.2,-171.1) (176.8,-168.1) (178.4,-168.0) (179.0,-167.8) (179.7,-167.0) (179.8,-166.7) (182.1,-168.9) (191.7,-168.6) (191.7,-171.0) (176.2,-171.1)

### picnic plaza (2)
- way 549848254, 109 m2: (68.3,-163.9) (67.3,-163.5) (66.4,-163.1) (65.0,-162.0) (63.0,-160.5) (62.9,-156.7) (65.6,-155.6) (65.5,-153.8) (64.1,-154.1) (64.1,-153.5) (64.5,-153.1) (71.5,-151.6) (72.0,-151.1) (72.3,-148.2) (74.0,-147.8) (80.0,-147.8) (80.7,-148.7) (81.4,-150.4) (76.4,-150.3) (73.2,-151.1) (74.3,-155.5) (74.1,-156.3) (73.2,-157.7) (72.8,-158.0) (69.1,-160.2) (68.4,-160.8) (68.3,-163.9)
- way 549848256, 34 m2: (203.3,-163.1) (206.0,-162.5) (208.6,-160.0) (208.5,-153.1) (206.3,-153.1) (203.6,-160.9) (203.3,-163.1)

### play area (1)
- way 28841480, 306 m2: (112.1,-163.6) (112.2,-166.0) (112.2,-167.2) (99.8,-169.2) (95.0,-166.7) (88.4,-168.1) (88.3,-164.4) (90.8,-156.5) (91.2,-155.5) (91.9,-154.6) (92.7,-153.9) (93.4,-153.5) (104.4,-152.5) (106.1,-153.1) (107.5,-154.3) (108.8,-156.0) (109.9,-158.5) (111.4,-163.2) (112.1,-163.6)

### play structure (1)
- way 549848249, 110 m2: (95.7,-159.3) (95.2,-161.2) (95.3,-162.9) (96.3,-164.7) (97.5,-166.0) (99.0,-166.6) (100.7,-166.8) (103.0,-166.3) (105.8,-164.9) (106.7,-164.2) (107.0,-163.1) (106.9,-159.9) (106.1,-157.7) (104.9,-156.4) (103.2,-155.4) (101.2,-154.9) (99.4,-155.1) (97.8,-156.0) (96.5,-157.6) (95.7,-159.3)

### footway (8)
- way 549848266: (90.1,-153.8) (85.6,-153.0)
- way 549848268: (61.1,-156.5) (65.7,-155.1)
- way 549848269: (108.4,-152.0) (111.2,-150.9) (113.9,-153.1)
- way 549848270: (112.2,-166.0) (114.4,-165.7) (117.4,-163.6)
- way 549848271: (58.8,-156.5) (61.1,-156.5) (61.5,-162.7)
- way 549848272: (146.1,-152.1) (143.4,-149.5) (143.3,-148.0)
- way 549848273: (58.5,-164.1) (61.5,-162.7) (67.6,-165.4) (77.4,-167.4) (81.1,-167.1) (83.9,-166.0) (86.6,-163.3) (90.1,-153.8) (92.1,-152.3) (105.2,-151.1) (108.4,-152.0) (111.1,-156.3) (117.4,-163.6) (119.5,-166.0) (123.0,-167.0) (128.7,-167.6) (132.2,-167.0) (136.8,-164.3) (146.1,-152.1) (148.8,-151.3) (153.5,-151.3) (160.7,-152.1) (163.5,-151.8) (167.8,-154.4) (175.1,-160.8) (178.8,-163.7) (182.4,-165.7) (186.7,-166.6) (194.2,-167.4) (206.2,-164.2) (215.2,-156.6)
- way 1171034236: (128.7,-167.6) (128.9,-171.5)

### point features
- tree (67.2,-150.8)
- table (67.0,-153.6)
- bench (74.7,-149.0)
- picnic_table (68.4,-156.8)
- table (67.7,-159.9)
- tree (72.8,-156.3)
- tree (67.0,-167.8)
- table (86.9,-151.8)
- bench (90.7,-151.2)
- tree (92.9,-149.3)
- tree (73.7,-169.2)
- tree (98.2,-148.8)
- table (83.4,-163.9)
- table (82.1,-165.4)
- bench (85.2,-168.2)
- tree (104.9,-149.6)
- tree (85.9,-169.7)
- bench (109.7,-150.8)
- bench (121.5,-148.9)
- tree (125.7,-149.7)
- bench (114.4,-167.2) wood
- tree (114.9,-169.7)
- table (135.7,-153.7)
- picnic_table (138.9,-153.5) wood
- table (144.8,-155.6)
- table (143.9,-157.3)
- table (134.5,-167.4)
- table (142.9,-159.1)
- table (136.3,-166.9)
- tree (149.7,-155.9)
- tree (146.3,-159.5)
- tree (143.2,-163.8)
- tree (155.0,-155.4)
- bench (165.7,-151.7) wood
- tree (170.7,-148.6)
- bench (157.9,-169.8) wood
- bench (183.1,-148.9)
- bench (166.4,-169.9) wood
- tree (189.1,-149.1)
- bench (193.6,-149.0)
- bench (174.7,-169.9) wood
- bench (187.7,-170.7) wood
- tree (188.3,-171.6)
- tree (206.9,-151.0)
- table (207.7,-154.5)
- picnic_table (207.0,-158.0)
- table (205.9,-161.2)
- bench (204.7,-166.2) wood
- bench (209.7,-163.6) wood
- tree (205.6,-168.0)
- tree (214.9,-162.2)
- waste_basket (215.3,-160.2) metal
- waste_basket (131.5,-168.8) metal
- bicycle_parking (145.8,-149.3)
- waste_basket (166.9,-153.0) metal
- tree (170.0,-170.6)
- bicycle_parking (212.0,-162.3)
- waste_basket (207.9,-152.3) metal
- bicycle_parking (126.8,-169.9)
- drinking_water (116.6,-167.6)
- waste_basket (80.5,-169.3) metal
- waste_basket (62.7,-166.8) metal
- waste_basket (65.2,-154.4) metal
- bicycle_parking (63.6,-154.0)
