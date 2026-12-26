// Every car can be broken from every side: one of each type is struck at 15 and 45 mph on nose, tail and one side, the sedan and the pickup (or the type that is named, or with --all every one) at 5, 15, 30 and 45 mph from all four sides and once more on top; its body is bent and laid out as for a
// picture, with an engine that only counts. Whole numbers everywhere, nothing below the road, as deep as the laws say, never into the seats. Run: node tests/broken.js   (part of npm test)
const fs = require('fs'), path = require('path'), SRC = process.env.SRC || path.join(__dirname, '../src'), CARS = path.join(__dirname, '../models/cars'), read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
let bad = 0; const fail = t => { bad++; if (bad < 30) console.log('FAIL', t); };
class Buffer_ { constructor(d, f, n, o, data) { this.n = n; this.data = o && o.data || data; this.storage = data || o && o.data || new ArrayBuffer(n * (f && f.size || 4)); } lock() { return this.storage; } unlock() { } destroy() { } }
const pc = { VertexFormat: class { constructor() { this.size = 48; } }, VertexBuffer: Buffer_, IndexBuffer: Buffer_, INDEXFORMAT_UINT32: 2, TYPE_FLOAT32: 6, TYPE_INT16: 2, TYPE_UINT8: 1, TYPE_INT8: 0 }, errors = [];
const { Damage, Broken, Bodies, Wear } = new Function('pc', 'window', 'console', 'Sim', ['damage.js', 'broken.js', 'dented.js', 'wear.js', 'bodies.js'].map(read).join('\n') + '\nreturn { Damage, Broken, Bodies, Wear };')(pc, undefined, { error: t => errors.push(t), log() { } }, { TYPES: {}, halfW: () => .9 });
function glb(file) { // the parts of a model as plain lists
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), at = 28 + n, list = k => { const a = J.accessors[k], v = J.bufferViews[a.bufferView], w = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array, 5120: Int8Array, 5122: Int16Array }[a.componentType], z = T.BYTES_PER_ELEMENT, st = v.byteStride || z * w, norm = a.normalized && T !== Uint8Array ? T === Int8Array ? 1 / 127 : 1 / 32767 : 1, o = new (norm === 1 ? T : Float32Array)(a.count * w), D = new DataView(b.buffer, b.byteOffset + at + (v.byteOffset || 0) + (a.byteOffset || 0)), get = { 5126: 'getFloat32', 5125: 'getUint32', 5123: 'getUint16', 5121: 'getUint8', 5120: 'getInt8', 5122: 'getInt16' }[a.componentType]; for (let i = 0; i < a.count; i++) for (let j = 0; j < w; j++) o[i * w + j] = D[get](i * st + j * z, true) * norm; return o; };
  return J.meshes.flatMap(m => m.primitives.map(p => ({ name: m.name, mesh: { vp: list(p.attributes.POSITION), vn: list(p.attributes.NORMAL), vc: Uint8Array.from(list(p.attributes.COLOR_0)), ix: list(p.indices) } })));
}
const main = read('main.js'), LEAVES = new Function('return ' + main.match(/const LEAVES = (\{[\s\S]*?\});/)[1])(), WHEEL = new Function('return ' + main.match(/const WHEEL = (\{[\s\S]*?\});/)[1])(), all = process.argv.includes('--all'), only = process.argv.slice(2).find(a => a !== '--all'); let sets = 0, runs = 0, most = 0;
Bodies.here = true; Bodies.init({}, () => ({ e: {}, set(slot, R) { sets++; for (const k in R) if (!(R[k][1] >= 0)) fail('no triangles ' + k); } }));
for (const type in WHEEL) {
  if (only && type !== only) continue; const parts = glb(path.join(CARS, type + '.glb')); for (const k of LEAVES[type] || []) for (const p of glb(path.join(CARS, k + '.glb'))) { parts.push(p); if (type === 'shuttle') parts.push({ ...p, turn: true }); } Bodies.type(type, parts, [{ p: [-.7, .7, -Damage.shape(type).l], w: .2, h: .08 }, { p: [.7, .7, -Damage.shape(type).l], w: .2, h: .08 }, { red: true, p: [-.7, .8, Damage.shape(type).l], w: .15, h: .1 }, { red: true, p: [.7, .8, Damage.shape(type).l], w: .15, h: .1 }], WHEEL[type], [0, 0, 0, 0], true);
  const S = Damage.shape(type), much = all || only || /^(sedan|pickup)$/.test(type);
  for (const [side, f, r] of [['front', 1, .3], ['rear', -1, -.3], ['right', 0, 1], ['left', 0, -1]]) for (const mph of [5, 15, 30, 45]) {
    if (!much && (side === 'left' || mph !== 15 && mph !== 45)) continue;
    const s = { type, x: 0, z: 0, y: 0, yaw: 0, col: 0 }, c = { type: 'sedan', x: 0, z: 0, yaw: 0, col: 0 }, px = f ? r * S.w : r * S.w, pz = -f * S.l, hx = f ? 0 : -r, hz = f, L = Damage.shape('sedan').l; c.yaw = Math.atan2(-hx, -hz); c.x = px - hx * L; c.z = pz - hz * L; runs++;
    for (const again of much ? [0, 1] : [0]) {
      Broken.clash(c, s, mph * .447 * (again ? .6 : 1), hx, hz, px, pz); const D = s.dmg; if (!D) { fail(type + ' has no wreck'); break; } for (let i = 0; i < 30; i++) D.step(.05, { speed: 0, load: 0, hop: 0, run: true }); if (c.dmg) Broken.forget(c.dmg);
      Bodies.near(0, 0); const q = Bodies.slots.find(q => q.D === D), name = `${type} ${side} ${mph} mph${again ? ' again' : ''}`; if (!q || !q.ready) { fail(name + ': no body ' + (errors.pop() || '')); break; }
      const F = new Float32Array(q.vb.data), U = new Uint8Array(q.vb.data), I = new Uint32Array(q.ib.data), n = q.vb.n; let low = 9, far = 0, nan = 0, seat = 0;
      for (let i = 0; i < n; i++) { const o = i * 12, x = F[o], y = F[o + 1], z = F[o + 2], X = F[o + 6], Z = F[o + 8], paint = U[i * 48 + 23] > 229; if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) < 20)) nan++; low = Math.min(low, y); if (paint) far = Math.max(far, Math.hypot(x - X, z - Z)); if (paint && Math.abs(X) > S.w * .75 && Math.abs(x) < S.w * .35 && Math.abs(z) < .5) seat++; }
      for (let i = 0; i < I.length; i++) if (I[i] >= n) nan++; most = Math.max(most, I.length / 3); if (nan) fail(name + ': ' + nan + ' broken numbers'); if (low < -.02) fail(name + ': below the road ' + low.toFixed(2)); if (seat) fail(name + ': pushed into the seats'); const deep = Math.max(...Array.from(D.ux, (u, i) => Math.hypot(u, D.uz[i]))); if (!again && !(!f && S.flank && S.flank[0] > .8) /* a lorry's side is struck at the bare frame under its box */ && (far > deep * 1.6 + 1.2 || deep > .12 && far < deep * .35)) fail(`${name}: moved ${far.toFixed(2)} m, the law says ${deep.toFixed(2)}`);
    }
    if (s.dmg) Broken.forget(s.dmg); Bodies.near(0, 0);
  }
}
// The simpler models say where their windows are (alpha 5, wear.js: wrPane). Without that mark a window is dull plastic, white all over under the low sun
for (const type of only ? [] : [...Object.keys(WHEEL), 'cart']) for (const level of ['_mid', '_lo']) {
  let panes = 0; for (const g of glb(path.join(CARS, type + level + '.glb'))) for (let i = 3, C = g.mesh.vc; i < C.length; i += 4) if (C[i] === 5) panes++;
  if (panes < 8) fail(`${type}${level}: windows without their mark (${panes} points)`);
}
{ // a mistake in one body does not stop the picture
  const s = { type: 'sedan', x: 0, z: 0, y: 0, yaw: 0, col: 0 }; if (Bodies.SRC.sedan) { errors.length = 0; Broken.clash(s, null, 8, 0, -1, 0, -2.3, 'wall'); s.dmg.place = () => { throw new Error('for the test'); }; try { for (let i = 0; i < 3; i++) Bodies.near(0, 0); if (!s.dmg.lost) fail('a broken body was not put aside'); } catch (e) { fail('a mistake stops the picture: ' + e.message); } errors.length = 0; } }
if (errors.length) fail(errors[0]); console.log(`${bad ? 'FAIL' : 'ok  '} ${runs} blows on ${Object.keys(Bodies.SRC).length} types, ${sets} bodies laid out, up to ${most} triangles`); process.exit(bad ? 1 : 0);
