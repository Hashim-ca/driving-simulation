# Contributing

Bug reports, reports from real phones, facts about the streets and code are all welcome.

## The most useful thing: tell me about your phone

This was built on machines without a graphics chip, so I have very few numbers from real phones. While driving, tap the **street name at the top five times** (or press G). A panel shows frames per second, hitches and how long the start took. Send a screenshot of it with the phone's model and browser.

## Making a change

1. Run `npm install` and `npm start`, open http://localhost:8080, change something in `src/`, reload.
2. Run the test that belongs to what you changed. The table under "Map" in [AGENTS.md](AGENTS.md) tells you which. `npm test` runs all of them and takes a while; GitHub runs it on every pull request.
3. If the change is visible, put two pictures in the pull request, the same place before and after: `python3 tests/spots.py dist shots/a`.
4. If `npm test` says `src/shaders.json` is old, that's normal after a change in `src/`. Run `npm run shaders` if you have Playwright. If you don't, say so and I'll do it.
5. Keep a pull request to one thing. `dist/` is made by the build and isn't committed.

I'd rather have the game truer, faster or simpler than bigger. If you want to add a feature, open an issue before you build it.

## Rules

- Facts need a source. Mark guesses as guesses in `data/`. Never add information about private residents.
- Only original work. Don't copy car designs, logos, photos, samples or textures. Names go in ordinary lettering.
- People are never hit or hurt, and the game doesn't joke about people who are poor.
- It has to run on a phone. Any view stays under 350 draw calls and 900,000 triangles, the whole game stays under 96 shader programs, and loading stays under 230 MB of memory.
- If something pops, flickers or floats, it isn't done.

The reasons and the traps are in [AGENTS.md](AGENTS.md). It's written for coding agents and works just as well for people. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) says what each file does, and [docs/DECISIONS.md](docs/DECISIONS.md) why it's built this way.

## Style

Plain JavaScript without runtime dependencies. In new code, write one statement per line, keep lines under about 140 characters, use names that say what a thing is, and comment only where the reason isn't obvious. Much of the older code is dense, with several statements on a line. Don't reformat it in passing, because that hides your change.

A commit message is one line that says what is different now ("Curbs at driveways are lowered"). Add the reason below it if it isn't obvious.

## Browser tests

They need Python with Playwright: `pip install playwright && playwright install chromium webkit`, then `npm run build`. To use a Chrome you already have, put `CHROME=/path/to/chrome` in front of the command.

| Command | What it does |
|---|---|
| `python3 tests/spots.py dist shots/a [places.json]` | takes pictures of places in the game |
| `python3 tests/shot.py "S.start();S.tp(276,60,0);for(let i=0;i<50;i++)S.frame(1/30)"` | runs the line in the game and saves a picture in `shots/`. `S.tp(x, z, heading)` puts the car anywhere |
| `python3 tests/shot.py tests/scenes/perf.jsx` | draw calls, triangles and script time at seven places |
| `python3 tests/film.py dist shots/film` | looks for flicker and jumps between neighboring frames |
| `python3 tests/diag.py \| grep PEAK` | peak memory while loading, in MB (the first number after PEAK) |
| `python3 tests/webkit_drive.py` | loads and drives the game in Safari's engine at iPhone size |
| `node tests/doctor.mjs dist [older build] --cost` | measures everything that costs something, against an older build |

## License of what you add

By opening a pull request you agree that your code is published under the [MIT license](LICENSE) and your changes to the map data under the [ODbL](LICENSE-DATA.md), and that the work is yours to give.
