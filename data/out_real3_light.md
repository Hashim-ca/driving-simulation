# Light and colour measured against ten photos of the same streets (25 December 2026)

The photos (Wikimedia Commons, looked at and measured, none is in the game): 4th and Townsend in January, Townsend at 7th in January, Brannan at 2nd in October, 4th and Brannan, Brannan station on the Embarcadero, South Park twice, the waterfront. Hour of the game: 22 December, 13:20, sun 26.55 degrees high, azimuth 198.38; before this round 14:30, 20.4 and 214.5. At 14:30 the numbered streets lay wholly in the shade of their houses.

## What they say
| | Photos | Game before | 
|---|---|---|
| Darkest twentieth of the picture | 2 to 29 (one hazy view from the bridge: 46) | 18 to 76 |
| Brightest twentieth | 154 to 239 | 163 to 238 |
| Colourfulness, mean of (highest - lowest) / highest in sRGB | .19 to .53 | .12 to .42 |
| Concrete, sun | 165 165 158; 168 164 152 | 169 162 151 |
| Concrete, shade | 64 81 103; 57 76 101; 97 108 121 | 90 92 93 |
| Asphalt, sun | 97 92 88; 140 139 135; 155 150 146 | 112 107 102 |
| Asphalt, shade of a corner | 56 60 75 | 51 53 57 |
| Black wall in the shade | 17 20 34 | 45 to 50 |
| Tree trunk in the shade | 30 21 14 | |
| Sky, 25 to 30 degrees up | 70 144 241; 66 148 214 | 82 137 195 |
| Sky, 10 degrees up | 108 179 244; 106 178 241 | 125 170 205 |

So the game was too flat, not too colourful: sky light more than doubled, dark places lifted a second time by the shaders, and shade nearly grey.

## What changed
| | Was | Is |
|---|---|---|
| Light from the sky (sky.js, shadeTint) | x 2.2, 15 % of its blue | x 1.55, 52 % |
| Light thrown back by walls and street (lt_sun) | x 2.4 | x 1.9 |
| Lift of dark places (light.js): mean of the true share and its root | half and half | 85 % true |
| Camera curve | colour x 1.13 after a bent toe | x 1.04, a softer toe, whites in the sun near 250 |
| Opening of the eye (look.js) | up to 1.2 stops, the whole picture | up to 1.6 stops in the shade: a fifth of it for the whole picture, the rest lifts only the light in the shade (Light.lift), and not on black things (lt_dark). Towards the sun it closes by .4 |
| Sky as seen (seenAs) | pale far up, dull blue above | deep blue from some 8 degrees up; the glare round the sun keeps its white |
| Shine at flat angles (fresnelSchlickPS, lightSpecularBlinnPS) | none on what is no metal | roads glare towards the sun. Matt things mirror a quarter of the sky, since their colour was measured with it |
| Contact shade | round blobs, two programs | src/shade.js: the sky a pole, a box or a slab hides, one program |
| Shadow edges | wide everywhere | narrow (3 points of the map) where no roof and no crown throws the shadow, wide (5) elsewhere |

Tried and dropped: opening the whole picture by 1.6 stops (sky and sunlit houses bleach). A narrow edge round the player's car: the car moves over the points of the shadow map (4.3 cm), and
its pillars and windows jumped by a point in every picture; so it keeps the wide edge (sky_me).

## Contact shade, worked out
Of an evenly bright sky a level spot loses beside a pole asin(r / d) / pi, beside a wall of height H half of 1 - d / sqrt(d^2 + H^2), under a slab the share it covers. Beside a pole 10 cm thick that is a sixth at one radius from its surface and a fiftieth at 1.5 m. In the sun the sky gives about three eighths of the light on level ground, so there it is hardly seen, as in the photos.
