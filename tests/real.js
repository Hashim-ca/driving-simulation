// Plain physics (car.real = 1): nothing helps that a real car does not have. And without it the car must drive as ever.   node tests/real.js
const Car = require('../src/car.js'), dt = 1 / 120, MPH = 2.237, D = 57.2958, flat = { ground: () => 0, surf: () => 0 };
let bad = 0; const ok = (name, v, lo, hi, unit = '') => { const good = v >= lo && v <= hi; if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + name.padEnd(62), v.toFixed(2), unit, ` [${lo}..${hi}]`); };
const make = (mph, real = 1) => { const c = new Car(flat); c.real = real; c.reset(0, 0, 0); for (let i = 0; i < 60; i++) c.step({ steer: 0, gas: 0, brake: 1 }, dt); c.v = [0, 0, -mph / MPH]; for (const w of c.wheels) w.l = 0; return c; };
const run = (c, f, s) => { let most = 0; for (let i = 0; i < s / dt; i++) { c.step({ steer: 0, gas: 0, brake: 0, ...f(i * dt, c) }, dt); most = Math.max(most, Math.abs(c.slid) * D); } return most; };

ok('off unless asked for', new Car(flat).real, 0, 0);
{ let c = make(0), t = 0; while (c.speed * MPH < 60) { c.step({ steer: 0, gas: 1, brake: 0 }, dt); t += dt; } ok('0-60 mph (published 2.5 to 2.9)', t, 2.5, 2.9, 's'); }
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
{ // an hour of random thumbs without the Drift button
  let s = 11, spins = 0, c = make(40), I = {}; const r = () => (s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296;
  for (let i = 0; i < 120 * 3600; i++) { if (i % 60 === 0) I = { steer: r() * 2 - 1, gas: r() > .4 ? r() : 0, brake: r() > .8 ? r() : 0 }; c.step(I, dt); if (!isFinite(c.v[0])) { bad++; break; } if (c.speed < -3 && c.gear > 0) { spins++; c = make(40); } }
  ok('spins in an hour of random thumbs', spins, 0, 0); }
console.log(bad ? 'FAILED' : 'plain physics ok'); process.exit(bad ? 1 : 0);
