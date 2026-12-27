# The touring coach and the city bus (26 December 2026)

What `coach()` in `models/street_vehicles.py` is built from. Figures are published ones; the shape, the face and the number 4127 are our own. M = published by a maker, A = assumed.

| | Used | Published |
|---|---|---|
| Length | 12.50 m | 12.497 m over bumpers [1] M |
| Width | 2.545 m, 2.556 m at the bumper | 2.591 m [1], 2.550 m [2, 3] M |
| Height | 3.66 m over the cooler on the roof | 3.658 m over closed hatches [1], about 3.62 m with cooler [3] M |
| Front to driven axle | 6.80 m | 6.807 m [1] M |
| Driven to third axle | 1.25 m | 1.24 m: what length less overhangs and wheelbase leaves [1]; 1.350 m [2] M |
| Overhang front, rear | 1.82 m, 2.65 m (from the third axle) | 1.816 m, 2.628 m [1] M |
| Tyres | radius .52 m | 295/80 R 22.5 [2, 3]: 1.04 m across by the size alone M |
| Aisle above the road | 1.36 m | 1.390 m [2] M |
| Driver's floor | 1.05 m | 1.070 m [2] M |
| Front door | .78 m wide | .770 m [3] M |
| Weight | 15.5 t with people | 14.7 t empty [1] M |

Three luggage doors of 1.66 m between the axles, twelve rows of seats .80 m apart, tint of the side glass 30 %, places of lamps, louvres and lids: A.

The windows' joints lie 1.565 m apart and the seats .80 m, because the shader draws the same posts and seats on the middle model (`wrPane` in `src/wear.js`): nothing moves when the one dissolves into the other.

## The bus

`bus()`: length, width, height and tyres as before, because the simulation knows them. New by the data sheet of a 40 ft city bus [4]: the wheelbase, 7.20 m (published 283.75 in = 7.2 m; it was 6.50). For comparison, published: 12.24 m over the body, 2.6 m wide, 3.3 m high over the rails on the roof, step .356 m, tyres 305/70 R 22.5 (.998 m across by the size), two doors, 40 seats.

The windows now begin at 1.56 m. Before, they began at 1.14 m, and the advertising between the wheels (.75 to 1.51 m, `src/ads.js`) lay over the glass. The doors reach down to the step; the red skirt was painted across them. Lamps stand at the outermost edge of the tail, so that a poster on the lid leaves them free. Which seats, how many people, the number 8642, where poles and lids are: A.

Sources, read 26 December 2026:
1. Prevost H3-41, technical information, page 104 of the manual: https://manualslib.com/manual/2364089/Prevost-H3-41.html?page=104
2. Setra S 516 HDH, vehicle fact sheet: https://www.daimlertruck.com/en/newsroom/pressrelease/vehicle-fact-sheet-setra-topclass-s-516-hdh-53114216
3. Mercedes-Benz Tourismo, technical data: https://www.mercedes-benz-bus.com/en_AM/models/tourismo/facts/technical-data.html
4. New Flyer Xcelsior CHARGE NG, specification sheet: https://californiahvip.org/wp-content/uploads/2020/09/AL-MY24-Xcelsior-CHARGE-NG-Spec-Sheet-240129.pdf
