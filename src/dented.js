// Dented: how the body of a car gives way. Only numbers: takes the triangles of the car and the blows of damage.js, bends one by the other. No engine, no drawing (that is wreck.js).
//
//   const B = Dented.body(sources, plan)  sources: [{ kind, vp, vn, vc (0..255), ix }], kind one of Dented.KINDS; plan: where the parts of this car are (COUPE below)
//   B.add(source, panel)                  more triangles, for example what lies behind the panels
//   Dented.dent(B, blow)                  one blow: { x, y, z, nx, nz, radius, depth, kind } as in damage.js
//   Dented.scrape(B, line, tint, stick)   one scrape: { x0, y0, z0, x1, y1, z1, width, deep }; tint: colour of the other thing (0..255), stick: how much of it stays, 0..1
//   Dented.pack(B, S)                     what goes to the graphics chip: { points: ArrayBuffer, of: the part of each, lists: by kind { index, seen, runs }, pieces: [{ part, points, index, at, axis }] }
//   Dented.push(pack, blow, off)          the same blow in a hurry, on what pack gave: a record of how far each point will go. off: 1 for a part that lies on the road
//   Dented.lean(pack, record)             and how its normal turns
//   Dented.move(pack, record, a, b, dirty)  does it from the share a to the share b; dirty: a list of the pages (PAGE points each) that changed
//   All but add, pack, push, lean and move are generators: run them in slices, Dented.now(generator) runs one through and gives its value
//
// Frame as in models/: metres, x right, y up from the road, z backwards.
//
// What makes it sheet metal and not rubber. (1) What touches is a solid thing: everything before its face is pushed back to the face, so a wall leaves a plane and a pole a groove.
// (2) Behind it the body is shortened, most at the front, not at all behind the crushed length; that length never reaches the seats. (3) A sheet cannot be shortened in its own plane:
// it stands up in folds. A strip shortened by the share e in folds as long as L stands up by L / pi * sqrt(e). The folds are flat faces between straight ridges that cross, and near the
// edge of a panel, where it is hemmed, they are flatter. (4) Triangles are cut along the ridges, so a ridge is a line and the faces are flat. (5) Normals turn as the triangles turn: smooth
// parts keep the normals they were made with, at a sharp ridge each side gets its own. (6) There the paint cracks: that goes into the points as a number, the shader does the rest (look.js: LKHURT).
// The whole is one function that uses nothing from outside, so that a worker can be made of its text (wreck.js).
const denting = () => {
  const { abs, max, min, sqrt, hypot, floor, ceil, round, sign, imul } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const now = g => { for (; ;) { const r = g.next(); if (r.done) return r.value; } };

  const KINDS = ['gloss', 'matte', 'lamps', 'brake', 'glass'], [GLOSS, MATTE, LAMPS, BRAKE, GLASS] = [0, 1, 2, 3, 4];
  const PARTS = ['bumperF', 'bumperR', 'bonnet', 'lid', 'doorL', 'doorR', 'wingFL', 'wingFR', 'wingRL', 'wingRR', 'mirrorL', 'mirrorR',
    'lampFL', 'lampFR', 'lampRL', 'lampRR', 'plateF', 'plateR', 'spoiler', 'exhaust']; // the same order as Damage.PARTS (tests/dented.js)
  const P = Object.fromEntries(PARTS.map((n, i) => [n, i])), SHELL = 30, INNER = 31, SEAM = 29, SKINS = 12; // panels below SKINS are sheets with an edge
  const PLASTIC = new Set([P.bumperF, P.bumperR, P.mirrorL, P.mirrorR]);
  const STIFF = new Set([P.lampFL, P.lampFR, P.mirrorL, P.mirrorR, P.plateF, P.plateR, P.exhaust]); // pushed as a whole, they do not fold

  // ---------- the player's car: the lines along which it comes apart, as models/coupe.py draws them
  const line = (L, v) => { let i = 0; while (i < L.length - 4 && v > L[i + 2]) i += 2; return L[i + 1] + (L[i + 3] - L[i + 1]) * clamp((v - L[i]) / (L[i + 2] - L[i]), 0, 1); };
  const HOOD = [0, 2.040, .054, 2.044, .110, 2.042, .167, 2.032, .217, 2.017, .263, 1.997, .306, 1.970, .343, 1.938, .371, 1.904, .404, 1.844, .4295, 1.766, .444, 1.692, .463, 1.550, .486, 1.434, .526, 1.310, .583, 1.185, .620, 1.120]; // half its width: how far ahead
  const FORE = [.197, .575, .296, .593, .395, .608, .495, .620, .591, .628, .682, .633, .762, .634, .815, .630, .858, .622]; // front line of the door: height, how far ahead
  const AFT = [.229, -.545, .375, -.571, .507, -.5875, .648, -.592, .759, -.604, .831, -.629, .8675, -.652, .912, -.700]; // and its rear line
  const from = (L, u, v) => { let d = 9; for (let i = 0; i < L.length - 3; i += 2) { const a = L[i + 2] - L[i], b = L[i + 3] - L[i + 1], t = clamp(((u - L[i]) * a + (v - L[i + 1]) * b) / (a * a + b * b), 0, 1); d = min(d, hypot(u - L[i] - a * t, v - L[i + 1] - b * t)); } return d; }; // how far a place is from such a line
  const windowFoot = f => f < -.9 ? .936 + (-.9 - f) * .098 : f < -.3 ? .890 + (-.3 - f) * .0767 : .866 + (.7 - f) * .024;
  const screenFoot = x => x < .30 ? 1.115 - x * .083 : x < .54 ? 1.09 - (x - .30) * .271 : 1.025 - (x - .54) * .64;
  const EYE = [.632, .606, -2.1031], AXIS = [.1634, .2211, -.9614], CHIN = .47, INNERNOSE = .43, TAIL = .632, LIDFRONT = 1.545, FA = -1.2605, RA = 1.1895;
  const COUPE = {
    seats: { x: .57, z0: -1.42, z1: 1.40 }, // inside of this nothing is ever pushed: the cabin, and ahead and behind the wheels, which are the last thing to give way
    sits: { [P.plateR]: P.bumperR, [P.mirrorL]: P.doorL, [P.mirrorR]: P.doorR, [P.lampFL]: P.wingFL, [P.lampFR]: P.wingFR }, // on what a part sits: with that it hangs and falls
    bonnet: { hinge: -1.06, lock: -2.02, y: .55 }, // z of its hinges and of its lock, height of the lock
    // what a part turns about when it hangs or gapes: the place, the axis, and for a bumper on which side it still holds (lean: the end that gave way)
    hinge(part, lean) {
      const k = lean > 0 ? -1 : 1; // the side that holds
      switch (part) {
        case P.bonnet: return { at: [0, .80, -1.06], axis: [1, 0, 0] };
        case P.lid: return { at: [0, .86, 1.545], axis: [-1, 0, 0] };
        case P.doorL: return { at: [-.79, .55, -.62], axis: [0, -1, 0] };
        case P.doorR: return { at: [.79, .55, -.62], axis: [0, 1, 0] };
        case P.bumperF: return { at: [k * .80, .46, -1.72], axis: [0, 0, k] };
        case P.bumperR: return { at: [k * .80, .60, 1.72], axis: [0, 0, k] };
        case P.wingFL: case P.wingRL: return { at: [-.62, .80, part === P.wingFL ? FA : RA], axis: [0, 0, -1] };
        case P.wingFR: case P.wingRR: return { at: [.62, .80, part === P.wingFR ? FA : RA], axis: [0, 0, 1] };
        case P.mirrorL: return { at: [-.785, .868, -.50], axis: [0, 0, 1] };
        case P.mirrorR: return { at: [.785, .868, -.50], axis: [0, 0, -1] };
        case P.plateR: return { at: [k * .13, .515, 2.10], axis: [0, 0, k] };
        case P.exhaust: return { at: [0, .50, 1.75], axis: [1, 0, 0] };
        case P.lampFL: case P.lampFR: return { at: [part === P.lampFL ? -.60 : .60, .52, -2.02], axis: [1, 0, 0] };
        default: return { at: [0, .8, 2], axis: [0, 0, 1] };
      }
    },
    // what the driver's cabin of cabin.js hides: is not drawn from the seat (Cabin.strip has the same)
    hidden(kind, x, y, z) {
      const X = abs(x), glass = .84 + (z + .935) * .393; if (kind > LAMPS) return false;
      if (X < .72 && y > .20 && z > -.925 && z < 1.45 && (z > .06 ? y < 1.235 : y < glass - .012)) return true;
      return kind === MATTE && X < .80 && y > .20 && (z > .06 && z < 1.45 && y < 1.30 || z > -.925 && z <= .06 && y < glass - .010);
    },
    place(part) { // the middle of a part, as Damage has it (damage.js: place)
      const n = PARTS[part], x = /L$/.test(n) ? -1 : 1, l = 2.28, w = .95;
      if (/^bumper|^plate/.test(n)) return [0, .43, /F$/.test(n) ? -l : l];
      if (/^lamp/.test(n)) return [x * w * .72, .65, n[4] === 'F' ? -l : l];
      if (/^wing/.test(n)) return [x * w, .65, n[4] === 'F' ? FA : RA];
      return { bonnet: [0, .70, -l * .7], lid: [0, .88, l * .75], doorL: [-w, .6, 0], doorR: [w, .6, 0], mirrorL: [-w, 1, -l * .3], mirrorR: [w, 1, -l * .3], spoiler: [0, .93, l * .95], exhaust: [0, .3, l] }[n];
    },
    // 1 rear, 2 left, 3 right window; 0: the windscreen
    pane(x, z, part) { return part === P.doorL ? 2 : part === P.doorR ? 3 : z < .4 ? 0 : z > .80 && abs(x) < .60 ? 1 : x < 0 ? 2 : 3; },
    // cuts where a part ends without a line in the model: axis, value, where
    cuts: [[1, CHIN, (x, y, z) => z < -1.60], [0, INNERNOSE, (x, y, z) => z < -1.70 && y > .44 && y < .70], [0, -INNERNOSE, (x, y, z) => z < -1.70 && y > .44 && y < .70],
      [1, TAIL, (x, y, z) => z > 1.55], [2, LIDFRONT, (x, y) => y > .7 && x < .5]],
    // Which part a triangle belongs to, by its middle. c: the piece of surface it hangs together with, { t: triangles, x, y, z: its middle }: arches, lamps, pipes and mirrors are pieces of their own
    panel(kind, x, y, z, c) {
      const X = abs(x), f = -z, side = x < 0 ? 0 : 1, small = c.t < 4000;
      if (kind === MATTE && small && (y > .5 && f > 1.12 && f < 2.06 && from(HOOD, X, f) < .009 || X > .74 && y > .2 && y < .92 && (from(FORE, y, f) < .009 || from(AFT, y, f) < .009))) return SEAM; // the dark line in a joint: not there once the joint gapes
      if (kind === MATTE && small && (X > .80 && z > 1.45 && abs(y - .628) < .010 || X > .60 && z < -1.5 && abs(y - .4712) < .007)) return SEAM; // where the bumpers meet the wings
      if (kind === GLASS && z > 1.75 && y < .80) return P.lampRL + side; // the cover of the tail lamp
      if (kind === LAMPS || kind === BRAKE) return z > 1.5 ? P.lampRL + side : X > .80 && y > .85 ? P.mirrorL + side : z < -1.5 ? P.lampFL + side : X > .72 && y > .60 && y < .80 && abs(z) < .6 ? P.doorL + side : SHELL; // the last: a line of light in the lining of the door
      if (z < -1.85) { // the headlamp: a tube in the front wing
        const a = X - EYE[0], b = y - EYE[1], d = z - EYE[2], t = a * AXIS[0] + b * AXIS[1] + d * AXIS[2];
        if (t > -.10 && t < .04 && hypot(a - t * AXIS[0], b - t * AXIS[1], d - t * AXIS[2]) < .1095) return P.lampFL + side;
      }
      if (kind === GLASS) return abs(c.x) > .3 && abs(c.z) < .6 ? P.doorL + side : SHELL;
      if (X > .765 && y > .79 && y < 1.02 && z < -.38 && z > -.62 && (small || X > .80)) return P.mirrorL + side;
      if (z > 1.98 && hypot(X - .338, y - .456) < .1055) return P.exhaust;
      if (kind === MATTE && z > 2.095 && X < .17 && y > .36 && y < .54) return P.plateR;
      if (small && kind === MATTE && c.z > -1.10 && c.z < -.9 && y > .72) return SHELL; // the wiper
      if (small && abs(c.x) > .80 && c.y > .35 && X > .68) {
        if (hypot(c.z - FA, c.y - .5) < .42) return P.wingFL + side;
        if (hypot(c.z - RA, c.y - .5) < .42) return P.wingRL + side;
      }
      if (f > 1.62 && y < CHIN && (f > 1.70 || kind === GLOSS)) return P.bumperF;
      if (f > 1.70 && X < INNERNOSE && f > line(HOOD, X) + (kind === MATTE ? -.006 : 0)) return P.bumperF;
      if (z > 1.60 && y < TAIL && (kind === GLOSS || z > 1.62)) return P.bumperR;
      if (f > 1.0 && y > .44 && X < .62 && f > screenFoot(X) - .004 && f < line(HOOD, X) + (kind === MATTE ? -.0045 : 0)) return P.bonnet;
      if (z > LIDFRONT && z < 1.914 && y > .72 && X < .47 - (z - 1.545) * .18) return P.lid;
      if (X > .69 && f < line(FORE, y) && f > line(AFT, y) && y > .205 + .035 * ease(-.7, .2, -f) && y < windowFoot(f)) return P.doorL + side;
      if (kind === GLOSS && f > .56 && y > .20 && X > .40 && f < 2.12 && (y < windowFoot(.7) || f > screenFoot(X)) && (f > line(FORE, y) || y > .85)) return P.wingFL + side;
      return SHELL;
    },
  };

  // ---------- small tables. Pairs of whole numbers -> a number, much quicker than a Map
  class Pairs {
    constructor(n) { let s = 64; while (s < n * 2) s *= 2; this.size = s; this.n = 0; this.a = new Int32Array(s).fill(-1); this.b = new Int32Array(s); this.v = new Int32Array(s); }
    at(a, b) { // its place; this.a[place] is -1 if there is nothing yet
      const m = this.size - 1; let h = imul(a, 374761393) ^ imul(b, 668265263); h = imul(h ^ h >>> 15, 1274126177); h = (h ^ h >>> 13) & m;
      while (this.a[h] !== -1 && (this.a[h] !== a || this.b[h] !== b)) h = h + 1 & m;
      return h;
    }
    clear() { this.a.fill(-1); this.n = 0; return this; }
    put(h, a, b, v) { this.a[h] = a; this.b[h] = b; this.v[h] = v; if (++this.n * 1.5 > this.size) this.grow(); }
    grow() { const { a, b, v } = this, o = new Pairs(this.size); for (let i = 0; i < a.length; i++) if (a[i] !== -1) { const h = o.at(a[i], b[i]); o.a[h] = a[i]; o.b[h] = b[i]; o.v[h] = v[i]; o.n++; } Object.assign(this, o); }
  }
  const grown = (a, n) => { const b = new a.constructor(n); b.set(a); return b; };

  class Body {
    constructor(plan) {
      this.plan = plan;
      this.n = 0; this.t = 0; // points, triangles
      this.p = new Float32Array(0); // where a point is now, x y z
      this.q = new Float32Array(0); // where it was when the car was new
      this.m = new Float32Array(0); // its normal now
      this.c = new Uint8Array(0); // colour, as in the model
      this.hurt = new Uint8Array(0); // how deep it is scraped, how much of the other thing's colour sticks, how far the paint is cracked, 255 on plastic
      this.way = new Int8Array(0); // the way of the scrape
      this.tint = new Uint8Array(0); // the other thing's colour
      this.of = new Uint8Array(0); // its panel
      this.hem = new Uint8Array(0); // how far the edge of the panel is, in half millimetres; 255: far
      this.squeeze = new Float32Array(0); // by which share the sheet has been shortened here so far
      this.twin = new Int32Array(0); this.twins = 0; // points at one place that turn together share a number
      this.i = new Uint32Array(0); this.kind = new Uint8Array(0); this.part = new Uint8Array(0); // triangles: their points, material, panel
      this.rim = new Uint8Array(0); // 1: the turned-in edge of a panel, seen only where a gap opens
      this.gone = new Uint8Array(32); // panels that are no longer there
    }
    room(points, triangles) {
      let n = this.n + points, t = this.t + triangles; // all lists of points stay equally long, and so do those of triangles
      if (n > this.of.length) { n = Math.ceil(n * 1.35) + 64; for (const k of ['p', 'q', 'm']) this[k] = grown(this[k], n * 3); for (const k of ['c', 'hurt', 'way', 'tint']) this[k] = grown(this[k], n * 4); for (const k of ['of', 'hem', 'squeeze', 'twin']) this[k] = grown(this[k], n); }
      if (t > this.kind.length) { t = Math.ceil(t * 1.35) + 64; this.i = grown(this.i, t * 3); for (const k of ['kind', 'part', 'rim']) this[k] = grown(this[k], t); }
    }
    // a new point on the way from a to b; s: how far
    point(a, b, s) {
      if (this.n === this.of.length) this.room(8192, 0);
      const k = this.n++, r = 1 - s, A = a * 3, D = b * 3, K = k * 3, { p, q, m, c, hurt, way, tint } = this;
      for (let j = 0; j < 3; j++) { p[K + j] = p[A + j] * r + p[D + j] * s; q[K + j] = q[A + j] * r + q[D + j] * s; m[K + j] = m[A + j] * r + m[D + j] * s; }
      const l = 1 / (hypot(m[K], m[K + 1], m[K + 2]) || 1); m[K] *= l; m[K + 1] *= l; m[K + 2] *= l;
      for (let j = 0; j < 4; j++) { const u = a * 4 + j, v = b * 4 + j, w = k * 4 + j; c[w] = c[u] * r + c[v] * s + .5; hurt[w] = hurt[u] * r + hurt[v] * s; way[w] = way[u] * r + way[v] * s; tint[w] = tint[u] * r + tint[v] * s; }
      this.of[k] = this.of[a]; this.hem[k] = this.hem[a] * r + this.hem[b] * s; this.squeeze[k] = this.squeeze[a] * r + this.squeeze[b] * s; this.twin[k] = this.twin[a];
      return k;
    }
    copy(a) { const k = this.point(a, a, 0); for (let j = 0; j < 3; j++) this.m[k * 3 + j] = this.m[a * 3 + j]; for (let j = 0; j < 4; j++) this.c[k * 4 + j] = this.c[a * 4 + j]; return k; }
    triangle(a, b, c, kind, part, rim = 0) {
      if (this.t === this.kind.length) this.room(0, 16384);
      const o = this.t * 3; this.i[o] = a; this.i[o + 1] = b; this.i[o + 2] = c; this.kind[this.t] = kind; this.part[this.t] = part; this.rim[this.t] = rim; this.t++;
    }
    add(s, part = SHELL) {
      const at = this.n, n = s.vp.length / 3, T = s.ix.length / 3, kind = typeof s.kind === 'number' ? s.kind : KINDS.indexOf(s.kind); this.room(n, T);
      this.p.set(s.vp, at * 3); this.q.set(s.vp, at * 3); this.m.set(s.vn, at * 3); this.c.set(s.vc, at * 4); this.n += n;
      this.of.fill(part, at, at + n); this.hem.fill(255, at, at + n); this.squeeze.fill(0, at, at + n);
      for (const L of [this.hurt, this.way, this.tint]) L.fill(0, at * 4, (at + n) * 4);
      for (let i = 0; i < T; i++) this.triangle(at + s.ix[i * 3], at + s.ix[i * 3 + 1], at + s.ix[i * 3 + 2], kind, s.own ? s.own[i] : part); // own: what the model knows of each of its triangles, for plan.panel
      if (this.ready) pair(this, places(this, at), at);
      return at;
    }
  }

  // ---------- getting the body ready
  // points at one place (a quarter of a millimetre) share a number
  function places(B, from = 0) {
    const T = new Pairs(B.n - from), id = new Int32Array(B.n - from), q = B.q; let k = 0;
    for (let i = from; i < B.n; i++) { const a = round(q[i * 3] * 4000) * 65536 + round(q[i * 3 + 1] * 4000) | 0, b = round(q[i * 3 + 2] * 4000), h = T.at(a, b); if (T.a[h] === -1) { id[i - from] = k; T.put(h, a, b, k++); } else id[i - from] = T.v[h]; }
    id.count = k; return id;
  }
  // those of them that also look the same way turn together
  function pair(B, id, from = 0) {
    const first = new Int32Array(id.count).fill(-1), next = new Int32Array(B.n - from).fill(-1), { m, twin } = B;
    for (let i = from; i < B.n; i++) {
      const g = id[i - from]; let j = first[g];
      while (j >= 0 && m[j * 3] * m[i * 3] + m[j * 3 + 1] * m[i * 3 + 1] + m[j * 3 + 2] * m[i * 3 + 2] < .94) j = next[j - from];
      if (j >= 0) { twin[i] = twin[j]; continue; }
      twin[i] = B.twins++; next[i - from] = first[g]; first[g] = i;
    }
  }
  // pieces of surface that hang together
  function pieces(B, id) {
    const up = new Int32Array(id.count).map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let o = 0; o < B.t * 3; o += 3) { const a = root(id[B.i[o]]), b = root(id[B.i[o + 1]]); up[a] = b; const c = root(id[B.i[o + 2]]); up[c] = b; }
    const M = new Map(), of = new Array(B.t);
    for (let t = 0; t < B.t; t++) {
      const r = root(id[B.i[t * 3]]) * 8 + B.kind[t]; let c = M.get(r); if (!c) M.set(r, c = { t: 0, x: 0, y: 0, z: 0 }); of[t] = c; c.t++;
      const i = B.i[t * 3] * 3; c.x += B.q[i]; c.y += B.q[i + 1]; c.z += B.q[i + 2];
    }
    for (const c of M.values()) { c.x /= c.t; c.y /= c.t; c.z /= c.t; }
    return of;
  }
  // cuts triangles that lie across a plane
  function slice(B, axis, v, where) {
    const mid = new Pairs(512), q = B.q, T = B.t;
    const cut = (a, b) => { if (a > b) [a, b] = [b, a]; const h = mid.at(a, b); if (mid.a[h] !== -1) return mid.v[h]; const u = B.q[a * 3 + axis], w = B.q[b * 3 + axis], m = B.point(a, b, (v - u) / (w - u)); mid.put(h, a, b, m); return m; };
    const s = [0, 0, 0], I = [0, 0, 0];
    for (let t = 0; t < T; t++) {
      const o = t * 3; let above = false, below = false;
      for (let e = 0; e < 3; e++) { const i = I[e] = B.i[o + e], d = B.q[i * 3 + axis] - v; s[e] = abs(d) < 4e-4 ? 0 : sign(d); above = above || s[e] > 0; below = below || s[e] < 0; }
      if (!above || !below) continue;
      const a = I[0] * 3, b = I[1] * 3, c = I[2] * 3; if (!where(abs(B.q[a] + B.q[b] + B.q[c]) / 3, (B.q[a + 1] + B.q[b + 1] + B.q[c + 1]) / 3, (B.q[a + 2] + B.q[b + 2] + B.q[c + 2]) / 3, B.part[t])) continue;
      const kind = B.kind[t], part = B.part[t], zero = s.indexOf(0), put = (x, y, z) => { B.i[o] = x; B.i[o + 1] = y; B.i[o + 2] = z; };
      if (zero >= 0) { const x = I[zero], y = I[(zero + 1) % 3], z = I[(zero + 2) % 3], m = cut(y, z); put(x, y, m); B.triangle(x, m, z, kind, part); continue; }
      const one = s[0] !== s[1] && s[0] !== s[2] ? 0 : s[1] !== s[0] && s[1] !== s[2] ? 1 : 2, x = I[one], y = I[(one + 1) % 3], z = I[(one + 2) % 3], m = cut(x, y), n = cut(x, z);
      put(x, m, n); B.triangle(m, y, z, kind, part); B.triangle(m, z, n, kind, part);
    }
    void q;
  }
  // every point belongs to one panel only
  function settle(B, id) {
    const of = pieces(B, id), { q } = B, N = B.n, free = new Uint8Array(N).fill(1), twice = new Pairs(4096);
    for (let t = 0; t < B.t; t++) { const a = B.i[t * 3] * 3, b = B.i[t * 3 + 1] * 3, c = B.i[t * 3 + 2] * 3; B.part[t] = B.plan.panel(B.kind[t], (q[a] + q[b] + q[c]) / 3, (q[a + 1] + q[b + 1] + q[c + 1]) / 3, (q[a + 2] + q[b + 2] + q[c + 2]) / 3, of[t], B.part[t]); }
    for (let o = 0; o < B.t * 3; o++) {
      const i = B.i[o], w = B.part[o / 3 | 0]; if (free[i]) { free[i] = 0; B.of[i] = w; continue; } if (B.of[i] === w) continue;
      const h = twice.at(i, w); if (twice.a[h] !== -1) { B.i[o] = twice.v[h]; continue; } const j = B.copy(i); B.of[j] = w; twice.put(h, i, w, j); B.i[o] = j;
    }
  }
  // where a painted panel ends: how far each point is from there, and a rim turned inwards, so that an open gap shows an edge as thick as a hem
  const R = .075;
  function hems(B, id) {
    const { q } = B, edges = new Pairs(B.t), list = [];
    for (let t = 0; t < B.t; t++) {
      if (B.kind[t] !== GLOSS || B.part[t] >= SKINS) continue;
      for (let e = 0; e < 3; e++) { const a = B.i[t * 3 + e], b = B.i[t * 3 + (e + 1) % 3], u = id[a], v = id[b]; if (u === v) continue; const x = min(u, v), y = max(u, v) * 16 + B.part[t], h = edges.at(x, y); if (edges.a[h] === -1) { list.push(a, b, B.part[t], 1); edges.put(h, x, y, list.length - 1); } else list[edges.v[h]] = 0; }
    }
    const NX = 34, NY = 24, NZ = 70, head = new Int32Array(NX * NY * NZ).fill(-1), next = [], pts = [], cell = (v, n, lo) => clamp(floor((v - lo) / R), 0, n - 1);
    const put = (x, y, z) => { const k = (cell(z, NZ, -2.6) * NY + cell(y, NY, -.1)) * NX + cell(x, NX, -1.27); next.push(head[k]); head[k] = next.length - 1; pts.push(x, y, z); };
    const rims = [];
    for (let k = 0; k < list.length; k += 4) {
      if (!list[k + 3]) continue; rims.push(list[k], list[k + 1], list[k + 2]); const a = list[k] * 3, b = list[k + 1] * 3, n = Math.ceil(hypot(q[a] - q[b], q[a + 1] - q[b + 1], q[a + 2] - q[b + 2]) / .035);
      for (let j = 0; j < n; j++) put(q[a] + (q[b] - q[a]) * j / n, q[a + 1] + (q[b + 1] - q[a + 1]) * j / n, q[a + 2] + (q[b + 2] - q[a + 2]) * j / n);
    }
    for (let i = 0; i < B.n; i++) {
      if (B.of[i] >= SKINS) continue; const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2], cx = cell(x, NX, -1.27), cy = cell(y, NY, -.1), cz = cell(z, NZ, -2.6); let d = R * R;
      for (let w = max(0, cz - 1); w <= min(NZ - 1, cz + 1); w++) for (let v = max(0, cy - 1); v <= min(NY - 1, cy + 1); v++) for (let u = max(0, cx - 1); u <= min(NX - 1, cx + 1); u++) for (let k = head[(w * NY + v) * NX + u]; k >= 0; k = next[k]) { const e = (pts[k * 3] - x) ** 2 + (pts[k * 3 + 1] - y) ** 2 + (pts[k * 3 + 2] - z) ** 2; if (e < d) d = e; }
      B.hem[i] = min(255, sqrt(d) * 2000);
    }
    // the edge itself: painted like the sheet and round, as the skin is folded about an inner sheet there. Its normals look outwards, so that it catches a line of light of its own
    const out = new Map(), key = (i, w) => id[i] * 32 + w;
    for (let k = 0; k < rims.length; k += 3) {
      const u = rims[k], v = rims[k + 1], a = u * 3, b = v * 3, ex = q[b] - q[a], ey = q[b + 1] - q[a + 1], ez = q[b + 2] - q[a + 2];
      for (const i of [u, v]) { const o = i * 3, x = B.m[o], y = B.m[o + 1], z = B.m[o + 2], h = key(i, rims[k + 2]); let e = out.get(h); if (!e) out.set(h, e = [0, 0, 0]); e[0] += ey * z - ez * y; e[1] += ez * x - ex * z; e[2] += ex * y - ey * x; }
    }
    const turned = [new Map(), new Map()], rim = (i, deep, w) => {
      const M = turned[deep]; let j = M.get(i); if (j !== undefined) return j; j = B.copy(i); M.set(i, j); const d = deep ? B.plan.thick || DEEP(w) : .0004, e = out.get(key(i, w)), l = 1 / (hypot(e[0], e[1], e[2]) || 1), n = [0, 0, 0];
      for (let s = 0; s < 3; s++) { const m = B.m[i * 3 + s]; B.p[j * 3 + s] = B.q[j * 3 + s] -= m * d; n[s] = e[s] * l + m * (deep ? -.7 : .7); }
      const k = 1 / (hypot(n[0], n[1], n[2]) || 1); for (let s = 0; s < 3; s++) B.m[j * 3 + s] = n[s] * k; return j;
    };
    for (let k = 0; k < rims.length; k += 3) { const w = rims[k + 2], u = rim(rims[k], 0, w), v = rim(rims[k + 1], 0, w), U = rim(rims[k], 1, w), V = rim(rims[k + 1], 1, w); B.triangle(u, U, V, GLOSS, w, 1); B.triangle(u, V, v, GLOSS, w, 1); }
  }
  // how thick a panel is from its skin to its inner sheet, at the edge. Lids and doors are boxes of two sheets, a bumper is a thick shell with a lip
  const DEEP = w => w === P.bonnet || w === P.lid ? .022 : w === P.doorL || w === P.doorR ? .026 : w < P.bonnet ? .011 : .014;
  // coarse: the simple shape that throws the shadow. It is bent as it is, without cuts
  function* body(sources, plan = COUPE, coarse = false) {
    const B = new Body(plan); for (const s of sources) B.add(s); yield;
    if (coarse) { settle(B, places(B)); pair(B, places(B)); B.coarse = B.ready = true; return B; }
    for (const [axis, v, where] of plan.cuts) slice(B, axis, v, where); yield;
    settle(B, places(B)); yield;
    { // the lining of a door is a board with corners only: cut small, or it would stay straight where the skin before it is pushed in
      const near = { list: [] }, long = (a, b) => (B.q[a * 3] - B.q[b * 3]) ** 2 + (B.q[a * 3 + 1] - B.q[b * 3 + 1]) ** 2 + (B.q[a * 3 + 2] - B.q[b * 3 + 2]) ** 2 > .017 ? .5 : 0; B.twins = 1;
      for (let t = 0; t < B.t; t++) if ((B.kind[t] === MATTE || B.kind[t] === LAMPS) && (B.part[t] === P.doorL || B.part[t] === P.doorR)) near.list.push(t);
      let more = near.list; for (let k = 0; k < 5 && more.length; k++) more = cutEdges(B, near, long, 1e9, more, near.list);
      B.twins = 0;
    }
    yield; hems(B, places(B)); yield; pair(B, places(B));
    for (let i = 0; i < B.n; i++) B.hurt[i * 4 + 3] = PLASTIC.has(B.of[i]) ? 255 : 0;
    B.ready = true; return B;
  }

  // ---------- noise that is the same every time, 0 to 1
  const hash = (x, y, z) => { let h = imul(x, 374761393) + imul(y, 668265263) + imul(z, 1274126177) | 0; h = imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function noise(x, y, z) {
    const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
    const a = hash(i, j, k), b = hash(i, j + 1, k), c = hash(i, j, k + 1), d = hash(i, j + 1, k + 1), e = a + (hash(i + 1, j, k) - a) * u, f = b + (hash(i + 1, j + 1, k) - b) * u, g = c + (hash(i + 1, j, k + 1) - c) * u, h = d + (hash(i + 1, j + 1, k + 1) - d) * u;
    const l = e + (f - e) * v, m = g + (h - g) * v; return l + (m - l) * w;
  }
  // The folds. Their places are fixed on the sheet, so that the next blow deepens them. Four families of straight ridges: two wide ones that cross, two narrow ones where the crush is
  // hard. x, y, z: place when new; dx, dz: which way the body is shortened. U: twice the count of folds so far, a ridge or a valley at every whole number
  const U = new Float64Array(4);
  function phases(x, y, z, dx, dz) {
    const n = x * dx + z * dz, s = x * dz - z * dx + y, bend = noise(x * 1.7 + 5, y * 1.7, z * 1.7) * .9;
    U[0] = 2 * (n / .36 + s * .7 + bend); U[1] = 2 * (n / .43 - s * 1.15 + bend * 1.3 + .37); U[2] = 2 * (n / .115 + s * 3.1 + bend * 2); U[3] = 2 * (n / .13 - s * 4.4 + bend * 2.4 + .2);
  }
  const fold = u => { const f = u - floor(u); return floor(u) & 1 ? f * 2 - 1 : 1 - f * 2; }; // +1 at even numbers, -1 at odd ones, straight between
  let hard = 1; const stand = (e, plane) => { // how far a sheet that is shortened by the share e stands up
    if (e < .002) return 0; const w = fold(U[0]) * .62 + fold(U[1]) * .38, n = fold(U[2]) * .55 + fold(U[3]) * .45; const v = hard * sqrt(e * plane) * (.092 * (w + .22) + .020 * n * ease(.08, .32, e)); return clamp(v, -.05, .065); }; // stiff: few folds and large ones

  // ---------- one blow
  const COL = .05, S0 = -3, H0 = -1.2, NS = 120, NH = 56, SLOPE = [1.5, 2.2, 1.15]; // strips across the blow; how steeply the sheet beside each kind of thing is dragged along
  // What strikes, and which way each place of the body goes for it. First touch() with every point that can be met, then fill(), then field(x, y, z) leaves in along: how far along n,
  // pack: the same with what is squeezed up behind the skin, side: sideways, short: by which share the body is shortened here, wave: how far it stands out beside the dent
  function crush(e, plan) {
    const nx = e.nx, nz = e.nz, ux = nz, uz = -nx, D = e.depth, slope = SLOPE[e.kind], tall = e.kind > 0, { seats } = plan, rows = tall ? 1 : NH;
    const half = e.kind === 1 ? 9 : max(e.kind === 2 ? .07 : .10, e.radius - .05 - .7 * D / slope), high = .16, F = { pack: 0, along: 0, side: 0, short: 0, wave: 0, t0: 9, half, high, slope, tall, ux, uz }, back = new Float32Array(NS * NH); let room = 0;
    // the face of the thing: how much later than its foremost line it reaches a place beside or above it
    const late = (s, h) => {
      const w = max(0, abs(s) - half) * (1 + (noise(s * 3 + 31, h * 2, 7.5) - .5) * .5), r = min(.05, half), l = abs(s) > half - r ? min(r, (abs(s) - half + r) ** 2 / (2 * r)) : 0;
      return (tall ? 0 : max(0, abs(h) - high) * 1.3 * (1 + (noise(s * 3, h * 2, 3.5) - .5) * .4)) + w * slope + l;
    };
    // the skin as the thing meets it: the foremost point of every upright strip (or, for something low, of every square)
    const skin = new Float32Array(NS * NH).fill(9);
    const touch = (x, y, z) => {
      const a = x - e.x, b = z - e.z, s = a * ux + b * uz, h = y - e.y, t = a * nx + b * nz, i = floor((s - S0) / COL), j = tall ? 0 : floor((h - H0) / COL); if (i < 0 || i >= NS || j < 0 || j >= NH) return;
      const k = j * NS + i; if (t < skin[k]) skin[k] = t; if (t < F.t0) { const u = t + late(s, h); if (u < F.t0) F.t0 = u; }
    };
    const fill = () => {
      for (let g = 0; g < 3; g++) for (let b = 0; b < rows; b++) for (let a = 1; a < NS - 1; a++) { const k = b * NS + a; if (skin[k] > 8) skin[k] = min(9, min(skin[k - 1], skin[k + 1]) + .03); } // strips without a point
      // how far the seats are behind the place that is struck: the body gives way only before them
      room = max(abs(nx) > .02 ? ((nx > 0 ? -seats.x : seats.x) - e.x) / nx : -9, abs(nz) > .02 ? ((nz > 0 ? seats.z0 : seats.z1) - e.z) / nz : -9, .05) - F.t0;
      // how far the skin goes in, strip by strip
      for (let b = 0; b < rows; b++) for (let a = 0; a < NS; a++) { const k = b * NS + a; if (skin[k] < 8) back[k] = min(room * .85, max(0, F.t0 + D - late((a + .5) * COL + S0, tall ? 0 : (b + .5) * COL + H0) - skin[k])); }
      smooth(skin, rows, tall ? 1 : 3); smooth(back, rows, tall ? 1 : 2);
    };
    const at = (L, s, h) => { // between the strips
      const a = clamp((s - S0) / COL - .5, 0, NS - 1.001), i = floor(a), u = a - i, b = tall ? 0 : clamp((h - H0) / COL - .5, 0, NH - 1.001), j = floor(b), v = b - j, k = j * NS + i, x = L[k] + (L[k + 1] - L[k]) * u; return v ? x + (L[k + NS] + (L[k + NS + 1] - L[k + NS]) * u - x) * v : x;
    };
    // the way of a point: along n, sideways, share by which the body is shortened here, wave beside the dent
    const reach = 2 * D + .22, side = half < 5 ? half + D / slope + .02 : 9;
    const field = (x, y, z, together = 0) => { // together: how far behind the skin things go with it as a whole: the lining of a door would come out through it otherwise
      const a = x - e.x, b = z - e.z, s = a * ux + b * uz, h = y - e.y, t = a * nx + b * nz; F.pack = F.along = F.side = F.short = F.wave = 0; if (t > F.t0 + reach + 1.2 || abs(s) > side + .45 || !tall && abs(h) > high + D / 1.3 + .4) return false;
      const k = min(8, at(skin, s, h)), d = at(back, s, h), into = max(0, t - k - together); let hit = false;
      if (d > .0005) { const Z = min(2 * d + .16, max(room - (k - F.t0), d * 1.45)), g = clamp(1 - into / Z, 0, 1), r = sqrt(g); F.along = d * g * r; F.short = min(.62, 1.5 * d / Z * r) * ease(0, .02, g); F.pack = max(F.along, d - .62 * into); /* what is packed behind the skin stays behind it */ hit = g > 0 || F.pack > 0; }
      if (side < 5) { // beside the dent the sheet is drawn towards it and stands out in a wave
        const w = max(0, abs(s) - half), l = D / slope; F.wave = ease(l * .75, l, w) * (1 - ease(l, l + .10 + D * .9, w)) * min(.022, D * .13);
        const pull = w < l ? w / max(l, .01) : max(0, 1 - (w - l) / (.25 + D)); F.side = -sign(s) * pull * D * .13 * ease(k + reach, k, t); hit = hit || F.wave > 1e-4 || abs(F.side) > 1e-4;
      }
      return hit;
    };
    return Object.assign(F, { touch, fill, field });
  }
  function* dent(B, e, limit = max(110000, min(128000, B.t + 8000))) { // however many blows there were, the next one still gets some triangles
    if (B.coarse) limit = 0;
    hard = .42 + .58 * ease(.10, .38, e.depth); // a light blow is taken up in front, what lies behind keeps its round shape
    const nx = e.nx, nz = e.nz, D = e.depth, { bonnet, fine = 1 } = B.plan, turnK = round(Math.atan2(nx, nz) / .7854) * .7854, dx = Math.sin(turnK), dz = Math.cos(turnK); // fine: a plan with few triangles to spare (bodies.js) has the large folds only
    const F = crush(e, B.plan), { touch, field } = F;
    { const { p, m, i: I } = B; for (let t = 0; t < B.t; t++) {
      if (B.kind[t] > MATTE || B.part[t] === INNER || B.gone[B.part[t]]) continue;
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; if (m[a] * nx + m[a + 2] * nz > .35) continue; // looks away
      touch(p[a], p[a + 1], p[a + 2]); touch(p[b], p[b + 1], p[b + 2]); touch(p[c], p[c + 1], p[c + 2]);
      if (abs(p[a] - p[b]) + abs(p[a + 1] - p[b + 1]) + abs(p[a + 2] - p[b + 2]) + abs(p[a] - p[c]) + abs(p[a + 1] - p[c + 1]) + abs(p[a + 2] - p[c + 2]) < .08) continue;
      touch((p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, (p[a + 2] + p[b + 2]) / 2); touch((p[b] + p[c]) / 2, (p[b + 1] + p[c + 1]) / 2, (p[b + 2] + p[c + 2]) / 2); touch((p[c] + p[a]) / 2, (p[c + 1] + p[a + 1]) / 2, (p[c + 2] + p[a + 2]) / 2);
      touch((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3);
    } }
    if (F.t0 > 8) return false;
    F.fill();
    yield; const { half, high, slope, tall, ux, uz } = F;
    // Triangles: first small enough, then cut along the edges of the dent and along the ridges of the folds. What a point needs to know for that is worked out once:
    // want: how long an edge may be there, short: by how much the body is shortened, turns: its place in the four families of folds
    const near = { list: [] }, sheet = i => B.c[i * 4 + 3] > 200 || PLASTIC.has(B.of[i]), hood = e.nz > .5 && !B.gone[P.bonnet] && bonnet;
    let want = new Float32Array(B.n * 1.3 | 0), short = new Float32Array(want.length), turns = new Float64Array(want.length * 4), asked = new Uint8Array(want.length);
    const ask = i => { // 0: nothing happens here
      if (i >= want.length) { const n = i * 1.4 | 0; want = grown(want, n); short = grown(short, n); turns = grown(turns, n * 4); asked = grown(asked, n); }
      if (asked[i]) return want[i]; asked[i] = 1; const o = i * 3, hit = field(B.p[o], B.p[o + 1], B.p[o + 2]), lid = hood && B.of[i] === P.bonnet; short[i] = F.short + (lid ? .1 : 0); if (!hit && !lid) return want[i] = 0;
      return want[i] = B.of[i] === INNER ? .12 : !sheet(i) ? .15 : F.short > .02 || F.wave > .002 || F.along > .003 ? fine > .5 ? .062 : .085 : lid ? .08 : 9;
    };
    const turnsOf = i => { if (asked[i] !== 2) { ask(i); asked[i] = 2; phases(B.q[i * 3], B.q[i * 3 + 1], B.q[i * 3 + 2], dx, dz); turns.set(U, i * 4); } };
    const ph = i => { turnsOf(i); const o = i * 4; U[0] = turns[o]; U[1] = turns[o + 1]; U[2] = turns[o + 2]; U[3] = turns[o + 3]; };
    for (let i = 0; i < B.n; i++) ask(i);
    for (let t = 0; t < B.t; t++) {
      if (B.kind[t] > MATTE || B.rim[t] || B.gone[B.part[t]] || STIFF.has(B.part[t])) continue; const a = B.i[t * 3], b = B.i[t * 3 + 1], c = B.i[t * 3 + 2]; if (want[a] || want[b] || want[c]) { near.list.push(t); continue; }
      const { p } = B, u = a * 3, v = b * 3, w = c * 3; if (abs(p[u] - p[v]) + abs(p[u + 1] - p[v + 1]) + abs(p[u + 2] - p[v + 2]) + abs(p[u] - p[w]) + abs(p[u + 1] - p[w + 1]) + abs(p[u + 2] - p[w + 2]) < .15) continue; // a big one may have the blow in its middle
      if (field((p[u] + p[v] + p[w]) / 3, (p[u + 1] + p[v + 1] + p[w + 1]) / 3, (p[u + 2] + p[v + 2] + p[w + 2]) / 3)) near.list.push(t);
    }
    yield;
    const small = (a, b) => {
      const u = a * 3, v = b * 3, { p } = B, l = (p[u] - p[v]) ** 2 + (p[u + 1] - p[v + 1]) ** 2 + (p[u + 2] - p[v + 2]) ** 2; if (l < .0038) return 0; const x = ask(a), y = ask(b); let w = min(x || 9, y || 9);
      if (w > 8 && l > .01) { field((p[u] + p[v]) / 2, (p[u + 1] + p[v + 1]) / 2, (p[u + 2] + p[v + 2]) / 2); if (F.short > .02 || F.wave > .002 || F.along > .003) w = sheet(a) ? fine > .5 ? .062 : .085 : .15; } return l > w * w ? .5 : 0;
    };
    const all = near.list; let more = all; for (let k = 0; k < 4; k++) { more = cutEdges(B, near, small, limit, more, all); if (!more.length) break; yield; } // an edge that was short enough stays so: only what was cut is looked at again
    const between = (u, v) => { const k = Math.ceil(min(u, v) + 1e-6); if (k >= max(u, v)) return 0; const s = (k - u) / (v - u); return s < .18 || s > .82 ? 0 : s; };
    const across = (u, v, w) => { if ((u - w) * (v - w) >= 0) return 0; const s = (w - u) / (v - u); return s < .14 || s > .86 ? 0 : s; };
    const off = i => abs((B.p[i * 3] - e.x) * ux + (B.p[i * 3 + 2] - e.z) * uz) - half, over = i => abs(B.p[i * 3 + 1] - e.y) - high;
    if (half < 5) cutEdges(B, near, (a, b) => { if (!sheet(a)) return 0; const u = off(a), v = off(b); return across(u, v, 0) || across(u, v, D / slope); }, limit, all, all); // where the thing's own edge was, and where the dragged sheet ends
    if (!tall) cutEdges(B, near, (a, b) => { if (!sheet(a)) return 0; const u = over(a), v = over(b); return across(u, v, 0) || across(u, v, D / 1.3); }, limit, all, all);
    const tentAt = i => (-B.q[i * 3 + 2] + bonnet.hinge) / (bonnet.hinge - bonnet.lock) - middle(B.q[i * 3], e), wavy = x => x * 7.4 + noise(x * 2, 4.4, 1) + .3;
    if (hood) {
      cutEdges(B, near, (a, b) => B.of[a] === P.bonnet && B.of[b] === P.bonnet ? across(tentAt(a), tentAt(b), 0) : 0, limit, all, all);
      cutEdges(B, near, (a, b) => B.of[a] !== P.bonnet || B.q[a * 3 + 2] + B.q[b * 3 + 2] > 2 * bonnet.lock + .5 ? 0 : between(wavy(B.q[a * 3]), wavy(B.q[b * 3])), limit, all, all);
    }
    yield;
    more = all; if (D > .015) for (let k = 0; k < 4; k++) { // the ridges of all families, one a round
      more = cutEdges(B, near, (a, b) => {
        if (!sheet(a)) return 0; ask(a); ask(b); const f = (short[a] + short[b]) / 2; if (f < .03) return 0; turnsOf(a); turnsOf(b); const n = D > .05 && f > .14 && fine > .5 ? 4 : 2;
        for (let w = 0; w < n; w++) { const r = between(turns[a * 4 + w], turns[b * 4 + w]); if (r) return r; } return 0;
      }, limit, more, all); if (!more.length) break; yield;
    }

    const N = B.n, move = new Float32Array(N * 3), hit = new Uint8Array(N), { p, m, q } = B, stiff = new Map();
    let lock = 0, crest = 0; if (hood) for (let i = 0; i < N; i++) if (B.of[i] === P.bonnet && abs(tentAt(i)) < .12) crest = max(crest, p[i * 3 + 1]); // how high the lid already stands along its fold
    if (hood) for (let s = -.3; s < .31; s += .1) { field(s, bonnet.y, bonnet.lock); lock += F.along / 7; }
    const plain = fine < .5, locks = plain && hood ? Array.from({ length: 13 }, (_, i) => { field(i * .15 - .9, bonnet.y, bonnet.lock); return F.along; }) : null; // how far the front edge of the lid goes in, across the car
    for (let i = 0; i < N; i++) {
      const o = i * 3, w = B.of[i], x = p[o], y = p[o + 1], z = p[o + 2]; if (B.gone[w]) continue;
      if (STIFF.has(w)) { let L = stiff.get(w); if (!L) stiff.set(w, L = []); L.push(i); continue; }
      if (plain && w === P.bonnet && lock > .004) { // other cars (bodies.js): one ridge, two calm halves, the hinges hold, the front edge stays low
        const long = bonnet.hinge - bonnet.lock, f = clamp((bonnet.hinge - q[o + 2]) / long, 0, 1), u = clamp((q[o] + .9) / .15, 0, 11.99), k = floor(u), a = max(locks[k] + (locks[k + 1] - locks[k]) * (u - k), lock * .8) * f, r = middle(q[o], e), tent = f < r ? f / r : (1 - f) / (1 - r);
        const high = min(.32, sqrt(max(0, (long / 2) ** 2 - ((long - lock) / 2) ** 2)) * (.26 + .34 * ease(.10, .40, lock))), up = e.kind === 2 ? high * (.35 + .65 * f) * max(0, 1 - abs(q[o] - e.x) / .72) * min(1, f * 1.6) : high * tent;
        field(x, y, z); ph(i); const was = stand(B.squeeze[i], .5); B.squeeze[i] = min(.7, B.squeeze[i] + min(.4, lock * .5)); move[o] = nx * a * .8 - q[o] * min(.24, lock * .55) * f * (e.kind === 2 ? 1 : .35); /* a sheet that folds gets narrower */ move[o + 1] = min(up, max(0, .34 - (y - q[o + 1]))) + (stand(B.squeeze[i], .5) - was) * .30 * max(.3, hemmed(B, i)); move[o + 2] = nz * a; hit[i] = 1; continue;
      }
      if (w === P.bonnet && lock > .004) { // held by its hinges behind and its lock in front it folds across the middle, straight, like a tent
        const long = bonnet.hinge - bonnet.lock, f = clamp((bonnet.hinge - q[o + 2]) / long, 0, 1), top = rise(long, lock), r = middle(q[o], e), tent = f < r ? f / r : (1 - f) / (1 - r);
        field(x, y, z); const front = f * f, a = lock * f * (1 - front) + max(F.along, lock * f) * front, short = min(.5, F.short + lock * .25); ph(i); const was = stand(B.squeeze[i], .5); B.squeeze[i] = min(.7, B.squeeze[i] + short);
        move[o] = nx * a * .8; move[o + 1] = top * (e.kind === 2 ? tent * (1.15 - 1.1 * min(1, abs(q[o] - e.x) / .6)) : tent) // a wall folds it straight across, a pole along the middle
          + (e.kind === 2 ? 0 : (crest - y) * tent * tent * ease(.05, .3, lock)) + (stand(B.squeeze[i], .5) - was) * (.3 + .7 * f) * max(.6, hemmed(B, i)) + lock * .09 * (fold(wavy(q[o])) + .2) * ease(.70, 1, f); // its front edge buckles too
        move[o + 2] = nz * a; hit[i] = 1; continue;
      }
      const lining = q[o] * nx < -.35 && (w === P.doorL || w === P.doorR) && !sheet(i); /* of the door that is struck: a blow from ahead or on the other side leaves it where it is */ if (!field(x, y, z, lining ? .14 : B.plan.lined && w === SHELL && !sheet(i) ? B.plan.lined : 0)) continue; hit[i] = 1;
      const a = m[o], b = m[o + 1], c = m[o + 2], plane = 1 - (a * nx + c * nz) ** 2, soft = lining ? 0 : w === INNER ? .30 : B.c[i * 4 + 3] < 200 && w >= SKINS && abs(q[o]) < .80 ? .35 : PLASTIC.has(w) ? .7 : 1; let lift = 0;
      if (F.short > .004) { ph(i); const was = B.squeeze[i], e1 = min(.75, was + F.short), K = max(.015, plane); lift = (stand(e1, K) - stand(was, K)) * soft * hemmed(B, i); B.squeeze[i] = e1; }
      if (F.wave) lift += F.wave * soft * (.4 + 1.2 * noise(q[o] * 6, q[o + 1] * 6, q[o + 2] * 6)) * (1 - plane * .6);
      const go = plain && !sheet(i) && !lining ? F.pack : F.along; move[o] = nx * go + ux * F.side + a * lift; move[o + 1] = b * lift; move[o + 2] = nz * go + uz * F.side + c * lift;
    }
    yield;
    for (const [w, L] of stiff) {
      let cx = 0, cy = 0, cz = 0; for (const i of L) { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; } cx /= L.length; cy /= L.length; cz /= L.length;
      const go = (s, h) => { field(cx + ux * s, cy + h, cz + uz * s); return F.along; }, r = .09, d0 = go(0, 0), s0 = F.side, yaw = clamp((go(r, 0) - go(-r, 0)) / (2 * r), -.5, .5), tip = clamp((go(0, r) - go(0, -r)) / (2 * r), -.4, .4) - (tall ? min(.25, d0 * .8) * (hash(w, B.t, 3) - .3) : 0);
      if (abs(d0) + abs(s0) + abs(yaw) + abs(tip) < 1e-4) continue;
      for (const i of L) { const o = i * 3, a = p[o] - cx, h = p[o + 1] - cy, c = p[o + 2] - cz, s = a * ux + c * uz, d = d0 + s * yaw + h * tip, u = a * nx + c * nz, v = s0 - u * yaw; hit[i] = 1; move[o] = nx * d + ux * v; move[o + 1] = -u * tip; move[o + 2] = nz * d + uz * v; }
    }
    turn(B, hit, () => { for (let i = 0; i < N; i++) if (hit[i]) { const o = i * 3; p[o] += move[o]; p[o + 1] = max(.03, p[o + 1] + move[o + 1]); p[o + 2] += move[o + 2]; } });
    return true;
  }
  // The blow in a hurry, for the pictures until the bench has done it well: how far each point of what pack gave will go, with the wide folds, but nothing is cut. In one go on the page.
  // Nothing moves yet: metal takes a tenth of a second to fold, move() does it bit by bit. rec: { n, i: which points, d: their way, m: how their normals change, far: the longest way in }
  const PAGE = 2048, WHOLE = Uint8Array.from({ length: 32 }, (_, w) => STIFF.has(w) ? 1 : 0);
  function push(pack_, e, off, plan = COUPE) {
    const { points, of, hem, count: n } = pack_, f = new Float32Array(points), h = new Int16Array(points), c = new Int8Array(points), F = crush(e, plan), { touch, field, ux, uz } = F, { nx, nz } = e, { bonnet } = plan, sum = new Float64Array(80), way = [];
    const hood = nz > .5 && !off[P.bonnet], long = bonnet.hinge - bonnet.lock, tentAt = (x, z) => { const u = clamp((bonnet.hinge - z) / long, 0, 1), r = middle(x, e); return u < r ? u / r : (1 - u) / (1 - r); }; let crest = 0;
    const turnK = round(Math.atan2(nx, nz) / .7854) * .7854, dx = Math.sin(turnK), dz = Math.cos(turnK), rec = { n: 0, i: new Int32Array(n), d: new Float32Array(n * 3), m: null, far: 0, lid: P.bonnet }, soft = i => of[i] >= SKINS ? .75 : .22 + .78 * ease(0, 150, hem[i]);
    const go = (i, x, y, z) => { if (abs(x) + abs(y) + abs(z) < 2e-4) return; const k = rec.n++ * 3; rec.i[rec.n - 1] = i; rec.d[k] = x; rec.d[k + 1] = y; rec.d[k + 2] = z; const l = x * nx + z * nz; if (l > rec.far) rec.far = l; };
    for (let i = 0; i < n; i++) {
      const w = of[i], o = i * 12; if (w === INNER || off[w]) continue; const x = f[o], y = f[o + 1], z = f[o + 2];
      if (WHOLE[w]) { const k = w * 4; sum[k] += x; sum[k + 1] += y; sum[k + 2] += z; sum[k + 3]++; } else if (hood && w === P.bonnet && y > crest && tentAt(f[o + 6], f[o + 8]) > .8) crest = y;
      if (h[i * 24 + 6] * nx + h[i * 24 + 8] * nz < 11400) touch(x, y, z);
    }
    if (F.t0 > 8) return rec; F.fill(); hard = .42 + .58 * ease(.10, .38, e.depth);
    let lock = 0; if (hood) for (let s = -.3; s < .31; s += .1) { field(s, bonnet.y, bonnet.lock); lock += F.along / 7; }
    const top = rise(long, lock);
    for (let w = 0; w < 20; w++) if (sum[w * 4 + 3]) { const m = sum[w * 4 + 3], x = sum[w * 4] / m, y = sum[w * 4 + 1] / m, z = sum[w * 4 + 2] / m; field(x, y, z); way[w] = [nx * F.along + ux * F.side, nz * F.along + uz * F.side]; }
    const was = i => max(0, c[i * 48 + 43]) / 317, more = (i, by) => { const o = i * 48 + 43; c[o] = min(127, max(c[o], 0) + by * 317); }; // how far it has been squeezed before, as Out.put writes it
    for (let i = 0; i < n; i++) {
      const w = of[i], o = i * 12; if (off[w]) continue; const x = f[o], y = f[o + 1], z = f[o + 2];
      if (WHOLE[w]) { go(i, way[w][0], 0, way[w][1]); continue; }
      if (w === P.bonnet && lock > .004) {
        const q = f[o + 6], u = clamp((bonnet.hinge - f[o + 8]) / long, 0, 1), tent = tentAt(q, f[o + 8]); field(x, y, z); const a = lock * u * (1 - u * u) + max(F.along, lock * u) * u * u, sh = min(.5, F.short + lock * .25), e0 = was(i); phases(q, f[o + 7], f[o + 8], dx, dz);
        go(i, nx * a * .8, top * (e.kind === 2 ? tent * (1.15 - 1.1 * min(1, abs(q - e.x) / .6)) : tent) + (e.kind === 2 ? 0 : (crest - y) * tent * tent * ease(.05, .3, lock)) + (stand(min(.7, e0 + sh), .5) - stand(e0, .5)) * (.3 + .7 * u) * max(.6, soft(i)), nz * a); more(i, sh); continue;
      }
      const lining = f[o + 6] * nx < -.35 && (w === P.doorL || w === P.doorR) && c[i * 48 + 23] >= 0; /* its alpha is below 128 */ if (!field(x, y, z, lining ? .14 : 0)) continue;
      let lift = 0; const a = h[i * 24 + 6] / 32767, b = h[i * 24 + 7] / 32767, g = h[i * 24 + 8] / 32767;
      if (F.short > .02 && !lining) { const e0 = was(i), K = max(.015, 1 - (a * nx + g * nz) ** 2); phases(f[o + 6], f[o + 7], f[o + 8], dx, dz); lift = (stand(min(.75, e0 + F.short), K) - stand(e0, K)) * (w === INNER ? .30 : PLASTIC.has(w) ? .7 : 1) * soft(i); more(i, F.short); }
      go(i, nx * F.along + ux * F.side + a * lift, b * lift, nz * F.along + uz * F.side + g * lift);
    }
    return rec;
  }
  // How the normals of these points turn: by as much as the triangles round them will. Before anything has moved
  function lean(pack_, rec) {
    const f = new Float32Array(pack_.points), h = new Int16Array(pack_.points), at = new Int32Array(pack_.count), A = new Float32Array(rec.n * 3), B = new Float32Array(rec.n * 3), { d } = rec, p = [0, 0, 0], q = new Float64Array(18); rec.m = new Float32Array(rec.n * 3);
    for (let k = 0; k < rec.n; k++) at[rec.i[k]] = k + 1;
    for (let L = 0; L < 2; L++) { const I = pack_.lists[L].index; for (let t = 0; t < I.length; t += 3) {
      p[0] = at[I[t]]; p[1] = at[I[t + 1]]; p[2] = at[I[t + 2]]; if (!(p[0] | p[1] | p[2])) continue;
      for (let e = 0; e < 3; e++) { const o = I[t + e] * 12, k = (p[e] - 1) * 3; for (let s = 0; s < 3; s++) { q[e * 3 + s] = f[o + s]; q[9 + e * 3 + s] = f[o + s] + (k < 0 ? 0 : d[k + s]); } }
      for (let w = 0; w < 18; w += 9) { const x0 = q[w + 3] - q[w], y0 = q[w + 4] - q[w + 1], z0 = q[w + 5] - q[w + 2], x1 = q[w + 6] - q[w], y1 = q[w + 7] - q[w + 1], z1 = q[w + 8] - q[w + 2], X = y0 * z1 - z0 * y1, Y = z0 * x1 - x0 * z1, Z = x0 * y1 - y0 * x1, T = w ? B : A; for (let e = 0; e < 3; e++) if (p[e]) { const k = (p[e] - 1) * 3; T[k] += X; T[k + 1] += Y; T[k + 2] += Z; } }
    } }
    for (let k = 0; k < rec.n; k++) {
      const o = k * 3, u = rec.i[k] * 24 + 6; let ax = A[o], ay = A[o + 1], az = A[o + 2], bx = B[o], by = B[o + 1], bz = B[o + 2]; const la = hypot(ax, ay, az), lb = hypot(bx, by, bz); if (la < 1e-10 || lb < 1e-10) continue; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb;
      const D = ax * bx + ay * by + az * bz; if (D < -.9) continue; const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, x = h[u], y = h[u + 1], z = h[u + 2], s = (cx * x + cy * y + cz * z) / (1 + D);
      rec.m[o] = x * D + cy * z - cz * y + cx * s - x; rec.m[o + 1] = y * D + cz * x - cx * z + cy * s - y; rec.m[o + 2] = z * D + cx * y - cy * x + cz * s - z;
    }
  }
  // From the share a of the blow to the share b. What is struck goes in front first: a point waits until the thing has come as far as it. The lid holds until a quarter is done, then it buckles
  const share = (p, long, far) => p >= 1 ? 1 : long < 1e-4 ? p : max(0, min(1, (long - (1 - p) * far) / long)), late = p => p >= 1 ? 1 : ease(.22, 1, p);
  function move(pack_, rec, a, b, dirty) {
    const f = new Float32Array(pack_.points), h = new Int16Array(pack_.points), { of } = pack_, { i: I, d, m, far } = rec;
    for (let k = 0; k < rec.n; k++) {
      const i = I[k], o = k * 3, long = hypot(d[o], d[o + 2]), lid = of[i] === rec.lid, s = lid ? late(b) - late(a) : share(b, long, far) - share(a, long, far); if (s <= 0) continue; const u = i * 12, v = i * 24 + 6;
      f[u] += d[o] * s; f[u + 1] = max(.03, f[u + 1] + d[o + 1] * s); f[u + 2] += d[o + 2] * s; dirty[i / PAGE | 0] = 1;
      if (m) for (let q = 0; q < 3; q++) h[v + q] = clamp(h[v + q] + m[o + q] * s, -32767, 32767);
    }
  }
  // where the lid folds, as a share of its length, and how high the fold stands when the lock comes nearer
  const middle = (x, e) => .52 + (noise(x * 1.5 + 9, 3.3, 1.7) - .5) * .12 - (e.kind === 2 ? abs(x - e.x) * .24 : 0);
  const rise = (long, lock) => sqrt(max(0, (long / 2) ** 2 - ((long - lock) / 2) ** 2)) * (.30 + .52 * ease(.10, .40, lock)); // a short push only bows it: the sheet gives way at its front edge first
  function smooth(L, rows, times) { // what sticks out by itself, a sill or a fin, must not tear the sheet beside it
    for (let g = 0; g < times; g++) for (let way = 0; way < (rows > 1 ? 2 : 1); way++) {
      const d = way ? NS : 1, was = L.slice(0, rows * NS);
      for (let b = way ? 1 : 0; b < rows - (way ? 1 : 0); b++) for (let a = 1; a < NS - 1; a++) { const k = b * NS + a; if (was[k] < 8 && was[k - d] < 8 && was[k + d] < 8) L[k] = was[k] * .5 + (was[k - d] + was[k + d]) * .25; }
    }
  }
  const hemmed = (B, i) => B.of[i] >= SKINS ? .75 : .22 + .78 * ease(0, 150, B.hem[i]);

  // Cuts edges of the triangles in list. where(a, b): the share of the way from a to b where to cut, 0: not. It must go by the places of the two points alone, so that neighbours
  // cut at the same spot and no gap opens. New triangles join all; gives back those that were cut and their pieces
  function cutEdges(B, near, where, limit, list, all) {
    const L = list, T = L.length, cut = [], big = T * 1.6 | 0; if (!near.mid || near.mid.size < big * 1.5) { near.mid = new Pairs(big); near.twin = new Pairs(big); }
    const mid = near.mid.clear(), twin = near.twin.clear(); 
    const split = (a, b) => {
      if (B.twin[a] > B.twin[b] || B.twin[a] === B.twin[b] && a > b) { const c = a; a = b; b = c; } const h = mid.at(a, b); if (mid.a[h] !== -1) return mid.v[h];
      const s = where(a, b); let k = -1; if (s) { k = B.point(a, b, s); const g = twin.at(B.twin[a], B.twin[b]); if (twin.a[g] === -1) { B.twin[k] = B.twins; twin.put(g, B.twin[a], B.twin[b], B.twins++); } else B.twin[k] = twin.v[g]; } mid.put(h, a, b, k); return k;
    };
    for (let j = 0; j < T; j++) {
      if (B.t >= limit) break; const t = L[j], o = t * 3, a = B.i[o], b = B.i[o + 1], c = B.i[o + 2], x = split(a, b), y = split(b, c), z = split(c, a), n = (x >= 0) + (y >= 0) + (z >= 0); if (!n) continue; cut.push(t);
      const K = B.kind[t], w = B.part[t], r = B.rim[t], set = (u, v, s) => { B.i[o] = u; B.i[o + 1] = v; B.i[o + 2] = s; }, more = (u, v, s) => { cut.push(B.t); all.push(B.t); B.triangle(u, v, s, K, w, r); };
      if (n === 3) { set(a, x, z); more(x, b, y); more(z, y, c); more(x, y, z); }
      else if (n === 1) { if (x >= 0) { set(a, x, c); more(x, b, c); } else if (y >= 0) { set(a, b, y); more(a, y, c); } else { set(a, b, z); more(z, b, c); } }
      else if (x < 0) { set(a, b, y); more(a, y, z); more(z, y, c); } else if (y < 0) { set(a, x, z); more(x, b, c); more(x, c, z); } else { set(b, y, x); more(x, y, c); more(x, c, a); }
    }
    return cut;
  }

  // Moves points and turns their normals as the triangles round them turn. Where faces now meet at a sharp ridge each side gets points of its own, and the paint cracks
  const RIDGE = .925; // cosine of the angle from which a bend is a ridge
  function turn(B, hit, move) {
    const G = B.twins, was = new Float32Array(G * 3), now = new Float32Array(G * 3), area = new Float32Array(G), before = new Float32Array(G), { p, i: I, twin } = B, list = [];
    for (let t = 0; t < B.t; t++) if (hit[I[t * 3]] | hit[I[t * 3 + 1]] | hit[I[t * 3 + 2]]) list.push(t);
    const n = list.length, F0 = new Float32Array(n * 3), F1 = new Float32Array(n * 3);
    const sum = (F, A, own) => { for (let j = 0; j < n; j++) {
      const o = list[j] * 3, u = I[o] * 3, v = I[o + 1] * 3, w = I[o + 2] * 3, x0 = p[v] - p[u], y0 = p[v + 1] - p[u + 1], z0 = p[v + 2] - p[u + 2], x1 = p[w] - p[u], y1 = p[w + 1] - p[u + 1], z1 = p[w + 2] - p[u + 2], x = y0 * z1 - z0 * y1, y = z0 * x1 - x0 * z1, z = x0 * y1 - y0 * x1, l = sqrt(x * x + y * y + z * z);
      own[j * 3] = x; own[j * 3 + 1] = y; own[j * 3 + 2] = z; if (l > 0) for (let e = 0; e < 3; e++) { const g = twin[I[o + e]], k = g * 3; F[k] += x; F[k + 1] += y; F[k + 2] += z; A[g] += l; } } };
    sum(was, before, F0); move(); sum(now, area, F1);
    const done = new Uint8Array(B.n), old = new Float32Array(B.m), sharp = new Uint8Array(G);
    for (let g = 0; g < G; g++) if (area[g] > 0) { const s = (1 - hypot(now[g * 3], now[g * 3 + 1], now[g * 3 + 2]) / area[g]) - (1 - hypot(was[g * 3], was[g * 3 + 1], was[g * 3 + 2]) / (before[g] || 1)); sharp[g] = clamp(s * 1250, 0, 255); }
    // the shortest turn that takes a to b, applied to the normal that point i had
    const spin = (i, k, ax, ay, az, bx, by, bz) => {
      const la = hypot(ax, ay, az), lb = hypot(bx, by, bz), m = B.m, o = i * 3, r = k * 3; if (la < 1e-12 || lb < 1e-12) return; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb; const d = ax * bx + ay * by + az * bz; if (d < -.98) { m[r] = bx; m[r + 1] = by; m[r + 2] = bz; return; }
      const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, x = old[o], y = old[o + 1], z = old[o + 2], s = (cx * x + cy * y + cz * z) / (1 + d), u = x * d + cy * z - cz * y + cx * s, v = y * d + cz * x - cx * z + cy * s, w = z * d + cx * y - cy * x + cz * s, l = 1 / (hypot(u, v, w) || 1); m[r] = u * l; m[r + 1] = v * l; m[r + 2] = w * l;
    };
    const cross = new Map(); // triangles round the points of a ridge
    for (let j = 0; j < n; j++) for (let e = 0; e < 3; e++) {
      const i = I[list[j] * 3 + e], g = twin[i], o = g * 3;
      if (sharp[g] > 40 && B.kind[list[j]] === GLOSS) { let L = cross.get(g); if (!L) cross.set(g, L = []); L.push(j * 3 + e); }
      if (done[i]) continue; done[i] = 1; const h = i * 4 + 2; B.hurt[h] = max(B.hurt[h], sharp[g] * (B.hem[i] < 16 ? .3 : 1)); /* a rolled edge holds its paint */ spin(i, i, was[o], was[o + 1], was[o + 2], now[o], now[o + 1], now[o + 2]);
    }
    for (const L of cross.values()) { // faces that look nearly the same way make one side of the ridge
      const sides = [];
      for (const c of L) {
        const j = (c / 3 | 0) * 3, x = F1[j], y = F1[j + 1], z = F1[j + 2], l = hypot(x, y, z); if (l < 1e-10) continue; let S = null, best = RIDGE;
        for (const s of sides) { const d = (s.x * x + s.y * y + s.z * z) / (l * hypot(s.x, s.y, s.z)); if (d > best) { best = d; S = s; } }
        if (!S) sides.push(S = { x: 0, y: 0, z: 0, a: 0, b: 0, c: 0, L: [] }); S.x += x; S.y += y; S.z += z; S.a += F0[j]; S.b += F0[j + 1]; S.c += F0[j + 2]; S.L.push(c);
      }
      if (sides.length < 2) continue;
      for (const s of sides) { const own = new Map(), g = B.twins++; for (const c of s.L) { const o = list[c / 3 | 0] * 3 + c % 3, i = B.i[o]; let k = own.get(i); if (k === undefined) { k = B.copy(i); B.twin[k] = g; spin(i, k, s.a, s.b, s.c, s.x, s.y, s.z); own.set(i, k); } B.i[o] = k; } }
    }
  }

  // ---------- one scrape along the body. Only what stands out farthest is touched: arches, the edge of a door, its handle
  function* scrape(B, S, tint, stick = .5, limit = 116000) {
    const l = hypot(S.x1 - S.x0, S.z1 - S.z0), mx = (S.x0 + S.x1) / 2, mz = (S.z0 + S.z1) / 2, flank = l > .3 ? abs(S.z1 - S.z0) > abs(S.x1 - S.x0) : abs(mx) > .70 && abs(mz) < 1.9, out = flank ? [sign(mx) || 1, 0] : [0, sign(mz) || 1], w = max(.04, S.width), deep = clamp(S.deep, 0, 1);
    const a0 = flank ? min(S.z0, S.z1) : min(S.x0, S.x1), a1 = flank ? max(S.z0, S.z1) : max(S.x0, S.x1), pad = l > .3 ? .05 : w * .5, y0 = flank ? (S.z0 < S.z1 ? S.y0 : S.y1) : S.x0 < S.x1 ? S.y0 : S.y1, y1 = S.y0 + S.y1 - y0, tol = .012 + .05 * deep, dir = l > .3 || flank ? [flank ? 0 : 127, 0, flank ? 127 : 0] : [0, 0, 0]; // struck without sliding: no direction. Along the flank something always slides, one of the two is driving
    const along = (x, z) => flank ? z : x, proud = (x, z) => x * out[0] + z * out[1], high = a => y0 + (y1 - y0) * clamp((a - a0) / max(.01, a1 - a0), 0, 1) + (noise(a * 4, 2.5, 8.1) - .5) * .02, H = l > .3 ? w * .5 + .02 : max(.06, w * .28);
    const far = new Float32Array(120).fill(-9), strip = a => clamp(floor((a + 3) * 20), 0, 119);
    const inside = (x, y, z, r) => { const a = along(x, z); return a > a0 - pad - r && a < a1 + pad + r && abs(y - high(a)) < H + r; }, near = { list: [] };
    for (let t = 0; t < B.t; t++) {
      if (B.kind[t] !== GLOSS || B.gone[B.part[t]]) continue; const { p, m } = B, a = B.i[t * 3] * 3, b = B.i[t * 3 + 1] * 3, c = B.i[t * 3 + 2] * 3; if (m[a] * out[0] + m[a + 2] * out[1] < .1) continue;
      const x = (p[a] + p[b] + p[c]) / 3, y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3, r = max(abs(p[a] - x), abs(p[a + 1] - y), abs(p[a + 2] - z), abs(p[b] - x), abs(p[b + 1] - y), abs(p[b + 2] - z)); if (!inside(x, y, z, r)) continue; near.list.push(t); const k = strip(along(x, z)); far[k] = max(far[k], proud(x, z));
    }
    const lean = l > .3 ? .008 : .03; // what slides past is stiff: it touches the arches before the door between them
    yield; for (let g = 0; g < (l > .3 ? 14 : 2); g++) for (let k = 1; k < 119; k++) far[k] = max(far[k], far[k - 1] - lean, far[k + 1] - lean);
    const deepAt = (x, y, z) => { const a = along(x, z); if (!inside(x, y, z, 0)) return 0; const f = clamp((a + 3) * 20 - .5, 0, 118.9), i = floor(f), top = far[i] + (far[i + 1] - far[i]) * (f - i), low = (top - proud(x, z)) / tol; if (low > 1) return 0; const ends = l > .3 ? ease(a0 - pad, a0 + min(.25, l * .3), a) * ease(a1 + pad, a1 - min(.15, l * .2), a) : (1 - ease(.25, 1, abs(a - (a0 + a1) / 2) / pad)) * (.35 + .95 * noise(x * 11 + 3, y * 13, z * 11)); return deep * (1 - ease(.4, 1, low)) * (1 - ease(.35, 1, abs(y - high(a)) / H * (.85 + .4 * noise(a * 9, y * 9, 6.6)))) * ends; };
    let more = near.list; for (let k = 0; k < 4; k++) { more = cutEdges(B, near, (a, b) => { const { p } = B, u = a * 3, v = b * 3, d = (p[u] - p[v]) ** 2 + (p[u + 1] - p[v + 1]) ** 2 + (p[u + 2] - p[v + 2]) ** 2; return d > .0016 && inside((p[u] + p[v]) / 2, (p[u + 1] + p[v + 1]) / 2, (p[u + 2] + p[v + 2]) / 2, .02) ? .5 : 0; }, limit, more, near.list); if (!more.length) break; yield; }
    const done = new Uint8Array(B.n);
    for (const t of near.list) for (let e = 0; e < 3; e++) {
      const i = B.i[t * 3 + e], o = i * 3, h = i * 4; if (done[i]) continue; done[i] = 1; const d = deepAt(B.p[o], B.p[o + 1], B.p[o + 2]); const any = d > .003;
      if (any || !B.hurt[h]) for (let j = 0; j < 3; j++) { B.way[h + j] = dir[j]; B.tint[h + j] = tint[j]; }
      if (any) { B.hurt[h] = max(B.hurt[h], d * 255); B.hurt[h + 1] = max(B.hurt[h + 1], min(1, d * 1.6) * stick * 255); }
    }
    return true;
  }

  // ---------- for the graphics chip: one list of points of 48 bytes: place, normal, colour, place when new, hurt, way, tint
  const STRIDE = 48;
  class Row { constructor(n = 6000) { this.a = new Uint32Array(n); this.n = 0; } push3(a, b, c) { if (this.n + 3 > this.a.length) this.a = grown(this.a, this.a.length * 2); const k = this.n; this.a[k] = a; this.a[k + 1] = b; this.a[k + 2] = c; this.n = k + 3; } done() { return this.a.slice(0, this.n); } }
  class Out {
    constructor(n) { this.n = 0; this.size(n); }
    size(n) { const b = new ArrayBuffer(n * STRIDE); if (this.b) new Uint8Array(b).set(new Uint8Array(this.b, 0, this.n * STRIDE)); this.b = b; this.f = new Float32Array(b); this.h = new Int16Array(b); this.u = new Uint8Array(b); this.s = new Int8Array(b); this.cap = n; }
    put(B, i, x, y, z, a, b, c, col, alpha) {
      if (this.n === this.cap) this.size(Math.ceil(this.cap * 1.4) + 256);
      const k = this.n++, o = k * 12, h = k * 24, u = k * 48, q = i * 3, w = i * 4, { f, u: U } = this;
      f[o] = x; f[o + 1] = y; f[o + 2] = z; this.h[h + 6] = a * 32767; this.h[h + 7] = b * 32767; this.h[h + 8] = c * 32767;
      const from = col || B.c, at = col ? 0 : w; U[u + 20] = from[at]; U[u + 21] = from[at + 1]; U[u + 22] = from[at + 2]; U[u + 23] = alpha < 0 ? B.c[w + 3] : alpha;
      f[o + 6] = B.q[q]; f[o + 7] = B.q[q + 1]; f[o + 8] = B.q[q + 2];
      for (let j = 0; j < 4; j++) { U[u + 36 + j] = col ? j === 3 ? B.hurt[w + 3] : 0 : B.hurt[w + j]; this.s[u + 40 + j] = j === 3 ? min(1, B.squeeze[i] * 2.5) * 127 : B.way[w + j]; U[u + 44 + j] = B.tint[w + j]; }
      return k;
    }
    done() { return this.b.slice(0, this.n * STRIDE); }
  }
  const turnAbout = (h, angle) => { // -> function(x, y, z, out): turned about the hinge; w 0: a direction only
    const [a, b, c] = h.axis, s = Math.sin(angle), k = Math.cos(angle), r = 1 - k, [X, Y, Z] = h.at;
    return (x, y, z, out, w) => { if (w) { x -= X; y -= Y; z -= Z; } const d = (a * x + b * y + c * z) * r; out[0] = x * k + (b * z - c * y) * s + a * d + (w ? X : 0); out[1] = y * k + (c * x - a * z) * s + b * d + (w ? Y : 0); out[2] = z * k + (a * y - b * x) * s + c * d + (w ? Z : 0); };
  };
  // One list out of those of all parts, first what the driver sees. runs: part, where it begins, how long, three by three: so that the page can take a part off the car at once
  function join(two) {
    const runs = []; let n = 0, seen = 0;
    two.forEach((L, k) => { L.forEach((q, w) => { runs.push(w, n, q.n); n += q.n; }); if (!k) seen = n; });
    const index = new Uint32Array(n); let j = 0; for (const L of two) L.forEach(q => { index.set(q.a.subarray(0, q.n), runs[j + 1]); j += 3; });
    return { index, seen, runs };
  }
  const LID = .4; // folded, a bonnet stands open less than a whole one would
  const BACK = [[17, 17, 19], [12, 12, 13], [8, 8, 9], [5, 5, 6]], /* the inner sheet: darker the farther in */ CRUMB = [150, 176, 166];
  // S: { part, open, lean, glass } as in damage.js, and place: for parts that have come off the point their body on the road turns about
  function pack(B, S) {
    const N = B.n, T = B.t, { p, m, i: I, plan } = B, near = w => { const k = plan.sits && plan.sits[w]; return k !== undefined && state(k) > 1 && state(w) < 2 ? k : w; }, out = new Out(N + 12000), at = new Int32Array(N).fill(-1), lists = KINDS.map(() => [[], []]), row = (L, w) => L[w] || (L[w] = new Row(600)), v = [0, 0, 0], pieces = new Map(), moved = [], state = w => w < 20 ? S.part[w] : 0;
    for (let w = 0; w < 20; w++) if (state(w) === 1 && S.open[w] > .003) moved[w] = turnAbout(plan.hinge(w, S.lean ? S.lean[w] : 0), S.open[w] * (w === P.bonnet ? LID : w === P.lid ? 1 : w < P.bonnet ? .22 : w < SKINS ? .30 : .5));
    const inner = i => ease(12, 125, B.hem[i]);
    const point = (O, i, w, back, kind, lone) => {
      const o = i * 3, turned = !lone && moved[w], d = back ? -(plan.thick || DEEP(w) + (w < P.bonnet ? 0 : .012 * inner(i))) : 0; let x = p[o] + m[o] * d, y = p[o + 1] + m[o + 1] * d, z = p[o + 2] + m[o + 2] * d, a = m[o], b = m[o + 1], c = m[o + 2];
      if (turned) { turned(x, y, z, v, 1); x = v[0]; y = v[1]; z = v[2]; turned(a, b, c, v, 0); a = v[0]; b = v[1]; c = v[2]; }
      if (lone) { x -= lone[0]; y -= lone[1]; z -= lone[2]; } if (back) { a = -a; b = -b; c = -c; }
      const dark = kind > MATTE && w < 20 && state(w) > 1 && w !== P.doorL && w !== P.doorR; // a lamp that has gone out: glass without light
      return O.put(B, i, x, y, z, a, b, c, back ? BACK[3 * inner(i) + .5 | 0] : dark ? (w < P.lampRL ? [70, 72, 74] : [38, 5, 6]) : null, back || lone && kind === MATTE ? 51 : lone && kind > MATTE ? 26 : -1);
    };
    const still = i => { const o = i * 3; return abs(p[o] - B.q[o]) + abs(p[o + 1] - B.q[o + 1]) + abs(p[o + 2] - B.q[o + 2]) < .003; };
    const flip = new Int32Array(N).fill(-1), panes = [0, 0, 0, 0].map(() => []);
    for (let t = 0; t < T; t++) {
      const kind = B.kind[t], w = near(B.part[t]) /* a plate goes with its bumper */, a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], s = state(w); if (B.gone[w]) continue; // came off before
      if (B.rim[t] && !s && still(a) && still(b) && still(c)) continue;
     
      const q = B.q, x = (q[a * 3] + q[b * 3] + q[c * 3]) / 3, y = (q[a * 3 + 1] + q[b * 3 + 1] + q[c * 3 + 1]) / 3, z = (q[a * 3 + 2] + q[b * 3 + 2] + q[c * 3 + 2]) / 3, lamp = w >= P.lampFL && w <= P.lampRR;
      if (w === SEAM && !(still(a) && still(b) && still(c) && !(z < -1.1 && abs(x) < .64 ? state(P.bonnet) : state(x < 0 ? P.doorL : P.doorR) || state(x < 0 ? P.wingFL : P.wingFR)))) continue;
      if (kind === GLASS && w === SHELL || kind === GLASS && (w === P.doorL || w === P.doorR)) { const g = plan.pane(x, z, w); if (g && S.glass[g] >= 1) { panes[g].push(a, b, c); continue; } }
      if (lamp && s) { // splinters stay in the rim, the middle is out
        const e = w <= P.lampFR ? hypot(abs(x) - EYE[0], y - EYE[1]) / .108 : 0, luck = hash(round(x * 90), round(y * 90), w);
        if (kind === GLASS && e < (s === 1 ? .35 : .72) + luck * .45) continue;
        if (w <= P.lampFR && s > 1 && kind !== GLASS && e < (kind === LAMPS ? .55 + luck * .9 : .66)) continue;
        if (w >= P.lampRL && s > 1 && kind !== GLOSS && hash(round(x * 14), 5, w) < .55) continue;
      }
      if (s >= 2 && !lamp) { // a piece of its own: hanging, or on the road
        let P_ = pieces.get(w); if (!P_) { const h = plan.hinge(w, S.lean ? S.lean[w] : 0), L = s === 3 ? S.place && S.place[w] || plan.place(w) : h.at; pieces.set(w, P_ = { part: w, state: s, at: L, axis: h.axis, out: new Out(24000), index: new Row(), a: new Int32Array(N).fill(-1), b: new Int32Array(N).fill(-1) }); }
        if (kind === GLASS) continue; const g = (M, i, back) => { let k = M[i]; if (k < 0) M[i] = k = point(P_.out, i, w, back, kind, P_.at); return k; };
        P_.index.push3(g(P_.a, a, 0), g(P_.a, b, 0), g(P_.a, c, 0)); if (kind === GLOSS && w < SKINS && !B.rim[t]) P_.index.push3(g(P_.b, a, 1), g(P_.b, c, 1), g(P_.b, b, 1)); continue;
      }
      const L = row(lists[kind][plan.hidden(kind, x, y, z) ? 1 : 0], w); if (at[a] < 0) at[a] = point(out, a, w, 0, kind); if (at[b] < 0) at[b] = point(out, b, w, 0, kind); if (at[c] < 0) at[c] = point(out, c, w, 0, kind); L.push3(at[a], at[b], at[c]);
      if (kind === GLOSS && s === 1 && w < SKINS && !B.rim[t]) { if (flip[a] < 0) flip[a] = point(out, a, w, 1, kind); if (flip[b] < 0) flip[b] = point(out, b, w, 1, kind); if (flip[c] < 0) flip[c] = point(out, c, w, 1, kind); row(lists[MATTE][0], w).push3(flip[a], flip[c], flip[b]); } // one sees behind it now
    }
    for (let g = 1; g < 4; g++) if (panes[g].length) fringe(B, panes[g], g, out, row(lists[MATTE][1], SHELL));
    const of = new Uint8Array(out.n).fill(SHELL), hem = new Uint8Array(out.n).fill(255); for (let i = 0; i < N; i++) for (const L of [at, flip]) if (L[i] >= 0) { of[L[i]] = B.of[i]; hem[L[i]] = B.hem[i]; }
    return { points: out.done(), count: out.n, of, hem, lists: lists.map(join), pieces: [...pieces.values()].map(q => ({ part: q.part, state: q.state, at: q.at, axis: q.axis, points: q.out.done(), count: q.out.n, index: q.index.done() })) };
  }
  // Hardened glass is gone in one instant. In the seal round the window a fringe of crumbs stays
  function fringe(B, L, g, out, list) {
    const edges = new Map(), { p, m } = B, key = i => round(B.q[i * 3] * 2000) * 1e8 + round(B.q[i * 3 + 1] * 2000) * 1e4 + round(B.q[i * 3 + 2] * 2000);
    for (let k = 0; k < L.length; k += 3) for (let e = 0; e < 3; e++) { const a = L[k + e], b = L[k + (e + 1) % 3], u = key(a), v = key(b), id = u < v ? u + '|' + v : v + '|' + u; edges.set(id, edges.has(id) ? null : [a, b, L[k + (e + 2) % 3]]); }
    let n = 0;
    for (const v of edges.values()) {
      if (!v) continue; const [a, b, c] = v.map(i => i * 3), l = hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), N = max(1, round(l / .009)), at = (j, u) => p[a + j] + (p[b + j] - p[a + j]) * u; if (l < 1e-4) continue;
      let ix = p[c] - at(0, .5), iy = p[c + 1] - at(1, .5), iz = p[c + 2] - at(2, .5); const ex = (p[b] - p[a]) / l, ey = (p[b + 1] - p[a + 1]) / l, ez = (p[b + 2] - p[a + 2]) / l, d = ix * ex + iy * ey + iz * ez; ix -= d * ex; iy -= d * ey; iz -= d * ez; const s = 1 / (hypot(ix, iy, iz) || 1);
      for (let j = 0; j < N; j++) {
        const r = hash(n++, g, 11), h = r < .25 ? 0 : (.003 + .012 * r * r) * s, u = j / N, w = (j + 1) / N, o = (hash(n, g, 5) - .5) * .8 / N, q = (u + w) / 2 + o, t = (hash(n, g, 7) - .5) * .9; if (!h) continue;
        const A = [at(0, u), at(1, u), at(2, u)], E = [at(0, w), at(1, w), at(2, w)], C = [at(0, q) + ix * h, at(1, q) + iy * h, at(2, q) + iz * h], nx = m[a] + ex * t, ny = m[a + 1] + ey * t, nz = m[a + 2] + ez * t, k = [A, E, C].map(P_ => out.put(B, a / 3, P_[0], P_[1], P_[2], nx * .8, ny * .8, nz * .8, CRUMB, 51)), f = [A, E, C].map(P_ => out.put(B, a / 3, P_[0], P_[1], P_[2], -nx * .8, -ny * .8, -nz * .8, CRUMB, 51));
        list.push3(k[0], k[1], k[2]); list.push3(f[0], f[2], f[1]);
      }
    }
  }

  // ---------- the windscreen: two sheets of glass with a film between, so it cracks and stays. A picture of W x H points over the pane, x from -.75 to .75, z from -1.10 to -.05 (look.js, cabin.js):
  // r: how brightly a crack catches light, g: how white the glass is crushed. much: 0..1; x: where it began; struck: something hit the glass itself, else the frame was bent
  const PANE = { W: 1024, H: 640 };
  function cracks(much, x, struck) {
    const { W, H } = PANE, D = new Uint8Array(W * H * 2); let seed = 5 + abs(round(x * 40)) * 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    const cx = x + .75, cy = struck ? .52 : 1.06; // metres from the left edge and down along the glass, which is 1.15 long
    const mark = (x0, y0, x1, y1, wide, bright) => {
      const X0 = x0 / 1.5 * W, Y0 = y0 / 1.15 * H, X1 = x1 / 1.5 * W, Y1 = y1 / 1.15 * H, r = wide + 1.2, dx = X1 - X0, dy = Y1 - Y0, l = dx * dx + dy * dy || 1;
      for (let j = max(0, floor(min(Y0, Y1) - r)); j <= min(H - 1, max(Y0, Y1) + r); j++) for (let i = max(0, floor(min(X0, X1) - r)); i <= min(W - 1, max(X0, X1) + r); i++) {
        const t = clamp(((i - X0) * dx + (j - Y0) * dy) / l, 0, 1), d = hypot(i - X0 - dx * t, j - Y0 - dy * t), v = clamp(wide + .5 - d, 0, 1) * bright * 255, o = (j * W + i) * 2; if (v > D[o]) D[o] = v;
      }
    };
    // one crack: runs on almost straight, bends slowly, in short pieces that each catch the light differently
    const run = (px, py, a, long, wide, bend, fork) => {
      const way = [[px, py]]; let l = 0, turn = (rnd() - .5) * bend;
      while (l < long) {
        const d = .008 + rnd() * .020; turn += (rnd() - .5) * bend * .8 - turn * .10; a += turn * .35 + (rnd() - .5) * .10; const x1 = px + Math.cos(a) * d, y1 = py + Math.sin(a) * d;
        mark(px, py, x1, y1, wide * (1 - .5 * l / long), .35 + .65 * rnd() * rnd() + (rnd() < .12 ? .3 : 0)); px = x1; py = y1; l += d; way.push([px, py]); if (px < 0 || px > 1.5 || py < 0 || py > 1.15) break;
        if (rnd() < fork * d / .02) run(px, py, a + (rnd() < .5 ? -1 : 1) * (.35 + rnd() * .5), long * (.15 + rnd() * .3), wide * .8, bend, 0);
      }
      return way;
    };
    // from the lower edge, in long arcs. The pane lies so flat that a crack leaning much to the side would hug the dashboard seen from the seat: they climb
    if (!struck || much > .5) for (let k = 0, n = 1 + floor(much * (struck ? 2.4 : 5)); k < n; k++) {
      const side = k % 2 ? -1 : 1, from = struck ? [cx, cy] : [clamp(cx + side * (.05 + k * .13), .12, 1.38), 1.08];
      run(from[0], from[1], -1.57 + side * (struck ? .5 + rnd() * .5 : rnd() * .55 - .1) + (struck ? rnd() * 6 : 0), .5 + much * .9, .75, .05, struck ? .02 : .05);
    }
    if (!struck) return D;
    const n = 11 + floor(much * 8), rays = [];
    for (let k = 0; k < n; k++) { const a = (k + rnd() * .7) / n * 6.283; rays.push(run(cx + Math.cos(a) * .012, cy + Math.sin(a) * .012, a, (.10 + .55 * rnd() * rnd()) * (.5 + much), .8, .12, .05)); }
    for (let c = 0, r = .022; r < .05 + .16 * much; c++, r *= 1.32 + rnd() * .2) for (let k = 0; k < n; k++) { // rings, from ray to ray
      if (rnd() < .12 + c * .09) continue; const at = q => rays[q % n].find(([u, v]) => hypot(u - cx, v - cy) >= r * (.92 + .16 * hash(q % n, c, 3))), a = at(k), b = at(k + 1); if (a && b) mark(a[0], a[1], b[0], b[1], .7, .4 + .6 * rnd());
    }
    for (let k = 0; k < 260 * much; k++) { const a = rnd() * 6.283, r = .035 * much * sqrt(rnd()), b = rnd() * 6.283, l = .003 + rnd() * .007, u = cx + Math.cos(a) * r, v = cy + Math.sin(a) * r; mark(u, v, u + Math.cos(b) * l, v + Math.sin(b) * l, .6, .5 + .5 * rnd()); }
    const R0 = .045 * much; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const d = hypot(i / W * 1.5 - cx, j / H * 1.15 - cy); if (d < R0 * 2.4) D[(j * W + i) * 2 + 1] = 255 * clamp(1.15 - d / R0 * (.7 + .5 * noise(i * .13, j * .13, 2)), 0, 1) * (.5 + .5 * noise(i * .5, j * .5, 5)); }
    return D;
  }

  // ---------- the car from above, as a small picture for the damage card (hurt.js): the metal as it lies now, seen straight down, dents coloured by how far each place has gone, red where a part
  // is gone or the car used to reach. SEEN: metres to the right, metres ahead and behind, dots to the metre. Drawn twice as fine and halved, so that edges are smooth
  const SEEN = { x: 1.10, z: 2.42, k: 66 }, AMBER = [255, 176, 32], HOT = [255, 90, 42];
  const COAT = [[222, 227, 230], [88, 94, 98], [246, 246, 238], [132, 138, 142], [56, 68, 79]]; // by kind; the paint is always light, or nobody would see a black car on a dark card
  function above(B, S, was) {
    const k = SEEN.k * 2, W = round(SEEN.x * SEEN.k * 2) * 2, H = round(SEEN.z * SEEN.k * 2) * 2, N = W * H, top = new Float32Array(N).fill(-9), rgb = new Uint8Array(N * 3), whose = new Uint8Array(N).fill(255), { p, q, m, i: I, plan, hurt } = B;
    const state = w => w < 20 ? S.part[w] : 0, near = w => { const j = plan.sits && plan.sits[w]; return j !== undefined && state(j) > 1 && state(w) < 2 ? j : w; };
    const fill = (L, a, b, c, dot) => { // the dots of one triangle; none if it is too small to hold one
      const ax = (L[a] + SEEN.x) * k - .5, ay = (L[a + 2] + SEEN.z) * k - .5, bx = (L[b] + SEEN.x) * k - .5, by = (L[b + 2] + SEEN.z) * k - .5, cx = (L[c] + SEEN.x) * k - .5, cy = (L[c + 2] + SEEN.z) * k - .5;
      const x0 = max(0, ceil(min(ax, bx, cx))), x1 = min(W - 1, floor(max(ax, bx, cx))), y0 = max(0, ceil(min(ay, by, cy))), y1 = min(H - 1, floor(max(ay, by, cy))); if (x0 > x1 || y0 > y1) return;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (abs(area) < 1e-6) return; const ux = (by - cy) / area, vx = (cy - ay) / area, E = -1e-3;
      for (let y = y0; y <= y1; y++) { let u = ((bx - x0) * (cy - y) - (by - y) * (cx - x0)) / area, v = ((cx - x0) * (ay - y) - (cy - y) * (ax - x0)) / area; for (let x = x0; x <= x1; x++, u += ux, v += vx) if (u >= E && v >= E && u + v <= 1 - E) dot(y * W + x, u, v, 1 - u - v); }
    };
    if (!was.length) { was[0] = new Uint8Array(N); for (let t = 0; t < B.t; t++) if (!B.rim[t]) fill(q, I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3, o => { was[0][o] = 1; }); }
    const torn = new Uint8Array(N); for (let t = 0; t < B.t; t++) { const w = near(B.part[t]); if (w < SKINS && state(w) > 1) fill(q, I[t * 3] * 3, I[t * 3 + 1] * 3, I[t * 3 + 2] * 3, o => { torn[o] = 1; }); } // a bumper lies half under the deck: its whole place is coloured when it hangs or is gone
    const far = a => hypot(p[a] - q[a], p[a + 1] - q[a + 1], p[a + 2] - q[a + 2]);
    for (let t = 0; t < B.t; t++) {
      const w = near(B.part[t]), s = state(w), kind = B.kind[t]; if (B.gone[w] || s === 3 || B.rim[t]) continue;
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; if (m[a + 1] < -.3 && m[b + 1] < -.3 && m[c + 1] < -.3) continue; /* undersides */ const A = far(a), D = far(b), E = far(c), sa = hurt[a / 3 * 4], sb = hurt[b / 3 * 4], sc = hurt[c / 3 * 4], coat = COAT[kind];
      let ill = s === 2 ? .75 : s === 1 ? .3 : 0, hot = s === 2 || w >= P.lampFL && w <= P.lampRR && s > 1; if (kind === GLASS) { const g = plan.pane((q[a] + q[b] + q[c]) / 3, (q[a + 2] + q[b + 2] + q[c + 2]) / 3, w); if (S.glass[g] >= 1) { ill = .8; hot = true; } else if (!g && S.glass[0] > .08 && abs(q[a] + q[b] + q[c]) / 3 < .77 - .32 * max(0, (q[a + 2] + q[b + 2] + q[c + 2]) / 3 + .74)) ill = max(ill, .7); /* the panes beside it are no part of the windscreen */ }
      fill(p, a, b, c, (o, u, v, r) => {
        const y = p[a + 1] * u + p[b + 1] * v + p[c + 1] * r; if (y <= top[o]) return; top[o] = y; whose[o] = w * 8 + kind & 255;
        const nx = m[a] * u + m[b] * v + m[c] * r, ny = m[a + 1] * u + m[b + 1] * v + m[c + 1] * r, nz = m[a + 2] * u + m[b + 2] * v + m[c + 2] * r, l = clamp(.34 + .62 * abs(ny) - .16 * nx - .20 * nz, .2, 1.06), d = A * u + D * v + E * r, e = max(ill, .85 * ease(.015, .07, d), .5 * ease(50, 150, sa * u + sb * v + sc * r)), f = hot ? 1 : ease(.08, .22, d);
        for (let j = 0; j < 3; j++) rgb[o * 3 + j] = min(255, (coat[j] + (AMBER[j] + (HOT[j] - AMBER[j]) * f - coat[j]) * e) * (l + (1 - l) * e * .45));
      });
    }
    const w = W / 2, h = H / 2, out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, full = 0, past = 0, off = 0; for (let j = 0; j < 4; j++) { const o = (y * 2 + (j >> 1)) * W + x * 2 + (j & 1); off += torn[o]; if (whose[o] !== 255) { const seam = o + W < N && (whose[o + 1] !== whose[o] && whose[o + 1] !== 255 || whose[o + W] !== whose[o] && whose[o + W] !== 255) ? .55 : 1; full++; r += rgb[o * 3] * seam; g += rgb[o * 3 + 1] * seam; b += rgb[o * 3 + 2] * seam; } else if (was[0][o]) past++; }
      const at = (y * w + x) * 4, ghost = past * .42, all = full + ghost; if (!all) continue; const e = off * .2; out[at] = (r + HOT[0] * ghost) / all; out[at + 1] = (g + HOT[1] * ghost) / all; out[at + 2] = (b + HOT[2] * ghost) / all; out[at + 3] = all / 4 * 255; for (let j = 0; e && j < 3; j++) out[at + j] += (HOT[j] - out[at + j]) * e;
    }
    return { w, h, data: out };
  }

  // ---------- the bench on which all this is done, in a worker or on the page. It keeps the body. What it is told: { sources, shade: the triangles of the car and of its shadow, inner: what lies
  // behind the panels, rehearse: true once, fresh: mend, rest: true to get the whole car, pane: { much, x, struck } for the picture of the cracks alone, jobs: [{ dent } or { scrape, tint, stick }], state, glass: { much, x, struck } }; what it says: what pack gives, the shadow's points, the picture of the cracks; and after each body { top: the car from above, whole: true for the good one }
  function bench(say) {
    let given = {}, B = null, dark = null, inside = false, whole = null; const was = [], drawn = (turn, S, rest) => { const top = rest && whole ? { ...whole, data: whole.data.slice() } : above(B, S, was); if (rest && !whole) whole = { ...top, data: top.data.slice() }; say({ turn, top, whole: rest }, [top.data.buffer]); }; // after the body, which must not wait for it
    const ready = () => { if (B) return; B = now(body(given.sources)); dark = given.shade && now(body([given.shade], { ...COUPE, cuts: [] }, true)); inside = false; };
    const furnish = () => { if (inside || !given.inner) return; for (const s of given.inner) B.add(s, s.part ?? INNER); inside = true; };
    const load = r => [r.points, r.of.buffer, r.hem.buffer, ...r.lists.map(l => l.index.buffer), ...r.pieces.flatMap(q => [q.points, q.index.buffer]), ...r.crack ? [r.crack.buffer] : []]; // what is handed over without a copy
    return d => {
      if (d.sources) given = { sources: d.sources, shade: d.shade, inner: d.inner || given.inner };
      if (d.inner) given.inner = d.inner;
      if (d.fresh) B = null;
      if (d.rest && given.sources) { // the whole car laid out like a broken one: the page keeps it ready, so that the first blow shows at once
        ready(); furnish(); const none = new Array(20).fill(0), r = pack(B, { part: none, open: none, glass: [0, 0, 0, 0] }); r.rest = true; r.turn = d.turn; say(r, load(r)); drawn(d.turn, { part: none, glass: [0, 0, 0, 0] }, true); return;
      }
      if (d.pane) { const c = cracks(d.pane.much, d.pane.x, d.pane.struck); say({ turn: d.turn, pane: c }, [c.buffer]); return; } // the windscreen by itself, before the long work on the metal: glass breaks in the blow
      if (!given.sources) return;
      if (d.rehearse) { ready(); furnish(); const T = new Array(20).fill(0); T[0] = T[2] = 2; now(dent(B, { x: 0, y: .45, z: -2.28, nx: 0, nz: 1, radius: .8, depth: .2, kind: 1 })); now(dent(B, { x: .95, y: .5, z: 0, nx: -1, nz: 0, radius: .5, depth: .1, kind: 0 })); pack(B, { part: T, open: T, lean: T, glass: [0, 0, 1, 0] }); B = null; } // a crash into nothing: from then on the machine knows these loops and does them two or three times as fast
      ready(); if (!d.jobs) return;
      furnish(); const t0 = Date.now();
      for (const j of d.jobs) if (j.dent) { now(dent(B, j.dent)); if (dark) now(dent(dark, j.dent)); } else now(scrape(B, j.scrape, j.tint, j.stick));
      const r = pack(B, d.state); for (const q of r.pieces) if (q.state === 3) B.gone[q.part] = 1;
      r.turn = d.turn; if (d.glass) r.crack = cracks(d.glass.much, d.glass.x, d.glass.struck);
      if (dark) {
        const I = []; for (let t = 0; t < dark.t; t++) if (dark.part[t] >= 20 || d.state.part[dark.part[t]] < 2) I.push(dark.i[t * 3], dark.i[t * 3 + 1], dark.i[t * 3 + 2]);
        r.shade = { p: dark.p.slice(0, dark.n * 3), m: dark.m.slice(0, dark.n * 3), c: dark.c.slice(0, dark.n * 4), i: I };
      }
      r.ms = Date.now() - t0; say(r, load(r)); drawn(d.turn, d.state, false);
    };
  }

  return { KINDS, PARTS, P, SHELL, INNER, SKINS, PLASTIC, COUPE, STRIDE, LID, PAGE, body, dent, push, lean, move, scrape, pack, cracks, PANE, SEEN, above, bench, now, noise, Body };
};
const Dented = denting();
if (typeof window !== 'undefined') window.Dented = Dented;
if (typeof module !== 'undefined') module.exports = Dented;
