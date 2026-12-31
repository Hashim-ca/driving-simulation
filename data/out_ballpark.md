# Oracle Park: facade notes (researched 2026-12-22)
Coordinates are in the game frame (metres), converted with geo.py from map.osm. Hex values are my reading of a named colour, not sampled from photos.

## Facade
- Steel-and-brick structure with a RED BRICK facade, chosen to fit the neighbouring brick buildings. Some brick patterns mimic baseball seams. [SABR] Suggested hex: #9a4a3a.
- Bronze Giants Wall of Fame plaques are set on the brick along the King St sidewalk. [SABR]
- King St wall runs almost straight at z = 276 to 278, from x = 74 to x = 286. The 3rd St side runs from about (86,310) to (85,422). [OSM way 4786909]
- Arches: SABR mentions arches only on the McCovey Cove Portwalk (standing area behind a chain-link fence). NOT CONFIRMED: arch count, size or spacing on King St or 3rd St.

## Heights (m)
- Two front clock towers: 122 ft = 37.2 m each [SABR, BoB], with pyramid-shaped roofs [BoB].
- Two shorter clock towers on the bay side: 47 ft = 14.3 m each [SABR].
- Flagpoles: 45 ft = 13.7 m [BoB].
- Whole structure: OSM height tag 45 m; city LiDAR peak 54.8 m above ground (median 11.6 m). The LiDAR peak is not attributed to a named part.
- Willie Mays statue: 9 ft = 2.7 m [SABR].

## Gates [names: SABR; positions: OSM]
| Gate | x | z |
|---|---|---|
| Willie Mays Gate (main, behind home plate) | 59.4 | 302.5 |
| 2nd Street Gate | 265.4 | 275.9 |
| Lefty O'Doul Gate | 39.4 | 402.2 |
| Marina Gate | 276.8 | 461.1 |

The O'Doul and Willie Mays gate nodes sit 15 to 45 m outside the stadium outline, so snap them to the nearest wall.

## Statues [positions: OSM]
| Statue | x | z |
|---|---|---|
| Willie Mays | 20.8 | 281.0 |
| Orlando Cepeda | 279.6 | 273.8 |
| Gaylord Perry | 269.7 | 274.0 |
| Juan Marichal | 20.1 | 399.1 |
| Seal with ball | 283.0 | 482.8 |

## Willie Mays Plaza palms
- 24 Mexican fan palms, for Mays's number 24. [TOOCB; count also in SABR]
- OSM maps 25 palms in the plaza, one more than the published count. I could not tell which is the extra. For 24, drop one.
- Layout read from the OSM points: lines of palms fan out from the statue near the 3rd/King corner.
  - Along King St: (26.2,279.0) (29.7,279.6) (33.3,280.0) (37.6,279.6) (42.7,280.1) (48.4,280.2) (55.2,279.6)
  - Diagonal toward the Willie Mays Gate: (25.2,282.2) (27.6,283.5) (29.6,284.5) (31.9,285.8) (35.3,287.6) (41.3,289.7) (46.3,291.4)
  - Steeper diagonal: (24.0,285.0) (26.2,287.7) (29.0,290.3) (32.1,294.1)
  - Next line: (20.4,286.7) (21.8,288.8) (24.4,293.6) (26.4,297.7)
  - Along 3rd St: (17.6,287.6) (18.0,291.0) (18.4,295.2)
- Plaza surface is concrete. Bounds are about x 8 to 75, z 269 to 310. [OSM way 26786711]

## The name above the east wall, 31 December 2026

The [South Beach photograph](https://rayrealtor.com/neighborhoods/china-basin) looks across the lawn past the red Sea Change sculpture toward 2nd Street. The name stands against open steelwork to the left of the clock tower. A driver coming along King from Townsend sees this end of the park across the palms, at a more oblique angle. The [Port's elevated view](https://www.sfport.com/sites/default/files/styles/square/public/images/2021-10/SeaChange_drone2%20%281%29.jpg?itok=yk6x05YU) shows the roof edge beneath the letters.

**Estimate from the ground photo.** On the 1,024 px wide image the letters span about 145 px across a roughly 235 px wall. Using the model's 42.5 m wall gives a width of about 26 m. The capitals are about 17 px high, or 3 m on that scale. Perspective and the roof setback make both figures approximate. In `src/buildings.js`, the existing plain lettering fills about 95% of its cell across and 58% vertically. A 27.4 × 5.2 m rectangle gives those letter sizes. The bottom of the capitals sits about 1.7 m above the roof. The setback, five posts and two rails are assumptions. The photographs are references only.

**Geometry check.** Building the park alone before and after gave 58 extra triangles in the existing iron and plain buffers. The face points toward +x and clears the nearest rail by 30 mm. Of 225 rays to the lettering through the cached static city, all cleared from the lawn at (411, 295) at 1.6 m and 189 cleared from King at (425, 224) at 1.2 m. This omits instanced tree crowns. For a visual check from the lawn use `["East",411,1.6,295,288,16,309,25]` with `tests/spots.py`.

## Not confirmed
Arch layout, exact clock-tower positions, light-tower heights, window and trim colours, exact sign dimensions.

## Sources
- [SABR] https://sabr.org/bioproj/park/oracle-park-san-francisco/
- [BoB] https://www.ballparksofbaseball.com/?p=110
- [TOOCB] https://www.toocb.com/oracle-park
- [OSM] local map.osm; [LiDAR] local bldg.json (city building footprints)
