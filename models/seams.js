// Thin lines of the coupe that broke up into crawling dots, seen from a few metres. Run after models/coupe.py: node models/seams.js
// (1) The dark sheet over the rear lies a millimetre and a half below the skin. The side of that step looked away and was black: it takes the normal of the skin beside it.
// (2) Shut lines are black strips of four to five millimetres: their points get the alpha 80, by which the shader (look.js: lkSeam) lets them fade into the paint where they are thinner than a pixel.
const fs = require('fs'), file = require('path').join(__dirname, 'cars', 'coupe.glb'), b = fs.readFileSync(file), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), at = 28 + n;
const SIZE = { 5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
const view = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], s = SIZE[a.componentType], step = v.byteStride || s * WIDE[a.type]; return { n: a.count, w: WIDE[a.type], s, type: a.componentType, at: (k, c) => at + (v.byteOffset || 0) + (a.byteOffset || 0) + k * step + c * s }; };
const get = (v, k, c) => { const o = v.at(k, c); return v.type === 5126 ? b.readFloatLE(o) : v.type === 5125 ? b.readUInt32LE(o) : v.type === 5123 ? b.readUInt16LE(o) : v.type === 5120 ? b.readInt8(o) : b[o]; };
const put = (v, k, c, x) => { const o = v.at(k, c); if (v.type === 5126) b.writeFloatLE(x, o); else b.writeInt8(Math.round(x * 127), o); };
const part = name => { const p = J.meshes[J.nodes.find(q => q.name === name).mesh].primitives[0], P = view(p.attributes.POSITION), N = view(p.attributes.NORMAL), C = view(p.attributes.COLOR_0), X = view(p.indices); if (N.type !== 5126 && N.type !== 5120 || C.type !== 5121) throw new Error('coupe.glb is packed otherwise');
  const pos = Array.from({ length: P.n }, (_, k) => [0, 1, 2].map(c => get(P, k, c))), tri = Array.from({ length: X.n / 3 }, (_, t) => [0, 1, 2].map(e => get(X, t * 3 + e, 0))), key = pos.map(q => q.map(v => Math.round(v * 1e4)).join()); return { N, C, pos, tri, key }; };
const size = (pos, t) => { const [a, c, d] = t.map(i => pos[i]), x = c.map((v, i) => v - a[i]), y = d.map((v, i) => v - a[i]), z = d.map((v, i) => v - c[i]), area = Math.hypot(x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]) / 2, long = Math.max(Math.hypot(...x), Math.hypot(...y), Math.hypot(...z)); return [area, long, 2 * area / long]; };

{ // the step
  const G = part('gloss'), dark = k => Math.max(b[G.C.at(k, 0)], b[G.C.at(k, 1)], b[G.C.at(k, 2)]) < 4 && b[G.C.at(k, 3)] === 0, thin = new Set(), skin = new Map(); let done = 0;
  for (const t of G.tri) if (t.every(dark)) { const [, long, high] = size(G.pos, t), m = [0, 1, 2].map(c => t.reduce((a, i) => a + G.pos[i][c], 0) / 3); if (high < .0026 && long > .008 && m[1] > .7 && m[2] > .1 && m[2] < 2.0) for (const i of t) thin.add(i); }
  for (const t of G.tri) for (const i of t) if (!thin.has(i)) { const s = skin.get(G.key[i]) || [0, 0, 0]; skin.set(G.key[i], s); for (let c = 0; c < 3; c++) s[c] += get(G.N, i, c); }
  const near = i => { const s = skin.get(G.key[i]); if (s) return s; let best = null, far = 1e-5; for (const [k, v] of skin) { const q = k.split(',').map(x => x / 1e4), d = q.reduce((a, x, c) => a + (x - G.pos[i][c]) ** 2, 0); if (d < far) { far = d; best = v; } } return best; };
  for (const i of thin) { const s = near(i); if (!s) continue; const l = 1 / (Math.hypot(...s) || 1); for (let c = 0; c < 3; c++) put(G.N, i, c, s[c] * l); done++; }
  console.log('points of the step:', thin.size, 'turned to the skin:', done);
}
{ // the shut lines
  const M = part('matte'), id = new Map(), up = []; const of = i => { let k = id.get(M.key[i]); if (k === undefined) { id.set(M.key[i], k = up.length); up.push(k); } while (up[k] !== k) k = up[k]; return k; };
  const inside = t => t.some(i => { const [x, y, z] = M.pos[i]; return Math.abs(x) < .68 && y < .97 && z > -1.0 && z < 1.05; }); // the cabin
  const T = M.tri.filter(t => !inside(t) && t.every(k => Math.max(b[M.C.at(k, 0)], b[M.C.at(k, 1)], b[M.C.at(k, 2)]) < 4) && size(M.pos, t)[2] < .0062); for (const t of T) { const a = of(t[0]); for (const i of [t[1], t[2]]) { const c = of(i); if (c !== a) up[c] = a; } }
  const sum = new Map(); for (const t of T) { const k = of(t[0]), o = sum.get(k) || { area: 0, long: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }, [a, l] = size(M.pos, t); sum.set(k, o); o.area += a; o.long += l / 2; for (const i of t) for (let c = 0; c < 3; c++) { o.lo[c] = Math.min(o.lo[c], M.pos[i][c]); o.hi[c] = Math.max(o.hi[c], M.pos[i][c]); } } let done = 0;
  for (const t of T) { const o = sum.get(of(t[0])); if (o.long < .15 || o.area / o.long > .0062) continue; for (const i of t) if (b[M.C.at(i, 3)] !== 80) { b[M.C.at(i, 3)] = 80; done++; } }
  console.log('lines:', [...sum.values()].filter(o => o.long >= .15 && o.area / o.long <= .0062).map(o => `${(o.area / o.long * 1000).toFixed(1)} mm x ${o.long.toFixed(2)} m at ${o.lo.map((v, c) => ((v + o.hi[c]) / 2).toFixed(1)).join(' ')}`).join(', '), 'points', done);
}
fs.writeFileSync(file, b);
