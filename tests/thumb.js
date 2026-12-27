// A clumsy thumb drives real routes: node tests/thumb.js [routes]. It sees the road late, moves in jerks, misses, overshoots, trembles, lifts off and comes back.
// KNOWS=1: a driver who knows this car; ONLY=slider: without the old wheel.
// Compares the picture of a wheel that the game had until December 2026 ("wheel") with the slider ("slider"), at 60 and 30 pictures a second.
const fs = require('fs'), dir = __dirname + '/../src/', Car = require('../src/car.js'), Touch = require(process.env.TOUCH || '../src/touch.js');
const stub = () => { const f = function () { }, p = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () { } : k === 'length' ? 0 : k === 'then' ? undefined : p, apply: () => p, construct: () => p, set: () => true, has: () => true }); return p; }, S = stub();
const names = [...fs.readFileSync(dir + 'index.html', 'utf8').matchAll(/src="([a-z_]+\.js)"/g)].map(m => m[1]).filter(f => !/^(car|touch|main|sim|textures|sky|water|animals|audio|tech|tech_list|posters|ads|art|edge)\.js$/.test(f)), log = console.warn; console.warn = console.error = () => { };
const { City, Sim, Road } = new Function('pc', 'document', 'Tex', 'Sky', 'window', 'module', [...names, 'sim.js'].map(f => fs.readFileSync(dir + f, 'utf8')).join('\n') + '\nreturn { City, Sim, Road };')(S, S, S, S, {}, undefined), d = JSON.parse(fs.readFileSync(dir + 'city.json'));
{ const l = console.log; console.log = () => { }; City.build(S, d); City.lamps = {}; Sim.init(d, 0, +process.env.FOLK || 0); console.log = l; }
const { sin, cos, atan2, atan, abs, min, max, hypot, sign, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), wrap = a => atan2(sin(a), cos(a)), W = 390, H = 844, DT = 1 / 120, CELL = 14;
const parked = new Map(); for (const s of Sim.standing) if (!Sim.blocks(s.x, s.z, s.yaw, s.type)) { const k = Math.floor(s.x / CELL) * 4096 + Math.floor(s.z / CELL); (parked.get(k) || parked.set(k, []).get(k)).push(s); }
const others = (x, z, f) => { const a = Math.floor(x / CELL), b = Math.floor(z / CELL); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of parked.get((a + i) * 4096 + b + j) || []) { const w = min(1.3, Sim.halfW(s.type) - .03), l = (Sim.TYPES[s.type] || 4.6) / 2 - w, n = l > 4 ? 7 : l > 2.3 ? 5 : 3; for (let q = 0; q < n; q++) { const o = l * (q / (n - 1) * 2 - 1); f(s.x - sin(s.yaw) * o, s.z - cos(s.yaw) * o, w, 0, 0, s); } } };
Road.rails(Sim.rails);
const world = { road: Road, ground: City.ground, surf: City.surf, near: City.near, nearPosts: City.nearPosts, bounds: d.play, others, glass: City.glass };
const rng = s => { const r = () => (s = s * 48271 % 2147483647) / 2147483647; r.n = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * cos(2 * PI * r()); return r; };

// ---------- routes: lanes and the turns between them as the traffic drives them, turning wherever it can
function route(seed) {
  const r = rng(seed * 7919 + 13); for (let t = 0; t < 400; t++) {
    let K = Sim.links.filter(k => !k.rail && !k.bike && k.len > 45 && k.mv.length), k = K[Math.floor(r() * K.length)], pts = k.L.cut(k.a + 4, k.b).p.slice(), turns = 0; const seen = new Set([k]), J = [];
    for (let n = 0; n < 24 && turns < 6; n++) { const M = k.mv.filter(m => !m.rail && !m.bike && !seen.has(m.to) && (m.to.mv.length || turns > 4)), T = M.filter(m => m.turn !== 'S'), m = T.length && (r() < .8 || T.length === M.length) ? T[Math.floor(r() * T.length)] : M.find(m => m.turn === 'S'); if (!m) break; if (m.turn !== 'S') { turns++; J.push(m.turn); } pts.push(...m.P.p, ...m.to.L.cut(m.to.a, m.to.b).p); k = m.to; seen.add(k); }
    if (turns < 5) continue; const P = new Sim.Path(pts); if (P.len > 500 && P.len < 1700) { const near = []; for (let i = 0; i <= P.len; i++) near.push(abs(wrap(P.at(max(0, i - 22))[2] - P.at(min(P.len, i + 10))[2])) > .4); return { P, J: J.join(''), near }; } // near: in a turn or just out of it
  }
}
// ---------- the two ways to steer. inv: what the driver has learned, the thumb's place (px) for a wanted share of the lock
const KNOWS = process.env.KNOWS ? 0 : .0012; // what the driver takes the car's understeer for. The car has hardly any at a gentle turn, so whoever has driven it for a while goes by 0: KNOWS=1
const wheel = () => { let on = false, x0, s0, t = 0, key; return { down(x) { on = true; x0 = x; s0 = t; }, move(x) { if (on) t = clamp(s0 + (x - x0) / 78, -1, 1); }, up() { on = false; }, read(dt) { if (!on) t *= max(0, 1 - dt * 9); return sign(t) * abs(t) ** 1.25; }, inv: w => sign(w) * abs(w) ** .8 * 78, full: 78 }; };
const slider = () => { const s = new Touch.Steer(Sim.links), R = Touch.travel(W, H); return { down: x => s.down(x, R), move: x => s.move(x), up: () => s.up(), read: (dt, car) => { return s.read(dt, car); }, s, full: R, inv: (w, v) => { const a = min(1, abs(w) / Touch.most(v)); if (a < .01) return 0; let lo = 0, hi = 1; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; Touch.curve(m, v) < a ? lo = m : hi = m; } return sign(w) * hi * R; } }; };

function drive(make, R, seed, fps, pace) {
  const r = rng(seed * 104729 + fps + Math.round(pace)), T = make(), car = new Car(world), P = R.P, q = P.at(2), delay = .12 + r() * .08, gain = .65 + r() * .7, learned = r(), /* every driver is different: how hard they steer, and how well they know the control */ m = { t: 0, off: 0, off2: 0, hit: 0, moves: 0, stuck: 0, lat: 0, far: 0, g: 0 };
  car.reset(q[0], q[1], q[2]); const past = [], o = [0, 0, 0], lens = Math.round(delay * 120); let s = 2, thumb = 0, aim = 0, from = 0, goal = 0, tm = 9, dur = .1, held = false, rest = 0, wait = 0, acc = 0, wish = 0, cool = 0, slow = 0, drift = 0; const X0 = 90 + r() * 40; let cx = X0;
  const cap = []; for (let i = 0; i <= P.len; i += 2) { const a = P.at(max(0, i - 4))[2], b = P.at(min(P.len, i + 4))[2]; cap.push(min(pace, Math.sqrt(2.6 / max(1e-3, abs(wrap(b - a)) / 8)))); } for (let i = cap.length - 2; i >= 0; i--) cap[i] = min(cap[i], Math.sqrt(cap[i + 1] ** 2 + 2 * 2.2 * 2));
  for (let i = 0; i < 120 * 260 && s < P.len - 6; i++) {
    past.push([car.p[0], car.p[2], car.yaw, car.speed, car.o[1]]); if (past.length > lens + 1) past.shift(); const [x, z, yaw, v, w] = past[0]; m.t += DT; tm += DT; wait += DT;
    if (i % 4 === 0) { // the eye: a point ahead on the route, from where the car was a moment ago, turned on in the mind by part of that moment
      const h = yaw + w * delay * .6, px = x - sin(h) * v * delay * .8, pz = z - cos(h) * v * delay * .8, L = max(5.5, v * .85), sp = P.near(px, pz, s - 6, s + 14)[1]; P.at(min(P.len, sp + L), o);
      const al = wrap(atan2(-(o[0] - px), -(o[1] - pz)) - h), kap = 2 * sin(al) / L, lock = min(.54, atan(2.45 * 14.5 / max(v * v, 1)) + .045 * min(1, v / 12)); const w0 = clamp(-atan(2.45 * kap) * (1 + KNOWS * v * v) / lock, -1, 1); aim = clamp((T.inv(w0, v) * learned + w0 * T.full * (1 - learned)) * gain, /* partly learned, partly as if it were a straight line */ -T.full * 1.15, T.full * 1.15);
    }
    if (tm > dur && wait > .24 && abs(aim - goal) > max(5, .16 * abs(goal))) { // one jerk of the thumb: it misses by a share of the way
      if (!held) { held = true; cx = X0 + r.n() * 12; thumb = 0; T.down(cx); } from = thumb; const A = aim - thumb; goal = thumb + A * (1.08 + r.n() * .12) + r.n() * 2; dur = .09 + .045 * Math.log2(1 + abs(A) / 6); tm = 0; wait = 0; m.moves++; rest = 0;
    }
    if (tm <= dur) { const u = min(1, tm / dur), e = u * u * u * (10 - 15 * u + 6 * u * u); thumb = from + (goal - from) * e; } else if (held && abs(aim) < 6 && abs(goal) < 12) { if ((rest += DT) > .7) { held = false; thumb = goal = 0; rest = 0; T.up(); } } else rest = 0;
    drift += r.n() * .06 - drift * .004; acc += DT;
    if (acc >= 1 / fps - 1e-6) { const dt = acc; acc = 0; if (held) T.move(Math.round((cx + thumb + drift + 1.3 * sin(i * DT * 53) + .7 * sin(i * DT * 71 + 1)) * 3) / 3); wish = -T.read(dt, car); }
    const V = cap[min(cap.length - 1, Math.floor(s / 2))], gas = V > car.speed - .6 ? clamp(.14 + (V - car.speed) * .3, 0, .7) : 0, brake = car.speed > V + .7 ? clamp((car.speed - V) * .22, 0, .8) : 0; car.save(); car.step({ steer: wish, gas, brake, hand: 0 }, DT);
    const [dist, at] = P.near(car.p[0], car.p[2], max(0, s - 8), s + 12); s = max(s, at); const lat = dist; m.lat += lat * lat * DT; m.far = max(m.far, min(9, lat)); if (lat > .75) { m.off += DT; if (R.near[Math.floor(s)]) m.offT = (m.offT || 0) + DT; } if (R.near[Math.floor(s)]) m.tT = (m.tT || 0) + DT; if (lat > 1.6) m.off2 += DT; m.g += (car.o[1] * car.speed) ** 2 * DT; 
    cool -= DT; if (car.hit > .8 && cool <= 0) { m.hit++; cool = 1.2; } slow = car.speed < .7 && m.t > 4 ? slow + DT : 0; if (slow > 2.5 || lat > 9) { m.stuck++; slow = 0; s = min(P.len - 6, s + 3); P.at(s, o); car.reset(...o); past.length = 0; if (held) T.up(); held = false; thumb = goal = aim = wish = 0; }
  }
  return m;
}
module.exports = { Road, route, drive, wheel, slider, Sim, Touch, City, world };
if (require.main === module) {
  const N = +process.argv[2] || 24, routes = []; for (let i = 1; routes.length < N; i++) { const R = route(i); if (R) routes.push(R); } console.log(`${N} routes, ${(routes.reduce((a, R) => a + R.P.len, 0) / 1000).toFixed(1)} km, ${routes.reduce((a, R) => a + R.J.length, 0)} turns at junctions`); const kinds = process.env.ONLY ? { [process.env.ONLY]: { wheel, slider }[process.env.ONLY] } : { wheel, slider };
  for (const pace of [11.2, 15.6]) for (const fps of [60, 30]) for (const [n, make] of Object.entries(kinds)) { const a = {}; routes.forEach((R, i) => { const m = drive(make, R, i + 1, fps, pace); for (const k in m) a[k] = (a[k] || 0) + m[k]; });
    console.log(`${(pace * 2.237).toFixed(0)} mph ${fps} fps ${n.padEnd(16)} off the lane ${(a.off / a.t * 100).toFixed(1).padStart(5)}%  far off ${(a.off2 / a.t * 100).toFixed(1).padStart(5)}%  hits ${String(a.hit).padStart(3)}  stuck ${String(a.stuck).padStart(2)}  corrections/min ${(a.moves / a.t * 60).toFixed(1).padStart(5)}  rms ${Math.sqrt(a.lat / a.t).toFixed(2)} m  sway ${(Math.sqrt(a.g / a.t) / 9.81).toFixed(3)} g  ${a.t.toFixed(0)} s`); }
}
