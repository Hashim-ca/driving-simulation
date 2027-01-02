# Rain from the driver's seat

The glass used to gain the same number of beads per second at a stop and on the move. A moving car also intercepts rain through the front projection of the glass. The blade still starts at the same bead density.

## Evidence

- [Gunn and Kinzer (1949)](https://doi.org/10.1175/1520-0469%281949%29006%3C0243%3ATTVOFF%3E2.0.CO%3B2) measured drop terminal velocities in still air. As a cross-check, the [Atlas fit to their data, section 8.2](https://studylib.net/doc/27874353/doppler-radar-and-weather-observations) gives 9.65 − 10.3 exp(−600 D) m/s with diameter D in metres. At the representative 0.0015 m chosen in weather.js this gives 5.46 m/s, rounded there and here to 5.5. A shower contains a range of sizes.
- [Rabiei et al. (2013), equation 6 and figure 8](https://hess.copernicus.org/articles/17/4701/2013/hess-17-4701-2013.pdf) give the flux on a moving inclined collector relative to a horizontal reference. Their rotating optical sensor showed an initial rise up to about 20 km/h and then a tendency to level off. They discuss shielding and apparatus effects. We use the geometric prediction. Its high-speed extension is an extrapolation, and their rig did not measure this car's wipe intervals.
- [David Burch's windshield footage](https://www.youtube.com/watch?v=Mv1wJizRZ-Q) includes stops and travel at about 12 knots in 0.1 inch/hour rain, per the author. In the [reference frame](https://i.ytimg.com/vi/Mv1wJizRZ-Q/hqdefault.jpg) the road is legible through scattered beads with more water along the lower edge. This is a visual check only.

## Geometry and limits

Measured on the game model at 2e6f5b1. Decode the glass positions in models/cars/cabin.glb with the node scale and translation. Keep front vertices (blue channel zero) inside cbWiper's 0.721 m radius, ahead of the parked blade and behind its far position (cbAhead at (1, 0) positive and at (−0.119, 0.993) negative). Fitting y against z with an intercept over those 123 vertices gives 0.4735 m rise per metre of run. Use 0.47, about 25° above horizontal, as one slope for the curved pane.

For angle θ from horizontal, inward flux per unit area is proportional to 5.5 cos θ + v sin θ. Divide by the parked value on the same glass (5.5 cos θ) and accumulate dt × sky exposure × max(0, 1 + v × 0.47 / 5.5). Both speeds are in m/s. P.speed comes from car.speed, velocity projected on the car's forward axis. Reversing reduces collection to zero by about −11.7 m/s and never removes existing drops. This approximation ignores lateral slip, pitch, the small wind in the streak renderer, airflow around the car, runoff and road spray.

Five equivalent parked seconds, the shelter ramp, the reduced-motion pattern and the two 0.7 s strokes are existing game choices. Full exposure gives a predicted fill time of 5 s parked, 3.50 s at 5 m/s, 2.47 s at 12 m/s and 1.59 s at 25 m/s. Add 1.4 s for a full cycle and allow for frame boundaries. Accumulation pauses during the sweep. Clamping at five keeps the last frame's excess from adding beads during the outward stroke. Cabin.wipes still cues both sounds.

Run `node tests/windshield.js`, `node tests/rain.js` and `node tests/weather.js`.

## Matched check

Chromium with SwiftShader, 960 × 540, test page with `?test&built&ads=7`, automatic updates off. Start in the seat at (276, 60), yaw zero, settle for 65 dry frames at 30 Hz. Run rain for 60 frames parked, clear for one frame, reset to that pose and run 60 rainy frames setting world z velocity to −12 m/s before each step. These are controlled poses for comparison, not a traffic test.

After two seconds the parked glass reads 2.00 equivalent seconds in both builds. At 11.97 m/s it reads 2.00 before and 4.04 after. The extra beads are easiest to see against the van and road. The new sweep starts by 2.50 s. Both builds drew 96 calls and 244,452 triangles parked, 102 and 316,810 moving, with 94 linked programs and no links during these samples. Minified cabin.js grew by 50 bytes. The extra arithmetic uses the existing uniform. Software rendering slowed in both runs, so these counts do not establish phone frame time.
