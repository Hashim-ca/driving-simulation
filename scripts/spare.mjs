// Triangles smaller than a point of the screen cost a phone more than large ones: with four samples a point it shades the point once for each of them. A middle car had 9 000 triangles
// on some 2 000 points. So before a model is packed (scripts/build.mjs) edges are collapsed onto one of their ends, cheapest first, as long as no surface moves by more than `max` metres
// (after Garland and Heckbert 1997: every point carries the planes round it). No new points are made: normals, colours and the marks in alpha (src/wear.js) stay what they were.
//   spare(glb, { max, tint, bend })   max: metres; tint: colours (0 to 255) that count as the same; bend: cosine between normals that do. The same file comes out every time
// The files in models/ stay as they are; what was worked out lies in node_modules/.cache
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const CACHE = fileURLToPath(new URL('../node_modules/.cache/soma-drive', import.meta.url)), mine = readFileSync(fileURLToPath(import.meta.url), 'utf8');

function thinner(vp, vn, vc, cs, ix, max, tint, bend) {
  const n = vp.length / 3, at = new Int32Array(n), H = new Map(); let g = 0; const q = v => Math.round(v * 4096) + 524288;
  for (let i = 0; i < n; i++) { const k = (q(vp[i * 3]) * 1048576 + q(vp[i * 3 + 1])) + '_' + q(vp[i * 3 + 2]); let j = H.get(k); if (j === undefined) H.set(k, j = g++); at[i] = j; } H.clear();
  const P = new Float64Array(g * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) P[at[i] * 3 + k] = vp[i * 3 + k];
  let T = []; for (let i = 0; i < ix.length; i += 3) if (at[ix[i]] !== at[ix[i + 1]] && at[ix[i + 1]] !== at[ix[i + 2]] && at[ix[i]] !== at[ix[i + 2]]) T.push(ix[i], ix[i + 1], ix[i + 2]);
  T = Uint32Array.from(T); let m = T.length / 3; const Q = new Float64Array(g * 10), W = new Float64Array(g), QB = new Float64Array(g * 10), WB = new Float64Array(g); // the surfaces round a point, and the edges of parts and of colours: each kind counts for itself, or a wide panel would outvote the corner of a window in it
  const plane = (Q, v, a, b, c, d, w) => { const o = v * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; };
  const normal = (a, b, c, o) => { const A = a * 3, B = b * 3, C = c * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2]; o[0] = uy * vz - uz * vy; o[1] = uz * vx - ux * vz; o[2] = ux * vy - uy * vx; return Math.hypot(o[0], o[1], o[2]); };
  const N = [0, 0, 0], M = [0, 0, 0], edges = new Map(), same = (a, b) => { for (let k = 0; k < cs; k++) if (Math.abs(vc[a * cs + k] - vc[b * cs + k]) > (k === 3 ? 0 : 3)) return false; return true; };
  for (let t = 0; t < m; t++) { const a = at[T[t * 3]], b = at[T[t * 3 + 1]], c = at[T[t * 3 + 2]], l = normal(a, b, c, N); if (l < 1e-12) continue; const x = N[0] / l, y = N[1] / l, z = N[2] / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]); for (const v of [a, b, c]) { plane(Q, v, x, y, z, d, l); W[v] += l; }
    for (const [i, j] of [[a, b], [b, c], [c, a]]) { const k = i < j ? i * g + j : j * g + i, V = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], u = V.find(v => at[v] === Math.min(i, j)), w = V.find(v => at[v] === Math.max(i, j)), e = edges.get(k); if (!e) edges.set(k, [1, u, w]); else e[0] = e[0] === 1 && same(e[1], u) && same(e[2], w) ? 2 : 3; } }
  for (let t = 0; t < m; t++) { const V = [at[T[t * 3]], at[T[t * 3 + 1]], at[T[t * 3 + 2]]], l = normal(V[0], V[1], V[2], N); if (l < 1e-12) continue; for (let e = 0; e < 3; e++) { const i = V[e], j = V[(e + 1) % 3]; if (edges.get(i < j ? i * g + j : j * g + i)[0] === 2) continue; /* a border, or a line where two colours or parts meet: a plane through it, upright on the triangle, holds it in place */
    const ex = P[j * 3] - P[i * 3], ey = P[j * 3 + 1] - P[i * 3 + 1], ez = P[j * 3 + 2] - P[i * 3 + 2]; let x = ey * N[2] - ez * N[1], y = ez * N[0] - ex * N[2], z = ex * N[1] - ey * N[0]; const L = Math.hypot(x, y, z) || 1; x /= L; y /= L; z /= L; const w = Math.sqrt(ex * ex + ey * ey + ez * ez), d = -(x * P[i * 3] + y * P[i * 3 + 1] + z * P[i * 3 + 2]); plane(QB, i, x, y, z, d, w); plane(QB, j, x, y, z, d, w); WB[i] += w; WB[j] += w; } }
  edges.clear();
  const off = (Q, W, a, b) => { const o = a * 10, x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2]; return Math.max(0, Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9]) / (W[a] || 1); }, cost = (a, b) => Math.max(off(Q, W, a, b), off(QB, WB, a, b));
  const like = (a, b) => { if (vn[a * 3] * vn[b * 3] + vn[a * 3 + 1] * vn[b * 3 + 1] + vn[a * 3 + 2] * vn[b * 3 + 2] < bend) return false; for (let k = 0; k < cs; k++) if (Math.abs(vc[a * cs + k] - vc[b * cs + k]) > (k === 3 ? 0 : tint)) return false; return true; };
  const lim = max * max; for (let pass = 0; pass < 40; pass++) {
    const head = new Int32Array(g + 1); for (let i = 0; i < m * 3; i++) head[at[T[i]] + 1]++; for (let i = 0; i < g; i++) head[i + 1] += head[i]; const fill = head.slice(), of = new Uint32Array(m * 3); for (let i = 0; i < m * 3; i++) of[fill[at[T[i]]]++] = i / 3 | 0;
    const C = []; for (let t = 0; t < m; t++) for (let e = 0; e < 3; e++) { const a = at[T[t * 3 + e]], b = at[T[t * 3 + (e + 1) % 3]]; let c = cost(a, b); if (c <= lim) C.push([c, a, b]); c = cost(b, a); if (c <= lim) C.push([c, b, a]); }
    if (!C.length) break; C.sort((p, q) => p[0] - q[0]); const still = new Uint8Array(g), to = new Map(); let done = 0;
    for (const [c, a, b] of C) { if (still[a] || still[b]) continue; let ok = true; const map = [];
      for (let k = head[a]; k < head[a + 1] && ok; k++) { const t = of[k] * 3; let w = -1, has = -1; for (let e = 0; e < 3; e++) { const v = T[t + e]; if (at[v] === a) w = v; else if (at[v] === b) has = v; } if (has >= 0) { if (!like(w, has)) ok = false; else if (!map.some(p => p[0] === w)) map.push([w, has]); } }
      if (!ok || !map.length) continue;
      for (let k = head[a]; k < head[a + 1] && ok; k++) { const t = of[k] * 3, V = [T[t], T[t + 1], T[t + 2]], G = V.map(v => at[v]); if (G.includes(b)) continue; const w = V[G.indexOf(a)]; let p = map.find(p => p[0] === w); if (!p) { p = map.find(p => like(w, p[1])); if (!p) { ok = false; break; } map.push([w, p[1]]); }
        const l = normal(G[0], G[1], G[2], N), F = G.map(v => v === a ? b : v), l2 = normal(F[0], F[1], F[2], M); const far = Math.abs(N[0] * (P[b * 3] - P[a * 3]) + N[1] * (P[b * 3 + 1] - P[a * 3 + 1]) + N[2] * (P[b * 3 + 2] - P[a * 3 + 2])) / (l || 1); if (far > 2 * max || l2 < 1e-10 || (N[0] * M[0] + N[1] * M[1] + N[2] * M[2]) < .5 * l * l2) ok = false; }
      if (!ok) continue; for (const [w, v] of map) to.set(w, v); for (let k = 0; k < 10; k++) { Q[b * 10 + k] += Q[a * 10 + k]; QB[b * 10 + k] += QB[a * 10 + k]; } W[b] += W[a]; WB[b] += WB[a]; done++;
      for (let k = head[a]; k < head[a + 1]; k++) for (let e = 0; e < 3; e++) still[at[T[of[k] * 3 + e]]] = 1; still[a] = still[b] = 1; }
    if (!done) break; let o = 0; for (let t = 0; t < m; t++) { const V = [0, 1, 2].map(e => { const v = T[t * 3 + e]; return to.has(v) ? to.get(v) : v; }); if (at[V[0]] === at[V[1]] || at[V[1]] === at[V[2]] || at[V[0]] === at[V[2]]) continue; T[o++] = V[0]; T[o++] = V[1]; T[o++] = V[2]; } m = o / 3;
  }
  return T.slice(0, m * 3);
}

export function spare(glb, how) {
  const name = `${CACHE}/spare-${createHash('sha1').update(mine).update(JSON.stringify(how)).update(glb).digest('hex').slice(0, 20)}.glb`; if (existsSync(name)) return readFileSync(name);
  const g = Buffer.from(glb), n = g.readUInt32LE(12), J = JSON.parse(g.subarray(20, 20 + n)), at = 28 + n, bin = [], views = [], lists = []; let off = 0;
  const from = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView]; return { a, o: at + (v.byteOffset || 0) + (a.byteOffset || 0), s: v.byteStride }; };
  const put = (b, a, target, byteStride) => { views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target, ...(byteStride ? { byteStride } : {}) }); bin.push(b, Buffer.alloc(-b.length & 3)); off += b.length + 3 & ~3; lists.push({ bufferView: views.length - 1, ...a }); return lists.length - 1; };
  for (const m of J.meshes) for (const p of m.primitives) {
    const P = from(p.attributes.POSITION), N = from(p.attributes.NORMAL), C = from(p.attributes.COLOR_0), I = from(p.indices), k = P.a.count, wide = { 5121: 1, 5123: 2, 5125: 4 }[I.a.componentType];
    if (Object.keys(p.attributes).length !== 3 || P.a.componentType !== 5126 || N.a.componentType !== 5120 || C.a.componentType !== 5121 || C.a.type !== 'VEC4') throw new Error('scripts/spare.mjs: a model of another make');
    const vp = new Float32Array(k * 3), vn = new Float32Array(k * 3), vc = new Uint8Array(k * 4), ix = new Uint32Array(I.a.count);
    for (let i = 0; i < k; i++) { for (let e = 0; e < 3; e++) { vp[i * 3 + e] = g.readFloatLE(P.o + i * (P.s || 12) + e * 4); vn[i * 3 + e] = g.readInt8(N.o + i * (N.s || 3) + e) / 127; } for (let e = 0; e < 4; e++) vc[i * 4 + e] = g[C.o + i * (C.s || 4) + e]; }
    for (let i = 0; i < ix.length; i++) ix[i] = g.readUIntLE(I.o + i * wide, wide);
    const T = thinner(vp, vn, vc, 4, ix, how.max, how.tint, how.bend), to = new Int32Array(k).fill(-1), keep = []; for (const v of T) if (to[v] < 0) { to[v] = keep.length; keep.push(v); }
    const p2 = Buffer.alloc(keep.length * 12), n2 = Buffer.alloc(keep.length * 4), c2 = Buffer.alloc(keep.length * 4), i2 = Buffer.alloc(T.length * 2), min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; if (keep.length > 65535) throw new Error('scripts/spare.mjs: too many points');
    keep.forEach((v, i) => { for (let e = 0; e < 3; e++) { const x = vp[v * 3 + e]; p2.writeFloatLE(x, i * 12 + e * 4); min[e] = Math.min(min[e], x); max[e] = Math.max(max[e], x); n2.writeInt8(Math.round(vn[v * 3 + e] * 127), i * 4 + e); } for (let e = 0; e < 4; e++) c2[i * 4 + e] = vc[v * 4 + e]; }); T.forEach((v, i) => i2.writeUInt16LE(to[v], i * 2));
    const a = p.attributes; a.NORMAL = put(n2, { componentType: 5120, count: keep.length, type: 'VEC3', normalized: true }, 34962, 4); a.POSITION = put(p2, { componentType: 5126, count: keep.length, type: 'VEC3', min, max }, 34962); a.COLOR_0 = put(c2, { componentType: 5121, count: keep.length, type: 'VEC4', normalized: true }, 34962); p.indices = put(i2, { componentType: 5123, count: T.length, type: 'SCALAR' }, 34963);
  }
  J.accessors = lists; J.bufferViews = views; J.buffers = [{ byteLength: off }];
  let t = Buffer.from(JSON.stringify(J)); t = Buffer.concat([t, Buffer.alloc(-t.length & 3, ' ')]); const body = Buffer.concat(bin), h = Buffer.alloc(20), b = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + body.length, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4e4f534a, 16); b.writeUInt32LE(body.length, 0); b.writeUInt32LE(0x004e4942, 4);
  const out = Buffer.concat([h, t, b, body]); mkdirSync(CACHE, { recursive: true }); writeFileSync(name, out); return out;
}
