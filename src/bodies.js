// Bodies: the nearest broken cars get a body of their own, bent on the processor (dented.js) by what damage.js says; all others stay in the shared instances of main.js.
//
//   Bodies.init(dev, make)       make(name, n): a list of n cars as main.js makes them, but with meshes of its own
//   Bodies.type(t, parts, lamps) the parts of the near model: [{ mesh, name }], and where its lamps are
//   Bodies.near(list, x, z)      once a picture: who gets one of the N bodies, and up to MS milliseconds of work on them
//   Bodies.of(s)                 the body of a car if it stands ready, or null
//
// A body is drawn with the same material, the same program and the same row of numbers as before, with the flag OWN on top (wear.js): so the unhurt parts look exactly as they did.
// Its points carry four things more: where each was when the car was new (all patterns, plates and lettering are laid on by that), what happened to it, which way, and whose paint sticks to it.
const Bodies = (() => {
  const { abs, max, min, sin, cos, sqrt, hypot, floor, PI } = Math, N = 6, MS = 3, REACH = 95, OWN = 262144, SRC = {}, TEMPLATE = new Map(), slots = [], jobs = []; let dev = null, fmt = null;
  const P = Damage.P, SHELL = Dented.SHELL, INNER = Dented.INNER, WHEEL = 29, GLASSF = 24, GLASSR = 25, GLASSL = 26, GLASSRR = 27, FIXED = 28; // more parts than damage.js knows: panes, wheels, and what lies on the road
  const CODE = { 1: P.bonnet, 2: P.lid, 4: P.bumperF, 5: P.bumperR, 6: P.wingFL, 7: P.wingFR, 8: P.doorL, 9: P.doorR };

  // what is on the graphics chip is read back: nobody keeps the points of thirty cars in memory for the one that is hit
  function fetch(mesh) {
    const gl = dev.gl, vb = mesh.vertexBuffer, ib = mesh.indexBuffer[0], raw = new ArrayBuffer(vb.numBytes), idx = ib.format === pc.INDEXFORMAT_UINT32 ? new Uint32Array(ib.numIndices) : ib.format === pc.INDEXFORMAT_UINT16 ? new Uint16Array(ib.numIndices) : new Uint8Array(ib.numIndices);
    for (const [b, a] of [[vb, new Uint8Array(raw)], [ib, idx]]) if (b.storage && b.storage.byteLength) a.set ? a.set(new a.constructor(b.storage.buffer || b.storage, 0, a.length)) : 0; else { if (!b.impl.initialized) b.unlock(); gl.bindBuffer(gl.COPY_READ_BUFFER, b.impl.bufferId); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, a); gl.bindBuffer(gl.COPY_READ_BUFFER, null); }
    const n = vb.numVertices, out = {}, T = { [pc.TYPE_FLOAT32]: Float32Array, [pc.TYPE_UINT8]: Uint8Array, [pc.TYPE_INT8]: Int8Array, [pc.TYPE_INT16]: Int16Array, [pc.TYPE_UINT16]: Uint16Array };
    for (const [key, name, w] of [['vp', pc.SEMANTIC_POSITION, 3], ['vn', pc.SEMANTIC_NORMAL, 3], ['vc', pc.SEMANTIC_COLOR, 4]]) {
      const e = vb.format.elements.find(e => e.name === name), A = new T[e.dataType](raw, e.offset, ((raw.byteLength - e.offset) / T[e.dataType].BYTES_PER_ELEMENT) | 0), st = (e.stride || vb.format.size) / T[e.dataType].BYTES_PER_ELEMENT, o = key === 'vc' ? new Uint8Array(n * 4) : new Float32Array(n * 3), k = key === 'vc' ? e.dataType === pc.TYPE_FLOAT32 ? 255 : 1 : e.normalize ? 1 / (e.dataType === pc.TYPE_INT8 ? 127 : 32767) : 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) o[i * w + j] = j < e.numComponents ? A[i * st + j] * k : 255; out[key] = o;
    }
    out.ix = idx; return out;
  }

  // Which part of the car a triangle belongs to: painted panels carry their number (models/cars.py), the rest goes by its place
  function parter(type, lamps) {
    const S = Damage.shape(type), W = SRC[type].wheel, h = Wear.PLATES[type] || [.5, .7], box = lamps.map(q => [q.p[0], q.p[1], q.p[2], q.w + .05, q.h + .045, q.red ? P.lampRL : P.lampFL]);
    return (alpha, kind, x, y, z, nx, nz) => {
      const X = abs(x), R = x < 0 ? 0 : 1; if (W && X > W[3] - .02) { const f = hypot(y - W[2], z - (z < 0 ? W[0] : W[1])); if (f < W[2] * 1.02) return WHEEL; } if (alpha === 45 || alpha === 54 || alpha === 56 || alpha === 58 || alpha === 53) return FIXED;
      if (kind === 4) return X > .42 && abs(nx) > .55 ? x < 0 ? GLASSL : GLASSRR : nz < 0 ? GLASSF : GLASSR; if (alpha > 229 && CODE[255 - alpha] !== undefined) return CODE[255 - alpha];
      for (const b of box) if (abs(x - b[0]) < b[3] && abs(y - b[1]) < b[4] && (b[5] === P.lampFL ? z < b[2] + .32 : z > b[2] - .32)) return b[5] + R;
      if (X > S.w - .03 && y > S.hood - .02 && y < S.roof * .85 && z < -.2 && z > S.fa) return P.mirrorL + R; if (X < .17 && z < -S.l + .16 && abs(y - h[0]) < .09) return P.plateF; if (X < .17 && z > S.l - .22 && abs(y - h[1]) < .09) return P.plateR;
      if (alpha === 1 || alpha === 50) return P.bumperF; if (z < S.fa - S.r - .02 && y < S.hood - .06) return P.bumperF; if (z > S.ra + S.r + .02 && y < S.high + .12) return P.bumperR; if (alpha > 229 && X > S.w - .16 && z > S.ra - S.r - .25 && y < S.deck) return P.wingRL + R; return SHELL;
    };
  }

  // what one sees behind a bumper that has gone and under a bonnet that gapes: beam, cooler, rails, engine or a closed tray, splash walls
  function insides(type, under, nose, tail) {
    const S = Damage.shape(type), vp = [], vn = [], vc = [], ix = [], w = S.w, box = (x0, x1, y0, y1, z0, z1, c) => { if (y1 - y0 < .01 || z1 - z0 < .005) return; for (const [n, q] of [[[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]]]) { const k = vp.length / 3; for (const p of q) { vp.push(...p); vn.push(...n); vc.push(...c, 51); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
    const steel = [30, 30, 31], dark = [7, 7, 8], alu = [36, 37, 38], black = [4, 4, 4], f = nose + .06, r = tail - .06, H = z => max(S.low + .02, under(z) - .05), mid = (S.low + S.high) / 2;
    box(-w * .74, w * .74, mid - .055, mid + .055, f, f + .07, steel); for (const s of [-1, 1]) box(s * .50 - .05, s * .50 + .05, mid - .05, mid + .05, f + .07, S.fa - .1, dark); // beam and rails
    const top = H(f + .20); box(-.56, .56, .24, top, f + .13, f + .165, dark); for (let i = 0; i < 9; i++) box(-.54, .54, .27 + i * (top - .30) / 9, .275 + i * (top - .30) / 9, f + .125, f + .132, alu); box(-.68, .68, top - .02, top + .015, f + .10, f + .17, black); // cooler with its bars, and what holds it
    const e0 = f + .30, e1 = S.fa + .34, top2 = min(H(e0 + .1), H(e1)) - .02; if (S.engine < 0) { box(-.30, .34, .30, top2, e0, e1, dark); box(-.22, .18, top2, top2 + .012, e0 + .08, e1 - .12, steel); box(-.62, -.40, .42, top2 - .03, e0 + .05, e0 + .30, black); box(.42, .62, .45, top2 - .05, e1 - .3, e1, [52, 52, 50]); } else box(-.62, .62, .32, top2, e0, e1, black);
    for (const s of [-1, 1]) box(s * (w - .20) - .015, s * (w - .20) + .015, .30, H(S.fa), f + .2, S.fa + S.r + .2, black); box(-w + .20, w - .20, .24, H(S.fa + S.r + .22), S.fa + S.r + .22, S.fa + S.r + .25, black); // inner wings, wall before the feet
    box(-w * .72, w * .72, mid - .05, mid + .055, r - .07, r, steel); box(-w * .80, w * .80, .30, S.high + .10, r - .14, r - .12, dark); box(-w * .78, w * .78, .27, .30, S.ra + S.r, r - .12, black); return { kind: 1, vp: Float32Array.from(vp), vn: Float32Array.from(vn), vc: Uint8Array.from(vc), ix: Uint32Array.from(ix) };
  }

  // the unhurt body of a type, made once and then copied: a generator
  function* template(type) {
    const src = SRC[type], B = new Dented.Body(), S = Damage.shape(type), part = parter(type, src.lamps), parts = src.parts; let nose = -S.l, tail = S.l; const roofs = [];
    for (const { mesh, name } of parts) {
      const g = fetch(mesh); yield; const t0 = B.t; B.add({ kind: name === 'glass' ? 4 : 0, ...g }, 255); yield; const c = B.c, q = B.q, m = B.m;
      for (let t = t0; t < B.t; t++) { const a = B.i[t * 3], b = B.i[t * 3 + 1], d = B.i[t * 3 + 2], al = c[a * 4 + 3], k = name === 'glass' ? 4 : name === 'lamps' ? 2 : name === 'matte' ? 1 : al > 229 ? 0 : al === 26 ? 2 : al >= 44 && al <= 58 ? 1 : 0; B.kind[t] = k; const w = part(name === 'gloss' ? al : 51, k, (q[a * 3] + q[b * 3] + q[d * 3]) / 3, (q[a * 3 + 1] + q[b * 3 + 1] + q[d * 3 + 1]) / 3, (q[a * 3 + 2] + q[b * 3 + 2] + q[d * 3 + 2]) / 3, m[a * 3], m[a * 3 + 2]); B.part[t] = w; if (w === WHEEL || w === FIXED) B.kind[t] = name === 'matte' ? 6 : name === 'lamps' ? 7 : name === 'glass' ? 4 : 5; if (w === P.bonnet) for (const i of [a, b, d]) if (abs(q[i * 3]) < .62) roofs.push(q[i * 3 + 2], q[i * 3 + 1]); if (!(t & 2047)) yield; }
    }
    let h0 = 9, h1 = -9; for (let i = 0; i < roofs.length; i += 2) { h0 = min(h0, roofs[i]); h1 = max(h1, roofs[i]); } if (h1 < h0) { h0 = -S.l; h1 = -S.l * .5; } const bins = new Float32Array(16).fill(9); for (let i = 0; i < roofs.length; i += 2) { const k = min(15, floor((roofs[i] - h0) / (h1 - h0 + .001) * 16)); bins[k] = min(bins[k], roofs[i + 1]); } for (let k = 14; k >= 0; k--) if (bins[k] > 8) bins[k] = bins[k + 1]; for (let k = 1; k < 16; k++) if (bins[k] > 8) bins[k] = bins[k - 1];
    const under = z => { const v = bins[max(0, min(15, floor((z - h0) / (h1 - h0 + .001) * 16)))]; return v > 8 ? S.hood - .1 : v; };
    B.seats = [S.w * .60, S.fa + S.r + .16, S.ra - .12]; B.nose = [S.high + .06, h0 + .04]; B.hinge = [-h1, max(.4, h1 - h0)]; B.lines = { bonnet: [h1, under(h1)], }; if (!/bus|coach|truck|garbage|cart|moped/.test(type)) B.add(insides(type, under, nose, tail), INNER); yield;
    { let lid = [9, 0], door = [9, 0], rear = 9; for (let t = 0; t < B.t; t++) { const w = B.part[t]; if (w !== P.lid && w !== P.doorR) continue; for (let e = 0; e < 3; e++) { const o = B.i[t * 3 + e] * 3; if (w === P.lid && B.q[o + 2] < lid[0]) lid = [B.q[o + 2], B.q[o + 1]]; if (w === P.doorR && B.q[o + 2] < door[0]) door = [B.q[o + 2], abs(B.q[o])]; } } B.lines.lid = lid; B.lines.door = door; void rear; }
    B.gone = new Uint8Array(40); B.gone[WHEEL] = B.gone[FIXED] = 1; yield; Dented.settle(B); yield; Dented.pair(B); yield; Dented.hems(B); yield; Dented.pair(B); B.base = B.n;
    for (let i = 0; i < B.n; i++) B.hurt[i * 4 + 3] = Dented.PLASTIC.has(B.of[i]) && !/^old/.test(type) ? 255 : 0; return B;
  }
  const LISTS = ['p', 'q', 'm', 'c', 'hurt', 'way', 'tint', 'of', 'hem', 'squeeze', 'twin', 'i', 'kind', 'part'];
  function copy(B) { const C = Object.assign(new Dented.Body(), B); const w = { p: 3, q: 3, m: 3, c: 4, hurt: 4, way: 4, tint: 4, of: 1, hem: 1, squeeze: 1, twin: 1 }; for (const k of LISTS) { const n = w[k] ? B.n * w[k] : k === 'i' ? B.t * 3 : B.t, a = new B[k].constructor(Math.ceil(n * 1.35)); a.set(B[k].subarray(0, n)); C[k] = a; } C.mid = new Map(); C.gone = B.gone.slice(); return C; }

  // a scrape: everything that stands out along the line, in a band as wide as what touched. Its ends taper; the lines in it are the shader's
  function* scratch(B, S, o, hue) {
    let x0 = S[o], y0 = S[o + 1], z0 = S[o + 2], x1 = S[o + 3], y1 = S[o + 4], z1 = S[o + 5]; const width = S[o + 6], deep = S[o + 7], L = Damage.shape(B.type), spot = hypot(x1 - x0, z1 - z0) < .06, end = abs(z0) / L.l > abs(x0) / L.w; let high = min(.12, width * .5);
    if (spot) { const w = min(.75, width * .5) * .85; if (end) { x0 -= w; x1 += w; } else { z0 -= w; z1 += w; } high = .085; } const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-6, l = sqrt(l2), sx = dx / l, sz = dz / l;
    const at = (x, y, z) => { const t = max(0, min(1, ((x - x0) * dx + (z - z0) * dz) / l2)), a = x - x0 - dx * t, c = z - z0 - dz * t; if (hypot(a, c) > .30) return 9; return abs(y - y0 - dy * t); };
    yield* Dented.finer(B, (x, y, z, i) => B.of[i] >= GLASSF ? 9 : at(x, y, z) < high + .04 ? .05 : 9, 90000);
    for (let i = 0; i < B.n; i++) {
      if (B.of[i] === INNER || B.of[i] === WHEEL || B.of[i] === FIXED) continue; const k = i * 3, x = B.q[k], y = B.q[k + 1], z = B.q[k + 2], h = at(x, y, z); if (h > high * 1.3) continue; const out = end ? B.m[k + 2] * (z0 < 0 ? -1 : 1) : B.m[k] * (x0 < 0 ? -1 : 1); if (out < .25) continue;
      const t = ((x - x0) * sx + (z - z0) * sz) / l, taper = min(1, min(t, 1 - t) * l / .14 + .15), band = 1 - max(0, (h / high - .55) / .75), n = Dented.noise(x * 6, y * 14, z * 6), v = deep * max(0, taper) * band * (.55 + .75 * n) * min(1, (out - .2) * 2.2); if (v < .02) continue;
      const j = i * 4; B.hurt[j] = max(B.hurt[j], min(255, v * 255)); if (hue) { const s = min(255, v * 330 * (.3 + n)); if (s > B.hurt[j + 1]) { B.hurt[j + 1] = s; for (let c = 0; c < 3; c++) B.tint[j + c] = min(255, hue[c] * 255); B.tint[j + 3] = 255; } } B.way[j] = sx * 127; B.way[j + 1] = 0; B.way[j + 2] = sz * 127;
    }
  }

  // ---------- one body on the graphics chip. A point: place 12, normal 8, colour 4, place when new 12, hurt 4, way 4, tint 4: 48 bytes
  const SIZE = 48;
  class Slot {
    constructor(g) { this.g = g; this.D = null; this.ready = false; this.B = null; this.work = null; this.cap = this.capI = 0; this.vb = null; this.wheel = new Float32Array(16); }
    take(D) { this.D = D; this.ready = false; this.B = null; this.n = -1; this.done = 0; this.deep = new Float32Array(32); this.rubs = new Float32Array(64); this.work = null; this.look = ''; this.g.e.plan = SRC[D.type].plan; }
    drop() { this.D = null; this.ready = false; this.B = null; this.work = null; }
    want() { // is there anything new to be bent?
      const D = this.D; if (D.n === this.n) return false; let s = D.nd * 7 + D.ns, i; for (i = 0; i < 20; i++) s = s * 4 + D.part[i] & 0xffffff; for (i = 1; i < 4; i++) s = s * 2 + (D.glass[i] > .5) & 0xffffff; let d = 0; for (i = 0; i < 32; i++) d += D.dents[i * 8 + 7] + D.scrapes[i * 8 + 7] + abs(D.scrapes[i * 8] - D.scrapes[i * 8 + 3]) + abs(D.scrapes[i * 8 + 2] - D.scrapes[i * 8 + 5]); const k = s + ':' + d.toFixed(2); this.n = D.n; if (k === this.look) return false; this.look = k; return true;
    }
    *bend() {
      const D = this.D, type = D.type; let T = TEMPLATE.get(type); if (!T) { T = yield* template(type); T.type = type; TEMPLATE.set(type, T); if (TEMPLATE.size > 7) TEMPLATE.delete(TEMPLATE.keys().next().value); } if (!this.B) { this.B = copy(T); this.B.type = type; yield; } const B = this.B;
      const first = max(0, D.nd - 32); for (let i = first; i < D.nd; i++) { const k = i % 32, o = k * 8, d = D.dents[o + 7], was = i < this.done && this.done - i <= 32 ? this.deep[k] : 0; if (d - was < .003) continue; for (const w of [0, 1]) B.gone[w] = D.part[w] === 3 && was ? 1 : 0; yield* Dented.dent(B, { x: D.dents[o], y: D.dents[o + 1], z: D.dents[o + 2], nx: D.dents[o + 3], nz: D.dents[o + 5], radius: D.dents[o + 6], depth: d - was, kind: D.kind[k] }, 60000); this.deep[k] = d; yield; } this.done = D.nd;
      const hue = D.hue && Bodies.paint ? Bodies.paint(D.hue) : null; for (let i = max(0, D.ns - 32); i < D.ns; i++) { const k = i % 32, o = k * 8, v = D.scrapes[o + 7] + hypot(D.scrapes[o] - D.scrapes[o + 3], D.scrapes[o + 2] - D.scrapes[o + 5]) * 3 + i * 1e-4; if (abs(v - this.rubs[k]) < .02) continue; this.rubs[k] = v; yield* scratch(B, D.scrapes, o, hue); yield; }
      yield* this.lay();
    }
    // the points as they are drawn: each part turned about its hinge, broken lamps dark, what is gone left out
    *lay() {
      const D = this.D, B = this.B, pose = poses(D, B), n = B.n; if (n > this.cap) { this.cap = Math.ceil(n * 1.25); if (this.vb) this.vb.destroy(); this.vb = new pc.VertexBuffer(dev, fmt, this.cap, { usage: pc.BUFFER_DYNAMIC, data: new ArrayBuffer(this.cap * SIZE) }); } if (B.t * 3 > this.capI) { this.capI = Math.ceil(B.t * 3.75); if (this.ib) this.ib.destroy(); this.ib = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, this.capI, pc.BUFFER_DYNAMIC, new ArrayBuffer(this.capI * 4)); }
      const raw = this.vb.lock(), F = new Float32Array(raw), I16 = new Int16Array(raw), U = new Uint32Array(raw), hu = new Uint32Array(B.hurt.buffer), wa = new Uint32Array(B.way.buffer), ti = new Uint32Array(B.tint.buffer), co = new Uint32Array(B.c.buffer), dark = new Uint8Array(40); for (let k = 0; k < 4; k++) dark[P.lampFL + k] = D.part[P.lampFL + k] > 1 ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const o = i * 3, w = B.of[i], M = pose[w], f = i * 12; let x = B.p[o], y = B.p[o + 1], z = B.p[o + 2], a = B.m[o], b = B.m[o + 1], c = B.m[o + 2]; if (M) { const X = x, Y = y, Z = z, A = a, G = b, C = c; x = M[0] * X + M[1] * Y + M[2] * Z + M[3]; y = max(.012, M[4] * X + M[5] * Y + M[6] * Z + M[7]); z = M[8] * X + M[9] * Y + M[10] * Z + M[11]; a = M[0] * A + M[1] * G + M[2] * C; b = M[4] * A + M[5] * G + M[6] * C; c = M[8] * A + M[9] * G + M[10] * C; }
        F[f] = x; F[f + 1] = y; F[f + 2] = z; const s = i * 24 + 6; I16[s] = a * 32767; I16[s + 1] = b * 32767; I16[s + 2] = c * 32767; const v = co[i]; U[f + 5] = dark[w] ? (v >>> 3 & 0x1f1f1f) | 51 << 24 : v; F[f + 6] = B.q[o]; F[f + 7] = B.q[o + 1]; F[f + 8] = B.q[o + 2]; U[f + 9] = hu[i]; U[f + 10] = wa[i]; U[f + 11] = ti[i]; if ((i & 16383) === 16383) yield;
      }
      const ix = new Uint32Array(this.ib.lock()), gone = new Uint8Array(40); for (let k = 0; k < 20; k++) gone[k] = D.part[k] === 3 ? 1 : 0; gone[P.bonnet] = gone[P.lid] = gone[P.doorL] = gone[P.doorR] = 0; for (let k = 0; k < 4; k++) { gone[P.wingFL + k] = 0; gone[P.lampFL + k] = 0; } gone[GLASSR] = D.glass[1] > .5 ? 1 : 0; gone[GLASSL] = D.glass[2] > .5 ? 1 : 0; gone[GLASSRR] = D.glass[3] > .5 ? 1 : 0;
      const names = SRC[D.type].parts.map(p => p.name), runs = {}, has = k => names.includes(k), drawn = ['gloss', has('matte') ? 'matte' : 'gloss', has('lamps') ? 'lamps' : 'gloss', 'gloss', 'glass', 'gloss', 'matte', 'lamps']; let at = 0; for (const name of names) { const from = at; for (let t = 0; t < B.t; t++) { const w = B.part[t]; if (gone[w]) continue; if (drawn[B.kind[t]] !== name) continue; ix[at++] = B.i[t * 3]; ix[at++] = B.i[t * 3 + 1]; ix[at++] = B.i[t * 3 + 2]; } runs[name] = [from, at - from]; }
      this.vb.unlock(0, n * SIZE); this.ib.unlock(); this.g.set(this, runs); const wh = this.wheel; for (let i = 0; i < 4; i++) { const w = D.wheel[i]; wh[i * 4] = w.toe; wh[i * 4 + 1] = w.camber; wh[i * 4 + 2] = w.back; } this.ready = true;
    }
    each() { // once a picture: what goes on without bending
      const D = this.D, w = this.wheel; for (let i = 0; i < 4; i++) { const k = D.wheel[i]; w[i * 4 + 3] = (1 - k.air) * D.shape.r * .19 + abs(k.camber) * .18; }
    }
  }

  // how each part hangs: 3 by 4 numbers, or nothing
  function poses(D, B) {
    const S = D.shape, out = [], turn = (axis, a, x, y, z, mx = 0, my = 0, mz = 0) => { const c = cos(a), s = sin(a), R = axis === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1]; return [R[0], R[1], R[2], x + mx - R[0] * x - R[1] * y - R[2] * z, R[3], R[4], R[5], y + my - R[3] * x - R[4] * y - R[5] * z, R[6], R[7], R[8], z + mz - R[6] * x - R[7] * y - R[8] * z]; };
    const lop = k => { const f = k ? 1 : -1; let best = 0, x = 0; for (let i = 0; i < min(D.nd, 32); i++) if (D.dents[i * 8 + 2] * f > S.l * .5 && D.dents[i * 8 + 7] > best) { best = D.dents[i * 8 + 7]; x = D.dents[i * 8]; } return x > 0 ? 1 : -1; }; // the side that was struck comes down
    for (const k of [0, 1]) { const st = D.part[k], s = lop(k), v = D.strain[k]; if (st === 1) out[k] = turn(2, -s * .022 * (v + .3), -s * S.w * .85, S.high, 0, 0, -.004, (k ? 1 : -1) * .010); else if (st === 2) { const a = min(.26, (S.low - .06) / (S.w * 1.6)); out[k] = turn(2, -s * a, -s * S.w * .85, S.high, 0, 0, -.02, (k ? 1 : -1) * .07); } }
    const op = i => D.part[i] ? D.open[i] : 0; if (op(P.bonnet)) out[P.bonnet] = turn(0, op(P.bonnet) * .30, 0, B.lines.bonnet[1], B.lines.bonnet[0]); if (op(P.lid)) out[P.lid] = turn(0, -op(P.lid) * .42, 0, B.lines.lid[1], B.lines.lid[0]);
    for (const [i, s] of [[P.doorL, -1], [P.doorR, 1]]) if (op(i)) out[i] = turn(1, s * op(i) * .20, s * B.lines.door[1], 0, B.lines.door[0]);
    for (const [i, s] of [[P.mirrorL, -1], [P.mirrorR, 1]]) if (D.part[i] === 1) out[i] = turn(1, -s * .75, s * S.w, 0, -S.l * .30); else if (D.part[i] === 2) out[i] = turn(2, -s * 1.25, s * S.w, S.hood + .12, 0, 0, -.05, 0);
    for (const [i, k] of [[P.plateF, 0], [P.plateR, 1]]) { const h = (Wear.PLATES[D.type] || [.5, .7])[k]; if (D.part[i] === 2) out[i] = turn(2, .62, -.14, h + .06, 0); if (out[k] && h < S.high + .15) out[i] = out[i] || out[k]; }
    for (let k = 0; k < 4; k++) if (D.part[P.lampFL + k] > 1) out[P.lampFL + k] = [1, 0, 0, 0, 0, 1, 0, -.012, 0, 0, 1, (k < 2 ? 1 : -1) * .045]; return out;
  }

  const api = {
    N, SRC, slots, paint: null,
    init(d, make) { dev = d; fmt = api.format = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT16, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR7, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_ATTR8, components: 4, type: pc.TYPE_UINT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR9, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR10, components: 4, type: pc.TYPE_UINT8, normalize: true }]); for (let i = 0; i < N; i++) slots.push(new Slot(make(i))); },
    type(t, parts, lamps, wheel, plan) { SRC[t] = { parts, lamps, wheel, plan }; },
    of(s) { if (!s.broke) return null; for (const q of slots) if (q.D === s.broke) return q.ready ? q : null; return null; },
    near(x, z, ms = MS) {
      const L = Broken.list; if (!L.length) { for (const q of slots) if (q.D) q.drop(); return; } const want = L.filter(D => SRC[D.type] && D.car && hypot(D.car.x - x, D.car.z - z) < REACH).sort((a, b) => hypot(a.car.x - x, a.car.z - z) - hypot(b.car.x - x, b.car.z - z)).slice(0, N);
      for (const q of slots) if (q.D && !want.includes(q.D)) q.drop(); for (const D of want) if (!slots.some(q => q.D === D)) { const q = slots.find(q => !q.D); if (q) q.take(D); }
      const end = performance.now() + ms; for (const D of want) { const q = slots.find(q => q.D === D); if (!q) continue; if (!q.work && q.want()) q.work = q.bend(); while (q.work) { if (q.work.next().done) { q.work = q.want() ? q.bend() : null; if (!q.work) break; } if (performance.now() > end) break; } q.each(); if (performance.now() > end) break; }
    },
    OWN,
  };
  return api;
})();
if (typeof window !== 'undefined') window.Bodies = Bodies;
if (typeof module !== 'undefined') module.exports = Bodies;
