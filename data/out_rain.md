# After a shower

This is the same afternoon after the rain has stopped. Turn it on in Driving settings or append `?wet` to the address. The address wins over a saved choice. Test pages stay dry unless asked for wet roads. Changing the road reloads the scene. The sky button still switches instantly. In plain physics, fog alone uses the uniform dampness setting of 0.22 from the sky model. After rain takes priority, so toggling fog never reduces the same patch’s grip twice.

## Water under the car

These are design assumptions for this game. The water value is a fraction from 0 to 1, not a measured depth. The road and wheel code read the same noise tile in metres. A drying street has islands of dark asphalt, narrow drier tracks, broken reflections and a film along the gutter. The tracks and gutter are visual refinements. The wheel reads the underlying field. The reflection uses the car's existing view of the street, fades out with distance and blurs on rougher ground. It does not draw the city again. The door glass and unswept margins of the windscreen keep a few beads of water.

Each of the four contact patches samples the field independently, 120 times a second. At full wetness the combined force available for braking and turning on asphalt falls by 25% at a crawl, rising linearly to a 47% loss at 24 m/s. Stone setts lose another four percentage points, rails and plates twelve. These are assumptions. Only the overall stopping distance on fully wet asphalt was fitted to a track measurement. Damp spots interpolate. A wheel in the air produces no spray. The emergency brake for pedestrians and riders keeps its dry force budget, including when the rotors are hot and the pedal is already down. This is a game safety rule.

The tread leaves less rubber on a wet patch, smokes less and throws a short fan of spray into the wake. Nearby traffic uses the same field for spray. The sound of water at the tyres comes from the existing road noise, brighter and louder as more wheels cross water at speed. No extra samples or sound sources.

Drivers leave more time behind the next motor vehicle after a shower. The assumed extra gap grows from zero at 2 m/s to 0.35 seconds at 10 m/s, then stays there. This leaves queue spacing, pedestrian stops, cyclists and streetcars alone.

## Physical and visual references

[Tyre Reviews test reported by Motor1](https://www.motor1.com/news/603125/porsche-911-michelin-tire-test-two-sizes/). A rear-engined 911 Carrera on two different wheel sets slowed from 100 to 5 km/h in 33.03–33.18 m dry and from **80** to 5 km/h in 33.63–33.67 m wet. The game coupe in plain physics takes 32.15 m dry and originally took only 27.07 m wet. Adjusting the grip loss above brought the full-film wet stop to 33.61 m. The test interpolates the last physics step to cross the specified speed. The speeds differ between tests, so comparing the two lengths directly would misstate the loss of grip. The car, tyre, track finish and water depth differ from this city. Neither the lateral curve nor the mixed surfaces were measured in that test.

**Braking with one side on water.** Independent limits let the stronger side turn the car too quickly. See [automotive engineering lecture, §9, yaw moment reduction](https://www.euromotor.org/pluginfile.php/1477/mod_resource/content/0/pdf_script/lecture3.pdf#page=98) and [NHTSA on select-low regulation](https://www.govinfo.gov/content/pkg/FR-1995-03-10/html/95-5410.htm). The game compares the estimated loss on each side from the preceding step. During forward braking above 2 m/s, it backs off the stronger side by 60% of the difference at the front and 90% at the rear, as a fraction of that wheel's capacity. It cannot increase available grip. These fractions and thresholds are tuning choices. A continuous split still pulls the car toward the dry side. This approximates the effect of brake modulation without modelling hydraulic valves.

The [FHWA discussion of wet pavement, §2.6](https://highways.fhwa.dot.gov/safety/speed-management/guidelines-use-variable-speed-limit-systems-wet-weather/chapter-2-driver) describes how ruts and poor drainage retain water and why the thickness of the film matters more at speed. The drying field interpolates between the game’s dry grip and the track-based wet setting.

[Second Street project photographs](https://www.sfcta.org/blogs/celebrating-completion-second-street-improvements-project) show the cycle lanes, raised crossings and islands. [KQED’s light rain photos](https://www.kqed.org/news/124841/look-its-wet-outside-or-a-light-rain-falls-in-san-francisco) show how the surface catches the sky in irregular strips. Compare the seams, the edge of a repair and the low strip by the kerb at driver height. Avoid uniformly scattered round spots. See also [Jensen, Legakis and Dorsey, Rendering of Wet Materials](https://graphics.stanford.edu/~henrik/papers/egwr99/) on the difference between water in the material and water lying on top. Here, surface roughness and darkening approximate those effects, with an environment map for reflections.

## Repeat the checks

- `node tests/wetlook.js` compares the wheel samples with the tile sent to the graphics chip, including across the texture seams. On a flat road with 48 different starting points in the city's water field, stops from 60 mph ranged from 38.52 to 42.29 m and averaged 40.21 m. All 48 emergency stops matched the dry 30.11 m.
- `node tests/delivery.js` compares the space drivers leave behind the same van on dry and wet streets.
- `node tests/rain.js` brakes on uniform surfaces and tests a steady, full-steering turn near 40 mph with stability control off. Its effective radius grows from 29.11 m dry to 35.71 m damp and 47.22 m wet. It also checks left and right contact independently and tries the controls with browser storage blocked.
- `QUERY='&wet' python3 tests/spots.py dist shots/wet` renders the usual places. Leave out QUERY to repeat them dry.

On the flat test road the simulated car stops from 60 mph in 30.11 m dry, 37.64 m at half wetness and 50.74 m at full wetness. These are outputs of the model. The test with all four tyres on steel is a stress case. There is no hydroplaning model.
