# SoMa Drive

Drive through a real piece of San Francisco in your phone's browser. It's about 10 MB, and there isn't a single photo in it.

![A black sports car on 2nd Street in San Francisco's SoMa, brick warehouses and autumn trees on both sides, two people on the pavement](docs/img/2nd-street.jpg)

**[Play it](https://www.hashimkhawaja.com/drive-around-soma)**, best on a phone. It also runs [on your own machine](#quick-start).

I made this for fun, out of curiosity, and to find out how far a phone browser can be pushed. The streets, the 517 buildings and the 2,056 trees stand where the city's open data says they stand. Nearly everything you see and hear is computed from that by code, mostly while the page loads. All pictures here come straight out of the game.

I didn't type most of it. I directed AI coding agents, up to fifteen at a time. I set the goals, judged what came back, threw out what wasn't good enough and decided what shipped. How they work here is written down in [AGENTS.md](AGENTS.md).

| | |
|---|---|
| ![The Embarcadero with palms, a tram and the Bay Bridge](docs/img/embarcadero.jpg) | ![The driver's seat: hands on the wheel, 2nd Street ahead](docs/img/drivers-seat.jpg) |
| ![South Park: lawn, a bench, the play sculpture](docs/img/south-park.jpg) | ![After a collision: folded hood, splinters on the pavement](docs/img/crash.jpg) |

## The interesting problems

**Safari forgets shaders.** It keeps the compiled code of at most 96 programs and drops 32 of them at the 97th, which freezes the picture while you drive. The game had more than that. Now it stays below 96, and all of them are finished before you can move.

**An engine without a recording.** The engine, the road under the tires and the echo between houses are math. A few things around it, such as birds, bells, horns and the squeal of tires, are [recordings](THIRD_PARTY.md#recordings). A test holds them against 59 published laws of acoustics. The first run kept 36, now it's 58.

**Crashes that add up.** 282 test crashes check in every physics step that no energy appears from nowhere. Into a wall at 35 mph the nose ends up 51 cm shorter and the force peaks at 42 g. Real cars: 45 to 61 cm, 38 to 44 g on average.

**You can't hit anyone.** People see you coming, step back or jump. A test drove at them on purpose 2,000 times and touched nobody.

**Shipping the finished city would be slower.** The meshes are 22.6 MB zipped, the map they're made from is half a megabyte. So your phone builds San Francisco itself.

**It was built without a graphics chip.** I couldn't time a frame, so a tool counts the arithmetic and texture reads of every draw instead.

The reasoning behind these, with what I tried and what it cost, is in **[DECISIONS.md](docs/DECISIONS.md)**.

## The charts

These are measured on the game's own code. `npm run charts` draws them again.

The engine, pulled through its gears. Each bright line is a tone of the exhaust. It climbs with the revs and drops at each shift.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/engine-spectrogram-dark.svg"><img src="docs/charts/engine-spectrogram-light.svg" width="640" alt="The engine, pulled through its gears"></picture>

Four minutes of hard driving, one dot every tenth of a second. Braking takes grip away from turning, so the dots stay inside a circle.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/friction-circle-dark.svg"><img src="docs/charts/friction-circle-light.svg" width="640" alt="Four minutes of hard driving, one dot every tenth of a second"></picture>

Into a wall at 35 mph, next to published crash tests of real cars in gray.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/crash-pulse-dark.svg"><img src="docs/charts/crash-pulse-light.svg" width="640" alt="Into a wall at 35 mph, next to published crash tests"></picture>

What a first visit downloads. The city kept growing, and packing paid for it.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/download-size-dark.svg"><img src="docs/charts/download-size-light.svg" width="640" alt="What a first visit downloads"></picture>

<table>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/road-tests-dark.svg"><img src="docs/charts/road-tests-light.svg" width="400" alt="The car against published road tests of real ones, measured the same way"></picture><br><sub>The car against published road tests of real ones, measured the same way.</sub></td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/gear-sawtooth-dark.svg"><img src="docs/charts/gear-sawtooth-light.svg" width="400" alt="Full gas from a standstill"></picture><br><sub>Full gas from a standstill. Each tooth is a gear.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/tyre-grip-dark.svg"><img src="docs/charts/tyre-grip-light.svg" width="400" alt="What one rear tire can hold"></picture><br><sub>What one rear tire can hold. Grip grows with the slip angle, peaks and falls off slowly. Three times the load gives less than three times the grip.</sub></td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/sound-laws-dark.svg"><img src="docs/charts/sound-laws-light.svg" width="400" alt="Two of the 59 laws the sound is held against: how a passing car gets louder with speed and softer with distance"></picture><br><sub>Two of the 59 laws the sound is held against: how a passing car gets louder with speed and softer with distance.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/frame-cost-dark.svg"><img src="docs/charts/frame-cost-light.svg" width="400" alt="What one frame costs at six places"></picture><br><sub>What one frame costs at six places. The dashed lines are the limits I set for phones.</sub></td>
<td width="50%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/charts/engine-orders-dark.svg"><img src="docs/charts/engine-orders-light.svg" width="400" alt="The same engine at 4,500 rpm"></picture><br><sub>The same engine at 4,500 rpm. A flat six fires three times per turn, so 3, 6 and 9 lead. The tones between them are the growl.</sub></td>
</tr>
</table>

All twelve, with the numbers behind them, are in [docs/charts/](docs/charts/README.md).

## Quick start

You need [Node.js](https://nodejs.org) 20 or newer. You don't need an account or a key.

```bash
git clone https://github.com/Hashim-ca/driving-simulation.git
cd driving-simulation
npm install
npm start
```

Open **http://localhost:8080**. The first build compresses 138 models and is silent for a minute or two. After that it takes two seconds. Change something in `src/`, reload, and it's there.

To play on your phone, join the same Wi-Fi and open the "On your phone" address that `npm start` prints. If it doesn't load, your computer's firewall is probably blocking Node.

| Command | What it does |
|---|---|
| `npm start` | build, serve, build again on every change (`npm start -- 3000` for another port) |
| `npm run build` | put the game into `dist/`, plain files for any static host |
| `npm run test:quick` | check the car, the map, damage, sound and trees |
| `npm test` | everything that can be checked without a browser |
| `npm run charts` | measure and draw the charts above |

## Controls

<img align="right" width="190" src="docs/img/on-the-phone.jpg" alt="The game on a phone: steering slider on the left, Brake, Drift and Gas on the right">

| | Phone | Keyboard |
|---|---|---|
| Steer | slide the left thumb sideways | ← → or A D |
| Gas | press Gas, slide up for more | ↑ or W |
| Brake, then reverse | Brake | ↓ or S |
| Drift | hold Drift and steer | Space |
| Shift gears yourself | flick the steering thumb up or down | X up, Z down |
| Lively for 20 seconds | tap Gas twice | E |
| Signal before a turn or merge | tap a turn arrow | comma left, period right |
| Check a door mirror in the cockpit | hold a turn arrow | hold comma or period |
| Driving settings | sliders in the toolbar | P |
| Horn | horn button | H |
| Camera: behind, high, driver's seat | camera button | C |
| Repair, and back on the road | arrow button | R |
| Big map, choose where to go | tap the round map | |
| Sound | speaker button | M |
| Plain physics, no help in corners and slides (off at first) | hold the arrow button | T |
| Weather: clear, morning fog, golden hour, night, wet night, fog or rain | cloud button | V |

<br clear="right">

Open **Driving settings** to pick a view, driving mode and road conditions. Assisted driving holds a speed and helps through corners. In **Direct**, sliding the gas sets the throttle directly. You control the approach speed and signal before steering. For the least assistance, combine Direct controls with **Plain physics** (T or hold Reset). The emergency stop for people stays on.

In plain physics, fog makes normal roads slightly damp. Choose **After rain** and reload to drive the same streets with scattered wet patches. Watch the spray from passing cars and leave yourself more room to stop. On a busy block a [delivery van](data/out_delivery.md) may stop with its hazards on. Check the mirror and signal early to find a gap.

## How it works

The map is one file, baked from OpenStreetMap, city open data and lidar ([data/](data/README.md)). While the page loads, a worker turns it into streets and houses. 201 houses are modeled one by one, the rest come from their outline, height, age and material.

The car is a rigid body on four sprung wheels, stepped 120 times a second, with a tire curve, a turbo engine and eight gears. Traffic keeps to lanes and signals and reacts to what you do. The light is that of 22 December at 13:20, with the sun where it really stood. [After rain](data/out_rain.md), the road and the tires read the same map of wet patches.

[ARCHITECTURE.md](docs/ARCHITECTURE.md) says what each file does. The research behind the numbers, with sources, is indexed in [docs/](docs/README.md). [The book](docs/SoMa_Drive_The_Book.pdf) (PDF) tells the whole story, wrong turns included.

## What isn't good yet

- I don't have frame rates from real phones, only counts and estimates.
- People hold up from the car. At three meters you can tell they come from a game.
- It's mostly the same minute of the same day, though you can switch to golden hour, night, fog or rain.
- Many house fronts are simplified, and I couldn't confirm about 27 of the shops.
- The sound is checked by programs. Nobody with trained ears has judged it.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the rules, [AGENTS.md](AGENTS.md) the traps.

<details>
<summary>Changing the 3D models (optional, needs Python 3.13)</summary>

The finished models are in the repository, so this is only for changing their shape. Blender's [bpy](https://pypi.org/project/bpy/) package is made for exactly this version of Python.

```bash
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

python3 models/cars.py hatch             # one car (no name = all)
python3 models/coupe.py                  # the player's car
python3 models/street_vehicles.py bus    # bus, trucks, scooters, bikes
python3 models/animals.py lab
python3 models/trains.py
python3 models/cabin.py                  # the driver's cabin with its baked light, 5 minutes (--fast: 1 minute, rough)

python3 models/get_makehuman.py          # once, 31 MB, needed for people
python3 models/mkpeople.py p4            # one person (no name = all 18)
```

</details>

## License

The code, models and pictures are [MIT](LICENSE). The map data is under the [Open Database License](LICENSE-DATA.md), because it's made from OpenStreetMap.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), City and County of San Francisco (DataSF) and US Geological Survey. The engine is [PlayCanvas](https://playcanvas.com), the base mesh for the people is from MakeHuman, and the fonts are listed in [THIRD_PARTY.md](THIRD_PARTY.md).

Names of real shops and companies belong to their owners. None of them ordered, paid for or endorsed anything here. [Where the names are and how to change them](THIRD_PARTY.md#names-of-real-places-and-companies). The cars are original designs.

Made by Hashim Khawaja.
