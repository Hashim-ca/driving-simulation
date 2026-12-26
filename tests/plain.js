// An empty plain with the game's own car, damage and traffic physics (struck, shoved, glide, rocks, sway of sim.js), without the town: for tests/blows.js
//   const { run, Damage, Sim } = require('./plain.js');   run({ seg, post, kerb, cars, traffic, at: [x, z, yaw], mph, sec, drive(t, car), each(car, t, world) })
//   cars: parked [{ type, x, z, yaw }]     traffic: in a straight lane [{ type, x, z, yaw, v }]     seg, post, kerb: as in car.js
// push: N s that the others got by blows of our car so far, own: m/s that our car got by blows, both world
// Gives { rows: [{ push, own, t, v: [x, z], w, p: [x, z], yaw, others: [{ x, z, yaw, vx, vz }] }], first (index of the step of the touch, -1 none), car, world }
'use strict'; const fs = require('fs'), path = require('path'), SRC = process.env.SRC || path.join(__dirname, '../src'), DT = 1 / 120, MPH = 2.23694, { sin, cos, abs, max, min, hypot } = Math;
const Damage = global.Damage = require(path.join(SRC, 'damage.js')), Car = require(path.join(SRC, 'car.js')), Broken = global.Broken = require(path.join(SRC, 'broken.js'));
const City = { kerbed: () => false, nearPosts() { }, near() { }, ground: () => 0, surf: () => 0, open: () => true, rest: (x, z, y, l, w, r, o) => { o[0] = o[1] = o[2] = 0; return o; } }, mark = '  Sim.step = function (dt, P) {', text = fs.readFileSync(path.join(SRC, 'sim.js'), 'utf8'); if (!text.includes(mark)) throw new Error('sim.js has changed: ' + mark);
const stood = [], Sim = new Function('City', 'window', 'Damage', 'Broken', 'module', text.replace(mark, '  Sim.inside = { rocks, sway, stand(s) { const c = cell(s.x, s.z); if (!stood.has(c)) stood.set(c, []); stood.get(c).push(s.box); block.clear(); }, clear() { stood.clear(); block.clear(); } };\n' + mark) + '\nreturn Sim;')(City, {}, Damage, Broken, undefined); void stood;
const circles = (s, f, vx, vz) => { const w = min(1.3, Sim.halfW(s.type) - .03), l = (Sim.TYPES[s.type] || 4.6) / 2 - w, n = l > 4 ? 7 : l > 2.3 ? 5 : 3; for (let i = 0; i < n; i++) { const q = l * (i / (n - 1) * 2 - 1); f(s.x - sin(s.yaw) * q, s.z - cos(s.yaw) * q, w, vx, vz, s); } }; // as in main.js
function lane(c) { // one that drives in a straight lane, with the brakes of a driver who has been struck
  const y = c.yaw || 0, x0 = c.x + sin(y) * 200, z0 = c.z + cos(y) * 200, k = { L: {}, len: 1e5, a: 0, cars: [], at: (s, o) => { o[0] = x0 - sin(y) * s; o[1] = z0 - cos(y) * s; o[2] = y; return o; } }, o = [0, 0, 0];
  const q = { type: 'sedan', trail: [null, null], mv: null, v: 0, a: 0, off: 0, yo: 0, want: 0, lv: 0, ps: 0, lw: 0, sr: 0, srv: 0, sp: 0, spv: 0, live: 0, bad: 0, badT: 0, hurt: 0, brk: 0, see: 0, scare: 0, jam: 0, rev: 0, hush: 0, pitch: 0, roll: 0, y: 0, ...c, link: k, s: 200 }; q.len = Sim.TYPES[q.type]; k.cars.push(q);
  const put = () => { k.at(q.s, o); q.x = o[0] + cos(y) * q.off; q.z = o[1] - sin(y) * q.off; q.yaw = y - q.yo; q.vx = -sin(y) * (q.v + q.ps) + cos(y) * q.lv; q.vz = -cos(y) * (q.v + q.ps) - sin(y) * q.lv; };
  q.go = dt => { if (q.bad) { q.badT += dt; q.brk = 5.4; q.a += max(-40 * dt, min(3 * dt, -q.brk - q.a)); q.v = max(0, q.v + q.a * dt); } q.s += q.v * dt; if (q.live) Sim.inside.sway(q, k, dt); put(); }; put(); return q;
}
function run(o) {
  while (Broken.list.length) Broken.forget(Broken.list[0]); for (const r of Sim.rocks) r.s = null; Sim.inside.clear(); Damage.clear(); const parked = (o.cars || []).map(c => { const s = { type: 'sedan', yaw: 0, y: 0, pitch: 0, roll: 0, vx: 0, vz: 0, col: 0, ...c }; s.box = { x: s.x, z: s.z, fx: -sin(s.yaw), fz: -cos(s.yaw), l: Sim.TYPES[s.type] / 2, w: Sim.halfW(s.type), who: s }; Sim.inside.stand(s); return s; }), driving = (o.traffic || []).map(lane), all = [...parked, ...driving]; Sim.cars = driving;
  City.nearPosts = (x, z, f) => (o.post || []).forEach(p => f(p)); const h = o.kerb || (() => 0), W = { ground: h, surf: (x, z) => h(x, z) > .1 ? 1 : 0, near: (x, z, f) => (o.seg || []).forEach(s => f(s)), nearPosts: City.nearPosts, others: (x, z, f) => { for (const s of all) if (abs(s.x - x) + abs(s.z - z) < 16) circles(s, f, s.vx || 0, s.vz || 0); }, mass: Sim.mass, long: t => Sim.TYPES[t], leant: Sim.leant, struck: Sim.struck, shoved: (s, a, b, w) => { const m = Sim.mass(s.type); push[0] += a * m; push[1] += b * m; Sim.shoved(s, a, b, w); }, cars: driving }, push = [0, 0], own = [0, 0];
  const c = new Car({ ...W, near() { }, nearPosts() { }, others() { } }), v = (o.mph || 0) / MPH, yaw = o.at[2] || 0; c.D = o.D || Damage.make('coupe'); c.reset(...o.at); for (let i = 0; i < 90; i++) c.step({ brake: 1 }, DT); c.w = W; W.me = c; c.close = null; c.p[0] = o.at[0]; c.p[2] = o.at[1]; c.v = [-sin(yaw) * v, 0, -cos(yaw) * v]; c.o = [0, 0, 0]; if (v < 0) c.gear = -1;
  const rows = [], K = c.knock; let first = -1; for (let i = 0; i < (o.sec || 1) / DT; i++) {
    const before = c.knock, h = c.fwd, l = hypot(h[0], h[2]), r0 = c.shove[0], a0 = c.shove[1]; c.save(); c.step({ steer: 0, gas: 0, brake: 0, hand: 0, ...(o.drive ? o.drive(first < 0 ? -1 : (i - first) * DT, c) : {}) }, DT); if (first < 0 && c.knock > before) first = i;
    { const r = c.shove[0] - r0, a = c.shove[1] - a0, f = c.fwd, k = hypot(f[0], f[2]) || l; own[0] += (a * f[0] - r * f[2]) / k; own[1] += (a * f[2] + r * f[0]) / k; }
    rows.push({ push: push.slice(), own: own.slice(), t: i * DT, v: [c.v[0], c.v[2]], w: c.o[1], p: [c.p[0], c.p[2]], yaw: c.yaw, others: all.map(q => ({ x: q.x, z: q.z, yaw: q.yaw, vx: q.vx || 0, vz: q.vz || 0 })) }); if (o.each) o.each(c, i * DT, W);
    if (i & 1) { for (const q of driving) q.go(2 * DT); Sim.inside.rocks(2 * DT); Broken.step(2 * DT, c.p[0], c.p[2]); Damage.move(2 * DT, W); }
  }
  return { rows, first, car: c, world: W, all, knocks: c.knock - K };
}
module.exports = { run, Damage, Broken, Sim, DT, MPH };
