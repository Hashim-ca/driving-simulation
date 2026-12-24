# Fast: the pictures (textures), 24 December 2026

All pictures the page used to paint while loading, processor ms on this machine (quiet, Chrome; page drawing), size as sent to the graphics chip.

| Picture | Size | Made how | ms | Now |
|---|---|---|---|---|
| sky mirror (atlas 512² and cube 128², six steps of blur) | .5 MB | graphics chip, 60 million reads, 6 shaders | 1000 (software chip), a phone: unknown, mostly shader making | made beforehand, mirror.json, 61 KB packed; the same numbers |
| plants 3072x1024 and far trees 1280² with own mips | 25 MB | canvas and loops | 775 | worker |
| art 2048² | 17 MB | canvas | 350 | worker |
| 16 facades, 512 x 256 to 1024 x 768, and 9 normal maps | 32 MB | loops, then canvas | 390 | worker |
| road, walk 1024² | 8 MB | loops, text | 210 | worker |
| waves 256², clouds 256² | .5 MB | loops | 160 | worker |
| grass, two greys, two grounds, shop | 12 MB | loops, canvas | 130 | worker |
| street names 2048x3072, shop signs 2048², office signs, ads, posters, trains, signs, iron, hero, lots | 100 MB | canvas with text whose places come from the map | 700 | page, as before |
| city shade 1302x650 | 7 MB | loops over roofs and trees | 170 | page, as before |

Why not files: road and walk are noise and do not pack (3 MB each); what a canvas draws differs from browser to browser, so a baked picture would not be what an iPhone draws today.
Why the worker draws the same: it runs the text of the very functions. Hashes: see tests below.

Found on the way
- No finished shader reads the engine's sky atlas (112 programs, no active uniform): its 512² picture was made only to make the mirror cube from it. A 4x4 stand-in keeps the shader texts as they are.
- Chrome draws a shape with inward corners inside a clip a little differently on an OffscreenCanvas (edge texels, up to 29 of 255; Art up to 173 at a few points). WebKit does not. paint.js draws one such shape on both sides at the start and leaves those 13 pictures to the page where the marks differ.
- ads-real: the prints on the billboards are dealt anew at every visit; only `?ads=7` or Ads.seed gives fixed ones.

Proof (24 December, 14:50)
- Every picture of Paint.LIST (45), numbers and texture settings, against the plain drawing on the page: no difference in WebKit 26.6 and Chrome 159, in four ways each: worker, worker that breaks off after 13 pictures, no worker, no typefaces in the worker. In WebKit all 45 come from the worker, in Chrome 32.
- Whole game, same.py /tmp/base_live against real 68241ff: all pictures the same but the car's moving mirror (wanted) and the engine's helpers for the sky atlas, which are not made any more.
- mirror.json: all 36 sides and sizes the same as worked out in Chrome. WebKit's own (another software chip) differs from Chrome's by up to 8 of 255 at some texels, so a phone's own differed too.

Gain, processor of the page's main thread, two loads each (path.py, Chrome): building the city 2809 and 3338 ms before, 2294 and 2750 after; sky and water 557 and 629 before, 311 and 279 after: together about 0.8 to 0.9 s, all of it after the city has come from its worker, so on the critical path. In Safari 13 more pictures leave the page, another 0.6 s by the table above. Wall time could not be compared: the machine was busy.

Corrected on the way: silence of the worker was counted while the page itself was busy, so on a slow machine it was given up although it was well, and everything was drawn twice. Now only waiting that really passed counts.

Tried and left out: baked files for road and walk (do not pack); faster loop for the city shade map (40 -> 16 ms, same numbers: too little for a change this late). Not measured: how much memory the painter alone adds at the peak.
