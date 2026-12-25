// Damage: the state of a broken car, and the laws by which it breaks. No engine, no drawing: runs in node (tests/damage.js).
// Where the numbers come from, and which are judgement: docs/damage.md
//
//   Car frame, metres: origin on the road under the middle of the body, x right, y up, z backwards (the nose is at -z).
//   D = Damage.make(type)     'coupe' is the player's car, the others are Sim.TYPES        D.n grows with every change that can be seen
//   D.hit(e)                  one blow: { x, y, z, nx, ny, nz (into the body), v (closing speed along n, m/s), energy (J this body has to swallow),
//                             slide (m/s along the surface), what (as in car.knocks), along (+1: what touches runs towards the tail, -1 towards the nose), half (half width of the thing, m) }
//   D.rub(e, metres, press)   scraping on for so many metres, leaning on it with press m/s2. Same e, only x y z n what along are read
//   D.kerb(i, v, slide)       wheel i strikes a kerb or the rim of a hole: v at right angles to the edge
//   D.step(dt, car)           slow things: fluids run out, air leaks, a loose part works itself off. Nothing to do for a whole car (D.whole)
//   D.mend()                  as new
//
//   D.dents, D.nd             ring of 32 x [x,y,z, nx,ny,nz, radius, depth]: each one pushes the sheet as the ones before it left it (they add up)
//   D.kind                    of each dent: 0 round (a corner, a bumper's end), 1 flat (a wall: everything in front of its plane is pushed back to it), 2 upright (a pole: a groove over the whole height)
//   D.scrapes, D.ns           ring of 32 x [x0,y0,z0, x1,y1,z1, width, how deep: clear coat .2, colour .5, primer .75, metal 1]
//   D.part, D.open, D.strain  of each of PARTS: 0 whole 1 loose or bent 2 hanging 3 gone; how far it gapes, rad; the same without steps, 0..1 (1: off)
//   D.glass, D.crack          front, rear, left, right: 0..1; where the cracks start, 3 each
//   D.wheel                   [FL, FR, RL, RR] of { air 0..1, rim 0..1, toe rad (+ front edge towards the car's middle), camber rad (+ the top leans out), back m (+ towards the tail) }
//   D.engine                  { power, water, oil 1..0, smoke, knock 0..1, dead, heat 0..1 (1: boils) }      D.leak  { water, oil: share lost a second; air: [4] }
//   D.ux, D.uz, Damage.shape(type).at    crush of the outline, station by station: whoever wants the true shape reads that instead of the dents
//   Damage.on(kind, D, e)     'crunch' 'glass' 'scrape' 'burst' 'drop' 'drag' 'spark' 'steam': written by whoever makes sound and dust. e is used again and again: copy what you keep
//   Damage.loose              what lies on the road, stepped by Damage.move(dt, world)
const Damage = (() => {
  const { abs, max, min, sqrt, hypot, sin, cos, PI } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  const PARTS = ['bumperF', 'bumperR', 'bonnet', 'lid', 'doorL', 'doorR', 'wingFL', 'wingFR', 'wingRL', 'wingRR', 'mirrorL', 'mirrorR',
    'lampFL', 'lampFR', 'lampRL', 'lampRR', 'plateF', 'plateR', 'spoiler', 'exhaust'];
  const P = Object.fromEntries(PARTS.map((n, i) => [n, i]));
  const COUNT = PARTS.length, RING = 32, STATIONS = 72;

  // ---------- the cars. m kg; l, w half length and width; fa, ra axles (z); r tyre radius; low, high: band of the bumper beam over the road; hood, deck, roof: heights at nose, tail, roof.
  // front, side, rear: [b0, b1]: the speed against a flat wall that leaves no mark (m/s), and how much more speed each metre of crush takes (1/s). engine: -1 in the nose, 1 in the tail, 0 electric
  const CAR = { m: 1850, l: 2.35, w: .93, fa: -1.40, ra: 1.40, r: .34, low: .41, high: .56, hood: .78, deck: .95, roof: 1.45, front: [2.2, 24], side: [1.2, 22], rear: [2.2, 21], engine: -1 };
  const TRUCK = { low: .48, high: .72, hood: 1.2, deck: 2.6, roof: 2.9, r: .40, front: [2.4, 32], side: [1.4, 30], rear: [2.4, 32] };
  const TYPES = {
    coupe: { m: 1640, l: 2.28, w: .95, fa: -1.2605, ra: 1.1895, r: .35, low: .36, high: .54, hood: .60, deck: .88, roof: 1.29, front: [2.2, 25], side: [1.2, 23], rear: [2.2, 27], engine: 1 },
    sedan: {}, robotaxi: { m: 2250, l: 2.34, roof: 1.56, engine: 0 }, hatch: { m: 1500, l: 2.11, fa: -1.28, ra: 1.28 },
    suv: { m: 2150, l: 2.33, roof: 1.68, hood: .98, low: .45, high: .62 }, cross: { m: 2100, l: 2.38, roof: 1.62, hood: .92, engine: 0 },
    boxy: { m: 1950, l: 2.27, roof: 1.80, hood: 1.02, low: .46, high: .63 },
    pickup: { m: 2300, l: 2.90, w: 1.0, fa: -1.80, ra: 1.85, r: .40, roof: 1.90, hood: 1.10, deck: 1.05, low: .50, high: .70, front: [2.4, 27], rear: [2.0, 24] },
    van: { m: 2500, l: 2.87, w: .99, fa: -1.85, ra: 1.85, r: .36, roof: 2.45, hood: 1.10, deck: 2.4, low: .48, high: .66, front: [2.2, 29], rear: [1.8, 25] },
    robovan: { m: 2500, l: 2.32, w: 1.0, roof: 2.0, hood: 1.1, deck: 1.9, engine: 0 }, shuttle: { m: 2450, l: 1.81, w: .95, fa: -1.15, ra: 1.15, roof: 2.1, hood: 1.4, deck: 1.4, engine: 0 },
    oldsedan: { m: 1420, front: [1.9, 21], side: [.9, 19], rear: [1.8, 18] }, oldhatch: { m: 1180, l: 2.03, w: .88, fa: -1.25, ra: 1.22, front: [1.9, 22], side: [.9, 19], rear: [1.8, 19] },
    oldsuv: { m: 1540, l: 2.21, w: .92, roof: 1.70, hood: .98, low: .46, high: .62, front: [1.9, 23] }, oldpickup: { m: 1450, l: 2.49, w: .88, roof: 1.65, hood: .98, deck: .95, low: .48, high: .64 },
    oldvan: { m: 2150, l: 2.70, w: 1.02, roof: 2.0, hood: 1.05, deck: 1.9, low: .47, high: .64 }, oldestate: { m: 1380, l: 2.40, w: .88, front: [1.8, 20], side: [.9, 18], rear: [1.8, 18] },
    bus: { ...TRUCK, m: 13500, l: 6.1, w: 1.3, fa: -3.4, ra: 3.0, r: .48, high: .85, roof: 3.2, engine: 1 }, coach: { ...TRUCK, m: 15500, l: 6.3, w: 1.28, fa: -3.6, ra: 3.1, r: .50, high: .85, roof: 3.5, engine: 1 },
    stepvan: { ...TRUCK, m: 5200, l: 3.52, w: 1.06, fa: -2.3, ra: 2.0 }, foodtruck: { ...TRUCK, m: 6200, l: 3.52, w: 1.08, fa: -2.3, ra: 2.0 },
    boxtruck: { ...TRUCK, m: 7000, l: 3.92, w: 1.15, fa: -2.7, ra: 2.1, r: .44, roof: 3.4 }, garbage: { ...TRUCK, m: 15000, l: 4.7, w: 1.23, fa: -3.0, ra: 2.4, r: .52, low: .55, high: .90, roof: 3.5 },
    cart: { m: 480, l: 1.49, w: .66, fa: -.85, ra: .85, r: .23, low: .28, high: .45, hood: .75, deck: .85, roof: 1.85, front: [1.2, 20], side: [.8, 18], rear: [1.2, 20], engine: 0 },
  };
  const shapes = {};

  // The outline seen from above: a box with rounded corners, cut into stations of seven numbers: place x z, the way into the body x z, width, and what it takes
  // to push it in: per metre of width A + B * crush newtons
  function shape(type) {
    if (shapes[type]) return shapes[type];
    const b = { ...CAR, ...(TYPES[type] || {}) }, R = min(.42, b.w * .45), a = b.w - R, c = b.l - R, at = new Float64Array(STATIONS * 7);
    const bend = PI * R / 2, legs = [a, bend, 2 * c, bend, 2 * a, bend, 2 * c, bend, a], ds = (4 * a + 4 * c + 4 * bend) / STATIONS; // from the middle of the nose round the right side
    const law = ([b0, b1], width) => [b.m * b0 * b1 / width, b.m * b1 * b1 / width];
    const F = law(b.front, 2 * b.w * .86), S = law(b.side, 2.6), T = law(b.rear, 2 * b.w * .86); // the side is judged against a barrier 2.6 m wide
    for (let i = 0; i < STATIONS; i++) {
      let s = (i + .5) * ds, k = 0;
      while (k < 8 && s > legs[k]) s -= legs[k++];
      const u = sin(s / R), v = cos(s / R);
      const [x, z, ox, oz] = [
        [s, -b.l, 0, -1], [a + R * u, -c - R * v, u, -v], [b.w, -c + s, 1, 0], [a + R * v, c + R * u, v, u], [a - s, b.l, 0, 1],
        [-a - R * u, c + R * v, -u, v], [-b.w, c - s, -1, 0], [-a - R * v, -c - R * u, -v, -u], [-a + s, -b.l, 0, -1]][k];
      const e = oz * oz, L = oz < 0 ? F : T;
      at.set([x, z, -ox, -oz, ds, L[0] * e + S[0] * (1 - e), L[1] * e + S[1] * (1 - e)], i * 7);
    }
    return shapes[type] = { ...b, type, at, R };
  }

  // What touches: half its width, how its edge is rounded, how steeply the sheet beside it is dragged along (metres of depth lost per metre beside it), kind of dent
  const TOOL = { wall: [9, 0, 2.2, 1], glass: [9, 0, 2.2, 1], train: [9, 0, 2.2, 1], rail: [9, 0, 2.2, 1], edge: [9, 0, 2, 1], pole: [.12, .10, 1.15, 2], tree: [.20, .16, 1.15, 2],
    car: [.80, .25, 1.6, 0], van: [.88, .20, 1.6, 0], truck: [1.1, .10, 1.8, 1], kerb: [.3, .1, 2, 0] };
  const SCRATCH = { wall: 1, glass: .5, train: .8, pole: 1, tree: .75, rail: 1, car: .6, van: .6, truck: .85, edge: 0, kerb: 1 };

  const say = { what: '', part: -1, wheel: -1, pane: -1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, v: 0, energy: 0, slide: 0, much: 0 };
  function speak(kind, D, x, y, z, much, more) {
    if (!api.on) return;
    say.what = ''; say.part = say.wheel = say.pane = -1; say.nx = say.ny = say.nz = say.v = say.energy = say.slide = 0;
    if (more) Object.assign(say, more);
    say.x = x; say.y = y; say.z = z; say.much = much; api.on(kind, D, say);
  }

  // where a station of the outline, as it is now, lies on the way in, against the face of the thing
  function face(D, i, at, e, T) {
    const o = i * 7, x = at[o] + D.ux[i] - e.x, z = at[o + 1] + D.uz[i] - e.z, q = x * T.nx + z * T.nz; if (T.half > 5) return q;
    const t = abs(-x * T.nz + z * T.nx), r = T.round, over = max(0, t - T.half), lip = t > T.half - r ? (over ? r : r - sqrt(max(0, r * r - (t - T.half + r) ** 2))) : 0;
    return q + lip + over * T.slope;
  }
  const T = { nx: 0, nz: 1, half: 9, round: 0, slope: 2, soft: 1 };

  class Wreck {
    constructor(type) {
      this.type = type; this.shape = shape(type); this.n = 0; this.nd = this.ns = 0;
      this.dents = new Float32Array(RING * 8); this.kind = new Uint8Array(RING); this.scrapes = new Float32Array(RING * 8);
      this.part = new Uint8Array(COUNT); this.open = new Float32Array(COUNT); this.strain = new Float32Array(COUNT);
      this.glass = new Float32Array(4); this.crack = new Float32Array(12);
      this.wheel = [0, 1, 2, 3].map(() => ({ air: 1, rim: 0, toe: 0, camber: 0, back: 0 }));
      this.engine = { power: 1, water: 1, oil: 1, smoke: 0, knock: 0, dead: false, heat: 0 };
      this.leak = { water: 0, oil: 0, air: new Float32Array(4) };
      this.ux = new Float32Array(STATIONS); this.uz = new Float32Array(STATIONS);
      this.eaten = 0; this.whole = true; this.time = 0; this.rubbed = -9; this.used = this.cx = this.cz = this.span = 0;
    }

    mend() {
      this.n++; this.nd = this.ns = 0; this.eaten = 0; this.whole = true; this.time = 0; this.rubbed = -9; this.used = this.cx = this.cz = this.span = 0;
      for (const a of [this.dents, this.kind, this.scrapes, this.part, this.open, this.strain, this.glass, this.crack, this.ux, this.uz, this.leak.air]) a.fill(0);
      for (const w of this.wheel) { w.air = 1; w.rim = w.toe = w.camber = w.back = 0; }
      Object.assign(this.engine, { power: 1, water: 1, oil: 1, smoke: 0, knock: 0, dead: false, heat: 0 }); this.leak.water = this.leak.oil = 0;
    }

    // how deep the outline is pushed in within r metres of a place on it
    depth(x, z, r = .3) {
      const { at } = this.shape; let d = 0;
      for (let i = 0; i < STATIONS; i++) {
        const q = hypot(at[i * 7] - x, at[i * 7 + 1] - z);
        if (q < r) d = max(d, hypot(this.ux[i], this.uz[i]) * min(1, 2 - 2 * q / r));
      }
      return d;
    }

    hit(e) {
      const s = this.shape, { at } = s, l = hypot(e.nx, e.nz);
      if (!(l > .01) || !(e.energy >= 0) || !(e.v > 0) || !isFinite(e.energy + e.v + e.x + e.z)) return 0;
      const tool = TOOL[e.what] || TOOL.car, y = e.y || .5, kind = tool[3];
      T.nx = e.nx / l; T.nz = e.nz / l; T.half = e.half || tool[0]; T.round = tool[1]; T.slope = tool[2];
      T.soft = kind === 2 || T.half > 5 ? 1 : clamp(1 - 1.4 * max(0, y - s.high), .45, 1); // above the beam there is only sheet metal
      let q0 = 1e9, wide = 0, spring = 0;
      for (let i = 0; i < STATIONS; i++) if (at[i * 7 + 2] * T.nx + at[i * 7 + 3] * T.nz > .08) q0 = min(q0, face(this, i, at, e, T));
      if (q0 > 1e8) return 0;
      // first the car only gives and springs back
      for (let i = 0; i < STATIONS; i++) {
        const o = i * 7, c = at[o + 2] * T.nx + at[o + 3] * T.nz, near = c > .08 ? 1 - (face(this, i, at, e, T) - q0) / .10 : 0; if (near <= 0) continue;
        wide += at[o + 4] * c * near; spring += at[o + 4] * c * near * at[o + 5] * at[o + 5] / (2 * at[o + 6]) * T.soft;
      }
      // then the thing is pushed in along n until the energy is used up
      const work = e.energy - spring; let deep = 0;
      if (work > 0) {
        let a = 0, b = 1.6;
        if (this.press(b, q0, e, false) < work) a = b;
        else for (let k = 0; k < 22; k++) { const m = (a + b) / 2; if (this.press(m, q0, e, false) < work) a = m; else b = m; }
        deep = a;
      }
      this.press(deep, q0, e, true); this.eaten += this.used; this.whole = false; this.n++;
      if (deep > .004) this.dent(this.cx, y, this.cz, T.nx, T.nz, kind, max(.08, this.span), deep);
      this.scratch(e.x, y, e.z, e.x, y, e.z, clamp(wide, .05, 1.2), (SCRATCH[e.what] ?? .6) * (.25 + .75 * min(1, e.energy / (spring + 1))));
      this.breaks(e, y, deep);
      speak('crunch', this, e.x, y, e.z, deep, { what: e.what, nx: T.nx, nz: T.nz, v: e.v, energy: e.energy, slide: e.slide || 0 });
      return deep;
    }

    // Push the thing in by so many metres: what that takes, in joules. With keep the outline stays that way
    press(deep, q0, e, keep) {
      const { at } = this.shape, { ux, uz } = this; let sum = 0, cx = 0, cz = 0, cw = 0, lo = 1e9, hi = -1e9;
      for (let i = 0; i < STATIONS; i++) {
        const o = i * 7, c = at[o + 2] * T.nx + at[o + 3] * T.nz; if (c < .08) continue;
        const d = q0 + deep - face(this, i, at, e, T); if (d <= 0) continue;
        const was = hypot(ux[i], uz[i]), x = ux[i] + T.nx * d, z = uz[i] + T.nz * d, now = hypot(x, z), g = max(0, now - was);
        sum += at[o + 4] * c * T.soft * g * (at[o + 5] + at[o + 6] * (now + was) / 2);
        if (!keep) continue;
        ux[i] = x; uz[i] = z; const k = d * at[o + 4], t = -at[o] * T.nz + at[o + 1] * T.nx; cx += at[o] * k; cz += at[o + 1] * k; cw += k;
        if (d > deep * .3) { lo = min(lo, t); hi = max(hi, t); }
      }
      if (keep) { this.used = sum; this.cx = cw ? cx / cw : e.x; this.cz = cw ? cz / cw : e.z; this.span = hi > lo ? (hi - lo) / 2 + .05 : .08; }
      return sum;
    }

    dent(x, y, z, nx, nz, kind, r, d) {
      const o = (this.nd - 1) % RING * 8, D = this.dents;
      if (this.nd && this.kind[o / 8] === kind && hypot(D[o] - x, D[o + 2] - z) < .15 && D[o + 3] * nx + D[o + 5] * nz > .97 && abs(D[o + 1] - y) < .1 && abs(D[o + 6] - r) < .15) { D[o + 7] += d; return; } // the same again: deeper
      const k = this.nd++ % RING; this.kind[k] = kind; D.set([x, y, z, nx, 0, nz, r, d], k * 8);
    }
    scratch(x0, y0, z0, x1, y1, z1, width, deep) { const k = this.ns++ % RING; this.scrapes.set([x0, y0, z0, x1, y1, z1, width, clamp(deep, 0, 1)], k * 8); }

    // scraping along something: the last scrape grows as long as it goes on in one line
    rub(e, metres, press) {
      if (!(metres > 0) || !(press > 0) || !isFinite(metres + press + e.x + e.z)) return;
      this.whole = false; this.n++;
      const { x, z } = e, y = e.y || .5, s = this.shape, S = this.scrapes, o = max(0, this.ns - 1) % RING * 8, hard = SCRATCH[e.what] ?? .6, deep = hard * clamp(press / 3, .15, 1);
      if (this.ns && this.time - this.rubbed < .25 && hypot(S[o + 3] - x, S[o + 5] - z) < .6) {
        if (hypot(S[o] - x, S[o + 2] - z) > hypot(S[o] - S[o + 3], S[o + 2] - S[o + 5])) { S[o + 3] = x; S[o + 4] = y; S[o + 5] = z; }
        S[o + 7] = max(S[o + 7], deep);
      } else this.scratch(x, y, z, x, y, z, .06 + .05 * min(3, press), deep);
      this.rubbed = this.time; const m = metres * min(1, press / 4) * hard, k = x < 0 ? 0 : 1;
      if (abs(e.nx) > .5) {
        if (z < -s.l * .15 && z > -s.l * .45) this.wear(P.mirrorL + k, m * .5);
        if (abs(z) < 1) this.wear(P.doorL + k, m * .01);
      }
      if (abs(z) > s.l * .75) this.wear(z < 0 ? P.bumperF : P.bumperR, m * .03);
      speak('scrape', this, x, y, z, press, { what: e.what, nx: e.nx, nz: e.nz, slide: e.slide || 0 });
    }

    wear(i, much) { this.strained(i, this.strain[i] + much); }
    strained(i, v) {
      if (!(v > this.strain[i])) return;
      this.strain[i] = min(1, v); this.open[i] = ramp(v, .2, 1) * .6;
      const now = v >= 1 ? 3 : v >= .6 ? 2 : v >= .2 ? 1 : 0; if (now <= this.part[i]) return;
      this.part[i] = now; this.n++; if (now === 3) { const p = this.place(i); speak('drop', this, p[0], p[1], p[2], 1, { part: i }); }
    }

    place(i) { // where a part sits
      const s = this.shape, n = PARTS[i], x = /L$/.test(n) ? -1 : 1;
      if (/^bumper|^plate/.test(n)) return [0, .43, /F$/.test(n) ? -s.l : s.l];
      if (/^lamp/.test(n)) return [x * s.w * .72, .65, n[4] === 'F' ? -s.l : s.l];
      if (/^wing/.test(n)) return [x * s.w, .65, n[4] === 'F' ? s.fa : s.ra];
      return { bonnet: [0, s.hood + .1, -s.l * .7], lid: [0, s.deck, s.l * .75], doorL: [-s.w, .6, 0], doorR: [s.w, .6, 0], mirrorL: [-s.w, 1, -s.l * .3], mirrorR: [s.w, 1, -s.l * .3],
        spoiler: [0, s.deck + .05, s.l * .95], exhaust: [0, .3, s.l] }[n];
    }

    // what gives way: every part by how deep the outline is pushed in where it is held
    breaks(e, y, deep) {
      const s = this.shape, { l, w } = s, d = (x, z, r) => this.depth(x, z, r), up = (i, v) => this.strained(i, v);
      const f = [d(-w * .7, -l), d(0, -l), d(w * .7, -l)], b = [d(-w * .7, l), d(0, l), d(w * .7, l)], F = max(...f), B = max(...b);
      up(P.bumperF, F / .30); up(P.bumperR, B / .32); up(P.plateF, f[1] / .25); up(P.plateR, b[1] / .25);
      up(P.lampFL, f[0] / .14); up(P.lampFR, f[2] / .14); up(P.lampRL, b[0] / .16); up(P.lampRR, b[2] / .16);
      up(P.bonnet, min(.95, F / .7)); up(P.lid, min(.95, B / .7)); up(P.spoiler, B / .6); up(P.exhaust, b[1] / .45);
      for (const k of [0, 1]) {
        const x = k ? w : -w, side = d(x, 0, 1), arch = [d(x, s.fa, .4), d(x, s.ra, .4)];
        up(P.doorL + k, min(.95, side / .55)); up(P.mirrorL + k, d(x, -l * .3, .5) / .12);
        up(P.wingFL + k, min(.95, max(arch[0], f[k * 2] * .6) / .5)); up(P.wingRL + k, min(.95, max(arch[1], b[k * 2] * .6) / .5));
        if (side > .16 && !this.glass[2 + k]) this.shatter(2 + k, 1, x, 1, 0);
        this.bend(k, arch[0], max(0, f[k * 2] - .45), 1); this.bend(2 + k, arch[1], max(0, b[k * 2] - .5), -1);
      }
      // the windscreen is glued in and carries the frame: it cracks when the frame bends, or when something high reaches it. The others are tempered: whole, or crumbs
      const wind = clamp((F - .32) * 2.2 + (y > s.hood ? deep * 2 : 0), 0, 1);
      if (wind > this.glass[0]) this.shatter(0, wind, this.glass[0] ? this.crack[0] : clamp(e.x, -w, w) * .6, s.hood + .3, -l * .35);
      if (B > .42 && !this.glass[1]) this.shatter(1, 1, 0, 1.1, l * .4);
      // the coupe carries its radiators in the front corners and the engine behind the rear axle; the others have both in the nose
      const L = this.leak, lost = L.water + L.oil;
      if (s.engine > 0) { L.water = max(L.water, ramp(max(f[0], f[2]), .18, .5) * .05); L.oil = max(L.oil, ramp(B, .28, .6) * .05); }
      else if (s.engine < 0) { L.water = max(L.water, ramp(F, .2, .5) * .05); L.oil = max(L.oil, ramp(f[1], .4, .7) * .03); }
      if (L.water + L.oil > lost) speak('steam', this, e.x, y, e.z, L.water * 20);
    }
    shatter(i, much, x, y, z) { this.glass[i] = max(this.glass[i], much); this.crack.set([x, y, z], i * 3); this.n++; speak('glass', this, x, y, z, much, { pane: i }); }

    // side: how deep the body is pushed in at the wheel; end: how far the crushed nose or tail has reached it
    bend(i, side, end, way) {
      const w = this.wheel[i], h = ramp(side, .05, .35);
      w.camber = max(w.camber, h * .14); w.toe = max(w.toe, h * .10 + min(.1, end * .3)); w.rim = max(w.rim, h);
      if (end > 0) w.back = way * max(abs(w.back), min(.18, end * .6));
      if (side > .22 || end > .25) this.flat(i, .8);
    }
    flat(i, rate) {
      if (this.leak.air[i] >= rate || this.wheel[i].air <= 0) return;
      const s = this.shape; this.leak.air[i] = rate; this.whole = false; speak('burst', this, i & 1 ? s.w : -s.w, .2, i < 2 ? s.fa : s.ra, rate, { wheel: i });
    }

    kerb(i, v, slide = 0) {
      if (!(v > 5) && !(slide > 2)) return;
      const w = this.wheel[i]; this.whole = false; this.n++;
      w.rim = max(w.rim, ramp(v, 5, 15) * .8, slide > 2 ? .06 : 0); w.toe = max(w.toe, ramp(v, 9, 18) * .09); w.camber = max(w.camber, ramp(v, 10, 20) * .06); w.back = max(w.back, ramp(v, 14, 22) * .08);
      if (v > 6.2) this.flat(i, v > 12 ? .9 : .004 + .05 * ramp(v, 6.2, 12));
    }

    step(dt, car) {
      this.time += dt; if (this.whole) return;
      const E = this.engine, L = this.leak, load = car && car.load || 0;
      for (let i = 0; i < 4; i++) { const w = this.wheel[i]; if (L.air[i] > 0 && w.air > 0) { w.air = max(0, w.air - L.air[i] * dt); this.n++; } }
      if (L.water > 0) E.water = max(0, E.water - L.water * dt);
      if (L.oil > 0) E.oil = max(0, E.oil - L.oil * dt);
      if (E.water < .5) E.heat = min(1, E.heat + dt * (.5 - E.water) * (.02 + .06 * load));
      if (E.heat > 0 || E.oil < 1) E.knock = max(E.knock, ramp(E.heat, .5, 1) * .7, (1 - ramp(E.oil, 0, .3)) * .8);
      E.smoke = max(L.water > 0 && E.water > 0 ? min(.7, L.water * 14) : 0, E.heat, E.knock); E.power = 1 - .4 * E.heat - .35 * E.knock; E.dead = E.heat >= 1 && E.oil <= 0;
    }
  }

  // Two bodies share the work, the softer one takes more of it (the force is the same on both sides). How much of it the first has to swallow
  const share = (a, b) => { const k = t => { const s = shape(t); return s.m * s.front[1] ** 2 / s.w; }; return k(b) / (k(a) + k(b)); };

  const api = { PARTS, P, TYPES, STATIONS, shape, make: type => new Wreck(type), share, on: null, loose: [], move() { } };
  return api;
})();
if (typeof window !== 'undefined') window.Damage = Damage;
if (typeof module !== 'undefined') module.exports = Damage;
