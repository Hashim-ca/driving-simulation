# Time to lower detail in the seat

The supplied phone report for [SoMa Drive](https://www.hashimkhawaja.com/drive-around-soma)
build e4eed5f36b8c measured 60 fps on the street (1100 × 2090 pixels, four samples,
rung 8) and in the park (ending on 9). Stationary water gave 57.6 fps, p95/p99 gaps
24/29 ms, ending on 11 at 1320 × 2508, ratio 3, work tier 4. The seat gave 83
intervals in 5032 ms (16.5 fps), 68 at least 50 ms. Median/p95/max in ms were
64/70/83 for gaps and 16/22/34 for work. One observed change ended on rung 3
at 880 × 1672, ratio 2, tier 1, reach 1.9, no fence estimate, zero late programs.

[Published Pace](https://github.com/Hashim-ca/driving-simulation/blob/dfc6678/src/pace.js)
and [bb091d4](https://github.com/Hashim-ca/driving-simulation/blob/bb091d4/src/pace.js)
differ in detecting a 30 Hz cap. Both take four high-work windows to switch
ladders here. Rung 3 at ratio 2 and tier 1 identifies the script ladder.
A change clears the median until three fence readings arrive. A null final
value cannot establish the earlier GPU cost. [WebGL sync objects](https://registry.khronos.org/webgl/specs/latest/2.0/)
mark command completion. The game's polling includes queue and scheduling
time. [Clock readings](https://www.w3.org/TR/hr-time-3/) in [diagnostics](../src/diagnostics.js)
span frame ends and frameupdate to frameend. [Pace inputs](../src/main.js)
span tune calls and the previous update to frameend. Work can include waits.
Reach moves at most 0.12 per simulation second toward its target, subject to
the triangle budget. Neither the exact switch time nor the bottleneck was recorded.

## Replay

Run node tests/pace.js. Assume a settled rung 11, 60 Hz policy, short
10 ms fences sampled on Pace's requested schedule, and a fresh window.
Use the report's nearest ranks, totals and counts with an assumed order,
substituting the two diagnostic distributions for Pace's clocks. Keep inputs
fixed after the switch to isolate decision time. The 1.2 s scene settling
period and prior window phase are unknown inputs to the real decision.

| Controller | First change from sample start | End ratio / tier |
|---|---:|---:|
| dfc6678 | 4172 ms | 2 / 1 |
| bb091d4 | 4172 ms | 2 / 1 |
| Two severe windows | 2103 ms | 2 / 1 |

A short fence normally clears the slow-frame count each window. Count two
consecutive windows separately when the existing fence veto applies
(positive median below 13.5 × 1.12 ms), the mean gap after dropping the
three longest exceeds 50 ms, average work exceeds 11 ms and the driver is
calm at both decisions under the 60 Hz policy. Two windows reject a single
bad second. The tradeoff is earlier loss of detail if a stall clears just
after two seconds. A one-second burst, three seconds in a turn, 30 Hz saver
policy and 4 ms work each kept full quality in their controls. All 52 prior
Pace output lines matched bb091d4. No drawing limits, allocations per frame
or shader changes. No device or browser run. The 2069 ms difference measures
earlier adaptation only. Frame rate after the change needs a phone run.

Only accelerate the switch above tier 1 and at ratio 2 or higher. In a second
replay starting at 1.75 and tier 2, the early switch raised the ratio to 2
after two severe windows, adding 31% more pixels while under load. With the
guard, three seconds at that starting point keep the original policy. This
does not change what the four-window policy does on a prolonged stall.
