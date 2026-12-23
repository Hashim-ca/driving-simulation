# Street life and culture: 2nd to 4th St, Bryant to King, South Park, South Beach (compiled 2026-12-22)

What `src/life.js`, `src/posters.js` and the pedestrians in `src/sim.js` are based on. Tags: [S] web source opened, [T] only a search result's title seen, not the page, [D] data in this folder, [A] assumption or general knowledge, not checked. Everything is paraphrased. The game shows an ordinary weekday, 22 December, about half past two.

## Past
- South Park was laid out in the 1850s as a private oval for the rich, went to the city in 1897, and the houses around it burned in 1906; warehouses, small factories and hotels took their place [S] https://en.wikipedia.org/wiki/South_Park,_San_Francisco (copy of 23 Nov 2026)
- A Japanese community lived round the park about 1900; the Hotel Madrid at no. 22 had been the Eimoto Hotel [S] same page.
- Filipino seamen and merchant sailors bought a house here in 1921 as lodging and meeting place, named after their fraternity, the Gran Oriente [S] https://foundsf.org/SOUTH_PARK_FILIPINOS (undated). The city gives 106 South Park, built 1907, and says the building was rescued from sale after 2018; with 102 (Park View) and 22 (Madrid) it is now affordable housing in the Filipino cultural heritage district [S] https://www.sf.gov/news--rehabilitation-106-affordable-homes-filipino-cultural-heritage-district-moves-forward (29 June 2020)
- Dot-com firms crowded round the park in the late 1990s and many had closed by the end of 2001; a second wave came about 2006 [S] Wikipedia, above.
- 2nd, Townsend, Brannan and King were the warehouse end of the port, mostly built 1906 to 1929, with rail spurs; a landmark district since 1990. On 3 July 1934 the waterfront strike turned violent on King Street [S] https://default.sfplanning.org/Preservation/walking_tours/Walking_Tour_SOUTH_END.pdf (copy of 22 Dec 2026). (This tour calls that day Bloody Thursday; the name is usually given to 5 July [A]. The game names neither.)

## Now
- South Park is down to one restaurant, run by its workers since 2024, with a bakery planned at 155A. Nearly 100 people live in the lodging houses beside it. Investors and AI and robotics firms fill the offices, and robots on legs and wheels are tried out in the park several times a week [S] https://missionlocal.org/2026/07/south-park-offices-overshadow-the-only-operating-restaurant/ (14 July 2026)
- The wider district is quieter than before the pandemic: its sales tax fell by about half from 2019 to 2025, and there are more tents than a year earlier, though fewer than at the peak. Mission Bay is doing better [S] https://missionlocal.org/2026/04/south-of-market-mission-bay-sales-tax-san-francisco/ (8 April 2026)
- AI advertising is everywhere, mostly bare text that only insiders follow [S] https://sfstandard.com/pacific-standard-time/2026/08/07/sf-ai-billboards-dystopian-not-funny/ (7 Aug 2026). It has met spray paint [S] https://sfstandard.com/2026/09/02/anti-ai-billboard-graffiti/ (2 Sept 2026) and hand-painted parodies [S] https://sfist.com/2026/10/19/sf-artists-fight-ai-ad-blitz-with-profane-guerrilla-posters/ (19 Oct 2026). A company even mocked SoMa itself on a billboard [S] https://abc7news.com/post/tech-company-pays-billboard-calls-san-francisco-soma-neighborhood-gotham/17960847/ (8 Oct 2025)
- Robotaxis, hoodies and conference lanyards are part of the street scene; rents rose by about a fifth in a year [S] https://www.irishtimes.com/world/us/2026/10/12/gold-rush-20-the-ai-boom-transforming-san-francisco/ (12 Oct 2026; written about downtown, not these blocks)
- A black and white mural of city landmarks was photographed at 4th and Brannan [S] https://missionlocal.org/2025/08/sf-photos-port-of-san-francisco/ (21 Aug 2025)
- Golden Goat Coffee, 599 3rd, on Varney Place: always a line (the owner of this game, who knows the place; not a web source).
- More dogs than children is a standing local joke with something in it [T] https://kqed.org/news/11669269/are-there-really-more-dogs-than-children-in-s-f
- Fans reach the ballpark by the N, the T, the 30 and 45, or on foot from Caltrain [S] https://www.sfmta.com/BallPark (copy of 22 Dec 2026). No games in December, so there are no crowds in orange, only a "see you in spring" banner.

## Things on the pavement
- News racks: the city said in January 2025 that its last green ones would be gone by the end of February 2025. Only some publishers' own boxes stay, for one daily fewer than 30 in the whole city [S] https://missionlocal.org/2025/01/from-1000-to-zero-the-loss-of-public-news-racks-in-san-francisco/ (3 Jan 2025). So: at most five single, faded boxes on our map instead of eleven bright sets of three. `street.js` still draws the green racks.
- Public bins: the city is testing a new model, planned for the streets from summer or autumn 2026 [S] https://media.api.sf.gov/documents/Public_Works_Refuse_Rate_Board_presentation_3.13.26_final.pdf (13 March 2026). Not drawn, as its look was not confirmed. Solar compacting bins have been used in the city [T] https://sfpublicworks.org/node/2239 .
- Carts at restaurant walls: blue recycling, green compost, black landfill [A].
- Cisterns: more than 170 under the city, marked by rings (some squares) of brick with a cover in the middle [S] https://99percentinvisible.org/article/decoding-rings-beneath-mysterious-brick-circles-san-francisco-streets/ . In our area the Fire Department lists one, 4th and Bryant [S] https://sf-fire.org/cisterns . The size and exact place of the ring are [A].
- Red alarm boxes: about 2,300 on the streets, about 2,100 working, often covered in stickers [S] https://www.kalw.org/post/what-s-story-behind-san-franciscos-old-emergency-fireboxes-do-they-still-work (19 Sept 2019). Which poles carry one is [A].
- Painted cabinets: the city's transport agency planned 100, none listed in these blocks [S] https://www.sf.gov/sites/default/files/2023-08/3.2_SFMTA%20Utility%20Box%20Murals%20Project.pdf (August 2023). Ours are [A].
- Flyers on poles are allowed under rules on size, height and date (70 days) [S] https://www.sf.gov/report-illegal-postings-and-flyers (copy of 17 Dec 2026)

## What stands where in the game
| Thing | Basis |
|---|---|
| Line, baristas, bench and dog at Golden Goat | the owner of the game; front in `heroes_third.js` |
| People at cafe tables | terraces in `out_shops.json` [D]; who sits there [A] |
| Robot and its two keepers in South Park | [S]; its design is ours and nobody's product |
| Star lanterns at 102 and 106 South Park | buildings and history [S], lanterns for the season [A] |
| Hoardings on 4th near Brannan and at 3rd and Bryant | fences [D]; the building work [A] |
| Mural by 4th and Brannan | a mural there [S], ours is a different picture; three more walls [A] |
| Lines at other cafes, breaks, deliveries, bike locking, flower stand, lunch at the food trucks | [A], placed by the kind of shop |
| Every company, band, show, paper and product on a poster | invented |

## Choices
- People without homes live near here. Nobody in the game is given that part to play and there are no tents: with this cast and these means it would be a prop or a cliche.
- The leather and nightlife heritage lies mostly west of these blocks [A], so it appears once, as a tea dance poster.
- The posters laugh at start-ups, landlords and fog, never at people with little.
- No real private person is shown or named.

## Not confirmed
Parklet rules (the city's manual of June 2026 did not open), NPR's piece on the billboards (closed to automatic reading), clothing by observation, a farmers market or flower stand in these blocks.
