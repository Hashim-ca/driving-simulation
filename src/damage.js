// Damage: the state of a broken car, and the laws by which it breaks. No engine, no drawing: runs in node (tests/damage.js).
// Where the numbers come from, and which are judgement: docs/damage.md
//
//   Car frame, metres: origin on the road under the middle of the body, x right, y up, z backwards (the nose is at -z).
//   D = Damage.make(type)     'coupe' is the player's car, the others are Sim.TYPES        D.n grows with every change that can be seen
//   Damage.of(s)              the wreck of a vehicle of sim.js, made when it is first struck (s.dmg)
//   Damage.clash(c)           two vehicles, or one and a wall, meet: shares the work and strikes both. This is what a game calls; see there
//   D.hit(e)                  one blow in the car's frame: { x, y, z, nx, ny, nz (into the body), v (closing speed along n, m/s), energy (J this body has to swallow), slide (m/s along the surface),
//                             sx, sz (the same as a vector: how the thing runs along the body), what (as in car.knocks), half (half width of the thing, m), over (0..1: how much of the bumper's height it meets) }
//   D.rub(e, metres, press)   scraping on for so many metres, leaning on it with press m/s2. Same e, only x y z n what slide are read
//   D.kerb(i, v, slide)       wheel i strikes a kerb or the rim of a hole: v at right angles to the edge
//   D.chin(x, v)              the lip under the nose strikes a kerb, x: on which side (0 both)
//   D.step(dt, car)           slow things: fluids run out, air leaks, a loose part works itself off. car: { speed, load, run, hop: how much the wheels jump, 0..1 }. Nothing to do for a whole car (D.whole)
//   D.mend()                  as new
//
//   D.dents, D.nd             ring of 32 x [x,y,z, nx,ny,nz, radius, depth]: each one pushes the sheet as the ones before it left it (they add up)
//   D.kind                    of each dent: 0 round (a corner, a bumper's end), 1 flat (a wall: everything in front of its plane is pushed back to it), 2 upright (a pole: a groove over the whole height)
//   D.scrapes, D.ns           ring of 32 x [x0,y0,z0, x1,y1,z1, width, how deep: clear coat .2, colour .5, primer .75, metal 1]
//   D.tint, D.dentTint        the colour of what made each scrape and dent, linear r g b, 0 0 0 if not known (e.tint)
//   D.part, D.open, D.strain  of each of PARTS: 0 whole 1 loose or bent 2 hanging 3 gone; how far it gapes, rad; the same without steps, 0..1 (1: off)
//   D.lean                    of each of PARTS: which end hangs lower or gave way first, -1 left .. +1 right
//   D.glass, D.crack          front, rear, left, right: 0..1; where the cracks start, 3 each
//   D.wheel                   [FL, FR, RL, RR] of { air 0..1, rim 0..1, toe rad (+ front edge towards the car's middle), camber rad (+ the top leans out), back m (+ towards the tail), shred 0..1 (1: the rubber is gone, the rim is on the road) }
//   D.engine                  { power, water, oil 1..0, steam 0..1 (from the radiators: D.leak.x z says where), smoke 0..1 (from the engine: too hot, or without oil), knock 0..1, dead, heat 0..1 (1: boils), miss 0..1 (how often it misfires) }      D.leak  { water, oil: share lost a second; air: [4]; x, z: where the water comes out }
//   D.front, D.tail           how deep nose and tail have gone in, m      D.limp  0..1: from a third of a metre in front the frame is askew and the car only limps      D.skew  rad, both front wheels point that much to the left
//   D.drives                  1 fine .. 0 stands for good: for the drivers of sim.js (the player's car always limps on)
//   D.ux, D.uz, Damage.shape(type).at    crush of the outline, station by station: whoever wants the true shape reads that instead of the dents
//   D.eaten, D.sprung, D.spare           where the energy of all hits went, J: into bent metal, into what sprang back, into what the crush could not take (more than 1.6 m)
//   D.fold, D.wait            how much of the last blow is done, 0..1; parts that come off when half of it is     D.free = true: it folds by itself, nobody leads it (car.js does for whatever the player's car touches)
//   D.at                      where the car is and how it moves, for what falls off it: { x, y, z, yaw, vx, vz, w }. clash() keeps it; whoever steps the wreck keeps it up to date too
//   Damage.on(kind, D, e)     'crunch' 'glass' 'scrape' 'burst' 'drop' 'drag' 'spark' 'steam': written by whoever makes sound and dust. e is used again and again: copy what you keep. x y z in the car's frame
//   Damage.room(D, x, z, length, side, want)   how far a torn door may swing before it stands in the vehicle beside it     Damage.within(q, x, z, O): how deep a place lies in a vehicle
//   Damage.loose              what lies on the road: up to 24 of { on, id, part, of, type, p, q, v, w, half: [3], rest, flat }, stepped by Damage.move(dt, world). A slot with on = false is empty; id changes when it is used anew
const Damage = (() => {
  const { abs, max, min, sqrt, hypot, sin, cos, sign, floor, PI } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  const PARTS = ['bumperF', 'bumperR', 'bonnet', 'lid', 'doorL', 'doorR', 'wingFL', 'wingFR', 'wingRL', 'wingRR', 'mirrorL', 'mirrorR',
    'lampFL', 'lampFR', 'lampRL', 'lampRR', 'plateF', 'plateR', 'spoiler', 'exhaust'];
  const P = Object.fromEntries(PARTS.map((n, i) => [n, i]));
  const COUNT = PARTS.length, RING = 32, STATIONS = 96, MOST = 1.6;

  // ---------- the cars. m kg; l, w half length and width; fa, ra axles (z); r tyre radius; low, high: band of the bumper beam over the road; hood, deck, roof: heights at nose, tail, roof.
  // flank: from where to where its side stands in the way of a bumper, if it is no car (.18 to .80): under the floor of a lorry there is nothing.
  // front, side, rear: [b0, b1]: the speed against a flat wall that leaves no mark (m/s), and how much more speed each metre of crush takes (1/s). engine: -1 in the nose, 1 in the tail, 0 electric
  const CAR = { m: 1850, l: 2.35, w: .93, fa: -1.40, ra: 1.40, r: .34, low: .41, high: .56, hood: .78, deck: .95, roof: 1.45, front: [2.2, 24], side: [1.2, 33], rear: [2.2, 21], engine: -1 };
  const TRUCK = { low: .48, high: .72, hood: 1.2, deck: 2.6, roof: 2.9, r: .40, front: [2.4, 32], side: [1.4, 38], rear: [2.4, 32] };
  const TYPES = {
    coupe: { m: 1640, l: 2.28, w: .95, fa: -1.2605, ra: 1.1895, r: .35, low: .36, high: .54, hood: .60, deck: .88, roof: 1.29, front: [2.2, 25], side: [1.2, 36], rear: [2.2, 27], engine: 1 },
    sedan: {}, robotaxi: { m: 2250, l: 2.34, roof: 1.56, engine: 0 }, hatch: { m: 1500, l: 2.11, fa: -1.28, ra: 1.28 },
    suv: { m: 2150, l: 2.33, roof: 1.68, hood: .98, low: .45, high: .62 }, cross: { m: 2100, l: 2.38, roof: 1.62, hood: .92, engine: 0 },
    boxy: { m: 1950, l: 2.27, roof: 1.80, hood: 1.02, low: .46, high: .63 },
    pickup: { m: 2300, l: 2.90, w: 1.0, fa: -1.80, ra: 1.85, r: .40, roof: 1.90, hood: 1.10, deck: 1.05, low: .50, high: .70, front: [2.4, 27], rear: [2.0, 24] },
    van: { m: 2500, l: 2.87, w: .99, fa: -1.85, ra: 1.85, r: .36, roof: 2.45, hood: 1.10, deck: 2.4, low: .48, high: .66, front: [2.2, 29], rear: [1.8, 25] },
    robovan: { m: 2500, l: 2.32, w: 1.0, roof: 2.0, hood: 1.1, deck: 1.9, engine: 0 }, shuttle: { m: 2450, l: 1.81, w: .95, fa: -1.15, ra: 1.15, roof: 2.1, hood: 1.4, deck: 1.4, engine: 0 },
    oldsedan: { m: 1420, front: [1.9, 21], side: [.9, 29], rear: [1.8, 18] }, oldhatch: { m: 1180, l: 2.03, w: .88, fa: -1.25, ra: 1.22, front: [1.9, 22], side: [.9, 29], rear: [1.8, 19] },
    oldsuv: { m: 1540, l: 2.21, w: .92, roof: 1.70, hood: .98, low: .46, high: .62, front: [1.9, 23] }, oldpickup: { m: 1450, l: 2.49, w: .88, roof: 1.65, hood: .98, deck: .95, low: .48, high: .64 },
    oldvan: { m: 2150, l: 2.70, w: 1.02, roof: 2.0, hood: 1.05, deck: 1.9, low: .47, high: .64 }, oldestate: { m: 1380, l: 2.40, w: .88, front: [1.8, 20], side: [.9, 28], rear: [1.8, 18] },
    bus: { ...TRUCK, m: 13500, l: 6.1, w: 1.3, fa: -3.90, ra: 3.30, r: .48, high: .85, roof: 3.2, engine: 1, flank: [.35, .90] }, coach: { ...TRUCK, m: 15500, l: 6.3, w: 1.28, fa: -4.43, ra: 2.37, r: .52, high: .85, roof: 3.5, engine: 1, flank: [.35, .90] },
    stepvan: { ...TRUCK, m: 5200, l: 3.52, w: 1.06, cab: 1.06, fa: -2.3, ra: 2.0 }, foodtruck: { ...TRUCK, m: 6200, l: 3.52, w: 1.08, cab: 1.06, fa: -2.3, ra: 2.0 },
    boxtruck: { ...TRUCK, m: 7000, l: 3.92, w: 1.15, cab: 1.04, fa: -2.7, ra: 2.1, r: .44, roof: 3.4, flank: [.95, 1.35] }, garbage: { ...TRUCK, m: 15000, l: 4.7, w: 1.23, cab: 1.165, fa: -3.0, ra: 2.4, r: .52, low: .55, high: .90, roof: 3.5, flank: [.90, 1.35] },
    cart: { m: 480, l: 1.49, w: .66, fa: -.85, ra: .85, r: .23, low: .28, high: .45, hood: .75, deck: .85, roof: 1.85, front: [1.2, 20], side: [.8, 24], rear: [1.2, 20], engine: 0 },
  };
  const shapes = {};

  // The outline seen from above: a box with rounded corners, cut into stations of seven numbers: place x z, the way into the body x z, width, and what it takes
  // to push it in: per metre of width A + B * crush newtons. Past lim comes what does not fold (bulkhead, floor, engine): there the force climbs steeply
  function shape(type) {
    if (shapes[type]) return shapes[type];
    const b = { ...CAR, ...(TYPES[type] || {}) }, R = min(.42, b.w * .45), a = b.w - R, c = b.l - R;
    const at = new Float64Array(STATIONS * 7), lim = new Float64Array(STATIONS), bend = PI * R / 2;
    const legs = [a, bend, 2 * c, bend, 2 * a, bend, 2 * c, bend, a], ds = (4 * a + 4 * c + 4 * bend) / STATIONS; // from the middle of the nose round the right side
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
      lim[i] = min(.34 * b.l, .8) * e + .36 * (1 - e);
    }
    const gapF = max(.12, b.l - abs(b.fa) - b.r - .17), gapR = max(.12, b.l - b.ra - b.r - .17); // how deep nose and tail may go before they reach the wheels
    return shapes[type] = { ...b, type, at, lim, R, gapF, gapR };
  }

  // What touches: half its width, how its edge is rounded, how steeply the sheet beside it is dragged along (metres of depth lost per metre beside it), kind of dent,
  // and which share of the work the car has to do (a shop window breaks before the bumper does)
  const TOOL = {
    wall: [9, 0, 2.2, 1, 1], glass: [9, 0, 2.2, 1, .35], train: [9, 0, 2.2, 1, 1], rail: [9, 0, 2.2, 1, .8], edge: [9, 0, 2, 1, 0], pole: [.12, .10, 1.35, 2, 1], tree: [.20, .16, 1.35, 2, .95],
    car: [.80, .25, 1.6, 0, 1], van: [.88, .20, 1.6, 0, 1], truck: [1.1, .10, 1.8, 1, 1], kerb: [.3, .1, 2, 0, 1],
  };
  const SILL = 1.8; // judged by posts into doors at 20 mph: 28 to 40 cm in four reports (docs/damage.md)
  const SCRATCH = { wall: 1, glass: .5, train: .8, pole: 1, tree: .75, rail: 1, car: .6, van: .6, truck: .85, edge: 0, kerb: 1 };
  const VAN = /^(van|robovan|shuttle|cart|oldvan)$/, HEAVY = /^(bus|coach|boxtruck|garbage|stepvan|foodtruck)$/;
  const word = t => HEAVY.test(t) ? 'truck' : VAN.test(t) ? 'van' : 'car';

  const say = { what: '', part: -1, wheel: -1, pane: -1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, v: 0, energy: 0, slide: 0, much: 0 };
  function speak(kind, D, x, y, z, much, more) {
    if (!api.on) return;
    say.what = ''; say.part = say.wheel = say.pane = -1; say.nx = say.ny = say.nz = say.v = say.energy = say.slide = 0;
    if (more) Object.assign(say, more);
    say.x = x; say.y = y; say.z = z; say.much = much; api.on(kind, D, say);
  }

  // Where a station of the outline, as it is now, lies on the way in, against the face of the thing. Close beside the thing the beam and the folds take the sheet along, further out it stays behind
  const T = { nx: 0, nz: 1, half: 9, round: 0, slope: 2, soft: 1 };
  function face(D, i, at, e) {
    const o = i * 7, x = at[o] + D.ux[i] - e.x, z = at[o + 1] + D.uz[i] - e.z, q = x * T.nx + z * T.nz;
    if (T.half > 5) return q;
    const t = abs(-x * T.nz + z * T.nx), r = T.round, over = t - T.half, lip = over > -r ? r - sqrt(max(0, r * r - min(r, over + r) ** 2)) : 0;
    return q + lip + (over > 0 ? T.slope * over * over / (over + .22) : 0);
  }
  const fold = (A, B, lim, d) => { const o = max(0, d - lim); return A * d + B * d * d / 2 + 8 * (A + B * lim) * o * o * o; }; // work to push one metre of width in by d
  const fresh = () => ({ power: 1, water: 1, oil: 1, smoke: 0, steam: 0, knock: 0, dead: false, heat: 0, miss: 0 }), NEW = fresh();
  let made = 0;

  class Wreck {
    constructor(type) {
      this.type = type; this.shape = shape(type); this.id = made++;
      this.dents = new Float32Array(RING * 8); this.kind = new Uint8Array(RING); this.scrapes = new Float32Array(RING * 8); this.tint = new Float32Array(RING * 3); this.dentTint = new Float32Array(RING * 3);
      this.part = new Uint8Array(COUNT); this.open = new Float32Array(COUNT); this.strain = new Float32Array(COUNT); this.lean = new Float32Array(COUNT);
      this.glass = new Float32Array(4); this.crack = new Float32Array(12); this.wheel = [0, 1, 2, 3].map(() => ({}));
      this.engine = fresh(); this.leak = { water: 0, oil: 0, air: new Float32Array(4), x: 0, z: 0 };
      this.ux = new Float32Array(STATIONS); this.uz = new Float32Array(STATIONS); this.ex = new Float32Array(STATIONS); this.ez = new Float32Array(STATIONS); this.seen = new Float32Array(4); // seen: how deep at each wheel has been reckoned in already
      this.at = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0, set: false, wall: false, wx: 0, wz: 0, nx: 0, nz: 0, ux: 0, uz: 0 }; this.wait = []; this.n = -1; this.mend();
    }

    mend() {
      this.n++; this.nd = this.ns = 0; this.eaten = this.sprung = this.spare = 0; this.whole = true; this.time = 0; this.rubbed = this.told = this.struck = -9; this.used = this.cx = this.cz = this.span = this.hurt = this.torn = this.front = this.tail = this.limp = this.skew = 0; this.soft = this.bent = this.free = this.late = false; this.fold = 1; this.wait.length = 0; this.at.wall = false;
      for (const a of [this.dents, this.kind, this.scrapes, this.tint, this.dentTint, this.part, this.open, this.strain, this.lean, this.glass, this.crack, this.ux, this.uz, this.ex, this.ez, this.seen, this.leak.air]) a.fill(0);
      for (const w of this.wheel) { w.air = 1; w.rim = w.toe = w.camber = w.back = w.shred = w.cut = 0; }
      Object.assign(this.engine, NEW); this.leak.water = this.leak.oil = this.leak.x = this.leak.z = 0;
    }

    // how deep the outline is pushed in within r metres of a place on it: in full within half of r, then fading
    depth(x, z, r = .3) {
      const { at } = this.shape, { ux, uz } = this; let d = 0;
      for (let i = 0, o = 0; i < STATIONS; i++, o += 7) {
        const a = at[o] - x, b = at[o + 1] - z, q = a * a + b * b; if (q >= r * r) continue;
        d = max(d, hypot(ux[i], uz[i]) * min(1, 2 - 2 * sqrt(q) / r));
      }
      return d;
    }

    // The outline as others touch it. A blow bends ux, uz at once, but the car needs its way and its time to fold: ex, ez follow while it moves in (give), so that a crushed nose ends up against the wall
    // and a pole stands in its own groove. recess: how far the outline is pushed in at the place nearest to x, z     left: how much of that is still to come, along n
    recess(x, z, O) { return this.along(x, z, this.ex, this.ez, O); }
    left(x, z, nx, nz) { const a = this.along(x, z, this.ux, this.uz, V1), b = this.along(x, z, this.ex, this.ez, V2); return max(0, (a[0] - b[0]) * nx + (a[1] - b[1]) * nz); }
    along(x, z, X, Z, O) { // between two stations, so that nothing jerks
      const { at } = this.shape, j = nearest(at, x, z), a = j * 7, tx = -at[a + 3], tz = at[a + 2], t = ((x - at[a]) * tx + (z - at[a + 1]) * tz) / at[a + 4], k = t > 0 ? (j + 1) % STATIONS : (j + STATIONS - 1) % STATIONS, f = min(.5, abs(t));
      O[0] = X[j] * (1 - f) + X[k] * f; O[1] = Z[j] * (1 - f) + Z[k] * f; return O;
    }
    // parts that a blow tears off let go when half of it is done, with the speed the car then has
    give(f) { if (!this.soft) return; this.fold += (1 - this.fold) * f; const { ux, uz, ex, ez } = this; for (let i = 0; i < STATIONS; i++) { ex[i] += (ux[i] - ex[i]) * f; ez[i] += (uz[i] - ez[i]) * f; } if (f >= 1) this.soft = false; if (this.wait.length && (this.fold > .5 || !this.soft)) this.release(); }
    release() { for (const i of this.wait) { this.part[i] = 3; const p = this.place(i); speak('drop', this, p[0], p[1], p[2], 1, { part: i }); lose(this, i, p); } this.wait.length = 0; this.at.wall = false; this.n++; }

    get drives() {
      const E = this.engine; let k = E.dead ? 0 : E.power;
      for (const w of this.wheel) k *= (1 - .35 * (1 - w.air)) * (1 - 2.5 * max(0, abs(w.back) - .08)) * (1 - 2 * max(0, abs(w.toe) - .10));
      return clamp(k, 0, 1);
    }

    hit(e) {
      const s = this.shape, { at } = s, l = hypot(e.nx, e.nz);
      if (!(l > .01) || !(e.energy >= 0) || !(e.v > 0) || !isFinite(e.energy + e.v + e.x + e.z + l)) return 0;
      const tool = TOOL[e.what] || TOOL.car, y = e.y > 0 && e.y < 4 ? e.y : .5;
      T.nx = e.nx / l; T.nz = e.nz / l; T.half = e.half > 0 ? e.half : tool[0]; T.round = min(tool[1], T.half); T.slope = tool[2];
      const narrow = T.half < .3, kind = narrow && tool[3] === 1 ? 2 : tool[3]; if (narrow) T.slope = TOOL.pole[2];
      // where bumper meets bumper the beam holds; above and below it there is only sheet metal
      T.soft = .5 + .5 * (e.over === undefined ? kind || T.half > 5 ? 1 : 1 - ramp(y, s.high, s.high + .35) : clamp(e.over, 0, 1));
      if (narrow && kind === 2) T.soft *= 1 + SILL * T.nx * T.nx; // a post reaches from the road to the roof: in a flank it does not meet the door alone but sill, roof rail and floor, which a bumper passes over or under
      let q0 = 1e9;
      for (let i = 0; i < STATIONS; i++) if (at[i * 7 + 2] * T.nx + at[i * 7 + 3] * T.nz > .08) q0 = min(q0, face(this, i, at, e));
      if (q0 > 1e8) return 0;
      // first the car only gives and springs back: all that is touched within ten centimetres, but never less than the length of beam that a single post bends
      let wide = 0, spring = 0, least = 0;
      for (let i = 0; i < STATIONS; i++) {
        const o = i * 7, c = at[o + 2] * T.nx + at[o + 3] * T.nz, near = c > .08 ? 1 - (face(this, i, at, e) - q0) / .10 : 0; if (near <= 0) continue;
        const k = at[o + 4] * c * near; wide += k; spring += k * at[o + 5] * at[o + 5] / (2 * at[o + 6]) * T.soft; least += k * (.35 + 1.0 * at[o + 3] * at[o + 3]);
      }
      spring *= max(1, least / wide / wide);
      // then the thing is pushed in along n until the energy is used up
      const more = e.energy - spring, soft = .35 * spring, work = clamp((sqrt(more * more + soft * soft) + more - (hypot(spring, soft) - spring)) / 2, 0, e.energy); let deep = 0; // without a corner where the one ends and the other begins
      if (work > 0) {
        let a = 0, b = MOST;
        if (this.press(b, q0, e, false) < work) a = b;
        else for (let k = 0; k < 22; k++) { const m = (a + b) / 2; if (this.press(m, q0, e, false) < work) a = m; else b = m; }
        deep = a;
      }
      this.press(deep, q0, e, true); this.eaten += this.used; this.sprung += e.energy - work; this.spare += max(0, work - this.used);
      this.whole = false; this.n++; this.hurt = max(this.hurt, e.v);
      this.soft = this.bent = true; this.free = false; this.fold = 0; this.struck = this.time;
      if (deep > .004) this.dent(this.cx, y, this.cz, T.nx, T.nz, kind, max(.08, this.span), deep, e.tint);
      // the mark: as wide as what touched, as long as the thing ran along the body in the tenth of a second of a blow; a glancing one lasts longer. It stays on the skin
      const sx = e.sx || 0, sz = e.sz || 0, u = hypot(sx, sz), k = u > .3 ? min(2.4, u * (.07 + .13 * ramp(u / e.v, 1, 3))) / u : 0, end = this.onto(e.x + sx * k, e.z + sz * k), x1 = end[0], z1 = end[1], from = this.onto(e.x, e.z), hard = (SCRATCH[e.what] ?? .6) * (.25 + .75 * min(1, e.energy / (spring + 1)));
      this.scratch(from[0], y, from[1], k ? x1 : from[0], y, k ? z1 : from[1], clamp(k ? .10 + .1 * deep : wide, .05, 1.2), hard, e.tint);
      this.late = this.at.set; this.breaks(e, y, deep); this.late = false;
      speak('crunch', this, e.x, y, e.z, deep, { what: e.what, nx: T.nx, nz: T.nz, v: e.v, energy: e.energy, slide: e.slide || 0 });
      return deep;
    }

    onto(x, z) { // the nearest place on the skin
      const { at } = this.shape, a = nearest(at, x, z) * 7, tx = -at[a + 3], tz = at[a + 2], t = clamp((x - at[a]) * tx + (z - at[a + 1]) * tz, -at[a + 4] / 2, at[a + 4] / 2); V1[0] = at[a] + tx * t; V1[1] = at[a + 1] + tz * t; return V1;
    }

    // Push the thing in by so many metres: what that takes, in joules. With keep the outline stays that way
    press(deep, q0, e, keep) {
      const { at, lim } = this.shape, { ux, uz } = this; let sum = 0, cx = 0, cz = 0, cw = 0, lo = 1e9, hi = -1e9;
      for (let i = 0; i < STATIONS; i++) {
        const o = i * 7, c = at[o + 2] * T.nx + at[o + 3] * T.nz; if (c < .08) continue;
        const d = q0 + deep - face(this, i, at, e); if (d <= 0) continue;
        const was = hypot(ux[i], uz[i]), x = ux[i] + T.nx * d, z = uz[i] + T.nz * d, now = hypot(x, z), A = at[o + 5], B = at[o + 6];
        if (now > was) sum += at[o + 4] * c * T.soft * (fold(A, B, lim[i], now) - fold(A, B, lim[i], was));
        if (!keep) continue;
        ux[i] = x; uz[i] = z; const k = d * at[o + 4], t = -at[o] * T.nz + at[o + 1] * T.nx; cx += at[o] * k; cz += at[o + 1] * k; cw += k;
        if (d > deep * .3) { lo = min(lo, t); hi = max(hi, t); }
      }
      if (keep) { this.used = sum; this.cx = cw ? cx / cw : e.x; this.cz = cw ? cz / cw : e.z; this.span = hi > lo ? (hi - lo) / 2 + .05 : .08; }
      return sum;
    }

    dent(x, y, z, nx, nz, kind, r, d, tint) {
      const o = max(0, this.nd - 1) % RING * 8, D = this.dents;
      if (this.nd && this.kind[o / 8] === kind && hypot(D[o] - x, D[o + 2] - z) < .15 && D[o + 3] * nx + D[o + 5] * nz > .97 && abs(D[o + 1] - y) < .1 && abs(D[o + 6] - r) < .15) { D[o + 7] += d; return; } // the same again: deeper
      const k = this.nd++ % RING; this.kind[k] = kind; D.set([x, y, z, nx, 0, nz, r, d], k * 8); dye(this.dentTint, k, tint);
    }
    scratch(x0, y0, z0, x1, y1, z1, width, deep, tint) { const k = this.ns++ % RING; this.scrapes.set([x0, y0, z0, x1, y1, z1, width, clamp(deep, 0, 1)], k * 8); dye(this.tint, k, tint); }

    // Scraping along something: the last scrape grows as long as it goes on in one line. press: how hard the car leans on it, m/s2
    rub(e, metres, press) {
      if (!(metres > 0) || !(press > 0) || !isFinite(metres + press + e.x + e.z + e.nx + e.nz)) return;
      const [x, z] = this.onto(e.x, e.z), y = e.y > 0 && e.y < 4 ? e.y : .5, s = this.shape, S = this.scrapes, o = max(0, this.ns - 1) % RING * 8, hard = SCRATCH[e.what] ?? .6, deep = hard * clamp(press / 3, .15, 1);
      const slide = e.slide || 0, L = hypot(e.nx, e.nz) || 1; this.whole = false;
      if (this.ns && this.time - this.rubbed < .25 && hypot(S[o + 3] - x, S[o + 5] - z) < .6) {
        if (hypot(S[o] - x, S[o + 2] - z) > hypot(S[o] - S[o + 3], S[o + 2] - S[o + 5])) { S[o + 3] = x; S[o + 4] = y; S[o + 5] = z; }
        S[o + 7] = max(S[o + 7], deep);
      } else { this.scratch(x, y, z, x, y, z, .06 + .05 * min(3, press), deep, e.tint); this.n++; }
      this.rubbed = this.time;
      const m = metres * min(1, press / 4) * hard, k = x < 0 ? 0 : 1, flank = abs(e.nx) / L;
      if (flank > .5) {
        // the mirror stands out ten centimetres: it folds at a touch, loses its glass, and at speed it is gone. A car that only grazes with its corner does not reach it
        const near = max(ramp(flank, .985, .998), 1 - ramp(abs(z + s.l * .3), .25, .35)), mir = P.mirrorL + k;
        this.strained(mir, min(this.strain[mir] + m * .4, (.2 + .85 * ramp(slide, 2, 13)) * near));
        if (abs(z) < 1) this.wear(P.doorL + k, m * .008);
        this.wear((z < 0 ? P.wingFL : P.wingRL) + k, m * .006); this.shallow(x, z, e.nx / L, e.nz / L, y, press, e.tint);
      }
      if (abs(z) > s.l * .75) { const i = z < 0 ? P.bumperF : P.bumperR; this.lean[i] = x < 0 ? -1 : 1; this.wear(i, m * .02); }
      if (this.time - this.told <= .1) return;
      this.told = this.time; this.n++; speak('scrape', this, x, y, z, press, { what: e.what, nx: e.nx, nz: e.nz, slide });
      if (slide > 5 && deep > .85) speak('spark', this, x, y, z, slide * press, { what: e.what, slide });
    }
    // a mirror stands out ten centimetres and is struck where the body goes free. k: 0 left, 1 right; v: how fast it is passed
    mirror(k, v, what = 'car') {
      if (!(v > .3) || this.part[P.mirrorL + k] === 3) return; this.whole = false;
      this.strained(P.mirrorL + k, .22 + .85 * ramp(v, 2, 12)); const s = this.shape; speak('crunch', this, k ? s.w : -s.w, 1, -s.l * .3, .02, { what, part: P.mirrorL + k, v });
    }
    // leaning hard on a door while sliding pushes a long shallow dent into it: the force over a hand's width against what the sheet bears
    shallow(x, z, nx, nz, y, press, tint) {
      const s = this.shape, { at } = s, j = nearest(at, x, z), o = j * 7, d = min(.025, (s.m * press / .4 - at[o + 5]) / at[o + 6]) - hypot(this.ux[j], this.uz[j]);
      if (d < .006) return;
      this.ux[j] += nx * d; this.uz[j] += nz * d; this.dent(at[o], y, at[o + 1], nx, nz, 0, .28, d, tint);
    }

    wear(i, much) { this.strained(i, this.strain[i] + much); }
    strained(i, v) {
      if (!(v > this.strain[i]) || this.wait.includes(i)) return; // what waits to fall is as good as gone
      this.strain[i] = min(1, v); this.open[i] = ramp(v, .2, 1) * .6; this.whole = false;
      const now = v >= 1 ? 3 : v >= .6 ? 2 : v >= .2 ? 1 : 0; if (now <= this.part[i]) return;
      if (now > 1 && abs(this.lean[i]) < .3) this.lean[i] = this.id & 1 ? .5 : -.5; // pushed in evenly, yet one row of clips goes first
      if (now === 3 && this.late) { this.part[i] = max(this.part[i], 2); this.n++; if (!this.wait.includes(i)) this.wait.push(i); return; }
      this.part[i] = now; this.n++; if (now < 3) return;
      const p = this.place(i); speak('drop', this, p[0], p[1], p[2], 1, { part: i }); if (this.at.set) lose(this, i, p);
    }

    place(i) { // where a part sits: the middle of the box that falls off
      const s = this.shape, n = PARTS[i], x = /L$/.test(n) ? -1 : 1;
      if (/^bumper/.test(n)) return [0, .43, n === 'bumperF' ? -s.l : s.l];
      if (/^plate/.test(n)) return [0, .43, n === 'plateF' ? -s.l - .04 : s.l + .04];
      if (/^lamp/.test(n)) return [x * s.w * .72, .65, n[4] === 'F' ? -s.l : s.l];
      if (/^wing/.test(n)) return [x * s.w, .65, n[4] === 'F' ? s.fa : s.ra];
      return {
        bonnet: [0, s.hood + .1, -s.l * .7], lid: [0, s.deck, s.l * .75], doorL: [-s.w, .6, 0], doorR: [s.w, .6, 0], mirrorL: [-s.w, 1, -s.l * .3], mirrorR: [s.w, 1, -s.l * .3],
        spoiler: [0, s.deck + .05, s.l * .95], exhaust: [.3, .3, s.l],
      }[n];
    }

    // What gives way: every part by how deep the outline is pushed in where it is held. Strain .2 loose, .6 hanging, 1 off
    breaks(e, y, deep) {
      const s = this.shape, { l, w } = s, d = (x, z, r) => this.depth(x, z, r), up = (i, v) => this.strained(i, v), G = this.glass, C = this.crack;
      const f = [d(-w * .72, -l, .45), d(0, -l, .45), d(w * .72, -l, .45)], b = [d(-w * .72, l, .45), d(0, l, .45), d(w * .72, l, .45)], F = max(f[0], f[1], f[2]), B = max(b[0], b[1], b[2]);
      // a bumper cover: 3 cm loosens it, at 20 one side has left its clips, at 50 it lies on the road. Struck at one end it tears off sooner
      for (const [i, h, m] of [[P.bumperF, f, F], [P.bumperR, b, B]]) {
        const one = m > .001 ? (h[2] - h[0]) / m : 0; if (m > .03) this.lean[i] = clamp(this.lean[i] * .5 + one, -1, 1);
        up(i, sqrt(m / .49) * m / (m + .008) * (1 + .22 * abs(one) * ramp(m, .03, .15)));
      }
      up(P.plateF, f[1] / .28); up(P.plateR, b[1] / .28);
      up(P.lampFL, f[0] / .21); up(P.lampFR, f[2] / .21); up(P.lampRL, b[0] / .22); up(P.lampRR, b[2] / .22);
      up(P.bonnet, min(.95, F / .62)); up(P.lid, min(.95, B / .62)); up(P.spoiler, B / .7); up(P.exhaust, b[1] / .5);
      for (const k of [0, 1]) {
        const x = k ? w : -w, side = d(x, 0, 1), arch = [d(x, s.fa, .5), d(x, s.ra, .5)];
        up(P.doorL + k, min(.95, side / .45 + .35 * ramp(F, .6, 1))); up(P.mirrorL + k, d(x, -l * .3, .5) / .15);
        up(P.wingFL + k, min(.95, max(arch[0], f[k * 2] * .6) / .5)); up(P.wingRL + k, min(.95, max(arch[1], b[k * 2] * .6) / .5));
        if (side > .13 && !G[2 + k]) this.shatter(2 + k, 1, x, 1, 0); // tempered: whole, or crumbs
        this.bend(k, arch[0], f[k * 2] - s.gapF, 1, e.z - s.fa); this.bend(2 + k, arch[1], b[k * 2] - s.gapR, -1, e.z - s.ra);
      }
      // the windscreen is glued in and carries the frame: it cracks when the frame bends, or when something high reaches it. It never falls out
      const wind = clamp(ramp(F, .42, .9) + (T.nz > .5 && y > s.hood ? deep * 2 : 0), 0, 1);
      if (wind > G[0] + .001) this.shatter(0, wind, G[0] ? C[0] : clamp(this.cx, -w, w) * .7, s.hood + .3, -l * .35);
      if (B > (s.engine > 0 ? .42 : .34) && !G[1]) this.shatter(1, 1, 0, (s.deck + s.roof) / 2, l * .55);
      this.machine(e, y, f, b, F, B);
    }
    // The coupe carries its radiators in the front corners and the engine behind the rear axle; the others have both in the nose. An electric car opens the switch of its battery
    machine(e, y, f, b, F, B) {
      const s = this.shape, L = this.leak, E = this.engine, lost = L.water + L.oil; this.front = max(this.front, F); this.tail = max(this.tail, B);
      { const k = ramp(F, .32, .72), g = k - this.limp; if (g > 0) { // the front frame stands askew: both wheels point to one side, by three degrees at most
        this.skew = (abs(this.lean[P.bumperF]) > .02 ? sign(this.lean[P.bumperF]) : this.id & 1 ? 1 : -1) * k * .05; this.limp = k;
      } }
      if (s.engine > 0) {
        L.water = max(L.water, ramp(max(f[0], f[2]), .18, .5) * .03); L.oil = max(L.oil, ramp(B, .30, .6) * .04);
        E.miss = max(E.miss, ramp(B, .34, .7) * .6); this.torn = max(this.torn, ramp(B, .4, .9) * .5);
      } else if (s.engine < 0) {
        L.water = max(L.water, ramp(F, .2, .5) * .03); L.oil = max(L.oil, ramp(f[1], .45, .8) * .03);
        E.miss = max(E.miss, ramp(F, .45, .8) * .6); this.torn = max(this.torn, ramp(F, .5, .9) * .6);
      } else if (F > .5 || B > .5 || max(this.depth(-s.w, 0, 1), this.depth(s.w, 0, 1)) > .32) E.dead = true;
      if (L.water <= 0 || L.water + L.oil <= lost) return;
      L.z = s.engine > 0 && b[1] > max(f[0], f[2]) ? s.l * .9 : -s.l * .9; L.x = s.engine > 0 && L.z < 0 && abs(f[2] - f[0]) > .05 ? (f[2] > f[0] ? .62 : -.62) : 0;
      speak('steam', this, L.x, .4, L.z, L.water * 30);
    }
    shatter(i, much, x, y, z) { this.glass[i] = max(this.glass[i], much); this.crack.set([x, y, z], i * 3); this.n++; speak('glass', this, x, y, z, much, { pane: i }); }

    // side: how deep the body is pushed in at the wheel; end: how far the crushed nose or tail has gone past where the wheel begins; off: how far behind the hub it was struck
    bend(i, side, end, way, off) {
      const w = this.wheel[i], h = ramp(side, .03, .32), g = h - this.seen[i];
      if (g > 0) { // the body comes in over the wheel and takes its top along; struck ahead of the hub the front edge goes in, behind it out
        this.seen[i] = h; w.camber = clamp(w.camber - g * .12, -.2, .2); w.toe = clamp(w.toe - clamp(off / .35, -1, 1) * g * .11, -.2, .2); w.rim = max(w.rim, h * .9);
      }
      const m = min(.28, max(0, end) * .55), a = m - way * w.back;
      if (a > 0 && m > 0) { w.back = way * m; w.toe = clamp(w.toe - a * .5, -.2, .2); } // pushed towards the cabin it turns its front edge out
      if (side > .24 || end > .28) this.flat(i, .8);
      else if (end > 0 || side > .12) w.cut = max(w.cut, .01); // torn sheet stands at the tyre and saws at it, metre by metre
    }
    flat(i, rate) {
      if (this.leak.air[i] >= rate || this.wheel[i].air <= 0) return;
      const s = this.shape; this.leak.air[i] = rate; this.whole = false;
      speak('burst', this, i & 1 ? s.w : -s.w, .2, i < 2 ? s.fa : s.ra, rate, { wheel: i });
    }

    // the lip under the nose strikes a kerb at v m/s, x: which side of it. It scrapes at a walk, at 15 mph the lip cracks, at 25 the cover is torn along the bottom and hangs on one side; a kerb alone never takes it off
    chin(x, v) {
      if (!(v > .8) || !isFinite(x + v)) return; const s = this.shape, w = s.w * .7, a = x < 0 ? -w : x > 0 ? .1 : -w, b = x > 0 ? w : x < 0 ? -.1 : w; this.whole = false; this.n++;
      this.scratch(a, .13, -s.l, b, .13, -s.l, .05, .45 + .5 * ramp(v, 1, 5)); if (x) this.lean[P.bumperF] = x < 0 ? -1 : 1;
      this.strained(P.bumperF, .18 * ramp(v, 1, 3) + .30 * ramp(v, 3.5, 6.5) + .24 * ramp(v, 8, 12)); speak(v > 3.5 ? 'crunch' : 'scrape', this, x, .13, -s.l, min(.05, v * .006), { what: 'kerb', nz: 1, v, part: P.bumperF });
    }
    kerb(i, v, slide = 0) {
      if (!(v > 4) && !(slide > 2) || !isFinite(v + slide)) return;
      const w = this.wheel[i], bent = ramp(v, 8, 18) * .12; this.whole = false; this.n++;
      w.rim = max(w.rim, ramp(v, 4, 14) * .8, slide > 2 ? .05 : 0); w.toe = min(w.toe, -bent); w.camber = max(w.camber, ramp(v, 9, 20) * .08); // pushed back at the foot: toe out, and the foot goes in under the car
      if (i < 2 || w.back <= 0) w.back = max(w.back, ramp(v, 14, 24) * .10);
        if (v > 6) this.flat(i, v > 11.5 ? .9 : .003 + .04 * ramp(v, 6, 11.5)); // slower, the tyre swallows the edge; then the rim pinches its side; in the end it bursts at once
    }

    step(dt, car) {
      this.time += dt; if (this.whole || !(dt > 0)) return;
      const E = this.engine, L = this.leak, load = car && car.load || 0, sp = abs(car && car.speed || 0), hop = car && car.hop || 0, s = this.shape;
      if (this.soft && (this.free || this.time - this.struck > .2)) this.give(min(1, dt / .045)); // nobody leads it (free): it folds by itself, half of it within three hundredths of a second
      this.tyres(dt, sp);
      if (L.water > 0) E.water = max(0, E.water - L.water * dt);
      if (L.oil > 0) E.oil = max(0, E.oil - L.oil * dt);
      // without water the engine boils within a minute or two of driving, sooner under load; with the foot off it cools a little. Without oil the bearings go
      const dry = 1 - ramp(E.water, 0, .5), thin = 1 - ramp(E.oil, 0, .3);
      if (dry > 0 || E.heat > 0) E.heat = clamp(E.heat + dt * (dry * (.004 + .012 * load) - (load < .05 ? .003 : 0)), 0, 1);
      if (thin > 0 || E.heat > .8) E.knock = min(1, E.knock + dt * (thin * (.006 + .022 * load) + max(0, E.heat - .8) * .06));
      if (E.knock >= 1 && s.engine) E.dead = true;
      E.miss = max(E.miss, ramp(E.heat, .6, 1) * .5, E.knock * .5);
      E.steam = L.water > 0 && E.water > 0 ? min(1, L.water * 33) : 0; E.smoke = max(ramp(E.heat, .3, 1), E.knock * .8);
      E.power = E.dead ? 0 : (1 - .45 * E.heat) * (1 - .4 * E.knock) * (1 - this.torn);
      if (sp > 2) this.shaken(dt, sp, hop);
    }
    tyres(dt, sp) {
      const L = this.leak, s = this.shape;
      for (let i = 0; i < 4; i++) {
        const w = this.wheel[i], r = L.air[i], x = i & 1 ? s.w : -s.w, z = i < 2 ? s.fa : s.ra;
        if (w.cut > 0 && w.air > 0 && sp > 1) { w.cut += sp * dt / 250; if (w.cut > 1) { w.cut = 0; this.flat(i, .5); } } // some 250 m
        if (r > 0 && w.air > 0) { const q = Math.ceil(w.air * 50); w.air -= r * (.2 + .8 * w.air) * dt; if (w.air < .002) w.air = 0; if (Math.ceil(w.air * 50) !== q) this.n++; }
        if (w.air < .12 && sp > .5 && w.shred < 1) { // run flat, the side walls crack and the tread comes off within half a kilometre
          const q = floor(w.shred * 20); w.shred = min(1, w.shred + dt * sp * (.6 + sp / 20) / 700);
          if (floor(w.shred * 20) !== q) { this.n++; speak('burst', this, x, .1, z, .05, { wheel: i, slide: sp }); }
        }
        if (w.shred >= 1 && sp > 3 && this.time - this.told > .08) { this.told = this.time; speak('spark', this, x * .85, .02, z, sp, { wheel: i, slide: sp }); }
      }
    }
    // what hangs is shaken and dragged until it lets go: a bumper lasts half a minute at town speed, less on a bad road
    shaken(dt, sp, hop) {
      const s = this.shape;
      for (let i = 0; i < COUNT; i++) {
        if (this.part[i] !== 2 || i >= P.doorL && i <= P.wingRR || i === P.bonnet || i === P.lid) continue;
        const was = floor(this.strain[i] * 25); this.strained(i, this.strain[i] + dt * (.0012 * sp + .25 * hop)); if (floor(this.strain[i] * 25) !== was) this.n++;
        if (i !== P.bumperF && i !== P.bumperR && i !== P.exhaust || this.part[i] !== 2 || this.time - this.told <= .12) continue;
        const p = this.place(i), x = i === P.exhaust ? p[0] : s.w * .8 * this.lean[i]; this.told = this.time;
        speak('drag', this, x, .02, p[2], sp, { part: i, slide: sp }); if (sp > 6 && i === P.exhaust) speak('spark', this, x, .02, p[2], sp, { part: i, slide: sp });
      }
    }
  }
  const V1 = [0, 0], V2 = [0, 0], dye = (A, k, t) => { A[k * 3] = t ? t[0] : 0; A[k * 3 + 1] = t ? t[1] : 0; A[k * 3 + 2] = t ? t[2] : 0; };
  const nearest = (at, x, z) => { let j = 0, b = 1e9; for (let i = 0; i < STATIONS; i++) { const q = (at[i * 7] - x) ** 2 + (at[i * 7 + 1] - z) ** 2; if (q < b) { b = q; j = i; } } return j; };

  // ---------- two bodies meet
  // clash({ a, b, A, B, x, z, nx, nz, v, energy, sx, sz, what, lo, hi })
  //   a, b     wrecks; b null for whatever does not break     A, B     where they are and how they move just before: { x, y, z, yaw, vx, vz, w, tint: [r, g, b] of the paint }
  //   x, z     the contact, world     nx, nz   unit normal from b to a     v   closing speed     sx, sz   how fast b slides along a (world, m/s)
  //   energy   J that the blow turns into something else than motion: 1/2 m v2 (1 - e2), m being both masses together (reduced)
  //   what     what b is, if it is no vehicle: 'wall' 'pole' ...     lo, hi   how far that reaches to both sides of the contact, m
  // The force is the same on both sides, so the softer one takes more of the work: in proportion to 1 / stiffness. Returns how much of it a took
  const ev = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, v: 0, energy: 0, slide: 0, sx: 0, sz: 0, what: '', half: 0, over: 1, along: 0, tint: null };
  const O1 = [0, 0], O2 = [0, 0], LIE = { y: .5, over: 1, qa: 1, qb: 1 };
  function reach(s, X, x, z, tx, tz, O) { // from where to where a body reaches along the surface of contact
    const f = -sin(X.yaw), g = -cos(X.yaw), c = (X.x - x) * tx + (X.z - z) * tz, h = abs(f * tx + g * tz) * s.l + abs(-g * tx + f * tz) * s.w; O[0] = c - h; O[1] = c + h;
  }
  const ends = (X, nx, nz) => abs(sin(X.yaw) * nx + cos(X.yaw) * nz); // 1: struck on nose or tail, 0: on its side
  const stiff = (D, X, x, z) => { const c = cos(X.yaw), n = sin(X.yaw), { at } = D.shape; return at[nearest(at, (x - X.x) * c - (z - X.z) * n, (x - X.x) * n + (z - X.z) * c) * 7 + 6]; };
  function place(D, X, c, sign, half, mid, energy, what, tint) { // the event in the frame of one of them
    const C = cos(X.yaw), S = sin(X.yaw), x = c.x - c.nz * mid - X.x, z = c.z + c.nx * mid - X.z, nx = c.nx * sign, nz = c.nz * sign, sx = (c.sx || 0) * sign, sz = (c.sz || 0) * sign, A = D.at;
    ev.x = x * C - z * S; ev.z = x * S + z * C; ev.nx = nx * C - nz * S; ev.nz = nx * S + nz * C; ev.sx = sx * C - sz * S; ev.sz = sx * S + sz * C;
    ev.y = LIE.y; ev.over = LIE.over; ev.slide = hypot(sx, sz); ev.along = abs(ev.sz) > .1 ? (ev.sz > 0 ? 1 : -1) : 0; ev.v = c.v; ev.energy = energy; ev.half = half; ev.what = what; ev.tint = tint || null;
    A.x = X.x; A.y = X.y || 0; A.z = X.z; A.yaw = X.yaw; A.vx = X.vx || 0; A.vz = X.vz || 0; A.w = X.w || 0; A.set = true; return ev;
  }
  const band = (s, end) => end > .7 ? [s.low, s.high] : s.flank || [.18, .80]; // the beam of a bumper; sill to waist of a side
  function lay(c) { // how they lie against each other: O1 = what they share sideways, LIE = height, overlap of the bumpers, how squarely each is struck
    const { a, b, A, B, nx, nz } = c, tx = -nz, tz = nx, ea = ends(A, nx, nz), ha = band(a.shape, ea); reach(a.shape, A, c.x, c.z, tx, tz, O1);
    if (!b) { LIE.y = (ha[0] + ha[1]) / 2 + (ea > .7 ? .05 : 0); LIE.over = LIE.qa = LIE.qb = 1; return; }
    const eb = ends(B, nx, nz), hb = band(b.shape, eb), lo = max(ha[0], hb[0]), hi = min(ha[1], hb[1]); reach(b.shape, B, c.x, c.z, tx, tz, O2);
    O1[0] = max(O1[0], O2[0]); O1[1] = min(O1[1], O2[1]);
    LIE.y = (lo + hi) / 2; LIE.over = clamp((hi - lo) / min(ha[1] - ha[0], hb[1] - hb[0]), 0, 1); if (LIE.over === 0) LIE.y = max(ha[0], hb[0]) + .03; /* one goes over the other: its lower edge meets lamps, lid and screen */ LIE.qa = max(ea, sqrt(max(0, 1 - ea * ea))); LIE.qb = max(eb, sqrt(max(0, 1 - eb * eb)));
  }
  // what stands in the way of whatever falls off during this blow: the face of the other one, and how that moves
  function stop(D, c, sign, O, M = 1) { // M: how much of the common weight the other one is
    const A = D.at; A.wall = !!O; if (!O) return;
    const X = sign > 0 ? c.A : c.B; A.wx = c.x; A.wz = c.z; A.nx = c.nx * sign; A.nz = c.nz * sign; A.ux = (O.vx || 0) * M + (X.vx || 0) * (1 - M); A.uz = (O.vz || 0) * M + (X.vz || 0) * (1 - M);
  }
  const STILL = { vx: 0, vz: 0 };
  function clash(c) {
    if (!c.a || !(c.v > 0) || !(c.energy >= 0)) return 0;
    lay(c);
    if (!c.b) {
      const t = TOOL[c.what] || TOOL.wall, lo = max(c.lo ?? -9, O1[0]), hi = min(c.hi ?? 9, O1[1]), part = t[0] > 5 && hi - lo < (O1[1] - O1[0]) * .97; stop(c.a, c, 1, t[0] > 5 && hi - lo > .6 ? STILL : null);
      c.a.hit(place(c.a, c.A, c, 1, part ? max(.06, (hi - lo) / 2) : 0, part ? (hi + lo) / 2 : 0, c.energy * t[4], c.what, c.tint)); if (!c.a.wait.length) c.a.at.wall = false; return 1;
    }
    // a corner digs into a flat side with its own narrow shape; faces that lie flat on each other share what overlaps
    const wide = max(.24, O1[1] - O1[0]) / 2, mid = clamp((O1[0] + O1[1]) / 2, -2, 2), ka = ramp(LIE.qb, .90, .995), kb = ramp(LIE.qa, .90, .995);
    const Ka = stiff(c.a, c.A, c.x, c.z), Kb = stiff(c.b, c.B, c.x, c.z), mine = Kb / (Ka + Kb);
    const heavy = c.b.shape.m / (c.a.shape.m + c.b.shape.m); stop(c.a, c, 1, c.B, heavy); stop(c.b, c, -1, c.A, 1 - heavy);
    c.a.hit(place(c.a, c.A, c, 1, .12 + (wide - .12) * ka, mid * ka, c.energy * mine, word(c.b.type), c.B.tint));
    c.b.hit(place(c.b, c.B, c, -1, .12 + (wide - .12) * kb, mid * kb, c.energy * (1 - mine), word(c.a.type), c.A.tint));
    for (const D of [c.a, c.b]) if (!D.wait.length) D.at.wall = false; return mine;
  }
  // How far from the place of first touch, along the surface (-nz, nx), the push goes through: nothing for a corner or a post, the middle of what they share for faces that lie flat on each other
  function centre(c) {
    if (!c.a) return 0; lay(c); const t = TOOL[c.what] || TOOL.wall; if (!c.b && t[0] < 5) return 0;
    const lo = max(c.b ? -9 : c.lo ?? -9, O1[0]), hi = min(c.b ? 9 : c.hi ?? 9, O1[1]); return hi <= lo ? 0 : clamp((lo + hi) / 2, -2.5, 2.5) * (c.b ? min(ramp(LIE.qa, .90, .995), ramp(LIE.qb, .90, .995)) : ramp(ends2(c), .90, .995));
  }
  // Which way the push goes between two cars. Where only corners meet it is the direction the outlines give (c.nx, c.nz); the more of two faces meets, the more it is at right angles to them: a bumper that
  // meets a bumper on half a metre is pushed straight back, and both cars turn alike
  const F1 = [0, 0], F2 = [0, 0], away = (X, x, z, O) => { const f = -sin(X.yaw), g = -cos(X.yaw), a = f * x + g * z, b = -g * x + f * z; if (abs(a) > abs(b)) { O[0] = f * (a < 0 ? -1 : 1); O[1] = g * (a < 0 ? -1 : 1); } else { O[0] = -g * (b < 0 ? -1 : 1); O[1] = f * (b < 0 ? -1 : 1); } return O; };
  function facing(c) {
    if (!c.b) return; away(c.A, -c.nx, -c.nz, F1); away(c.B, c.nx, c.nz, F2); let x = F2[0] - F1[0], z = F2[1] - F1[1], l = hypot(x, z); if (l < 1.7) return; x /= l; z /= l; // the faces stand too askew to lie on each other
    reach(c.a.shape, c.A, c.x, c.z, -z, x, O1); reach(c.b.shape, c.B, c.x, c.z, -z, x, O2); const k = ramp(min(O1[1], O2[1]) - max(O1[0], O2[0]), .12, .50); x = c.nx + (x - c.nx) * k; z = c.nz + (z - c.nz) * k; l = hypot(x, z) || 1; c.nx = x / l; c.nz = z / l;
  }
  const ends2 = c => { const e = ends(c.A, c.nx, c.nz); return max(e, sqrt(max(0, 1 - e * e))); };
  // the same for a scrape that goes on: metres it slid since the last call, press m/s2 (of a)
  function graze(c, metres, press) {
    if (!c.a) return; lay(c);
    c.a.rub(place(c.a, c.A, c, 1, 0, 0, 0, c.b ? word(c.b.type) : c.what, c.b ? c.B.tint : c.tint), metres, press);
    if (c.b) c.b.rub(place(c.b, c.B, c, -1, 0, 0, 0, word(c.a.type), c.A.tint), metres, press * c.a.shape.m / c.b.shape.m);
  }

  // ---------- what lies on the road: boxes of the size and weight of the part, thrown off with the speed of the car
  const loose = [], POOL = 24, CLEAR = .25, V3 = [0, 0, 0], G1 = [0, 0, 0], G2 = [0, 0, 0], CR = [0, 0, 0]; let news = 0, round = 0;
  function size(s, i) { // half width, height, length in metres; mass
    const n = PARTS[i], w = s.w;
    if (/^bumper/.test(n)) return [w * .95, .15, .20, 5];
    if (/^mirror/.test(n)) return [.11, .08, .09, 1.2];
    if (/^lamp/.test(n)) return [.14, .10, .13, 2.4];
    if (/^plate/.test(n)) return [.15, .075, .008, .15];
    if (/^door/.test(n)) return [.05, .45, .55, 25];
    if (/^wing/.test(n)) return [.06, .28, .45, 4];
    return { bonnet: [w * .7, .03, .5, 10], lid: [w * .7, .03, .45, 9], spoiler: [w * .7, .03, .12, 3], exhaust: [.22, .08, .14, 4.5] }[n];
  }
  const blank = () => ({ on: false, id: 0, part: 0, of: null, type: '', p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0], half: [0, 0, 0], m: 1, rest: true, flat: false, age: 0, quiet: 0, ran: 0 });
  function lose(D, i, p) {
    let o = null; for (const q of loose) if (!q.on) { o = q; break; }
    if (!o && loose.length < POOL) loose.push(o = blank());
    if (!o) { o = loose[0]; for (const q of loose) if (q.rest && !o.rest || q.rest === o.rest && q.age > o.age) o = q; } // the oldest that lies still makes room
    const A = D.at, c = cos(A.yaw), n = sin(A.yaw), s = size(D.shape, i), rx = p[0] * c + p[2] * n, rz = -p[0] * n + p[2] * c, sp = hypot(A.vx, A.vz);
    const k = (D.id * 7 + i * 13 + news) % 17 / 17, out = p[2] < -1 ? -1 : p[2] > 1 ? 1 : 0, side = p[0] ? (p[0] > 0 ? 1 : -1) : 0; // k: a little different each time, always the same in the same run
    o.on = true; o.id = ++news; o.part = i; o.of = D; o.type = D.type; o.m = s[3]; o.half[0] = s[0]; o.half[1] = s[1]; o.half[2] = s[2];
    o.p[0] = A.x + rx; o.p[1] = A.y + p[1]; o.p[2] = A.z + rz; o.q[0] = o.q[2] = 0; o.q[1] = sin(A.yaw / 2); o.q[3] = cos(A.yaw / 2);
    o.v[0] = A.vx + A.w * rz + (side * c + out * n) * .5; o.v[1] = .4 + .04 * sp; o.v[2] = A.vz - A.w * rx + (-side * n + out * c) * .5; // it is flung a little away from the car
    o.w[0] = (k - .5) * (1 + sp * .25); o.w[1] = (.5 - k) * (1 + sp * .15) + A.w + (/^bumper/.test(PARTS[i]) ? (A.vx * n + A.vz * c > 0 ? 1 : -1) * D.lean[i] * min(4, sp * .28) : 0); /* one end lets go first and drags: it swings round */ o.w[2] = (k * 3 % 1 - .5) * (1 + sp * .2); o.rest = o.flat = false; o.age = o.quiet = o.ran = 0;
    if (!A.wall) return; // caught between the car and what it struck: it stays on this side and springs back a little
    const room = min(s[0], .2) + .08 - ((o.p[0] - A.wx) * A.nx + (o.p[2] - A.wz) * A.nz); if (room > 0) { o.p[0] += A.nx * room; o.p[2] += A.nz * room; }
    const into = (o.v[0] - A.ux) * A.nx + (o.v[2] - A.uz) * A.nz; if (into < 0) { o.v[0] -= (1.1 + .15 * k) * into * A.nx; o.v[2] -= (1.1 + .15 * k) * into * A.nz; o.v[1] += min(1.5, -into * .06); }
  }
  function turned(q, x, y, z, O) {
    const a = q[0], b = q[1], c = q[2], w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
    O[0] = x + w * tx + b * tz - c * ty; O[1] = y + w * ty + c * tx - a * tz; O[2] = z + w * tz + a * ty - b * tx; return O;
  }
  // how much a push of one newton second along x y z at the corner r changes the speed of that corner; G2 = the change of spin
  function give(o, r, x, y, z) {
    const h = o.half, m = o.m / 3, q = o.q, a = r[1] * z - r[2] * y, b = r[2] * x - r[0] * z, c = r[0] * y - r[1] * x;
    q[0] = -q[0]; q[1] = -q[1]; q[2] = -q[2]; turned(q, a, b, c, G1); q[0] = -q[0]; q[1] = -q[1]; q[2] = -q[2];
    turned(q, G1[0] / (m * (h[1] ** 2 + h[2] ** 2)), G1[1] / (m * (h[0] ** 2 + h[2] ** 2)), G1[2] / (m * (h[0] ** 2 + h[1] ** 2)), G2);
    return 1 / o.m + (G2[1] * r[2] - G2[2] * r[1]) * x + (G2[2] * r[0] - G2[0] * r[2]) * y + (G2[0] * r[1] - G2[1] * r[0]) * z;
  }
  function push(o, r, x, y, z, j) { give(o, r, x, y, z); const { v, w } = o; v[0] += x * j / o.m; v[1] += y * j / o.m; v[2] += z * j / o.m; w[0] += G2[0] * j; w[1] += G2[1] * j; w[2] += G2[2] * j; }
  function touch(o, r, nx, ny, nz, deep, mu, bounce) { // one corner against a plane
    const { v, w } = o, vx = v[0] + w[1] * r[2] - w[2] * r[1], vy = v[1] + w[2] * r[0] - w[0] * r[2], vz = v[2] + w[0] * r[1] - w[1] * r[0], vn = vx * nx + vy * ny + vz * nz;
    const want = min(1.2, max(0, deep - .003) * 12) + (vn < -.6 ? -vn * bounce : 0); if (vn >= want) return 0;
    const j = (want - vn) / give(o, r, nx, ny, nz); push(o, r, nx, ny, nz, j);
    const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, l = hypot(tx, ty, tz); if (l < 1e-4) return j;
    push(o, r, tx / l, ty / l, tz / l, -min(mu * j, l / give(o, r, tx / l, ty / l, tz / l))); return j;
  }
  // W: as in car.js { ground(x, z), near(x, z, f), nearPosts(x, z, f) }, and me (the player's car: car.js), cars (vehicles that move), hidden(x, z): true if nobody sees that place
  function move(dt, W) {
    world = W; if (!loose.length || !(dt > 0)) return;
    dt = min(dt, .1); round++;
    for (let k = 0; k < loose.length; k++) {
      const o = loose[k]; if (!o.on) continue;
      o.age += dt; if (o.ran > 0) o.ran -= dt;
      if (o.age > 60 && o.rest && (round + k) % 30 === 0) {
        const me = W.me, far = me ? hypot(o.p[0] - me.p[0], o.p[2] - me.p[2]) : 99; if (W.hidden ? W.hidden(o.p[0], o.p[2]) : far > 90) { o.on = false; continue; }
      }
      if (!o.rest || (round + k) % 6 === 0) rid(o, W, o.rest ? dt * 6 : dt);
      cars(o, W, dt, !o.rest || (round + k) % 3 === 0); if (o.rest) continue;
      const n = Math.ceil(dt * 120 - .01), h = dt / n; for (let i = 0; i < n && !o.rest && o.on; i++) fly(o, W, h);
    }
  }
  const corner = (o, i) => { const b = o.half; return turned(o.q, i & 1 ? b[0] : -b[0], i & 2 ? b[1] : -b[1], i & 4 ? b[2] : -b[2], CR); };
  function fly(o, W, h) {
    const { p, v, w, q, half: b } = o, air = 1 - min(.5, h * (b[0] * b[1] + b[0] * b[2]) * hypot(v[0], v[1], v[2]) / o.m); v[1] -= 9.81 * h; v[0] *= air; v[1] *= air; v[2] *= air;
    let on = 0;
    for (let it = 0; it < 3; it++) for (let i = 0; i < 8; i++) { const r = corner(o, i), deep = W.ground(p[0] + r[0], p[2] + r[2]) - p[1] - r[1]; if (deep > -.002 && touch(o, r, 0, 1, 0, deep, .55, .18) > 0) on++; }
    if (W.near) W.near(p[0], p[2], s => { // walls: whatever corner is behind one is pushed out on the side where the middle is
      const ex = s[2] - s[0], ez = s[3] - s[1], l = hypot(ex, ez); if (l < .02) return;
      let nx = -ez / l, nz = ex / l, d = (p[0] - s[0]) * nx + (p[2] - s[1]) * nz; if (d < 0) { nx = -nx; nz = -nz; d = -d; }
      const going = v[0] * nx + v[2] * nz; const t = ((p[0] - s[0]) * ex + (p[2] - s[1]) * ez) / l; if (d > b[0] + b[1] + b[2] + max(0, -going * h) || t < -.05 || t > l + .05) return;
      if (going < 0 && d + going * h < .03) { v[0] -= 1.25 * going * nx; v[2] -= 1.25 * going * nz; } // so fast that it would be through in one step
      const k = min(b[0], b[2]) * .5 - d; if (k > 0) { p[0] += nx * k; p[2] += nz * k; d += k; const vn = v[0] * nx + v[2] * nz; if (vn < 0) { v[0] -= vn * nx; v[2] -= vn * nz; } }
      for (let i = 0; i < 8; i++) { const r = corner(o, i), deep = -(d + r[0] * nx + r[2] * nz); if (deep > 0) touch(o, r, nx, 0, nz, deep, .35, .25); }
    });
    if (W.nearPosts) W.nearPosts(p[0], p[2], s => {
      const dx = p[0] - s[0], dz = p[2] - s[1], d = hypot(dx, dz) || .01, R = (s[2] || .1) + min(b[0], b[2]) + .05; if (d >= R) return;
      const nx = dx / d, nz = dz / d, vn = v[0] * nx + v[2] * nz; p[0] += nx * (R - d); p[2] += nz * (R - d); if (vn < 0) { v[0] = (v[0] - 1.2 * vn * nx) * .6; v[2] = (v[2] - 1.2 * vn * nz) * .6; w[1] += vn * .5; }
    });
    const s = hypot(w[0], w[1], w[2]), c = (s > 25 ? 25 / s : 1) * (1 - h * (on ? 1.5 : .1)); w[0] *= c; w[1] *= c; w[2] *= c;
    const was = p[1]; p[0] += v[0] * h; p[1] += v[1] * h; p[2] += v[2] * h; spin(q, w[0], w[1], w[2], h);
    if (!isFinite(p[0] + p[1] + p[2] + q[0] + v[0])) { o.on = false; return; }
    const g = W.ground(p[0], p[2]); if (p[1] < g + .004) { p[1] = g + .004; if (v[1] < 0) v[1] = 0; }
    o.quiet = on > 2 && hypot(v[0], v[1], v[2]) < .12 && hypot(w[0], w[1], w[2]) < .5 && abs(p[1] - was) < .002 ? o.quiet + h : 0; if (o.quiet > .25 || o.age > 25) { if (o.age < 8 && tips(o)) return; settle(o, W); }
  }
  // a door or a wing does not stay standing on its narrow edge: it falls over
  function tips(o) {
    const { q, half: b, w } = o, thin = b[0] < b[1] ? b[0] < b[2] ? 0 : 2 : b[1] < b[2] ? 1 : 2, up = turned(q, +(thin === 0), +(thin === 1), +(thin === 2), V3); if (b[thin] > .1 || abs(up[1]) > .75) return false;
    const l = hypot(up[0], up[2]) || 1, k = o.id + round >> 4 & 1 ? 2 : -2; w[0] += up[2] / l * k; w[2] -= up[0] / l * k; o.quiet = 0; return true;
  }
  function spin(q, x, y, z, h) {
    const a = q[0], b = q[1], c = q[2], s = q[3], k = h / 2, e = a + k * (x * s + y * c - z * b), f = b + k * (y * s + z * a - x * c), g = c + k * (z * s + x * b - y * a), d = s - k * (x * a + y * b + z * c), l = 1 / hypot(e, f, g, d);
    q[0] = e * l; q[1] = f * l; q[2] = g * l; q[3] = d * l;
  }
  // at rest it lies flat on the face it came down on, exactly on the road
  function settle(o, W) {
    const { p, q, v, w, half: b } = o; let up = 1, most = -1, sg = 1;
    for (let i = 0; i < 3; i++) { const y = turned(q, +(i === 0), +(i === 1), +(i === 2), V3)[1]; if (abs(y) > most) { most = abs(y); up = i; sg = y < 0 ? -1 : 1; } }
    turned(q, up === 0 ? sg : 0, up === 1 ? sg : 0, up === 2 ? sg : 0, V3);
    const e = .3, gx = W.ground(p[0] - e, p[2]) - W.ground(p[0] + e, p[2]), gz = W.ground(p[0], p[2] - e) - W.ground(p[0], p[2] + e), l = hypot(gx, 2 * e, gz), nx = gx / l, ny = 2 * e / l, nz = gz / l;
    const ax = V3[1] * nz - V3[2] * ny, ay = V3[2] * nx - V3[0] * nz, az = V3[0] * ny - V3[1] * nx, a = hypot(ax, ay, az), t = Math.atan2(a, V3[0] * nx + V3[1] * ny + V3[2] * nz);
    if (a > 1e-6) for (let i = 0; i < 16; i++) spin(q, ax / a * t, ay / a * t, az / a * t, 1 / 16);
    p[1] = W.ground(p[0], p[2]) + b[up]; v[0] = v[1] = v[2] = w[0] = w[1] = w[2] = 0; o.rest = true;
  }
  const wake = o => { o.rest = false; o.quiet = 0; o.age = min(o.age, 10); };
  function cars(o, W, dt, all) {
    if (W.me) { const m = W.me, f = m.turn(0, 0, -1, V3), yaw = Math.atan2(-f[0], -f[2]); if (abs(m.p[0] - o.p[0]) + abs(m.p[2] - o.p[2]) < 6) under(o, W, dt, m.p[0] - sin(yaw) * m.aft, m.p[2] - cos(yaw) * m.aft, yaw, m.half[1], m.half[0], m.v[0], m.v[2], m); }
    if (!all || !W.cars) return;
    for (const s of W.cars) { if (!(abs(s.x - o.p[0]) + abs(s.z - o.p[2]) < 9) || !(s.v > .3) && !s.vx && !s.vz) continue; under(o, W, dt, s.x, s.z, s.yaw, (s.len || 4.6) / 2, (s.dmg ? s.dmg.shape.w : .93), s.vx ?? -sin(s.yaw) * s.v, s.vz ?? -cos(s.yaw) * s.v, null); }
  }
  // ---------- nothing that is torn stands in another vehicle
  let world = null; const NEAR_ = [], WAY = [0, 0], OUT_ = [0, 0];
  // Every vehicle that can be broken within some metres of a place, standing or driving, but not `not` (its damage, or null)
  function around(W, x, z, not) {
    NEAR_.length = 0; if (!W) return NEAR_;
    const take = q => { if (q && q.type && TYPES[q.type] && q.yaw !== undefined && !(q.dmg && q.dmg === not) && !NEAR_.includes(q) && abs(q.x - x) + abs(q.z - z) < 9) NEAR_.push(q); };
    if (W.others) W.others(x, z, (a, b, c, d, e, who) => take(who));
    const m = W.me; if (m && m.D && m.D !== not) { const f = m.turn(0, 0, -1, V3), yaw = Math.atan2(-f[0], -f[2]); ME.x = m.p[0] - sin(yaw) * m.aft; ME.z = m.p[2] - cos(yaw) * m.aft; ME.yaw = yaw; ME.type = m.D.type; ME.dmg = m.D; take(ME); }
    return NEAR_;
  }
  const ME = { x: 0, z: 0, yaw: 0, type: 'coupe', dmg: null };
  // How deep a place lies inside the outline of a vehicle as it is drawn now; O: the shortest way out. 0: outside
  function within(q, x, z, O) {
    const D = q.dmg, S = D ? D.shape : shape(q.type), { at } = S, c = cos(q.yaw), n = sin(q.yaw), u = (x - q.x) * c - (z - q.z) * n, t = (x - q.x) * n + (z - q.z) * c; if (abs(u) > S.w || abs(t) > S.l) return 0;
    let odd = false, best = 9, ox = 0, oz = 0, j = STATIONS - 1, bx = at[j * 7] + (D ? D.ex[j] : 0), bz = at[j * 7 + 1] + (D ? D.ez[j] : 0);
    for (let i = 0; i < STATIONS; i++) {
      const ax = bx, az = bz; bx = at[i * 7] + (D ? D.ex[i] : 0); bz = at[i * 7 + 1] + (D ? D.ez[i] : 0); if (az > t !== bz > t && u < (bx - ax) * (t - az) / (bz - az) + ax) odd = !odd;
      const ex = bx - ax, ez = bz - az, k = clamp(((u - ax) * ex + (t - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1), dx = ax + ex * k - u, dz = az + ez * k - t, d = hypot(dx, dz); if (d < best) { best = d; ox = dx; oz = dz; }
    }
    if (!odd || best < 1e-4) return 0; ox /= best; oz /= best; O[0] = ox * c + oz * n; O[1] = -ox * n + oz * c; return best;
  }
  // A part on the road that reaches into a vehicle above its belly is pushed out, a hand's breadth a picture at most; caught between two it slips out along them
  function rid(o, W, dt) {
    const L = around(W, o.p[0], o.p[2], o.age < .5 ? o.of : null); let deep = .02, nx = 0, nz = 0, two = false;
    for (const q of L) {
      let d = 0, x = 0, z = 0; for (let i = 0; i < 9; i++) { const e = i < 8 ? corner(o, i) : ZERO, px = o.p[0] + e[0], pz = o.p[2] + e[2]; if (o.p[1] + e[1] - W.ground(px, pz) < CLEAR + .09) continue; /* what is lower lies under the car */ const w = within(q, px, pz, OUT_); if (w > d) { d = w; x = OUT_[0]; z = OUT_[1]; } }
      if (d <= .02) continue; if (deep > .02 && x * nx + z * nz < -.3) two = true; if (d > deep) { deep = d; nx = x; nz = z; }
    }
    if (deep <= .02) return; if (two) { const a = nx; nx = -nz; nz = a; if (nx * o.v[0] + nz * o.v[2] < 0) { nx = -nx; nz = -nz; } deep = .1; }
    const k = min(deep, (o.age < .3 ? 7 : 3) * dt), vn = o.v[0] * nx + o.v[2] * nz; wake(o); o.p[0] += nx * k; o.p[2] += nz * k; if (vn < .2) { o.v[0] += (.2 - vn) * nx; o.v[2] += (.2 - vn) * nz; }
  }
  // How far a door or a side panel may swing out before it would stand in the vehicle beside it. In the frame of its own car: place of the hinge, length behind it, side (-1 left), the angle it wants
  function room(D, x, z, length, side, want) {
    const A = D.at; if (!A.set || !(want > 0)) return want; const L = around(world, A.x, A.z, D); if (!L.length) return want; const c = cos(A.yaw), n = sin(A.yaw);
    for (let a = 0; a < want; a += .06) for (const f of [.4, .7, 1]) { const u = x + side * sin(a + .06) * length * f, t = z + cos(a + .06) * length * f, X = A.x + u * c + t * n, Z = A.z - u * n + t * c; for (const q of L) if (within(q, X, Z, WAY) > .02) return a; }
    return want;
  }
  const ZERO = [0, 0, 0];
  // a car over or against it: what stands higher than its belly is pushed on, what is lower goes under it, and the wheels run over it
  function under(o, W, dt, x, z, yaw, l, w, vx, vz, me) {
    const { p, half: b, v } = o, r = min(max(b[0], b[2]), .5), c = cos(yaw), n = sin(yaw), dx = p[0] - x, dz = p[2] - z, u = dx * c - dz * n, t = dx * n + dz * c, sp = hypot(vx, vz);
    if (abs(u) > w + r || abs(t) > l + r || sp < .3 || o.age < .5) return;
    const high = 2 * (abs(turned(o.q, b[0], 0, 0, V3)[1]) + abs(turned(o.q, 0, b[1], 0, V3)[1]) + abs(turned(o.q, 0, 0, b[2], V3)[1])), kx = t < 0 && !o.flat ? high : 0;
    if (kx > CLEAR && (abs(u) > w - .3 || abs(t) > l - .4)) {
      const a = w + r * .5 - abs(u), e = l + r * .5 - abs(t); if (min(a, e) < 0) return;
      const across = a < e, k = across ? (u > 0 ? 1 : -1) : t > 0 ? 1 : -1, nx = across ? c * k : n * k, nz = across ? -n * k : c * k, vn = (v[0] - vx) * nx + (v[2] - vz) * nz; if (vn >= 0) return;
      wake(o); v[0] -= 1.15 * vn * nx; v[2] -= 1.15 * vn * nz; v[1] += min(1, -vn * .08); o.w[0] -= nz * vn * .5; o.w[2] += nx * vn * .5; o.flat = sp > 4 ? o.id % 2 === 0 : false; return; // every other one is caught by the lip and goes under
    }
    if (o.ran > 0 || abs(abs(u) - w * .85) > .16 + min(b[0], .6) || min(abs(t + l * .56), abs(t - l * .54)) > .2 + sp * dt * 2) return;
    o.ran = .25; o.flat = true; wake(o); // under a wheel: it is pressed flat and kicked out behind
    v[0] += vx * .22; v[2] += vz * .22; v[1] += min(1.4, .3 + sp * .05); o.w[0] += c * sp * .15; o.w[2] -= n * sp * .15; o.w[1] += (u > 0 ? 1 : -1) * sp * .12;
    speak('crunch', o.of, p[0], p[1], p[2], .02, { what: 'part', part: o.part, v: sp });
    if (me) { const q = me.wheels[(u > 0 ? 1 : 0) + (t > 0 ? 2 : 0)]; if (q.on) { q.jolt = max(q.jolt, min(1, sp / 9)); q.vy += min(1.2, .2 + sp * .08); } }
  }

  const api = { PARTS, P, TYPES, STATIONS, shape, size, make: type => new Wreck(type), of: s => s.dmg || (s.dmg = new Wreck(s.type)), clash, graze, centre, facing, word, on: null, loose, move, room, within, clear() { for (const o of loose) o.on = false; } };
  return api;
})();
if (typeof window !== 'undefined') window.Damage = Damage;
if (typeof module !== 'undefined') module.exports = Damage;
