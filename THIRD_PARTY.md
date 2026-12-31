# What comes from others

Everything not on this page (code, cars, trains, animals, clothing, houses, textures, nearly all sounds, posters, charts) was made for this project and is under the [MIT license](LICENSE). The map data has a license of its own: [LICENSE-DATA.md](LICENSE-DATA.md). Nothing in the game contains photographs, or models and textures from other works. A few sounds are recordings by others, all listed under [Recordings](#recordings).

## In the game that players load

| What | Where | From | Terms |
|---|---|---|---|
| Engine | `node_modules/playcanvas`, bundled by the build | [PlayCanvas](https://github.com/playcanvas/engine) 2.24.2, © PlayCanvas Ltd. | MIT |
| Streets, paths, rails, shops, some outlines | `src/city.json`, `data/*.json` | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): credit and share-alike |
| Building footprints and heights, trees, signals, signs, parking meters, curbs, pavement condition | `src/city.json`, `data/*.json` | [DataSF](https://datasf.org), City and County of San Francisco | DataSF publishes under the [Public Domain Dedication and License](https://opendatacommons.org/licenses/pddl/1-0/) unless a dataset's page says otherwise; see the [terms of use](https://www.sf.gov/reports--april-2017--datasf-terms-use) |
| Ground heights (lidar) | `src/city.json` (`h`) | US Geological Survey | public domain |
| Base mesh, skeleton and weights that the people are shaped from | `models/mh/`, and inside `models/people/*.glb`, `models/cars/cabin.glb` (hands) | [MakeHuman](http://www.makehumancommunity.org) | assets CC0, see `models/mh/LICENSE.ASSETS.md`. No MakeHuman program code (AGPL) is here |
| Seventeen typefaces, cut down to the letters used | `media/fonts/*.woff2` | see below | SIL OFL 1.1, one Apache 2.0; texts in `media/fonts/licenses/` |

## Recordings

In `media/sound/`, cut, cleaned and brought to one loudness by `scripts/sound/make.py` from the files on [Freesound](https://freesound.org). CC0 is the [Creative Commons public domain dedication](https://creativecommons.org/publicdomain/zero/1.0/): no credit is asked for, it is given all the same.

| Files | What | From | Terms |
|---|---|---|---|
| `gull0`, `gull1`, `gull2` | two gulls calling in a city | [mycompasstv, 738675](https://freesound.org/people/mycompasstv/sounds/738675/) | CC0 |
| `chirp0`, `chirp1`, `chirp2` | house sparrows in a bush | [straget, 404663](https://freesound.org/people/straget/sounds/404663/) | CC0 |
| `bark` | sea lions at Pier 39, San Francisco | [vanoosbree, 274299](https://freesound.org/people/vanoosbree/sounds/274299/) | CC0 |
| `gong` | the bell of a tram in Edinburgh | [AmazingRolo, 448366](https://freesound.org/people/AmazingRolo/sounds/448366/) | CC0 |
| `horn` | the horn of a parked saloon car | [marcelweiss, 505322](https://freesound.org/people/marcelweiss/sounds/505322/) | CC0 |
| `squeal` | the tires of a saloon car driven round in circles | [audible-edge, 71739](https://freesound.org/people/audible-edge/sounds/71739/) | CC0 |
| `tick` | the indicator relay of a 1985 Ford Escort | [escortmarius, 240128](https://freesound.org/people/escortmarius/sounds/240128/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); changed: the mean of 24 clicks |
| `flap` | pigeons taking off in a park | [Glaneur de sons, 104954](https://freesound.org/people/Glaneur%20de%20sons/sounds/104954/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); changed: cut and filtered |
| `siren` | a fire engine passes one block away | [kyles, 635734](https://freesound.org/people/kyles/sounds/635734/) | CC0 |
| `rail` | VTA light rail train passing on steel rails | [Zott820, 655704](https://freesound.org/people/Zott820/sounds/655704/) | CC0 |
| `flange` | Dublin Luas tram wheels squealing around a bend | [iainmccurdy, 702682](https://freesound.org/people/iainmccurdy/sounds/702682/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); changed: cut, filtered and looped |
| `city` | distant downtown traffic ambience | [ListenTonyBoy, 325506](https://freesound.org/people/ListenTonyBoy/sounds/325506/) | CC0 |
| `step0`..`step3` | footsteps on concrete | [gokalp_gonen, 640531](https://freesound.org/people/gokalp_gonen/sounds/640531/) | CC0 |
| `lap` | small waves lapping against a concrete pier | [bruno.auzet, 838025](https://freesound.org/people/bruno.auzet/sounds/838025/) | CC0 |
| `setts` | tyres rolling over cobblestones | [orlandorizo, 591078](https://freesound.org/people/orlandorizo/sounds/591078/) | CC0 |
| `door` | car door closing | [AardsReal, 842580](https://freesound.org/people/AardsReal/sounds/842580/) | CC0 |
| `locate`, `walk` | accessible pedestrian signal 880 Hz locator tone and 10 Hz walk tick | [jasonlee3071, 865865](https://freesound.org/people/jasonlee3071/sounds/865865/) | CC0 |
| `murmur` | downtown crowd murmur | [Garuda1982, 580050](https://freesound.org/people/Garuda1982/sounds/580050/) | CC0 |
| `ice` | petrol car engine idling | [GiocoSound, 401552](https://freesound.org/people/GiocoSound/sounds/401552/) | CC0 |
| `diesel` | diesel truck engine idling | [ibirdfilm, 128160](https://freesound.org/people/ibirdfilm/sounds/128160/) | CC0 |
| `bus` | Orion VII city bus engine idling | [chungus43A, 733370](https://freesound.org/people/chungus43A/sounds/733370/) | CC0 |
| `horn1`, `horn2` | dual-tone fanfare car horn (405 and 505 Hz) | [DeVern, 349922](https://freesound.org/people/DeVern/sounds/349922/) | CC0 |
| `ev` | electric vehicle traction and pedestrian warning hum | [claytonkb, 794230](https://freesound.org/people/claytonkb/sounds/794230/) | CC0 |
| `rain` | steady street rain ambience | [Duesenbert, 443424](https://freesound.org/people/Duesenbert/sounds/443424/) | CC0 |
| `clink0`..`clink2` | cars passing over an iron manhole cover | [kyles, 452520](https://freesound.org/people/kyles/sounds/452520/) | CC0 |
| `joint0`..`joint2` | cars crossing concrete expansion joints | [alexdarek, 697981](https://freesound.org/people/alexdarek/sounds/697981/) | CC0 |
| `splash` | water puddle splash | [cookies+policy, 563021](https://freesound.org/people/cookies+policy/sounds/563021/) | CC0 |

## Only for building and testing, not included

| What | From | Terms |
|---|---|---|
| esbuild 0.28.2 | [evanw/esbuild](https://github.com/evanw/esbuild) | MIT |
| The Python packages of `requirements.txt` (Blender's `bpy`, numpy, scipy, shapely, OpenCV, Pillow, matplotlib, pyproj, laspy, Playwright and others) | PyPI | each its own; `bpy` is GPL. They are tools: what they put out is ours |
| `models/mh/targets.npz`, 31 MB, fetched by `models/get_makehuman.py` | MakeHuman | CC0 |

## Looked at, never copied

House fronts, streets, plants and light were compared with open photos (Wikimedia Commons, KartaView, Panoramax), public street panoramas, aerial pictures of the USGS, landmark reports and permits. What was taken from them are facts: storeys, colors, places, sizes. Sources stand in `data/` and in the comments of `src/heroes*.js`. Published figures of real cars, tyres, crash tests and noise are facts too, with their sources beside them.

## Typefaces

All under the [SIL Open Font License 1.1](https://openfontlicense.org), except Yellowtail ([Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)). Taken from the [Fontsource](https://fontsource.org) packages, cut down by `scripts/fonts.py`. None of the OFL files names a reserved font name, so the smaller files may keep theirs.

| Typeface | From | Used for |
|---|---|---|
| Barlow | [jpt/barlow](https://github.com/jpt/barlow) | the display while driving, the menu |
| Overpass | [RedHatOfficial/Overpass](https://github.com/RedHatOfficial/Overpass) | street names, traffic signs, trains, number plates |
| Hanken Grotesk | [marcologous/hanken-grotesk](https://github.com/marcologous/hanken-grotesk) | shop and office signs |
| Jost | [indestructible-type/Jost](https://github.com/indestructible-type/Jost) | the same |
| Archivo Black | [Omnibus-Type/ArchivoBlack](https://github.com/Omnibus-Type/ArchivoBlack) | the same |
| Archivo Narrow | [Omnibus-Type/ArchivoNarrow](https://github.com/Omnibus-Type/ArchivoNarrow) | the same |
| Syne | [bonjour-monde/syne-typeface](https://gitlab.com/bonjour-monde/fonderie/syne-typeface) | the same |
| League Gothic | [theleagueof/league-gothic](https://github.com/theleagueof/league-gothic) | painted walls, posters |
| Rokkitt | [googlefonts/RokkittFont](https://github.com/googlefonts/RokkittFont) | sign boards |
| Fraunces | [undercasetype/Fraunces](https://github.com/undercasetype/Fraunces) | cafes, posters |
| Libre Caslon Text | [impallari/Libre-Caslon-Text](https://github.com/impallari/Libre-Caslon-Text) | gold leaf |
| Cinzel | [NDISCOVER/Cinzel](https://github.com/NDISCOVER/Cinzel) | plates, hotels |
| Yellowtail | [google/fonts](https://github.com/google/fonts) | neon |
| Tilt Neon | [googlefonts/tilt-fonts](https://github.com/googlefonts/tilt-fonts) | neon |
| Fredoka | [hafontia/Fredoka-One](https://github.com/hafontia/Fredoka-One) | cafes |
| DM Mono | [googlefonts/dm-mono](https://github.com/googlefonts/dm-mono) | cafes, offices |
| Caveat Brush | [googlefonts/caveat](https://github.com/googlefonts/caveat) | hand-painted signs, blackboards |

## Names of real places and companies

The game shows a real neighborhood, so real shops, offices, stations and a ballpark have their names on them, and some billboards carry names of companies based nearby. **These names belong to their owners. None of them ordered, paid for, checked or endorsed anything here.** Names are set in ordinary typefaces; there are no logos. Vehicles are designs of our own; the driverless-car companies in the game are invented.

If you publish your own version you may want other names. This is where they stand:

| Names | Where | How to swap |
|---|---|---|
| Billboards, bus and truck sides, station panels, airplane banners | `src/ads.js`: `REAL` and `MORE` (name, one line, colors), `TOWS`; notes in `data/out_ads.md` | edit the lists; the satirical boards beside them are about invented companies |
| Labels on backpacks | `src/swag.js`, the list at the top | edit the list |
| Office signs | `data/out_tech.json` | then `python3 data/tools/tech_make.py`, which writes `src/tech_list.js` |
| Shops and restaurants | `data/out_shops.json` | then `python3 data/tools/patch_shops.py`, which writes them into `src/city.json`; lettering per shop in `src/type.js` (`PICK`) |
| Names on houses modelled by hand | `src/heroes*.js`, calls of `text(` and `addText(` | edit the text |
| Pole flyers, banners, window print | `src/posters.js` | edit the text |
| Destinations on the map | `src/places.js` | edit the list |
| Transit signs and stops | `src/trains.js`, `src/street.js` | edit the text |

If your name is in the game and you'd rather it wasn't, open an issue and I'll take it out.
