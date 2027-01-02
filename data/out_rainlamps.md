# Seeing a car in daytime rain and fog

[California Vehicle Code §24400(b–c)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=VEH&sectionNum=24400.) has two independent weather tests for cars. One concerns distinguishing people or vehicles at 1,000 ft (304.8 m). The other concerns weather requiring continuous windshield wiping. The [California DMV handbook on headlamps](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/introduction-to-driving/) calls for low beams when wipers are needed. Its [safe driving guidance](https://www.dmv.ca.gov/portal/handbook/california-driver-handbook/safe-driving/) also recommends low beams in rain and fog.

Rain in this game needs repeated sweeps with pauses between them (10 sweeps in 64 s in tests/rain.js). Reduced motion suppresses the animation. Rain and Fog assume 4,000 m and 600 m respectively for a black target against the horizon (weather.js and out_fogvisibility.md). Neither distance establishes how far a driver can distinguish a person. We follow the DMV guidance for both presets without assuming either statutory test has been met. The lights hold steady between strokes, in shelter and with reduced motion.

[Ohio driver training, p. 167](https://dam.assets.ohio.gov/image/upload/otso.ohio.gov/driver-training/DTO0108.pdf#page=167) explains why daytime running lights alone can leave a car dark from behind. We assume selecting low beams also lights the rear pair. [California §24600](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=VEH&sectionNum=24600.) addresses darkness. The coupe already has a thin red daytime guide by design (models/coupe.py). Traffic also retains some red lens emission in daylight (look.js).

In the [Columbus and Chestnut photo](https://s.hdnux.com/photos/01/20/73/16/21214139/13/rawImage.jpg) the towers fade while even the nearest cars show little spill on the pavement. The [KQED light rain photo](https://ww2.kqed.org/app/uploads/sites/10/2014/01/12224185344_df7d310391_o.jpg) shows the bright strip of sky on wet asphalt. Neither establishes which switches are on or supplies a photometric calibration.

## What changes

Only the existing glow and its wet reflection change. The faint existing exterior shade pools stay unchanged. The projected beams still run only at night. No new lens shader, exposure change or light pass. The coupe's high brake lamp is excluded from the stronger daytime tail glow until braking. The ordinary daytime, night and wet night settings retain their existing behaviour. Parked vehicles still use the original gate in vehicle(). Wreck.lamps still filters the player's damaged lamps and blind() filters traffic.

Assumed relative glow inputs before direction, distance, colour and display mapping, in Rain and Fog only. These are dimensionless. The sky sets Sky.sunny to zero, so the old player values are those after the shade response settles.

| Lamp | b0ab3cc | With change |
|---|---:|---:|
| Coupe front | 0.40 | 1.50 |
| Coupe tail / brake | 0.03 / 0.62 | 0.20 / 0.62 |
| Traffic front / flash | 2.00 / 1.50 | 2.00 / 2.80 |
| Traffic tail / brake | 0.42 / 0.62 | 0.42 / 0.84 |

Traffic already selected stronger lamps under a flat daytime sky. A warning flash actually made the front dimmer, and braking added less than half the tail glow. The flash now increases it and the brake input doubles the tail input. These ratios describe the additive component only.

## Matched views

Chromium SwiftShader, 844 × 390, `?test&ads=7&built`, tests/doctor/hook.js and page.js. Start mode 0, teleport to (278, 110), yaw 0, advance 130 frames, freeze Sim.step and disable other-car contacts. These are staged poses to compare lamps, not traffic decisions. Reset the coupe at that point with 2.4 m/s forward speed each step. Set the camera at x 276, 1.4 m above the street, z 119 looking north or z 101 looking south, aiming at (276, 110) at 0.85 m, vertical field 48°. Place two active sedans at x 274 and 276, respectively 15 and 30 m along the street from the camera. The nearer faces south with the flash held at 0.2 s, the farther faces north with brake held. All distances are along z to vehicle origins, before the step.

Settle 50 steps at each pose. Take 16 PNGs at 60 Hz in Rain north and Fog south, moving the camera forward 4 cm per step and closing each traffic distance by 6 cm. Use tests/film.py study() on the PNGs. Also take single frames Rain south, Fog north, Clear north and Wet night north.

First-frame 5 × 5 pixel means around (x,y) from top left, display codes out of 255. Use green for white, red for red.

| Lamp | Centre | Before | After |
|---|---|---:|---:|
| Coupe head, Fog south | 332,221 | 114.4 | 221.1 |
| Coupe head, Rain south | 332,221 | 86.1 | 195.4 |
| Coupe tail, Fog north | 540,209 | 84.8 | 106.0 |
| Coupe tail, Rain north | 540,209 | 59.9 | 80.7 |
| Sedan flash, Rain north | 375,198 | 177.0 | 253.4 |
| Sedan braking, Rain north | 433,173 | 155.2 | 166.3 |

The coupe's front rings have a visible white centre and the red line remains narrow. The near sedan's flash clips white at its centre. Reflections below the lamps brighten on wet asphalt without a broad cone. Some scene details differed between launches despite seeding. At the same coupe tail patch Clear read 60.8 then 61.5 and Wet night 90.5 then 88.1. Treat small differences as inconclusive.

The rain clip had two pops and one jerk in each build, with the jerk at the left edge near (40,226). Fog had none. Flash area per 10,000 pixels went from 24.13 to 24.05 in rain and 3.55 to 3.44 in fog, confirmed by both flow methods from 18.87 to 18.73 and 3.14 to 3.06 respectively. These short staged clips cannot establish flicker throughout the city.

Peak draws / triangles across the sample were 126 / 359,810 before and 124 / 359,002 after. No performance saving inferred. Built main.js grew by 80 bytes with gzip -n. The WebGL link counter held at 100 before and 94 after, including startup links. The latter build omitted the stale shader manifest. This does not measure distinct programs. Verify the shipping shader budget after integration. No Safari, phone timing or loading memory measurement.

Run tests/headlights.js for the visible lamps, damage, after-rain controls and unchanged projection, tests/indicators.js for the vehicle pass including parked cars and riders, and tests/rain.js and tests/windshield.js for the wipe behaviour.
