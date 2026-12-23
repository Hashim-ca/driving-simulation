# Smoke, wheelspin and how the body moves: numbers behind src/smoke.js and src/car.js

Collected 2026-12-23. Chassis, tyre and brake figures are in `out_widebody.md`.

Kinds of number: **P** published by a maker, **S** from a study or a trade article, **W** worked out by us from known physics, **E** assumed by us or set by eye.

## Tyre smoke
| | value | kind | source |
|---|---|---|---|
| Share of the sliding power that stays in the tyre | 0.5 | S | [1] |
| Heat a driven tyre's tread takes up, whole tread | 4.9 kJ/K, losing 0.76 kW/K | S | [1] |
| Inertia of wheels and gears of a rear-driven test car | 15 kg m2 | S | [1] |
| Held drift of that car | 40 degrees on a circle of 15 m radius | S | [1] |
| Tread in a long burnout | up to 400 degrees | S | [2] |
| What the white is | oils of the rubber that boil off and condense in the air, more like steam than soot | S | [2] |
| Oils and softeners in a tyre compound | about 7 % of its weight, gone before the rubber itself breaks down at 380 to 450 degrees | S | [3] |
| First haze, full smoke, in the contact patch | 135 and 270 degrees | E | no measured onset found; between a warm tread and the figures above |

In the model:
- Power lost in a tyre = friction force x sliding speed. A drift at 30 mph gives 90 to 110 kW on the loaded rear tyre and 40 to 50 on the other (W).
- The skin that heats up at once is about half a millimetre: 2.27 m round, 345 mm wide, 0.85 kJ/K (W). Half of 100 kW warms it by some 60 degrees a second, less what it passes on.
- In the contact patch it is hotter for a few thousandths of a second. The mean of it works out at about 1.5 degrees for each kW; the stones of the road touch only part of the rubber, so 3.4 degrees for each kW are used (E).
- Together: first haze after about half a second of a good slide, thick smoke after one to two, none from a launch (10 to 13 kW) or from ABS (3 to 13 kW).

## Wheelspin, traction control, ABS
| | value | kind | source |
|---|---|---|---|
| Slip that launches best | around 10 % | S | [4] |

The driven wheels now have a speed of their own (`car.over`), fed by the drive that the tyres cannot pass on. Traction control holds it at 1 m/s + 7 % of the road speed. In a slide that was asked for it lets go: 7 to 8 m/s faster than the road at 30 mph (E). Pushing against a pole it cuts in after 0.3 s and the wheels stand after 0.7 s. Gas and brake together make a burnout: 12 m/s of tread speed, 60 kW a wheel (E). Under ABS each wheel runs 2 to 9 % slower than the road, going up and down about eleven times a second (E). The forces on the car are the same as before, and so are the times in `tests/dynamics.js`.

## Exhaust
| | value | kind | source |
|---|---|---|---|
| San Francisco in December, high and low | 13 to 16 and 7 to 9 degrees | S | [5] |
| Wind | 3.8 m/s on average, mostly from the north | S | [5] |

Exhaust holds about 12 % of water. Mixing it with air of 14 degrees and 75 % humidity, the most water over saturation is (W):

| gas at the end of the pipe | 40 | 50 | 70 | 100 | 200 degrees |
|---|---|---|---|---|---|
| g/m3 | 5.5 | 14 | 1.4 | 0 | 0 |

So a warm car shows nothing at all in this weather, and only the first minute after a cold start has a wisp. In the model the pipes warm up with a time of 45 s at idle, faster under load, and the vapour goes away between 48 and 78 degrees. A shimmer of hot air would need a copy of the finished picture, which costs too much on a phone, so there is none. Left to see: a breath of soot at a full-power shift, and a small flash when the foot comes off at more than 5,600 rpm, not each time (E).

The engine breathes 0.01 m3/s at idle and about 1.5 m3/s hot at full power, through two pipes of 168 mm: 0.3 and 34 m/s (W).

## The body on its springs
| | value | kind | source |
|---|---|---|---|
| Natural frequency, road cars | 1.0 to 1.5 Hz | S | [6] |
| Natural frequency, sports cars and road racers without much wing | 1.5 to 2.5 Hz | S | [6] |
| Ours, front and rear | 2.0 and 2.0 Hz | W | |
| Damping, share of critical, before and now | 0.37 and 0.46 | W | |

Roll 1.7 degrees per g, dive 1.9 degrees at 1.2 g, squat 1.6 degrees at 1.1 g. After a stop the nose comes up by 0.6 degrees and is still after one more nod.

A tyre is 13 mm (front) and 21 mm (rear) flatter under the standing car than without load. When a wheel lost load it used to be drawn at the flat tyre's size, up to 11 mm above the road; now it touches the road as long as it carries anything.

## Straight braking
On flat, sloping, crowned and rough roads a stop from 60 mph turns the car by 0 to 2 degrees. The slewed stop in the film was a head-on collision: the test drove on the wrong side of 2nd Street, into an oncoming car.

## Sources
Read 2026-12-23, some as copies stored earlier. Not found: a measured temperature at which a tyre starts to smoke, and the exact slip that makers' launch controls hold.
1. Trajectory planning using tire thermodynamics for automated drifting (Toyota Supra), 2024: https://arxiv.org/html/2407.12989v1
2. Car Throttle on burnout smoke: https://www.carthrottle.com/news/if-you-think-tyres-produce-smoke-during-burnout-youre-wrong
3. Netzsch, a tyre compound heated on a balance: https://analyzing-testing.netzsch.com/en/applications/polymers/rubber-compound-for-tires-decomposition
4. High Performance Academy, launch control by ground speed: https://hpacademy.com/courses/launch-control/ground-speed-based-launch-control-tuning
5. Weather Spark, San Francisco in December: https://weatherspark.com/m/557/12/Average-Weather-in-December-in-San-Francisco-California-United-States
6. Penske Racing Shocks on natural frequency: https://www.penskeshocks.com/blog/natural-frequency-ride-frequency-cpm-in-race-suspension
