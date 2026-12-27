# Hand-built buildings

`src/buildings.js` makes plausible fronts for ordinary buildings. The ones a driver sees most are modelled by hand in `src/heroes*.js`. Hotel Utah (B054, `src/heroes.js`) is both the kit and the example to follow.

## How to add one

1. Pick a building and find photos you can look at: landmark reports, permits, property listings, Wikimedia Commons, Panoramax. No usable photo means pick another building. Never copy photo pixels into the game.
2. Write down storeys, bays per side, window type and proportions, recesses, cornice, colors, ground floor and signs.
3. Model it at true size on its surveyed outline. In `city.json` that is `b[bid.index(id)]`: edges at `[8]`, base and top in centimetres at `[2]` and `[3]`.
4. Add it to the file of its area: `Heroes.list.B0xx = (q, X) => {...}`. A new file needs a `<script>` after `heroes.js` in `src/index.html`. The build picks it up from there.

A hand-built building also draws its own street level, because `shops.js` draws nothing there. Lettering goes through `X.K.addText(text, bg, fg, font)`, in ordinary type, never a copied logo.

A garage is `garage(F, middle, width, foot, head, { d, up, c, fr, rv, room })` in `src/heroes_sixth.js`: a frame set back in the opening, a rolling door of leaning slats, and behind it, as far as it stands open (`up`, 0 to 1), a room with beams and lamps.

## Limits

- 4,000 to 12,000 triangles per building, no new textures, at most 3 extra materials in view. `plain` with vertex color is the cheapest.
- The lettering atlas has 256 cells, most of them in use.
- Check it from the street at driver's height, and the backs and roof from above: no gaps, no floating pieces, no mirrored text, no flicker from two faces in one place.
- Mark every fact SOURCED (with the source) or GUESS in a comment. No residents' names or other private details.

## Looking at it

`npm run build`, then:

```bash
python3 tests/shot.py "S.app.off('update',S.frame);S.City.seen.all=true;S.tp(276,-20,0);S.cam.setPosition(290,6,-30);S.cam.lookAt(260,8,-40)"
```

The picture lands in `shots/`. Coordinates are explained in `data/README.md`.
