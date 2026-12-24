# Driverless cars in San Francisco, December 2026: what is known and what the game does with it

[S] = read at the source, [P] = seen in a press or Wikimedia photo of 2025/26, [A] = assumed. Game names are the invented ones; real sizes, layout, doors, places of the sensors, colours and habits are facts, the drawing of bodies, faces and lamps is ours.

## The blue van (game: LIRRO van, `robovan`)
- 4,640 mm long, 3,000 mm between the axles, opposing sliding doors without a B pillar, 2+3 seats of which four are used [S] https://carnewschina.com/2026/09/04/zeekr-robotaxis-hit-american-streets-as-waymo-footprint-reaches-14-cities/ . Width and height are not published; its platform sister is 1,995 mm wide and 1,755 mm high, floor 390 mm above the road, door opening 1,480 mm, rear door sliding back and front passenger door sliding forward [S] https://en.wikipedia.org/wiki/Zeekr_Mix . Game: 1.93 m wide (as wide as our lanes and bays allow), 1.80 m high without the roof set [A].
- **Two doors open on the kerb side, one to the front and one to the back, like a lift, with no pillar between them** [S] https://www.sfexaminer.com/news/technology/sf-say-hi-to-waymos-new-ojai-autonomous-vehicles/article_54d53c1a-3a4a-4b91-9ace-a5572891f6ab.html . The user is right. They open by themselves as the rider comes near, or by a button on the door; riders close them with the button or on the screen [S] https://support.google.com/waymo/answer/17072497 . Seconds they take: 2.2 [A].
- 13 cameras, 4 lidars, 6 radars, ten small wipers [S] carnewschina, Wikipedia "Waymo Ojai". A wide black head over the windscreen with a drum on it, black boxes on both front wings and high at both rear corners, an upright one on the nose; mirrors sit on the doors [P]. Only the drum looks as if it could turn; nothing is seen to turn from outside [P].
- Pale "baby" or cornflower blue, white lettering on the front door, dark wheels [P] Examiner; https://sfstandard.com/2026/08/30/waymo-ojai-blue-vans-here/

## The white electric SUV (game: LIRRO SUV, `robotaxi`)
- 4,682 x 1,895 x 1,565 mm, wheelbase 2,990 mm [S] https://en.wikipedia.org/wiki/Jaguar_I-Pace . 29 cameras, 5 lidars; tall drum on the roof, boxes at the four corners [S][P]. Ordinary hinged doors, the rider gets in behind.
- Over 1,000 cars of this operator in the Bay Area at the end of August, mostly these; "just over 100" vans in May, over 300 by early August nationwide, more than 3,200 shipped [S] SF Standard; https://newmobility.news/en/2026/08/21/waymo-unleashes-its-swedish-chinese-zeekr-robotaxi-in-san-francisco/ . The share in December is not published. Game: 22 SUVs to 13 vans of 100 moving vehicles [A].

## The carriage that drives both ways (game: PELLOO carriage, `shuttle`)
- 3,630 mm long, 1,936 mm high, all four wheels steer [S] brochure, https://zoox.com/common/files/202507-zoox-vehicle-brochure-pdf.pdf . Width about 1.86 m, wheelbase about 2.7 m, tyres about .74 m high, measured in side photos [A].
- Four seats face to face. Glass doors part on either side, only the kerb side opens [S] rider manual 09/2025. Since the summer the cabin is light: stone grey floor and trim, pale green seats [S] https://www.carscoops.com/2026/06/zoox-production-robotaxi/ ; the whole fleet here is of that version since 1 December [S] https://thechargeport.com/robotaxi/zoox . Sensors on arms at the four roof corners, wheels out at the corners under dark wings, dark lower body, big dark screens at both ends [P].
- **Colour: every photo found shows a pale green body frame with black glass, nose and wings [P], not a black one.** The user sees it as black; the game follows him. One word changes it: `shuttle` in PAINT, src/main.js (for the green: `#9db7ae`).
- Free rides by invitation, nearly the whole city, 7 to 2 at night; fleet size not published [S] https://thebayareabrief.com/articles/zoox-robotaxi-expands-most-of-san-francisco-sunset-richmond-2am-waitlist-dec-2026 . Game: 5 of 100 moving vehicles, less than before (9).

## What they do in the game
- None is ever parked: gone from the kerb mix (4 of 100) and from the three rows "waiting for work": 57 stood in the city before, 0 now. counted in `Sim.standing`.
- A stop: signal, hazard lights from 40 m on, softly to a free stretch of kerb, .9 to 1.6 s, doors open, whoever is inside gets out and walks off, whoever waited gets in (standing there before one comes near, or a passer-by who called it), a moment, doors close, 1 to 1.8 s signalling, off. The longest stop in a 12 minute run without a browser took 11 s; real ones are often longer [A]. Without a rider in reach the stop is dropped, so no doors open for nobody.
- They hold 25 mph exactly, brake softly and early, wait for people at the kerb of a crossing: unchanged.
- Not done: stopping in the lane beside parked cars, which happens daily in reality: traffic here cannot change lanes and would pile up. Depots are not on the map.
