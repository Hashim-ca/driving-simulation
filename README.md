# SoMa Drive

A 3D driving game for the phone browser, set in a real piece of San Francisco: SoMa, South Park and South Beach, from 4th Street to the Embarcadero and from Bryant to King. Pick people up, drop them off, and don't hit anything.

![The Embarcadero, 3rd Street, 2nd Street and Brannan Street in the game](docs/screens.jpg)

## Run it

You need [Node.js](https://nodejs.org) 20 or newer. Nothing else: no Blender, no Python, no accounts, no keys.

```bash
git clone https://github.com/Hashim-ca/driving-simulation.git
cd driving-simulation
npm install
npm start
```

Open **http://localhost:8080**. The game loads about 30 MB, so give it a few seconds.

**On your phone:** connect it to the same Wi-Fi and open the "On your phone" address that `npm start` prints. If it does not load, the computer's firewall is probably blocking Node.

If port 8080 is taken: `npm start -- 3000`.

While `npm start` is running, every change in `src/` or `models/` is picked up. Reload the page to see it.

## Controls

| | Phone | Keyboard |
|---|---|---|
| Steer | slide the left thumb sideways | ← → or A D |
| Gas | Gas | ↑ or W |
| Brake, then reverse | Brake | ↓ or S |
| Drift | Drift, above Brake: hold it and steer | Space |
| Shift gears yourself | flick the steering thumb up or down | X up, Z down |
| Lively for 20 seconds | tap Gas twice | E |
| Horn | horn button | H |
| Camera: chase, high, driver's seat | camera button | C |
| Put the car back on the road | arrow button | R |
| Sound | speaker button | M |

## What is where

| Folder | What it holds |
|---|---|
| `src/` | The game: plain JavaScript on the [PlayCanvas](https://playcanvas.com) engine, no framework, no bundler. `city.json` is the baked map |
| `models/` | Finished 3D models (`.glb`) and the Python/Blender scripts that made them |
| `data/` | Research on streets, buildings, shops, parking and traffic, and the scripts that bake it into the map |
| `scripts/` | `build.mjs` puts the game together in `dist/`, `serve.mjs` runs it locally |
| `tests/` | Checks for the car, the map and the traffic, plus browser tests |

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains each source file. [CONTRIBUTING.md](CONTRIBUTING.md) is how changes get made.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Build, serve, rebuild on change |
| `npm run build` | Build into `dist/`, a folder of plain files that any static host can serve |
| `npm test` | Drive the car model through its tests and check the map, signals and traffic (about 20 seconds) |

## Changing the 3D models (optional)

The finished models are in the repository, so you only need this to change their shape. It takes Python 3.13 exactly, because Blender's [bpy](https://pypi.org/project/bpy/) package is made for that version.

```bash
python3.13 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

python3 models/cars.py hatch             # one car (no name = all)
python3 models/coupe.py                 # the player's car
python3 models/street_vehicles.py bus    # bus, trucks, scooters, bikes
python3 models/animals.py lab
python3 models/trains.py
python3 models/cabin.py                  # the driver's cabin with its baked light, 5 minutes (--fast: 1 minute, rough)

python3 models/get_makehuman.py          # once, 31 MB, needed for people
python3 models/mkpeople.py p4            # one person (no name = all 18, about 6 minutes)
```

## Known gaps

- Frame rate has only been measured on a computer without a graphics chip, not on real phones. Reports are welcome.
- Riders' legs and wheels do not turn.
- Buildings follow the city's real footprints and heights, but many facades are simplified. About 27 storefronts could not be confirmed.
- Company signs are plain lettering, not logos. Vehicles are original designs, and the robotaxi companies in the game are invented.

## Credits

Map data © OpenStreetMap contributors, City and County of San Francisco (DataSF), USGS. Full list in [CREDITS.md](CREDITS.md). Business names belong to their owners. This project is not connected to any of them.
