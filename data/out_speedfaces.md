# Which drivers see the speed limit?

The sign builder guessed a street axis from its name and chose a direction from the nearest junction. This puts both 25 mph signs beside the eastbound Bryant speed camera backwards. A sign assigned to a cross street at the corner can also face 90 degrees away from its approach.

## Evidence

Use the [DataSF sign inventory](https://data.sf.gov/d/m48z-6ji4), records loaded 26 December 2026. [Query the in-service speed signs](https://data.sf.gov/resource/m48z-6ji4.json?%24select=asset_id,streetname,legend,from_st,to_st,loc_spec,corner_side_facing,shape&%24where=within_box%28shape,37.788,-122.404,37.771,-122.382%29%20and%20sign_code%20like%20%27R2-1%25%27%20and%20status_code%3D%27IS%27). Convert shape coordinates with data/tools/geo.py. Match to the existing sign centres before the builder chooses a support, within 6 m to allow for kerb snapping. The two near-identical south-side Bryant records 46343 and 49318 represent one game face.

[SFMTA's camera table](https://www.sfmta.com/projects/speed-safety-cameras) places the 25 mph camera on Bryant between Second and Third. The [November 2026 corridor list, p. 4](https://www.sfmta.com/media/50475/download?inline) includes Townsend from Division to the Embarcadero and Fourth from Market to King. The October 2026 installations at Second and Fourth serve Townsend traffic despite their cross-street names. The [2023 photo at 88 Townsend](https://noehill.com/sf/landmarks/soma/88_townsend_street.jpg) gives street and pole context only. It predates those signs.

[FHWA MUTCD 2009 §2A.20](https://mutcd.fhwa.dot.gov/htm/2009/part2/part2a.htm#section2A20) describes the face as perpendicular to approaching traffic. Use the direction following the comma in corner_side_facing. In the rotated street grid eastbound travels toward +x and northbound toward −z. For a printed face pointing along (sin yaw, cos yaw), the following radians are model assumptions rounded to two decimals. The inventory gives a direction, not a surveyed angle. Keep the previous estimate for unnamed waterfront records off the regular grid.

| Traffic served | Asset IDs | Face yaw (rad) |
|---|---|---:|
| Eastbound Bryant | 45738, 50317, 46343/49318, 46346 | −1.57 |
| Eastbound Townsend, Freelon, Taber | 64498, 53124, S135688, S227267 | −1.57 |
| Westbound Townsend, Brannan, Taber | 64495, S136309, S135687 | 1.57 |
| Southbound Fourth | 52962, 52963, 52965 | 3.14 |
| Northbound Zoe | 53106 | 0 |

## Verification

The original raw bake inputs were unavailable. Applied the matched yaw values directly to the existing centimetre records. Compared to bb091d4 only 15 yaw fields changed, 11 by half a turn and four by a quarter turn. Rebuilding pedestrian ways produced identical data. No changes to posted limits, support coordinates or model counts.

The city builder emits 23 speed faces in both runs. Thirteen turn. S136309 and S227267 have no corresponding emitted face in either run. Offsetting the boards from their poles moves individual centres by up to 23 cm. The placement rules also raise the south Bryant enforcement plaque by 82 cm. The matched 844 × 450 built-city views show the eastbound driver the 25 on Bryant and 20 at Second and Townsend, and the southbound driver the 20 on Fourth. The Townsend face is bright in sun. These are visibility checks, not measurements of legibility at speed. The six approach checks in tests/posts.js exercise the actual emitted directions.
