# From synthesised to recorded, 25 December 2026
Hashim: "make things very very realistic", "no new things". Continues `out_real_sound.md`, `out_sound_mix_phys.md`, `out_feel_engine.md`. Everything is still worked out in src/audio.js; no recording was used, copied or measured. **Nobody has listened to it.** Everything here is measured by program.

## What gave it away, by measuring
| Found in the old sound | Figure to hold it against | Now |
|---|---|---|
| **A blanket over everything.** Engine at full gas, 2,500 rpm: 4 kHz lay 21 dB under 1 kHz, 8 kHz 48 dB (per Hz). At idle nothing at all above 7 kHz | Drive noise of cars, octave bands 1 / 2 / 4 / 8 kHz: 84.2, 86.9, 83.3, 76.1 dB [1], per Hz 0 / 0 / -7 / -17 dB | 0 / -2 / -11 / -20 dB; a sports car's orders stand higher, so its hiss lies lower than that of the average car |
| **Notes up to 4 kHz.** Notes over noise at 1.5 to 3 kHz: 8 to 18 dB at full gas | in a real exhaust the gas is louder than the notes above some 2 kHz (rule, no figure found) | 2 to 9 dB |
| **One slap instead of a street.** Walls 11 m either side: a single echo 1.6 dB under the engine after 64 ms, then nothing (dying away "20 ms") | geometry: first echo 12 dB down at 6 m from the car, then to and fro; streets of this width die away in 1 to 2 s | direct 7 dB over all echo, 1.2 s; alley of 14 m: 3 dB, .75 s; by the open water 32 dB |
| **It repeats.** Idle after 6 s (likeness .44), road and wind after 4.2 s, distant cars always the same four in 13 s | - | idle .20; the noise runs twice at two speeds and comes round after about a minute; cars far off by dice |
| **It stands still.** Steady driving: level within .03 to .14 dB | tacho needles wander by some 5 to 10 rpm; asphalt changes every few metres | revs, loudness and brightness wander by dice; the road has patches that belong to the place |
| Wind from walking pace on | asked for: from 40 mph | under 30 mph 13 dB lower than it was, the same from 50 |
| World from the seat cut off above 1.5 kHz | glass and steel keep out little below, more above, but nothing altogether | shelf: 6 dB below, 23 above; with a broken window half of that |
| Flange, voices, gulls: clean tones | - | breath and roughness in all three; voices reach above 1 kHz |
| Bus: the same hum as a robotaxi | the game's buses carry no poles: hybrids | diesel, fan and motors, hardly moving with the speed |

## Sound by sound
- Engine: `n.airG`. Noise passes a gate that the pulses of the engine's own loops turn, so it comes in puffs at idle and as a rasp at high revs, and never twice alike. Injectors and valve seats tick at 3 to 7 kHz, heard only when little gas flows.
- Bangs on the overrun: each one a blast of 1 to 2 ms, sent through the same pipes as the engine. Three of each kind instead of one, in runs that follow the strokes but skip some; loudness spread over some 10 dB.
- Both tailpipes reach both ears (42 % instead of 26 %): on headphones the engine stands behind the car and not in the head.
- Under the ramps over Bryant Street the echo is nearly twice as strong.
- Wheel knocks, joints, rails, air brakes, wheels over crossings: two or three of each, never one twice in a row.
- A mistake mended: loose parts never rattled, because two things shared one memory.

## Cost
Memory of all sounds 21.8 MB (21.7 before), working them out 1.9 s of processor time (1.9). One more loop of noise, four small nodes for the gas, two for the echo.

## Not there
- The hum of trolley wires: no bus in the game carries poles, so there is nothing to hear.
- Figures from [1] are quoted from memory of the published table; the pages found could not be opened here. No recording's own spectrum was measured.

## Source
1 Directive (EU) 2015/996 (CNOSSOS-EU), appendix F, coefficients of light vehicles for rolling and propulsion noise
