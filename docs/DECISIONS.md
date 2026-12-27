# Decisions

The fifteen hardest calls in this project, with the numbers that settled them. Each links to the file or test where you can check it. When I say I, that means I set the goal, looked at the result and made the call. Coding agents did most of the reading, typing and measuring ([how that works](../AGENTS.md)). Timings come from a two-core machine without a graphics chip, so I trust the ratios more than the seconds.

## 1. Every sound is computed, and physics is the judge

I didn't want recordings. They cost megabytes, they loop, and they never fit what the car is doing. So the engine, the tires and the echo between houses are math in one file, [`src/audio.js`](../src/audio.js).

That left the question of how to tell whether synthetic sound is right when nobody in the build loop has ears. I wrote down 59 things that are known about these sounds: how loud a car is at 7.5 m for each speed (the FHWA noise model), how air swallows treble (ISO 9613-1), what a horn has to do by law (UN R28). A test renders each sound and checks it. The first run kept 36 of the 59. The tones of a tram bell were off by 43 %, because they sat close to a harmonic series and a real bell's don't. Horns 100 m away arrived 300 ms early, because sound had no travel time.

It's at 58 now. The last one is an engine that keeps too many tones when you lift off. Fixing it would add noise to the part I like best, so it stays broken and [documented](sound.md). What the test can't tell me is whether any of it sounds good.

## 2. It is always 13:20 on 22 December

One fixed minute means the light can be baked and the budget goes into one good hour. The sun's position is computed from the latitude and the date: 26.55 degrees up, just west of south.

It used to be 14:30, and the city looked dull. Ten photos of the same streets, measured, showed why. At 14:30 the numbered streets lie completely in the shadow of their own houses. The photos also showed that my shade was far too bright: the darkest twentieth of a photo sits between 2 and 29 out of 255, mine sat between 18 and 76. Light from the sky was multiplied by 2.2 to look nice.

I moved the clock back 70 minutes and cut that factor to 1.55. It cost a new light bake, and it means no night and no rain. [Measurements](../data/out_real3_light.md)

## 3. A crash is one pulse, solved at first contact

The first version handled contact step by step, and at 30 mph the whole crash was over in one or two steps. Hit on the corner, a car could come out with more energy than it had going in. The other car flew off before mine felt anything.

Now everything is settled at the moment of contact: direction, lever arms, how much speed each side loses and how long it takes. Then it's played back as one pulse of force, the same push on both bodies in every step. How deep the metal folds comes from the straight-line rule that accident investigators use, `v = b0 + b1 * C`.

[`tests/blows.js`](../tests/blows.js) runs 282 crashes and checks in each step that no energy appears and that what one car loses the other gets, within 3 %.

The pulse was half a sine wave at first, and it stopped the car in 83 ms where I had read 120. Reading more showed that the 120 was the wrong target. It came from averaging 86 curves point by point, which smears every peak and stretches the end. Measured one by one, real cars average 38 to 44 g and 91 to 106 ms, depending on their size (317 of them). A half sine can't be that tall, that long and still fold the right half meter. Three swells laid over each other can: bumper, frame, spring back. Now it's 42 g and 92 ms, the nose stays 51 cm shorter, and the car comes back off the wall with 14 % of its speed.

The same evening of reading found that posts dug 60 cm into a door. Four real cars say 28 to 40 cm, so the doors got stiffer. What I still can't check is the pulse itself for a car with its engine in the back, or for a hit from the side. [How cars break](damage.md)

## 4. You can't hit anyone

Cars crash for real in this game. People never get hit, whatever you try. Invisible walls around them would have been easy, and you'd notice in ten seconds.

So they see the car coming. Its path is predicted 2.6 seconds ahead, and each person picks the best of sixteen directions: stand still, step back, hurry on, jump. The timings come from a study of how people dodge cars. There are no stored animations, the body is solved for each frame from the feet up. If no way out works, the car brakes itself.

A test then tries to run people over on purpose. In 2,000 attempts at 5 to 60 mph, in reverse, sideways and into a coffee line, nobody was touched. In 12 of them the game had to cheat and shift a person by more than 9 cm in one frame. [How it works](../data/out_feel_folk.md)

## 5. Fewer than 96 shader programs, because Safari forgets at 97

A shader that compiles while you drive is a visible freeze. Compiling everything during loading should solve that. In Safari it isn't enough, and WebKit's source shows why. The chip's own code is only made at the first draw, and Safari keeps it for at most 96 programs. At the 97th it throws out the 32 that were used least recently.

So the build writes out the final text of every program, the game sends them all to the chip before the city exists, and each one draws a triangle of zero size into a hidden picture. Then I had to get under the limit. Eleven programs for house fronts differed only by a number, which became a uniform, and a few more went the same way. That got it to 95, and it has to stay below 96.

The price is a file, `src/shaders.json`, that goes stale with nearly every code change. The build notices and leaves it out, and the tests fail until it's renewed. All of this comes from reading the source. I haven't measured it on a phone. [Notes](../data/out_fast_shaders.md)

## 6. The city is built on your phone, unless the phone is slow and the line is fast

Building 517 houses while the page loads sounds wasteful. Why not ship the finished meshes? I tried it. They're 54 MB of corners and 9 MB of triangles, 22.6 MB after gzip. The map they're made from is about half a megabyte.

On any phone network the recipe wins, so the phone does the cooking. It runs in a worker, and the result stays in the browser's storage for the next visit. What it costs is a slower first start, and code that has to give the same city on the page and in the worker. [Notes](../data/out_fast_city.md)

Then came the first numbers from a real iPhone. Cool, it builds the city in 5 seconds. Saving its battery, it needs 22. So the finished city can travel after all, packed to 11.7 MB, and the first 8.6 are enough to start driving. The phone does a small job to see how fast it is, looks at how fast the line has been so far, and only sends for the finished city if that wins two seconds. A cool phone never pays for it. Whether a release carries it at all is one constant in `scripts/site.mjs`. [Notes](../data/out_start.md)

## 7. My own compression for the models

Car and people models were 10.26 MB of the download. The build now has its own coder. It sorts the points so each one can be guessed from its neighbors and stores only how wrong the guess was. That's 5.15 MB, and every number that goes in comes back exactly. The build unpacks each model again and stops if one differs.

A smarter version got it down to 4.88 MB. It also took 1.6 s to unpack instead of 1.2 s in the slow path, where a page doesn't allow WebAssembly. 270 KB wasn't worth that, so I kept the simpler one. Later another half megabyte came off without touching the coder: points now sit on a grid and move by at most a sixteenth of a millimeter ([`scripts/fine.mjs`](../scripts/fine.mjs)). [Numbers](../data/out_fast_bytes.md)

## 8. A default value that moved the sea by two meters

The worker that builds the city loads its own copy of the scripts. One day the finished city matched the old one except for the foot of the sea wall, which stood 2.1 m too high, and a freeway that was off by 6 mm. The worker didn't have `water.js`. The ground code asked for the water level, got nothing, and used a fallback.

The tests had missed it, because the test forgot the same file. What found it was a comparison of every number sent to the graphics chip, old build against new.

Now a missing script throws, and the page takes over the work. [`tests/builder.js`](../tests/builder.js) builds the city both ways and compares 281 lists. The rule since then: a fallback in shared code has to be loud.

## 9. One worker on small phones, two on big ones

The obvious split was to let the page lay the ground while the worker did the houses. The page started 0.7 s earlier on average, but two loads of the same build differ by up to 2.6 s, and the total work went up by 13 %. That isn't a gain, so I threw it out.

What works is a second worker, and only from four cores up. It draws the ground and packs finished meshes, about a third of what the first one had to do. On two cores nothing changes. [How the start works](ARCHITECTURE.md#startup)

## 10. The player's car has a shadow map to itself

The Embarcadero flickered, and the palm trees looked guilty. With the car's own shadow switched off, the picture stood still.

The shadow map of the city lies fixed on the ground, so that the shadows of houses don't crawl while you drive. Its points are 3.4 cm wide. A car moving across that grid covers different points in each frame, so the edge of its shadow jumped sixty times a second, three meters from your eyes.

Now the car carries a small map that travels with it, 512 points across at 1.25 cm each. The car lies still in it. It's one more render target per frame, and only the patch of road under the car ever reads it. [`src/ownshade.js`](../src/ownshade.js)

## 11. Far shadows are read along the road

Looking down a street, one pixel can cover meters of asphalt lengthwise and a few centimeters across. Shadows were read at one point of that pixel. The shadow of a pole far away came out as a dashed line that moved.

The shader now works out how the pixel lies on the road and, where it's long, takes five reads along that stretch. The shadow of the pole fades out with distance, like it does for your eyes. Near the car nothing changes and nothing is paid. (`SKY_LAY` in [`src/sky.js`](../src/sky.js))

## 12. Flicker is measured on film

A still frame hides flicker completely. So the test is a film: 16 frames, 4 cm and 1/60 s apart, each laid over its neighbors along the way things move. A spot that is bright once and dark before and after counts as a flash. [`tests/film.py`](../tests/film.py) prints where it was and which object did it.

It found that thin palm leaflets blink because the chip picks the wrong blur level for a card seen at an angle. Correcting that took out three quarters of the flicker from the palms.

It also taught me not to trust one number. At one point the score was the best ever, because a wrong constant had switched off every sharp shadow in the city. So the pictures get looked at too.

## 13. Frame cost is counted, because I couldn't time it

The machine this was built on has no graphics chip, and a software renderer says nothing about a phone. So [`tests/work.py`](../tests/work.py) counts instead: for each draw, corners times arithmetic and pixels times arithmetic and texture reads, taken from the shader text the game really sends.

It changed the order of the work. On a phone a pixel costs about thirty times what a corner does. Leaves are the worst, because the chip paints every layer of them, so haze and sky light on a leaf are now worked out at the corners of its card. An earlier round of counting took 4th Street from 9.0 texture reads per pixel to 5.7, and the picture changed by less than one step of 255 on average.

A count isn't a frame rate. I still don't have a good set of numbers from real phones.

## 14. Every file is named after its content

Each release used to sit in one folder named after everything in it. Change one line, and whoever came back downloaded all nine megabytes again.

Now each file has a folder named after its own hash, so the browser can keep it forever. Cars travel in one bundle per type, people in three. The bundles add 2 % to a first visit. On a second one you load only what changed. [`scripts/site.mjs`](../scripts/site.mjs)

## 15. No extra grip

At 60 mph with the wheel all the way over, the car went straight on. More grip would have been a one-line fix and would have broken everything the car is measured against: 0 to 60 in 2.74 s, 60 to 0 in 30.1 m, 1.13 g around a circle, all inside the range of road tests.

Real cars have the same problem and solve it with stability control, so that's what I built. It closes the throttle and brakes the inner rear wheel. A right angle at 60 now takes about half the road it did, and the car leaves it at 30 mph instead of 74. If you come in at 50 you still run wide.

There are places where I do bend the truth. Real tires at a steady 30 mph are 9 dB louder than the engine. I turned them down, because I like engines. Those are listed where they happen: [driving](../data/out_widebody.md), [sound](sound.md#where-the-game-leaves-the-truth-on-purpose).
