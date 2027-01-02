# Wind at the driver's seat with a side pane missing

## What was measured on the road

[Rossi and Nicolini, paper 128, pp. 2–4, Table 1 and Fig. 2](https://www.crbnet.it/File/Pubblicazioni/pdf/1143.pdf)
measured near the driver's window-side ear with a screened B&K 4189, coasting downhill in neutral with quiet tyres and insulating covers. They subtracted the closed-window contribution. These are **linear equivalent levels** for the fully open driver's window, dominated by 16–31.5 Hz.

| km/h | Bravo, dB | Passat, dB | Mean rise from 40, dB |
|---:|---:|---:|---:|
| 40 | 99.5 | 99 | 0 |
| 60 | 108.5 | 106.5 | 8.25 |
| 80 | 114.5 | 113 | 14.5 |
| 100 | 117 | 116 | 17.25 |
| 120 | 118.5 | 117 | 18.5 |
| 140 | 120 | 118.5 | 20 |

The [Mitsubishi Motors Technical Review 14, pp. 33 ff.](https://mmc-manuals.ru/manuals/misc/technical_review/technical_review_2002.pdf#page=33) gives sixth-power scaling for aerodynamic noise in its introduction. Its front-seat dummy-head comparison used a fixed 120 km/h tunnel speed. It cannot establish a low-speed cutoff or the effect of a missing pane. The sealed car keeps the existing highway fit and the deliberate mix under the engine described in [the mix notes](out_sound_mix_phys.md).

## Choice and limits

At 443fa2c a missing pane multiplied wind already gated between 11 and 21 m/s. At 40 km/h that gate alone costs 39 dB. The road data give a much gentler rise and then flatten above 80 km/h.

Assume a missing side pane behaves like a fully lowered window. Use a pressure exponent of 2.4 through 80 km/h for the opening alone (14.45 dB per doubling, from the measured 14.5), then use 1 (6.02 dB per doubling). Add powers on the existing noise band. At 80 km/h the opening term is 4.1 times speed in units of 20 m/s. Dividing by the sealed term at that speed gives 3.46, or 3.60 total in quadrature, matching the old open/shut amplitude ratio. The .26 modulation depth keeps roughly the same pulse there. The slow smoothing for shut glass, faster smoothing with damage, 11 Hz flutter, rear and multiple pane weights are game choices. Below 40 and above 140 km/h the curve is extrapolated.

Only the relative speed trend transfers. The phone gets audible filtered noise as a cue for the pressure fluctuations. There is no attempt to play infrasonic pressure at measured levels. The study does not establish the audible-band slope, a calibrated open-minus-shut cabin SPL or the effect of other broken panes.

## Matched renders

```sh
git show 443fa2c:src/audio.js > /tmp/cabinwind-old.js
flock /tmp/lock node tests/cabinwind.js /tmp/cabinwind-old.js
flock /tmp/lock node tests/cabinwind.js
```

Seed 7, stereo 48 kHz offline Web Audio, 60 updates/s, engine off, seat camera, intact or left pane gone. Tap only wind before the car bus and compressor. Average squared samples across both channels over the final two seconds of each four-second plateau. RMS is relative to digital amplitude 1. Subtract shut power from open power before taking the dB rise from 40 km/h.

| km/h | Shut both, dBFS | Open before, dBFS | Open after, dBFS | Rise before, dB | Rise after, dB |
|---:|---:|---:|---:|---:|---:|
| 0 | silent | silent | silent | — | — |
| 20 | silent | silent | -63.64 | — | -14.10 |
| 30 | silent | silent | -54.92 | — | -5.37 |
| 40 | -100.64 | -89.50 | -49.55 | 0 | 0 |
| 60 | -56.41 | -45.10 | -39.90 | 44.41 | 9.55 |
| 80 | -45.59 | -34.34 | -34.32 | 55.17 | 14.89 |
| 100 | -39.94 | -28.74 | -31.47 | 60.78 | 17.41 |
| 120 | -36.03 | -24.92 | -29.71 | 64.59 | 18.69 |
| 140 | -32.73 | -21.55 | -27.89 | 67.96 | 19.93 |

Largest absolute error in rise across the measured points fell from 47.96 to 1.30 dB. The test allows 2 dB for filter movement and gusts and holds the 80 km/h open/shut difference within 0.5 dB of baseline. These are engineering tolerances on a fitted curve. The roughly 40 dB change at 40 km/h is for isolated wind only. Tyres, engine and traffic can mask it.

Phone cost by inspection and byte count against 443fa2c: no additional audio nodes, buffers, per-sample work, frame allocations or parameter call sites. With glass missing in the seat view, one extra power, minimum and square root per sound update plus scalar arithmetic. Below the old cutoff the gain can now schedule up to one target per update. Source grew 220 bytes, 83 bytes with gzip -9n. No device timing, speaker listening test or whole-mix loudness measurement.
