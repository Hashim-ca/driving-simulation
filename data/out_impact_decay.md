# How long a wall hit sounds, 1 January 2027

Keep the sound and the check as they stand. At 30 mph the default exterior
render misses the 200 ms ceiling by 14 ms. The ceiling is a tuning choice.
I found no measurement that puts the last 10 dB crossing there.

## What was measured in real cars

- [Frontal crash pulses, appendix 1](https://www.researchgate.net/publication/233738149_Homogenization_of_Vehicle_Fleet_Frontal_Crash_Pulses_from_2000-2010).
  At 48 km/h into a rigid barrier, adjusted mean pulse durations for small,
  midsize and large passenger cars were 94.1, 98.3 and 99.6 ms (104, 74 and
  35 vehicles). These are accelerometer measurements of deceleration under
  load. They give a scale for the push. A microphone can still pick up
  vibrating panels, secondary contacts and reflections after it ends.
- [Airbag noise, part III, introduction and methods](https://pmc.ncbi.nlm.nih.gov/articles/PMC3217582/),
  the source in `docs/sound.md`, mentions under 200 ms to explain how fast
  an airbag must fill. The experiments measure pressure from restraint
  devices at occupant positions. There is no exterior 10 dB criterion.
- [Hohmann, SUVA, section 1 and table 1](https://studylib.net/doc/7602407/1.-measurement-of-collision-noise).
  A Golf II hit the rear wing of a Citroën BX at 50 km/h. At 5 m outside,
  the C-weighted peak was 128 dB and the A-weighted sound exposure level
  was 99 dB. Inside on the passenger side with the driver's window open
  these were 133 and 101 dB. Neither the peak nor the integrated exposure
  tells us when the level last crossed a threshold. The obstacle and the
  microphone positions differ from the game too.
- [Street impulse responses, figure 2](https://backoffice.biblio.ugent.be/download/4284361/4284378#page=7).
  In a 5.4 m street the ratio of later to earlier energy fell in steps
  about 16 ms apart as reflections arrived. This illustrates the effect of
  street width on decay. That ratio and the game's moving average measure
  different things. The game also has a wider street and a sustained source.

## Repeating the game measurement

At `6e9db11`, run each seed separately with an empty temporary directory.
Use the detailed output for milliseconds. The summary rounds to two
significant figures.

```sh
for seed in 7 1 19; do
  dir=$(mktemp -d)
  flock /tmp/lock env SEED="$seed" node tests/acoustics.js "$dir" src/audio.js crash,crashSeat
  flock /tmp/lock python3 tests/acoustics.py "$dir" --more
done
```

The offline renderer injects four front wall hits per speed, three seconds
apart, with the engine off. The assumed force pulses are 100, 100, 105 and
110 ms in speed order. The façades are 11 m either side. The camera is
6 m behind the car or in the seat. The output includes the limiter and
street returns. These are scripted contacts, independent of the car solver.

`drop` measures the last centre of a 10 ms window above the specified
level relative to the loudest window, timed from contact. At 48 kHz the
test averages left and right, applies A-weighting and averages power across
the four hits before finding crossings. Averaging four crossing times would
give a different answer.

## Results

Milliseconds from contact, **10 dB / 20 dB** below peak. Each pair comes
from four hits at one speed and one listening position.

| Seed | Ear | 5 mph | 15 mph | 30 mph | 45 mph |
|---|---|---|---|---|---|
| 7 | Outside | 89 / 179 | 92 / 216 | 214 / 372 | 206 / 418 |
| 7 | Seat | 79 / 189 | 93 / 216 | 137 / 361 | 207 / 402 |
| 1 | Outside | 90 / 181 | 94 / 193 | 211 / 396 | 215 / 417 |
| 1 | Seat | 75 / 187 | 97 / 234 | 219 / 392 | 216 / 421 |
| 19 | Outside | 94 / 191 | 95 / 229 | 215 / 368 | 219 / 408 |
| 19 | Seat | 84 / 188 | 95 / 191 | 190 / 276 | 209 / 406 |

At 30 mph outside, all three seeds miss the ceiling. Individual hits range
from 202 to 240 ms outside and 128 to 244 ms in the seat. These are ranges
from a small set of variations on the same synthesis, not confidence
intervals for real crashes.

For seed 7 outside at 30 mph, inspecting the window powers inside `drop`
shows the first fall through −10 dB at 107 ms. The sound rises back above
that line several times, last from 159 to 214 ms. The 105 ms push has
already ended. The four individual final crossings are 203, 234, 224 and
202 ms. Each hit exceeds 200 ms on its own.

There are several possible contributors. At this speed `knock` starts
another `wreck` about 25 ms in and another `crush` at 63 ms, both played
slowly. The contact strips also feed the walls and reverberation. The seat
changes layer gains and filtering. The crossing alone cannot tell how much
each contributes. Trimming those layers to meet 200 ms could also shorten
the 45 mph hit. Its 20 dB time is consistently longer than at 15 mph even
when its 10 dB time comes out shorter than at 30 mph.

To judge a 14 ms excess physically would take time histories from comparable
wall tests with known microphone positions, weighting and gain control.
No listening test or phone playback was performed.
