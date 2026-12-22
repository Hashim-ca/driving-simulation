# Data

| File | What it is |
|---|---|
| `out_*.json`, `out_*.md` | Research results with their sources: shops, tech offices, streets, parking, parks, ballpark, Caltrain, traffic, street life, water, building colors |
| `HEROES.md` | Notes on the buildings that are modelled by hand |
| `SCHEMA.md`, `SITE.md` | The formats the research is written in |
| `tools/` | Scripts that turn it into the map |

**Frame:** metres, y up. +x points to the bay, +z to King Street. 3rd Street is x ≈ 0, 2nd ≈ 276, 4th ≈ -277. Bryant is z ≈ -256, Brannan -63, Townsend 129, King about 250.

## Everyday changes

| To change | Edit | Then run |
|---|---|---|
| Shops and signs | `out_shops.json` | `python3 data/tools/patch_shops.py` |
| Tech office signs | `out_tech.json` | `python3 data/tools/tech_make.py` |

## Baking the whole map again

`src/city.json` is committed, so this is rarely needed. The raw downloads are not in the repository because of their size. `tools/fetch.py` gets the DataSF tables and `tools/aerial.py` and `tools/dem.py` the USGS pictures and heights. The OpenStreetMap extract (`merged.osm`) and the traced site files (`site_*.json`) are not fetched by a script. The scripts read and write in the folder they are started from, so work in `data/raw/`, copy the `out_*.json` files there, and run `python3 ../tools/bake.py`.

The city's business registry was used to check which shops are open. It is left out on purpose because it lists owners' names and mailing addresses.
