# Parking tickets on these streets, and the officer in the game (27 December 2026)

Kinds of number: **D** counted from the city's data, **P** published, **A** assumed by us.

## Where it comes from
- "SFMTA - Parking Citations & Fines", https://data.sf.gov/d/ab4h-6ztd, Public Domain Dedication and License, new every day, about three days late.
- `npm run tickets` (scripts/tickets.mjs) asks for **sums only**: place, hour, day of the week, kind, fine, and how many. Thirteen whole weeks, 21 September to 20 December 2026.
- **Never asked for, never stored:** licence plates and their states, ticket numbers, addresses, single tickets. The data names no officers, and nobody looks for them: the officer, the uniform and the car in the game are invented. Nothing is live. `tests/parking.js` fails if the question or the table ever says more.
- What goes into the game (src/beats.js): for each of 42 blocks its street, its two ends and how many tickets were written there from Monday to Friday in each hour of the day.

## What the data says [D]
- 13,826 tickets in the box round the map, 3,363 of them within 32 m of a street one can drive here: about 1,120 a month, 120,600 dollars asked.
- By hour, Monday to Friday, 65 days: midnight 434 (street cleaning), 9 o'clock 220, 10 160, 11 173, **12 476**, 13 243, 14 233, 15 160, 16 173, 17 180, 19 159.
- By kind: meters downtown 1,193, street cleaning 521, "failure to display" 265 (the data does not say of what), no plates 242, parked at a wrong angle 159, time limit 122, no parking 95, wheels not turned to the kerb 86, yellow zone 66, bicycle lane 60.
- Between 12 and 14 o'clock, tickets in an hour of a working day: Bryant 3rd to 2nd .80, Brannan 3rd to 2nd .45, Brannan 4th to 3rd .44, Townsend beyond 2nd .39, Brannan beyond 4th .35.
- Fines in the data: meter, time limit, loading zone, no stopping, double parked 108 dollars; bicycle lane 158; bus stop 443. The fine is what stands in the data for that kind most often.
- The place in the data is a point for an address, sometimes at the far side of a block or in an alley: it is given to the nearest street within 32 m.

## In the game
Which blocks, which kinds of ticket and what they cost come from the city's sums. **How often the officer comes is our choice**, and so is everything the officer does.

| | true or not |
|---|---|
| Envelopes under wipers at 13:20: as many on each block as were written since nine on such a day, 17 over the whole map by the numbers and a few less in the game, where a block has no car at the kerb. Before, one old car in twenty had one | D; which car it is, is thrown |
| Where the officer turns up: in proportion to a block's tickets between 12 and 14 | D |
| **How often: our choice, and far too often.** By the numbers one would wait more than an hour on the busiest block to see one ticket written; here a round begins near the player every few minutes on the busy blocks | A |
| What the officer does: looks at the meter, at the windscreen, writes into a hand-held device, steps up to the car, envelope under the wiper; about one car in three gets one | A |
| The car: three wheels, one seat, amber lamps on the roof, PARKING CONTROL in plain letters. Our own design, no seal, no name of a city | A |
| The uniform: dark blue, on a figure that walks about in other clothes too | A |
| The player's car standing for 9 s at a meter, in a loading zone, in a bicycle lane, in a bus stop or where stopping is banned, with the officer within 42 m: the officer comes, writes, and one line says what it costs. Whoever rolls away before gets none; no second one within 14 m | places and fines D, the rest A |
| The player's ticket is an envelope under the wiper and that one line. Both go when the car drives off. It costs nothing, is counted nowhere and changes nothing in how the car drives | A |
