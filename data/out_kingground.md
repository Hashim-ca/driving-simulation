# The flash on King Street that is not in the game (2 January 2027)

Marks: [M] measured here, [P] published, [A] assumed or judged by eye. Build: 7079176.

**In short.** `tests/film.py` reported a flash of 51 to 59 on the ground at (-118, 238), picture 2. The road, its light and its shade are right. The software renderer that draws our test pictures (SwiftShader) works out one triangle wrongly when the camera looks exactly square to its edge. Nothing in `src/` was changed.

## What is seen
One road repair, x -117.81 to -114.61, z 235.35 to 236.05, changes for one picture: coarse stones, torn joint and the trunk's shadow go, a smooth grey with small shadows from elsewhere comes, inside the straight edges of one triangle. The corner of the picture falls from 125 to 87 grey and is back at 126 in the next [M].

## Why
1. In that picture the repair's near corner lies 2.07 mm behind the plane of the camera, its two far corners exactly 3.20 m before it [M: vertex buffer and matrix read from the running game].
2. SwiftShader takes the farthest corner as the one to reckon from, by two turns one after the other: "if corner 1 is farthest, turn once", "if corner 2 is farthest, turn twice" [P: `SetupRoutine.cpp`, `conditionalRotate1` and `2`, https://github.com/google/swiftshader/blob/master/src/Pipeline/SetupRoutine.cpp, read 2 January 2027]. When both are equally far to the last bit, both turns are made, three in all, which is none. The corner at 2 mm stays, and 1 / .002 eats the digits.
3. The same sums in 32 bits: .3 mm of error with a far corner as the start, 4.84 m with the near one [M]. So place, texture and shade are all read metres away.

It takes two far corners at exactly the same depth: a camera that looks exactly along a street of the map. `king` does, from z 238 to z 238.

## How it was proved
The 172 road triangles round the place and the game's own matrix, drawn in an empty page whose shader compares the place it is given with the ray through the pixel [M]:

| Renderer | Camera | Pictures | With a wrong triangle | Wrong pixels in picture 2 |
|---|---|---|---|---|
| SwiftShader | square | 303 | 116 | 5,898 |
| SwiftShader | turned by .00001 rad | 303 | 1 | 0 |
| SwiftShader | turned by .001 rad | 303 | 1 | 0 |
| lavapipe (Mesa) | square | 20 near the place, 300 at 4 cm, 2,147 at random | 0 | 0 |

Half of the 303 lie within 15 mm of the worst place, so 116 is no rate. At 4 cm a picture it was 1 in 300, at random places 4 in 1,520. The 1 that is left when the camera is turned was not looked into.

The whole game, same build, same place, 16 pictures (`tests/film.py`) [M]:

| | flash | sure | pops | worst flash on the ground | corner, pictures 1, 2, 3 |
|---|---|---|---|---|---|
| SwiftShader, square | 47.39 | 34.33 | 3 | 51.2 | 125.3, 87.1, 125.6 |
| SwiftShader, aimed 58 mm aside at 58 m | 44.98 | 32.14 | 4 | none in the list | 126.3, 126.3, 125.7 |
| lavapipe, square | 42.18 | 30.38 | 3 | none in the list | 126.7, 127.0, 126.2 |

What stays on the ground are pops of 11 to 13, along the soft edge of a tree's shadow and the joint as they leave the picture.

## Tried and thrown away
Keeping corners 1 mm away from the camera plane in the road's vertex shader: 5,939 wrong pixels instead of 5,898. It would have to reach past 2 mm, which bends the road for everybody by as much, makes `shaders.json` stale, and covers the road alone. Cutting the road or dropping the repair would only move the place.

## What ought to change
`tests/film.js`, `CREEPING`: aim a thousandth of a radian aside, as in the second row above. Drives along lanes (`FILM`) look along the same streets and may need it too; not tried. And `film.py` names a fault by what stands there in the **last** picture, not in the faulty one.

## The real place
37.77739 N, 122.39278 W, from the corners in `data/tools/geo.py`. Looked at, none of it in the game:
- https://commons.wikimedia.org/wiki/File:Muni_1009_turning_onto_King_Street,_April_2018.JPG (15 April 2018, sun and cloud) and https://commons.wikimedia.org/wiki/File:T_Third_Street_bus_on_King_Street,_October_2020.JPG (4 October 2020, sun): King at 4th, some 150 m away. Matt grey asphalt, repairs with straight edges and a dark joint, thin cracks. The pictures before and after the flash are of this kind [A: by eye].
- USGS aerial picture (basemap.nationalmap.gov, USGSImageryOnly, day not given): too coarse here to show a repair.
- Panoramax has nothing within about 100 m; KartaView could not be reached. So no photo shows this very spot, and that the repair lies here is an assumption of the game, as before.

## Cost and limits
Cost on a phone: none, the game is the same to the byte. Not tried: an iPhone or any real graphics chip, Safari's engine. That phones are free of it is inferred: the fault is in SwiftShader's own code, and a second renderer does not have it. A visitor whose Chrome draws without a graphics chip can see it.
