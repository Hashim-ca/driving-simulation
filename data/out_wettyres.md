# Water at the player's tyres

## Roadside evidence

G. Descornet, [Vehicle noise emission on wet road surfaces](https://www.conforg.fr/internoise2000/cdrom/data/articles/001040.pdf), Inter-Noise 2000, sections 2–4 and figure 3. Controlled passes on a 40 m section with a 2 litre petrol car on 195/65 R15 tyres. The tanker applied 0.5 mm of water in total. The road dried between runs. There was no falling rain during measurement.

Figure 3 is the useful case here. On smooth asphalt at **45 km/h in third gear**, I read roughly 0, +7 and +16 dB wet minus dry at 1, 2 and 4 kHz from the plotted points (allow about 1–2 dB reading error). The axis says dB lin. These are three-second average spectra of the whole passing car. The peak A-weighted level is a separate measurement. The paper gives +1.6 ± 1.5 dB(A) for the car across sites and speed/gear combinations from 45 to 90 km/h (95% confidence interval). Some combinations went quieter. There was no clear systematic effect of speed on the difference.

Use the **shape** of the smooth asphalt result for the outside view. A following camera, isolated rolling sounds and a roadside microphone hearing the whole vehicle differ. The average peak difference cannot set tyre gain. This paper gives no cabin transfer, puddle depth law or low-speed curve.

## Matched renders

Run from the project root. The optional file argument reports measurements without enforcing today's limits.

```sh
git show 7079176:src/audio.js >/tmp/tyre707.js
node tests/wettyres.js /tmp/tyre707.js
node tests/wettyres.js
```

Each run renders two 30 s stereo signals in memory with tests/webaudio.js at 48 kHz, seed 7. Same moving car positions and road grain, one dry control. Tap roar, hum and hiss after their filters and gains before compression. Prescribed speed, wheel offsets from Car, level asphalt, no paint. Update at 60 Hz. Each five seconds begins dry. Set all four wheel values to 1 from 0.5 to 2.5 s, then drive across a 2 m strip of water starting at the car origin's 3.5 s position. The uniform case uses Weather.wet alone and has no strip. The field is synthetic. Ground.wet normally ranges from .12 to 1 after rain and represents no measured depth.

Measured changes below are wet minus matched dry in dB, **7079176 → this change**. Sum both channels' spectral energies with 2048-sample Hann windows, half overlap. A uses the weighting from tests/mix.js (constant cancels), the other columns use unweighted third octaves. Use 1–2.5 s for the wet stretch and 3.5–3.65 s for a slice through the puddle response.

| View and water | km/h | A | 1 kHz | 2 kHz | 4 kHz |
|---|---:|---:|---:|---:|---:|
| Behind, mapped | 20 | 5.82 → 3.74 | 4.54 → −0.27 | 7.19 → 5.44 | 8.27 → 9.17 |
| Behind, mapped | 30 | 8.00 → 5.13 | 6.34 → −0.14 | 10.09 → 7.08 | 11.70 → 12.39 |
| Behind, mapped | 45 | 8.36 → 5.26 | 6.65 → −0.15 | 10.73 → 7.35 | 12.41 → 13.06 |
| Behind, mapped | 60 | 8.28 → 5.21 | 6.57 → −0.18 | 10.71 → 7.32 | 12.38 → 13.03 |
| Behind, uniform | 45 | 4.36 → 5.27 | 3.18 → −0.09 | 6.38 → 7.41 | 7.53 → 13.09 |
| Behind, puddle | 20 | 2.85 → 2.16 | 2.82 → 1.14 | 3.86 → 4.09 | 4.17 → 5.04 |
| Behind, puddle | 30 | 3.98 → 2.71 | 3.56 → 0.51 | 5.21 → 4.72 | 5.84 → 6.80 |
| Behind, puddle | 45 | 4.22 → 2.86 | 3.58 → 0.14 | 5.56 → 4.81 | 6.24 → 7.20 |
| Behind, puddle | 60 | 3.95 → 2.79 | 3.38 → 0.28 | 5.15 → 4.60 | 5.73 → 6.63 |
| Seat, mapped | 45 | 4.71 → 4.71 | 3.71 → 3.71 | 8.64 → 8.64 | 10.42 → 10.42 |

The final 0.4 s of each interval returned to dry within 0.01 dB. The full dry renders and the wet seat renders from 26 s onward matched sample for sample across builds (SHA-256 of both float channels).

## Tuning and cost

The 1 kHz surge obscured the distinction between spray and ordinary road noise. On bare asphalt outside, move the existing broad band up to 3.1 times its dry centre at full water and multiply its amplitude by 1.95. These are listening-model choices, as are the test tolerances. The 4 kHz rise still falls about 3 dB short of the figure. A single moving band also changes lower frequencies. Keep the mapped ramp from 1 to 9 m/s and use it for uniform wet asphalt too, so equal wetness has the same effect. Below 45 km/h this is extrapolation. The uniform road gains about 0.9 dB(A) at 45 km/h while mapped water loses 3.1. Keep the existing cabin, painted road and other surface settings. No change to traffic, skid warnings, horns, impact sounds or physics.

Source grew by 315 bytes, 130 bytes with gzip -9n. A few scalar operations per sound update, same two AudioParams, no additional nodes, buffers, samples or per-frame objects. No phone timing, Safari run or listening panel.

For the complete street mix, run `WEATHER=rain node tests/mix.js src/audio.js far /tmp/wetmix.json 2` with each source. On 2nd Street in uniform rain at 25 mph, the engine above everything else over 350 Hz went from +1.5 to +1.1 dB. At half and full pedal it lost 0.6 dB, leaving +10.2 and +21.1 dB respectively. Highest sample magnitude went from .855 to .856 with 21 voices maximum both times. This is one simulated drive. The mix harness printed plant and sign shader warnings in both runs. The test does not establish perceptual masking or horn audibility on a handset.
