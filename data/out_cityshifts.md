# Shifts in town: a lifted foot is not a wish for a higher gear

Looked up and measured on 2 January 2027. [S] source opened and read, [M] measured here, [A] assumed for the game.

## What was wrong

After a real pull the gearbox kept its gear for 1.3 s once the foot was off, then went up while the car was still rolling towards the corner or the light. At the next touch of gas it came down again. After a brake it did the same 1.2 s later. [M] Six pulls of 1 s at half pedal from 25 mph, with 3 s of coasting after each: 10 shifts in 24 s.

## Sources

- [S] Porsche 911 Carrera driver's manual, chapter Tiptronic S, selector position D, [printed page 195](https://www.manualsdir.com/manuals/186358/porsche-911-carrera.html?page=197). "Unwanted upward shifts, e.g. before bends, are prevented by swiftly releasing the accelerator pedal." Under braking it changes down earlier the harder the car slows, so that "when you accelerate out of the bend you do not have to shift down". No times or speeds are given. This is the older five-speed automatic, not the eight-speed double clutch of our car.
- [S] [US patent 5,025,684](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5025684), Porsche, 25 June 1991, columns 2 to 4 and claims 1, 3, 6 and 7 (a scan, read by text recognition). It names the fault: usual gearboxes go up when the pedal is taken back, and then "one or several backshifts" are needed to accelerate again. Its remedy:
  - a pedal taken back faster than a limit delays the shift up by T1; after a brake T2 does the same
  - after that the shift up may wait for a further T4, until the car is driven again: pedal above a line that depends on the revs, and speed rising
  - the times are "for example, between 1.6s and 3s", longer in a sporty program. The limit of the pedal's speed has no number
- [S] [US patent 5,505,671](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5505671), Bosch, 9 April 1996, abstract only: on the overrun a shift *down* can add engine braking. Not used.

A patent describes a design, not a measured car. No shift map, road-test trace or manual of the eight-speed gearbox with these numbers was found. That it does the same is [A].

## What the game does

`Car.coast` in `src/car.js`. A quick lift after a real pull, or the brake, sets it to 1.6 s. It runs down only while the car is driven again. Until it is over the gearbox goes up at 6,700 rpm at the earliest, the limit it already had in a fast bend. Shifts down, the paddles and the kickdown are as they were.

| number | value | kind |
|---|---|---|
| time of driving before it may go up | 1.6 s | [S] the shortest of the patent's example |
| quick lift | after more than 35 % push for at least .15 s, and from 35 to 12 % in under .35 s (less after a shorter pull) | [A] |
| driven again | push above 5 %, speed not falling by more than .1 m/s2 | [A] the patent wants it rising, but then a steady speed would never get its gear |
| ends at once | push above 60 %, or slower than 1.5 m/s | [A] |

## Before and after

[M] `src/car.js` alone, 120 steps a second, flat dry road, no steering, default handling. Before is commit 443fa2c. Both got the same pedals. Each entry is mph / gear / rpm.

25 mph steady, then half pedal 1 s, nothing 3 s, 40 % for 2 s:

| s | before | after |
|---|---|---|
| 1 | 33.0 / 3 / 2497 | 33.0 / 3 / 2497 |
| 2 | 31.6 / 3 / 2454 | 31.6 / 3 / 2454 |
| 3 | 29.6 / **4** / 1665 | 29.4 / 3 / 2283 |
| 4 | 27.7 / 4 / 1558 | 27.3 / 3 / 2116 |
| 5 | 32.8 / 4 / 1814 | 32.4 / 3 / 2471 |
| 6 | 38.4 / 4 / 2132 | 38.0 / 4 / 2267 |

45 mph steady, then 60 % brake 1 s, nothing 3 s, 35 % gas 3 s:

| s | before | after |
|---|---|---|
| 1 | 24.9 / 2 / 2992 | 24.9 / 2 / 2992 |
| 2 | 21.8 / 2 / 2495 | 21.8 / 2 / 2495 |
| 3 | 19.7 / **3** / 1530 | 19.3 / 2 / 2218 |
| 4 | 17.8 / 3 / 1383 | 17.0 / 2 / 1954 |
| 5 | 21.5 / **2** / 2417 | 21.1 / 2 / 2366 |
| 6 | 26.0 / **3** / 1989 | 25.6 / 3 / 1955 |
| 7 | 30.6 / 3 / 2339 | 30.1 / 3 / 2303 |

| | before | after |
|---|---|---|
| shifts in the six pulls above | 10 | 0 |
| shifts in the brake trace | 6 | 4 |
| a minute of gas, coast, brake, gas, coast | 26 shifts, mean 2,243 rpm | 9 shifts, mean 2,520 rpm |
| 5 m/s faster on a full pedal, 1.5 to 2.3 s after a lift, mean of 24 | 1.00 s | 0.80 s |
| the same at 70 % | 1.21 s | 1.09 s |
| the same from a steady 30 mph, full and 70 % | 0.88, 1.04 s | 0.88, 1.04 s |
| most revs in 4 s after a brake, up to half pedal, 8 to 35 mph | 3,376 | 3,682 |

`node tests/gears.js` holds it. Four of its new checks fail on the old car.

## Looked at and left alone

- Steady 15, 25 and 35 mph on climbs up to 18 %: no shift in 30 s. Braking from 35 mph: one gear at a time, never up.
- A long steep descent without a quick lift or a brake still lets it go up (from 12 % at 20 or 30 mph). The steepest street in the area has 6 % (`out_hill_start.md`), and there the car slows down by itself.
- The kickdown to first at 25 mph. No source was found that says whether the real one does that.

## Cost and limits

- One number and a few comparisons a step, no garbage, nothing drawn.
- The car slows a little more while it coasts, because the longer gear brakes more: .4 mph after 3 s. It is also louder there.
- The fingerprint in `tests/real.js` changes, as with every change of the drive, and that check fails until it is renewed: `1ea13679587650ecfa113eff2e7b3d7d6d839475`, and `c1242bae9db2c88f14836acc6e5a8ddca3072a07` with `--no-use-std-math-pow` (Node 24.24).
- Steering by thumb is as good as before: 72 other routes of `tests/thumb.js`, 179 hits before and 183 after, off the lane 4.7 and 4.8 %.
- Not tried: a phone, a browser, a slope together with this change, or what it sounds like.
