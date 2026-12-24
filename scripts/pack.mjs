// Packs models (.glb) into one bundle for the web. src/unpack.js holds the coder; it runs here with a writer in place of the reader, and with an "oracle" per surface that says what comes
// next. The oracle also decides the order: which triangle is written from which edge, which ones are the mirror image of others.
// What comes back has every number of the model, with points and triangles in another order (and 0 for -0); panes of glass keep theirs, because they are blended. That is checked here,
// at once, for every model. Finished bundles are kept in node_modules/.cache, so only a changed model takes time (about 20 s for all).
import { deflateSync } from 'node:zlib'; import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const code = readFileSync(new URL('../src/unpack.js', import.meta.url), 'utf8'), mine = readFileSync(fileURLToPath(import.meta.url), 'utf8'), Unpack = new Function(code + ';return Unpack')(), CACHE = fileURLToPath(new URL('../node_modules/.cache/soma-drive', import.meta.url));
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, READ = { 5126: 'readInt32LE', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5120: 'readInt8', 5121: 'readUInt8', 5125: 'readInt32LE' };
const F = new Float32Array(1), I = new Int32Array(F.buffer), valOf = b => { I[0] = b; return F[0]; }, bitsOf = v => { F[0] = v; return I[0]; };

// ---------- the writer: the exact counterpart of reader() in unpack.js
function writer() {
  const A = new Uint16Array(Unpack.size()).fill(32768), B = new Uint16Array(Unpack.size()).fill(32768); let out = [], low = 0, range = 0x7fffffff, last = -1, held = 0;
  const push = () => { const top = Math.floor(low / 16777216), c = top > 255 ? 1 : 0, b = top & 255; if (b !== 255 || c) { if (last >= 0) out.push(last + c & 255); for (; held; held--) out.push(255 + c & 255); last = b; } else held++; low = low % 16777216 * 256; }; // a byte waits until no carry can reach it
  const norm = () => { while (range < 8388608) { push(); range *= 256; } };
  const bit = (i, v) => { const a = A[i], b = B[i], m = (range >>> 12) * (a + b >>> 5); if (v) { range = m; A[i] = a + (65535 - a >> 4); B[i] = b + (65535 - b >> 7); } else { low += m; range -= m; A[i] = a - (a >> 4); B[i] = b - (b >> 7); } norm(); return v ? 1 : 0; };
  const raw = (n, v) => { for (let l = n; l > 0;) { const k = l > 8 ? 8 : l, r = range >>> k; low += (v >>> l - k & (1 << k) - 1) * r; range = r; l -= k; norm(); } return v; };
  const tree = (i, n, v) => { let k = 1; for (let q = n - 1; q >= 0; q--) k = k << 1 | bit(i + k, v >> q & 1); return v; };
  const num = (i, v) => {
    const m = Math.abs(v), k = m ? 32 - Math.clz32(m) : 0; if (!Number.isInteger(v) || m > 2147483647) throw new Error('pack.mjs: not a number to write: ' + v);
    tree(i, 4, Math.min(k, 15)); if (!k) return 0; if (k > 14) tree(i + 15, 4, k - 15); bit(i + 32, v < 0 ? 1 : 0); let n = k - 1; if (!n) return v;
    const c = i + 33 + k * 5, b = m >>> n - 1 & 1; bit(c, b); if (--n) { const e = m >>> n - 1 & 1; bit(c + 1 + b, e); if (--n) { bit(c + 3 + e, m >>> n - 1 & 1); n--; } } if (n) raw(n, m & (1 << n) - 1); return v;
  };
  return { bit, raw, tree, num, close() { for (let i = 0; i < 5; i++) push(); const o = Buffer.from(out); out = []; low = 0; range = 0x7fffffff; last = -1; held = 0; return o; } };
}
// ---------- repeats in the JSON of this and all earlier models of the bundle
function finder() {
  const H = new Map(), key = (t, i) => t[i] | t[i + 1] << 8 | t[i + 2] << 16 | t[i + 3] << 24; let fed = 0;
  return bytes => { let base = -1; return { length: bytes.length, byte: i => bytes[i], next(text, tn, last) {
    if (base < 0) base = tn; const i = tn - base, left = bytes.length - i, same = d => { let l = 0; while (l < left && (tn + l - d >= base ? bytes[tn + l - d - base] : text[tn + l - d]) === bytes[i + l]) l++; return l; };
    for (; fed < tn - 3; fed++) { const k = key(text, fed), L = H.get(k); if (L) L.push(fed); else H.set(k, [fed]); }
    const rep = tn >= last ? same(last) : 0; if (rep >= 16) return [rep, last]; let l = 0, d = 0; const L = left >= 4 && H.get(key(bytes, i)); if (L) for (let q = L.length - 1, m = 0; q >= 0 && m < 400; q--, m++) { const n = same(tn - L[q]); if (n > l + (m > 30 ? 1 : 0)) { l = n; d = tn - L[q]; } }
    return rep >= 2 && rep + 4 >= l ? [rep, last] : l >= (d > 4096 ? 6 : 4) ? [l, d] : null;
  } }; };
}
// ---------- the oracle of one surface. idx: corners, pos: three numbers a point, isF: they are floats, kept as their bits
function plan(idx, pos, isF, nv) {
  const nT = idx.length / 3, ids = new Map(), pid = new Int32Array(nv), rep = []; for (let i = 0; i < nv; i++) { const k = pos[i * 3] + ',' + pos[i * 3 + 1] + ',' + pos[i * 3 + 2]; let q = ids.get(k); if (q === undefined) { ids.set(k, q = rep.length); rep.push(i); } pid[i] = q; } // pid: number of the place a point lies at
  const nP = rep.length, over = new Int32Array(nP), P = (t, k) => pid[idx[t * 3 + k]]; for (let q = 0; q < nP; q++) { const i = rep[q] * 3, x = pos[i], m = ids.get((x === 0 ? 0 : isF ? x ^ -2147483648 : -x) + ',' + pos[i + 1] + ',' + pos[i + 2]); over[q] = m === undefined ? -1 : m; } // the place across the middle
  const used = new Uint8Array(nv), seat = new Uint8Array(nP), lost = []; for (const v of idx) { used[v] = 1; seat[pid[v]] = 1; } for (let v = 0; v < nv; v++) if (!used[v]) lost.push(v); const places = seat.reduce((a, b) => a + b, 0) + lost.length;
  const twin = new Int32Array(nT).fill(-1), second = new Uint8Array(nT), key = (a, b, c) => { const m = Math.min(a, b, c); while (a !== m) [a, b, c] = [b, c, a]; return a + ',' + b + ',' + c; }, T = new Map(); for (let t = 0; t < nT; t++) { const k = key(P(t, 0), P(t, 1), P(t, 2)), L = T.get(k); if (L) L.push(t); else T.set(k, [t]); }
  for (let t = 0; t < nT; t++) { if (twin[t] >= 0 || second[t]) continue; const a = over[P(t, 0)], b = over[P(t, 1)], c = over[P(t, 2)]; if (a < 0 || b < 0 || c < 0 || a === b || b === c || a === c) continue; const u = (T.get(key(a, c, b)) || []).find(u => u !== t && twin[u] < 0 && !second[u]); if (u === undefined) continue; const x = [0, 1, 2].reduce((s, k) => { const v = pos[idx[t * 3 + k] * 3]; return s + (isF ? valOf(v) : v); }, 0), [p, s] = x <= 0 ? [t, u] : [u, t]; twin[p] = s; second[s] = 1; }
  const gone = second.slice(), edges = new Map(), nT1 = nT - second.reduce((a, b) => a + b, 0); for (let t = 0; t < nT; t++) if (!second[t]) for (let k = 0; k < 3; k++) { const e = P(t, k) * nP + P(t, (k + 1) % 3), L = edges.get(e); if (L) L.push(t * 4 + k); else edges.set(e, [t * 4 + k]); }
  const p2n = new Int32Array(nP).fill(-1), n2p = new Int32Array(nP + lost.length), v2w = new Int32Array(nv).fill(-1), w2v = new Int32Array(nv), order = [], corners = [], RANK = [0, 2, 4, 3, 1]; let cur = [0, 0, 0], next = 0; const use = (t, a, b, c) => { gone[t] = 1; order.push(t); cur = [a, b, c]; corners.push(a, b, c); }, nodeAt = k => p2n[pid[cur[k]]];
  return { nT1, nP: places, w2v,
    op(a, b, e, s) { let best = 0, t = 0, k = 0; for (const u of edges.get(n2p[b] * nP + n2p[a]) || []) { if (gone[u >> 2]) continue; const c = p2n[P(u >> 2, ((u & 3) + 2) % 3)], o = c < 0 ? 1 : c === e ? 2 : c === s ? 3 : 4; if (!best || RANK[o] > RANK[best]) { best = o; t = u >> 2; k = u & 3; } } if (best) use(t, idx[t * 3 + k], idx[t * 3 + (k + 1) % 3], idx[t * 3 + (k + 2) % 3]); return best; },
    start() { while (gone[next]) next++; use(next, idx[next * 3], idx[next * 3 + 1], idx[next * 3 + 2]); }, old: k => nodeAt(k) >= 0 ? 1 : 0, fresh2: k => nodeAt(k) < 0 ? 1 : 0, ref: (k = 2) => nodeAt(k),
    wedge: k => { const w = v2w[cur[k]]; return w < 0 ? -2 : w; }, made(k, w) { v2w[cur[k]] = w; w2v[w] = cur[k]; }, born(c, k = 2) { const p = pid[cur[k]]; p2n[p] = c; n2p[c] = p; }, lost(w, q) { const v = lost.shift(); w2v[w] = v; v2w[v] = w; rep.push(v); n2p[q] = rep.length - 1; },
    twin(t) { const s = twin[order[t]]; if (s < 0) return 0; cur = [corners[t * 3], corners[t * 3 + 2], corners[t * 3 + 1]].map(u => { const m = over[pid[u]], k = [0, 1, 2].find(k => P(s, k) === m); return idx[s * 3 + k]; }); return 1; }, pos: (i, c) => pos[rep[n2p[i]] * 3 + c] };
}
const gridOf = (a, L, least) => { let best = 0; for (const K of L) { let n = 0; for (const b of a) if (bitsOf(Math.round(valOf(b) * K) / K) === b) n++; const f = n / a.length; if (f >= least + (best ? .03 : 0)) { least = f; best = K; } } return best; }; // steps of 1/K that most of these floats lie on
// Fade.thin (src/fade.js) makes simpler cars in the game: points of one cell become one, and of two triangles back to back the first stays. Which pairs of triangles must change places so that it is the same one as before?
function swaps(cells, R, idx, w2v, TV) {
  const val = k => i => R[k].isF ? valOf(R[k].a[i]) : R[k].a[i], vp = val('POSITION'), vn = val('NORMAL'), vc = val('COLOR_0'), cs = R.COLOR_0.n, nv = R.POSITION.count, T = TV.slice(), nT = T.length / 3, out = [];
  const turn = (a, b, c) => { if (a === b || b === c || a === c) return null; const s = [a, b, c].sort((p, q) => p - q), m = s[0]; return [s.join(), (a === m ? b : b === m ? c : a) === s[1] ? 1 : 0]; };
  const need = cells.map(cell => {
    const ids = new Map(), id = new Int32Array(nv), first = new Map(); for (let i = 0; i < nv; i++) { const a = vn(i * 3), b = vn(i * 3 + 1), c = vn(i * 3 + 2), A = Math.abs(a), B = Math.abs(b), D = Math.abs(c), f = A > B && A > D ? (a > 0 ? 1 : 2) : B > D ? (b > 0 ? 3 : 4) : c > 0 ? 5 : 6, col = q => q < cs ? vc(i * cs + q) / 255 : 1, lum = (col(0) + col(1) + col(2)) / 3, k = [Math.round(vp(i * 3) / cell), Math.floor(vp(i * 3 + 1) / cell + .5), Math.round(vp(i * 3 + 2) / cell), f, col(3) > .5 ? 2 : lum > .35 ? 1 : 0].join(); let q = ids.get(k); if (q === undefined) ids.set(k, q = ids.size); id[i] = q; }
    for (let i = 0; i < nT; i++) { const r = turn(id[idx[i * 3]], id[idx[i * 3 + 1]], id[idx[i * 3 + 2]]); if (r && !first.has(r[0])) first.set(r[0], r[1]); } return { id, first };
  });
  for (let round = 0; round < 9; round++) { let any = false; for (const { id, first } of need) { const seen = new Map(); for (let i = 0; i < nT; i++) { const r = turn(id[w2v[T[i * 3]]], id[w2v[T[i * 3 + 1]]], id[w2v[T[i * 3 + 2]]]); if (!r) continue; const s = seen.get(r[0]), ok = r[1] === first.get(r[0]); if (s === undefined) seen.set(r[0], ok ? -1 : i); else if (s >= 0 && ok) { out.push(s, i); for (let c = 0; c < 3; c++) { const v = T[s * 3 + c]; T[s * 3 + c] = T[i * 3 + c]; T[i * 3 + c] = v; } seen.set(r[0], -1); any = true; } } } if (!any) return out; }
  throw new Error('pack.mjs: no order suits every simpler model');
}
const open = glb => { const g = Buffer.from(glb.buffer, glb.byteOffset, glb.length), n = g.readUInt32LE(12), J = JSON.parse(g.subarray(20, 20 + n)), at = 28 + n; return { g, n, J, at, read(i) { const A = J.accessors[i], v = J.bufferViews[A.bufferView], w = SIZE[A.componentType], k = WIDE[A.type], st = v.byteStride && v.target ? v.byteStride : w * k, o = at + (v.byteOffset || 0) + (A.byteOffset || 0), a = new Int32Array(A.count * k); for (let q = 0; q < A.count; q++) for (let c = 0; c < k; c++) a[q * k + c] = g[READ[A.componentType]](o + q * st + c * w); return { a, n: k, isF: A.componentType === 5126, count: A.count, want: (i, c) => a[i * k + c] }; } }; };
const zero = r => { if (r.isF) for (let i = 0; i < r.a.length; i++) if (r.a[i] === -2147483648) r.a[i] = 0; return r; };
function oracle(name, glb, find) {
  const { g, n, J, at, read } = open(glb), dressed = (J.meshes || []).some(m => m.primitives.some(p => p.attributes.TEXCOORD_0 !== undefined)), cells = name === 'coupe' ? [.105] : dressed ? [] : /_lo$/.test(name) ? [.34, .6] : [.075, .12, .22]; // the cells that main.js calls Fade.thin with
  const plainViews = new Set((J.accessors || []).map(a => a.bufferView)), tail = Buffer.concat(J.bufferViews.filter((v, i) => !plainViews.has(i)).map(v => g.subarray(at + (v.byteOffset || 0), at + (v.byteOffset || 0) + v.byteLength))); // pictures: packed as they are
  return { tail, text: find(g.subarray(20, 20 + n)), size: g.length, acc: read, prim(J, p) {
    const R = {}; for (const k in p.attributes) R[k] = zero(read(p.attributes[k])); const idx = read(p.indices).a, nv = R.POSITION.count, isF = R.POSITION.isF, mat = (J.materials[p.material] || {}).name || '', keep = /glass|shade/.test(mat) ? 1 : 0;
    const e = keep ? { w2v: Int32Array.from({ length: nv }, (_, i) => i), pos: (i, c) => R.POSITION.a[i * 3 + c] } : plan(idx, R.POSITION.a, isF, nv);
    e.idx = idx; e.keep = keep; e.K = isF ? gridOf(R.POSITION.a, [1000, 2000, 4096, 8192, 5000, 10000], .05) : 0; e.KN = R.NORMAL && R.NORMAL.isF ? gridOf(R.NORMAL.a, [2048], 1) : 0; e.tall = /^person/.test(mat) ? 896 : 1024; /* height by width of the people's pictures, times 1024 */ e.swap = []; e.swaps = TV => { if (!keep && cells.length) e.swap = swaps(cells, R, idx, e.w2v, TV); return e.swap.length / 2; };
    e.acc = k => { const { a, n } = R[k], w = e.w2v; return { want: (i, c) => a[w[i] * n + c], nrm: (i, c) => a[w[i] * 3 + c], all(i, at) { const x = w[i] * n, y = w[at / n] * n; for (let c = 0; c < n; c++) if (a[x + c] !== a[y + c]) return 0; return 1; } }; }; return e;
  } };
}
// ---------- the check: everything but the surfaces to the byte; of the surfaces the set of points and the set of triangles with all numbers at their corners. Glass in its order too
function essence(glb) {
  const { g, n, J, read } = open(glb), out = [g.length, g.subarray(20, 20 + n).toString()], mesh = new Set(), at = 28 + n;
  for (const m of J.meshes || []) for (const p of m.primitives) { const V = Object.values(p.attributes).map(i => { mesh.add(i); return zero(read(i)); }), I = read(p.indices).a, vs = []; mesh.add(p.indices); for (let i = 0; i < V[0].count; i++) vs.push(V.map(r => r.a.subarray(i * r.n, i * r.n + r.n).join()).join(';')); const T = []; for (let i = 0; i < I.length; i += 3) { const t = [vs[I[i]], vs[I[i + 1]], vs[I[i + 2]]]; T.push([t.join('|'), [t[1], t[2], t[0]].join('|'), [t[2], t[0], t[1]].join('|')].sort()[0]); } if (!/glass|shade/.test((J.materials[p.material] || {}).name)) { vs.sort(); T.sort(); } out.push(vs.join('\n'), T.join('\n')); }
  const views = new Set((J.accessors || []).map(a => a.bufferView)); (J.accessors || []).forEach((A, i) => { if (!mesh.has(i) && A.bufferView !== undefined) out.push(read(i).a.join()); }); J.bufferViews.forEach((v, i) => { if (!views.has(i)) out.push(g.subarray(at + (v.byteOffset || 0), at + (v.byteOffset || 0) + v.byteLength).toString('latin1')); }); return out;
}

// ---------- the file: a picture of one point whose private chunk 'soMa' holds the models one after the other: name, size of the coded part, size of the pictures in it, data
const crc = b => { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; }, u32 = (v, big) => { const b = Buffer.alloc(4); if (big) b.writeUInt32BE(v); else b.writeUInt32LE(v); return b; };
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([u32(data.length, true), t, u32(crc(t), true)]); };
export function pack(list) { // [[name, glb], ...] -> { file, size: { name: bytes in it } }
  const h = createHash('sha1').update(code).update(mine); for (const [name, glb] of list) h.update(name + '\0' + glb.length + '\0').update(glb); const id = join(CACHE, h.digest('hex')); if (existsSync(id + '.json')) return { file: readFileSync(id + '.png'), size: JSON.parse(readFileSync(id + '.json')) };
  const W = writer(), model = Unpack.codec(W), find = finder(), size = {}, L = list.map(([name, glb]) => { const E = oracle(name, glb, find); model(E); const z = W.close(), d = Buffer.concat([Buffer.from([name.length]), Buffer.from(name), u32(z.length), u32(E.tail.length), z, E.tail]); size[name] = d.length; return d; });
  const C = Unpack.reader(), back = Unpack.codec(C); list.forEach(([name, glb], i) => { const d = L[i].subarray(1 + name.length), z = d.readUInt32LE(0); C.open(d, 8); const a = essence(glb), b = essence(back(null, d.subarray(8 + z))); if (a.length !== b.length || a.some((v, k) => v !== b[k])) throw new Error('scripts/pack.mjs: ' + name + ' does not come back as it was'); });
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])), chunk('soMa', Buffer.concat([u32(L.length), ...L])), chunk('IDAT', deflateSync(Buffer.from([0, 0]))), chunk('IEND', Buffer.alloc(0))]);
  mkdirSync(CACHE, { recursive: true }); for (const [e, v] of [['.png', file], ['.json', JSON.stringify(size)]]) { writeFileSync(id + e + '.' + process.pid, v); renameSync(id + e + '.' + process.pid, id + e); } return { file, size };
}
