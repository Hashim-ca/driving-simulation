// Every turn of the map, driven the way a hurried thumb does it: node tests/turns.js [list]
// Gas is held at a place for 30 mph all the time, the car arrives at 30 mph, and the thumb follows the road .2 s late. Two drivers:
//   eye    looks a little ahead along the turn and moves the thumb after it
//   flick  throws the thumb right over at one moment, .2 s after the best one, and lets go when the car nearly points along the new street
const { Sim, Touch, world, City } = require('./thumb.js'), Car = require('../src/car.js'), { sin, cos, atan2, atan, abs, min, max, hypot, sign } = Math, wrap = a => atan2(sin(a), cos(a)), clamp = (v, a, b) => max(a, min(b, v)), DT = 1 / 120, R = Touch.travel(390, 844);
const turns = []; for (const k of Sim.links) if (!k.rail && !k.bike) for (const m of k.mv) if (m.turn !== 'S' && !m.rail && !m.bike) { let back = min(45, k.len - 1); const B = world.bounds, q = [0, 0, 0]; while (back > 8 && (k.L.at(k.b - back, q), q[0] < B[0] + 6 || q[0] > B[1] - 6 || q[1] < B[2] + 6 || q[1] > B[3] - 6)) back--; let out = min(40, m.to.len - 1); while (out > 8 && (m.to.L.at(m.to.a + out, q), q[0] < B[0] + 8 || q[0] > B[1] - 8 || q[1] < B[2] + 8 || q[1] > B[3] - 8)) out--; const P = new Sim.Path([...k.L.cut(k.b - back, k.b).p, ...m.P.p, ...m.to.L.cut(m.to.a, m.to.a + out).p]), c = P.at(back), j = back + m.P.len; turns.push({ name: `${k.L.st} ${k.L.sg} ${m.turn} ${m.to.L.st} ${m.to.L.sg}`, x: c[0], z: c[1], P, back, sg: m.turn === 'L' ? 1 : -1, end: j, out, m, k }); }
const off = car => { let n = 0; for (const w of car.wheels) { const x = w.x + sign(w.x) * .10, s = sin(car.yaw), c = cos(car.yaw); if (City.surf(car.p[0] + x * c + w.z * s, car.p[2] - x * s + w.z * c)) n++; } return n; };
// one turn. o: { mph, late, at: metres before the turn where a flick starts, low, others }
function turn(T, o = {}) {
  const { mph = 30, late = .2, low = 1, parked = false } = o, P = T.P, W = parked ? world : { ...world, others: null }, car = new Car(W), q = P.at(1), S = new Touch.Steer(Sim.links), v0 = mph / 2.237; car.reset(...q); car.v = [-sin(q[2]) * v0, 0, -cos(q[2]) * v0]; for (const w of car.wheels) w.spin = 0;
  const past = [], lens = Math.round(late * 120), p = [0, 0, 0], last = P.at(T.end + 12)[2]; let s = 1, thumb = 0, goal = 0, r = { kerb: 0, wide: 0, skid: 0, slow: 99, g: 0, t: 0, hit: 0, phase: 0 };
  for (let i = 0; i < 120 * 14 && s < T.end + min(T.out - 3, 25); i++) {
    past.push([car.p[0], car.p[2], car.yaw, car.speed, s]); if (past.length > lens + 1) past.shift(); const [x, z, yaw, v, sp] = past[0];
    if (i % 2 === 0) { // the hand: 60 pictures a second
      const steer = o.at !== undefined && (r.phase || s > T.back - 30), left = wrap(last - car.yaw);
      if (steer) { if (!r.phase && s > T.back - o.at + v0 * late) r.phase = 1; if (r.phase === 1 && left * T.sg < (o.let || .45)) r.phase = 2; goal = r.phase === 1 ? -T.sg : 0; }
      else { const L = max(5, v * .75), a = P.at(min(P.len, sp + L), p), al = wrap(atan2(-(a[0] - x), -(a[1] - z)) - yaw), kap = 2 * sin(al) / L, w = clamp(-(atan(2.45 * kap) + .0035 * v * v * kap) / Car.lock(v), -1, 1), g = min(1, abs(w) / Touch.most(v)); let a0 = 0, b0 = 1; for (let n = 0; n < 9; n++) { const m = (a0 + b0) / 2; Touch.curve(m, v) < g ? a0 = m : b0 = m; } goal = abs(w) < .015 ? 0 : sign(w) * b0; }
      thumb += clamp(goal - thumb, -.2, .2); if (goal || abs(thumb) > .01) { if (!S.on) S.down(110, R); S.move(110 + thumb * (thumb < 0 ? S.L : S.R)); } else if (S.on) S.up();
      r.steer = S.read(1 / 60, car); r.foot = S.feet ? S.feet(1 / 60, car, low ? Touch.gas(Touch.place(13.4), car.speed) : 0, 0, !low) : { gas: low ? Touch.gas(Touch.place(13.4), car.speed) : 0, brake: 0 };
    }
    car.save(); car.step({ steer: -r.steer, gas: r.foot.gas, brake: r.foot.brake, drag: r.foot.drag, round: r.foot.round, grip: r.foot.grip, hand: 0 }, DT); r.t += DT; const [d, at] = P.near(car.p[0], car.p[2], max(0, s - 6), s + 10); s = max(s, at); r.kerb = max(r.kerb, off(car) ? r.kerb + DT : 0); if (d > r.wide) { r.wide = d; r.ws = s - T.end; } r.skid = max(r.skid, car.skid); r.slow = min(r.slow, car.speed); r.g = max(r.g, abs(car.o[1] * car.speed) / 9.81); r.hit = max(r.hit, car.hit > .8 ? car.hit : 0); if (o.trace && i % 12 === 0) o.trace([s - T.back, d, car.speed * 2.237, S.raw, car.steer, car.skid, off(car), car.o[1] * car.speed / 9.81, r.foot.drag, S.way ? S.at - S.way.a : -99, S.guide]);
    r.d = d; r.h = abs(wrap(P.at(s)[2] - car.yaw)); if (d > 9) break;
  }
  if (o.at !== undefined) { r.h = abs(wrap(last - car.yaw)); r.d = 9; for (const L of T.m.to.L.rail ? [] : Sim.links) if (!L.rail && !L.bike) { const q = L.L.near(car.p[0], car.p[2], L.a, L.b); if (q[0] < r.d && abs(wrap(L.L.at(q[1], p)[2] - car.yaw)) < .5) r.d = q[0]; } } // any lane of the new street will do
  r.ok = !r.kerb && !r.hit && r.d < 1.2 && r.h < .14 && s >= T.end + min(T.out - 3, 25) - 1; return r;
}
module.exports = { turns, turn };
if (require.main === module) {
  const list = process.argv[2] === 'list', t0 = Date.now(); for (const mph of [30, 20]) { let n = 0, kerb = 0, wide = 0, sk = 0; for (const T of turns) { const r = turn(T, { mph }); n += r.ok; kerb += r.kerb > 0; wide += r.wide; sk += r.skid; if (list) console.log(r.ok ? 'ok  ' : 'FAIL', mph, T.name.padEnd(28), `at ${T.x.toFixed(0)},${T.z.toFixed(0)} kerb ${r.kerb.toFixed(2)} s  widest ${r.wide.toFixed(1)} (${(r.ws || 0).toFixed(0)}) end ${r.d.toFixed(2)} m ${(r.h * 57).toFixed(0)} deg  slowest ${(r.slow * 2.237).toFixed(0)} mph  skid ${r.skid.toFixed(2)}  ${r.g.toFixed(2)} g  hit ${r.hit.toFixed(1)}  ${r.t.toFixed(1)} s`); }
    console.log(`eye, ${mph} mph: ${n} of ${turns.length} clean, ${kerb} on the pavement, widest ${(wide / turns.length).toFixed(1)} m on average, skid ${(sk / turns.length).toFixed(2)}, ${Date.now() - t0} ms`); }
}
