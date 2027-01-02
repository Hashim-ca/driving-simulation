# What 600 metres means in SoMa Drive

The fog preset assumes uniform daylight fog. Its 600 m is a design choice for a black target against horizon sky, measured in linear light before exposure, tone mapping and display encoding. It is neither a measured SoMa afternoon nor a cutoff for seeing a light.

## Standards and local observations

[WMO Guide No. 8, chapter 9](https://vortex.plymouth.edu/~stmiller/stmiller_content/Publications/WMO8_1996/WMO8_1996_Chapter_09.pdf), §§9.1–9.2, equations 9.5–9.11, distinguishes the historical 0.02 threshold from the 0.05 transmission used for meteorological optical range (MOR). For a horizontal path in uniform air with uniform background luminance the ratio of apparent to inherent contrast is exp(−σd). The game uses σ = 3.912 / 600 = 0.00652 m⁻¹. That gives 72.18% at 50 m, 52.10% at 100 m, 14.14% at 300 m, 2.00005% at 600 m and 0.147% at 1 km [calculated]. Its MOR is 459.5 m. Visibility of a point light depends also on intensity, inverse square distance and the observer's threshold.

[KSFO METAR observations archived by Iowa State](https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=SFO&data=vsby&data=metar&year1=2024&month1=12&day1=1&year2=2025&month2=1&day2=1&tz=Etc%2FUTC&format=onlycomma&latlon=no&elev=no&missing=M&trace=T&direct=no&report_type=3) on 18 December 2024 give fog and less than ¼ statute mile (402 m) at 17:56 UTC, then mist and ¾ mile (1,207 m) at 18:56 UTC [reported prevailing visibility, 09:56 and 10:56 PST]. The raw M1/4SM retains the inequality lost in the numeric column. These are airport observations, distinct from runway visual range and from a downtown contrast measurement.

In the [Chronicle archive street photograph](https://s.hdnux.com/photos/64/07/17/13661143/8/rawImage.jpg) the near lamp and wires stay distinct while the tall facade behind the first blocks fades almost into the sky. In the [Columbus view from Chestnut, July 2021](https://s.hdnux.com/photos/01/20/73/16/21214139/13/rawImage.jpg) distant roofs disappear unevenly in low cloud while cars remain clear. Both are visual references only. Neither supplies a distance calibration or game asset.

## Which surfaces the law covers

- Standard lit materials including car bodies, poles and wet asphalt mix toward skyHaze before the camera curve. Small foliage uses the same law at vertices. Geometry also fades over the last 14% of the camera range. The normal 950 m clip leaves the 600 m test intact. At the 420 m performance setting ordinary geometry fades from 361.2 m and cannot test 600 m. Traffic has its own shorter draw distances.
- Fog alone sets no visual road wetness. After rain (`?wet`) keeps the wet road. Reflected scenery in look.js has its own path to the mirror before road shading. Additive glows and streaks are separate effects.
- Streetlamp pools and night glows are off in daylight fog. Signal lenses in street.js deliberately retain colour longer than their housings. At 100 m the lens mix weight is exp(−σ·100²/300) ≈ 0.805 before its brightness boost. Neither that weight nor additive vehicle lights are black-target contrast.

## Why a tower still showed through

The tower shader already uses full extinction in fog. At long range it converges to skyHaze with an exposure correction over vertical direction 0 to 0.30. The dome put bright sky, a horizon band and cloud behind that silhouette and corrected exposure over 0.02 to 0.45. Even zero transmission left an edge. For the full-fog regime of far.js (σ ≥ 0.005 m⁻¹, only Fog), the dome follows the tower limit through 0.30, then blends back to the original zenith [design assumption]. This sacrifices some low sky variation. Above that band the match is approximate. The extinction, foreground, reflections and other presets keep their inputs.

Measured from 3fa0b8d and the dome change, Chromium SwiftShader with `?test&ads=7&built&wet`, fixed scene exposure 1.15 [test choice], seeded tests/doctor/hook.js. After setting fog, use tests/film.js at ratio 1 with the following views in order. Before moving, render twice at the same pose with the skyline enabled then disabled. Values are mean green differences in 5 × 5 pixels around (x,y) from top left, in display codes out of 255. They isolate the edge against the very same sky. They do not measure linear contrast.

| View as in film.py | Centre | Approximate range | Before | After |
|---|---|---:|---:|---:|
| SouthBeach, 665, 1.7, 52, 300, 26, −300, 58 | 520,45 | 455 m | 7.96 | 2.68 |
| Embarcadero, 688, 1.8, −115, 420, 57, −900, 46 | 395,83 | 910 m | 6.12 | 0.12 |

Ranges estimated by intersecting the centre ray with Far.towers triangles using City.h for grade, ignoring kerb height. At 910 m transmission is about 0.27%. Both tower patches held exactly the same RGB values across builds. In the preceding Second Street chase view (278, 110, mode 0), the entire image from row 200 down, including wet pavement and the car, matched exactly. After the last clip each other preset matched its baseline pixel for pixel at the same pose.

Each clip ran 16 steps of 4 cm at 60 Hz, 844 × 390 for Second and 585 × 380 for the other two. Peak draws / triangles for the moving frames were identical before and after, respectively 102 / 245382, 87 / 136561 and 61 / 185432. The WebGL link counter stayed constant during the clips, 100 on the baseline including startup links and 94 with the unregenerated build. This counts links, not distinct programs. Recheck the shipping budget after renewing the shader manifest. The change adds one uniform branch in the existing dome program and 98 gzip bytes in built sky.js. No new samples, draw passes or textures.

The film checker found no pops or jerks in either build. Mean flash area per 10,000 pixels rose from 7.66 to 7.76 (Embarcadero 6.91 to 7.39), confirmed by both flow methods from 4.25 to 4.21 overall. The strongest Embarcadero flash stayed at the ironwork against the skyline. These short software-rendered clips cannot establish phone frame times, loading memory or Safari behaviour. Run `node tests/fogvisibility.js` for the linear contrast and skyline limit checks.
