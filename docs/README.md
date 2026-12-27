# Documentation

The game itself is [here](https://www.hashimkhawaja.com/drive-around-soma).

| Start here | |
|---|---|
| [DECISIONS.md](DECISIONS.md) | the fifteen hardest calls and the numbers behind them |
| [ARCHITECTURE.md](ARCHITECTURE.md) | how the parts fit together and what each file does |
| [AGENTS.md](../AGENTS.md) | how to work on the code without breaking it, for coding agents and people |
| [The book](SoMa_Drive_The_Book.pdf) (PDF) | the whole story with pictures, wrong turns included |

The notes in `data/out_*.md` are the research. They say what was looked up and where, what the game made of it, and what was tried and thrown away. Each number is marked as measured, published or assumed.

| Subject | How it works | Research behind it |
|---|---|---|
| **The car** | [ARCHITECTURE](ARCHITECTURE.md), `src/car.js` | [published data of such a car](../data/out_sportscar.md), [tyres, wing, chassis](../data/out_widebody.md), [how it drives](../data/out_drive.md), [engine and gearbox](../data/out_feel_engine.md), [pedals, eyes, steering](../data/out_feel_feel.md), [smoke and wheelspin](../data/out_smoke.md) |
| **Crashes** | [damage.md](damage.md), [damage_looks.md](damage_looks.md) | [knocks](../data/out_feel_crash.md), [dust and sparks](../data/out_feel_dust.md), [how contacts sound](../data/out_feel_bang.md), [what other drivers do](../data/out_feel_traffic.md) |
| **Sound** | [sound.md](sound.md): 59 laws and how far the game is from each | [the engine](../data/out_real_sound.md), [engine against tyres and wind](../data/out_sound_mix_phys.md), [from synthetic to recorded](../data/out_real3_sound.md) |
| **Streets** | [lived_roads.md](lived_roads.md), [lived_street.md](lived_street.md) | [asphalt and pavement](../data/out_real_ground.md), [street life](../data/out_streetlife.md), [murals and kerbs](../data/out_art.md), [what locals know](../data/out_real_truth.md), [what changed by December 2026](../data/out_soma_2026.md), [what people reported to the city](../data/out_311.md) |
| **Houses and windows** | [windows.md](windows.md), [HEROES.md](../data/HEROES.md): building one by hand | [fronts, glass](../data/out_real_fronts.md), block by block: [Brannan, 2nd and Bryant](../data/out_fronts_bryant.md), [2nd, South Park](../data/out_night_second.md), [3rd to 5th](../data/out_night_third.md), [waterfront](../data/out_night_bay.md), [Townsend, King, 4th](../data/out_real_fronts_west.md), [ground](../data/out_night_ground.md); [shops](../data/out_shops_changes.md), [billboards](../data/out_ads.md) |
| **Places** | | [South Park](../data/out_park.md), [ballpark](../data/out_ballpark.md), [station](../data/out_caltrain.md), [waterfront and bay](../data/out_waterfront.md) |
| **Traffic and people** | [lived_cars.md](lived_cars.md) | [what drives here](../data/out_traffic.md), [parking tickets and the officer](../data/out_tickets.md), [coach and bus](../data/out_coach.md), [driverless cars](../data/out_real_robo.md), [who walks here](../data/out_techfolk.md), [culture](../data/out_culture.md), [people and the car](../data/out_feel_folk.md), [crowds](../data/out_night_folk.md) |
| **Plants** | [plants.md](plants.md) | [trees](../data/out_deep_trees.md) |
| **Light** | `src/light.js`, `src/sky.js` | [measured against photos](../data/out_real3_light.md), [bounced light](../data/out_deep_light.md) |
| **Speed** | [ARCHITECTURE](ARCHITECTURE.md), "Startup", "What a picture costs" | [cost of a frame](../data/out_efficiency.md); the start: [the finished city, and the first iPhone numbers](../data/out_start.md), [order](../data/out_fast_flow.md), [bytes](../data/out_fast_bytes.md), [city](../data/out_fast_city.md), [textures](../data/out_fast_paint.md), [shaders](../data/out_fast_shaders.md), [simulation](../data/out_fast_sim.md), [reflections](../data/out_fast_mirror.md); [loading screen](../data/out_opening.md) |
| **Map data** | [data/README.md](../data/README.md), [SCHEMA.md](../data/SCHEMA.md), [SITE.md](../data/SITE.md) | `data/*.json` |
| **Charts** | [charts/](charts/README.md) | `scripts/charts/` |

`src/roofs.js`, `src/roofs.json` and `scripts/roofs/` aren't loaded by the game. They hold detailed roofs for a view from above, finished but too heavy for a phone so far.
