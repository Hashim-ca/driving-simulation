# Making changes

1. Make a branch: `git checkout -b shorter-name-of-the-change`
2. `npm start`, change files, reload the page
3. `npm test` must end with `all ok`
4. Commit small and often. The owner pushes straight to `main`; everyone else opens a pull request. GitHub runs the build and the tests either way

`dist/` is made by the build and is not committed.

## Rules that keep the game good

- **Only facts that a source supports.** Mark guesses as guesses in `data/`. Never add information about private residents.
- **Original art only.** No copied car designs, characters, logos or photos. Company names go in ordinary lettering.
- **It has to run on a phone.** Keep a view under about 350 draw calls and 900k triangles, and the peak memory while loading under 230 MB (`tests/diag.py` measures it).
- **Nothing pops.** Things that appear, vanish or change detail while driving go through `src/fade.js`.

## Browser tests (optional)

They need Python with Playwright: `pip install playwright && playwright install chromium webkit`, then `npm run build`.

| Command | What it does |
|---|---|
| `python3 tests/shot.py "S.start();S.tp(276,60,0);for(let i=0;i<50;i++)S.frame(1/30)"` | Runs the line in the game and saves a picture in `shots/`. `S.tp(x, z, heading)` puts the car anywhere |
| `python3 tests/shot.py tests/scenes/play.jsx` | Plays six pickups and checks all the pickup spots |
| `python3 tests/shot.py tests/scenes/perf.jsx` | Draw calls, triangles and script time at seven places |
| `python3 tests/diag.py \| grep PEAK` | Peak memory while loading, in MB (the first number after PEAK) |
| `python3 tests/webkit_drive.py` | Loads and drives the game in Safari's engine at iPhone size |

`CHROME=/path/to/chrome` uses an installed Chrome instead of Playwright's.
