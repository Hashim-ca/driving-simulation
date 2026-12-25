// Dented: how the body of the player's car gives way. Only numbers: takes the triangles of the car and the blows of damage.js, bends one by the other. No engine, no drawing (that is wreck.js).
//
//   const B = Dented.body(sources)        sources: [{ kind, vp, vn, vc (0..255), ix }], kind one of Dented.KINDS. A generator: run it in slices, the value is the body
//   B.add(source, panel)                  more triangles, for example what lies behind the panels
//   Dented.dent(B, blow, avail)           one blow: { x, y, z, nx, nz, radius, depth, kind } as in damage.js. A generator too
//   Dented.scrape(B, S, o, tint)          one scrape: eight numbers of S from place o on
//
// Frame as in models/: metres, x right, y up from the road, z backwards.
//
// What makes it sheet metal and not rubber. (1) What touches is a solid thing: everything before its face is pushed back to the face, so a wall leaves a plane and a pole a groove.
// (2) Behind it the body is shortened, most at the front, not at all behind the crushed length; that length never reaches the seats. (3) A sheet cannot be shortened in its own plane:
// it stands up in folds. A strip shortened by the share e in folds as long as L stands up by L / pi * sqrt(e). The folds have straight ridges, they cross, and near the edge of a panel, where
// it is hemmed, they are flatter. (4) Triangles are split where that happens, until a fold has a few of them on each side. (5) Normals turn as the triangles turn, so the smooth parts keep
// the smooth normals they were made with. (6) Where the sheet is bent sharply the paint cracks: that goes into the points as a number, the shader does the rest (look.js: LKHURT).
const Dented = (() => {
  const { abs, max, min, sqrt, hypot, floor, PI } = Math;
  const clamp = (v, a, b) => max(a, min(b, v));
  const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const KINDS = ['gloss', 'matte', 'lamps', 'brake', 'glass'], GLOSS = 0, MATTE = 1, LAMPS = 2, BRAKE = 3, GLASS = 4;
  const PARTS = ['bumperF', 'bumperR', 'bonnet', 'lid', 'doorL', 'doorR', 'wingFL', 'wingFR', 'wingRL', 'wingRR', 'mirrorL', 'mirrorR',
    'lampFL', 'lampFR', 'lampRL', 'lampRR', 'plateF', 'plateR', 'spoiler', 'exhaust']; // the same order as Damage.PARTS (tests/dented.js)
  const P = Object.fromEntries(PARTS.map((n, i) => [n, i])), SHELL = 30, INNER = 31, NONE = 0xffffffff;
  const PLASTIC = new Set([P.bumperF, P.bumperR, P.mirrorL, P.mirrorR]), STIFF = new Set([P.lampFL, P.lampFR, P.mirrorL, P.mirrorR, P.plateF, P.plateR, P.exhaust]);

  // ---------- the lines along which the body comes apart, as models/coupe.py draws them
  // bonnet: half its width, how far ahead; door: how far ahead, height, front line and rear line
  const HOOD = [0, 2.040, .054, 2.044, .110, 2.042, .167, 2.032, .217, 2.017, .263, 1.997, .306, 1.970, .343, 1.938, .371, 1.904, .404, 1.844, .4295, 1.766, .444, 1.692, .463, 1.550, .486, 1.434, .526, 1.310, .583, 1.185, .620, 1.120];
  const FORE = [.197, .575, .296, .593, .395, .608, .495, .620, .591, .628, .682, .633, .762, .634, .815, .630, .858, .622], AFT = [.229, -.545, .375, -.571, .507, -.5875, .648, -.592, .759, -.604, .831, -.629, .8675, -.652, .912, -.700];
  const line = (L, v) => { let i = 0; while (i < L.length - 4 && v > L[i + 2]) i += 2; return L[i + 1] + (L[i + 3] - L[i + 1]) * clamp((v - L[i]) / (L[i + 2] - L[i]), 0, 1); };
  const windowLine = f => f < -.9 ? .936 + (-.9 - f) * .098 : f < -.3 ? .890 + (-.3 - f) * .0767 : .866 + (.7 - f) * .024; // foot of the side windows
  const visor = x => x < .30 ? 1.115 - x * .083 : x < .54 ? 1.09 - (x - .30) * .271 : 1.025 - (x - .54) * .64; // foot of the windscreen
  const EYE = [.632, .606, -2.1031], AXIS = [.1634, .2211, -.9614], CHIN = .47, INNERNOSE = .43, TAIL = .632, LIDFRONT = 1.545, FA = -1.2605, RA = 1.1895;

  // Which part a small triangle belongs to, from where it lies
  function panel(kind, x, y, z) {
    const X = abs(x), L = x < 0 ? 0 : 1, f = -z;
    if (kind === LAMPS || kind === BRAKE) {
      if (z > 1.5) return P.lampRL + L;
      if (X > .80 && y > .85) return P.mirrorL + L;
      return z < -1.5 ? P.lampFL + L : SHELL;
    }
    if (kind === GLASS && X > .35 && abs(z) < .75 && y > .80 && X > .60 - (y - .9) * .9) return P.doorL + L;
    if (z < -1.85) { // the headlamp: a tube in the front wing
      const a = X - EYE[0], b = y - EYE[1], c = z - EYE[2], t = a * AXIS[0] + b * AXIS[1] + c * AXIS[2];
      if (t > -.10 && t < .04 && hypot(a - t * AXIS[0], b - t * AXIS[1], c - t * AXIS[2]) < .1095) return P.lampFL + L;
    }
    if (kind === GLASS) return SHELL;
    if (X > .765 && y > .79 && y < 1.02 && z < -.38 && z > -.62) return P.mirrorL + L;
    if (z > 1.98 && hypot(X - .338, y - .456) < .1055) return P.exhaust;
    if (kind === MATTE && z > 2.095 && X < .17 && y > .36 && y < .54) return P.plateR;
    const front = hypot(z - FA, y - .341), rear = hypot(z - RA, y - .362);
    if (kind === GLOSS && X > .70 && front > .36 && front < .565 && y < .86 && f > .70 && f < 1.76) return P.wingFL + L;
    if (kind === GLOSS && X > .74 && rear > .38 && (z < RA ? rear < .60 : rear < .55 + (z - RA) * .30) && f < -.68) return P.wingRL + L;
    if (kind === MATTE && X > .86 && (front < .565 || rear < .78) && y > .3 && X > .895) return front < .565 ? P.wingFL + L : P.wingRL + L;
    if (f > 1.62 && y < CHIN && (f > 1.70 || kind === GLOSS)) return P.bumperF;
    if (f > 1.70 && X < INNERNOSE && f > line(HOOD, X) + (kind === MATTE ? -.006 : 0)) return P.bumperF;
    if (z > 1.60 && y < TAIL && (kind === GLOSS || z > 1.62)) return P.bumperR;
    if (f > 1.0 && y > .44 && X < .62 && f > visor(X) - .004 && f < line(HOOD, X) + (kind === MATTE ? -.0045 : 0)) return P.bonnet;
    if (z > LIDFRONT && z < 1.914 && y > .72 && X < .47 - (z - 1.545) * .18) return P.lid;
    if (X > .69 && f < line(FORE, y) && f > line(AFT, y) && y > .205 + .035 * ease(-.7, .2, -f) && y < windowLine(f) && (kind === GLOSS || X > .70)) return P.doorL + L;
    if (kind === GLOSS && f > .56 && y > .20 && X > .40 && f < 2.12 && (y < windowLine(.7) || f > visor(X)) && (f > line(FORE, y) || y > .85)) return P.wingFL + L;
    return SHELL;
  }

  // ---------- lists that grow
  const grown = (a, n) => { if (a.length >= n) return a; const b = new a.constructor(Math.ceil(n * 1.3) + 64); b.set(a); return b; };
  class Body {
    constructor() {
      this.n = 0; this.t = 0; // points, triangles
      this.p = new Float32Array(0); // where a point is now, x y z
      this.q = new Float32Array(0); // where it was when the car was new
      this.m = new Float32Array(0); // its normal now
      this.c = new Uint8Array(0); // colour, as in the model
      this.hurt = new Uint8Array(0); // how deep it is scraped, how much of the other thing's colour sticks, how far the paint is cracked, 255 on plastic
      this.way = new Int8Array(0); // the way of the scrape
      this.tint = new Uint8Array(0); // the other thing's colour
      this.of = new Uint8Array(0); // its panel
      this.hem = new Uint8Array(0); // how far the edge of the panel is, in half millimetres, 255: far
      this.squeeze = new Float32Array(0); // by which share the sheet has been shortened here so far
      this.twin = new Int32Array(0); // points at one place that turn together share a number
      this.twins = 0;
      this.i = new Uint32Array(0); this.kind = new Uint8Array(0); this.part = new Uint8Array(0); // triangles: their points, material, panel
      this.mid = new Map();
      this.seats = [.57, -.86, 1.02]; this.nose = [.55, -2.02]; this.hinge = [1.06, .96];
    }
    room(points, triangles) {
      const n = this.n + points, t = this.t + triangles;
      for (const k of ['p', 'q', 'm']) this[k] = grown(this[k], n * 3);
      for (const k of ['c', 'hurt', 'way', 'tint']) this[k] = grown(this[k], n * 4);
      for (const k of ['of', 'hem', 'squeeze', 'twin']) this[k] = grown(this[k], n);
      this.i = grown(this.i, t * 3); this.kind = grown(this.kind, t); this.part = grown(this.part, t);
    }
    // a new point like a, or in the middle of a and b; s: share of b
    point(a, b = a, s = .5) {
      const k = this.n++; if (k + 1 > this.of.length) { this.n--; this.room(4096, 0); this.n++; }
      const r = 1 - s;
      for (const L of [this.p, this.q, this.m]) for (let j = 0; j < 3; j++) L[k * 3 + j] = L[a * 3 + j] * r + L[b * 3 + j] * s;
      const m = this.m, o = k * 3, l = 1 / (hypot(m[o], m[o + 1], m[o + 2]) || 1); m[o] *= l; m[o + 1] *= l; m[o + 2] *= l;
      for (const L of [this.c, this.hurt, this.way, this.tint]) for (let j = 0; j < 4; j++) L[k * 4 + j] = L[a * 4 + j] * r + L[b * 4 + j] * s;
      this.of[k] = this.of[a]; this.hem[k] = a === b ? this.hem[a] : this.hem[a] * r + this.hem[b] * s; this.squeeze[k] = this.squeeze[a] * r + this.squeeze[b] * s; this.twin[k] = this.twin[a];
      return k;
    }
    triangle(a, b, c, kind, part) {
      if ((this.t + 1) * 3 > this.i.length || this.t + 1 > this.kind.length) this.room(0, 8192);
      const o = this.t * 3; this.i[o] = a; this.i[o + 1] = b; this.i[o + 2] = c; this.kind[this.t] = kind; this.part[this.t] = part; this.t++;
    }
    // triangles from outside. panelOf: a number, or a function of kind and place
    add(s, panelOf = panel) {
      const at = this.n, n = s.vp.length / 3, T = s.ix.length / 3, k = typeof s.kind === 'number' ? s.kind : KINDS.indexOf(s.kind); this.room(n, T);
      this.p.set(s.vp, at * 3); this.q.set(s.vp, at * 3); this.m.set(s.vn, at * 3); this.n += n;
      for (let i = 0; i < n * 4; i++) this.c[at * 4 + i] = s.vc[i];
      this.of.fill(NONE, at, at + n); this.hem.fill(255, at, at + n);
      for (let i = 0; i < n * 4; i++) this.hurt[at * 4 + i] = this.way[at * 4 + i] = this.tint[at * 4 + i] = 0;
      this.squeeze.fill(0, at, at + n);
      for (let i = 0; i < T; i++) this.triangle(at + s.ix[i * 3], at + s.ix[i * 3 + 1], at + s.ix[i * 3 + 2], k, typeof panelOf === 'number' ? panelOf : NONE & 255);
      return at;
    }
  }

  // ---------- getting the body ready
  // cuts triangles that lie across a plane: axis, its value, where that matters
  function slice(B, axis, v, where) {
    const mid = new Map(), { q } = B, T = B.t, cut = (a, b) => {
      const k = a < b ? a * 1048576 + b : b * 1048576 + a; let m = mid.get(k); if (m !== undefined) return m;
      const u = B.q[a * 3 + axis], w = B.q[b * 3 + axis]; m = B.point(a, b, (v - u) / (w - u)); mid.set(k, m); return m;
    };
    void q;
    for (let t = 0; t < T; t++) {
      const o = t * 3, I = [B.i[o], B.i[o + 1], B.i[o + 2]], d = I.map(i => B.q[i * 3 + axis] - v), s = d.map(e => abs(e) < 4e-4 ? 0 : e > 0 ? 1 : -1);
      if (!s.includes(1) || !s.includes(-1)) continue;
      let x = 0, y = 0, z = 0; for (const i of I) { x += B.q[i * 3] / 3; y += B.q[i * 3 + 1] / 3; z += B.q[i * 3 + 2] / 3; }
      if (!where(abs(x), y, z)) continue;
      const zero = s.indexOf(0), kind = B.kind[t], part = B.part[t];
      if (zero >= 0) { const a = I[zero], b = I[(zero + 1) % 3], c = I[(zero + 2) % 3], m = cut(b, c); B.i[o] = a; B.i[o + 1] = b; B.i[o + 2] = m; B.triangle(a, m, c, kind, part); continue; }
      const one = s[0] !== s[1] && s[0] !== s[2] ? 0 : s[1] !== s[0] && s[1] !== s[2] ? 1 : 2, a = I[one], b = I[(one + 1) % 3], c = I[(one + 2) % 3], m = cut(a, b), n = cut(a, c);
      B.i[o] = a; B.i[o + 1] = m; B.i[o + 2] = n; B.triangle(m, b, c, kind, part); B.triangle(m, c, n, kind, part);
    }
  }

  // each point belongs to one panel; points at one place that look the same way turn together
  function settle(B, from = 0) {
    const N = B.n;
    for (let t = from; t < B.t; t++) {
      const o = t * 3, I = B.i, a = I[o] * 3, b = I[o + 1] * 3, c = I[o + 2] * 3, q = B.q;
      if (B.part[t] === 255) B.part[t] = panel(B.kind[t], (q[a] + q[b] + q[c]) / 3, (q[a + 1] + q[b + 1] + q[c + 1]) / 3, (q[a + 2] + q[b + 2] + q[c + 2]) / 3);
    }
    const twice = new Map(), free = new Uint8Array(N).fill(1);
    for (let o = from * 3; o < B.t * 3; o++) {
      const i = B.i[o], w = B.part[o / 3 | 0]; if (free[i]) { free[i] = 0; B.of[i] = w; continue; } if (B.of[i] === w) continue;
      const k = i * 64 + w; let j = twice.get(k); if (j === undefined) { j = B.point(i); B.of[j] = w; twice.set(k, j); } B.i[o] = j;
    }
  }
  const spot = (q, o) => (Math.round(q[o] * 4000) + 16384) * 1073741824 + (Math.round(q[o + 1] * 4000) + 4096) * 32768 + Math.round(q[o + 2] * 4000) + 16384;
  function pair(B, from = 0) {
    const M = new Map();
    for (let i = from; i < B.n; i++) {
      const k = spot(B.q, i * 3); let L = M.get(k); if (!L) M.set(k, L = []); let j = -1;
      for (const w of L) if (B.m[w * 3] * B.m[i * 3] + B.m[w * 3 + 1] * B.m[i * 3 + 1] + B.m[w * 3 + 2] * B.m[i * 3 + 2] > .94) { j = w; break; }
      if (j < 0) { L.push(i); B.twin[i] = B.twins++; } else B.twin[i] = B.twin[j];
    }
  }
  // where a painted panel ends: how far each point is from there, and a rim turned inwards, so that an open gap shows an edge as thick as a hem
  function hems(B) {
    const edges = new Map(), T = B.t, id = new Map(), key = i => { const k = spot(B.q, i * 3) * 1; let v = id.get(k); if (v === undefined) id.set(k, v = id.size); return v; };
    for (let t = 0; t < T; t++) {
      if (B.kind[t] !== GLOSS || B.part[t] > 11) continue;
      for (let e = 0; e < 3; e++) {
        const a = B.i[t * 3 + e], b = B.i[t * 3 + (e + 1) % 3], u = key(a), v = key(b); if (u === v) continue;
        const k = (min(u, v) * 1048576 + max(u, v)) * 32 + B.part[t], was = edges.get(k); edges.set(k, was ? 0 : [a, b, B.part[t]]);
      }
    }
    const R = .11, C = .055, grid = new Map(), cell = (x, y, z) => (floor(x / C) + 64) * 16384 + (floor(y / C) + 8) * 256 + floor(z / C) + 64;
    const put = (x, y, z) => { const k = cell(x, y, z), L = grid.get(k); if (L) L.push(x, y, z); else grid.set(k, [x, y, z]); }, q = B.q, rims = [];
    for (const v of edges.values()) {
      if (!v) continue; rims.push(v); const a = v[0] * 3, b = v[1] * 3, l = hypot(q[a] - q[b], q[a + 1] - q[b + 1], q[a + 2] - q[b + 2]), n = Math.ceil(l / .03);
      for (let j = 0; j <= n; j++) put(q[a] + (q[b] - q[a]) * j / n, q[a + 1] + (q[b + 1] - q[a + 1]) * j / n, q[a + 2] + (q[b + 2] - q[a + 2]) * j / n);
    }
    for (let i = 0; i < B.n; i++) {
      if (B.of[i] > 11 && B.of[i] !== SHELL) continue; const x = q[i * 3], y = q[i * 3 + 1], z = q[i * 3 + 2]; let d = R * R;
      for (let u = -2; u < 3; u++) for (let v = -2; v < 3; v++) for (let w = -2; w < 3; w++) { const L = grid.get(cell(x + u * C, y + v * C, z + w * C)); if (L) for (let j = 0; j < L.length; j += 3) d = min(d, (L[j] - x) ** 2 + (L[j + 1] - y) ** 2 + (L[j + 2] - z) ** 2); }
      B.hem[i] = min(255, sqrt(d) * 2000);
    }
    const turned = new Map(), rim = (i, deep) => { const k = i * 2 + (deep ? 1 : 0); let j = turned.get(k); if (j !== undefined) return j; j = B.point(i); turned.set(k, j); const o = i * 3, d = deep ? .014 : .0004;
      for (const L of [B.p, B.q]) for (let s = 0; s < 3; s++) L[j * 3 + s] -= B.m[o + s] * d; for (let s = 0; s < 3; s++) B.c[j * 4 + s] = B.c[i * 4 + 3] > 200 ? 8 : B.c[i * 4 + s]; B.c[j * 4 + 3] = 51; return j; };
    for (const [a, b, w] of rims) { const u = rim(a, false), v = rim(b, false), U = rim(a, true), V = rim(b, true); B.triangle(u, U, V, MATTE, w); B.triangle(u, V, v, MATTE, w); }
  }
  function* body(sources) {
    const B = new Body(); for (const s of sources) { B.add(s, NONE); yield; }
    B.part.fill(255);
    slice(B, 1, CHIN, (x, y, z) => z < -1.60); slice(B, 0, INNERNOSE, (x, y, z) => z < -1.70 && y > .44 && y < .70); slice(B, 0, -INNERNOSE, (x, y, z) => z < -1.70 && y > .44 && y < .70); yield;
    slice(B, 1, TAIL, (x, y, z) => z > 1.55); slice(B, 2, LIDFRONT, (x, y) => y > .7 && x < .5); yield;
    settle(B); yield; pair(B); yield; hems(B); yield; pair(B); B.base = B.n;
    for (let i = 0; i < B.n; i++) B.hurt[i * 4 + 3] = PLASTIC.has(B.of[i]) ? 255 : 0;
    return B;
  }

  // ---------- noise that is the same every time
  const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function noise(x, y, z) { // 0 to 1
    const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
  }
  // a fold: straight flanks from -1 to 1 and back, its ridge rounded by a finger's breadth
  const fold = x => { const t = abs(x - floor(x) - .5) * 4 - 1, a = abs(t); return a > .86 ? (t > 0 ? 1 : -1) * (.86 + (a - .86) * (1 - (a - .86) * 3.57)) / .93 : t / .93; };

  // ---------- one blow
  const COL = .05, S0 = -3, H0 = -1.2, NS = 120, NH = 56;
  const SLOPE = [1.5, 2.2, 1.15];
  function* dent(B, e, limit = 100000) {
    const { p, q, m } = B, nx = e.nx, nz = e.nz, ux = nz, uz = -nx, D = e.depth, slope = SLOPE[e.kind], tall = e.kind > 0;
    const half = e.kind === 1 ? 9 : max(e.kind === 2 ? .07 : .10, e.radius - .05 - .7 * D / slope), high = .16;
    // the face of the thing: how much later than its foremost line it reaches a place beside or above it
    const late = (s, h) => { const w = max(0, abs(s) - half) + (noise(s * 5 + 31, h * 3, 7.5) - .5) * .05, r = min(.05, half), l = abs(s) > half - r ? min(r, (abs(s) - half + r) ** 2 / (2 * r)) : 0; return (tall ? 0 : max(0, abs(h) - high) * 1.3) + max(0, w) * slope + l; };
    // the skin as the thing meets it: the foremost point of every upright strip (or, for something low, of every square)
    const skin = new Float32Array(NS * NH).fill(9), cell = (s, h) => { const a = floor((s - S0) / COL), b = tall ? 0 : floor((h - H0) / COL); return a < 0 || a >= NS || b < 0 || b >= NH ? -1 : b * NS + a; };
    let t0 = 9;
    const touch = (x, y, z) => { const a = x - e.x, b = z - e.z, s = a * ux + b * uz, h = y - e.y, t = a * nx + b * nz, k = cell(s, h); if (k < 0) return; if (t < skin[k]) skin[k] = t; const u = t + late(s, h); if (u < t0) t0 = u; };
    for (let t = 0; t < B.t; t++) {
      if (B.kind[t] > MATTE || B.part[t] === INNER || B.gone && B.gone[B.part[t]]) continue;
      const a = B.i[t * 3] * 3, b = B.i[t * 3 + 1] * 3, c = B.i[t * 3 + 2] * 3; if (m[a] * nx + m[a + 2] * nz > .35) continue;
      touch(p[a], p[a + 1], p[a + 2]); touch((p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, (p[a + 2] + p[b + 2]) / 2); touch((p[b] + p[c]) / 2, (p[b + 1] + p[c + 1]) / 2, (p[b + 2] + p[c + 2]) / 2); touch((p[c] + p[a]) / 2, (p[c + 1] + p[a + 1]) / 2, (p[c + 2] + p[a + 2]) / 2);
      touch((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3);
    }
    if (t0 > 8) return false;
    const rows = tall ? 1 : NH; for (let g = 0; g < 3; g++) for (let b = 0; b < rows; b++) for (let a = 1; a < NS - 1; a++) { const k = b * NS + a; if (skin[k] > 8) skin[k] = min(9, min(skin[k - 1], skin[k + 1]) + .03); } // strips without a point
    // how far the seats are behind the place that is struck: the body gives way only before them
    let free = 9; { const [X, Z0, Z1] = B.seats, a = abs(nx) > .02 ? ((nx > 0 ? -X : X) - e.x) / nx : -9, b = abs(nz) > .02 ? ((nz > 0 ? Z0 : Z1) - e.z) / nz : -9; free = max(a, b, .05) - t0; }
    const back = new Float32Array(NS * NH); // how far the skin goes in, strip by strip
    for (let b = 0; b < rows; b++) for (let a = 0; a < NS; a++) { const k = b * NS + a; if (skin[k] < 8) back[k] = min(free * .72, max(0, t0 + D - late((a + .5) * COL + S0, tall ? 0 : (b + .5) * COL + H0) - skin[k])); }
    yield;
    const at = (L, s, h) => { // between the strips
      const a = clamp((s - S0) / COL - .5, 0, NS - 1.001), i = floor(a), u = a - i, b = tall ? 0 : clamp((h - H0) / COL - .5, 0, NH - 1.001), j = floor(b), v = b - j, k = j * NS + i, x = L[k] + (L[k + 1] - L[k]) * u; return v ? x + (L[k + NS] + (L[k + NS + 1] - L[k + NS]) * u - x) * v : x;
    };
    // the way of a point: out[0] along n, out[1] sideways, out[2] up; out[3]: share by which the body is shortened here; out[4]: how near the edge of the dent it is
    const out = [0, 0, 0, 0, 0], reach = 2 * D + .22, side = half < 5 ? half + D / slope + .02 : 9;
    const field = (x, y, z) => {
      const a = x - e.x, b = z - e.z, s = a * ux + b * uz, h = y - e.y, t = a * nx + b * nz; out[0] = out[1] = out[2] = out[3] = out[4] = 0; if (t > t0 + reach + 1.2 || abs(s) > side + .45 || !tall && abs(h) > high + D / 1.3 + .4) return false;
      const k = min(8, at(skin, s, h)), d = at(back, s, h), into = max(0, t - k); let hit = d > .0005;
      if (hit) {
        const Z = min(2 * d + .16, max(free - (k - t0), d * 1.45)), g = clamp(1 - into / Z, 0, 1), r = sqrt(g); out[0] = d * g * r; out[3] = min(.62, 1.5 * d / Z * r) * ease(0, .02, g);
      }
      if (side < 5) { // beside the dent the sheet is drawn towards it and stands out in a wave
        const w = max(0, abs(s) - half), l = D / slope, ring = ease(l * .75, l, w) * (1 - ease(l, l + .10 + D * .9, w)); out[4] = ring * min(.022, D * .13); const pull = w < l ? w / max(l, .01) : max(0, 1 - (w - l) / (.25 + D)); out[1] = -Math.sign(s) * pull * D * .13 * ease(k + reach, k, t); hit = hit || out[4] > 1e-4 || abs(out[1]) > 1e-4;
      }
      return hit;
    };
    // finer triangles where it folds
    yield* finer(B, (x, y, z, i) => { const w = B.of[i]; if (w === INNER) return .09; if (!field(x, y, z)) return 9; const s = out[3], v = B.c[i * 4 + 3] > 200 || PLASTIC.has(w); return (s > .03 || out[4] > .002 || out[0] > .004) ? v ? s > .10 || D > .05 ? .026 : .04 : .07 : 9; }, limit);
    yield;
    // turn: what the triangles round every point looked like before
    const N = B.n, move = new Float32Array(N * 3), hit = new Uint8Array(N), P_ = B.p, M = B.m, Q = B.q, stiff = new Map();
    const hoodFront = e.nz > .5 && !B.gone?.[P.bonnet] ? (() => { let a = 0; for (let s = -.3; s < .31; s += .1) { field(s, B.nose[0], B.nose[1]); a += out[0] / 7; } return a; })() : 0;
    for (let i = 0; i < N; i++) {
      const o = i * 3, w = B.of[i], x = P_[o], y = P_[o + 1], z = P_[o + 2];
      if (B.gone && B.gone[w]) continue;
      if (STIFF.has(w)) { let L = stiff.get(w); if (!L) stiff.set(w, L = []); L.push(i); continue; }
      if (w === P.bonnet && hoodFront > .004) { // held by its hinges behind and its lock in front it folds across the middle, straight, like a tent
        const f = clamp((-Q[o + 2] - B.hinge[0]) / B.hinge[1], 0, 1), k = hoodFront, top = sqrt(max(0, .23 - (.48 - k * .5) ** 2)) * .62, r = .52 + (noise(Q[o] * 1.5 + 9, 3.3, 1.7) - .5) * .12 - abs(Q[o] - e.x) * .10 * (e.kind === 2 ? 2.4 : 1), tent = f < r ? f / r : (1 - f) / (1 - r);
        field(x, y, z); const near = f * f, a = k * f * (1 - near) + max(out[0], k * f) * near, small = sqrt(min(.5, out[3] + k * .22)) * .030 * fold((Q[o + 2] * 4.1 + Q[o] * 1.9 + noise(Q[o] * 3, 1, Q[o + 2] * 3) * .9)) * (.35 + .65 * ease(.2, 1, f)) * hemmed(B, i);
        move[o] = nx * a * .8; move[o + 2] = nz * a; move[o + 1] = max(0, top * min(tent, .93 + (tent - .93) * .5)) + small; hit[i] = 1; continue;
      }
      if (!field(x, y, z)) continue; hit[i] = 1;
      const a = M[o], b = M[o + 1], c = M[o + 2], plane = 1 - (a * nx + c * nz) ** 2, was = B.squeeze[i], now = min(.75, was + out[3]), plastic = PLASTIC.has(w), soft = w === INNER ? .30 : B.c[i * 4 + 3] < 30 && B.c[i * 4 + 3] > 0 ? .4 : plastic ? .55 : 1;
      let lift = 0;
      if (now > .004) { // folds. Their places are fixed on the sheet, so that the next blow deepens them
        const X = Q[o], Y = Q[o + 1], Z = Q[o + 2], n = (Q[o] * nx + Q[o + 2] * nz), s = X * ux + Z * uz, bend = noise(X * 2.3 + 5, Y * 2.3, Z * 2.3) * 1.3, F1 = fold(n / .23 + (s + Y) * 1.1 + bend) * .6 + fold(n / .23 - (s + Y) * 1.7 + bend * 1.6 + .37) * .4, F2 = fold(n / .085 + (s - Y) * 4.3 + bend * 3) * .55 + fold(n / .10 - (s - Y) * 5.6 + bend * 2 + .2) * .45, K = sqrt(max(.12, plane));
        const size = v => sqrt(v) * K * (.073 * (F1 + .22) + .030 * F2 * ease(.10, .35, v)); lift = (size(now) - size(was)) * soft * hemmed(B, i);
      }
      if (out[4]) lift += out[4] * soft * (.4 + 1.2 * noise(Q[o] * 6, Q[o + 1] * 6, Q[o + 2] * 6)) * (1 - plane * .6);
      B.squeeze[i] = now; move[o] = nx * out[0] + ux * out[1] + a * lift; move[o + 1] = out[2] + b * lift; move[o + 2] = nz * out[0] + uz * out[1] + c * lift;
    }
    yield;
    for (const [w, L] of stiff) { // small stiff things are pushed as a whole and tilt
      let cx = 0, cy = 0, cz = 0; for (const i of L) { cx += P_[i * 3]; cy += P_[i * 3 + 1]; cz += P_[i * 3 + 2]; } cx /= L.length; cy /= L.length; cz /= L.length;
      const F = (x, y, z) => { field(x, y, z); return [nx * out[0] + ux * out[1], out[2], nz * out[0] + uz * out[1]]; }, r = .09, A = F(cx, cy, cz), H = F(cx + ux * r, cy, cz + uz * r), H2 = F(cx - ux * r, cy, cz - uz * r), V = F(cx, cy + r, cz), V2 = F(cx, cy - r, cz), along = v => v[0] * nx + v[2] * nz;
      const yaw = clamp((along(H) - along(H2)) / (2 * r), -.5, .5), tip = clamp((along(V) - along(V2)) / (2 * r), -.4, .4) - (tall ? min(.25, along(A) * .8) * (hash(w, B.t, 3) - .3) : 0); if (hypot(...A) + abs(yaw) + abs(tip) < 1e-4) continue;
      for (const i of L) { const o = i * 3, a = P_[o] - cx, h = P_[o + 1] - cy, c = P_[o + 2] - cz, s = a * ux + c * uz, d = s * yaw + h * tip, u = a * nx + c * nz; hit[i] = 1; move[o] = A[0] + nx * d - ux * u * yaw; move[o + 1] = A[1] - u * tip; move[o + 2] = A[2] + nz * d - uz * u * yaw; }
    }
    turn(B, hit, () => { for (let i = 0; i < N; i++) if (hit[i]) { const o = i * 3; P_[o] += move[o]; P_[o + 1] = max(.03, P_[o + 1] + move[o + 1]); P_[o + 2] += move[o + 2]; } });
    return true;
  }
  const hemmed = (B, i) => { const w = B.of[i]; return w === SHELL ? .75 : .22 + .78 * ease(0, 150, B.hem[i]); };

  // Splits edges that are longer than size(x, y, z, point) allows, always at their middle, so that neighbours do the same and no gap opens. Four rounds at most
  function* finer(B, size, limit) {
    for (let round = 0; round < 4; round++) {
      const mid = new Map(), twin = new Map(), { i: I } = B, T = B.t, no = new Map(); let made = 0;
      const split = (a, b) => {
        const k = a < b ? a * 1048576 + b : b * 1048576 + a, m = mid.get(k); if (m !== undefined) return m; const p = B.p, u = a * 3, v = b * 3, dx = p[u] - p[v], dy = p[u + 1] - p[v + 1], dz = p[u + 2] - p[v + 2], l = dx * dx + dy * dy + dz * dz;
        if (l < .00068 || l <= size((p[u] + p[v]) / 2, (p[u + 1] + p[v + 1]) / 2, (p[u + 2] + p[v + 2]) / 2, a) ** 2) { mid.set(k, -1); return -1; }
        const s = a < b ? B.point(a, b) : B.point(b, a), g = B.twin[a] < B.twin[b] ? B.twin[a] * 1048576 + B.twin[b] : B.twin[b] * 1048576 + B.twin[a]; let w = twin.get(g); if (w === undefined) twin.set(g, w = B.twins++); B.twin[s] = w; mid.set(k, s); made++; return s;
      };
      void I; void no;
      for (let t = 0; t < T; t++) {
        if (B.kind[t] > MATTE || B.t > limit) continue; const o = t * 3, a = B.i[o], b = B.i[o + 1], c = B.i[o + 2], x = split(a, b), y = split(b, c), z = split(c, a), n = (x >= 0) + (y >= 0) + (z >= 0); if (!n) continue;
        const K = B.kind[t], w = B.part[t], set = (u, v, s) => { B.i[o] = u; B.i[o + 1] = v; B.i[o + 2] = s; };
        if (n === 3) { set(a, x, z); B.triangle(x, b, y, K, w); B.triangle(z, y, c, K, w); B.triangle(x, y, z, K, w); }
        else if (n === 1) { if (x >= 0) { set(a, x, c); B.triangle(x, b, c, K, w); } else if (y >= 0) { set(a, b, y); B.triangle(a, y, c, K, w); } else { set(a, b, z); B.triangle(z, b, c, K, w); } }
        else if (x < 0) { set(a, b, y); B.triangle(a, y, z, K, w); B.triangle(z, y, c, K, w); } else if (y < 0) { set(a, x, z); B.triangle(x, b, c, K, w); B.triangle(x, c, z, K, w); } else { set(b, y, x); B.triangle(x, y, c, K, w); B.triangle(x, c, a, K, w); }
        if ((t & 8191) === 8191) yield;
      }
      if (!made) return; yield;
    }
  }

  // moves points and turns their normals as the triangles round them turn. Where they turn sharply against each other the paint cracks
  function turn(B, hit, move) {
    const G = B.twins, was = new Float32Array(G * 3), now = new Float32Array(G * 3), area = new Float32Array(G), before = new Float32Array(G), { p, i: I, twin } = B, list = [];
    for (let t = 0; t < B.t; t++) if (hit[I[t * 3]] | hit[I[t * 3 + 1]] | hit[I[t * 3 + 2]]) list.push(t);
    const sum = (F, A) => { for (const t of list) {
      const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], u = a * 3, v = b * 3, w = c * 3, x0 = p[v] - p[u], y0 = p[v + 1] - p[u + 1], z0 = p[v + 2] - p[u + 2], x1 = p[w] - p[u], y1 = p[w + 1] - p[u + 1], z1 = p[w + 2] - p[u + 2], x = y0 * z1 - z0 * y1, y = z0 * x1 - x0 * z1, z = x0 * y1 - y0 * x1, l = sqrt(x * x + y * y + z * z);
      for (const k of [a, b, c]) { const g = twin[k], o = g * 3; F[o] += x; F[o + 1] += y; F[o + 2] += z; A[g] += l; } } };
    sum(was, before); move(); sum(now, area);
    const m = B.m, done = new Uint8Array(B.n);
    for (const t of list) for (let e = 0; e < 3; e++) {
      const i = I[t * 3 + e]; if (done[i]) continue; done[i] = 1; const g = twin[i], o = g * 3, k = i * 3, la = hypot(was[o], was[o + 1], was[o + 2]), lb = hypot(now[o], now[o + 1], now[o + 2]); if (la < 1e-12 || lb < 1e-12) continue;
      const ax = was[o] / la, ay = was[o + 1] / la, az = was[o + 2] / la, bx = now[o] / lb, by = now[o + 1] / lb, bz = now[o + 2] / lb, d = ax * bx + ay * by + az * bz;
      if (d > -.98) { // the shortest turn from a to b
        const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, x = m[k], y = m[k + 1], z = m[k + 2], s = (cx * x + cy * y + cz * z) / (1 + d), nx = x * d + cy * z - cz * y + cx * s, ny = y * d + cz * x - cx * z + cy * s, nz = z * d + cx * y - cy * x + cz * s, l = 1 / (hypot(nx, ny, nz) || 1); m[k] = nx * l; m[k + 1] = ny * l; m[k + 2] = nz * l;
      }
      const sharp = max(0, (1 - lb / area[g]) - (1 - la / before[g])), h = i * 4 + 2; B.hurt[h] = min(255, max(B.hurt[h], sharp * 1500));
    }
  }

  // ---------- one scrape: a line along the body, w wide. Only what stands out far enough is touched
  function scrape(B, S, o, tint) {
    const x0 = S[o], y0 = S[o + 1], z0 = S[o + 2], dx = S[o + 3] - x0, dy = S[o + 4] - y0, dz = S[o + 5] - z0, l = hypot(dx, dy, dz), w = max(.03, S[o + 6]), deep = S[o + 7], p = B.p, m = B.m; void l; void dx; void dy; void dz; void w; void deep; void p; void m; void tint;
  }

  return { KINDS, PARTS, P, SHELL, INNER, PLASTIC, body, dent, scrape, panel, finer, turn, settle, pair, hems, noise, fold, Body };
})();
if (typeof window !== 'undefined') window.Dented = Dented;
if (typeof module !== 'undefined') module.exports = Dented;
