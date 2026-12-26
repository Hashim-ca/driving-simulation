# Light and colour measured against ten photos of the same streets (25 December 2026)

The photos (Wikimedia Commons, looked at and measured, none is in the game): 4th and Townsend in January, Townsend at 7th in January, Brannan at 2nd in October, 4th and Brannan, Brannan station on the Embarcadero, South Park twice, the waterfront. Hour of the game: 22 December, 14:30, sun 20.4 degrees high.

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
| Lift of dark places (light.js): mean of the true share and its root | half and half | three quarters true |
| Camera curve | colour x 1.13 after a bent toe | x 1.04, a softer toe, whites in the sun near 250 |
| Exposure (look.js) | .94 to 2.16 | 1.05 to 2.45 |
| Sky as seen (seenAs) | pale at the bottom, dull blue above | brighter by a fifth, bluer above |
| Contact shade | round blobs, two programs | src/shade.js: the sky a pole, a box or a slab hides, one program |
| Shadow edges | one width | narrow (four reads) where no roof and no crown throws the shadow, wide (nine) where one does |

## Contact shade, worked out
Of an evenly bright sky a level spot loses beside a pole asin(r / d) / pi, beside a wall of height H half of 1 - d / sqrt(d^2 + H^2), under a slab the share it covers. Beside a pole 10 cm thick that is a sixth at one radius from its surface and a fiftieth at 1.5 m. In the sun the sky gives three eighths of the light on level ground, so there it is hardly seen, as in the photos.
