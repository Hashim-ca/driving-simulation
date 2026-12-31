# How it fits together

`src/index.html` loads the engine and then the scripts below as plain `<script>` tags, in an order that matters. Each file defines one global (`Car`, `City`, `Sim`, `Shops`...). `main.js` starts everything.

**Frame:** metres, y up, +x to the bay, +z to King Street. Cars face -z, and positive steer turns left. In `city.json`, map coordinates are whole centimetres.

## Startup

What waits for what (`boot()` in `main.js` is the place to read):

1. **Downloads** begin with a small script at the top of `index.html` (`EARLY`), before the engine is read: the map, the shader texts, then the bundles, six at a time. `load.js` takes the pieces over.
2. **Workers.** One unpacks the bundles (`load.js`, `unpack.js`), one or two work out the city (`builder.js`): from four processors on a second one draws the ground, grows the trees and packs the finished meshes, which takes the first one, for whom the page waits, about a third of its work off. If a worker is not to be had, the page does the same work itself, with the same result. A release may carry the finished city (`CITY` in `scripts/site.mjs`): then a phone that would build for long on a line that is fast unpacks it instead (`Load.choose`, `crate.js`). It begins to drive with the first of two files; the meshes in the second take their places where nobody is looking (`Builder.fill`, `Seen.place`). Whatever goes wrong with the files, the worker builds.
3. **On the page four tracks take turns**, about 24 ms each (`steps`, `pause`): the city on its way to the graphics chip, the garage (cars, player, cabin, people, trains), the baked light, the first shaders.
4. Then sky, water, traffic, which need the finished city. Then `City.release` gives back what only building needs, and `warm()` makes the rest of the shaders.

**What a release costs.** `scripts/site.mjs` gives every file a folder named after its own contents, which a browser may keep for good; the cars travel one bundle a kind, the people in three. So whoever comes back loads what has changed and nothing else. What the workers have worked out stays in the browser (`keep.js`) under a name made from the worker's own code and the map: a release that changes neither finds it still there. `python3 tests/timeline.py OUT.json BUILD,BUILD` shows a start step by step, by thread; `python3 tests/site.py FOLDER PATH` opens the site as it is served.

**Programs.** Keep them under 96 (`npm run shaders` says how many): Safari's graphics process forgets a third of them at the 97th. What differs between two materials by a number belongs in a uniform, not in the text: all fronts with a picture (`f_*`) are one program, `lt_K` says which kind.

Two rules that were learnt the hard way. A worker is done before the page is: wait for the last thing taken, not for the last thing sent. And a worker knows only the scripts it is given: a missing one must stop it, never let it go on with a default.

`tests/order.py` starts the game in forced orders and compares the result.

`scripts/build.mjs` packs every `.glb` into a `.json` file (`scripts/pack.mjs`, undone by `src/unpack.js`): about a quarter less to download, bit for bit the same model. JSON, because some static hosts only serve known web file types. It also writes the file sizes into `index.html` for the loading bar. And it makes `dist/test.html`, the same game on the debug engine, used by the tests.

## Files

| File | Job |
|---|---|
| `media/scenes.json`, `media/posters.json` | Loading screen: pictures, their cut-outs, focus and a tiny preview (`tiny`) that becomes part of the page; names of the places and their colour. To add a poster, add it to both. The screen itself is `#menu` in `index.html`: the game tells it how far it is with `PROGRESS(share of the time, end of this step)`, and `NETFREE()` once its own files are in, after which further posters may load |
| `type.js` | Loads the typefaces (`media/fonts/`), and decides how each shop's name is lettered: face, colour, how the sign is made |
| `main.js` | Engine setup, player, camera, pickups, controls, minimap |
| `load.js` | Downloads, the unpacking worker, second tries |
| `crate.js` | Unpacks the finished city. `scripts/crate.mjs` makes it, `scripts/measure.mjs` measures letters for it. `node tests/crate.js` proves that it is the city a phone builds, `tests/sight.py` that nothing is missing where one looks, `tests/packed.py` that broken files do no harm |
| `keep.js` | Keeps what the workers have worked out (city, pictures) in the browser, so that the next visit takes it from there. `python3 tests/shelf.py dist` proves it is the same |
| `pace.js` | What this phone can do, measured by its pictures: a ladder of sharpness, reach of detail, shadow and view, climbed and left one rung at a time. `main.js` spends it (`tune`, `spend`); `node tests/pace.js` plays it through |
| `gauge.js` | The hidden smoothness gauge: five taps on the street name (or the key G) show pictures a second, hitches, script time and start time of this very phone. `python3 tests/gauge.py dist` tries it |
| `lab.js` | What a picture costs on this very phone, part by part: the button in the gauge. Draws the same picture with something left out and waits for the chip each time |
| `swag.js` | The labels on people's backpacks: company names in plain lettering and a few jokes |
| `walls.js` | What makes a house front more than a plane: sills, pipes, meters, vents, footings, the relief of doors and shutters, found by scanning each wall |
| `posts.js` | The slim posts of the bicycle lanes and on the noses of the islands: where they stand, how they bend under the player's car and swing up again. In nobody's list of obstacles |
| `reports.js`, `reports_list.js` | What people reported to the city's 311: potholes, dumped things, rubbish, tags. The list that comes with the game (`npm run reports`), the one small question for newer ones, the words and the dots on the map |
| `detail.js` | Street furniture in full from close by: poles, meters, cans, boxes, benches, litter. One instanced mesh a kind over the plain shapes of `street.js`; grain, rust, screens and notices are worked out in the shader |
| `unpack.js` | Turns the packed model files back into `.glb` |
| `resolve.js` | Resolves the `#include` and `#if` lines of a shader before the engine does, without copying the text each time |
| `shaders.js` | Begins all shader programs as soon as the engine stands, from their finished texts in `shaders.json` (`npm run shaders` renews it); programs with the same text are made once |
| `car.js` | The player's car: rigid body on four sprung wheels, tire curve, load transfer, wing, engine and 8-speed gearbox, stability control and slides on request, 120 steps a second. `node tests/dynamics.js` prints what it does at the limit; the road figures are in `data/out_drive.md` and `data/out_widebody.md`; `node tests/endure.js` drives it wildly for twenty minutes |
| `hurt.js` | Shows what is broken on the player's car: the bent metal itself from above (`Dented.above`, drawn in the worker), dents coloured by depth, lost parts red. A tap says in words what that does to the drive. `node tests/hurt.js` holds every line to its cause |
| `touch.js` | Steering slider and pedals under two thumbs, and what a key does to a pedal. `node tests/pedal.js` holds speeds with a trembling thumb, `node tests/thumb.js` drives routes; numbers in `data/out_feel_feel.md` |
| `road.js` | What lies in the road under each wheel: worn asphalt, patches, covers, slabs, rails, in millimetres. Felt, not seen |
| `sim.js` | Signals, traffic, buses, trains, pedestrians, parking control |
| `beats.js` | Where and when parking tickets are written: sums by block and hour from the city's open data. Written by `npm run tickets`, not by hand |
| `folk.js` | How people move when the player's car comes too close: quick steps, a jump clear, a start, a look, gestures. Worked out for each picture from feet that stand still, no stored clips. Who does what is decided in `sim.js`; facts and tests in `data/out_feel_folk.md` |
| `audio.js` | Engine, wet and dry tires, city and trains. Wildlife and the tram bell use recordings with synthesized fallbacks |
| `city.js` | Turns `city.json` into the world and calls the builders below |
| `ground.js` | Roads, paint, kerbs, sidewalks, tracks, seawall |
| `buildings.js` | Ordinary buildings, from footprint, height and material |
| `heroes*.js` | Buildings modelled by hand, one entry each, by building id |
| `shops.js` | Shopfronts, signs, awnings, lit rooms. What one sees through the glass of all other houses: `docs/windows.md` |
| `tech.js`, `tech_list.js` | Signs of tech offices. The list is generated from `data/out_tech.json` |
| `posters.js` | Posters, banners, window lettering |
| `ads.js` | Billboards, platform and shelter panels, pasted rows, ads on buses and trucks. Real companies: name and one plain line, sources in `data/out_ads.md`. The rest is satire about invented ones |
| `life.js` | Scenes on the pavement: lines, tables, benches, deliveries |
| `street.js` | Lamps, signals, signs, meters, wires, stops |
| `lots.js`, `lots_data.js` | Parking lots and garage entrances |
| `plants.js` | Trees, palms, shrubs, grass ([plants.md](plants.md): measured colours, and traps) |
| `animals.js`, `trains.js`, `water.js`, `sky.js` | What their names say |
| `weather.js` | Golden hour (16:00 PST, its own baked light loaded on demand), night/dusk (17:30 PST, lit windows, streetlights and headlights), fog and rain on request: other numbers and small pictures for sky, haze, ambient light and mirrors, no other shader: the falling drops are drawn by the program of the lamps' glow. `Weather.wet` (0 to 1) is the one number for a wet road: the ground darkens and shines by it (`gWet` in `ground.js`) and mirrors the same small picture of the street as the car's paint (`Look.WET`); in dry weather one comparison is all it costs. `node tests/weather.js` |
| `smoke.js` | Tyre smoke, exhaust vapour of the player and traffic, their shadows (one draw); rubber on the road (one more). `smoke_puffs.js` holds the four puffs, made by `scripts/smoke/bake.py` |
| `look.js` | Car paint, glass and lamps, and the moving picture of the street they mirror (how it stays smooth: `data/out_fast_mirror.md`) |
| `cabin.js` | The inside of the player's car in the driver's-seat view: materials, sun patches, hands, screens, the driver's head. Loads after the first picture |
| `edge.js` | The purple wall at the end of the map |
| `route.js` | The way from the car to any place: a network of lanes out of `Sim.links` and the alleys, the quickest way (A*), what to say at each turn, following the car along it. No page and no pictures in it. `node tests/route.js` |
| `places.js` | Where one can go: shops and offices of the city map, sights and parks by hand; forgiving search |
| `nav.js` | The big map (it opens out of the small one and the game stands still meanwhile), choosing a goal, and the guidance on the drive. Made when it is first opened, nothing of it runs before |
| `ownshade.js` | The shadow of the player's car, in a small shadow map that travels with it: in the city's map, which lies still on the ground, its edge jumped by up to 3 cm in every picture |
| `shade.js` | Contact shade: how much of the sky a pole, a box or a slab hides from the ground round its foot, for all that stands still, and the material for what moves (`sky.js`). Measured against photos: `data/out_real3_light.md` |
| `fade.js` | Dissolves between levels of detail, so nothing pops |
| `far.js` | What stands beyond the streets: the towers of Rincon Hill, downtown and Mission Rock (one mesh, one draw, fronts from one small picture with mip levels, shade of the neighbours worked out once), the hills behind the city. The high cloud is a picture, `media/cirrus.jpg`, made by `scripts/sky/cirrus.py` |
| `textures.js` | Every surface texture, drawn in code |

## Models

| Script | Makes |
|---|---|
| `coupe.py` | The player's car: a wide-body rear-engined coupe. `cars.py coupe` calls it |
| `cars.py` | Modern traffic, robotaxis |
| `cabin.py` | The cabin as the driver sees it, with its baked light. Measures the windows on `coupe.glb`, so run it again when the body changes |
| `hand.py` | The driver's hands for `cabin.py`: the MakeHuman hand with joints that bend within a person's limits, solved so that it closes on the wheel and the selector, and a small picture of its creases, veins and nails. The file holds the grip on the rim; the game turns fifteen finger bones to get to the other poses |
| `street_vehicles.py` | Bus, trucks, coach, scooters, bikes, riders |
| `riders.py` | Takes finished people from `people/`, bends them on to the bikes, scooters and the moped, and bakes their colours into the vehicle, so a rider costs no extra draw. After rebuilding people, run `street_vehicles.py cyclist cargobike ebike_r moped_r scooter_r scooter_h` |
| `trains.py` | Light rail car and commuter train |
| `animals.py` | Dogs, birds, seals |
| `mkpeople.py` | People. `cast.py` says who they are, `pface.py`, `phair.py`, `pcloth.py` and `pmove.py` make face, hair, clothes and walk, `pstrap.py` keeps the straps of bags on the trunk |

Cars come in three levels: `name.glb` near, `name_mid.glb` and `name_lo.glb` farther away. The middle one has panes of real glass and a plain cabin behind them, so that a car does not turn into one with black windows while one looks at it. On a phone the change to it lies at about 27 m (22 to 40, by what the phone can do), the next at about 78 m (`reach` in `main.js`). The scripts give the same file every time, so a change in a `.glb` always means a change in a script.

## What a picture costs

`python3 tests/work.py dist out.json`, then `python3 tests/work.py --table out.json group` counts the work of one picture, draw by draw, without a clock: corners times arithmetic, pixels times arithmetic and texture reads. Give two builds with a comma between them to compare. It counts from the texts the game really sends; `MARKS` in it names the parts of a shader that only some pixels go through.

`python3 tests/pieces.py dist reference` counts what of the standing city is drawn from ten places to four sides and fails where it is less than in the reference build (about two minutes for both). The reference must have the same city.

Rules that came out of it: on a phone pixels cost some thirty times what corners do. Solid things count once, where they are seen; whatever has holes, coverage or lets light through counts as often as it is painted, and that is above all leaves. So the leaf shader takes haze and the light of the open place from the corners of each card (`CORNERS` in `plants.js`). A part of a shader that most pixels do not need stands in an `if`. And nothing is sent that a house hides: `Seen.hidden` for things, `Seen.shades` for their shadows.

**What is sent besides.** Writing a texture that an unfinished picture still reads makes Safari's page wait for the chip, so bones and the cabin's screens take turns between several textures (`bones` in `main.js`, `draw` in `cabin.js`). Lists of cars, shadows and trees that are the same as last time stay where they are (`lists` in `main.js`): of about 38 a picture, 10 to 20 go. The picture for the mirrors is drawn only while one of the three glasses is in view (`Cabin.mirrors`); upright, looking ahead, none is. `python3 tests/rest.py dist` holds the first two.

## Poking at it

Open `http://localhost:8080/test.html?test`. `SOMA` in the browser console has the car, the simulation and `SOMA.tp(x, z, heading)` to jump anywhere. `?test` also stops the game from lowering its picture quality on slow machines. `SOMA` is there on the normal page too.
