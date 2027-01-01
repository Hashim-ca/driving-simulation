# Forward motion while passing a van on Bryant

[The delivery scenario](out_delivery.md) puts a sedan behind a van between 4th and 3rd. When the sedan took the left lane, the simulation projected its position onto that lane and returned before advancing it. The speedometer would still have read about 11.1 m/s.

## Evidence

- [Lee, Olsen and Wierwille, FHWA-JPO-04-092](https://rosap.ntl.bts.gov/view/dot/4191) observed 8,667 lane changes by 16 commuters over 23,949 miles. The [report, PDF page 30](https://rosap.ntl.bts.gov/view/dot/4191/dot_4191_DS1.pdf#page=30) explicitly leaves acceleration during the manoeuvre unmeasured. These observations give context for the manoeuvre but cannot supply a Bryant speed or acceleration.
- [SUMO's simulation manual](https://eclipse.dev/sumo/docs/Simulation/Basic_Definition.html) distinguishes advancing by the current step's speed from advancing by the mean of the two speeds. [The IDM model notes](https://traffic-simulation.de/info/info_IDM.html) derive the latter for constant acceleration. The game uses the former in `drive`, with a limit for available space. Both advance a freely moving car every step. At 30 Hz even a constant 8 m/s² of braking (the ordinary lower acceleration limit in `drive`) separates the two distances by only 0.5 × 8 / 30² = 0.0044 m.

## Measured in the game

Run `node tests/delivery.js`. In the clear lane at 30 Hz the sedan advanced 0.014 m along x on the switch step before the fix and 0.384 m after it. Speed divided by 30 gave 0.370 m in both runs, rounded. Bryant runs along x here. Mapping the axles to the other lane shifts the rendered centre slightly. The 0.05 m tolerance is a test choice for this straight stretch. A street photograph cannot measure this step.

The destination lane supplies the leader, signal and crossing checks on the switch step. This can change braking and junction timing by a step. The existing gap checks and lateral path remain in place. This test says nothing about the best duration for a lane change in San Francisco.
