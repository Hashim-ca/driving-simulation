// Runs the game's own car, crash and sound code without a browser and writes what the charts show to docs/charts/data.json.
//   node scripts/charts/measure.cjs      about a minute; then node scripts/charts/draw.mjs      (npm run charts does both)
// What needs a browser or more time (the cost of a frame, sound against the published curves, sizes of old builds) stands in recorded.json with the command it came from.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '../..'), at = (...p) => path.join(ROOT, ...p), MPH = 2.23694, G = 9.81, DT = 1 / 120;
const out = {}, round = (v, n = 3) => +v.toFixed(n), source = fs.readFileSync(at('src/car.js'), 'utf8');

// ---------------------------------------------------------------- numbers that only live inside car.js are read from its text, never copied by hand
const line = (sign, what) => { const m = source.match(sign); if (!m) throw new Error(`car.js has changed: ${what} not found`); return m[1]; };
const curve = new Function(line(/^(const MC = .*)$/m, 'the tyre curve') + '; return curve;')();
const torque = JSON.parse(line(/TQ = (\[\[.*?\]\])/, 'the torque table'));
const read = (T, n) => { let i = 1; while (i < T.length - 1 && T[i][0] < n) i++; const [a, b] = [T[i - 1], T[i]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (n - a[0]) / (b[0] - a[0]))); };
if (!/emotor = n => Math\.min\(150, 40000 \* 9\.549 \/ Math\.max\(n, 1\)\)/.test(source)) throw new Error('car.js has changed: the electric motor');
if (!/w\.best \* \(1 \+ \.20 \* over_\)/.test(source) || !/\(1 - \.11 \* over_\)/.test(source)) throw new Error('car.js has changed: how load changes a tyre');
const motor = n => Math.min(150, 40000 * 9.549 / Math.max(n, 1));
out.engine = []; for (let n = 800; n <= 7500; n += 100) out.engine.push([n, round(read(torque, n), 1), round(motor(n), 1)]);

const Car = require(at('src/car.js')), plain = { ground: () => 0, surf: () => 0 }, input = o => ({ steer: 0, gas: 0, brake: 0, ...o });
{ // one rear tyre: side force against slip angle at three loads
  const c = new Car(plain); c.reset(0, 0, 0); const w = c.wheels[2], D = 180 / Math.PI;
  out.tyre = { best: round(w.best * D, 2), loads: [2, 4, 6].map(kN => { const N = kN * 1000, over = N / w.n0 - 1, P = []; for (let a = 0; a <= 24; a += .5) P.push([a, round(curve(a / D / (w.best * (1 + .2 * over))) * N * w.mu * (1 - .11 * over) / 1000)]); return { kN, points: P }; }) };
}
{ // flat out from a stand: speed, revs and gear
  const c = new Car(plain); c.reset(0, 0, 0); out.pull = [];
  for (let i = 0; i < 120 * 24; i++) { c.step(input({ gas: 1 }), DT); if (i % 3 === 0) out.pull.push([round(i * DT, 2), round(c.speed * MPH, 2), Math.round(c.rpm), c.cog]); }
}
{ // the friction circle: four minutes of hard, random driving on an empty plain
  let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, c = new Car(plain), I = input({}); c.reset(0, 0, 0); let next = 0, want = { ...I }; out.gg = [];
  for (let i = 0; i < 120 * 240; i++) {
    const t = i * DT;
    if (t >= next) { next = t + .6 + r() * 1.8; const k = r(); want = c.speed < 14 ? { steer: r() < .4 ? r() * 2 - 1 : 0, gas: 1, brake: 0 } : k < .3 ? { steer: r() < .5 ? 0 : (r() * 2 - 1), gas: 0, brake: .4 + r() * .6 } : k < .8 ? { steer: (r() < .5 ? -1 : 1) * (.45 + r() * .55), gas: r() * .7, brake: 0 } : { steer: r() - .5, gas: 1, brake: 0 }; }
    for (const k in want) I[k] += Math.max(-DT * 5, Math.min(DT * 5, want[k] - I[k])); c.step(I, DT);
    if (i % 12 === 0 && c.speed > 5) out.gg.push([round(c.gLat, 2), round(c.gLong, 2)]);
  }
}
{ // the standard road tests of tests/dynamics.js
  const say = console.log, argv = process.argv; console.log = () => { }; process.argv = argv.slice(0, 2); const T = require(at('tests/dynamics.js')); console.log = say; process.argv = argv;
  const get = n => { const q = T.find(q => q[0] === n); if (!q) throw new Error('tests/dynamics.js no longer prints: ' + n); return round(q[1]); };
  out.road = { '0-60 mph': get('0-60 mph'), '0-100 km/h': get('0-100 km/h'), '0-200 km/h': get('0-200 km/h'), 'quarter mile': get('quarter mile'), '60-0 mph': get('60-0 mph'), skidpad: get('skidpad, circle of 300 ft') };
}
// the filter crash tests are read with: Butterworth of 30 Hz, once forwards and once backwards (Locey 2012, docs/damage.md)
const smooth = (a, hz) => { const w = Math.tan(Math.PI * hz * DT), k = 1 / (1 + Math.SQRT2 * w + w * w), b = w * w * k, p = 2 * (w * w - 1) * k, q = (1 - Math.SQRT2 * w + w * w) * k, one = a => { let x1 = a[0], x2 = x1, y1 = x1, y2 = x1; return a.map(x => { const y = b * (x + 2 * x1 + x2) - p * y1 - q * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }); }; return one(one(a).reverse()).reverse(); };
{ // crashes: a wall at 35 mph step by step, and how far the nose folds
  const { run, Damage } = require(at('tests/plain.js')), r = run({ seg: [[-60, 0, 60, 0, 0]], at: [0, 2.9, 0], mph: 35, sec: 1 }), a = r.first;
  // speed along the way in, signed: the rebound counts as minus
  const s = r.rows.map(q => -q.v[1]), f = smooth(s.map((v, i) => i ? (s[i - 1] - v) / DT / G : 0), 30); out.wall = []; for (let i = Math.max(0, a - 1); i < a + 26; i++) out.wall.push([Math.round((i + 1 - a) * DT * 1000), round(s[i] * MPH, 2), round(f[i], 1)]);
  const S = Damage.shape('coupe'), O = Array.from(S.at), ring = []; for (let i = 0; i < O.length / 7; i++) ring.push([round(O[i * 7]), round(O[i * 7 + 1])]);
  const dent = (mph, what) => { const D = Damage.make('coupe'), v = mph / MPH; D.hit({ x: 0, y: .5, z: -2.28, nx: 0, ny: 0, nz: 1, v, energy: .5 * S.m * v * v, slide: 0, what }); return ring.map(([x, z], i) => [round(x + D.ux[i]), round(z + D.uz[i])]); };
  out.crush = { ring, wall: {}, pole: {} }; for (const m of [15, 30, 45]) { out.crush.wall[m] = dent(m, 'wall'); out.crush.pole[m] = dent(m, 'pole'); }
}

// ---------------------------------------------------------------- sound: rendered by tests/webaudio.js, a small Web Audio in plain JavaScript
const { Offline, fft } = require(at('tests/webaudio.js')), SR = 48000, N = 8192;
const hann = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
const power = (x, from) => { const a = new Float64Array(N), b = new Float64Array(N); for (let i = 0; i < N; i++) a[i] = (x[from + i] || 0) * hann[i]; fft(a, b); const p = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) p[i] = a[i] * a[i] + b[i] * b[i]; return p; };
{ // up through the gears and down again, heard from 6 m behind the car; the street around it is quiet
  const END = 17.5, S = globalThis; let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; S.self = S; S.document = {};
  S.City = { surf: () => 0, d: {}, near() { } }; const car = new Car(plain); vm.runInThisContext(fs.readFileSync(at('src/audio.js'), 'utf8') + ';globalThis.Sound=Sound;', { filename: 'audio.js' }); car.reset(0, 0, 0);
  const ctx = new Offline(2, END * SR, SR); S.Sound.start(false, ctx); const I = input({ hand: 0 }), P = {}, cam = { p: {}, f: {}, getPosition() { return this.p; }, get forward() { return this.f; } }, log = [];
  for (let f = 0; f < END * 60; f++) {
    const t = f / 60; I.gas = t > 2.5 && t < 12 ? 1 : 0; I.brake = t > 13.2 ? .8 : 0; if (t < 2.4) car.out = 0; car.step(I, DT); car.step(I, DT);
    P.x = car.p[0]; P.z = car.p[2]; P.yaw = 0; P.speed = car.speed; cam.p = { x: P.x, y: 1.6, z: P.z + 6 }; cam.f = { x: 0, y: 0, z: -1 }; ctx.until(t); S.Sound.update(1 / 60, { car, input: I, P, state: 'drive', cam });
    if (f % 2 === 0) log.push([round(t, 2), Math.round(car.rpm), car.cog, round(car.speed * MPH, 1), car.run]);
  }
  ctx.until(END); const x = ctx.res[0].map((v, i) => (v + ctx.res[1][i]) / 2), W = 600, H = 260, FROM = 1.5, TOP = 1500, cols = [];
  for (let i = 0; i < W; i++) { const p = power(x, Math.round((FROM + (END - FROM) * i / W) * SR) - N / 2 + 0), c = []; for (let k = 0; k < H; k++) { const b = (k + .5) / H * TOP / SR * N, j = Math.floor(b); c.push(10 * Math.log10(Math.max(p[j], p[j + 1]) + 1e-9) + 7 * Math.log10(Math.max(b * SR / N, 30) / 400)); } cols.push(c); }
  const all = cols.flat().sort((a, b) => a - b), hi = all[Math.floor(all.length * .998)], RANGE = 54, L = 31;
  out.spectrogram = { from: FROM, to: END, top: TOP, w: W, h: H, levels: L + 1, range: RANGE, log: log.filter(q => q[0] >= FROM), data: Buffer.from(cols.flatMap(c => c.map(v => Math.round(Math.max(0, Math.min(1, (v - hi + RANGE) / RANGE)) * L)))).toString('base64') };
}
{ // the orders of the engine at 4,500 rpm, full load and foot off, engine alone (tests/engine.js)
  const f = path.join(require('os').tmpdir(), 'soma_orders'), rpm = 4500; const q = spawnSync(process.execPath, [at('tests/engine.js'), f, 'steady', 'far'], { env: { ...process.env, GRID: `${rpm}:1,${rpm}:0`, ALONE: '1', WALL: '99' }, encoding: 'utf8' }); if (q.status) throw new Error(q.stderr);
  const b = fs.readFileSync(f + '.f32'), a = new Float32Array(b.buffer, b.byteOffset, b.length / 4), x = Float32Array.from({ length: a.length / 2 }, (_, i) => (a[2 * i] + a[2 * i + 1]) / 2); fs.rmSync(f + '.f32'); fs.rmSync(f + '.json');
  const level = t0 => { const sum = new Float64Array(N / 2); for (let k = 0; k < 16; k++) power(x, Math.round(t0 * SR) + k * 4096).forEach((v, i) => sum[i] += v); return Array.from({ length: 24 }, (_, i) => { const o = (i + 1) / 2, c = o * rpm / 60 / SR * N; let s = 0; for (let j = Math.round(c) - 3; j <= Math.round(c) + 3; j++) s += sum[j]; return [o, 10 * Math.log10(s)]; }); };
  const full = level(4), off = level(7), top = Math.max(...full.map(q => q[1])); out.orders = { rpm, full: full.map(([o, v]) => [o, round(v - top, 1)]), off: off.map(([o, v]) => [o, round(v - top, 1)]) };
}
fs.writeFileSync(at('docs/charts/data.json'), '{\n' + Object.entries(out).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n'); console.log('docs/charts/data.json', Object.keys(out).join(' '), fs.statSync(at('docs/charts/data.json')).size, 'bytes');
