# The mirror image on the car (24 December 2026)
Player, iPhone: "Why is there a laggy reflection on the car's body? Sometimes."

## What was wrong
1. Paint and glass look into a small cube picture of the street (six sides). Two sides were new each frame, so each side jumped 20 times a second.
2. The shader was meant to make up for that from the place where each side was taken. That list lived in one array which the engine was handed once, at the start. The engine passes a value on only when `setValue` is called again. So paint always looked from where the car had stood at the start: after 8 m of driving nothing was made up for.
3. After one slow spell the game drew one side every second frame (5 times a second) and remembered that for three days (`soma-pace`). This is the "sometimes".
4. Smaller: blurred copies older than the sharp picture; the cube stood at the car's last physics step, not where the car is drawn; it hopped 15 cm at a kerb; houses at 100 m popped in every 20 m.

## Now
- All six sides are taken from one spot and shown together when the last is done (two cubes take turns, one shared depth buffer). The spot is where the car will be in the middle of the time they are shown.
- Each point of the cube keeps its distance in alpha (2.5 m / depth, exact on flat walls). Paint looks up the point where the thing really is from where the car is now. Paint needs no extra read (the blurred look under the lacquer brings the distance); windows take one more.
- A car that keeps pace with the player is marked as far away, or the correction would make it shiver.
- Every side has its own list of triangles. What comes into reach rises out of the ground at 105 to 125 m.
- The city map is read once per point instead of three times.
- 'mirror' is no longer a step for slow phones: it saves next to nothing. The memory of old steps starts afresh (`soma-pace2`).

## Numbers (car on rails, 60 pictures a second, everything but the car hidden)
Change of the mirrored picture from frame to frame, spread / mean (0 = perfectly even; "ideal" = all six sides in every frame):
| | slow state before | before | now | ideal |
|---|---|---|---|---|
| 2nd St, 12 m/s, side | 2.23 | not run | 0.24 | 0.21 |
| 3rd St, 25 m/s, side | 0.84 | 0.51 | 0.43 | 0.44 |
| 3rd St, 12 m/s, four moving cars | 1.57 | 0.89 | 0.50 | 0.44 |

Cost of the mirror per frame, 2nd St with eight cars around: draws 4 / 4, triangles 8475 / 5670, bytes sent 8622 / 4874, script garbage 41 kB / 4 kB, sides drawn 2 / 2 (before / now). Reads per point of a wall 4 / 2, of the road 5 / 3.

## Tried and left out
- Three sides a frame: a little evener with moving cars, but half as many points again to shade.
- Sides with places of their own (as before, but told to the engine): leaves gaps along the edges between two sides of different age.
