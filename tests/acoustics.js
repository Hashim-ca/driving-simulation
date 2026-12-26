// Renders each sound of the game by itself, without a browser, so that tests/acoustics.py can hold it against the law it has to obey (docs/sound.md).
//   node tests/acoustics.js /tmp/a [audio.js=src/audio.js] [scene,scene,...]        writes /tmp/a/<scene>.f32 (stereo, 48 kHz) and /tmp/a/<scene>.json (what happened when), and /tmp/a/bank/*.f32
//   python3 tests/acoustics.py /tmp/a [/tmp/before]                                 the table
// "linear" scenes are taken before the compressor, because a law of physics can only be seen there; the others are what comes out at the end.
'use strict';
const fs = require('fs'), path = require('path'), { performance } = require('perf_hooks'), { Offline } = require('./webaudio.js'), SR = 48000, TAU = 2 * Math.PI;
const [out = '/tmp/acoustics', file = path.join(__dirname, '../src/audio.js'), only = ''] = process.argv.slice(2);
fs.mkdirSync(out + '/bank', { recursive: true });
let code = fs.readFileSync(file, 'utf8'), shared = null;
{ // the bank is worked out once and handed to every scene
  const a = 'const raw = {}, B = {}; let job = null, todo = Object.keys(BANK);'; if (!code.includes(a)) throw Error('audio.js has changed: the bank');
  code = code.replace(a, 'const raw = SHARED ? { ...SHARED } : {}, B = {}; let job = null, todo = SHARED ? [] : Object.keys(BANK);');
}
const dice = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
function load(world, seed = +(process.env.SEED || 7)) { // SEED: other dice, for what is never twice the same
  const M = {}; for (const k of Object.getOwnPropertyNames(Math)) M[k] = Math[k]; M.random = dice(seed);
  const win = {}, keys = ['window', 'self', 'document', 'Math', 'performance', 'console', 'addEventListener', 'SHARED', 'City', 'Sim', 'Smoke', 'Damage', 'Debris', 'Animals'];
  return new Function(...keys, code + '\nreturn Sound;')(win, win, {}, M, performance, console, () => { }, shared, world.City, world.Sim, world.Smoke, world.Damage, undefined, undefined);
}
shared = { ...load({})._bank() };
for (const k in shared) { const a = shared[k], n = a[0].length, o = new Float32Array(n * a.length); a.forEach((c, i) => o.set(c, i * n)); fs.writeFileSync(`${out}/bank/${k}.f32`, Buffer.from(o.buffer)); }
fs.writeFileSync(out + '/bank.json', JSON.stringify(Object.fromEntries(Object.entries(shared).map(([k, a]) => [k, { ch: a.length, n: a[0].length, sr: a[0].sr || 32000 }]))));

const rec = () => ({ t: 0, x: 0, y: .5, z: -2.2, nx: 0, nz: 1, v: 0, dv: 0, slide: 0, dur: 9, press: 0, on: false, what: 'wall', who: null, side: 'front', id: 0, give: 0, pulse: 0 });
const newCar = o => ({ p: [0, 0, 0], yaw: 0, speed: 0, rpm: 800, cog: 1, load: 0, boost: 0, hyb: 0, shift: 0, accel: 0, braking: false, reversing: false, skid: 0, gLat: 0, over: 0, steer: 0, on: 4, o: [0, 0, 0], hit: 0, knock: 0, knocks: Array.from({ length: 8 }, rec), wheels: [0, 1, 2, 3].map(i => ({ x: i & 1 ? .82 : -.82, z: i < 2 ? -1.5 : .93, front: i < 2, on: true, a: 0, best: .11, load: 4000, slip: 0, q: 0, srf: 0, jolt: 0, spin: 0 })), ...o });

// what: the scene. opt: { end, linear, street (metres to each house front, 99 none), seat, car, sim, keep: [groups that stay on], at: [x, y, z, looking x, z] }
function scene(name, opt, begin) {
  const t0 = performance.now(), street = opt.street === undefined ? 11 : opt.street, car = newCar(opt.car), rows = [], state = {};
  const City = { surf: () => 0, d: {}, signals: opt.signals, near: (x, z, f) => { if (street < 40) for (const s of [-street, street]) f([s, car.p[2] - 60, s, car.p[2] + 60]); } };
  const Sim = { t: 0, cars: opt.cars || [], peds: opt.peds || [], AUTO: { robo: 1 }, cries: null, light: opt.light, walkLeft: opt.walkLeft }, Smoke = { steam: 0, boil: 0 };
  const Sound = load({ City, Sim, Smoke, Damage: { PARTS: [], loose: [], P: {} } }), ctx = new Offline(2, Math.ceil(opt.end * SR / 128) * 128, SR); Sound.start(false, ctx);
  const n = Sound._nodes(), keep = opt.keep, input = { steer: 0, gas: 0, brake: 0, hand: 0, horn: false }; n.t.siren = 1e9; if (!opt.birds) n.t.bird = n.t.gull = n.t.lion = 1e9;
  if (keep) { // silence all the rest
    const off = { engine: [n.exO, n.inV.p], carpet: [n.roar.b, n.hiss.b, n.hum.b, n.setts.out], wind: [n.wind.b], whine: [n.turbo.out, n.motor.out, n.gear.out, n.spool.b], bed: [n.bed, n.bed.rv], traf: [n.traf, n.traf.rv], world: [n.world, n.world.rv], wall: [n.wallL], rev: [n.rev] };
    if (!keep.includes('engine')) { n.exO.disconnect(); n.six.mix.disconnect(); }
    for (const g in off) if (g !== 'engine' && !keep.includes(g)) for (const x of off[g]) if (g !== 'wall' && g !== 'rev') x.disconnect(); else if (g === 'wall') for (const w of n.walls) w.disconnect(); else n.rev.disconnect();
  }
  if (opt.linear) { n.master.disconnect(); n.sum.disconnect(); n.sum.connect(ctx.destination); n.hit.disconnect(); n.hit.connect(ctx.destination); }
  const seat = opt.seat, cam = { p: { x: 0, y: 1.6, z: 6 }, f: { x: 0, y: 0, z: -1 }, getPosition() { return this.p; }, get forward() { return this.f; } }, P = { x: 0, z: 0, yaw: 0, speed: 0 };
  const E = { car, input, Sim, City, Smoke, cam, P, ctx, n, Sound, state }, step = begin(E) || (() => { }); let max = 0, lim = 0, cmp = 0;
  for (let f = 0; f < opt.end * 60; f++) {
    const t = f / 60; Sim.t = t; const [x, y, z] = car.p; if (opt.at) { cam.p = { x: opt.at[0], y: opt.at[1], z: opt.at[2] }; cam.f = { x: opt.at[3], y: 0, z: opt.at[4] }; } else { cam.p = { x, y: y + (seat ? .3 : 1.6), z: z + (seat ? .3 : 6) }; }
    const r = step(t, 1 / 60); P.x = x; P.z = car.p[2]; P.speed = car.speed; ctx.until(t); Sound.update(1 / 60, { car, input, P, state: 'drive', cam }); if (r) rows.push([+t.toFixed(4), ...r]); max = Math.max(max, Sound.stats().voices); lim = Math.max(lim, n.lim.g || 0); cmp = Math.max(cmp, n.comp.g || 0);
  }
  ctx.until(opt.end); const [L, R] = ctx.res, o = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { o[i * 2] = L[i]; o[i * 2 + 1] = R[i]; }
  fs.writeFileSync(`${out}/${name}.f32`, Buffer.from(o.buffer)); fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, linear: !!opt.linear, rows, max, lim, cmp, ...state })); console.log(name.padEnd(12), `${opt.end} s in ${((performance.now() - t0) / 1000).toFixed(1)} s, voices ${max}, compressor ${cmp.toFixed(1)}, limiter ${lim.toFixed(1)} dB`);
}
const L = (a, b, u) => a + (b - a) * Math.max(0, Math.min(1, u)), OUT = { run: 0, out: 99, rpm: 0, crank: 0, cranks: 0, fires: 0, stops: 0, p: [4000, 0, 0] }, other = o => ({ x: 0, y: 0, z: 0, yaw: 0, v: 0, col: 1, type: 'sedan', ...o });
const PAVE = [0, 1.6, 0, 1, 0]; // somebody stands on the pavement and looks across the street
const S = {
  // ---- the engine by itself, no road, no city
  idle: () => scene('idle', { end: 27, linear: 1, street: 99, keep: ['engine'] }, () => () => [800, 0]),
  grid: () => { const Q = []; for (const l of [1, .3, 0]) for (const r of [1000, 1500, 2500, 3500, 4500, 5500, 6500, 7200]) if (r > 1000 || l < 1) Q.push([r, l]); if (process.env.GRID) Q.splice(0, 99, ...process.env.GRID.split(',').map(q => q.split(':').map(Number))); /* GRID=2500:1,2500:0 for a few points only */ scene('grid', { end: 2 + Q.length * 2.5, linear: 1, street: 99, keep: ['engine'] }, ({ car, state }) => { state.Q = Q; return t => { const [r, l] = Q[Math.max(0, Math.min(Q.length - 1, Math.floor((t - 2) / 2.5)))]; car.rpm = t < 1.9 ? 800 : r; car.load = car.boost = t < 1.9 ? 0 : l; return [car.rpm, car.load]; }; }); },
  sweep: () => scene('sweep', { end: 16, linear: 1, street: 99, keep: ['engine'] }, ({ car }) => t => { const u = t - 2; car.rpm = u < 0 ? 800 : u < 8 ? L(1000, 7400, u / 8) : L(7400, 1400, (u - 8) / 5); car.load = car.boost = u > 0 && u < 8 ? 1 : 0; return [car.rpm, car.load]; }),
  // ---- the car's own tyres and wind, engine out
  roll: () => scene('roll', { end: 30, linear: 1, street: 99, keep: ['carpet'], car: { ...OUT, p: [0, 0, 0] } }, ({ car, state }) => { state.V = [5, 8.94, 13.41, 17.9, 22.35, 26.8, 31.3]; return (t, dt) => { car.speed = state.V[Math.min(6, Math.floor(t / 4.2))]; car.p[2] -= car.speed * dt; return [car.speed]; }; }),
  wind: () => scene('wind', { end: 30, linear: 1, street: 99, keep: ['wind'], car: { ...OUT, p: [0, 0, 0] } }, ({ car, state }) => { state.V = [8.94, 13.41, 17.9, 22.35, 26.8, 31.3, 35.8]; return (t, dt) => { car.speed = state.V[Math.min(6, Math.floor(t / 4.2))]; car.p[2] -= car.speed * dt; return [car.speed]; }; }),
  // ---- somebody else drives by, 7.5 m from the ear, steady speed. T: the moment it is nearest
  pass: () => { const Q = [['sedan', 1, 4.5], ['sedan', 1, 8.94], ['sedan', 1, 13.41], ['sedan', 1, 17.9], ['sedan', 3, 4.5], ['sedan', 3, 13.41], ['pickup', 1, 13.41], ['bus', 1, 8.94], ['boxtruck', 1, 13.41]], D = 9; scene('pass', { end: Q.length * D, linear: 1, street: 99, keep: ['traf'], car: OUT, at: PAVE }, ({ Sim, state }) => { state.Q = Q.map((q, i) => [...q, i * D + D / 2]); let was = -1, c = null; return (t, dt) => { const i = Math.min(Q.length - 1, Math.floor(t / D)), [type, col, v] = Q[i]; if (i !== was) { was = i; c = other({ type, col, v, x: 7.5 }); for (const q of Sim.cars) q.x = 1e5; /* the last one is gone, and the voice it had is told so */ Sim.cars.push(c); } c.z = -((t - i * D) - D / 2) * v; return [Math.hypot(c.x, c.z, 1.1), v]; }; }); },
  // an electric car goes by with its motor alone: a note that has to bend by (c + v) / (c - v)
  dop: () => scene('dop', { end: 8, linear: 1, street: 99, keep: ['traf'], car: OUT, at: PAVE }, ({ Sim, n, state }) => { for (const s of n.slots) { s.tg.p.setTargetAtTime = () => { }; const f = s.eng.set; s.eng.set = function (g, r, tc) { f.call(this, g * 30, r, tc); }; } /* the hum alone, turned up */ const c = other({ col: 3, v: 13.41, x: 5 }); Sim.cars.push(c); Object.assign(state, { v: 13.41, f: 13.41 * .23 * 300 }); return t => { c.z = (4 - t) * 13.41; return [Math.hypot(c.x, c.z)]; }; }),
  // the same car heard from further and further off; its place stands still, its wheels turn, so that only the distance changes
  far: () => { const X = [7.5, 15, 30, 60]; scene('far', { end: 20, linear: 1, street: 99, keep: ['traf'], car: OUT, at: PAVE }, ({ Sim, state }) => { state.X = X; const c = other({ v: 13.41, x: X[0] }); Sim.cars.push(c); return t => { c.x = X[Math.min(3, Math.floor(t / 5))]; return [c.x]; }; }); },
  idler: () => scene('idler', { end: 24, linear: 1, street: 99, keep: ['traf'], car: OUT, at: PAVE }, ({ Sim }) => { Sim.cars.push(other({ x: 7.5 })); }), // a car waits with its engine running
  tram: () => scene('tram', { end: 14, linear: 1, street: 99, keep: ['traf', 'world'], car: OUT, at: PAVE }, ({ Sim }) => { const c = other({ type: 'lrv', x: 9, v: 9 }); Sim.cars.push(c); return t => { c.z = 60 - (t) * 9; return [Math.hypot(c.x, c.z)]; }; }),
  bend: () => scene('bend', { end: 8, linear: 1, street: 99, keep: ['traf', 'world'], car: OUT, at: PAVE }, ({ Sim }) => { const c = other({ type: 'lrv', x: 12, v: 4 }); Sim.cars.push(c); return (t, dt) => { c.yaw += .06 * dt * 4; return [12]; }; }),
  bell: () => scene('bell', { end: 5, linear: 1, street: 99, keep: ['traf', 'world'], car: OUT, at: PAVE }, ({ Sim, state }) => { const c = other({ type: 'lrv', x: 9 }); Sim.cars.push(c); state.at = 1; return t => { c.v = t > 1 ? .5 : 0; return [9]; }; }),
  toot: () => { scene('toot', { end: 8, linear: 1, street: 99, keep: ['world'], car: OUT, at: PAVE }, ({ Sim, state }) => { const X = [7.5, 34, 68, 102]; state.X = X; state.T = [1, 3, 5, 7]; let k = 0; return t => { if (k < 4 && t >= state.T[k]) Sim.onHorn(other({ x: X[k++] }), 'tap'); return [0]; }; }); },
  horn: () => scene('horn', { end: 5, linear: 1, street: 99, keep: ['engine'], car: { ...OUT, p: [0, 0, 0] } }, ({ input }) => t => { input.horn = t > 1 && t < 3; return [0]; }),
  // ---- the street answers: one click where the exhaust is
  ...Object.fromEntries([['echo', { street: 11 }], ['echo7', { street: 7 }], ['echo15', { street: 15 }], ['echo99', { street: 99 }], ['echoSeat', { street: 11, seat: 1 }]].map(([k, o]) => [k, () => scene(k, { end: 5, linear: 1, keep: ['wall', 'rev'], car: { run: 1 }, ...o }, ({ n, ctx, state }) => { n.six.mix.disconnect(); let done = 0; return t => { if (t > 2 && !done) { done = 1; const b = ctx.createBuffer(1, 480, SR), d = b.getChannelData(0); d[0] = 1; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = 1; s.connect(g); g.connect(n.car); g.connect(n.walls ? n.walls[0] : n.car); g.connect(n.walls[1]); const e = ctx.createGain(); e.gain.value = n.exE.v; g.connect(e); e.connect(n.rev); s.start(ctx.currentTime); state.at = ctx.currentTime; } return [0]; }; })])),
  // ---- the background by itself
  bed: () => scene('bed', { end: 60, linear: 1, street: 11, keep: ['bed'], car: { ...OUT, p: [0, 0, 0] } }, () => () => [0]),
  // a car stands still beside us with turning wheels; first heard from the street, then from inside a closed car
  cabin: () => scene('cabin', { end: 16, linear: 1, street: 99, keep: ['traf'], car: { ...OUT, p: [0, 0, 0] } }, ({ Sim, cam }) => { Sim.cars.push(other({ v: 13.41, x: 7.5 })); return t => { cam.p = t < 8 ? { x: 0, y: 1.6, z: 1.6 } : { x: 0, y: .3, z: .3 }; return [t < 8 ? 0 : 1]; }; }),
  signal: () => scene('signal', { end: 16, linear: 1, street: 99, keep: ['bed'], car: OUT, at: [14, 1.6, 14, 1, 0], signals: [{ x: 0, z: 0 }], light: (s, ax) => ax === 'x' && G.t > 8 ? 'g' : 'r', walkLeft: () => 20 }, ({ n }) => { n.city.out.disconnect(); n.sea.b.disconnect(); n.fwP.n.disconnect(); return t => { G.t = t; return [t > 8 ? 1 : 0]; }; }),
  steps: () => scene('steps', { end: 14, linear: 1, street: 99, keep: ['bed'], car: OUT, at: PAVE }, ({ n, Sim }) => { n.city.out.disconnect(); n.sea.b.disconnect(); n.fwP.n.disconnect(); const q = { on: true, x: 3, z: 0, st: 'walk', k: 1, i: 1, dodge: 0 }; Sim.peds.push(q); return () => [3]; }),
  murmur: () => scene('murmur', { end: 20, linear: 1, street: 99, keep: ['bed'], car: OUT, at: PAVE }, ({ n, Sim }) => { n.city.out.disconnect(); n.sea.b.disconnect(); n.fwP.n.disconnect(); for (let i = 0; i < 6; i++) Sim.peds.push({ on: true, x: 3 + i * .3, z: i * .4, st: 'stand', k: 1, i, dodge: 0 }); return () => [3]; }),
  // ---- tyres that slide, front then rear
  squeal: () => scene('squeal', { end: 14, linear: 1, street: 99, keep: ['carpet'], car: { ...OUT, p: [0, 0, 0] } }, ({ car, n }) => { for (const b of [n.roar.b, n.hiss.b, n.hum.b]) b.disconnect(); return t => { car.speed = 15; const f = t < 7 ? L(.5, 1.8, (t - 1) / 5) : .3, r = t > 8 ? L(.5, 1.8, (t - 8) / 5) : .3; for (const w of car.wheels) { w.q = w.front ? f : r; w.a = w.q * .11; w.load = w.x > 0 ? 6000 : 2400; } return [f, r]; }; }),
  // ---- crashes into a wall, mph; pulse and depth as damage.js has them. Outside behind the car, then from the seat
  ...Object.fromEntries([['crash', 0], ['crashSeat', 1]].map(([k, seat]) => [k, () => scene(k, { end: 50, seat, street: 11, car: { ...OUT, p: [0, 0, 0] } }, ({ car, state }) => { state.T = [[5, 2.24, .03, .10], [15, 6.7, .16, .10], [30, 13.4, .43, .105], [45, 20.1, .69, .11]].flatMap((q, k) => [0, 1, 2, 3].map(n => [1 + (k * 4 + n) * 3, ...q])); /* each four times: no two are alike */ let i = 0; return t => { if (i < state.T.length && t >= state.T[i][0]) { const [, , v, give, pulse] = state.T[i++]; Object.assign(car.knocks[car.knock % 8], rec(), { v, dv: v * 1.08, give, pulse, dur: 0, id: ++car.knock }); } return [0]; }; })])),
  scrape: () => scene('scrape', { end: 8, linear: 1, street: 99, car: { ...OUT, p: [0, 0, 0] } }, ({ car }) => t => { const r = car.knocks[7]; Object.assign(r, { on: t > 1 && t < 7, dur: Math.max(0, t - 1), slide: L(2, 14, (t - 1) / 6), press: 1.5, side: 'left', what: 'wall', x: -1 }); return [r.slide]; }),
  one: () => scene('one', { end: 7, linear: 1, street: 99, car: { ...OUT, p: [0, 0, 0] } }, ({ Sound, state }) => { state.T = [[1, 'tick', 1], [2, 'tick', 0], [3, 'thump', .5], [4, 'kerb', .5], [5, 'tap'], [6, 'warn']]; let i = 0; return t => { if (i < state.T.length && t >= state.T[i][0]) { const q = state.T[i++]; Sound.play(q[1], q[2]); } return [0]; }; }),
};
const G = { t: 0 };
for (const k in S) if (!only || only.split(',').includes(k)) S[k]();
