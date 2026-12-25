# Light thrown back by the street, light with a direction, and the colour of shade (25 December 2026)

Hour of the game: 22 December, 14:30, sun 20.4 degrees high, azimuth 214.5. Sun square on 4.78 4.02 3.09, whole sky on level ground 0.36 0.58 0.95 (game units, r g b; `sky.js` works them out).
Sun against sky on level ground 2.5 : 1, square on 7.2 : 1. Earlier sources: `data/out_real_light.md` in git (67da007).

## What was wrong
| Seen | Cause |
|---|---|
| Skin orange in the shade | three things multiply: skin colours too yellow (hue 60, chroma 34; the light and dark skin fields of the usual colour chart are hue 45, chroma 20 to 25), +13 % colour and a soft toe in the camera curve (+20 % chroma in the shade), and a shade that kept 7 % of the sky's blue but all the warmth of light from sunlit walls |
| Crowns black inside | the map of light in the air was baked with the crowns in it, and the leaf shader darkens once more |
| People and cars flat in the shade | one number for all directions |
| No colour from red walls or green | one number "red or blue" on a 6 m grid |
| Undersides flat | a fixed share of what comes back to the ground |

## What it is now
- `scripts/light/bake.c` casts three rounds, so the last one holds four bounces, in colour. Two new passes ("probes", 3 m grid): light from all sides at 1.3 m, for people and cars, and at 5.5 m with every tree left out, for leaves.
- A probe holds the mean and the direction of the sky's share and of returned light, and its colour. For light L from direction d a surface along n gets mean L + 2 n . mean(L d): exact for an even sky, a good fit elsewhere.
- Shaders: `cityLightAt` (walls, ground; one read more on surfaces that are not level, for the colour), `cityFree` (whatever moves; three reads instead of two), `cityCrown` (leaves, by the vertex).
- Balance: 35 % of the sky's blue stays in the shade and 60 % of the sun's gold in returned light. White wall in open shade: was Lab b +2, photos of the same streets -5 (iPhone) and -16 (Canon), now -3.
