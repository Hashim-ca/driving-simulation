# The same thumb on a slow phone and a fast one (2 January 2027)
`node tests/steertrace.js` holds this. Steering only: `Touch.Steer` in src/touch.js. Pedals, car and people are untouched. M = measured by others, S = simulated by us, D = documented, E = assumed.

## What was read
| | kind | source |
|---|---|---|
| A browser may hold back pointermove and join several into one; the joined places come with getCoalescedEvents, each with its own timeStamp. A lift carries none: the moves before it are sent first | D | [1] |
| UIKit delivers touches at about 60 Hz; some devices record up to 240 Hz and the app sees only the last place unless it asks. Apple's example is the Pencil, not a finger | D | [2] |
| WebKit on iOS has getCoalescedEvents since 281520@main (29 July 2024). A WebKit engineer, 14 August 2024: pointer events "are not rAF-aligned still". The bug was still open when read | D | [3][4] |
| pointermove comes at most 60 times a second on a ProMotion iPhone. A developer's report of 2023, open, not confirmed there by Apple | reported | [5] |
| Chrome sends moves right before requestAnimationFrame, but a lift at once, with the waiting moves before it | D | [6] |
| A driving simulator at 72 pictures a second answered after 68.5 ms (sd 7.1), at 7.2 after 121.7 ms (sd 25.7). The slow one changed how people steered | M | [7] |
| Riders of a bicycle simulator (46 ms of its own) with 385 ms added went far off at first and adapted within the trials | M | [8] |
| The same game on an iPhone without, and a console with buttons one can feel: 6.0 against 2.4 deaths, 300 against 211 s, 12 players | M | [10] |
| People told 1 from 6 ms apart while dragging a box under the finger; writing with a pen about 50 ms. Their own finger beside the box is what they compare with | M, the first as cited there | [9] |

[7] and [8] are about delays and rates far worse than ours. They show that lateness and its scatter matter, and give no limit for a phone. The perception figures are for things under the finger, not for a car. [10] is why a thumb is not expected to know where the slider ends. No measurement was found of how far thumbs slide past the end of a steering slider, or of how people lift from one. Predicted places are not used: a wrong guess would turn the car.

## How it was measured
The gestures are functions of time (E): smoothest hand movements between places, CSS px on a 390 by 844 screen, full lock 89.7 px. They are cut into reports 60 times a second, rounded to a third of a pixel, then into pictures at 24, 30, 60, 120 Hz or an uneven 17 to 67 ms. Each goes 24 times through Steer.read and the real car (120 steps a second, flat road, 20 to 38 mph), every time falling elsewhere between pictures and reports. Compared with 120 reports and 120 pictures a second. Delay of glass, browser and screen is not in it.

From half of the thumb's way in a turn-in to the first picture that shows half of the answer, mean and most (S), unchanged by this work:

| pictures | wheel (ms) | turning rate (ms) |
|---|---|---|
| 24 | 36, 60 | 99, 119 |
| 30 | 36, 58 | 99, 119 |
| 60 | 30, 44 | 97, 111 |
| 120 | 31, 37 | 100, 106 |
| uneven | 49, 82 | 100, 145 |

Slalom, lane hold and turn-in end up at most .19 m from the ideal line at any even rate, .26 m at the uneven one. Left alone. Giving the car every joined place instead of only the newest of each picture changes nothing (0.000 m): main.js hands the car one wheel for the whole picture, and that depends on where the thumb is at its end. So getCoalescedEvents was not added.

## Two flaws, both mended
**1. A lift was counted from the start of the picture in which it came.** The thumb's last moves were thrown away with it. Now the lift's own moment counts. Moves are applied to the whole picture they arrive in, so they are half a picture early on average; a lift in the first half of a picture therefore stays as it was, and one in the second half keeps the wheel for what is missing, at most half of it, for that one picture. Heading after the gesture, span over the 24 runs (S):

| | pictures | before (deg) | now (deg) |
|---|---|---|---|
| flick of 40 px in .1 s, lifted on the move; ideal 1.42 | 24 | 1.35, mean 1.23 | .88, mean 1.36 |
| | 30 | 1.14, mean 1.23 | .85, mean 1.32 |
| | 60 | .73 | .61 |
| | 120 | .44 | .44 |
| | uneven | 1.77, mean 1.15 | 1.31, mean 1.26 |
| 50 px held for a second, then lifted | 24 | 1.57 | 1.00 |
| | 30 | 1.41 | 1.16 |
| | uneven | 1.72 | 1.21 |

Furthest from the ideal line after the flick: .34 m before, .18 now at 24; .29 and .18 at 30.

**2. Past full lock the way back was dead.** Nothing tells the thumb where the slider ends. Whoever went 20 px too far had to come back 20 px before the wheel moved. Now the way back counts from the farthest place, so the wheel turns back with the thumb. The middle stays where the thumb came down, and past it, or after a new touch, the old scale applies. Time until the wheel has left its stop by a twentieth, mean (S):

| px too far | over to the other side in .18 s: before, now (ms) | unwinding in .5 s: before, now (ms) |
|---|---|---|
| 0 | 41, 41 | 109, 109 |
| 10 | 52, 41 | 158, 110 |
| 20 | 59, 41 | 185, 110 |
| 30 | 65, 41 | 205, 110 |

At 60 pictures a second; 30 gives the same gains within 5 ms. The middle is passed 6 ms sooner at most.

A clumsy simulated driver (`tests/thumb.js`, its aim may go 15 % past the end, E) on the same 132 routes with the old and the new file. Off the lane is more than .75 m from its middle; in brackets the 95 % range of the mean difference per route, drawn 4,000 times from the routes (S):

| pictures, speed | off the lane, before, now | change per route (s) | hits before, now |
|---|---|---|---|
| 30, 25 mph | 3.99, 3.81 % | -.27 (-.80 to +.17) | 7, 9 |
| 30, 35 mph | 5.64, 5.01 % | -.77 (-1.58 to -.09) | 61, 53 |
| 60, 25 mph | 3.70, 3.42 % | -.42 (-.81 to -.10) | 21, 10 |
| 60, 35 mph | 5.02, 4.81 % | -.27 (-.81 to +.25) | 34, 26 |

A small gain, clear of chance in two of four rows; the hits are not clear of chance in any. This driver lifts only near the middle and has no clock, so the lift is not tested by it. With KNOWS=1, a driver who knows the car, nothing changed (40 routes).

## Tried and thrown away
- **The mean of the wheel over each picture**, which makes the heading after a flick at 24 Hz vary by a third instead of by all of it. It also shows every movement half a picture later, 21 ms at 24 Hz. Steadier but slower is the wrong trade here.
- **Turning the wheel the other way for a moment** when a lift comes early in a picture. It would make the sum right, and the car would do something nobody asked for.
- **Letting the middle follow a thumb that goes too far**, as the pedals do. Coming back to where it started, the thumb would then steer to the other side.

## Cost
No added objects, arrays or closures per picture. One read of the clock per picture and one per lift. In Node a move with its read went from 103 to 151 ns (median of 15 rounds by turns, a move, a read and now and then a lift). Nothing drawn, no shader, no download beyond about a kilobyte of source, comments included.

## Limits
- The gestures are ours, not recorded from people, and how often thumbs go too far or lift on the move is unknown.
- The lift is timed when the page hears of it, as the moves are. If the page is busy drawing just then, it counts as later than it was. The most it can add is still half a picture.
- After going too far the wheel is a little straighter than before at the same place until the middle is passed: 20 px too far, then back to 45 px, gives .41 of the slider where it gave .50.
- At 24 Hz a flick still varies by about two thirds of its size. Less needs a wheel for every physics step inside a picture, in main.js.
- One picture of 67 ms in a fast countersteer still puts the car .6 m off.
- Without a page (Node) there is no clock, and a lift counts from the start of its picture as before, so that other tests stay repeatable.

## In a browser
A build in Chromium with the software renderer, 390 by 700, pictures far slower than a phone's. Of 16 real touches (sent through the browser's touch input) all lifted in the first half of a picture and owed nothing. Six lifts sent by script at .999 of a picture kept .499 of the wheel for that picture, as worked out. No page errors. Not tried: Safari, a real phone, people. Nothing visible was changed, so there are no pictures to compare.

## Sources
Read 2 January 2027.
1. https://www.w3.org/TR/pointerevents3/ (4.2.4, 10.1 and the example of event order)
2. https://developer.apple.com/documentation/uikit/getting-high-fidelity-input-with-coalesced-touches
3. https://bugs.webkit.org/show_bug.cgi?id=277185
4. https://bugs.webkit.org/show_bug.cgi?id=210454
5. https://bugs.webkit.org/show_bug.cgi?id=261961
6. https://developer.chrome.com/blog/aligning-input-events
7. Visuomotor control of steering: the artefact of the matter, Experimental Brain Research: https://link.springer.com/article/10.1007/s00221-010-2530-x (the open part of the page: abstract and timing)
8. Rahimian, Plumert, Kearney 2021: https://www.frontiersin.org/journals/virtual-reality/articles/10.3389/frvir.2021.727858/full
9. Annett and others 2014: https://webdocs.cs.ualberta.ca/%7Ewfb/publications/C-2014-GI-Latency.pdf
10. Zaman, Natapov, Teather 2010: https://www.csit.carleton.ca/~rteather/pdfs/fp2010.pdf
