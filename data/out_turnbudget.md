# What a fast turn costs, and a false 30 Hz cap, 2 January 2027

Measured from 2e6f5b1 on a shared machine without a graphics chip. Counts are
measured, phone costs are simulated. No iPhone was used.

## Guidance read

- [Apple, tile-based deferred rendering](https://developer.apple.com/documentation/metal/tailor-your-apps-for-apple-gpus-and-tile-based-deferred-rendering):
  the chip works out what is visible in a tile first and shades only that.
- [Apple, WWDC 2020, 10632](https://developer.apple.com/videos/play/wwdc2020/10632/):
  opaque things first, then those with `discard`, then translucent ones. Only
  opaque ones let the chip reject everything beneath them.
- [Apple, WWDC 2019, 606](https://developer.apple.com/videos/play/wwdc2019/606/):
  overdraw is shader invocations divided by pixels stored; keep the non-opaque
  part small.
- [MDN, WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices):
  a smaller back buffer trades quality for speed; flush after a fence.
- [WebKit bug 168837](https://bugs.webkit.org/show_bug.cgi?id=168837): iOS holds
  requestAnimationFrame at 30 a second in Low Power Mode.

The game already follows the order Apple asks for (`order` in main.js), and has
paints without `discard` for cars that do not dissolve (`Fade.car`).

## Clean turns cost little more

Seven right turns (the junction picker found no left one), 8.5 m/s (19 mph),
24 m before and after, `?test&ads=7`, 390 x 844, work step 2, kinematic path.
Draws and triangles come from every second picture, medians over each part.
Here "turn" means yawing faster than 0.15 rad/s.

| Turn | Behind: draws straight / turn | Triangles, thousands | Seat: draws | Triangles, thousands |
|---|---:|---:|---:|---:|
| 2nd to Brannan | 161 / 150 | 426 / 383 | 157 / 150 | 416 / 386 |
| 2nd to Townsend | 174 / 148 | 448 / 370 | 170 / 149 | 421 / 328 |
| 2nd to King | 151 / 122 | 386 / 310 | 150 / 127 | 396 / 317 |
| 3rd to Townsend | 180 / 177 | 488 / 460 | 175 / 169 | 474 / 430 |
| 3rd to Brannan | 176 / 178 | 476 / 474 | 173 / 176 | 488 / 461 |
| Brannan to King | 181 / 119 | 450 / 275 | 183 / 114 | 455 / 283 |
| Townsend to King | 144 / 130 | 359 / 317 | 142 / 127 | 371 / 314 |

The highest picture had 197 draws and 629 thousand triangles (limits 350 and
900). No shader program was made in any of the 14 drives.

Pixels shaded, in screens: `tests/work.js` without its triangle shapes, one
sample a pixel, a solid pixel counted once. Four to six pictures a part, in
eight drives. Median of the turn against the approach: 0.55 to 1.16 times;
the highest single picture 1.30 times its approach (Brannan to King, seat).
The street after the turn is often dearer than the turn, because of leaves.

Repeated work: game script without drawing took 1.3 to 2.6 ms a picture at the
median. The fan of sight lines is worked out anew only after 0.5 m or 2.3
degrees, not every picture. Nothing in fade.js showed up as a cost, so it stays.

## Sliding turns: smoke

Real physics, full gas, handbrake 1.2 s, two junctions, a count every 0.3 s:

| | Approach | Highest | Of that smoke |
|---|---:|---:|---:|
| 2nd and Brannan | 1.28 to 1.69 screens | 2.90 | 1.75 |
| 3rd and Brannan | 1.31 screens | 2.90 | 1.45 |

So the largest extra cost of a hard turn is the plates in src/smoke.js, one
over the other, although the pictures show a small puff. Its shader drops a
pixel (`a < 0.004`) only after four texture reads and both boxes of the car.
Worth trying there, not tried here: leave before the later reads where the
smoke can only be thinner than that, and plates no larger than what shows.
Both change a shader. A smoke pixel may cost less than a wall's, so 2.2 times
the pixels is not 2.2 times the milliseconds.

## The fault in pace.js

A chip that misses every other beat shows 33 ms. So does a phone that saves its
battery. On the rung of 1.5 points three such seconds were enough, also in a
turn, to take the phone for one held at 30. It then got more points, not fewer,
and with those it could not reach 60 again on the straight. The same mistake
could come from a second that was half turn, half straight.

This decision requires three consecutive calm samples at the ends of the one-second windows. A brief turn between samples can go unnoticed. The separate failed quality trial can still infer a cap on very slow devices. The thresholds,
ladder, shaders and per-frame work are as before.

Simulated with the chip curve of tests/pace.js (6.5 ms at two points, times a
factor for a slower phone), seeded, 300 s, turn cost 1.6 times, phone 2.2 times
slower than the iPhone measured:

| Turning | Late on straights before / after | Late in turns | Mean points before / after |
|---|---:|---:|---:|
| 6 of 20 s | 4659 / 87 | 2310 / 2700 | 2.66 / 1.59 |
| 5 of 10 s | 3093 / 87 | 4170 / 4502 | 2.47 / 1.61 |
| 3 of 8 s | 4236 / 87 | 2801 / 3332 | 2.62 / 1.53 |

Late: over 1.5 beats of 60 Hz. The price is a softer picture and somewhat more
late pictures in the turns themselves. In 540 drives of 200 s (turns 1 to 2
times as dear, phones 1 to 2.6 times slower) 68 ended held at 30 before and none
after; late pictures on straights fell from 201,762 to 44,559, those in turns
rose from 422,162 to 443,267. Four drives had more late pictures in all.

**When it matters.** At up to 1.2 times the cost, which is where clean turns
mostly lie, old and new did the same in all simulated drives. The difference
begins at about 1.3 times, mostly on phones 2.2 or more times slower than the one
measured (2.5 at 1.3 times). Slides pass that in pixels; in milliseconds nobody
has measured it.

A real cap is still found, but later if one turns a lot: 2.5 points after 12 s
instead of 10 with 5 of 10 s in turns, 10 instead of 8 with 3 of 8, the same
with 6 of 20. Someone who never reaches three calm samples keeps the softer picture.

## Checks and limits

`node tests/pace.js`: all earlier lines are the same, letter for letter. Of the
six new ones the three with heavy turns fail on the old pace.js.

With `?test` tune() does not run. Old and new build both stayed at ratio 1, work
2, no moves and no new program through the turns. Traffic is dealt differently
from load to load, so pictures of one turn are not equal to the bit: five
pictures, old against new 1.6 to 2.1 levels apart on average, old against
another load of old 3.8 to 6.2. The change itself is not seen by such pictures,
since they hold pace still. film.py was not run: no fade or drawing code changed.

Not known: milliseconds on a phone, heat, left turns, night, rain, other work
steps, and phones that are slow on straights too (from 2.7 times on, they are
still taken for held at 30, as before).
