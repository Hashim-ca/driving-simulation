# Pulling away on a hill

Looked up on 1 January 2027. [S] source opened, [M] measured here, [A] assumed for the game.

## What was wrong

The brakes that hold the standing car let go with the position of the pedal: at 12 % of it they were gone, whatever the engine pushed. Gravity pulls a car of mass m back with m g sin(angle). For the game's 1,640 kg on a 6 % climb that is 963 N. A lighter push than that, with no brake, lets the car roll back.

## Sources

- [S] [Porsche 911 owner's manual, "HOLD function", printed page 119](https://www.manualslib.com/manual/1870968/Porsche-911.html?page=121). The function "assists the driver when stopping and driving off on upward slopes". With the double-clutch gearbox it works in D and in R and keeps the car from rolling away from the wanted direction, without a foot on the brake. The drive-off assistant of the manual gearbox does not work below 5 %. The page does not say at which push the brakes open.
- [S] [Honda, Hill Start Assist](https://global.honda/en/tech/Hill_Start_Assist). The brake opens once the driving torque "has increased to the level required to ascend the slope". Works in reverse too. It holds for about one second after the foot leaves the brake. Another maker's system, used here for the principle.
- [S] [US patent 9,481,352 B2](https://patents.google.com/patent/US9481352B2/en) and its parent [8,579,765 B2](https://patents.google.com/patent/US8579765B2/en). The balance at a stand: brake torque = road load by gravity less powertrain torque; the road load is mass times g times the sine of the slope. Above an example threshold of 7 % the brake stays on until the powertrain torque is greater than the gradient torque, or the accelerator is pressed and the engine runs fast enough. A patent describes a design, not a measured car.
- [S] [USGS elevation point service](https://epqs.nationalmap.gov/v1/json?x=-122.39448&y=37.78242&units=Meters&wkid=4326), resolution 1 m, asked every 30 m along Bryant. It is a check of the map that does not depend on it.
- [S] [Bikeclimbs, a stretch of Bryant at Rincon Hill](https://bikeclimbs.com/climb/united-states/california/san-francisco/south-of-market/hussle-da-bryant-bump): 13 m up in 230 m, 5.9 % on average. Its steps of 3 m scatter from 0 to 20 %, so only the average is of use.

## Does it matter here

[M] Yes, on one street. Bryant from x = 110 to 260:

| from x to x | USGS | game |
|---|---|---|
| 110 to 140 | 6.0 % | 6.0 % |
| 140 to 170 | 6.2 % | 6.0 % |
| 170 to 200 | 5.8 % | 6.0 % |
| 200 to 230 | 5.8 % | 5.8 % |
| 230 to 260 | 5.5 % | 5.4 % |

Nearly every other lane in the playable area is flatter than 5 %. USGS heights lie about 3.5 m above the game's; slopes do not depend on that.

## What the game does

The brakes carry what the drive does not yet carry: 1.1 m g sin(slope) less the push at the wheels. They fade to nothing as the push grows. The slope comes from the ground under both axles, not from the body, which nods on its springs. The same holds for backing up a hill. Downhill nothing holds the car.

[M] Rolled back in 4 s at 6 %, default handling, before and after:

| pedal | forward, before | after | in reverse, before | after |
|---|---|---|---|---|
| 12 % | 68 cm | 0 | 164 cm | 0 |
| 13 % | 34 cm | 0 | 163 cm | 0 |
| 15 % | 0.2 cm | 0 | 159 cm | 0 |
| 20 % | 0.1 cm | 0 | 147 cm | 0 |
| 30 % | 0 | 0 | 44 cm | 0 |

Over slopes of 3 to 15 % and pedals of 5 to 50 % the worst was 177 cm forward and 615 cm in reverse, now 0.01 cm. `node tests/real.js` holds it under 2 cm. The flat-road trace is the same to the last bit, and `tests/dynamics.js` prints the same numbers.

## Limits

- [A] The tenth to spare, the quarter of a second in which the brakes close, and holding for as long as it takes. No source was found for how long the 911 holds.
- [A] The brakes open smoothly along the exact push. A real car has to estimate torque and slope, and the patent names that as its weak point.
- It also works below 5 %, where Porsche's manual-gearbox assistant does not. The game had always held the car at any slope with the foot off.
- A light foot that cannot climb now stands still instead of rolling back, so it needs more pedal. In reverse at 6 % that is a little over 40 %, because the push in reverse is soft; that was so before.
- Only smooth, straight slopes were driven. Not tried: a phone, or a wet hill.
