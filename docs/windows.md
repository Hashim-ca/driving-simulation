# Windows

There are two kinds of glass.

- **Shops cut into a plain wall** (`shops.js`) have a real room behind a pane that lets through: walls, floor, a painted back wall, a few things in it. The pane (`text2glass`) adds the street it mirrors.
- **All other windows**, also the ground floors of the hand-made houses, are one opaque pane. `light.js` (`WINDOW`) works out for every pixel what one sees in it: what hangs behind the glass, the room, dust, and the street in the mirror. Nothing is drawn for it, so it costs no draws and no corners.

## A pane at the street

`ltWindow` takes a pane for a shop front when its middle lies below 3.9 m and no curtain hangs in it (`use` = 4 and up; stores and workshops, `HANG.store`, too). Then:

1. **What kind of place.** `Buildings.fronts` holds the shops of `city.json`; `kindAt` (buildings.js) finds the one a pane belongs to. The corner colours of a pane are full (see `Face.glass`), so the kind travels as the upright part of the normal, n / 127: 1 bar or restaurant, 2 cafe, 3 shop, 4 market, 5 gym, 6 office, bank, salon, 7 empty, 0 nobody knows (four of five become offices). A shop that is shut at 13:20 (`shut` in `out_shops.json`) carries 8 more: the same room without its lamps.
2. **The room** (`ltShop`): one room behind the whole house, 3 to 5.4 m deep, its floor at the height of the pavement. The back wall is made of pieces 5.8 m wide, each one of the eight pictures that `shops.js` paints for its own rooms (`lt_shelf`, `lt_shelfH`: the sheet that is on the chip anyway), the one way or the other round; some offices and all empty shops have a bare one. In front of it, worked out: things 1.3 to 2 m from the glass (tables, desks, racks, shelves), things on show 40 cm behind it, lamps in two rows. Each lies in its own plane, so they pass each other as one drives by.
3. **Light.** The first metre has the light of the street (`lt_sky`, `lt_sun`: they rise and fall with the exposure), which falls off as 1 / (1 + 0.6 z²); the back has the lamps. What the sun reaches goes into the colour of the pane (`ltSunny`), so that shadows on the wall lie on it too.
4. **On the glass**: a frosted band, notices, blinds, sheets of paper in two empty shops out of five. Fronts in the sun: shades some way down, more dust.

## The mirror (`ltMirror`)

Houses 13 m wide on the other side of a street of 25 m, which is what 2nd, 3rd, 4th, Brannan and Townsend measure. Whether the sun gets there is read from the city map of `sky.js` at the very place one looks to: the glass of a shaded front shows the sunlit side. Below them the road, and cars parked at the kerb as plain blocks. Every light leans a little, large panes bend what they show by some minutes of arc.

## From afar

A pixel wider than 12 cm on the pane gives a tone for the room, wider than 28 cm upstairs; the houses in the mirror lose their windows when a pixel covers 35 cm over there. Everything fades into that before the limit, so nothing pops.

## Bars, posts, ledges

A window bar is 3 to 6 cm wide: across the street that is a pixel or less. The chip looks at four points of a pixel, so such a bar came out as steps and dashes that jumped with every centimetre driven. That was the larger part of the flicker on Brannan.

Whatever lies flat on a wall and is narrower than 16 cm (`Face.rect`), and the undersides of ledges up to 15 cm deep (`Buildings.under`), therefore go into a material of their own, `bars` (buildings.js). Its corners are moved outwards by a good pixel, and the pixel works out what share of it the bar covers. Thinner than a pixel, a bar is spread over two and paler by as much; from close by its edges are as sharp as before. It is mixed with what is drawn already, so it is drawn right after everything solid (`drawBucket` 140) and before wires, glass and smoke. Five meshes for the whole city, one program, no picture, no shadow of its own.

Railings and fire escapes (`iron`) are mixed in the same way instead of by coverage, which has only four steps.

Bars that belong to the picture of a wall (`f_*`) pale into the pane from where the longer side of a pixel covers half a point of the picture; measured by the shorter side they broke into dashes along slanting walls.

## To try something out

The text between `const WINDOW` and the closing quote compiles alone. A page or a small program that gives it a wall, a camera and the uniforms (`lt_sky` .61 .77 1.06 times the lift of the shade, `lt_sun` 7.4 6.6 5.6 times the same, `lt_hor` 1.25 1.63 2.0, `lt_zen` .22 .58 1.61) shows a change in a second instead of minutes.
