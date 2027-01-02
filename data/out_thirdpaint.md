# Third across King, east side (2 January 2027)

The northbound and southbound bike lanes share one crossing beside the zebra. At bb091d4 the game painted eight narrow green blocks on the north carriageway only (1.70 m wide, 1.28 m pitch), leaving the south carriageway blank. Both measurements come from Third's T table in ground.js. The zebra comes separately from city.json.

## Evidence

- [SFMTA project](https://www.sfmta.com/projects/3rd-street-quick-build-project) and [implementation report](https://www.sfmta.com/project-updates/3rd-street-quick-build-implementation-updates). SFMTA reports that the two-way lane opened on 25 March 2024. The [overview drawing](https://www.sfmta.com/media/38522/download?inline) is a proposal, including the layout at Townsend.
- [SFMTA striping sheet, page 3](https://www.sfmta.com/sites/default/files/reports-and-documents/2024/04/item4_3rd_at_king_bikeshare_packet.pdf#page=3). The plan labels a 10 ft crossing and a 4 inch broken yellow line. At two pixels per PDF point, the 10 ft width spans about 74 pixels. Bars are 15 pixels deep on 37 pixel centres, giving about 2 ft by 5 ft pitch (0.61 and 1.524 m). I count eight bars north of the tracks and six south. These are design dimensions and counts.
- [SFMTA photograph looking south, 18 March 2024 per filename](https://www.sfmta.com/sites/default/files/styles/gallery-image/public/gallery-images/2024/03/looking_sb_at_king_240318_edited_for_web.jpg?itok=xIUUo2as). Dry daylight, work in progress. In the 1000 × 800 image, at column 548 the green bands occupy rows 470–473, 478–483, 489–496, 503–510, 520–525, 541–552, 572–588, 612–639 and 685–727 (green channel exceeds red by more than 23). That gives **nine** on the near side. White ends and yellow dashes are visible. The distant bars cannot be counted reliably, so the south row follows the plan.

## Fit and limits

I assumed a common centre at game x 7.2 m between the approach lanes, white ends 0.15 m wide and 2.64 m of green between small gaps. The first centres at z 232 and 263 m fit between the game's crosswalks and keep clear of the rail bed. Coordinates are in the game frame, without the aerial photo offset. The centre dashes sit 16 mm above the green. As with other paint, Road.add records the footprint for tyre contact. No lane, signal or pedestrian path changes.

The plan also shows two right arrows on Third south of King and a bend at Townsend. The matched photograph does not resolve those arrows or face Townsend. I left those, the zebra geometry, and the marking through the median alone. There is no claim that the March work photo establishes the December 2026 condition.

## Checks against bb091d4

I used Chromium with SwiftShader, locally built city, fixed ads (7), and identical camera positions at 900 × 540. The photo direction was (7.4, 1.6, 229) looking at (7, 0, 249), field of view 55°. The eastbound driver was at (−12, 1.5, 263) looking at (10, 0, 264), 54°. The matched view shows the edge dashes and centreline. The south bars are visible but subdued in the stadium shadow. The photo shows fresher green paint than the game's standard worn green.

The six poses (including Townsend and overhead) stayed at or below 259 draws and 540,036 triangles in the modified build. These are whole-frame counts from the WebGL draw calls. Traffic and detail selection can vary. The eastbound 16-frame film at (−7, 1.5, 263), ratio 1, measured 12.28 to 12.26 flash, 8.94 to 8.93 sure flash, zero pops and zero jerks on both runs. This does not measure iPhone performance.

The initial version passed layers, flat, clash and potholes, but placing the bars with the other stripes displaced the repair at (6.315, 263.219) and changed the sequence of random draws. I compared the baseline with a build omitting the old bars. All 2,331 repair types, positions and sizes matched exactly, as did the ending seed. The final source matches that build through the last repair, then paints the crossing above it. The mesh regression failed on bb091d4 and passed on the final version. The views and motion figures above are for that final version. The shared test queue interrupted the repeat of the four full-city checks after moving the paint step.
