# A 30 Hz cap that begins after loading

WebKit [landed a 30 fps requestAnimationFrame throttle for iOS Low Power Mode](https://bugs.webkit.org/show_bug.cgi?id=168837#c11).
[WebKit's discussion of higher frame rates](https://bugs.webkit.org/show_bug.cgi?id=173434)
also describes device and setting differences. A callback interval measures the page's
opportunity to draw. It cannot identify a power setting or prove what reached the screen.
Here 30, 60 and 120 Hz mean intervals of 33.33, 16.67 and 8.33 ms respectively.
The game still uses its 60 Hz policy for both faster rates.

## Why the picture stayed soft

In 6575b9a, main.js counts callbacks during loading. If the cap starts later,
Pace can discover it by lowering quality and seeing no speedup, or by reaching
the bottom of its normal range. A fast GPU prevents the first experiment and
keeps the game above the bottom. Meanwhile 33 ms never qualifies as a good
60 Hz frame. The saved quality can stick for the whole drive.

Use the existing three consecutive one-second windows with trimmed means
between 32 and 35 ms. For this extra route into saver mode, each window must
also have over 75% of intervals between 30 and 36.5 ms and average script time
below 7 ms. Require a positive median fence time below the existing 13.5 ms
budget at decision time, outside a trial and a turn or crash. All thresholds
come from pace.js. Two windows below 24 ms still end saver mode.

## Replay

Run `node tests/pace.js` with each version of src/pace.js and the same tests.
These are deterministic simulations. The existing iPhone cost curve uses a
6.5 ms scale from the project's phone measurements. Assume a fixed clock,
4 ms script, DPR 3, a saved ratio of 2 with work 2, and the harness's seeded
±7% GPU variation, noisy fence readings and rounding to display beats.
Start at 60 Hz, cap at 30 Hz from 1 to 40 s, then drive until 80 s.
For the 120 Hz case assume 0.75 times the GPU cost to fit the shorter interval.
Neither run is a recording of an iPhone.

| Return rate | First full quality before | First full quality after | Frames over 1.5 beats before / after |
|---|---:|---:|---:|
| 60 Hz | 42 s | 11 s | 0 / 0 |
| 120 Hz | 42 s | 11 s | 0 / 0 |

Both runs reached ratio 2.5 at 5 s, saved ratio 3 in the 30 Hz slot and
returned to the fast policy. At 20 s the old ratio 2 renders 4 pixels per
CSS square pixel versus 9 at ratio 3. Detail reach goes from 1.35 to 2
(Pace.WORK, subject to main.js's triangle limit). This costs more GPU work
and potentially battery life. No ceiling, shader, physics step or per-frame
allocation changed. In the existing six-second hold test the final climb
moved from 8 to 9 s. Other existing test logs were unchanged.

Two 60 Hz controls start at ratio 2.5 and miss every other beat due to
about 20 ms of GPU or script work. Both drop to ratio 2 at 6 s and stay
on the fast policy. A fence includes queue and polling delay and can be
stale. Unmeasured compositor work could still look like a cap. A GPU
that slows down to fill the interval may never meet this extra test.
Power, thermals, actual presentation and visual quality need device checks.
