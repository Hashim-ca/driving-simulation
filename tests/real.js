// Plain physics (car.real = 1): nothing helps that a real car does not have. And without it the car must drive as ever.   node tests/real.js
const Car = require('../src/car.js'), crypto = require('crypto'), dt = 1 / 120, MPH = 2.237, D = 57.2958, flat = { ground: () => 0, surf: () => 0 };
let bad = 0; const ok = (name, v, lo, hi, unit = '') => { const good = v >= lo && v <= hi; if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + name.padEnd(62), v.toFixed(2), unit, ` [${lo}..${hi}]`); };
const make = (mph, real = 1) => { const c = new Car(flat); c.real = real; c.reset(0, 0, 0); for (let i = 0; i < 60; i++) c.step({ steer: 0, gas: 0, brake: 1 }, dt); c.v = [0, 0, -mph / MPH]; for (const w of c.wheels) w.l = 0; return c; };
const run = (c, f, s) => { let most = 0; for (let i = 0; i < s / dt; i++) { c.step({ steer: 0, gas: 0, brake: 0, ...f(i * dt, c) }, dt); most = Math.max(most, Math.abs(c.slid) * D); } return most; };

ok('off unless asked for', new Car(flat).real, 0, 0);
{ let c = make(0), t = 0, t100 = 0; while (c.speed * MPH < 100) { c.step({ steer: 0, gas: 1, brake: 0 }, dt); t += dt; if (!t100 && c.speed * MPH >= 60) t100 = t; } ok('0-60 mph (published 2.5 to 2.9)', t100, 2.5, 2.9, 's'); ok('0-100 mph (published 6.1 to 6.6)', t, 6.1, 6.7, 's'); }
{ const c = make(60), z = c.p[2]; while (c.speed > .05) c.step({ steer: 0, gas: 0, brake: 1 }, dt); ok('60-0 mph (measured 28.3 to 31.4)', z - c.p[2], 28.3, 32, 'm'); }
{ // the most side force at 40 mph, held for a second, with the help for town corners asked for: it must not count
  const side = real => { const c = make(40, real); let g = 0, n = 0; c.psm = 0; run(c, t => { if (t > 1) { g += c.o[1] * Math.hypot(c.v[0], c.v[2]) / 9.81; n++; } return { steer: .72, gas: Math.max(0, Math.min(.9, .3 + 17.9 - c.speed)), grip: 1 }; }, 3); return g / n; };
  const g = side(1); ok('side force at 40 mph (skidpad of the real one 1.07 to 1.12)', g, .95, 1.2, 'g'); ok('  the arcade layer adds', side(0) / g, 1.0, 1.2, 'x'); }
ok('full gas, wheel hard over: stability control holds the tail', run(make(40), () => ({ steer: 1, gas: 1 }), 3), 0, 13, 'deg');
{ const c = make(30); ok('control off (Drift), full gas: the rear wheels break away', run(c, t => ({ steer: .7, gas: 1, drift: 1 }), 2), 12, 60, 'deg'); ok('  let go: straight again two seconds later', (run(c, () => ({}), 2), Math.abs(c.slid) * D), 0, 3, 'deg'); }
{ // slick surfaces in plain physics only: paint, steel (rails/covers/plates), concrete, setts, and damp/wet roads (Weather.wet)
  const stop = (real, on, paint, wet = 0) => { const w = { ground: () => 0, surf: () => 0, wet, road: { p: [0, 0, 0], y: [0], on, paint, feel() { this.on = on; this.paint = paint; } } }, c = new Car(w); c.real = real; c.reset(0, 0, 0); for (let i = 0; i < 60; i++) c.step({ steer: 0, gas: 0, brake: 1 }, dt); c.v = [0, 0, -60 / MPH]; for (const q of c.wheels) q.l = 0; const z = c.p[2]; while (c.speed > .05) c.step({ steer: 0, gas: 0, brake: 1 }, dt); return z - c.p[2]; };
  const dry = stop(1, 0, 0), pnt = stop(1, 0, 1), stl = stop(1, 5, 0), damp = stop(1, 0, 0, .22), dampPnt = stop(1, 0, 1, .22), defDry = stop(0, 0, 0), defPnt = stop(0, 0, 1), defWet = stop(0, 0, 0, 1);
  ok('60-0 on painted lines (plain physics, longer than asphalt)', pnt / dry, 1.15, 1.30, 'x');
  ok('60-0 on steel rail/cover (plain physics, longer than paint)', stl / pnt, 1.20, 1.45, 'x');
  ok('60-0 on damp fog asphalt (plain physics, longer than dry)', damp / dry, 1.02, 1.10, 'x');
  ok('60-0 on damp painted lines (plain physics, longer than dry paint)', dampPnt / pnt, 1.06, 1.18, 'x');
  ok('60-0 on painted lines (default mode, unchanged)', defPnt / defDry, 1.00, 1.00, 'x');
  ok('60-0 on wet road (default mode, unchanged)', defWet / defDry, 1.00, 1.00, 'x'); }
{ // over the edge of the water in a gentle bend. A film lowers the limit, hardly the stiffness, so far under the limit the side force must not fall or jump with it (data/out_wet_grip.md)
  const bend = (real, mph, from, to, surf = flat.surf) => { const c = new Car({ ...flat, surf, wet: from }), V = mph / MPH, go = () => c.step({ steer: .1, gas: Math.max(0, Math.min(1, .2 + .5 * (V - c.speed))), brake: 0 }, dt), side = () => c.wheels.reduce((n, w) => n + w.Y, 0); c.real = real; c.reset(0, 0, 0); c.v[2] = -V; for (let i = 0; i < 360; i++) go(); const y = side(); c.w.wet = to; go(); return { jump: side() / y, c, go }; }, dry = () => 0, film = () => 1;
  for (const real of [0, 1]) { const kind = real ? 'plain physics' : 'default mode';
    for (const [mph, lo, hi] of [[20, .85, 1.15], [40, .74, 1.32]]) { ok(`onto water in a gentle bend, ${mph} mph: side force kept (${kind})`, bend(real, mph, dry, film).jump, lo, 1, 'x'); ok(`  and off it again (${kind})`, bend(real, mph, film, dry).jump, 1, hi, 'x'); }
    const [a, b] = [0, 1].map(() => { const r = bend(real, 40, dry, film); for (let i = 0; i < 240; i++) { r.c.w.wet = i % 24 < 12 ? film : dry; r.go(); } return [...r.c.p, ...r.c.v, ...r.c.o, ...r.c.q].join(); }); ok(`  in and out of puddles twice: the same to the last bit (${kind})`, a === b ? 1 : 0, 1, 1); }
  ok('onto an evenly wet road in a gentle bend, 40 mph (plain physics)', bend(1, 40, 0, 1).jump, .97, 1, 'x');
  const grass = () => 2;
  ok('  the pavement correction leaves grass alone', bend(1, 40, 0, 1, grass).jump === bend(1, 40, 0, 0, grass).jump ? 1 : 0, 1, 1);
  ok('  default mode does not feel it', bend(0, 40, 0, 1).jump === bend(0, 40, 0, 0).jump ? 1 : 0, 1, 1); }
{ // brake fade after repeated hard stops in plain physics only (single stop unaffected)
  const c = make(60); c.brakeT = 620; const z = c.p[2]; while (c.speed > .05) c.step({ steer: 0, gas: 0, brake: 1 }, dt);
  const d = make(60, 0); d.brakeT = 620; const z0 = d.p[2]; while (d.speed > .05) d.step({ steer: 0, gas: 0, brake: 1 }, dt);
  ok('60-0 with hot rotors 620 C (plain physics, fades)', (z - c.p[2]) / 30.11, 1.05, 1.25, 'x');
  ok('60-0 with hot rotors 620 C (default mode, unchanged)', (z0 - d.p[2]) / 30.11, 0.99, 1.01, 'x'); }
{ // low-speed turning circle (published 911 GT3/GTS: ~10.5 m diameter = 5.25 m radius, no artificial over-lock in plain physics)
  const rad = real => { const c = make(8, real); run(c, () => ({ steer: 1, gas: .15, round: 1 }), 4); return Math.hypot(c.v[0], c.v[2]) / Math.max(.01, Math.abs(c.o[1])); };
  ok('turning radius at 8 mph, CoM (outer circle ~10.3 m, published 10.5)', rad(1), 4.0, 5.5, 'm');
  ok('  wider than default town over-lock', rad(1) / rad(0), 1.05, 1.45, 'x'); }
{ // overheated tyres (155 C) lose grip in plain physics
  const stopT = (real, T) => { const c = make(60, real); for (const w of c.wheels) w.T = T; const z = c.p[2]; while (c.speed > .05) c.step({ steer: 0, gas: 0, brake: 1 }, dt); return z - c.p[2]; };
  ok('60-0 with overheated 155 C tyres (plain physics)', stopT(1, 155) / stopT(1, 80), 1.12, 1.30, 'x'); }
{ // suspension, pitch, roll and load transfer audit (911 GT/GTS targets: ~2 deg dive, ~1.75 deg squat, ~2 deg/g roll, ~60 % front load under braking)
  const pitch = c => Math.asin(c.fwd[1]) * D, roll = c => Math.asin(c.rot([1, 0, 0])[1]) * D;
  let c = make(60), dive = 0, fShare = 0;
  for (let i = 0; i < 240; i++) { c.step({ steer: 0, gas: 0, brake: 1 }, dt); if (c.speed > 5) { dive = Math.max(dive, -pitch(c)); const n = c.wheels.map(w => w.load), s = n[0] + n[1] + n[2] + n[3]; if (s > 1000) fShare = Math.max(fShare, (n[0] + n[1]) / s * 100); } }
  ok('braking dive from 60 mph (plain physics)', dive, 1.5, 2.5, 'deg');
  ok('front axle load share under hard braking (peak, 911 target ~60-67 %)', fShare, 56, 68, '%');
  c = make(0); let squat = 0; for (let i = 0; i < 240; i++) { c.step({ steer: 0, gas: 1, brake: 0 }, dt); squat = Math.max(squat, pitch(c)); }
  ok('full-gas squat (plain physics)', squat, 1.2, 2.3, 'deg');
  c = make(40); c.psm = 0; let rg = 0, rn = 0; run(c, t => { if (t > 1.2) { const g = Math.abs(c.o[1] * Math.hypot(c.v[0], c.v[2]) / 9.81); if (g > .5) { rg += Math.abs(roll(c)) / g; rn++; } } return { steer: .72, gas: Math.max(0, Math.min(.9, .3 + 17.9 - c.speed)) }; }, 3);
  ok('steady-state cornering roll per g (plain physics)', rg / rn, 1.4, 2.4, 'deg/g');
  // understeer gradient on a 100 m circle up to ~0.5 g (excess steering over Ackermann WB/R, per g; 911: ~0.9-1.0 deg/g)
  const us = []; for (const mph of [20, 45]) { let lo = 0, hi = 1, g = 0, ex = 0; for (let k = 0; k < 9; k++) { const s = (lo + hi) / 2, V = mph / MPH; c = make(mph); c.psm = 0; run(c, (t, q) => ({ steer: s, gas: Math.max(0, Math.min(.9, .2 + (V - q.speed) * .5)) }), 4); const sp = Math.hypot(c.v[0], c.v[2]), R = Math.abs(c.o[1]) > 1e-4 ? sp / c.o[1] : 1e9; g = c.o[1] * sp / 9.81; ex = (Math.abs(c.steer) - 2.45 / R) * D; R > 100 || R < 0 ? lo = s : hi = s; } us.push([g, ex]); }
  ok('understeer gradient up to 0.5 g, 100 m circle (plain physics)', (us[1][1] - us[0][1]) / Math.max(.05, us[1][0] - us[0][0]), 0.4, 1.8, 'deg/g');
  // lift-off oversteer at 60 mph near the limit: tail comes round when lifting off the gas
  c = make(60); c.psm = 0; run(c, () => ({ steer: .55, gas: .45 }), 1.5); const b0 = Math.abs(c.slid) * D, b1 = run(c, () => ({ steer: .55, gas: 0 }), 1.5);
  ok('lift-off oversteer at 60 mph (tail comes round, plain physics)', b1 - b0, 2.0, 14.0, 'deg'); }
{ // default-mode bit-for-bit fingerprint: ensures plain-physics edits never silently alter default driving
  const h = crypto.createHash('sha1'); let s = 7; const r = () => (s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296;
  const c = new Car(flat); c.reset(0, 0, 0); let I = { steer: 0, gas: 0, brake: 0 };
  for (let i = 0; i < 120 * 30; i++) { if (i % 50 === 0) I = { steer: r() * 2 - 1, gas: r() > .4 ? (r() > .8 ? 1 : r()) : 0, brake: r() > .75 ? r() : 0, drift: r() > .8 ? 1 : 0, hand: r() > .95 ? 1 : 0, grip: r() > .6 ? r() : 0, round: r() > .9 ? 1 : 0 }; c.step(I, dt); if (i % 60 === 0) h.update(new Float64Array([...c.p, ...c.v, ...c.o, ...c.q, c.rpm])); }
  // V8's original pow (Node 22 in CI) and std::pow (Node 24 on Linux) differ by a last bit.
  // Probe the maths independently of Car so each runtime still has exactly one accepted trace.
  // Reproduce the former on Node 24 with node --no-use-std-math-pow tests/real.js.
  const originalPow = Math.pow(.5, 1.5) === .35355339059327373;
  const got = h.digest('hex'), want = originalPow ? '17899b244dc704437b73e9067cfd16e633bb9930' : '068f707391e30c92a721fc0c78e776bd609e10af';
  const same = got === want; if (!same) console.log('     default fingerprint got:', got); ok('default-mode bit-for-bit fingerprint unchanged', same ? 1 : 0, 1, 1); }
{ // pulling away on a hill, in both kinds of handling: the brakes hold until the drive carries the weight. Bryant climbs about 6 % (data/out_hill_start.md)
  const hill = (grade, yaw, pedal, real) => { const c = new Car({ ground: (x, z) => -z * grade, surf: () => 0 }); c.real = real; c.reset(0, 0, yaw); run(c, () => ({}), 1); const z = c.p[2]; let back = 0; run(c, () => { back = Math.max(back, c.p[2] - z); return pedal; }, 4); return { back: back * 100, up: (z - c.p[2]) * 100 }; };
  for (const real of [0, 1]) { let back = 0, astern = 0; for (const grade of [.03, .07, .10, .15]) for (const p of [.05, .12, .15, .2, .25, .3, .5]) { back = Math.max(back, hill(grade, 0, { gas: p }, real).back); astern = Math.max(astern, hill(grade, Math.PI, { brake: p }, real).back); }
    const kind = real ? 'plain physics' : 'default mode'; ok(`hill start, any light foot up to 15 %: rolls back (${kind})`, back, 0, 2, 'cm'); ok(`  the same in reverse (${kind})`, astern, 0, 2, 'cm'); ok(`  three tenths of the pedal still climb 7 % (${kind})`, hill(.07, 0, { gas: .3 }, real).up, 300, 1500, 'cm'); }
  const c = new Car({ ground: (x, z) => z * .07, surf: () => 0 }); c.reset(0, 0, 0); run(c, () => ({}), 1); run(c, () => ({ gas: .15 }), 2); ok('  downhill nothing holds it', c.speed, 1, 5, 'm/s'); }
{ // an hour of random thumbs without the Drift button
  let s = 11, spins = 0, c = make(40), I = {}; const r = () => (s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296;
  for (let i = 0; i < 120 * 3600; i++) { if (i % 60 === 0) I = { steer: r() * 2 - 1, gas: r() > .4 ? r() : 0, brake: r() > .8 ? r() : 0 }; c.step(I, dt); if (!isFinite(c.v[0])) { bad++; break; } if (c.speed < -3 && c.gear > 0) { spins++; c = make(40); } }
  ok('spins in an hour of random thumbs', spins, 0, 0); }
console.log(bad ? 'FAILED' : 'plain physics ok'); process.exit(bad ? 1 : 0);
