// Bodies: the nearest broken cars get a body of their own, bent (dented.js) by what damage.js says; all others stay in the shared instances of main.js.
//
//   Bodies.init(dev, make)       make(n, bit): a list for one car as main.js makes them, but with meshes of its own; bit: for one part on the road
//   Bodies.type(t, parts, lamps, wheel, plan)   the parts of the near model: [{ mesh, name, turn }] (turn: half a turn about the upright axis), where its lamps are, axles and tyres, floor plan for the shade
//   Bodies.near(x, z)            once a picture: who gets one of the N bodies, and what is new on them goes to the bench
//   Bodies.of(s)                 the body of a car if it stands ready, or null       Bodies.fallen(x, z, put)   what came off them and lies on the road
//
// The bending is done on a bench of its own in a worker, as for the player's car (wreck.js), so a crash costs the page no more than handing over new points. The bench keeps the unhurt body of
// the last few types and the bent one of each of the N cars.
// A body is drawn with the same material, the same program and the same row of numbers as before, with the flag OWN on top (wear.js): so the unhurt parts look exactly as they did.
// Its points carry four things more: where each was when the car was new (all patterns, plates and lettering are laid on by that), what happened to it, which way, and whose paint sticks to it.
const smithing = Dented => {
  const { abs, max, min, sin, cos, hypot, floor, round } = Math, { P, SHELL, INNER, PARTS, STRIDE, now } = Dented, [GLOSS, MATTE, LAMPS, WHEELS, GLASS] = [0, 1, 2, 3, 4], ON_ROAD = 28, WHEEL = 27, ENDF = 24, ENDR = 25; // 29 is dented.js's own
  const CODE = { 1: P.bonnet, 2: P.lid, 4: P.bumperF, 5: P.bumperR, 6: P.wingFL, 7: P.wingFR, 8: P.doorL, 9: P.doorR };

  // Which part of the car a triangle belongs to: painted panels carry their number (models/cars.py), the rest goes by its place. K: { S: Damage.shape, wheel, plates }
  // A lorry's mirrors stand on arms beside the cab (S.cab: half its width) and ahead of the front axle; by the rule for cars the side of a box was a mirror, and a blow tore it off as a sheet
  function parter({ S, wheel: W, twin, plates: h, box: big }, parts) {
    const lorry = big && S.l > 3;
    const box = [[9, -9, 9, -9], [9, -9, 9, -9]]; // the lamps, by their colours: from and to, by |x| and y, in front and behind
    for (const { name, vp: q, vc: c } of parts) if (name !== 'glass') for (let i = 0; i < q.length / 3; i++) {
      const X = abs(q[i * 3]), y = q[i * 3 + 1], z = q[i * 3 + 2], a = c[i * 4 + 3], hi = max(c[i * 4], c[i * 4 + 1], c[i * 4 + 2]), lo = min(c[i * 4], c[i * 4 + 1], c[i * 4 + 2]); if (a !== 0 && a !== 26 || X < .30 || y < .5 || abs(z) < S.l - .45 || hi < 60 || hi - lo < 40 && lo < 200) continue;
      const b = box[z < 0 ? 0 : 1]; b[0] = min(b[0], X - .015); b[1] = max(b[1], X + .03); b[2] = min(b[2], y - .015); b[3] = max(b[3], y + .015);
    }
    return (alpha, x, y, z) => {
      const X = abs(x), R = x < 0 ? 0 : 1, axle = z < 0 ? W[0] : twin && z > W[1] + twin / 2 ? W[1] + twin : W[1]; if (X > W[3] - .02 && hypot(y - W[2], z - axle) < W[2] * 1.02) return WHEEL; if (alpha === 45 || alpha === 54 || alpha === 56 || alpha === 58 || alpha === 53) return ON_ROAD;
      if (alpha > 229 && CODE[255 - alpha] !== undefined) return CODE[255 - alpha];
      { const b = box[z < 0 ? 0 : 1]; if (alpha < 229 && alpha !== 51 && abs(z) > S.l - .55 && X > b[0] && X < b[1] && y > b[2] && y < b[3]) return (z < 0 ? P.lampFL : P.lampRL) + R; }
      if (lorry ? y > S.hood && y < S.roof * .87 && (X > (S.cab || S.w) + .03 && z < S.fa + .4 || X > S.w - .2 && z < -S.l + .03) : X > S.w - .03 && y > S.hood - .02 && y < S.roof * .85 && z < -.2 && z > S.fa) return P.mirrorL + R; if (X < .17 && z < -S.l + .16 && abs(y - h[0]) < .09) return P.plateF; if (X < .17 && z > S.l - .22 && abs(y - h[1]) < .09) return P.plateR;
      if (alpha === 1 || alpha === 50) return P.bumperF; if (z < S.fa - S.r - .02 && y < S.hood - .06) return P.bumperF; if (z > S.ra + S.r + .02 && y < S.high + .12) return P.bumperR; if (alpha > 229 && X > S.w - .16 && z > S.ra - S.r - .25 && y < S.deck) return P.wingRL + R; return SHELL;
    };
  }

  // what one sees behind a bumper that has gone and under a bonnet that gapes: beam, cooler, rails, engine or a closed tray, splash walls
  function insides(S, under, fore, aft) { // under: height of the bonnet there; fore, aft: where the skin of nose and tail is, by |x|
    const vp = [], vn = [], vc = [], ix = [], w = S.w, box = (x0, x1, y0, y1, z0, z1, c) => { if (y1 - y0 < .01 || z1 - z0 < .005) return; for (const [n, q] of [[[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]]]) { const k = vp.length / 3; for (const p of q) { vp.push(...p); vn.push(...n); vc.push(...c, 51); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
    const quad = (a, b, c, d, col) => { const k = vp.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; for (const p of [a, b, c, d]) { vp.push(...p); vn.push(n[0] / l, n[1] / l, n[2] / l); vc.push(...col, 51); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const beam = (at, y0, y1, way, col) => { const X = [-.68, -.51, -.34, 0, .34, .51, .68].map(v => v * w), Z = X.map(x => at(min(.89, abs(x) + .04)) + way * .06); for (let i = 0; i < 6; i++) { const a = X[i], b = X[i + 1], u = Z[i], v = Z[i + 1], t = way * .07, q = way > 0 ? (...p) => quad(...p, col) : (p, q_, s, t_) => quad(q_, p, t_, s, col); q([b, y0, v], [a, y0, u], [a, y1, u], [b, y1, v]); q([a, y1, u], [a, y1, u + t], [b, y1, v + t], [b, y1, v]); q([a, y0, u + t], [a, y0, u], [b, y0, v], [b, y0, v + t]); } };
    const steel = [30, 30, 31], dark = [7, 7, 8], alu = [36, 37, 38], black = [4, 4, 4], f = fore(.3) + .06, r = aft(.3) - .06, H = z => max(S.low + .02, under(z) - .10), mid = (S.low + S.high) / 2;
    beam(fore, mid - .055, mid + .055, 1, steel); for (const s of [-1, 1]) box(s * .50 - .05, s * .50 + .05, mid - .05, mid + .05, f + .07, S.fa - .1, dark); // beam and rails
    const top = H(f + .20); box(-.56, .56, .24, top, f + .13, f + .165, dark); for (let i = 0; i < 9; i++) box(-.54, .54, .27 + i * (top - .30) / 9, .275 + i * (top - .30) / 9, f + .125, f + .132, alu); box(-.56, .56, top - .02, top + .015, f + .10, f + .17, black); // cooler with its bars, and what holds it
    const e0 = f + .30, e1 = S.fa + .34, top2 = min(H(e0 + .1), H(e1)) - .02; if (S.engine < 0) { box(-.30, .34, .30, top2, e0, e1, dark); box(-.22, .18, top2, top2 + .012, e0 + .08, e1 - .12, steel); box(-.62, -.40, .42, top2 - .03, e0 + .05, e0 + .30, black); box(.42, .62, .45, top2 - .05, e1 - .3, e1, [52, 52, 50]); } else box(-.62, .62, .32, top2, e0, e1, black);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const g = S.fa + S.r - f - .30, a = f + .28 + g * i / 4, b = f + .28 + g * (i + 1) / 4; box(s * (w - .33) - .015, s * (w - .33) + .015, .30, min(H(a), H(b)) - .02, a, b, black); } box(-w * .60, w * .60, .24, H(S.fa + S.r + .05), S.fa + S.r + .05, S.fa + S.r + .08, black); // inner wings, wall before the feet
    beam(aft, mid - .05, mid + .055, -1, steel); box(-w * .70, w * .70, .30, S.high + .10, min(r, aft(w * .7)) - .16, min(r, aft(w * .7)) - .14, dark); box(-w * .78, w * .78, .27, .30, S.ra + S.r, r - .12, black);
    for (const z0 of [S.fa, S.ra]) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { // the liners of the wheel arches: what one sees round a wheel when the panel before it has gone
      const at = i => (12 + i / 9 * 156) * Math.PI / 180, R = S.r + .055, x0 = s * (w - .32), x1 = s * (w - .15), f = z0 < 0 ? -1 : 1, a = at(i), b = at(i + 1), A = [S.r + R * sin(a), z0 + f * R * cos(a)], C = [S.r + R * sin(b), z0 + f * R * cos(b)], p = [[x0, A[0], A[1]], [x1, A[0], A[1]], [x1, C[0], C[1]], [x0, C[0], C[1]]]; quad(...p, black); quad(p[3], p[2], p[1], p[0], black);
    }
    return { kind: MATTE, vp: Float32Array.from(vp), vn: Float32Array.from(vn), vc: Uint8Array.from(vc), ix: Uint32Array.from(ix) };
  }

  // the same doors on the other side: half a turn about the upright axis
  const turned = g => g.turn ? { ...g, vp: g.vp.map((v, i) => i % 3 === 1 ? v : -v), vn: g.vn.map((v, i) => i % 3 === 1 ? v : -v) } : g;
  // the points as they lay on the graphics chip -> lists of numbers
  function plain(g) {
    if (!g.raw) return g; const T = { f: Float32Array, u1: Uint8Array, i1: Int8Array, i2: Int16Array, u2: Uint16Array }, FULL = { u1: 255, i1: 127, i2: 32767, u2: 65535 };
    for (const { key, kind, at, step, many, norm } of g.lie) { const A = new T[kind](g.raw, at, floor((g.raw.byteLength - at) / T[kind].BYTES_PER_ELEMENT)), col = key === 'vc', w = col ? 4 : 3, o = g[key] = col ? new Uint8Array(g.n * 4) : new Float32Array(g.n * 3), k = col ? kind === 'f' ? 255 : 1 : norm ? 1 / FULL[kind] : 1; for (let i = 0; i < g.n; i++) for (let j = 0; j < w; j++) o[i * w + j] = j < many ? A[i * step + j] * k : 255; }
    delete g.raw; return g;
  }

  // the unhurt body of a type, made once and then copied
  function template(K, parts) {
    const { S } = K, part = parter(K, parts), corner = min(S.w * .76, max(S.w * .58, K.wheel[3] - .03)), /* what covers the tyres from ahead stays with the wing when the bumper goes */ skin = [new Float32Array(10).fill(9), new Float32Array(10).fill(-9)], roofs = [], owner = [], kinds = [], sources = [], lid = [9, 0], door = [9, 0], panes = new Map(), spot = (x, z) => round(x * 2e3) * 1e5 + round(z * 2e3);
    for (const g of parts) {
      const { name, vp: q, vn: m, vc: c, ix } = g; if (name === 'matte' || name === 'lamps') for (let i = 3; i < c.length; i += 4) if (c[i] < 40) c[i] = name === 'matte' ? 51 : 26; // all in one draw, as in Look.join
      g.kind = GLOSS; sources.push(g);
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t] * 3, b = ix[t + 1] * 3, d = ix[t + 2] * 3, al = c[ix[t] * 4 + 3], x = (q[a] + q[b] + q[d]) / 3, y = (q[a + 1] + q[b + 1] + q[d + 1]) / 3, z = (q[a + 2] + q[b + 2] + q[d + 2]) / 3;
        if (name === 'glass') { owner.push(SHELL); kinds.push(GLASS); panes.set(spot(x, z), abs(x) > .42 && abs(m[a]) > .55 ? x < 0 ? 2 : 3 : m[a + 2] < 0 ? 0 : 1); continue; }
        let w = part(al, x, y, z); if ((w === P.bumperF || w === P.bumperR) && al !== 1 && al !== 50 && !(K.steel && al > 229 && al < 255) /* an older bumper is a bar and goes as a whole */) w = w === P.bumperF ? ENDF : ENDR; owner.push(w); kinds.push(w === WHEEL || w === ON_ROAD ? WHEELS : al === 26 ? LAMPS : al >= 44 && al <= 58 ? MATTE : GLOSS); if (w === WHEEL || w === ON_ROAD) continue;
        for (const i of [a, b, d]) { const X = abs(q[i]), Y = q[i + 1], Z = q[i + 2], k = min(9, floor(X * 10)); if (Y > S.low - .14 && Y < S.high + .06) { skin[0][k] = min(skin[0][k], Z); skin[1][k] = max(skin[1][k], Z); } if (w === P.bonnet && X < .62) roofs.push(Z, Y); if (w === P.lid && Z < lid[0]) { lid[0] = Z; lid[1] = Y; } if (w === P.doorR && Z < door[0]) { door[0] = Z; door[1] = X; } }
      }
    }
    let h0 = 9, h1 = -9; for (let i = 0; i < roofs.length; i += 2) { h0 = min(h0, roofs[i]); h1 = max(h1, roofs[i]); } const has = h1 > h0; if (!has) { h0 = -S.l; h1 = -S.l * .5; } const bins = new Float32Array(16).fill(9); for (let i = 0; i < roofs.length; i += 2) { const k = min(15, floor((roofs[i] - h0) / (h1 - h0 + .001) * 16)); bins[k] = min(bins[k], roofs[i + 1]); } for (let k = 14; k >= 0; k--) if (bins[k] > 8) bins[k] = bins[k + 1]; for (let k = 1; k < 16; k++) if (bins[k] > 8) bins[k] = bins[k - 1];
    const under = z => { const v = bins[max(0, min(15, floor((z - h0) / (h1 - h0 + .001) * 16)))]; return v > 8 ? S.hood - .1 : v; };
    for (let i = 1; i < 10; i++) { if (skin[0][i] > 8) skin[0][i] = skin[0][i - 1]; if (skin[1][i] < -8) skin[1][i] = skin[1][i - 1]; } const at = k => x => skin[k][min(9, floor(x * 10))];
    if (!K.box) { const g = insides(S, under, at(0), at(1)); sources.push(g); for (let i = 0; i < g.ix.length; i += 3) { owner.push(INNER); kinds.push(MATTE); } }
    let k = 0; for (const g of sources) { g.own = owner.slice(k, k + g.ix.length / 3); for (let i = 0; i < g.own.length; i++) g.own[i] |= kinds[k + i] << 5; k += g.own.length; } kinds.length = 0; const ends = (x, y, z, w) => (w & 31) === ENDF || (w & 31) === ENDR, plan = {
      seats: { x: S.w * .60, z0: S.fa - S.r * .55, z1: S.ra + S.r * .60 }, bonnet: has ? { hinge: h1, lock: h0, y: under(h0) } : null, cuts: [[0, corner, ends], [0, -corner, ends]], panel: (kind, x, y, z, piece, own) => { const w = own & 31; kinds.push(own >> 5); return w === ENDF ? abs(x) > corner ? P.wingFL + (x > 0 ? 1 : 0) : P.bumperF : w === ENDR ? abs(x) > corner ? P.wingRL + (x > 0 ? 1 : 0) : P.bumperR : w; }, hidden: () => false, sits: { [P.plateF]: P.bumperF, ...(K.plates[1] < S.high + .1 ? { [P.plateR]: P.bumperR } : {}) }, lined: .22, fine: .25, pane: (x, z) => panes.get(spot(x, z)) || 0, place: () => [0, 0, 0],
      hinge(w, lean) {
        const s = lean > 0 ? -1 : 1, L = w & 1 ? 1 : -1; switch (w) { // s: the side that holds
          case P.bonnet: return { at: [0, under(h1), h1], axis: [1, 0, 0] }; case P.lid: return { at: [0, lid[1], lid[0]], axis: [-1, 0, 0] };
          case P.doorL: case P.doorR: return { at: [L * (door[1] - .04), .55, door[0]], axis: [0, L, 0] };
          case P.bumperF: return { at: [s * S.w * .84, S.high, -S.l * .78], axis: [0, 0, s] }; case P.bumperR: return { at: [s * S.w * .84, S.high + .04, S.l * .78], axis: [0, 0, s] };
          case P.wingFL: case P.wingFR: case P.wingRL: case P.wingRR: return { at: [L * S.w * .66, S.hood + .02, w < P.wingRL ? S.fa : S.ra], axis: [0, 0, L] };
          case P.mirrorL: case P.mirrorR: return { at: K.box && S.l > 3 ? [L * (S.cab || S.w), S.hood + .6, -S.l * .85] : [L * (S.w - .10), S.hood + .16, -S.l * .32], axis: [0, 0, -L] };
          case P.plateF: return { at: [s * .13, K.plates[0] + .06, -S.l], axis: [0, 0, s] }; case P.plateR: return { at: [s * .13, K.plates[1] + .06, S.l], axis: [0, 0, s] };
          case P.lampFL: case P.lampFR: return { at: [L * S.w * .6, S.hood - .16, -S.l + .1], axis: [1, 0, 0] }; default: return { at: [0, .5, S.l], axis: [1, 0, 0] }; }
      },
    };
    const B = now(Dented.body(sources, plan)); for (let t = 0; t < kinds.length; t++) B.kind[t] = kinds[t]; // the rims of the panels come after these
    for (let i = 0; i < B.n; i++) { if (K.steel) B.hurt[i * 4 + 3] = 0; /* older bumpers are steel */ if (B.of[i] === P.plateF || B.of[i] === P.plateR) B.tint[i * 4 + 3] = 255; /* the letters are only on the plate itself (wear.js) */ } return B;
  }
  const EACH = { p: 3, q: 3, m: 3, c: 4, hurt: 4, way: 4, tint: 4, of: 1, hem: 1, squeeze: 1, twin: 1 };
  function copy(B) { const C = Object.assign(new Dented.Body(B.plan), B); for (const k of [...Object.keys(EACH), 'i', 'kind', 'part', 'rim']) { const [n, w] = EACH[k] ? [B.n, EACH[k]] : [B.t, k === 'i' ? 3 : 1], a = new B[k].constructor(Math.ceil(n * 1.35) * w); /* all lists of points as long as each other */ a.set(B[k].subarray(0, n * w)); C[k] = a; } C.gone = B.gone.slice(); return C; }

  // a part that hangs is laid into the same draw: turned about what still holds it as far as it goes
  function hang(q, S, state, points, count, index) {
    const w = q.part, open = state.open[w], low = Math.asin(min(.3, (S.low - .15) / (S.w * 1.7))), a = w <= P.bumperR ? low * min(1, max(.25, (open - .18) / .36)) : w === P.bonnet || w === P.lid ? open : w === P.mirrorL || w === P.mirrorR ? 1.15 : max(.08, open), [X, Y, Z] = q.axis, s = sin(a), c = cos(a), r = 1 - c;
    const F = new Float32Array(q.points), H = new Int16Array(q.points), turn = (A, o, k, add) => { const x = A[o] * k, y = A[o + 1] * k, z = A[o + 2] * k, d = (X * x + Y * y + Z * z) * r; A[o] = (x * c + (Y * z - Z * y) * s + X * d) / k + add[0]; A[o + 1] = (y * c + (Z * x - X * z) * s + Y * d) / k + add[1]; A[o + 2] = (z * c + (X * y - Y * x) * s + Z * d) / k + add[2]; }, NONE = [0, 0, 0];
    for (let i = 0; i < q.count; i++) { turn(F, i * 12, 1, q.at); if (F[i * 12 + 1] < .012) F[i * 12 + 1] = .012; turn(H, i * 24 + 6, 1, NONE); }
    points.set(new Uint8Array(q.points), count * STRIDE); for (let i = 0; i < q.index.length; i++) index.push(q.index[i] + count); return count + q.count;
  }

  // What it is told: { type, K, parts } the model of a type; { slot, turn, type, fresh, jobs, state } work on one body. What it says: { slot, turn, points, count, index, glass, loose }
  return say => {
    const types = new Map(), bodies = new Map();
    return d => {
      if (d.parts) { const B = template(d.K, d.parts.map(plain).map(turned)); types.set(d.type, { B, K: d.K }); say({ type: d.type }); return; } if (d.forget) { types.delete(d.forget); return; }
      const T = types.get(d.type), t0 = Date.now(); let B = d.fresh ? null : bodies.get(d.slot); if (!B) bodies.set(d.slot, B = copy(T.B)); const G = B.gone; G[WHEEL] = G[ON_ROAD] = 1;
      for (const j of d.jobs) if (j.dent) now(Dented.dent(B, j.dent, max(42000, min(52000, B.t + 3000)))); else now(Dented.scrape(B, j.scrape, j.tint, j.stick, 42000)); G[WHEEL] = G[ON_ROAD] = 0; for (let k = P.lampFL; k <= P.lampRR; k++) if (d.state.part[k] === 3 || d.state.part[k] === 2 && d.state.open[k] > .48) G[k] = 1; // a lamp that is broken out leaves a hole
      const r = Dented.pack(B, d.state), hung = r.pieces.filter(q => q.state !== 3), loose = r.pieces.filter(q => q.state === 3); for (const q of loose) G[q.part] = 1;
      const all = new Uint8Array((r.count + hung.reduce((a, q) => a + q.count, 0)) * STRIDE), index = []; all.set(new Uint8Array(r.points)); for (const k of [0, 1, 2, 3]) for (const i of r.lists[k].index) index.push(i); let n = r.count; for (const q of hung) n = hang(q, T.K.S, d.state, all, n, index);
      { const F = new Float32Array(all.buffer); for (let i = 0; i < n; i++) { if (F[i * 12 + 1] < .012 && F[i * 12 + 7] > .012) F[i * 12 + 1] = .012; const u = i * STRIDE + 20; if (all[u] === 150 && all[u + 1] === 176 && all[u + 2] === 166) { all[u] = 58; all[u + 1] = 70; all[u + 2] = 66; } /* crumbs in a seal, seen from the street */ } } // nothing goes into the road
      const o = { slot: d.slot, turn: d.turn, points: all.buffer, count: n, index: Uint32Array.from(index), glass: r.lists[GLASS].index, loose: loose.map(q => ({ part: q.part, points: q.points, count: q.count, index: q.index })), ms: Date.now() - t0, t: B.t };
      say(o, [o.points, o.index.buffer, o.glass.buffer, ...o.loose.flatMap(q => [q.points, q.index.buffer])]);
    };
  };
};

const Bodies = (() => {
  const { max, min, sqrt, hypot, abs } = Math, N = 5, REACH = 95, KEEP = 8, SRC = {}, slots = [], bits = [], known = new Map(), ZERO = new Float32Array(16), NONE = new ArrayBuffer(0); let dev = null, fmt = null, bench = null, turn = 0;
  const lose = (D, why) => { D.lost = true; console.error('body of a broken ' + D.type + ': ' + why); for (const q of slots) if (q.D === D) q.drop(); }; // a mistake in one wreck never stops the picture: that car goes on being drawn as one of the many
  const guard = (D, f) => { try { f(); } catch (e) { lose(D, e && e.stack || e); } };

  // what is on the graphics chip is read back: nobody keeps the points of thirty cars in memory for the one that is hit
  function fetch(mesh) {
    if (mesh.vp) return { vp: mesh.vp, vn: mesh.vn, vc: mesh.vc.slice(), ix: mesh.ix }; // tests/broken.js
    const gl = dev.gl, vb = mesh.vertexBuffer, ib = mesh.indexBuffer[0], raw = new ArrayBuffer(vb.numBytes), idx = ib.format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(ib.numIndices) : ib.format === pc.INDEXFORMAT_UINT16 ? new Uint16Array(ib.numIndices) : new Uint8Array(ib.numIndices);
    for (const [b, a] of [[vb, new Uint8Array(raw)], [ib, idx]]) if (b.storage && b.storage.byteLength) a.set(new a.constructor(b.storage.buffer || b.storage, 0, a.length)); else { if (!b.impl.initialized) b.unlock(); gl.bindBuffer(gl.COPY_READ_BUFFER, b.impl.bufferId); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, a); gl.bindBuffer(gl.COPY_READ_BUFFER, null); }
    const size = { [pc.TYPE_FLOAT32]: ['f', 4], [pc.TYPE_UINT8]: ['u1', 1], [pc.TYPE_INT8]: ['i1', 1], [pc.TYPE_INT16]: ['i2', 2], [pc.TYPE_UINT16]: ['u2', 2] };
    return { raw, ix: idx, n: vb.numVertices, lie: [['vp', pc.SEMANTIC_POSITION], ['vn', pc.SEMANTIC_NORMAL], ['vc', pc.SEMANTIC_COLOR]].map(([key, name]) => { const e = vb.format.elements.find(e => e.name === name), [kind, w] = size[e.dataType]; return { key, kind, at: e.offset, step: (e.stride || vb.format.size) / w, many: e.numComponents, norm: !!e.normalize }; }) }; // the bench takes it apart
  }

  function hire() {
    if (bench) return; const here = () => { const b = smithing(Dented)(take); bench = d => { try { b(d); } catch (e) { take({ slot: d.slot, turn: d.turn, bad: String(e && e.stack || e) }); } }; };
    if (typeof Worker === 'undefined' || api.here) return here();
    try {
      const w = new Worker(URL.createObjectURL(new Blob([`const Dented = (${denting})(), work = (${smithing})(Dented)((r, L) => postMessage(r, L)); onmessage = e => { try { work(e.data); } catch (x) { postMessage({ slot: e.data.slot, turn: e.data.turn, bad: String(x && x.stack || x) }); } };`], { type: 'text/javascript' })));
      w.onmessage = e => take(e.data); w.onerror = e => { if (e.preventDefault) e.preventDefault(); w.terminate(); known.clear(); for (const q of slots) q.drop(); here(); }; bench = (d, L) => w.postMessage(d, L || []);
    } catch { here(); }
  }
  function teach(type) { // the bench gets to know a type
    const src = SRC[type], parts = src.parts.map(({ mesh, name, turn }) => ({ name, turn, ...fetch(mesh) })), S = Damage.shape(type); known.set(type, 1); if (known.size > KEEP) { const old = known.keys().next().value; known.delete(old); bench({ forget: old }); }
    bench({ type, parts, K: { S: { ...S, at: null, fa: src.wheel[0], ra: src.wheel[1], r: src.wheel[2] }, wheel: src.wheel, twin: Wear.TWIN[type] || 0, plates: Wear.PLATES[type] || [.5, .7], box: /bus|coach|truck|stepvan|garbage|cart|moped/.test(type), steel: /^old/.test(type) } }, parts.flatMap(p => p.raw ? [p.raw, p.ix.buffer] : []));
  }

  const colour = (L, k) => { const r = [L[k * 3], L[k * 3 + 1], L[k * 3 + 2]]; return r[0] + r[1] + r[2] > 0 ? r.map(v => Math.round(sqrt(min(1, v)) * 255)) : null; }; // the shader squares it again
  // How far things gape on these cars. Their panels are simpler than the player's: a wing stays where it is held, a bonnet that has folded rises some centimetres, or a hand's breadth when its lock has gone
  function held(D) {
    const part = Array.from(D.part), open = Array.from(D.open), P = Damage.P, most = (i, state, k, top) => { if (part[i]) { part[i] = min(part[i], state); open[i] = min(top, open[i] * k); } };
    most(P.bonnet, 1, part[P.bonnet] > 1 ? .5 : .30, .30); most(P.lid, 1, part[P.lid] > 1 ? .9 : .35, .50); most(P.doorL, 1, part[P.doorL] > 1 ? 1.5 : .8, .9); most(P.doorR, 1, part[P.doorR] > 1 ? 1.5 : .8, .9); for (const [w, e] of [[P.doorL, -1], [P.doorR, 1]]) if (part[w]) open[w] = Damage.room(D, e * (D.shape.w - .05), D.shape.fa + D.shape.r + .20, 1.15, e, open[w]); most(P.wingFL, 1, .4, .2); most(P.wingFR, 1, .4, .2); part[P.wingRL] = part[P.wingRR] = 0;
    return { part, open };
  }
  // Where something struck, damage.js leaves a mark as wide as the thing. On a car it is a level band at the height of the bumper; a touch that broke nothing leaves only scuffs in the lacquer
  function mark(D, S, a) {
    const o = { x0: S[a], y0: S[a + 1], z0: S[a + 2], x1: S[a + 3], y1: S[a + 4], z1: S[a + 5], width: S[a + 6], deep: S[a + 7] }; if (hypot(o.x1 - o.x0, o.z1 - o.z0) > .06) return o;
    const h = o.width * .5, l = D.shape.l, w = D.shape.w; if (abs(o.z0) / l > abs(o.x0) / w) { o.x1 = min(w - .06, o.x0 + h); o.x0 = max(.06 - w, o.x0 - h); } else { o.z1 = min(l - .1, o.z0 + h); o.z0 = max(.1 - l, o.z0 - h); } o.width = .17; o.deep *= min(1, .30 + D.eaten / 12000); return o;
  }
  class Slot {
    constructor(g, i) { this.g = g; this.i = i; this.D = null; this.ready = this.busy = false; this.wheel = new Float32Array(16); this.dents = new Float32Array(32); this.ends = new Float32Array(256); this.part = new Uint8Array(20); this.open = new Float32Array(20); this.glass = new Float32Array(4); }
    take(D) { this.D = D; this.age = 0; this.turn = ++turn; this.ready = this.busy = false; this.n = -1; this.fresh = true; for (const a of [this.dents, this.ends, this.part, this.open, this.glass]) a.fill(0); this.g.e.plan = SRC[D.type].plan; if (!known.has(D.type)) teach(D.type); }
    drop() { this.D = null; this.ready = this.busy = false; this.turn = 0; }
    news() { // what has changed since the last time
      const D = this.D, jobs = [], E = D.dents, S = D.scrapes; let other = false;
      const W = SRC[D.type].wheel, l = D.shape.l, most = nz => abs(nz) < .7 ? 9 : nz > 0 ? l + W[0] - W[2] + .07 : l - W[1] - W[2] + .07; // the nose gives way as far as the wheels, not over them
      for (let j = max(0, D.nd - 32); j < D.nd; j++) { const k = j % 32, a = k * 8; if (this.dents[k] > E[a + 7] + 1e-6) this.dents[k] = 0; const deep = min(E[a + 7], most(E[a + 5])), d = deep - this.dents[k]; if (d < .002) continue; this.dents[k] = deep; jobs.push({ dent: { x: E[a], y: E[a + 1], z: E[a + 2], nx: E[a + 3], nz: E[a + 5], radius: E[a + 6], depth: d, kind: D.kind[k] } }); }
      for (let j = max(0, D.ns - 32); j < D.ns; j++) { const k = j % 32, a = k * 8; let d = 0; for (let q = 0; q < 8; q++) d = max(d, abs(S[a + q] - this.ends[a + q]) * (q > 5 ? 2 : 1)); if (d < .08) continue; for (let q = 0; q < 8; q++) this.ends[a + q] = S[a + q]; const c = colour(D.tint, k); jobs.push({ scrape: mark(D, S, a), tint: c || [150, 145, 136], stick: c ? .55 : .35 }); }
      for (let i = 0; i < 20; i++) if (D.part[i] !== this.part[i] || D.part[i] && abs(D.open[i] - this.open[i]) > .04) { this.part[i] = D.part[i]; this.open[i] = D.open[i]; other = true; } for (let i = 1; i < 4; i++) if (D.glass[i] >= 1 && this.glass[i] < 1) { this.glass[i] = 1; other = true; }
      return jobs.length || other || this.fresh ? jobs : null;
    }
    ask() {
      const D = this.D; if (this.busy || D.n === this.n) return; this.n = D.n; const jobs = this.news(); if (!jobs) return; this.busy = true;
      bench({ slot: this.i, turn: this.turn, type: D.type, fresh: this.fresh, jobs, state: { ...held(D), lean: Array.from(D.lean), glass: Array.from(D.glass), place: Array.from({ length: 20 }, (_, i) => D.place(i)) } }); this.fresh = false;
    }
    lay(r) { // new points for the graphics chip
      const D = this.D; if (this.vb) { this.vb.destroy(); this.ib.destroy(); } const ix = new Uint32Array(r.index.length + r.glass.length); ix.set(r.index); ix.set(r.glass, r.index.length);
      this.vb = new pc.VertexBuffer(dev, fmt, r.count, { data: r.points }); this.ib = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, ix.length, pc.BUFFER_STATIC, ix.buffer); this.g.set(this, { gloss: [0, r.index.length], glass: [r.index.length, r.glass.length] }); this.vb.storage = this.ib.storage = NONE;
      if (r.loose.length) { if (!D.shed) D.shed = {}; for (const q of r.loose) D.shed[q.part] = q; } this.ready = true; this.tris = r.t; api.ms = r.ms;
    }
    each() { const D = this.D, w = this.wheel; for (let i = 0; i < 4; i++) { const k = D.wheel[i]; w[i * 4] = k.toe; w[i * 4 + 1] = k.camber; w[i * 4 + 2] = k.back; w[i * 4 + 3] = (1 - k.air) * D.shape.r * .19 + .02 * (k.shred || 0) + abs(k.camber) * .18; } } // once a picture: what goes on without bending
  }
  function take(r) { // what comes back from the bench
    if (r.type) return; const q = slots.find(q => q.i === r.slot); if (!q || q.turn !== r.turn || !q.D) { if (r.bad) console.error(r.bad); return; } q.busy = false; if (r.bad) return lose(q.D, r.bad); guard(q.D, () => q.lay(r));
  }

  // what has fallen off one of these cars (Damage.loose) lies there as a small thing of its own, bent as it was
  class Bit {
    constructor(g) { this.g = g; this.id = 0; this.o = null; }
    take(o) {
      const D = o.of, q = D.shed && D.shed[o.part]; this.o = o; this.id = 0; if (!q) return; this.id = o.id; this.empty = !q.index.length; if (this.empty) return; if (this.vb) { this.vb.destroy(); this.ib.destroy(); }
      this.vb = new pc.VertexBuffer(dev, fmt, q.count, { data: q.points }); this.ib = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, q.index.length, pc.BUFFER_STATIC, q.index.buffer); this.g.set({ D, vb: this.vb, ib: this.ib, wheel: ZERO }, { gloss: [0, q.index.length] });
    }
  }

  const api = {
    N, SRC, slots, bits, ms: 0, here: false,
    init(d, make) {
      dev = d; fmt = api.format = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT16, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true },
        { semantic: pc.SEMANTIC_ATTR7, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_ATTR8, components: 4, type: pc.TYPE_UINT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR9, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR10, components: 4, type: pc.TYPE_UINT8, normalize: true }]);
      if (fmt.size !== Dented.STRIDE) throw new Error('bodies.js: the points are laid out otherwise in dented.js'); for (let i = 0; i < N; i++) slots.push(new Slot(make(i, false), i)); for (let i = 0; i < 8; i++) bits.push(new Bit(make(i, true)));
    },
    type(t, parts, lamps, wheel, plan, keep) { SRC[t] = { parts, lamps, wheel, plan, keep }; },
    of(s) { if (!s.dmg) return null; for (const q of slots) if (q.D === s.dmg) return q.ready ? q : null; return null; },
    soon(s) { for (const q of slots) if (q.D && q.D === s.dmg && !q.ready) return true; return false; }, // its body is being bent at this moment: until then it looks as it did
    near(x, z) {
      const L = Broken.list; if (!L.length) { for (const q of slots) if (q.D) q.drop(); return; } hire(); if (typeof Look !== 'undefined' && Look.hurtTile) Look.hurtTile(true);
      const far = D => hypot(D.car.x - x, D.car.z - z), want = L.filter(D => !D.lost && SRC[D.type] && D.car && far(D) < REACH).sort((a, b) => far(a) - far(b)).slice(0, N);
      for (const q of slots) if (q.D && !want.includes(q.D)) q.drop(); for (const D of want) if (!slots.some(q => q.D === D)) { const q = slots.find(q => !q.D); if (q) guard(D, () => q.take(D)); }
      for (const q of slots) if (q.D) { guard(q.D, () => q.ask()); if (q.D) q.each(); }
    },
    // calls put(bit, o) for each part on the road that comes from these cars and can be drawn
    fallen(x, z, put) {
      const far = o => hypot(o.p[0] - x, o.p[2] - z); for (const o of Damage.loose) {
        if (!o.on || !o.of.car || o.of.lost || far(o) > 90) continue; let b = bits.find(b => b.o === o && b.id === o.id);
        if (!b) { b = bits.find(b => !b.id || !b.o.on || b.o.id !== b.id); if (!b) { b = bits.reduce((a, c) => far(c.o) > far(a.o) ? c : a); if (far(b.o) < far(o)) continue; } guard(o.of, () => b.take(o)); } if (b.id && !b.empty) put(b, o);
      }
    },
  };
  return api;
})();
if (typeof window !== 'undefined') window.Bodies = Bodies;
if (typeof module !== 'undefined') module.exports = Bodies;
