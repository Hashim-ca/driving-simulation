// Do the legs of those who ride a bicycle go round with the pedals? node tests/pedals.js
// Takes the finished models, turns the cranks once round with the same sums as wrPedal in src/wear.js, and looks whether anything tears: the numbers in Wear.LEGS must belong to the models
// (models/street_vehicles.py prints them), and every corner of a leg must know its bone (CODE in models/riders.py).
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), { cos, sin, sqrt, min, max, hypot, PI } = Math; let bad = 0;
const ok = (what, v, most) => { const good = v <= most; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${what}: ${v.toFixed(2)}  [at most ${most}]`); };
const text = fs.readFileSync(root + '/src/wear.js', 'utf8'), LEGS = new Function('return ' + text.match(/Wear\.LEGS = (\{[^;]*\});/)[1])();
const read = f => { const b = fs.readFileSync(f), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), B = b.subarray(28 + n); return J.meshes.flatMap(m => m.primitives.map(p => { const get = (i, w) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], T = { 5126: 4, 5121: 1, 5123: 2 }[a.componentType], st = v.byteStride || w * T, o = (v.byteOffset || 0) + (a.byteOffset || 0), r = []; for (let k = 0; k < a.count; k++) for (let q = 0; q < w; q++) { const at = o + k * st + q * T; r.push(T === 4 ? B.readFloatLE(at) : T === 1 ? B[at] : B.readUInt16LE(at)); } return r; }; return { P: get(p.attributes.POSITION, 3), C: get(p.attributes.COLOR_0, 4), I: get(p.indices, 1) }; })); };
const spin = (y, z, c, s) => [c * y + s * z, c * z - s * y];
function moved(L, x, y, z, a, q) { // where wrPedal puts it: height and place along the bike
  const [hy, hz, my, mz, py, pz] = L, c = cos(q), s = sin(q); if (a === 58) { const r = spin(y - my, z - mz, c, s); return [my + r[0], mz + r[1]]; }
  const w = x > 0 ? 1 : -1, [ky, kz, ay, az] = L.slice(x > 0 ? 8 : 12), uy = ky - hy, uz = kz - hz, vy = ay - ky, vz = az - kz, f = spin(py * w, pz * w, c, s); let dy = ay + f[0] - py * w - hy, dz = az + f[1] - pz * w - hz; const uu = uy * uy + uz * uz, vv = vy * vy + vz * vz, far = hypot(dy, dz), l = min(far, .998 * (sqrt(uu) + sqrt(vv))); dy /= far; dz /= far;
  const X = (uu - vv + l * l) / 2 / l, h = sqrt(max(uu - X * X, 0)), u1 = [dy * X - dz * h, dz * X + dy * h], v1 = [dy * l - u1[0], dz * l - u1[1]], ru = [(uy * u1[0] + uz * u1[1]) / uu, (u1[0] * uz - u1[1] * uy) / uu], rv = [(vy * v1[0] + vz * v1[1]) / vv, (v1[0] * vz - v1[1] * vy) / vv], k1 = [hy + u1[0], hz + u1[1]];
  const A = spin(y - hy, z - hz, ...ru), B = spin(y - ky, z - kz, ...rv), thigh = [hy + A[0], hz + A[1]], shin = [k1[0] + B[0], k1[1] + B[1]], sole = [y + k1[0] + v1[0] - ay, z + k1[1] + v1[1] - az], t = .25 * (a - 43 - (a > 51) - (a > 53)), mix = (p, r, k) => [p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k];
  return t < 1 ? mix([y, z], thigh, t) : t < 2 ? mix(thigh, shin, t - 1) : mix(shin, sole, t - 2);
}
for (const type in LEGS) for (const lod of ['', '_mid', '_lo']) {
  const L = LEGS[type]; let still = 0, tear = 0, slip = 0, wrong = 0, n = 0;
  for (const { P, C, I } of read(`${root}/models/cars/${type}${lod}.glb`)) { const code = i => { const a = C[i * 4 + 3]; return a > 43 && a < 59 && a !== 51 && a !== 53 ? a : 0; };
    for (let i = 0; i < P.length / 3; i++) if (code(i)) { n++; const m = moved(L, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], code(i), 0); still = max(still, hypot(m[0] - P[i * 3 + 1], m[1] - P[i * 3 + 2])); }
    for (let k = 0; k < 24; k++) { const q = k * PI / 12, M = i => code(i) ? moved(L, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], code(i), q) : [P[i * 3 + 1], P[i * 3 + 2]];
      for (const s of [1, -1]) { const a = moved(L, s, L[2] + L[4] * s, L[3] + L[5] * s, 57, q), b = moved(L, s, L[2] + L[4] * s, L[3] + L[5] * s, 58, q); slip = max(slip, hypot(a[0] - b[0], a[1] - b[1])); } // the foot against its crank
      for (let i = 0; i < I.length; i += 3) for (let e = 0; e < 3; e++) { const a = I[i + e], b = I[i + (e + 1) % 3]; if (!code(a) && !code(b) || code(a) === 58 && code(b) === 58) continue; const dx = P[a * 3] - P[b * 3], u = M(a), v = M(b); tear = max(tear, hypot(dx, u[0] - v[0], u[1] - v[1]) - hypot(dx, P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])); } } }
  if (!n) wrong++; ok(`${type}${lod}, corners of legs and cranks ${n}, none: files`, wrong, 0); ok('     moved while the cranks stand as they were made, mm', still * 1000, .5); ok('     the foot off its pedal, cm', slip * 100, 1.5); ok('     an edge longer than it was made, cm', tear * 100, 10); // cloth over the lap, between two thighs that go opposite ways, gives 6 to 9.4 cm; a wrong number in the table gives far more
}
if (bad) { console.log(`${bad} FAILED`); process.exitCode = 1; } else console.log('all ok');
