# Working on SoMa Drive: a guide for coding agents

Read the whole page before you change anything. Most of it was learned by breaking something. Why the game is built this way is in [docs/DECISIONS.md](docs/DECISIONS.md).

## What this is

A driving game of a real piece of San Francisco (SoMa, South Park, South Beach) that runs in a **phone browser** ([play it](https://www.hashimkhawaja.com/drive-around-soma)): PlayCanvas 2.24.2 on WebGL2, plain JavaScript, no framework, no bundler. Cars and people are made by Python scripts. Streets, houses, textures and nearly every sound are made by code while the game loads. There are no photos or bought models in it. Recordings of real things are welcome for sounds since 31 December 2026 (the owner's wish): only CC0 or CC BY, through `scripts/sound/make.py`, credited in THIRD_PARTY.md, and always with the synthesized sound to fall back on. The target is Safari on an iPhone.

Good means that it looks and behaves like the real place on an ordinary afternoon (22 December, 13:20). If you can choose between adding something and removing something false, remove.

## Five minutes to a running game

```bash
npm install                      # Node 20 or newer, nothing else
npm run build                    # dist/, about 2 s; the first time a minute or two, silent, while 138 models are packed
npm test                         # every check that needs no browser; must end with exit code 0
npm start                        # serves http://localhost:8080 and builds again on every change
```

Usually one test at a time is enough: `node tests/check.js map`, `node tests/damage.js`. Which one belongs to what: see "Map".

**Pictures without a graphics chip.** Chrome's software renderer draws the game correctly, only slowly (30 to 60 s to load):

```bash
pip install playwright && playwright install chromium      # or CHROME=/usr/bin/google-chrome in front of the commands
npm run build
python3 tests/spots.py dist shots/new                       # eight standard places, shots/new_2nd.jpg and so on
python3 tests/spots.py dist shots/new my.json               # your own: [["name", x, height, z, look at x, height, z, field of view], ...]
python3 tests/shot.py "S.start();S.tp(276,60,0);for(let i=0;i<50;i++)S.frame(1/30)"     # runs a line in the game, then shots/shot0.png
```

Then **look at the pictures.** Numbers don't prove a look. `tests/shot.py` prints many lines "Vertex attribute [...] is not present": the debug engine says that about instanced cars; they are harmless (`| grep -v "Vertex attribute"`).

**Frame:** meters, y up, +x towards the bay, +z towards King Street; cars face -z, positive steer is left. 4th Street x = -277, 3rd 0, 2nd 276; Bryant z = -256, Brannan -63, Townsend 129, King about 250. In `src/city.json` lengths are whole centimeters.

## Map: which file does what, and which test holds it

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has every file. The short way in:

| You want to change | Files | Then run |
|---|---|---|
| How the car drives | `src/car.js`, `road.js`; thumbs and keys `touch.js` | `tests/check.js`, `real.js`, `dynamics.js`, `gears.js`, `pedal.js`, `hands.js`, `thumb.js`, `endure.js` |
| Crashes and damage | `damage.js` (laws), `car.js` (contact), `dented.js` `wreck.js` `bodies.js` `broken.js` (looks), `debris.js`, `smoke.js`; what the player is told `hurt.js` | `tests/damage.js`, `hurt.js`, `blows.js`, `crash.js`, `broken.js`, `dented.js` |
| Camera and the driver's head | `main.js`, `lurch.js`, `cabin.js` | `tests/feel.js`, `arms.mjs` |
| Sound | `audio.js` | `tests/sound.js`, `acoustics.js` + `acoustics.py`, `mix.js` |
| Traffic, signals, people's behavior | `sim.js`, `folk.js`, `life.js` | `tests/clear.js`, `riders.js`, `traffic.js`, `flow.js`, `across.js`, `folk.js`, `walk.js`, `check.js map` |
| Roads, curbs, paint, lawns | `ground.js` | `tests/flat.js`, `clash.js`, `layers.js`, `potholes.js` |
| Houses | `buildings.js`, `heroes*.js` (by hand), `walls.js`, windows and the surface of walls in `light.js` (`RELIEF`) | `tests/holes.js`, `panes.js`, `clash.js`; `walls.py` (is a wall as bright near by as it was?) |
| Shops, signs, billboards | `shops.js`, `tech.js`, `posters.js`, `ads.js`; lists in `data/` | `tests/check.js map` |
| Street furniture, litter | `street.js`, `detail.js`, `posts.js`, `clutter.js`, `lived.js` | `tests/stand.js`, `posts.js`, `walk.js` |
| Trees | `plants.js` | `tests/plants.js` |
| Light, sky, exposure, shade | `light.js`, `sky.js`, `look.js`, `shade.js`, `ownshade.js`, `weather.js` | `tests/exposure.js`, `weather.js`, `mirror.js`, `ownshade.js` |
| Start and downloads | `index.html`, `load.js`, `builder.js`, `paint.js`, `shaders.js`, `keep.js`, `crate.js` | `tests/builder.js`, `crate.js`, `sight.py`, `packed.py`, `order.py`, `doctor.mjs` |
| Sharpness and reach of detail by phone | `pace.js` (what it can do), `tune` and `spend` in `main.js` | `tests/pace.js`; with `?test` nothing changes by itself, `SOMA.pace.work = 0` to `4` sets it |
| Map and way finding | `nav.js`, `route.js`, `places.js` | `tests/route.js` |
| Shapes of cars and people | `models/*.py` (needs Python 3.13 and `requirements.txt`) | `models/viewcars.py`, `models/pview.py`, `tests/spots.py` |

`tests/town.js`, `crowd.js` and `world.js` load the whole city in Node, without a browser: build your own checks on them.

## Hard rules

1. **A view costs at most 350 draw calls and 900,000 triangles, anywhere.** `python3 tests/shot.py tests/scenes/perf.jsx` prints both at seven places. Normal is 100 to 160 draws and 280 to 760 thousand triangles.
2. **Fewer than 96 shader programs**, or Safari forgets a third of them. **None may be made after the start**: that is a visible hiccup. Differences that are a number belong in a uniform, not in the text of a shader.
3. **`src/shaders.json` must fit the code.** Nearly every change in `src/` makes it stale; `node scripts/mark.mjs` says so, the build then leaves it out (right, but slower to start) and `npm test` stops at its first step. Renew it last, once: `npm run shaders` (needs Playwright). In a team only one person does that, after joining.
4. **After moving or adding anything on a pavement**, and after changing houses at the street: `node tests/walk.js --write`. It writes what stands in people's way into `src/city.json` (`ways`). Without it people walk through things.
5. **People are never hit, hurt or shown hurt.** They see the car, hesitate, step back, jump clear; if that is not enough the car is braked (`Sim.save`). `node tests/clear.js` holds it.
6. **Own designs only.** No maker's body, face, badge or interior; no logos; no photographs, textures or models from elsewhere; sounds see above. Published *numbers* (sizes, weights, gear ratios) are facts and welcome. Real places appear in ordinary lettering.
7. **Facts need sources.** Notes in `data/` and `docs/` mark every number: measured, published, or assumed. Never write down private residents.
8. **Nothing pops, flickers or floats.** What appears or changes detail while driving goes through `src/fade.js`. Two surfaces need at least 15 mm between them, more if seen from afar.
9. **Peak memory while loading under 230 MB** (`tests/diag.py`); phones close the page otherwise. No garbage per frame in anything that runs while driving.
10. **Fixed steps**: physics runs 120 times a second and is deterministic. Never let a frame's length into it.

## How to prove a change

1. **Same place, old and new.** Build the old state into another folder (`git worktree add ../old HEAD~1`, link `node_modules`, build there), run `tests/spots.py` on both with one list, lay the pictures side by side, zoom in. Choose the distances a driver sees: 3 to 40 m.
2. **Movement.** `python3 tests/film.py dist shots/film` films 16 pictures in a row and reports flashes, pops and jerks between them, with the thing that causes them. `--old=<folder of the old film>` prints old beside new.
3. **Cost.** `node tests/doctor.mjs dist ../old/dist --cost` (4 minutes a build): bytes, start, memory, draws, triangles, pixels against the old build. `tests/work.py` counts what a picture asks of the graphics chip, without a clock. On a phone a pixel costs about thirty times what a corner does.
4. **Behavior.** Run the node tests above. They print numbers. Compare those with the numbers from before your change, because "ok" only means within limits.
5. **Safari.** `python3 tests/webkit_drive.py` drives in Safari's engine (`playwright install webkit`). A real iPhone still differs.

Say what you didn't check. Timings from a busy machine lie, so alternate old and new, or count instead.

## Traps

- **One `//` in the middle of a long line eats the rest of it.** Many lines here are long, and this has happened five times: it once switched off the sky, once the exposure. Inside a line use `/* */`; after an edit run `node --check src/file.js` and look for what has vanished.
- **A worker knows only the scripts it is given.** The list stands in `src/builder.js` (and `paint.js`). A builder that uses a new file without adding it there falls back to defaults: once the whole ground lay 2.1 m off.
- **State the city builder keeps must be handed over** from the worker to the page (`City.save`). `tests/builder.js` finds what is missing; it once was the roughness of the road, which no picture shows.
- **The engine passes an array to a shader only when `setValue` is called again.** Changing the array in place does nothing. Once every reflection looked from where the car had started.
- **Vertex colors are often no colors.** On panes, metal, cars and people their channels say what a thing is made of or which window it is (`Face.glass` in `buildings.js`, `wear.js`, `light.js`). Read the comment before you write one.
- **Stored numbers go through sRGB.** What a shader decodes with the exact curve must be stored with the exact curve, not with `x ** (1 / 2.2)`: neighbours in a table swap otherwise.
- **Whole numbers in shaders drift.** Pass a kind as a middle of its range and compare with a margin.
- **A camera inside a house shows a gray plane**, because walls are drawn from outside only. Before hunting a bug, move the camera.
- **Pose and render in one step.** In a stepped page call `GO(1)` and `SOMA.app.render()` inside one `evaluate`, or the animation has moved on. After moving the camera run some 30 steps: culling belongs to the old place.
- **A build may carry the finished city** (`models/city*.png`) if one that fits lies in the cache. It is taken only on a slow phone and a fast line, so say which way you measured: `?built` builds, `?packed` unpacks, `Builder.from` tells. `npm run test:city` (ten minutes) holds all of it; run it before a release that carries the city.
- **Billboards are dealt anew on every visit.** `?ads=7` in the address deals the same ones: use it for comparisons.
- **The seat view has its own depth range** (`VERT` in `cabin.js`): anything nearer than 20 cm must use it.
- **A change of the sky or the sun** needs a new mirror picture (`python3 scripts/light/mirror.py`; `tests/mirror.js` tells) and, for a new hour, a new light bake (`scripts/light/export.py`, then `bake.py`, about an hour).
- **Finished files lie in three caches**: `node_modules/.cache` (packed models), the browser's storage (`keep.js`), `$DOCTOR_HOME`. All are named by content; if something looks stale, open a fresh browser profile first.
- **`git diff` hides `src/city.json`** on purpose (one line, 2.7 MB). Conflicts in it are solved list by list, never by hand in the text.
- **Exposure adapts.** A dark picture may be an eye that has not opened yet: let the game run two seconds before you judge brightness, and never brighten a texture to mend the light.

## Working with several agents

This repo was built by up to fifteen agents at once, and these are the rules that made it work.

Give each agent its own worktree and branch, and a list of files it owns. Two agents never own the same file. If one needs a line in somebody else's file, it says so and keeps it to that line. Nobody reformats or renames in files others are working on.

Everybody starts from the same commit. One agent merges, renews `shaders.json` and `ways`, runs all tests and releases. Merge early and often: a branch that lives a day conflicts with everything.

A hand-over says what you see now, shows the old picture next to the new one, and names the cost and what wasn't tried.

Have an agent that built nothing judge the pictures against photos of the real street and name what looks worst. The ones who built a thing are bad at seeing it. The first blind test put four photos next to four frames of the game, and the critic found every frame within a second.

On a shared machine, run browsers and long tests one at a time (`flock /tmp/lock <command>`). For `doctor.mjs`, `DOCTOR_QUEUE` names a script that does that.

## Where the knowledge is

- [docs/README.md](docs/README.md): the index of everything written, by subject
- `data/out_*.md`: what was looked up, with sources, what was tried and thrown away. Search there before you research: `grep -ril "brick" data docs`
- the first lines of each file in `src/`: what it is and what to call

## Words used here

| Word | Means |
|---|---|
| hero | a building modelled by hand (`heroes*.js`); all others come from outline, height and material |
| near, `_mid`, `_lo` | the three levels of detail of a model |
| ways | places on the pavement that people must walk around |
| the bake | light thrown back by streets and walls, worked out ahead into `src/light.json` |
| warm-up | drawing everything once behind the loading screen, so that no shader is made later |
| the mirror | the small moving picture of the street that paint and glass reflect (`look.js`) |
| mark | a fingerprint of the code that a finished file was made from |
| knock, blow | a contact with something; `car.knocks` lists the last eight |
| psm | the stability control of the car; `play` is a slide the player wants |
| own shade | the shadow of the player's car, in a map of its own |
| dt | one step: 1/120 s in the physics, a frame elsewhere |
