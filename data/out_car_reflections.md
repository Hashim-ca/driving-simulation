# The colour other cars mirror (1 January 2027)

Parked cars and traffic mirrored a grey sky under a blue one. A black car beside the player's black car was brown, and every window was the same beige haze.

## Cause
`src/look.js` took the colour out of everything another car mirrors: panes kept 22 %, paint 30 to 36 %. It was meant for houses (one brick house, taken whole, turned the windows of a whole street red), but it was done to rays that reach the open sky as well. The player's car never had it.

## What is known
| Fact | Kind | Source |
|---|---|---|
| Clear window glass: n = 1.5130 - 0.003169 L^2 + 0.003962 / L^2, L in micrometres | published measurement (Rubin 1985) | [refractiveindex.info](https://refractiveindex.info/?shelf=glass&book=soda-lime&page=Rubin-clear), [record of the paper](https://eta-publications.lbl.gov/publications/optical-constants-and-bulk-optical) |
| So one face mirrors blue (0.45) against red (0.65) 1.033 : 1 seen straight on, 1.019 at 60 degrees, 1.007 at 75 | worked out here with Fresnel's equations | |
| Metallic grey car paint under clear coat: a mirror share of 4 % at the front, laid to the clear coat, the same for all three colours in the model | measured, fitted | [NIST](https://math.nist.gov/~FHunt/brdf) |
| Clear sky: 3800 K to infinity, by direction; over 1500 spectra, Granada | measured | [Hernández-Andrés, Romero, Lee 2001](https://opg.optica.org/abstract.cfm?URI=josaa-18-2-412) (abstract only) |
| Clear sky without aerosol: 0 to 98 mired, that is bluer than 10,200 K | computed by its authors | [Peyvandi and others 2016](https://digibug.ugr.es/bitstream/10481/47128/1/2016-JOSAA-Colorimetric-PREPRINT.pdf) |

Glass and clear coat therefore send the sky back in its own colour, to within some 3 %.

## On the spot
[Grey Nissan on 3rd Street](https://commons.wikimedia.org/wiki/File:Unmarked_Nissan_Rogue_-_Possible_Test_Autonomous_Vehicle_-_San_Francisco,_May_2025_01.jpg), 31 May 2025, by 9yz, CC BY 4.0. Looked at and measured, not in the game. Means of small patches, sRGB and Lab b (below 0 is blue):

| | sRGB | L | b |
|---|---|---|---|
| Tailgate, where it mirrors the sky | 57 97 145 | 40 | -31 |
| Bumper of the same car, towards the road | 90 90 96 | 39 | -3 |
| Silver Honda behind it, tailgate | 63 77 100 | 32 | -16 |

## What it is now
The mirror cube marks the sky with alpha 0 and all else with 2.5 m / distance. `lkBuilt` reads that: the colour is taken out only where something stands. No further texture read.

Same parked cars, old and new build, 1170 x 760, b before and after:

| | Before | After |
|---|---|---|
| Brannan, black car in the shade, side window | -7 | -19 |
| The same, lower door, which mirrors the road | 0 | 0 |
| Brannan, black car in the sun, hood | -2 | -12 |
| Townsend, black car, roof | -7 | -24 |
| Townsend, the same, rear window | -5 | -19 |
| Bryant, grey car, side window | -4 | -16 |
| The same, door towards the road | -3 | -3 |

L moved by less than 1 everywhere. The player's car, the sky and the road are the same to the last digit.

## Assumed, and limits
- Houses keep the old 22 and 30 to 36 %. Those numbers were set by eye.
- `lkBuilt` is complete at alpha 0.05, things within 50 m. Farther houses keep part of their colour, as the haze takes it anyway. By eye.
- The cube itself holds 66 % of all colour, for the player's car too. Left alone: other cars now agree with it, but both may still be too grey.
- One photo, another hour and season (18:25 by its clock), developed by its maker. It shows that sky and road sides of one car differ in colour; its numbers are no target.
- What is seen through a cabin (`wear.js`) is as before.

## Cost and other weather
Brannan, 900 x 585, old and new build: clear 151 draws and 435 thousand triangles in both; golden hour 153 and 450, rain 102 and 324, the same in both. No shader program was made after the start in any of them. In rain cars stay grey, as the sky is; at golden hour a little blue comes back to shoulders and windows. Not tried: a real phone, Safari.
In movement (`tests/film.py`, two places on the Embarcadero, old against new): flashes 17.84 and 17.80, pops 8 and 7, jerks 5 and 6.
