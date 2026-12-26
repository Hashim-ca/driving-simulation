// Standard crashes as numbers: node tests/crash.js [another car.js]     node tests/crash.js film NAME prints one of them step by step
// A flat empty place with one obstacle each. A struck car is pushed as world.struck asks and brakes itself to a stop (.65 g), much as in the game.
global.Damage = require('../src/damage.js'); const film = process.argv[2] === 'film' ? process.argv[3] : null, Car = require(require('path').resolve(!film && process.argv[2] || __dirname + '/../src/car.js')), DT = 1 / 120, MPH = 2.237, D = 57.2958, { sin, cos, abs, max, min, hypot, PI } = Math;
const make = o => { // o: seg [[x1, z1, x2, z2, kind]], post [[x, z, r, kind]], cars [{ x, z, yaw, v, type }], kerb(x, z) height
  const h = o.kerb || (() => 0), W = { ground: h, surf: (x, z) => h(x, z) > .1 ? 1 : 0, near: (x, z, f) => (o.seg || []).forEach(s => f(s)), nearPosts: (x, z, f) => (o.post || []).forEach(s => f(s)), cars: (o.cars || []).map(c => ({ type: 'sedan', yaw: 0, v: 0, ...c, vx: -sin(c.yaw || 0) * (c.v || 0), vz: -cos(c.yaw || 0) * (c.v || 0), hitby: 0 })) };
  W.others = (x, z, f) => { for (const s of W.cars) { const lrv = s.type === 'lrv', w = lrv ? 1.3 : .94, l = (lrv ? 22.9 : 4.74) / 2 - w, n = lrv ? 10 : 3; for (let i = 0; i < n; i++) { const q = l * (i / (n - 1) * 2 - 1); f(s.x - sin(s.yaw) * q, s.z - cos(s.yaw) * q, w, s.vx, s.vz, s); } } };
  W.struck = (s, dv, nx, nz, x, z, told) => { if (s.type === 'lrv') return; if (!told) { s.vx -= nx * dv; s.vz -= nz * dv; } s.hitby += dv; }; W.shoved = (s, a, b) => { s.vx += a; s.vz += b; };
  W.step = () => { for (const s of W.cars) { s.x += s.vx * DT; s.z += s.vz * DT; if (s.hitby) { const v = hypot(s.vx, s.vz), k = v > 0 ? max(0, v - 6.4 * DT) / v : 0; s.vx *= k; s.vz *= k; } } }; return W;
};
const WALL = [[-60, 0, 60, 0, 0]];
const T = { // name: obstacle, start [x, z, yaw], mph, what the driver does (t = seconds since the first touch, -1 before)
  'parking tap, nose, 2 mph': [{ seg: WALL }, [0, 2.8, 0], 2, t => t < 0 ? { gas: .06 } : {}],
  'parking tap, tail, 2 mph': [{ seg: WALL }, [0, -2.5, 0], -2, () => ({})],
  'wall head on, 15 mph': [{ seg: WALL }, [0, 8, 0], 15, () => ({})],
  'wall head on, 30 mph, foot stays down': [{ seg: WALL }, [0, 10, 0], 30, t => ({ gas: t < .5 ? .5 : 0 })],
  'wall head on, 50 mph': [{ seg: WALL }, [0, 14, 0], 50, () => ({})],
  'wall at 30 degrees, 30 mph': [{ seg: WALL }, [-12, 9, -PI / 3], 30, () => ({ gas: .2 })],
  'corner into a pole, 25 mph': [{ post: [[.72, 0, .15, 2]] }, [0, 8, 0], 25, () => ({})],
  'side swipe of a parked car, 25 mph': [{ cars: [{ x: 1.75, z: -6 }] }, [0, 6, -.06], 25, () => ({ gas: .2 })],
  'into the back of a car at 10 mph, 25 mph': [{ cars: [{ x: .3, z: -4, v: 4.47 }] }, [0, 6, 0], 25, () => ({})],
  'struck from behind while standing, 10 mph': [{ cars: [{ x: .2, z: 8, v: 4.47 }] }, [0, 0, 0], 0, () => ({ brake: 1 })],
  'tail touched at an angle, both at 25 mph': [{ cars: [{ x: 2.0, z: 2.2, v: 11.6, yaw: .13 }] }, [0, 0, 0], 25, () => ({ gas: .15 })],
  'kerb at 20 degrees, 20 mph': [{ kerb: (x, z) => x > 2 ? .15 : 0 }, [0, 4, -.35], 20, () => ({ gas: .15 })],
  'nose into a passing train': [{ cars: [{ type: 'lrv', x: 0, z: 0, yaw: PI / 2, v: 6.7 }] }, [2, 6, 0], 8, () => ({})],
  'scrape along a wall, 30 mph': [{ seg: [[1.6, 60, 1.6, -200, 0]] }, [0, 40, -.05], 30, () => ({ gas: .3, steer: -.12 })],
  'wedged between two cars, 12 mph': [{ cars: [{ x: -1.55, z: -6, yaw: -.12 }, { x: 1.55, z: -6, yaw: .12 }] }, [0, 4, 0], 12, () => ({ gas: .3 })],
};
const swing = a => { const ext = [a[0]]; let up = 0; for (const v of a) { const e = ext[ext.length - 1]; if (!up) { if (abs(v - e) > .15) { up = Math.sign(v - e); ext.push(v); } } else if ((v - e) * up > 0) ext[ext.length - 1] = v; else if (abs(v - e) > .15) { ext.push(v); up = -up; } } return (ext.length - 1) / 2; }; // whole swings, counting halves larger than .15 degrees
function run(name, out) {
  const [ob, at, mph, drive] = T[name], W = make(ob), c = new Car(W), s = mph / MPH, still = { near() { }, nearPosts() { }, others() { } }; c.D = Damage.make('coupe'); Damage.clear(); c.w = { ...W, ...still }; c.reset(...at); for (let i = 0; i < 90; i++) c.step({ brake: 1 }, DT); c.w = W; c.close = null; c.p[0] = at[0]; c.p[2] = at[1]; c.close = null; c.v = [-sin(at[2]) * s, 0, -cos(at[2]) * s]; for (const w of c.wheels) w.l = 0; c.br = c.th = 0;
  let t0 = -1, was = c.v.slice(), y0 = 0, spd0 = 0; const K = c.knock || 0, R = { pk: 0, stop: 0, reb: 0, yawR: 0, yaw: 0, P: [], Q: [], after: 0 };
  for (let i = 0; i < 8 * 120; i++) {
    const t = t0 < 0 ? -1 : i * DT - t0; c.save(); c.step({ steer: 0, gas: 0, brake: 0, ...drive(t) }, DT); W.step(); const a = hypot(c.v[0] - was[0], c.v[2] - was[2]) / DT / 9.81;
    if (t0 < 0 && (c.hit > .02 || ob.kerb && c.wheels.some(w => w.jolt > .1))) { t0 = i * DT; y0 = c.yaw; spd0 = hypot(was[0], was[2]); R.dir = spd0 > .1 ? [was[0] / spd0, was[2] / spd0] : [0, -1]; }
    const t1 = t0 < 0 ? -1 : i * DT - t0; if (t1 >= 0) { const v = c.v[0] * R.dir[0] + c.v[2] * R.dir[1]; R.pk = max(R.pk, a); if (!R.stop && spd0 > .1 && v < .1 * spd0) R.stop = t1 + DT; if (t1 < .6) R.reb = min(R.reb, v); R.yawR = max(R.yawR, abs(c.o[1])); if (t1 < 2.5) { R.P.push(c.pitch); R.Q.push(c.roll); } if (t1 < 1.5) { R.yaw = (c.yaw - y0) * D; R.after = hypot(c.v[0], c.v[2]); } }
    if (out) out(t1, c, a, W); was = c.v.slice(); if (t1 > 3) break;
  }
  R.v0 = spd0; R.n = (c.knock || 0) - K; return R;
}
if (film) { const k = Object.keys(T).find(n => n.includes(film)); console.log(k); let i = 0; run(k, (t, c, a, W) => { if (t < 0 || t > 1.8 || t > .12 && ++i % 5) return; console.log(t.toFixed(3), 'x', c.p[0].toFixed(3), 'z', c.p[2].toFixed(3), 'v', hypot(c.v[0], c.v[2]).toFixed(2), 'yaw', (c.yaw * D).toFixed(1), 'w', c.o[1].toFixed(2), 'g', a.toFixed(1), 'pitch', c.pitch.toFixed(2), 'roll', c.roll.toFixed(2), 'rpm', c.rpm | 0, 'over', c.over.toFixed(1), 'knock', c.knock, W.cars.length ? 'other ' + hypot(W.cars[0].vx, W.cars[0].vz).toFixed(2) : ''); }); }
else {
  console.log('crash'.padEnd(42) + 'touch  stops   comes  turns fastest   peak  dive/rise       roll      swings   after  knocks'); console.log(''.padEnd(42) + '  m/s     ms    back    deg   rad/s      g        deg        deg     pitch/roll 1.5 s');
  for (const n in T) { const r = run(n), P = r.P, Q = r.Q, d = (A, p = A[0]) => `${(min(...A) - p).toFixed(1)}/${(max(...A) - p).toFixed(1)}`; console.log(n.padEnd(42) + r.v0.toFixed(1).padStart(5), (r.stop ? (r.stop * 1000).toFixed(0) : '-').padStart(6), (-r.reb).toFixed(2).padStart(7), r.yaw.toFixed(0).padStart(6), r.yawR.toFixed(2).padStart(7), r.pk.toFixed(1).padStart(6), d(P).padStart(10), d(Q).padStart(10), `${swing(P)} / ${swing(Q)}`.padStart(11), r.after.toFixed(1).padStart(7), String(r.n).padStart(5)); }
}
