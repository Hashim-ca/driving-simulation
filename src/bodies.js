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
    if (mesh.vp) return { vp: mesh.vp, vn: mesh.vn, vc: mesh.vc, ix: mesh.ix }; // tests/broken.js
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
  function insides(type, under, fore, aft) { // under: height of the bonnet there; fore, aft: where the skin of nose and tail is, by |x|
    const S = Damage.shape(type), vp = [], vn = [], vc = [], ix = [], w = S.w, box = (x0, x1, y0, y1, z0, z1, c) => { if (y1 - y0 < .01 || z1 - z0 < .005) return; for (const [n, q] of [[[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]], [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]]]) { const k = vp.length / 3; for (const p of q) { vp.push(...p); vn.push(...n); vc.push(...c, 51); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } };
    const steel = [30, 30, 31], dark = [7, 7, 8], alu = [36, 37, 38], black = [4, 4, 4], f = fore(.3) + .06, r = aft(.3) - .06, H = z => max(S.low + .02, under(z) - .10), mid = (S.low + S.high) / 2;
    for (let i = -4; i < 4; i++) { const a = i * w * .17, b = a + w * .17, q = max(fore(abs(a)), fore(abs(b))) + .055; box(a, b, mid - .055, mid + .055, q, q + .07, steel); } for (const s of [-1, 1]) box(s * .50 - .05, s * .50 + .05, mid - .05, mid + .05, f + .07, S.fa - .1, dark); // beam and rails
    const top = H(f + .20); box(-.56, .56, .24, top, f + .13, f + .165, dark); for (let i = 0; i < 9; i++) box(-.54, .54, .27 + i * (top - .30) / 9, .275 + i * (top - .30) / 9, f + .125, f + .132, alu); box(-.56, .56, top - .02, top + .015, f + .10, f + .17, black); // cooler with its bars, and what holds it
    const e0 = f + .30, e1 = S.fa + .34, top2 = min(H(e0 + .1), H(e1)) - .02; if (S.engine < 0) { box(-.30, .34, .30, top2, e0, e1, dark); box(-.22, .18, top2, top2 + .012, e0 + .08, e1 - .12, steel); box(-.62, -.40, .42, top2 - .03, e0 + .05, e0 + .30, black); box(.42, .62, .45, top2 - .05, e1 - .3, e1, [52, 52, 50]); } else box(-.62, .62, .32, top2, e0, e1, black);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const g = S.fa + S.r - f - .30, a = f + .28 + g * i / 4, b = f + .28 + g * (i + 1) / 4; box(s * (w - .33) - .015, s * (w - .33) + .015, .30, min(H(a), H(b)) - .02, a, b, black); } box(-w * .60, w * .60, .24, H(S.fa + S.r + .05), S.fa + S.r + .05, S.fa + S.r + .08, black); // inner wings, wall before the feet
    for (let i = -4; i < 4; i++) { const a = i * w * .17, b = a + w * .17, q = min(aft(abs(a)), aft(abs(b))) - .055; box(a, b, mid - .05, mid + .055, q - .07, q, steel); } box(-w * .70, w * .70, .30, S.high + .10, min(r, aft(w * .7)) - .16, min(r, aft(w * .7)) - .14, dark); box(-w * .78, w * .78, .27, .30, S.ra + S.r, r - .12, black); return { kind: 1, vp: Float32Array.from(vp), vn: Float32Array.from(vn), vc: Uint8Array.from(vc), ix: Uint32Array.from(ix) };
  }

  // the unhurt body of a type, made once and then copied: a generator
  function* template(type) {
    const src = SRC[type], S = Damage.shape(type), part = parter(type, src.lamps), skin = [new Float32Array(10).fill(9), new Float32Array(10).fill(-9)], roofs = [], owner = [], kinds = [], sources = [], lid = [9, 0], door = [9, 0];
    for (const { mesh, name } of src.parts) {
      const g = fetch(mesh); yield; const { vp: q, vn: m, vc: c, ix } = g; g.kind = 0; sources.push(g);
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t], b = ix[t + 1], d = ix[t + 2], al = c[a * 4 + 3], k = name === 'glass' ? 4 : name === 'lamps' ? 2 : name === 'matte' ? 1 : al === 26 ? 2 : al >= 44 && al <= 58 ? 1 : 0;
        const w = part(name === 'gloss' ? al : 51, k, (q[a * 3] + q[b * 3] + q[d * 3]) / 3, (q[a * 3 + 1] + q[b * 3 + 1] + q[d * 3 + 1]) / 3, (q[a * 3 + 2] + q[b * 3 + 2] + q[d * 3 + 2]) / 3, m[a * 3], m[a * 3 + 2]); if (w !== WHEEL && w !== FIXED) for (const i of [a, b, d]) { const x = min(9, floor(abs(q[i * 3]) * 10)), y = q[i * 3 + 1], z = q[i * 3 + 2]; if (y > S.low - .14 && y < S.high + .06) { skin[0][x] = min(skin[0][x], z); skin[1][x] = max(skin[1][x], z); } } owner.push(w); kinds.push(w === WHEEL || w === FIXED ? name === 'matte' ? 6 : name === 'lamps' ? 7 : name === 'glass' ? 4 : 5 : k);
        if (w === P.bonnet || w === P.lid || w === P.doorR) for (const i of [a, b, d]) { const x = abs(q[i * 3]), y = q[i * 3 + 1], z = q[i * 3 + 2]; if (w === P.bonnet) { if (x < .62) roofs.push(z, y); } else { const L = w === P.lid ? lid : door; if (z < L[0]) { L[0] = z; L[1] = w === P.lid ? y : x; } } }
      } yield;
    }
    let h0 = 9, h1 = -9; for (let i = 0; i < roofs.length; i += 2) { h0 = min(h0, roofs[i]); h1 = max(h1, roofs[i]); } const has = h1 > h0; if (!has) { h0 = -S.l; h1 = -S.l * .5; } const bins = new Float32Array(16).fill(9); for (let i = 0; i < roofs.length; i += 2) { const k = min(15, floor((roofs[i] - h0) / (h1 - h0 + .001) * 16)); bins[k] = min(bins[k], roofs[i + 1]); } for (let k = 14; k >= 0; k--) if (bins[k] > 8) bins[k] = bins[k + 1]; for (let k = 1; k < 16; k++) if (bins[k] > 8) bins[k] = bins[k - 1];
    const under = z => { const v = bins[max(0, min(15, floor((z - h0) / (h1 - h0 + .001) * 16)))]; return v > 8 ? S.hood - .1 : v; }, box = /bus|coach|truck|garbage|cart|moped/.test(type);
    if (!box) { for (let i = 1; i < 10; i++) { if (skin[0][i] > 8) skin[0][i] = skin[0][i - 1]; if (skin[1][i] < -8) skin[1][i] = skin[1][i - 1]; } const at = k => x => skin[k][min(9, floor(x * 10))], g = insides(type, under, at(0), at(1)); sources.push(g); for (let i = 0; i < g.ix.length; i += 3) { owner.push(INNER); kinds.push(1); } }
    let k = 0; const plan = { seats: { x: S.w * .60, z0: S.fa + S.r + .16, z1: S.ra - .12 }, bonnet: has ? { hinge: h1, lock: h0, y: under(h0) } : null, cuts: [], panel: () => owner[k++] };
    const B = yield* Dented.body(sources, plan); for (let t = 0; t < kinds.length; t++) if (kinds[t]) B.kind[t] = kinds[t]; // the rims of the panels come after these
    B.lines = { bonnet: [h1, under(h1)], lid, door }; B.gone[WHEEL] = B.gone[FIXED] = 1; if (/^old/.test(type)) for (let i = 0; i < B.n; i++) B.hurt[i * 4 + 3] = 0; return B; // older bumpers are steel
  }
  const LISTS = ['p', 'q', 'm', 'c', 'hurt', 'way', 'tint', 'of', 'hem', 'squeeze', 'twin', 'i', 'kind', 'part'];
  function copy(B) { const C = Object.assign(new Dented.Body(B.plan), B); const w = { p: 3, q: 3, m: 3, c: 4, hurt: 4, way: 4, tint: 4, of: 1, hem: 1, squeeze: 1, twin: 1 }; for (const k of LISTS) { const n = w[k] ? B.n * w[k] : k === 'i' ? B.t * 3 : B.t, a = new B[k].constructor(Math.ceil(n * 1.35)); a.set(B[k].subarray(0, n)); C[k] = a; } C.gone = B.gone.slice(); return C; }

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
      const first = max(0, D.nd - 32); for (let i = first; i < D.nd; i++) { const k = i % 32, o = k * 8, d = D.dents[o + 7], was = i < this.done && this.done - i <= 32 ? this.deep[k] : 0; if (d - was < .003) continue; for (const w of [0, 1]) B.gone[w] = D.part[w] === 3 && was ? 1 : 0; yield* Dented.dent(B, { x: D.dents[o], y: D.dents[o + 1], z: D.dents[o + 2], nx: D.dents[o + 3], nz: D.dents[o + 5], radius: D.dents[o + 6], depth: d - was, kind: D.kind[k] }, 70000); this.deep[k] = d; yield; } this.done = D.nd;
      for (let i = max(0, D.ns - 32); i < D.ns; i++) { const k = i % 32, o = k * 8, v = D.scrapes[o + 7] + hypot(D.scrapes[o] - D.scrapes[o + 3], D.scrapes[o + 2] - D.scrapes[o + 5]) * 3 + i * 1e-4; if (abs(v - this.rubs[k]) < .02) continue; this.rubs[k] = v; yield* Dented.scrape(B, { x0: D.scrapes[o], y0: D.scrapes[o + 1], z0: D.scrapes[o + 2], x1: D.scrapes[o + 3], y1: D.scrapes[o + 4], z1: D.scrapes[o + 5], width: D.scrapes[o + 6], deep: D.scrapes[o + 7] }, [0, 1, 2].map(j => min(255, D.tint[k * 3 + j] * 255)), D.tint[k * 3] + D.tint[k * 3 + 1] + D.tint[k * 3 + 2] > 0 ? .55 : 0); yield; }
      yield* this.lay();
    }
    // the points as they are drawn: each part turned about its hinge, broken lamps dark, what is gone left out
    *lay() {
      const D = this.D, B = this.B, pose = poses(D, B), n = B.n; if (n > this.cap) { this.cap = Math.ceil(n * 1.25); if (this.vb) this.vb.destroy(); this.vb = new pc.VertexBuffer(dev, fmt, this.cap, { usage: pc.BUFFER_DYNAMIC, data: new ArrayBuffer(this.cap * SIZE) }); } if (B.t * 3 > this.capI) { this.capI = Math.ceil(B.t * 3.75); if (this.ib) this.ib.destroy(); this.ib = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, this.capI, pc.BUFFER_DYNAMIC, new ArrayBuffer(this.capI * 4)); }
      const raw = this.vb.lock(), F = new Float32Array(raw), I16 = new Int16Array(raw), U = new Uint32Array(raw), hu = new Uint32Array(B.hurt.buffer, 0, n), wa = new Uint32Array(B.way.buffer, 0, n), ti = new Uint32Array(B.tint.buffer, 0, n), co = new Uint32Array(B.c.buffer, 0, n), dark = new Uint8Array(40); for (let k = 0; k < 4; k++) dark[P.lampFL + k] = D.part[P.lampFL + k] > 1 ? 1 : 0;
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

  // What has fallen off one of these cars (Damage.loose) is cut out of its body as it was bent and lies there as a small thing of its own
  const ZERO = new Float32Array(16), bits = [];
  class Bit {
    constructor(g) { this.g = g; this.id = 0; this.o = null; }
    take(o) {
      this.o = o; this.id = o.id; this.empty = true; const q = slots.find(q => q.D === o.of && q.B), B = q && q.B; if (!B) { this.id = 0; return; } const at = o.of.place(o.part), map = new Map(), ix = [];
      for (let t = 0; t < B.t; t++) if (B.part[t] === o.part && B.kind[t] !== 4) for (let e = 0; e < 3; e++) { const i = B.i[t * 3 + e]; let k = map.get(i); if (k === undefined) map.set(i, k = map.size); ix.push(k); } if (!ix.length) return;
      const n = map.size; if (this.vb) { this.vb.destroy(); this.ib.destroy(); } const raw = new ArrayBuffer(n * SIZE), F = new Float32Array(raw), I = new Int16Array(raw), U = new Uint8Array(raw);
      for (const [i, k] of map) { const f = k * 12; for (let j = 0; j < 3; j++) { F[f + j] = B.p[i * 3 + j] - at[j]; I[k * 24 + 6 + j] = B.m[i * 3 + j] * 32767; F[f + 6 + j] = B.q[i * 3 + j]; } for (let j = 0; j < 4; j++) { U[k * SIZE + 20 + j] = B.c[i * 4 + j]; U[k * SIZE + 36 + j] = B.hurt[i * 4 + j]; U[k * SIZE + 40 + j] = B.way[i * 4 + j]; U[k * SIZE + 44 + j] = B.tint[i * 4 + j]; } }
      this.vb = new pc.VertexBuffer(dev, fmt, n, { data: raw }); this.ib = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, ix.length, pc.BUFFER_STATIC, Uint32Array.from(ix).buffer); this.empty = false; this.g.set({ D: o.of, vb: this.vb, ib: this.ib, wheel: ZERO }, { gloss: [0, ix.length] });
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

  // a mistake in one wreck must never stop the picture: that car goes on being drawn as one of the many
  const guard = (f, D) => { try { return f(); } catch (e) { D.lost = true; console.error('body of a broken ' + D.type + ': ' + (e && e.stack || e)); return true; } };
  const api = {
    N, SRC, slots, bits,
    init(d, make) { dev = d; fmt = api.format = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT16, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR7, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_ATTR8, components: 4, type: pc.TYPE_UINT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR9, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR10, components: 4, type: pc.TYPE_UINT8, normalize: true }]); for (let i = 0; i < N; i++) slots.push(new Slot(make(i, false))); for (let i = 0; i < 8; i++) bits.push(new Bit(make(i, true))); },
    // what lies on the road and comes from these cars: calls put(bit, o) for each that can be drawn
    fallen(x, z, put) {
      const far = o => hypot(o.p[0] - x, o.p[2] - z); for (const o of Damage.loose) {
        if (!o.on || !o.of.car || far(o) > 90) continue; let b = bits.find(b => b.o === o && b.id === o.id);
        if (!b) { b = bits.find(b => !b.o || !b.o.on || b.o.id !== b.id); if (!b) { b = bits.reduce((a, c) => far(c.o) > far(a.o) ? c : a); if (far(b.o) < far(o)) continue; } guard(() => b.take(o), o.of); } if (b.id && !b.empty) put(b, o);
      }
    },
    type(t, parts, lamps, wheel, plan) { SRC[t] = { parts, lamps, wheel, plan }; },
    of(s) { if (!s.dmg) return null; for (const q of slots) if (q.D === s.dmg) return q.ready ? q : null; return null; },
    near(x, z, ms = MS) {
      const L = Broken.list; if (!L.length) { for (const q of slots) if (q.D) q.drop(); return; } const want = L.filter(D => !D.lost && SRC[D.type] && D.car && hypot(D.car.x - x, D.car.z - z) < REACH).sort((a, b) => hypot(a.car.x - x, a.car.z - z) - hypot(b.car.x - x, b.car.z - z)).slice(0, N);
      for (const q of slots) if (q.D && !want.includes(q.D)) q.drop(); for (const D of want) if (!slots.some(q => q.D === D)) { const q = slots.find(q => !q.D); if (q) q.take(D); }
      const end = performance.now() + ms; for (const D of want) { const q = slots.find(q => q.D === D); if (!q) continue; if (!q.work && q.want()) q.work = q.bend(); while (q.work) { const done = guard(() => q.work.next().done, D); if (D.lost) { q.drop(); break; } if (done) { q.work = q.want() ? q.bend() : null; if (!q.work) break; } if (performance.now() > end) break; } if (q.D) q.each(); if (performance.now() > end) break; }
    },
    OWN, forgetAll() { TEMPLATE.clear(); for (const q of slots) q.drop(); }, // for tests
  };
  return api;
})();
if (typeof window !== 'undefined') window.Bodies = Bodies;
if (typeof module !== 'undefined') module.exports = Bodies;
