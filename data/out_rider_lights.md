# Bicycle lights after dark

From Second Street near Townsend the old night camera saw a dark rider with a car-sized patch of light on the road. The car lamp finder ignores lenses near the longitudinal centre line. All five rider models carry their small lamps there.

## Reference

* [The San Francisco Standard, Ride of Silence](https://sfstandard.com/2022/05/20/photos-ride-honors-people-killed-by-cars-in-san-francisco-there-is-so-much-power-in-that-silence/) shows compact red lights among cyclists in San Francisco. We use the photos for appearance only.
* [Testing of bicycle lighting](https://www.sciencedirect.com/science/article/pii/S2590198221000567) reports a preference for a strong steady front beam among the cyclists and road users tested. We chose a steady rear marker as well.
* For a sense of scale, [Knog's Plus pair](https://www.knog.com/products/plus-bike-light-set) lists 66 × 24 × 14 mm housings and 40 and 20 lumens for the front and rear. The game uses its own original lenses. The render colours are relative values and do not measure lumens.

## Game measurements and estimates

The lamp centres in main.js are taken from the outer faces of the lenses in the original street_vehicles.py models, in metres from each vehicle origin. The white lamp on the ordinary bicycle sits 0.975 m above its base and the red one at 0.870 m. Their world positions follow the pose of the frame, including pitch and roll.

The soft patch represents the bright part of the beam on the pavement. Its 4.5 m centre distance, 0.60 m half width, 2.5 m half length, colour and brightness are visual estimates. The halo uses 48% of the car halo padding. The fade over the last 18 m before the 55 m patch and 90 m lamp visibility limits is a rendering choice. The corners follow the road grade. The shared diagonal sits 45 mm above the higher of the ground and the rider surface at its centre, to clear crests and the paint that spans kerb cuts on Second. At steps this is an approximation. The bike uses the same wet reflection, depth test and batched draw as other traffic. Parked bikes stay dark.

Run `node tests/indicators.js`. Compare views looking both ways along the green lane on Second in clear, night and wet night. Check the light against the saddle and handlebar positions, especially when the wheels leave the raised strip.
