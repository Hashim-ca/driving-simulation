# The first start: 27 December 2026

What a phone waits for on its first visit, and what was done about it. "Measured" means here, on a shared machine with two processors and no graphics chip; "phone" means read off a real iPhone.

## Where it stood (phone, Safari 26.5, good line)

| | battery saver | cool |
|---|---|---|
| start to drive | 28.3 s | 10.3 s |
| of it the city, two workers | 22.5 s | 5.2 s |

The rest with battery saver: page and scripts 1.3, map 0.2, sky 0.4, people and cars 1.0, warm-up 1.3, first pictures 1.6 s.

## Building faster (costs no data, helps every phone)

The page waits for the first worker. Its processor time until the city is done, measured in node, three runs each, old and new by turns: **4.69 s before, 3.74 s now, a fifth less** (`node` threads, the two workers as on a phone).

- The second worker, which had nothing to do after the ground, grows the trees. The first one needs only their height and reach.
- `Street.inBld` (is this inside a house) written out; free pavement in `clutter.js` looks trees, doors and shops up by squares of 16 m instead of going through whole lists.
- The city is the same: `node tests/builder.js one page FILE [src]` for old and new, 310 lists, no difference.

**Order by place does little for a city that is built.** The idea was: first what is seen from the start, the rest while driving. But the builders make triangles and lists in one go (walls, posts, doors, who stands where), and the lists are needed whole before the first car moves. What could really wait is packing the far meshes (about 0.15 s of 4) and the things on far walls (1.2 s, but they are made while the page is busy with sky and cars, and in our runs the page hardly waited for them: 0.03 to 0.9 s). So this was not done.

## The finished city

`scripts/crate.mjs` lets the worker of the game run once, writes down every message, and packs them. 8.65 MB before the drive, 3.09 MB while driving.

- Places lie on a grid of 1/2048 m, a quarter of a millimetre off at most. Everybody rounds, also who builds, so both ways give the same city to the bit (`tests/crate.js`: 261 messages, two other deals of the billboards).
- Heights and slopes of the ground, boxes and squares are worked out on the phone.
- Letters are measured from the typefaces: 4,666 of 4,750 words as wide as in Chrome, 84 about 1 % off.
- The first file holds what reaches to within 60 m of the start and what is seen from it or from the first 300 m, looking round included (`tests/sight.py`: 34 meshes not there yet, none of them in sight).
- Newer reports than those in the file: the phone builds, or, if it takes the file, shows the newer list at a later visit.

Alone in a browser, two processors, other work going on (build with two workers against unpacking, until the drive could begin): Chrome 20.7 and 13.6 s against 1.7 and 2.0; Safari's engine 30.5 and 22.5 against 1.5 and 3.1.

Whole starts in Chrome at a quarter of the speed (the page's process stopped three quarters of the time), 20 Mbit/s, the step "building the city", two runs each: **old 136 and 105 s, built now 81 and 106, finished city 32 and 18**. The runs scatter widely; the order of the last one against the others is certain, old against new built is not from these numbers (see the processor time above). Script memory at the peak: 198 MB old, 201 built, 189 with the finished city (limit 230).

## The choice

`Load.choose`: a job of 30 ms, like building itself, times BUILD is how long this phone will build; what is still to come over the best quarter of a second of the line so far is how long the file takes. The finished city must win 2 s. Nothing of it is sent for before.

**BUILD (1400) is a guess from this machine and not yet checked on a phone.** The panel (five quick taps on the street name) says what was reckoned and what was done; two readings, cool and with battery saver, are enough to set it.

| reckoned for | building | finished city at 20 Mbit/s | at 100 |
|---|---|---|---|
| cool phone | 4 s | 6 s: builds | 2 s: about even |
| battery saver | 18 s | 7 s: takes it | 4 s: takes it |

These are estimates: the phone's old times less a fifth, about 5 MB of other files still under way.

## Not checked

No real iPhone. No hitch measured when a far mesh of up to 2.4 MB goes to the chip while driving.
