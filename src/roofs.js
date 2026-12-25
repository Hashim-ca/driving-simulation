// The roofs as seen from above. Nothing of this is loaded or built for driving: when the drone first takes off,
//
//   for (const step of Roofs.build(app)) ...   generator, a few milliseconds a step; needs the finished city (City.mats)
//   Roofs.eye(x, z)                            once a picture, while they are shown
//   Roofs.show(true)                           puts the finished roofs in place of the plain lids of the street game, or takes them away again
//
// What stands where was worked out beforehand by scripts/roofs (npm run roofs) into roofs.json:
//   roofs[].at    x, height, z in centimetres and the direction of its long side in thousandths
//   roofs[].skin  what it is covered with (skins), tint: its colour, wall: the colour of the house
//   roofs[].p, i  corner points relative to `at`, and triangles
//   roofs[].rim   its edges: x1, z1, x2 - x1, z2 - z1, height of the wall, how (0 the wall's back is missing, 1 there is one, 2 the roof ends in the air)
//   roofs[].things  kind, along, across, turn, length, width, height, tone, in steps of 5 cm and 5 degrees; kinds in KIND below
const Roofs = {};
window.Roofs = Roofs;
{
  const TILE = 95; // metres of a piece of the map that is packed as one
  const NEAR = 140; // metres from which small things (SMALL) are drawn
  const SMALL = new Set(['vent', 'turbine', 'drain', 'dish', 'gull', 'table', 'sofa', 'planter', 'pipe', 'hatch', 'cooler', 'pad', 'hood']);
  const TONES = [[164, 168, 169], [196, 189, 174], [222, 223, 219], [84, 87, 90], null, [138, 104, 82]]; // null: as the house
  const GLASS = [112, 134, 142], STEEL = [150, 154, 156], BLACK = [44, 46, 48];

  const shade = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  const mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
  const colourOf = n => [n >> 16 & 255, n >> 8 & 255, n & 255];

  function dice(seed) {
    let s = Math.abs(seed | 0) % 2147483646 + 1;
    return () => (s = s * 16807 % 2147483647) / 2147483647;
  }

  // ---------- pictures
  // noise that repeats after n points; cells: how many bumps across
  function noise(n, cells, octaves, roll) {
    const out = new Float32Array(n * n);
    let part = .5;
    for (let o = 0; o < octaves; o++, cells *= 2, part /= 2) {
      const grid = Float32Array.from({ length: cells * cells }, () => roll() * 2 - 1);
      for (let y = 0; y < n; y++) {
        const v = y * cells / n, j = Math.floor(v), fy = (v - j) * (v - j) * (3 - 2 * (v - j)), a = j * cells, b = (j + 1) % cells * cells;
        for (let x = 0; x < n; x++) {
          const u = x * cells / n, i = Math.floor(u), k = (i + 1) % cells, f = u - i, fx = f * f * (3 - 2 * f);
          const top = grid[a + i] + (grid[a + k] - grid[a + i]) * fx, low = grid[b + i] + (grid[b + k] - grid[b + i]) * fx;
          out[y * n + x] += (top + (low - top) * fy) * part;
        }
      }
    }
    return out;
  }

  // Every painter gives the brightness of a point (1 = the colour of the roof) and how much it leans to warm (+) or cold (-).
  const PAINT = {
    gravel(n, roll) { // stones of one to three centimetres, bare tar here and there
      const cells = n / 4, px = new Float32Array(cells * cells * 4), big = noise(n, 5, 4, roll);
      for (let i = 0; i < px.length; i += 4) {
        px[i] = roll();
        px[i + 1] = roll();
        px[i + 2] = .62 + roll() * .62;
        px[i + 3] = roll() - .5;
      }
      return (x, y) => {
        const cx = Math.floor(x / 4), cy = Math.floor(y / 4);
        let best = 9, stone = 0;
        for (let j = -1; j < 2; j++) {
          for (let i = -1; i < 2; i++) {
            const k = ((cy + j + cells) % cells * cells + (cx + i + cells) % cells) * 4;
            const dx = (cx + i + px[k]) - x / 4, dy = (cy + j + px[k + 1]) - y / 4, d = dx * dx + dy * dy * 1.3;
            if (d < best) { best = d; stone = k; }
          }
        }
        const b = big[y * n + x], light = 1.12 - best * .95;
        return [px[stone + 2] * light * (1.02 + b * .24) - Math.max(0, b - .38) * .8, px[stone + 3] * .13];
      };
    },
    sheet(n, roll) { // eight strips of granulated felt, each lapped over the next, with tar pressed out along the lap
      const big = noise(n, 4, 5, roll), fine = noise(n, 256, 2, roll), wave = noise(n, 16, 3, roll);
      const strip = n / 8, tone = Array.from({ length: 8 }, () => .95 + roll() * .1), ends = Array.from({ length: 8 }, () => roll() * n);
      return (x, y) => {
        const o = y * n + x, row = Math.floor(y / strip), v = y - row * strip + wave[o] * 2.4;
        let k = tone[row] * (1 + big[o] * .22 + fine[o] * .34);
        if (v < 3) k *= .58;
        else if (v < 9) k *= .9 + (v - 3) * .015;
        else if (v > strip - 3) k *= 1.07;
        const e = Math.abs(x - ends[row] + wave[o] * 3);
        if (e < 2) k *= .62;
        return [k, big[o] * .05];
      };
    },
    film(n, roll) { // white plastic in sheets three metres wide: two weld lines, dust, dirt that dried in shallow puddles
      const big = noise(n, 3, 6, roll), fine = noise(n, 128, 3, roll), sheet = n / 2;
      return (x, y) => {
        const o = y * n + x, v = (y + big[o] * 1.5) % sheet;
        let k = 1.01 + big[o] * .13 + fine[o] * .06 - Math.max(0, .1 - Math.abs(big[o] - .16)) * .5;
        if (v > 0 && v < 2) k *= .84;
        else if (v > 8 && v < 9.5) k *= .92;
        return [k, .015 - big[o] * .05];
      };
    },
    paver(n, roll) { // concrete plates of 61 cm on feet, open joints
      const tone = Array.from({ length: 64 }, () => .9 + roll() * .2), fine = noise(n, 64, 4, roll), one = n / 8;
      return (x, y) => {
        const i = Math.floor(x / one), j = Math.floor(y / one), e = Math.min(x - i * one, y - j * one, (i + 1) * one - x, (j + 1) * one - y);
        return [(e < 1.2 ? .42 : 1) * tone[j * 8 + i] * (1 + fine[y * n + x] * .22), (tone[i * 8 + j] - 1) * .2];
      };
    },
    boards(n, roll) { // sixteen boards of 14 cm, weathered, with the odd butt joint
      const tone = Array.from({ length: 16 }, () => .8 + roll() * .4), ends = Array.from({ length: 16 }, () => roll() * n), one = n / 16, grain = noise(n, 8, 6, roll);
      return (x, y) => {
        const j = Math.floor(y / one), v = y - j * one, g = grain[(y * 9 % n) * n + (x >> 3)];
        const gap = v < 1.6 || Math.abs(x - ends[j]) < 1;
        return [gap ? .32 : tone[j] * (1 + g * .4), (tone[j] - 1) * .3];
      };
    },
    turf(n, roll) {
      const fine = noise(n, 128, 2, roll), big = noise(n, 4, 4, roll);
      return (x, y) => [1 + fine[y * n + x] * .8 + big[y * n + x] * .15, fine[y * n + x] * .1];
    },
  };
  // metres that a picture covers, points across
  const COVER = { gravel: [6, 1024], sheet: [7.2, 1024], film: [6.1, 1024], paver: [4.88, 512], boards: [2.24, 512], turf: [2.4, 512] };
  const MEAN = 178; // brightness of a point at 1: leaves room for the light ones

  function* picture(name, seed) {
    const [, n] = COVER[name], point = PAINT[name](n, dice(seed)), data = new Uint8Array(n * n * 4);
    yield;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const [k, warm] = point(x, y), o = (y * n + x) * 4;
        data[o] = Math.max(0, Math.min(255, MEAN * k * (1 + warm)));
        data[o + 1] = Math.max(0, Math.min(255, MEAN * k));
        data[o + 2] = Math.max(0, Math.min(255, MEAN * k * (1 - warm)));
        data[o + 3] = 255;
      }
      if (y % 64 === 63) yield;
    }
    return texture('roof ' + name, n, data, true);
  }

  function texture(name, n, data, repeat) {
    const edge = repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE;
    return Tex.sent(new pc.Texture(Tex.device, {
      name, width: n, height: n, levels: [data], format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: 8,
      addressU: edge, addressV: edge, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR,
    }));
  }

  // ---------- marks: one sheet of 1024 points in squares of 256, each a cut-out with soft edges
  const MARK = {
    pond0: [0, 0], pond1: [1, 0], stain0: [2, 0], stain1: [3, 0], patch0: [0, 1], patch1: [1, 1], patch2: [2, 1], patch3: [3, 1],
    shade: [0, 2], pad: [1, 2], drain: [2, 2], foot: [3, 2], seam0: [0, 3], seam1: [1, 3], seam2: [2, 3], stain2: [3, 3],
  };
  const markUv = name => { const [i, j] = MARK[name], e = .004; return [i / 4 + e, j / 4 + e, (i + 1) / 4 - e, (j + 1) / 4 - e]; };

  // each gives [red, green, blue, cover] at a point of its square, u and v from -1 to 1; b, f: broad and fine noise there
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const inkOf = {
    pond(u, v, b, f, k) { // where water stood: a dark damp middle, a pale tide line round it, a second older one
      const r = Math.hypot(u, v) + b * (k ? .55 : .42), line = Math.max(0, 1 - Math.abs(r - .74) / .035), old = Math.max(0, 1 - Math.abs(r - .52) / .03) * .6;
      const inner = 1 - smooth(.6, .76, r), pale = Math.max(line, old);
      const c = pale > .3 ? 176 : 52;
      return [c, c * .97, c * .9, Math.max(inner * (.26 + f * .16), pale * (.42 + f * .3))];
    },
    stain(u, v, b, f, k) {
      const r = Math.hypot(u, v) + b * .8, c = [[48, 44, 40], [72, 58, 46], [58, 60, 56]][k];
      return [...c, (1 - smooth(.25, .95, r)) * (.34 + f * .3)];
    },
    patch(u, v, b, f, k) { // tar, felt, bright coating, old brown repair; the edge a little uneven
      const e = Math.max(Math.abs(u), Math.abs(v)) + b * .05, c = [[38, 38, 39], [104, 106, 108], [196, 196, 190], [112, 88, 74]][k];
      const rim = smooth(.84, .9, e) * .45;
      return [...c.map(q => q * (1 - rim) * (1 + f * .28)), (1 - smooth(.92, .95, e)) * (.86 + f * .1)];
    },
    shade(u, v) { return [22, 22, 26, (1 - smooth(.52, 1, Math.max(Math.abs(u), Math.abs(v)) * .55 + Math.hypot(u, v) * .45)) * .55]; },
    foot(u, v, b, f) { return [30, 29, 30, Math.pow(Math.max(0, .5 - v / 2), 2.2) * (.5 + b * .3 + f * .08) * (1 - smooth(.9, 1, v))]; },
    pad(u, v, b, f) {
      const e = Math.max(Math.abs(u), Math.abs(v)), stud = (Math.sin(u * 40) * Math.sin(v * 40) > .2 ? 1.16 : 1);
      return [70 * stud * (1 + f * .3), 72 * stud * (1 + f * .3), 74 * stud * (1 + f * .3), 1 - smooth(.86, .9, e)];
    },
    drain(u, v, b) {
      const r = Math.hypot(u, v);
      return r < .3 ? [30, 30, 32, 1] : r < .42 ? [86, 84, 80, 1] : [44, 42, 40, (1 - smooth(.42, .95, r + b * .5)) * .6];
    },
    seam(u, v, b, f, k) { return [34, 33, 34, (1 - smooth(.3, .62, Math.abs(v + b * (.7 + k * .3)))) * (.8 + f * .3) * (1 - smooth(.96, 1, Math.abs(u)))]; },
  };

  function* markSheet() {
    const n = 1024, roll = dice(77), broad = noise(n, 16, 4, roll), fine = noise(n, 256, 2, roll), data = new Uint8Array(n * n * 4);
    yield;
    for (const name in MARK) {
      const [i, j] = MARK[name], kind = name.replace(/\d$/, ''), k = +name.slice(kind.length) || 0;
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const at = (j * 256 + y) * n + i * 256 + x;
          const [r, g, b, a] = inkOf[kind]((x - 127.5) / 126, (y - 127.5) / 126, broad[at], fine[at], k);
          data[at * 4] = Math.min(255, r);
          data[at * 4 + 1] = Math.min(255, g);
          data[at * 4 + 2] = Math.min(255, b);
          data[at * 4 + 3] = x < 2 || y < 2 || x > 253 || y > 253 ? 0 : Math.max(0, Math.min(255, a * 255));
        }
      }
      yield;
    }
    return texture('roof marks', n, data, false);
  }

  // ---------- numbers for the graphics chip
  // Buffers by material and piece of the map. Materials: skin_<name>, mark, the city's own plain and iron, and small: plain too, but only drawn close by
  const BARE = new Set(['plain', 'small']); // no picture, so no places in one
  class Pieces {
    constructor() { this.all = new Map(); }

    at(material, x, z) {
      const key = material + '|' + Math.floor(x / TILE) + '|' + Math.floor(z / TILE);
      if (!this.all.has(key)) this.all.set(key, new City.Buf(false, BARE.has(material)));
      return this.all.get(key);
    }
  }

  // Something that stands on a roof, in its own frame: a along, h up, d across
  class Thing {
    constructor(pieces, x, y, z, angle, material = 'plain') {
      Object.assign(this, { pieces, x, y, z, c: Math.cos(angle), s: Math.sin(angle) });
      this.plain = pieces.at(material, x, z);
      this.iron = null;
    }

    at(a, h, d) { return [this.x + this.c * a - this.s * d, this.y + h, this.z + this.s * a + this.c * d]; }

    quad(p, q, r, s, colour, buffer = this.plain, uv) { buffer.quad(this.at(...p), this.at(...q), this.at(...r), this.at(...s), colour, uv); }

    // block from a0 to a1, h0 to h1, d0 to d1; no underside
    block(a0, a1, h0, h1, d0, d1, colour, top = shade(colour, 1.05)) {
      this.quad([a0, h0, d1], [a1, h0, d1], [a1, h1, d1], [a0, h1, d1], colour);
      this.quad([a1, h0, d0], [a0, h0, d0], [a0, h1, d0], [a1, h1, d0], colour);
      this.quad([a1, h0, d1], [a1, h0, d0], [a1, h1, d0], [a1, h1, d1], colour);
      this.quad([a0, h0, d0], [a0, h0, d1], [a0, h1, d1], [a0, h1, d0], colour);
      this.quad([a0, h1, d1], [a1, h1, d1], [a1, h1, d0], [a0, h1, d0], top);
    }

    // a block round the middle
    box(l, w, h0, h1, colour, top) { this.block(-l / 2, l / 2, h0, h1, -w / 2, w / 2, colour, top); }

    // round, from a to b, radius r0 there and r1 here; cap: closed at b
    tube(a, b, r0, r1, sides, colour, cap = true) {
      const p = this.at(...a), q = this.at(...b), L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), B = this.plain, first = B.p.length / 3;
      const w = q.map((v, k) => (v - p[k]) / L), up = Math.abs(w[1]) < .9 ? [0, 1, 0] : [1, 0, 0];
      const cross = (m, n) => [m[1] * n[2] - m[2] * n[1], m[2] * n[0] - m[0] * n[2], m[0] * n[1] - m[1] * n[0]];
      const e = cross(up, w), l = Math.hypot(...e), u = e.map(v => v / l), v = cross(w, u);
      const ray = i => {
        const c = Math.cos(i / sides * 2 * Math.PI), s = Math.sin(i / sides * 2 * Math.PI);
        return u.map((m, k) => m * c + v[k] * s);
      };
      for (let i = 0; i <= sides; i++) {
        const n = ray(i);
        B.v(...p.map((m, k) => m + n[k] * r0), ...n, 0, 0, colour);
        B.v(...q.map((m, k) => m + n[k] * r1), ...n, 0, 0, colour);
      }
      for (let i = 0, k = first; i < sides; i++, k += 2) B.i.push(k, k + 2, k + 3, k, k + 3, k + 1);
      if (!cap) return;
      const middle = B.v(...q, ...w, 0, 0, colour);
      for (let i = 0; i <= sides; i++) B.v(...q.map((m, k) => m + ray(i)[k] * r1), ...w, 0, 0, colour);
      for (let i = 0; i < sides; i++) B.i.push(middle, middle + 1 + i, middle + 2 + i);
    }

    // a strip of the ironwork picture (rail, louvre, solar ...) on a quad
    strip(row, p, q, r, s, metres, colour = [255, 255, 255]) {
      if (!this.iron) this.iron = this.pieces.at('iron', this.x, this.z);
      this.quad(p, q, r, s, colour, this.iron, Buildings.rowUv(row, 0, metres));
    }

    louvres(l, w, h0, h1, colour) {
      const a = l / 2 + .012, d = w / 2 + .012;
      this.strip('louvre', [-a, h0, d], [a, h0, d], [a, h1, d], [-a, h1, d], l, colour);
      this.strip('louvre', [a, h0, -d], [-a, h0, -d], [-a, h1, -d], [a, h1, -d], l, colour);
      this.strip('louvre', [a, h0, d], [a, h0, -d], [a, h1, -d], [a, h1, d], w, colour);
      this.strip('louvre', [-a, h0, -d], [-a, h0, d], [-a, h1, d], [-a, h1, -d], w, colour);
    }

    // a fan that blows upward: ring, dark throat, crossed bars of its guard
    fan(a, h, d, r, colour) {
      this.tube([a, h, d], [a, h + .15, d], r, r, 8, colour, false);
      const y = h + .06, ring = Array.from({ length: 8 }, (_, i) => [a + Math.cos(i * Math.PI / 4) * r, y, d - Math.sin(i * Math.PI / 4) * r]);
      this.quad(ring[0], ring[1], ring[2], ring[3], BLACK);
      this.quad(ring[0], ring[3], ring[4], ring[7], BLACK);
      this.quad(ring[4], ring[5], ring[6], ring[7], BLACK);
      const e = r * .97, g = .022;
      this.quad([a - e, h + .13, d + g], [a + e, h + .13, d + g], [a + e, h + .13, d - g], [a - e, h + .13, d - g], STEEL);
      this.quad([a - g, h + .135, d + e], [a + g, h + .135, d + e], [a + g, h + .135, d - e], [a - g, h + .135, d - e], STEEL);
    }
  }

  // a flat mark on the roof
  function mark(thing, name, l, w, colour = [255, 255, 255], h = .014) {
    const uv = markUv(name), a = l / 2, d = w / 2;
    thing.quad([-a, h, d], [a, h, d], [a, h, -d], [-a, h, -d], colour, thing.pieces.at('mark', thing.x, thing.z), uv);
  }

  // these darken the roof round their foot
  const GROUNDED = new Set(['stair', 'lift', 'unit', 'cooler', 'tower', 'screen', 'duct', 'ridge', 'dome', 'saw', 'monitor', 'hood', 'hatch', 'solar', 'deck', 'panels', 'tank', 'planter']);

  // ---------- the things. t: Thing, o: { l, w, h, colour, n: a number of its own }
  const CLOTH = [null, [214, 206, 190], [232, 232, 228], [66, 84, 98]];
  const KIND = {
    stair(t, { l, w, h, colour }) { // stair house: door at one end under a small canopy, a lamp, a sheet metal edge
      t.box(l, w, -.02, h, colour, [128, 128, 126]);
      t.box(l + .14, w + .14, h, h + .13, shade(colour, .72), [118, 118, 117]);
      const a = l / 2 + .015;
      t.quad([a, 0, .47], [a, 0, -.47], [a, 2.08, -.47], [a, 2.08, .47], shade(STEEL, .62));
      t.block(l / 2, l / 2 + .75, 2.2, 2.26, -.7, .7, STEEL);
      t.block(l / 2, l / 2 + .95, 0, .14, -.75, .75, [140, 138, 132]);
    },
    lift(t, { l, w, h, colour }) {
      t.box(l, w, -.02, h, colour, [128, 128, 126]);
      t.box(l + .14, w + .14, h, h + .13, shade(colour, .72), [118, 118, 117]);
      const a = l / 2 + .015;
      t.strip('louvre', [a, h - 1.2, .6], [a, h - 1.2, -.6], [a, h - .4, -.6], [a, h - .4, .6], 1.2, STEEL);
      t.fan(0, h + .13, 0, .38, STEEL);
    },
    unit(t, { l, w, h, colour, n }) { // packaged air handler on a kerb, louvred at the condenser end, with a rain hood at the other
      t.box(l - .2, w - .2, -.02, .3, [92, 94, 96]);
      t.box(l, w, .3, h, colour);
      const split = l * .08, d = w / 2 + .012;
      t.strip('louvre', [split, .42, d], [l / 2 - .06, .42, d], [l / 2 - .06, h - .1, d], [split, h - .1, d], l / 2, shade(colour, .8));
      t.strip('louvre', [l / 2 - .06, .42, -d], [split, .42, -d], [split, h - .1, -d], [l / 2 - .06, h - .1, -d], l / 2, shade(colour, .8));
      const fans = l > 3.4 ? 2 : 1, r = Math.min(.44, w * .3, l * .16);
      for (let i = 0; i < fans; i++) t.fan(l / 2 - r - .16 - i * (r * 2 + .18), h, 0, r, shade(colour, .85));
      const e = -l / 2, top = h * .82; // hood
      t.quad([e - .5, top - .55, w * .36], [e, top - .55, w * .36], [e, top, w * .36], [e - .02, top, w * .36], shade(colour, .9));
      t.quad([e, top - .55, -w * .36], [e - .5, top - .55, -w * .36], [e - .02, top, -w * .36], [e, top, -w * .36], shade(colour, .9));
      t.quad([e - .5, top - .55, -w * .36], [e - .5, top - .55, w * .36], [e, top, w * .36], [e, top, -w * .36], colour);
      for (const x of [-.16, .2]) t.quad([l * x, .34, d], [l * x + .012, .34, d], [l * x + .012, h, d], [l * x, h, d], shade(colour, .55)); // joints of the panels
      if (n % 3 === 0) t.block(-l * .32, -l * .12, h, h + .22, -w * .2, w * .2, shade(colour, .92));
    },
    cooler(t, { l, w, h, colour }) { // the condenser of one flat
      t.box(l, w, .06, h, shade(colour, .82), shade(colour, .95));
      t.louvres(l, w, .16, h - .1, shade(colour, .7));
      t.fan(0, h, 0, l * .38, shade(colour, .7));
    },
    tower(t, { l, w, h }) { // cooling tower on steel feet
      const c = [176, 178, 172];
      for (const a of [-1, 1]) for (const d of [-1, 1]) t.block(a * l * .42 - .06, a * l * .42 + .06, 0, .5, d * w * .42 - .06, d * w * .42 + .06, STEEL);
      t.box(l, w, .5, h, c);
      t.louvres(l, w, .6, 1.5, shade(c, .8));
      t.tube([0, h, 0], [0, h + .55, 0], w * .4, w * .44, 14, shade(c, .95), false);
      t.tube([0, h + .1, 0], [0, h + .2, 0], w * .38, w * .38, 14, BLACK);
    },
    screen(t, { l, w, h, colour }) { // louvred wall round the plant of a tall house
      for (const [a0, d0, a1, d1] of [[-l, w, l, w], [l, w, l, -w], [l, -w, -l, -w], [-l, -w, -l, w]].map(q => q.map(v => v / 2))) {
        t.strip('louvre', [a0, .15, d0], [a1, .15, d1], [a1, h, d1], [a0, h, d0], Math.hypot(a1 - a0, d1 - d0), colour);
        const n = Math.ceil(Math.hypot(a1 - a0, d1 - d0) / 2.6);
        for (let i = 0; i < n; i++) {
          const a = a0 + (a1 - a0) * i / n, d = d0 + (d1 - d0) * i / n;
          t.block(a - .05, a + .05, 0, h + .04, d - .05, d + .05, STEEL);
        }
      }
    },
    duct(t, { l, w, h, colour }) { // sheet metal duct on feet; the far end turns down through the roof
      const y = .28;
      t.block(-l / 2, l / 2, y, y + h, -w / 2, w / 2, colour, shade(colour, 1.08));
      t.block(l / 2 - w * .9, l / 2, 0, y, -w / 2, w / 2, shade(colour, .8));
      for (let a = -l / 2 + 1.2; a < l / 2 - .4; a += 1.2) t.block(a - .025, a + .025, y - .02, y + h + .025, -w / 2 - .025, w / 2 + .025, shade(colour, .8));
      for (let a = -l / 2 + .5; a < l / 2 - 1; a += 2.4) t.block(a - .05, a + .05, 0, y, -w / 2, w / 2, [104, 96, 84]);
    },
    pipe(t, { l, n }) { // gas or power on wooden blocks
      const c = n % 2 ? [168, 150, 92] : [150, 152, 150];
      t.block(-l / 2, l / 2, .11, .17, -.035, .035, c);
      if (n % 3) t.block(-l / 2, l / 2 - 1, .11, .15, .07, .115, STEEL);
      for (let a = -l / 2 + .4; a < l / 2; a += 2) t.block(a - .06, a + .06, 0, .11, -.13, .17, [112, 94, 74]);
    },
    ridge(t, { l, w, h }) { // old gabled skylight: kerb, two glass slopes with bars
      const k = .32, a = l / 2, d = w / 2;
      t.box(l + .12, w + .12, -.02, k, [146, 144, 138]);
      t.quad([-a, k, d], [a, k, d], [a, h, 0], [-a, h, 0], GLASS);
      t.quad([a, k, -d], [-a, k, -d], [-a, h, 0], [a, h, 0], GLASS);
      t.quad([a, k, d], [a, k, -d], [a, h, 0], [a, h, 0], STEEL);
      t.quad([-a, k, -d], [-a, k, d], [-a, h, 0], [-a, h, 0], STEEL);
      const bars = Math.round(l / .6), up = .018;
      for (let i = 0; i <= bars; i++) {
        const p = -a + l * i / bars, e = .02;
        t.quad([p - e, k + up, d], [p + e, k + up, d], [p + e, h + up, 0], [p - e, h + up, 0], STEEL);
        t.quad([p + e, k + up, -d], [p - e, k + up, -d], [p - e, h + up, 0], [p + e, h + up, 0], STEEL);
      }
      t.block(-a, a, h, h + .05, -.06, .06, STEEL);
    },
    dome(t, { l, w }) { // plastic dome on a kerb
      const k = .28, a = l / 2, d = w / 2, c = [206, 214, 216];
      t.box(l + .1, w + .1, -.02, k, [170, 170, 166]);
      const lower = [[-a, k, d], [a, k, d], [a, k, -d], [-a, k, -d]], upper = lower.map(([p, , q]) => [p * .62, k + .24, q * .62]);
      for (let i = 0; i < 4; i++) t.quad(lower[i], lower[(i + 1) % 4], upper[(i + 1) % 4], upper[i], c);
      t.quad(...upper, shade(c, 1.1));
    },
    saw(t, { l, w, h, colour }) { // one tooth of a sawtooth roof: upright glass, long slope behind
      const a = l / 2, d = w / 2, e = d - .1;
      t.quad([-a, 0, e], [a, 0, e], [a, .35, e], [-a, .35, e], [150, 148, 142]);
      t.quad([-a, .35, e], [a, .35, e], [a, h, e], [-a, h, e], shade(GLASS, .8));
      t.quad([a, 0, -d], [-a, 0, -d], [-a, h, e], [a, h, e], colour);
      t.quad([a, 0, e], [a, 0, -d], [a, h, e], [a, h, e], shade(colour, .9));
      t.quad([-a, 0, -d], [-a, 0, e], [-a, h, e], [-a, h, e], shade(colour, .9));
      for (let i = 0; i <= Math.round(l / 1.1); i++) {
        const p = Math.min(a - .03, -a + i * 1.1 + .03);
        t.quad([p - .03, .35, e + .02], [p + .03, .35, e + .02], [p + .03, h, e + .02], [p - .03, h, e + .02], STEEL);
      }
      t.block(-a, a, h, h + .07, e - .12, e + .1, STEEL);
    },
    monitor(t, { l, w, h }) { // raised ridge with a band of windows on both sides
      const a = l / 2, d = w / 2;
      t.box(l, w, -.02, .4, [150, 146, 138]);
      t.box(l, w, .4, h, shade(GLASS, .8));
      for (let i = 0; i <= Math.round(l / 1.2); i++) for (const s of [-1, 1]) t.block(-a + i * l / Math.round(l / 1.2) - .03, -a + i * l / Math.round(l / 1.2) + .03, .4, h, s * d - .03, s * d + .03, STEEL);
      t.quad([-a - .15, h, d + .2], [a + .15, h, d + .2], [a + .15, h + .5, 0], [-a - .15, h + .5, 0], [132, 132, 130]);
      t.quad([a + .15, h, -d - .2], [-a - .15, h, -d - .2], [-a - .15, h + .5, 0], [a + .15, h + .5, 0], [132, 132, 130]);
      t.quad([a, h, d], [a, h, -d], [a, h + .46, 0], [a, h + .46, 0], [150, 146, 138]);
      t.quad([-a, h, -d], [-a, h, d], [-a, h + .46, 0], [-a, h + .46, 0], [150, 146, 138]);
    },
    vent(t, { h, colour, n }) { // soil pipe with a lead collar
      const r = .045 + n % 4 * .014;
      t.tube([0, 0, 0], [0, .1, 0], r * 2.6, r, 5, [104, 104, 104], false);
      t.tube([0, .1, 0], [0, h, 0], r, r, 5, colour);
    },
    hood(t, { h, colour }) { // exhaust fan with a wide hat
      t.box(.62, .62, -.02, .24, shade(colour, .8));
      t.tube([0, .24, 0], [0, h * .7, 0], .23, .36, 7, colour, false);
      t.tube([0, h * .7, 0], [0, h, 0], .38, .17, 7, shade(colour, 1.05));
    },
    turbine(t, { h }) { // round wind-driven ventilator
      t.tube([0, 0, 0], [0, h * .5, 0], .15, .15, 6, STEEL, false);
      t.tube([0, h * .5, 0], [0, h * .74, 0], .15, .27, 7, shade(STEEL, 1.1), false);
      t.tube([0, h * .74, 0], [0, h, 0], .27, .1, 7, shade(STEEL, 1.15));
    },
    hatch(t, { l, w, h }) {
      t.box(l, w, -.02, h, [138, 138, 134]);
      t.box(l + .1, w + .1, h, h + .06, STEEL);
      t.block(-.12, .12, h + .06, h + .1, w * .32, w * .38, BLACK);
    },
    solar(t, { l, w }) { // rows of panels tilted ten degrees on ballasted feet
      const rows = Math.max(1, Math.round(w / 1.55)), deep = 1.05, rise = .2;
      for (let i = 0; i < rows; i++) {
        const d = (i - (rows - 1) / 2) * 1.55, f = d + deep / 2, b = d - deep / 2, a = l / 2;
        t.strip('solar', [-a, .16, f], [a, .16, f], [a, .16 + rise, b], [-a, .16 + rise, b], l);
        t.quad([a, .02, b], [-a, .02, b], [-a, .15 + rise, b], [a, .15 + rise, b], [120, 124, 128]);
        for (let p = -a + .4; p < a; p += 2) t.block(p - .1, p + .1, 0, .12, b - .06, f + .02, [150, 148, 144]);
      }
    },
    deck(t, { l, w, h, colour, n }) { // boards or plates with a guard rail
      const uvMetres = COVER.boards[0], floor = t.pieces.at('skin_boards', t.x, t.z), a = l / 2, d = w / 2;
      t.quad([-a, h, d], [a, h, d], [a, h, -d], [-a, h, -d], shade(colour, 255 / MEAN), floor, [0, 0, l / uvMetres, w / uvMetres]);
      for (const [p, q] of [[[-a, d], [a, d]], [[a, d], [a, -d]], [[a, -d], [-a, -d]], [[-a, -d], [-a, d]]]) {
        const metres = Math.hypot(q[0] - p[0], q[1] - p[1]);
        t.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]], shade(colour, .7));
        t.strip('rail', [p[0], h, p[1]], [q[0], h, q[1]], [q[0], h + 1.07, q[1]], [p[0], h + 1.07, p[1]], metres, n % 2 ? [58, 60, 62] : [180, 184, 186]);
      }
    },
    table(t, { h, n }) {
      const c = n % 2 ? [150, 122, 92] : [92, 95, 98];
      t.block(-.75, .75, h + .7, h + .75, -.4, .4, c);
      for (const a of [-.62, .62]) t.block(a - .04, a + .04, h, h + .7, -.3, .3, shade(c, .7));
      for (const a of [-.42, .42]) for (const d of [-1, 1]) {
        t.block(a - .22, a + .22, h + .42, h + .47, d * .72 - .22, d * .72 + .22, shade(c, 1.15));
        t.block(a - .22, a + .22, h + .47, h + .86, d * .92 - .03, d * .92 + .03, shade(c, 1.05));
      }
    },
    sofa(t, { h, n }) {
      const frame = [104, 96, 86], c = n % 3 ? [188, 184, 174] : [96, 108, 118];
      t.block(-1, 1, h, h + .24, -.9, -.12, frame);
      t.block(-.98, .98, h + .24, h + .42, -.86, -.12, c);
      t.block(-1, 1, h + .24, h + .74, -1, -.84, c);
      t.block(-1, -.24, h, h + .4, -.12, .8, c);
      t.block(.2, .9, h, h + .32, .15, .65, frame);
    },
    umbrella(t, { h, n }) {
      const c = CLOTH[1 + n % 3], y = h + 2.1;
      t.tube([0, h, 0], [0, y + .5, 0], .025, .025, 5, [180, 180, 178], false);
      const ring = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * 1.35, y, Math.sin(i * Math.PI / 4) * 1.35]), top = [0, y + .48, 0];
      for (let i = 0; i < 8; i++) {
        const p = ring[i], q = ring[(i + 1) % 8];
        t.quad(q, p, top, top, shade(c, i % 2 ? .97 : 1.03));
        t.quad(p, q, top, top, shade(c, .5));
      }
    },
    planter(t, { l, w, h, n }) { // box with a hedge, round grasses or lavender
      t.box(l, w, h, h + .5, n % 2 ? [92, 90, 86] : [156, 146, 130], [70, 60, 48]);
      const c = [[78, 98, 54], [104, 116, 70], [96, 100, 104]][n % 3], count = Math.max(2, Math.round(l / .45));
      for (let i = 0; i < count; i++) {
        const a = (i + .5) * l / count - l / 2, r = .2 + (n * 7 + i * 13) % 5 * .025, k = .9 + (n + i * 3) % 4 * .07;
        t.tube([a, h + .48, 0], [a, h + .72, 0], r * .8, r, 6, shade(c, k * .8), false);
        t.tube([a, h + .72, 0], [a, h + .95 + r * .4, 0], r, r * .3, 6, shade(c, k));
      }
    },
    mast(t, { h }) {
      t.tube([0, 0, 0], [0, h, 0], .05, .025, 5, STEEL, false);
      for (const y of [.55, .72, .86]) t.block(-.5, .5, h * y, h * y + .03, -.015, .015, STEEL);
      for (const [a, d] of [[1.4, 0], [-.7, 1.2], [-.7, -1.2]]) t.tube([a, 0, d], [0, h * .6, 0], .008, .008, 3, [120, 122, 124], false);
    },
    dish(t, { n }) {
      t.tube([0, 0, 0], [0, .8, 0], .035, .035, 5, STEEL, false);
      t.box(.5, .5, 0, .1, [140, 138, 132]);
      const c = n % 2 ? [198, 200, 200] : [120, 124, 128], ring = Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5) * .38, .95 + Math.sin(i * Math.PI / 5) * .3, .12 - Math.sin(i * Math.PI / 5) * .2]), back = [0, .93, -.06];
      for (let i = 0; i < 10; i++) {
        const p = ring[i], q = ring[(i + 1) % 10];
        t.quad(q, p, back, back, shade(c, .8));
        t.quad(p, q, back, back, c);
      }
      t.tube([0, .75, .1], [0, 1, .5], .015, .015, 3, STEEL);
    },
    panels(t, { h }) { // antennas for telephones on a weighted frame
      t.block(-1.2, 1.2, 0, .14, -.55, .55, [146, 144, 140]);
      for (const a of [-.9, 0, .9]) {
        t.tube([a, 0, 0], [a, h, 0], .045, .045, 5, STEEL, false);
        t.block(a - .15, a + .15, h - 1.55, h - .05, .08, .22, [222, 222, 216]);
      }
      t.block(-1.15, 1.15, .8, .86, -.03, .03, STEEL);
      t.block(-.5, .2, .14, .75, -.45, -.12, [196, 196, 190]);
    },
    tank(t) { // timber water tank on a steel frame
      const steel = [84, 80, 76], wood = [116, 92, 70];
      for (const a of [-1, 1]) for (const d of [-1, 1]) t.block(a * 1.1 - .08, a * 1.1 + .08, 0, 3, d * 1.1 - .08, d * 1.1 + .08, steel);
      t.block(-1.5, 1.5, 2.85, 3, -1.5, 1.5, steel);
      t.tube([0, 3, 0], [0, 5.6, 0], 1.5, 1.44, 14, wood, false);
      t.tube([0, 5.6, 0], [0, 6.4, 0], 1.62, .05, 14, shade(wood, .8), false);
      for (const y of [3.4, 4.2, 5]) t.tube([0, y, 0], [0, y + .06, 0], 1.53, 1.53, 14, [58, 54, 50], false);
    },
    gull(t) { // western gull, standing
      const white = [232, 232, 230], grey = [120, 126, 134];
      t.tube([-.2, .22, 0], [0, .2, 0], .02, .075, 6, grey, false);
      t.tube([0, .2, 0], [.13, .26, 0], .075, .05, 6, white, false);
      t.tube([.12, .25, 0], [.17, .37, 0], .045, .042, 6, white, true);
      t.tube([.19, .36, 0], [.27, .345, 0], .015, .004, 4, [214, 164, 52], false);
      t.block(-.22, .02, .235, .262, -.075, .075, grey);
      for (const d of [-.03, .03]) t.tube([0, 0, d], [0, .16, d], .006, .006, 3, [206, 160, 140], false);
    },
    pergola(t, { l, w, h, colour }) {
      for (const a of [-1, 1]) for (const d of [-1, 1]) t.block(a * (l / 2 - .1) - .07, a * (l / 2 - .1) + .07, 0, h, d * (w / 2 - .1) - .07, d * (w / 2 - .1) + .07, colour);
      for (const d of [-1, 1]) t.block(-l / 2 - .2, l / 2 + .2, h, h + .16, d * (w / 2 - .1) - .05, d * (w / 2 - .1) + .05, colour);
      for (let a = -l / 2; a <= l / 2; a += .42) t.block(a - .03, a + .03, h + .16, h + .28, -w / 2 - .2, w / 2 + .2, shade(colour, .95));
    },
    patch(t, { l, w, n }) { mark(t, 'patch' + n % 4, l, w); },
    pond(t, { l, w, n }) { mark(t, 'pond' + n % 2, l, w); },
    stain(t, { l, w, n }) { mark(t, 'stain' + n % 3, l, w); },
    seam(t, { l, w, n }) { mark(t, 'seam' + n % 3, l, w); },
    pad(t, { l }) { // a row of rubber plates to walk on; l: how long
      const n = Math.round(l / 1.02), uv = markUv('pad'), B = t.pieces.at('mark', t.x, t.z), white = [255, 255, 255];
      for (let i = 0; i < n; i++) t.quad([i * 1.02 - .46, .022, .46], [i * 1.02 + .46, .022, .46], [i * 1.02 + .46, .022, -.46], [i * 1.02 - .46, .022, -.46], white, B, uv);
    },
    drain(t) {
      mark(t, 'drain', 1.3, 1.3, [255, 255, 255], .02);
      t.tube([0, 0, 0], [0, .13, 0], .13, .06, 6, [58, 58, 60]);
    },
  };

  // ---------- a roof
  // broad patches of lighter and darker, the same for neighbours, without a seam
  function mottle(x, z) {
    const a = Math.sin(x * .19 + Math.sin(z * .13) * 1.7) * Math.sin(z * .23 + Math.sin(x * .11) * 1.9);
    const b = Math.sin(x * .53 + z * .31 + 2) * Math.sin(z * .47 - x * .27);
    return 1 + a * .07 + b * .04;
  }

  // the covering, cut into pieces of at most nine metres so that its colour can wander
  function skin(pieces, roof, name) {
    const [ox, y, oz, along] = roof.at, x0 = ox / 100, z0 = oz / 100, metres = COVER[name][0], c = Math.cos(along / 1000), s = Math.sin(along / 1000);
    const tint = shade(colourOf(roof.tint), 255 / MEAN * .92), B = pieces.at('skin_' + name, x0, z0), made = new Map();
    const corner = (x, z) => {
      const key = Math.round(x * 100) + ',' + Math.round(z * 100);
      if (!made.has(key)) made.set(key, B.v(x0 + x, y / 100, z0 + z, 0, 1, 0, (x * c + z * s) / metres, (z * c - x * s) / metres, shade(tint, mottle(x0 + x, z0 + z))));
      return made.get(key);
    };
    const cut = (p, q, r) => {
      const L = [[p, q, r], [q, r, p], [r, p, q]].map(([a, b, d]) => [Math.hypot(a[0] - b[0], a[1] - b[1]), a, b, d]).sort((a, b) => b[0] - a[0])[0];
      if (L[0] < 9) { B.i.push(corner(...p), corner(...q), corner(...r)); return; }
      const [, a, b, d] = L, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      cut(a, m, d);
      cut(m, b, d);
    };
    const at = i => [roof.p[i * 2] / 100, roof.p[i * 2 + 1] / 100];
    for (let i = 0; i < roof.i.length; i += 3) cut(at(roof.i[i]), at(roof.i[i + 1]), at(roof.i[i + 2]));
  }

  // backs of parapets with the felt turned up at the foot, metal edges where a roof ends in the air, dirt and shade along the walls
  function rim(pieces, roof) {
    const [ox, y, oz] = roof.at, tint = colourOf(roof.tint), wall = mix(colourOf(roof.wall), [150, 148, 142], .45), foot = markUv('foot');
    for (let i = 0; i < roof.rim.length; i += 6) {
      const [x1, z1, dx, dz, h, how] = roof.rim.slice(i, i + 6).map((v, k) => k < 5 ? v / 100 : v), l = Math.hypot(dx, dz);
      if (l < .03) continue;
      const t = new Thing(pieces, ox / 100 + x1 + dx / 2, y / 100, oz / 100 + z1 + dz / 2, Math.atan2(dz, dx)), a = l / 2;
      if (how === 2) {
        t.block(-a, a, -.16, .07, -.035, .09, [132, 134, 134]);
        continue;
      }
      if (how === 0) {
        const up = Math.min(h, h < .5 ? h : .32);
        t.quad([-a, -.05, 0], [a, -.05, 0], [a, up, 0], [-a, up, 0], shade(tint, .82));
        if (h > up) t.quad([-a, up, 0], [a, up, 0], [a, h, 0], [-a, h, 0], wall);
      }
      if (h > .25) t.quad([-a, .013, .02 + Math.min(1.5, .4 + h * .5)], [a, .013, .02 + Math.min(1.5, .4 + h * .5)], [a, .013, .01], [-a, .013, .01], [255, 255, 255], pieces.at('mark', t.x, t.z), [foot[0], foot[3], foot[2], foot[1]]);
    }
  }

  function furnish(pieces, roof, kinds) {
    const [ox, y, oz, along] = roof.at, c = Math.cos(along / 1000), s = Math.sin(along / 1000);
    for (let i = 0; i < roof.things.length; i += 8) {
      const [kind, a, d, turn, l, w, h, tone] = roof.things.slice(i, i + 8);
      const t = new Thing(pieces, ox / 100 + (a * c - d * s) / 20, y / 100, oz / 100 + (a * s + d * c) / 20, along / 1000 + turn * Math.PI / 36, SMALL.has(kinds[kind]) ? 'small' : 'plain');
      const colour = TONES[tone] || mix(colourOf(roof.wall), [168, 166, 160], .2);
      if (l > 10 && GROUNDED.has(kinds[kind])) mark(t, 'shade', l / 20 + 1.4, w / 20 + 1.4, [255, 255, 255], .012);
      KIND[kinds[kind]](t, { l: l / 20, w: w / 20, h: h / 20, colour, n: Math.abs(a * 3 + d * 7 + i) });
    }
  }

  // Roofs.lay(data): everything as numbers, without a graphics chip (the tests use it too). Yields now and then, returns the buffers by material and place
  Roofs.lay = function* (data) {
    const pieces = new Pieces();
    let n = 0;
    for (const roof of data.roofs) {
      skin(pieces, roof, data.skins[roof.skin]);
      rim(pieces, roof);
      furnish(pieces, roof, data.kinds);
      if (++n % 6 === 0) yield n / data.roofs.length;
    }
    return pieces.all;
  };

  // ---------- on the graphics chip
  function* materials(names) {
    const out = { plain: City.mats.plain, small: City.mats.plain, iron: City.mats.iron }, base = set => {
      const m = new pc.StandardMaterial();
      Object.assign(m, { useMetalness: true, metalness: 0, gloss: .2, diffuseVertexColor: true, vertexColorGamma: true }, set);
      return m;
    };
    for (const name of names.filter(n => n.startsWith('skin_'))) {
      const kind = name.slice(5), map = yield* picture(kind, kind.length * 97 + 5), m = out[name] = base({ diffuseMap: map, gloss: kind === 'film' ? .3 : .12 });
      m.update();
      Tex.slim(map, [m]);
      yield;
    }
    const sheet = yield* markSheet();
    out.mark = base({ diffuseMap: sheet, opacityMap: sheet, opacityMapChannel: 'a', blendType: pc.BLEND_NORMAL, depthWrite: false, gloss: .3, depthBias: -3, slopeDepthBias: -3 });
    out.mark.update();
    return out;
  }

  let begun = false, small = [];
  Roofs.build = function* (app, file = 'roofs.json') {
    if (begun) return;
    begun = true;
    let data = null;
    yield fetch(file).then(r => r.json()).then(d => { data = d; });
    const buffers = yield* Roofs.lay(data);
    data = null;
    const mats = yield* materials([...new Set([...buffers.keys()].map(k => k.split('|')[0]))]);
    const meshes = { yes: [], no: [] };
    let triangles = 0;
    const take = (name, B) => {
      const mi = City.meshFrom(B, mats[name], false, BARE.has(name)), solid = name !== 'mark' && name !== 'small';
      mi.castShadows = solid;
      meshes[solid ? 'yes' : 'no'].push(mi);
      triangles += B.i.length / 3;
      City.freeBuf(B);
      return mi;
    };
    small = []; // stay one mesh a piece of the map, so that each can go by its distance
    for (const [key, B] of buffers) {
      const [name, i, j] = key.split('|');
      if (name !== 'small') continue;
      small.push({ mi: take(name, B), x: (+i + .5) * TILE, z: (+j + .5) * TILE });
      buffers.delete(key);
    }
    yield;
    for (const [name, B] of City.packs(buffers)) {
      take(name, B);
      yield;
    }
    const root = Roofs.root = new pc.Entity('roofs');
    root.enabled = false;
    for (const k of ['yes', 'no']) {
      const e = new pc.Entity('roofs ' + k);
      e.addComponent('render', { meshInstances: meshes[k], castShadows: k === 'yes', receiveShadows: true });
      root.addChild(e);
    }
    app.root.addChild(root);
    Roofs.lids = app.root.findByName('yes').render.meshInstances.filter(m => m.material === City.mats.roof);
    Roofs.stats = { triangles, meshes: meshes.yes.length + meshes.no.length };
    Roofs.ready = true;
  };

  // once a picture: where the eye is, so that small things far away are left out
  Roofs.eye = (x, z) => {
    const reach = NEAR + TILE / 2;
    for (const s of small) s.mi.visible = Math.abs(s.x - x) < reach && Math.abs(s.z - z) < reach;
  };

  Roofs.show = on => {
    if (!Roofs.ready) return;
    Roofs.root.enabled = on;
    for (const m of Roofs.lids) m.visible = !on;
  };
}
