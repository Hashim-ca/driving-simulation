# How much of a brake stroke reaches the car

## What the phone tells us

[W3C Pointer Events 3, §4.2.4](https://www.w3.org/TR/pointerevents3/#the-pointermove-event) permits delaying pointermove and combining samples. [Apple's UIKit guide](https://developer.apple.com/documentation/uikit/getting-high-fidelity-input-with-coalesced-touches) describes roughly 60 Hz delivery and up to 240 Hz recording on some devices. Its example uses Apple Pencil. Neither source establishes Safari's rate for a finger. The game reads the dispatched position in main.js.

## What went missing

On landing directly on Brake, the pedal squeezes itself until the thumb moves more than 5 CSS px vertically. Touch.Foot.move used the whole displacement at that instant as the origin for further travel. At 30 Hz the first move in the test below was 18 px, so 13 px of deliberate travel vanished. If the whole stroke came in one move, the brake stayed at the light squeeze indefinitely.

Keep the squeeze already reached and subtract just the signed 5 px. The existing 1.3 px of play and 62 px per full brake remain. A fast accidental roll beyond the allowance also counts more. No event history or prediction is needed. Sliding from Gas already takes control on entry and skips this threshold.

## Simulated in node tests/hands.js

Assumed gesture on the 390 by 844 layout from tests/pedal.js, straight level road, default car set to 40 mph at reset. Press at (258, 759), slide up 36 CSS px uniformly over 8 physics steps (66.7 ms), then hold. Read the pedal before each 120 Hz step to isolate event delivery. Measure from touchdown to below 0.1 m/s. The last row delivers only the endpoint. Rates and gesture are test cases, with no human or handset measurements.

| Moves | Held brake at 0a06a1d | Fixed | Stop before (m) | Fixed (m) |
|---|---:|---:|---:|---:|
| 30 Hz | .484 | .694 | 21.20 | 15.98 |
| 60 Hz | .622 | .686 | 17.23 | 16.01 |
| 120 Hz | .622 | .686 | 17.18 | 15.97 |
| One move | .229 | .708 | 37.53 | 16.08 |

The squeeze runs longer before a late first move. It partly offsets the delay in this stop. The 0.5 m test limit allows some variation in that balance and is an engineering choice. After a held press at .44, easing down to 24 px in one move from the 5 px boundary gave .44 before and .155 after. Lifting gives zero.

In node tests/pedal.js the 30 mph stab reaches nine tenths brake in 150 ms (was 167 ms). A stationary press still stops in 2.02 s and sliding from full gas at 40 mph still reaches nine tenths in 250 ms.
