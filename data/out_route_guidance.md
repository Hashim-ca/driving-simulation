# A turn on Third Street that came back

The [SFMTA project page](https://www.sfmta.com/projects/3rd-street-quick-build-project) dates completion to March 29, 2024. Its [open house plan](https://www.sfmta.com/sites/default/files/reports-and-documents/2024/02/3rd_street_quick-build_virtual_open_house.pdf) describes northbound travel between King and Townsend before construction. The [project photograph](https://www.sfmta.com/files/styles/hero_slideshow_small_1x/public/hero-images/2024/05/240424_3rd_bikeway_19.jpg?itok=qLPZ5cRv) shows the green cycle crossing and island. The photograph gives context only. The lane paths and available turns below come from the game.

In the game a driver can start facing south on that one-way block. The guide asks the driver to turn round. Even after driving north for 50 m, turning the wheel early at Townsend could bring back “Turn round” in place of the turn onto Townsend. The guide compared the car with the local direction of the line at every corner and treated a difference over 0.8 radians as evidence the driver was still facing the wrong way at the start.

## Replay

Run `flock /tmp/lock node tests/route.js`. From (−3, 205) facing south, try all 337 destinations and keep trips that start with a reversal followed by a turn onto Townsend. Check the initial instruction, face north and sample every 2 m for 50 m. On the approach lane 4 m before its end, point the car 1 radian into the instructed turn. These poses are an assumed stress case for guidance, not a measured driving trajectory or an estimate of how often players see the error.

The guide remembers which instruction was showing. It only waits for alignment while the initial instruction is active and within the same 30 m used for wrong-way detection. A driver who turns back after lining up can therefore trigger ordinary rerouting even close to the start. Each replacement route starts fresh. The lane graph, route costs and traffic directions are unchanged.

At 6575b9a the starting instruction displaced the Townsend turn on 107 of 107 qualifying trips. With the change it displaced none. Examples include the left toward Oracle Park and the right toward South Beach Harbor. A separate check points the car south again immediately after alignment and checks the reroute threshold after eight 0.1 s samples. Both versions passed the existing 1,000 random trips and 3,342 junction starts. The existing missed-turn replay gave 109 reroutes in both versions, median 0.5 s and maximum 0.7 s.
