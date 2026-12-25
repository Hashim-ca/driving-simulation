# What stands at a SoMa kerb

What the parked cars of San Francisco's SoMa look like, how often, and where; and how the game draws it. Marks: **[D]** counted from data, **[S]** from a source on the web, **[A]** judgement, not measured. Nobody has published a count of car shapes, wear or damage for these streets, so most shares below are **[A]**, held against the two or three facts there are.

## Facts

- Registered light vehicles in 94105, 94107 and 94158 at the end of 2025: 26,004. Petrol 66 %, battery electric 17 %, hybrid 11 %. Model year before 2012: 16 %; 2022 or later: 36 %. **[D]** (`data/out_real_truth.md`)
- The average car in the United States is about 12.8 years old, a record. **[S]** autoremarketing.com, "Average U.S. vehicle age rises again to a record 12.8 years". So something like half of the cars in a street should be from before 2014 **[A]**.
- New cars in California: white 27, grey 26, black 18, silver 8, dark blue 6 %. **[S]** (`data/out_traffic.md`). Older ones are more colourful: silver was the first colour of the 2000s; champagne, dark green, dark red and teal belong to the 1990s. **[A]**
- A car may not stand in one place for more than 72 hours; the city takes reports of abandoned ones. **[S]** sf.gov, "Report an abandoned vehicle"; sfmta.com, "The 72-Hour Rule".
- Since late 2025 large vehicles need a permit to stand longer, and fewer people live in vehicles. **[S]** sf.gov, "SFMTA Board of Directors approves new city policy to address oversized vehicles". So no rows of motorhomes here: an old van now and then.
- Reported car break-ins were at a 22-year low in 2025. **[S]** abc7news.com, 31 March 2025. So a window with plastic is rare, and there are no rows of broken glass.
- Plates: passenger cars from about 1980 read 1ABC234, the first digit has climbed to 9; a new pattern, 000AAA0, began in 2026; vans and trucks carry 1A23456. **[A]** from general knowledge.

## What stands where [A]

Shares as they come out in the game now (`node tests/kerb.js` checks the main ones).

| Street | Roughness | Older shapes | Broken |
|---|---|---|---|
| King, The Embarcadero, Delancey | .10 | 28 % | 1 in 100 |
| South Park, Beale, Main | .25 to .30 | 32 % | 1 in 100 |
| 2nd, Townsend | .38 | 40 % | 1 in 50 |
| Brannan, 3rd | .48 | 51 % | 1 in 25 |
| Bryant below the freeway, Zoe, Ritch, Welsh, Freelon, Varney, Bluxome | .80 | 58 % | 1 in 10 |

The older shapes also stand for the ordinary petrol car of 2005 to 2015, which is why they are more than the 16 % registered before 2012: the modern shapes in the game are all of the newest kind. `Sim.rough(x, z)` gives the roughness of a place; `tests/kerb.js` holds the shares.

## Wear, and how it shows

| What | How often | Where on the car |
|---|---|---|
| Road dirt | all but the driverless ones, which the game keeps clean | sills, behind the wheels, lower doors; never the same height |
| Dust, droppings | cars that stand; thick after weeks | roof, bonnet, screens; droppings only where a flat top lies under the sky |
| Runs | white and light vans most | down from gutter and windows |
| Faded paint, lacquer coming off | from about 12 years on | roof, bonnet, boot lid first, in sheets with a white edge |
| Grey plastic | the same age | bumpers, strips, mirrors |
| Brake dust | everybody, more in front | rims |
| Scraped bumpers | most cars that park in the street | corners, 25 to 75 cm up |
| Dents | one in three has a small one, few a large one | doors at the height of other doors |
| A panel in another colour | one older car in seven | door, wing, bonnet, lid; grey primer is the most common |
| No wheel cover | one older wheel in seven | the steel wheel shows |
| Rust | seldom: no salt on the roads here, only fog | arches and sills of the most faded |
| Forgotten for months | 1 to 5 in a hundred, only in rough streets | leaves at the wheels, a flat tyre and the car leaning, plastic for a window, a hanging bumper, a boot, a cover |

## In the game

- `src/wear.js` throws the dice once for each car and packs the result in one row of four numbers beside its place and paint. The shared paint shader does the rest, so none of this costs a draw.
- `models/oldcars.py` makes the six older bodies: a saloon of about 1998, a small five-door of 2006, a compact four-wheel-drive wagon of 2004, a compact pickup of 1994, a full-size van of 1990 and a boxy estate of 1988. Own designs, no maker's marks. Each model holds all optional parts (wheel covers, racks, ladder, surfboard, boot, plastic, ticket, stickers, leaves, a cover); the shader folds away what a car does not have.
- Number plates are lettered in the shader too, one number for each car, front and back the same.
- No two cars of the same shape and colour stand within 40 m, no two share a number (`tests/kerb.js`).
