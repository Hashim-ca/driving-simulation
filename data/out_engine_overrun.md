# The engine with the foot off, 1 January 2027

Continues `out_feel_engine.md` and the one law that `docs/sound.md` lists as broken (overrun too tonal). No recording was used. **Nobody has listened to the result: everything here is measured by program.**

## What was wrong

The hiss of the gas above 2.5 kHz is noise behind a gate, and the pulses of the engine turn the gate (`n.airG` in `src/audio.js`). The gate had no other input. So with the throttle shut and the fuel cut the hiss still came in puffs, one for each firing that does not take place, and carried the firing note as clearly as under full load.

## What the sources say

| Source, as read | Conditions | Says | Kind |
|---|---|---|---|
| [Doerfler, Wyse 2026](https://arxiv.org/pdf/2603.09391), II-D, III-D, V-D | synthesis by a model of pulses, validated on three sets of engine sounds; speed in rpm, torque in Nm | under drive combustion makes "rhythmic broadband transients"; in fuel cut-off "combustion ceases while steady aeroacoustic noise persists". Their noise has an envelope tied to the cycle under drive and none in fuel cut-off | a modelling choice and informal listening, no measured depth of pulsing |
| [SonoDyno](https://arxiv.org/pdf/2611.06262), II-A | 7 real engines of 4, 6 and 8 cylinders on a chassis dynamometer in a semi-anechoic room, 1,500 to 3,000 rpm | with the fuel cut the engine "only pumps air", all orders sink towards the noise; on six of the seven, high load leaves 1.3 to 1.8 times as many orders 6 dB over the floor | measured, no flat six named |
| [Selamet and others 2004](https://mae.osu.edu/sites/default/files/2021-12/J60.pdf), 5.3 | 4.3 l V6 on a dynamometer, tailpipe, throttle 100 and 35 % open, 1,000 to 4,500 rpm | wideband noise at 2 to 5 kHz, which they lay to flow through the exhaust and out of the pipe. From 3,000 to 4,500 rpm the level rises from 65 to 75 dB at full load, at 35 % it stays or falls a little | measured; 35 % open is not overrun |

Not found: a measurement of how deep the hiss of a real engine pulses on the overrun, or of its level against the orders. The Honda review (29-1) that an earlier note cites answered 403 and was not read.

## What was changed

With the foot off (load under .05, sliding) and above idling speed (950 to 1,500 rpm, sliding) the gate stands open by a steady amount, and the pulses move it by only .15 of what they did. The steady part is sqrt(1 - .15^2) of the rms of the pulses, so the power stays the same: noise is not added, it is spread evenly over time. `PUFF`, .175, is the rms of the two loops of the shut throttle as the gate hears them (.175 and .173). The level above 2.5 kHz stays within 1.1 dB. Loops, pipes, filters, gains, bangs, ticks and idling are untouched.

**Assumed:** the .15 that is left for the valves, the .05 of load, and the sliding limits of the revs. One gain node more, no buffer, nothing made per frame.

## Measured

`n.exO` alone or the scene `grid` of `tests/acoustics.js`, 48 kHz, no street, before the compressor. Depth: amplitude of the power above 2.5 kHz at the firing note (3 rpm / 60), over its mean. 0 is a stream, 1 and more are puffs. Level: 2.5 to 9 kHz, dB re full scale.

| rpm | full load | light, .1 | foot off, before > now | level foot off, before > now | all of the engine, dB(A), before > now |
|---|---|---|---|---|---|
| 1,500 | 1.37 | 1.40 | 1.50 > .72 | -60.2 > -61.3 | -50.9 > -51.2 |
| 2,500 | 1.28 | 1.33 | 1.33 > .51 | -58.4 > -58.4 | -46.4 > -46.4 |
| 3,500 | 1.28 | 1.07 | .94 > .36 | -55.8 > -55.5 | -41.8 > -41.8 |
| 4,500 | 1.33 | 1.18 | 1.00 > .44 | -52.4 > -52.7 | -37.0 > -37.1 |
| 6,500 | 1.38 | 1.10 | 1.01 > .45 | -49.8 > -50.3 | -33.1 > -33.2 |

- Load 1, .3 and .1: the same figures before and now.
- What still pulses on the overrun is in the loops themselves: their own breath and the ticks.
- Four different dice for the loops (90210, 4711, 31337, 777) give .41 to .51 at 2,500, 4,500 and 6,500 rpm.
- Lifting off from full load: no burst of hiss on the way, at 2,500, 4,500 and 6,500 rpm. Pressing again: the peak over settled full load is the same before and now (2.3, 2.1 and 1.6 dB).

`tests/sound.js`, `overrun()`, holds it: on the code before, its three lines about the stream fail (1.41, 1.11, 1.16); now .47, .44, .51.

## The law about the orders is not mended, and it is a shaky ruler

The count of orders 6 dB over the floor hangs on the dice of the loops. The code before, `grid` rendered with five dice, by `tests/acoustics.py`: 1.21 (the one the game has), 1.32, 1.39, 1.40, 1.41 times. One pair of 2 s windows moves by more than what it misses. Averaged over the five dice the ratio is 1.69 at 1,500, 1.34 at 2,000, 1.25 at 2,500 and 1.15 at 3,000 rpm: a real shortfall, but from 2,500 rpm on and smaller than the table suggests. This change works above 2.5 kHz and the count below 600 Hz, so it does not touch it.

Tried and thrown away, same five dice, 1,500 to 3,000 rpm, mean ratio 1.36 before:

| Trial, loops of the shut throttle only | Ratio | Why not |
|---|---|---|
| Pulses twice as long | 1.42 | within the scatter; the engine 2.7 dB(A) quieter at 4,500 rpm; no source for the length |
| Cylinders three times more alike | 1.50 | wins the count by taking weak orders away; what is left is a purer chord, the opposite of what was asked |
| Both | 1.63 | both reasons |
| Twice the breath in the loops (one die) | | adds noise to win a number |
| No weak pulses (one die) | | more tonal: harmonics over noise up by 1.7 to 3.2 dB |

## What this does not show

Whether it can be heard. The band lies some 12 dB (2,500 rpm) under 400 to 1,000 Hz on the overrun, and tyres and wind cover part of it while driving. The best chance is from behind the car, lifting off at high revs, on headphones. An iPhone and Safari were not tried.

Repeat: `GRID=2500:1,2500:0 node tests/acoustics.js /tmp/a src/audio.js grid`, and `node tests/sound.js`.

The whole table of `docs/sound.md`, old code beside new: 59 laws, 57 kept by both. The two that are not are the same before and now: the count of orders (1.21) and the length of the blow of a crash at 30 mph from outside (.21 s, limit .2; not touched here, `docs/sound.md` still says .2). Load lifts the top: 5.13 > 4.78 dB at 2,500 rpm, 3.9 > 4.23 at 4,500 (3 to 15 wanted).
