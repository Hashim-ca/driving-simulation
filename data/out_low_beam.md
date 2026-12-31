# The view from the driver's seat at night

On Second Street north of Townsend the old three pools of light left lane posts and the side of an approaching vehicle dark. A pool could also sit below a rise. The road now receives the same two beams as the car in front, the curb and people beside it. The rear lamps and the lights of traffic still use the cheaper pools.

## Geometry and assumptions

The coupe meshes in models/coupe.py put the two lights 0.632 m either side of centre, 0.606 m above the model datum and 2.012 m forward. The rendered body transform includes suspension motion. A damaged lamp stops projecting independently of the other one. These are model dimensions, not measurements of a real vehicle.

[IIHS headlight testing](https://www.iihs.org/ratings/about-our-tests/headlights) compares reach on both sides of a straight and on curves, and checks glare toward oncoming drivers. Their threshold is in lux. The game works in relative scene light. None of these coefficients represent measured lux or an IIHS rating.

- The assumed cut slopes down about 1.4 percent on the left and 0.4 percent toward the right shoulder, with a soft edge. Each lobe widens with distance. The longitudinal fade between 40 and 64 m limits distant light.
- The two lateral lobes share a central ray for incidence and softened inverse-square attenuation. Near-field saturation limits glare on a passing white car. An earlier trial washed out the bottom of that car and left a bright line across the curb.
- Night exposure opens with less sky visible above the street. This is an artistic exposure adjustment. Streetlight sources and probe costs are described in out_street_glow.md.
- The shader reuses the ambient pass and three four-component uniforms. No additional geometry, shadow maps or light passes. Like the street lamps, the headlights do not test for intervening objects. A wall or another car can let light through.

## Check

Run tests/headlights.js for the lamp centres, orientation, damage, and preset switches. Check the cockpit and chase views at x 278, z 110 facing north on Second in both night presets. Compare the road, the posts and the white vehicle as it passes. Return to clear daylight and check the light has gone.
