// The laws of src/damage.js and what they do to src/car.js: node tests/damage.js [many]      many: a million random hits instead of a hundred thousand
'use strict';
const path = require('path'), src = f => path.join(process.env.SRC || path.join(__dirname, '../src'), f);
const Damage = global.Damage = require(src('damage.js')), Car = require(src('car.js'));
const { abs, max, min, hypot, sin, cos, PI, round } = Math, MPH = 2.237, DT = 1 / 120, MANY = process.argv[2] ? 1e6 : 1e5;
let bad = 0;
const ok = (name, good, say = '') => { if (!good) bad++; console.log(`${good ? 'ok  ' : 'BAD '} ${name}  ${say}`); };
let seed = 11; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const deepest = D => { let m = 0; for (let i = 0; i < D.ux.length; i++) m = max(m, hypot(D.ux[i], D.uz[i])); return m; };
const M = Damage.shape('coupe').m, blow = (mph, o = {}, m = M) => { const v = mph / MPH; return { x: 0, y: .5, z: -2.28, nx: 0, ny: 0, nz: 1, v, energy: .5 * m * v * v, slide: 0, what: 'wall', ...o }; };
const hit = (mph, o, type = 'coupe') => { const D = Damage.make(type); D.hit(blow(mph, o, Damage.shape(type).m)); return D; };
const state = D => JSON.stringify([D.dents, D.scrapes, D.part, D.open, D.strain, D.lean, D.glass, D.crack, D.ux, D.uz, D.tint, D.dentTint, D.kind, D.leak, D.seen].map(a => ArrayBuffer.isView(a) ? [...a] : a)) + JSON.stringify([D.wheel, D.engine, D.nd, D.ns, D.eaten, D.sprung, D.whole, D.time, D.torn, D.hurt, D.leak.air]);
const NEW = state(Damage.make('coupe'));

{ // what crash tests and a reviewer's table say it should be, metres
  const T = [['wall', {}, [[5, 0, .02], [15, .15, .22], [30, .40, .50], [45, .62, .80]]], ['pole, middle', { what: 'pole' }, [[5, 0, .08], [15, .30, .42], [30, .65, .90], [45, .85, 1.15]]], ['wall, tail first', { z: 2.28, nz: -1 }, [[5, 0, .02], [15, .13, .22], [30, .36, .50]]]];
  for (const [n, o, L] of T) for (const [mph, a, b] of L) { const d = deepest(hit(mph, o)); ok(`${n}, ${mph} mph: ${a} to ${b} m deep`, d >= a && d <= b, d.toFixed(3)); }
  const p = deepest(hit(20, { what: 'pole', x: .95, z: .2, nx: -1, nz: 0 })); ok('pole into the door, 20 mph: .28 to .40 m', p > .28 && p < .40, p.toFixed(2));
}
{ // energy: what goes in is what is bent, what sprang back and what is told as too much
  let worst = 0; for (const t of Object.keys(Damage.TYPES)) for (let k = 0; k < 60; k++) { const s = Damage.shape(t), D = Damage.make(t); let sum = 0; for (let j = 0; j < 3; j++) { const a = rnd() * 2 * PI, v = rnd() * 22, E = .5 * s.m * v * v; sum += E; D.hit({ x: sin(a) * s.w, y: .5, z: -cos(a) * s.l, nx: -sin(a), nz: cos(a), v: v + .01, energy: E, what: ['wall', 'pole', 'car', 'truck'][k % 4] }); } worst = max(worst, abs(D.eaten + D.sprung + D.spare - sum) / sum); }
  ok('energy is accounted for, 25 kinds of vehicle, 3 hits each', worst < .01, `off by ${(worst * 100).toFixed(2)} % at most`);
}
{ // harder is never less, in any part
  let less = 0, jump = 0; const watch = D => [...D.strain, ...D.glass, ...D.wheel.flatMap(w => [w.rim, abs(w.toe), abs(w.camber), abs(w.back)]), D.leak.water, D.leak.oil, D.eaten / 1e5, deepest(D)];
  for (const o of [{}, { what: 'pole', x: .7 }, { what: 'pole', x: .3 }, { what: 'car', x: -.5, half: .5 }, { z: 2.28, nz: -1, what: 'pole', x: .4 }, { x: .95, z: -1, nx: -1, nz: 0, what: 'pole' }, { x: -.95, z: .6, nx: 1, nz: 0, what: 'car' }]) {
    let was = null; for (let mph = 1; mph <= 60; mph += .25) { const now = watch(hit(mph, o)); if (was) for (let i = 0; i < now.length; i++) { less = max(less, was[i] - now[i]); if (i < 20 || i === now.length - 1) jump = max(jump, abs(now[i] - was[i])); } was = now; }
  }
  ok('harder is never less', less < 1e-3, less.toExponential(1)); ok('no jumps: a quarter of a mile per hour more changes little', jump < .12, jump.toFixed(3));
}
{ // left and right alike
  let off = 0; const P = Damage.PARTS, swap = P.map(n => /L$/.test(n) && n !== 'lid' ? P.indexOf(n.slice(0, -1) + 'R') : /[a-z]R$|[FR]R$/.test(n) && !/^bumper|^plate/.test(n) ? P.indexOf(n.slice(0, -1) + 'L') : P.indexOf(n));
  for (let k = 0; k < 300; k++) { const a = rnd() * 2 * PI, b = a + (rnd() - .5), mph = rnd() * 45, what = ['pole', 'car', 'wall'][k % 3], e = { x: sin(a) * .95, z: -cos(a) * 2.28, nx: -sin(b), nz: cos(b), what }, A = hit(mph, e), B = hit(mph, { ...e, x: -e.x, nx: -e.nx }); for (let i = 0; i < P.length; i++) off = max(off, abs(A.strain[i] - B.strain[swap[i]])); for (let i = 0; i < 4; i++) for (const q of ['toe', 'camber', 'back', 'rim']) off = max(off, abs(A.wheel[i][q] - B.wheel[i ^ 1][q])); }
  ok('left and right alike', off < 1e-3, off.toExponential(1));
}
{ // small steps along the bumper, and round the corner
  let jump = 0; for (const what of ['pole', 'car']) { let was = 0; for (let x = -.6; x <= .6; x += .01) { const d = deepest(hit(20, { what, x })); if (was) jump = max(jump, abs(d - was) / d); was = d; } }
  ok('a centimetre to the side changes the depth little', jump < .05, `${(jump * 100).toFixed(1)} %`);
}
{ // what holds and what goes
  const p = (D, n) => D.part[Damage.P[n]], five = hit(5), wall = hit(30), tail = hit(30, { z: 2.28, nz: -1 }), left = hit(20, { what: 'pole', x: -.7 });
  ok('5 mph into a wall: nothing falls off, nothing leaks', max(...five.part) <= 1 && !five.leak.water && !five.glass[0]); ok('30 mph head on: radiators run out, engine and tail whole', wall.leak.water > 0 && !wall.leak.oil && !p(wall, 'bumperR') && !p(wall, 'lampRL') && wall.engine.miss === 0);
  ok('30 mph tail first: oil runs out, the nose is whole', tail.leak.oil > 0 && !p(tail, 'bumperF') && !p(tail, 'lampFL')); ok('a post on the left corner: the left lamp goes, the right one stays', p(left, 'lampFL') === 3 && p(left, 'lampFR') <= 1);
  const k15 = Damage.make('coupe'), k30 = Damage.make('coupe'); k15.kerb(1, 15 / MPH); k30.kerb(1, 30 / MPH); for (let i = 0; i < 1200; i++) { k15.step(DT, {}); k30.step(DT, {}); } ok('kerb: 15 mph a slow leak, 30 mph flat within ten seconds', k15.wheel[1].air > .5 && k15.wheel[1].air < 1 && k30.wheel[1].air < .05 && k30.wheel[0].air === 1, `${k15.wheel[1].air.toFixed(2)} ${k30.wheel[1].air.toFixed(2)}, toe ${(k30.wheel[1].toe * 57.3).toFixed(1)} deg`);
  const walk = Damage.make('coupe'); walk.kerb(0, 5 / MPH); ok('kerb at 5 mph: nothing', walk.whole);
  const ten = Damage.make('coupe'); let grow = true, was = 0; for (let i = 0; i < 10; i++) { ten.hit(blow(15)); const d = deepest(ten); grow = grow && d > was; was = d; } ok('ten hits at 15 mph add up like their energies', grow && abs(was - deepest(hit(15 * Math.sqrt(10)))) < .12, `${was.toFixed(2)} m, one hit of the same energy ${deepest(hit(15 * Math.sqrt(10))).toFixed(2)}`);
}
{ // mending, and rubbish
  const D = Damage.make('coupe'); let nan = 0; const t0 = process.hrtime.bigint(); let n0 = 0;
  const finite = D => { for (const a of [D.strain, D.open, D.glass, D.ux, D.uz, D.dents, D.scrapes, D.crack, D.leak.air]) for (const v of a) if (!Number.isFinite(v)) return false; for (const w of D.wheel) for (const q in w) if (!Number.isFinite(w[q])) return false; for (const q in D.engine) if (q !== 'dead' && !Number.isFinite(D.engine[q])) return false; return Number.isFinite(D.eaten); };
  const W = ['wall', 'pole', 'tree', 'car', 'van', 'truck', 'train', 'glass', 'rail', 'kerb', 'edge', 'nothing'], ODD = [0, -0, NaN, Infinity, -5, 1e30, undefined];
  for (let i = 0; i < MANY; i++) {
    const odd = i % 50 === 0, a = rnd() * 2 * PI, v = rnd() * 40, e = { x: (rnd() - .5) * 3, y: rnd() * 1.5, z: (rnd() - .5) * 6, nx: sin(a), ny: 0, nz: cos(a), v, energy: .5 * M * v * v * rnd(), slide: rnd() * 20, sx: (rnd() - .5) * 30, sz: (rnd() - .5) * 30, what: W[i % 12], half: i % 3 ? undefined : rnd() * 3 }; if (odd) e[['x', 'nx', 'v', 'energy', 'y', 'half'][i / 50 % 6]] = ODD[round(i / 300) % 7];
    if (i % 5 === 4) D.rub(e, rnd(), rnd() * 20); else if (i % 5 === 3) D.kerb(i & 3, odd ? ODD[i / 50 % 7 | 0] : rnd() * 25, rnd() * 10); else { D.hit(e); n0++; } if (i % 7 === 0) D.step(rnd() * .1, { speed: rnd() * 40, load: rnd(), hop: rnd() }); if (i % 20 === 19) { if (!finite(D)) nan++; D.mend(); if (i % 2000 === 1999 && state(D) !== NEW) nan += 1000; }
  }
  ok(`${MANY} random hits, rubs, kerbs, among them nonsense: never NaN, mended as new`, !nan, `${(Number(process.hrtime.bigint() - t0) / 1e3 / MANY).toFixed(0)} us each`);
}
{ // the time of one hit, and of a step
  const e = blow(30, { what: 'pole', x: .5 }), D = Damage.make('coupe'), T = []; for (let i = 0; i < 3000; i++) { D.mend(); const t = process.hrtime.bigint(); D.hit(e); T.push(Number(process.hrtime.bigint() - t) / 1e6); } T.sort((a, b) => a - b); ok('a hit takes less than 1 ms', T[1500] < 1, `median ${T[1500].toFixed(3)} ms, 99 of 100 under ${T[2970].toFixed(3)}`);
  const flat = { ground: () => 0, surf: () => 0 }, time = D => { const c = new Car(flat); c.D = D; c.reset(0, 0, 0); const go = n => { for (let i = 0; i < n; i++) c.step({ gas: .3 }, DT); }; go(3000); let best = 1e9; for (let k = 0; k < 9; k++) { const t = process.hrtime.bigint(); go(2000); best = min(best, Number(process.hrtime.bigint() - t) / 2e9); } return best; };
  const none = time(null), whole = time(Damage.make('coupe')), w = Damage.make('coupe'); w.hit(blow(30)); const broken = time(w); ok('a whole car costs under .05 ms a step', whole - none < .05, `without ${(none * 1000).toFixed(2)} us, whole ${(whole * 1000).toFixed(2)}, broken ${(broken * 1000).toFixed(2)}`);
}

// ---------- the drive
const WORLD = (o = {}) => ({ ground: () => 0, surf: () => 0, near: (x, z, f) => (o.seg || []).forEach(f), nearPosts: (x, z, f) => (o.post || []).forEach(f), mass: t => Damage.shape(t).m, long: t => Damage.shape(t).l * 2, cars: o.cars || [], struck: (s, dv, nx, nz, x, z, told) => { if (!told) { s.vx -= nx * dv; s.vz -= nz * dv; } }, shoved: (s, a, b, w) => { s.vx += a; s.vz += b; s.w = (s.w || 0) + w; },
  others: (x, z, f) => { for (const s of o.cars || []) { const S = Damage.shape(s.type), w = S.w - .03, l = S.l - w; for (let i = 0; i < 7; i++) { const q = l * (i / 3 - 1); f(s.x - sin(s.yaw) * q, s.z - cos(s.yaw) * q, w, s.vx, s.vz, s); } } } });
const drive = (D, sec, inp, W = WORLD(), c = null) => { if (!c) { c = new Car(W); c.D = D; W.me = c; c.reset(0, 0, 0); } for (let i = 0; i < sec * 120; i++) { c.save(); c.step({ steer: 0, gas: 0, brake: 0, ...(typeof inp === 'function' ? inp(c, i * DT) : inp) }, DT); if (i & 1) Damage.move(DT * 2, W); } return c; };
const hold = c => ({ steer: max(-1, min(1, -c.yaw * 3 + c.p[0] * .05)), gas: 1 });
{
  const plan = (c, t) => ({ gas: t % 7 < 4 ? .8 : 0, steer: sin(t * 1.3), brake: t % 7 > 5.5 ? .6 : 0, drift: t % 11 > 9 ? 1 : 0 }), full = c => JSON.stringify([c.p, c.v, c.q, c.o, c.rpm, c.steer, c.wheels.map(w => [w.load, w.T, w.spin, w.X, w.Y])]);
  const a = full(drive(null, 40, plan)), D = Damage.make('coupe'), b = full(drive(D, 40, plan)); ok('a whole car drives exactly as one that cannot break, to the last digit', a === b);
  const c = new Car(WORLD()); c.D = Damage.make('coupe'); c.D.hit(blow(45)); c.D.kerb(2, 14); drive(null, 8, { gas: .5 }, WORLD(), c); c.D.mend(); drive(null, .1, {}, WORLD(), c); const clean = c.wheels.every(w => !w.sag && !w.lag && !w.aim && !w.tilt && !w.out && w.hold === 1 && w.limp === 1); ok('mended, the drive has forgotten it', clean && !c.askew && !c.crab && !c.dead && c.vim === 1 && c.wind === 1 && c.press_ === 1);
}
{
  const flat = i => D => { D.whole = false; D.leak.air[i] = .9; }, go = f => { const D = Damage.make('coupe'), c = drive(D, 4, c => ({ gas: c.speed < 13 ? .5 : .12 })), x = c.p[0]; f(D); drive(null, 3, { gas: .2 }, WORLD(), c); return [c.p[0] - x, c]; };
  const [l, cl] = go(flat(0)), [r, cr] = go(flat(1)), [n] = go(() => { }); ok('a flat front tyre pulls to its own side, the same left and right, and can be held', l < -.6 && l > -4 && abs(l + r) < .1 && abs(n) < .02, `${l.toFixed(2)} ${r.toFixed(2)} m in 3 s`); ok('the wheel stands askew against it', cl.askew * 57.3 < -.4 && abs(cl.askew + cr.askew) < .002, `${(cl.askew * 57.3).toFixed(1)} deg`);
  ok('it stands lower on that corner', cl.wheels[0].sag > .04 && cl.wheels[0].sag < .07 && cl.wheels[1].sag < .001 && cl.roll > .02, `${(cl.wheels[0].sag * 1000).toFixed(0)} mm`);
  const [bent] = go(D => { D.whole = false; D.wheel[0].toe = -.1; }); ok('a bent front wheel makes it run to one side, slowly', abs(bent) > 1 && abs(bent) < 6, `${bent.toFixed(2)} m in 3 s`);
}
{ // the worst there is still gets home
  const D = Damage.make('coupe'); D.whole = false; for (const w of D.wheel) { w.air = 0; w.shred = 1; w.rim = 1; } D.wheel[0].toe = -.2; D.wheel[2].toe = -.2; D.wheel[0].back = .28; D.wheel[3].back = -.28; D.engine.dead = true; D.engine.power = 0; const c = drive(D, 20, hold), v = c.speed * MPH; ok('four bare rims, bent wheels, engine dead: it still limps on', v > 12 && v < 45, `${v.toFixed(0)} mph after 20 s`); ok('the engine is out, the electric motor drives', !c.run && c.dead);
  const c2 = drive(null, 3, { brake: 1 }, WORLD(), c); ok('and it can stop', c2.speed < .5); const z = c.p[2]; drive(null, 4, (c, t) => ({ brake: t < .3 ? 0 : 1 }), WORLD(), c); ok('and back out', c.p[2] > z + 1, `${(c.p[2] - z).toFixed(1)} m`);
  const E = Damage.make('coupe'); E.whole = false; E.engine.water = 0; let boil = 0; const h = drive(E, 240, (c, t) => { if (!boil && E.engine.heat >= .99) boil = t; return { gas: c.speed < 13 ? .5 : .15, steer: -c.yaw * 3 }; }); ok('without water it boils after one to four minutes in town', boil > 60 && boil < 240, `${boil.toFixed(0)} s`); void h;
}
{ // real collisions, through the car's own contacts
  const crash = (o, at, mph, sec = 6, inp = {}) => { const W = WORLD(o), D = Damage.make('coupe'), c = new Car(WORLD()); c.D = D; c.reset(...at); drive(null, .7, { brake: 1 }, WORLD(), c); c.w = W; W.me = c; c.close = null; c.p[0] = at[0]; c.p[2] = at[1]; const f = c.fwd, v = mph / MPH; c.v = [f[0] * v, 0, f[2] * v]; Damage.clear(); drive(null, sec, inp, W, c); return c; }, WALL = [[-60, 0, 60, 0, 0]];
  const w = crash({ seg: WALL }, [0, 3, 0], 30), d = deepest(w.D); ok('car.js into a wall at 30 mph: the whole nose, even', d > .33 && d < .5 && abs(w.D.wheel[0].back - w.D.wheel[1].back) < .02 && w.D.kind[0] === 1, d.toFixed(2)); const L = Damage.loose.filter(o => o.on); ok('what fell off lies still, on the road, on this side of the wall', L.length > 0 && L.every(o => o.rest && o.p[2] > 0 && o.p[1] > 0 && o.p[1] < .3), L.map(o => `${Damage.PARTS[o.part]} ${o.p.map(v => v.toFixed(1))}`).join('; '));
  { // the crushed nose ends up against the wall, the pole in its groove; the stop takes the time that folding takes
    const stop = o => { // into it at 30 mph: how long until it stands, and how far the outline then is from where the thing begins
      const W = WORLD(o), c = new Car(WORLD()); c.D = Damage.make('coupe'); c.reset(0, 3, 0); drive(null, .7, { brake: 1 }, WORLD(), c); c.w = W; W.me = c; c.close = null; c.p[2] = 3; c.v = [0, 0, -30 / MPH];
      let t0 = 0; for (let i = 0; i < 240; i++) { c.step({}, DT); if (!t0 && c.knock) t0 = i; if (t0 && c.v[2] >= 0) return [(i - t0) * DT * 1000, c.p[2] - .2585 - 2.28 + c.D.recess(0, -2.28, [0, 0])[1] - (o.post ? .15 : 0), c]; } return [999, 9, c];
    };
    const [ms, off] = stop({ seg: WALL }), P = { post: [[0, 0, .15, 2]] }, [ms2, off2, p] = stop(P);
    ok('from 30 mph into a wall it stops within 45 to 110 ms, its crushed nose at the wall', ms > 45 && ms < 110 && abs(off) < .19, `${ms.toFixed(0)} ms, ${(off * 100).toFixed(0)} cm off`);
    ok('into a pole within 70 to 160 ms, and the pole stands in its groove', ms2 > 70 && ms2 < 160 && abs(off2) < .19, `${ms2.toFixed(0)} ms, ${(off2 * 100).toFixed(0)} cm off, ${(p.D.recess(0, -2.28, [0, 0])[1] * 100).toFixed(0)} cm deep`);
    const b = drive(null, 5, { brake: 1 }, WORLD(P), p); ok('and it gets out of it again', b.p[2] > 4.5, b.p[2].toFixed(1));
  }
  const q = crash({ post: [[.7, 0, .15, 2]] }, [0, 3, 0], 15); ok('into a pole with the right corner', q.D.strain[13] > .9 && q.D.strain[12] < .3 && q.D.kind[0] === 2);
  const t = { type: 'sedan', x: 0, z: -4, yaw: 0, vx: 0, vz: 0 }, a = crash({ cars: [t] }, [0, 2.5, 0], 30); ok('into the back of a car at 30 mph: both are bent, neither as by a wall', deepest(a.D) > .1 && deepest(a.D) < .27 && deepest(t.dmg) > .1 && deepest(t.dmg) < .3 && t.dmg.part[1] > 0 && !t.dmg.part[0], `${deepest(a.D).toFixed(2)} and ${deepest(t.dmg).toFixed(2)} m`); ok('at the same height', abs(a.D.dents[1] - t.dmg.dents[1]) < .001);
  const k = { type: 'boxtruck', x: 0, z: -6, yaw: 0, vx: 0, vz: 0 }, b = crash({ cars: [k] }, [0, 2.5, 0], 30); ok('a truck hardly cares', deepest(k.dmg) < .05 && deepest(b.D) > .25, `${deepest(b.D).toFixed(2)} against ${deepest(k.dmg).toFixed(2)} m`);
  const s = crash({ seg: [[1.4, 60, 1.4, -200, 0]] }, [0, 10, -.05], 30, 4, { gas: .3, steer: -.1 }); let long = 0; for (let i = 0; i < 32; i++) long = max(long, abs(s.D.scrapes[i * 8 + 5] - s.D.scrapes[i * 8 + 2])); ok('along a wall: scraped, the mirror gone, no wheel broken, hardly bent', s.D.ns > 0 && s.D.part[11] === 3 && deepest(s.D) < .1 && s.D.wheel.every(w => w.air === 1), `scrapes up to ${long.toFixed(1)} m`);
}
{ // the blow itself: how long, how hard, and that nothing is lost between two bodies
  const go = (o, at, mph) => { // one crash step by step: speed, change of speed, time under more than 1.5 g, highest g, what the metal took
    const W = WORLD(o), c = new Car(WORLD()); c.D = Damage.make('coupe'); c.reset(...at); drive(null, .7, { brake: 1 }, WORLD(), c); c.w = W; W.me = c; c.close = null; c.p[0] = at[0]; c.p[2] = at[1]; const f = c.fwd, v = mph / MPH; c.v = [f[0] * v, 0, f[2] * v]; c.o = [0, 0, 0]; Damage.clear();
    const q = W.cars[0], m = q ? Damage.shape(q.type).m : 0, long = q ? .083 * (2 * Damage.shape(q.type).l) ** 2 + .3 : 0, sum = () => [M * c.v[0] + m * (q ? q.vx : 0), M * c.v[2] + m * (q ? q.vz : 0)], work = () => .5 * M * (c.v[0] ** 2 + c.v[2] ** 2) + 1200 * c.o[1] ** 2 + (q ? .5 * m * (q.vx ** 2 + q.vz ** 2 + long * (q.w || 0) ** 2) : 0);
    let t0 = -1, P0 = sum(), E0 = work(), v0 = c.v.slice(), end = 0, peak = 0, up = 0; const nose = () => Math.asin(c.fwd[1]) * 57.3; let low = 0;
    for (let i = 0; i < 240; i++) { const a = c.v[0], b = c.v[2]; if (t0 < 0) { P0 = sum(); E0 = work(); v0 = c.v.slice(); } c.save(); c.step({ gas: t0 < 0 ? .12 : 0 }, DT); if (t0 < 0 && c.knock) t0 = i; const g = hypot(c.v[0] - a, c.v[2] - b) / DT / 9.81; if (t0 >= 0) { peak = max(peak, g); low = min(low, nose()); up = max(up, nose()); if (g > 1.5) end = (i - t0 + 1) * DT; if ((i - t0) * DT > .2) break; } for (const s of W.cars) { s.x += s.vx * DT; s.z += s.vz * DT; s.yaw += (s.w || 0) * DT; } }
    const P1 = sum(); return { c, q, ms: end * 1000, peak, low, up, off: hypot(P1[0] - P0[0], P1[1] - P0[1]) / hypot(...P0), lost: E0 - work(), metal: c.D.eaten + c.D.sprung + (q && q.dmg ? q.dmg.eaten + q.dmg.sprung : 0), rec: c.knocks[0], v0: hypot(v0[0], v0[2]), back: c.v[2] };
  };
  const WALL = { seg: [[-60, 0, 60, 0, 0]] }, POLE = { post: [[0, 0, .15, 2]] }, CORNER = { post: [[.7, 0, .15, 2]] }, car = (type, x, z, o = {}) => ({ cars: [{ type, x, z, yaw: 0, vx: 0, vz: 0, ...o }] }), AT = [0, 4, 0];
  { const T = [15, 30, 45].flatMap(m => [WALL, POLE, CORNER].map(o => go(o, AT, m))), say = T.map(r => `${r.ms.toFixed(0)}/${r.peak.toFixed(0)}`).join(' '); ok('a hard stop takes 80 to 170 ms, not one step', T.every(r => r.ms > 80 && r.ms < 170), `ms/peak g ${say}`); ok('and nothing like a hammer: 30 mph into a wall peaks at 20 to 40 g, into a pole lower', T[3].peak > 20 && T[3].peak < 40 && T[4].peak < T[3].peak);
    ok('the record tells how long and how deep, within a fifth', T.every(r => abs(r.rec.pulse * 1000 - r.ms) < .2 * r.ms + 12 && r.rec.give > 0 && r.rec.energy > 0)); ok('the nose dives by 2 to 6 degrees at 30 mph', T[3].low < -2 && T[3].low > -6, T[3].low.toFixed(1)); }
  { const T = [[car('sedan', 0, -3), 30], [car('sedan', 0, -1, { yaw: PI / 2 }), 30], [car('boxtruck', 0, -4.2), 30], [car('van', 0, -3), 15], [car('sedan', 0, -10, { yaw: PI, vz: 13.4 }), 30], [car('oldhatch', .2, -3), 45], [car('sedan', .9, -3), 30], [car('bus', 0, -7), 20]].map(([o, m]) => go(o, AT, m)); T.forEach(r => { if (process.env.TELL) console.log(r.q.type, r); });
    const e = max(...T.filter(r => abs(r.q.x) < .5 || 1).map(r => r.off)), straight = T.filter((r, i) => i !== 6 && i !== 4); ok('two bodies: what one loses the other gets', straight.every(r => r.off < .05) && T[6].off < .12, T.map(r => (r.off * 100).toFixed(0) + ' %').join(' ')); void e; ok('and the energy that is gone is in the metal', T.every(r => abs(r.metal / r.lost - 1) < .25), T.map(r => (r.metal / r.lost).toFixed(2)).join(' '));
    ok('the other one is not off in one step either', T.every(r => r.ms > 55), T.map(r => r.ms.toFixed(0)).join(' ')); }
  { const r = m => { const g = go(WALL, AT, m); return g.back / g.v0; }, a = r(5), b = r(15), c = r(30), d = r(45); ok('it comes back by a fifth at 5 mph, by a seventh from 30 (passenger cars at 30 mph .139, spread .045: Monson and Germane, docs/damage.md)', a > .13 && a < .35 && b < a && c < b + .01 && c > .094 && c < .184 && d <= c + .02, [a, b, c, d].map(v => v.toFixed(2)).join(' ')); }
  { const side = go(car('boxtruck', 0, -1.2, { yaw: PI / 2 }), AT, 25), back = go(car('boxtruck', 0, -4.2), AT, 25), bus = go(car('bus', 0, -1.4, { yaw: PI / 2 }), AT, 25); ok('under the side of a lorry the nose goes in deeper than at its bumper, and the screen cracks; a bus has a side', deepest(side.c.D) > deepest(back.c.D) * 1.1 && side.c.D.glass[0] > .3 && back.c.D.glass[0] < .1 && deepest(bus.c.D) < deepest(side.c.D) * .85, [side, back, bus].map(r => deepest(r.c.D).toFixed(2)).join(' ')); }
  { const r = go(CORNER, AT, 30); let t = 0; for (let i = 0; i < 120; i++) { r.c.step({}, DT); t = r.c.yaw * 57.3; } ok('a post under the right corner stops it and turns it to the right', t < -10 && t > -120 && hypot(r.c.v[0], r.c.v[2]) < 4, `${t.toFixed(0)} deg, ${(hypot(r.c.v[0], r.c.v[2]) * MPH).toFixed(0)} mph left`); const w = go({ seg: [[0, 60, 0, -200, 0]] }, [-3, 10, -.262], 30); ok('along a wall at 15 degrees it slides on, with most of its speed', hypot(w.c.v[0], w.c.v[2]) > .75 * w.v0, `${(hypot(w.c.v[0], w.c.v[2]) / w.v0 * 100).toFixed(0)} %`); }
  { // what comes off lets go in the middle of the blow, not before it, and with the speed the car has then
    const W = WORLD(WALL), c = new Car(WORLD()); c.D = Damage.make('coupe'); c.reset(...AT); drive(null, .7, { brake: 1 }, WORLD(), c); c.w = W; W.me = c; c.close = null; c.v = [0, 0, -30 / MPH]; Damage.clear(); let t0 = 0, t1 = 0, v = 0; for (let i = 0; i < 200 && !t1; i++) { c.step({}, DT); if (!t0 && c.knock) t0 = i; if (t0 && Damage.loose.some(o => o.on)) { t1 = i; v = -c.v[2] * MPH; } } for (let i = 0; i < 60; i++) c.step({}, DT); const L = Damage.loose.filter(o => o.on).map(o => o.part); ok('each part falls off once', L.length && new Set(L).size === L.length, L.map(i => Damage.PARTS[i]).join(' ')); ok('parts let go half way into the fold', (t1 - t0) * DT > .01 && (t1 - t0) * DT < .08 && v > 5 && v < 28 && c.D.part[Damage.P.lampFL] === 3, `after ${((t1 - t0) / .12).toFixed(0)} ms, at ${v.toFixed(0)} mph`); }
}
{ // what lies on the road
  const W = WORLD({ seg: [[-50, -60, 50, -60, 0]] }), out = {}; for (const mph of [15, 30, 45]) { Damage.clear(); const D = Damage.make('coupe'); Object.assign(D.at, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: -mph / MPH, w: 0, set: true }); for (const i of [0, 10, 12, 16, 19]) D.strained(i, 1); for (let i = 0; i < 60 * 14; i++) Damage.move(1 / 60, W); const L = Damage.loose.filter(o => o.on); out[mph] = L.reduce((a, o) => a - o.p[2] - 1, 0) / L.length; if (!L.every(o => o.rest && abs(o.p[1]) < .5)) out.bad = 1; }
  ok('parts fly on 2 to 7 m from 15 mph, 9 to 20 from 30, 18 to 40 from 45, and come to rest', !out.bad && out[15] > 2 && out[15] < 7 && out[30] > 9 && out[30] < 20 && out[45] > 18 && out[45] < 40, JSON.stringify(out, (k, v) => typeof v === 'number' ? +v.toFixed(1) : v));
  Damage.clear(); let most = 0; for (let n = 0; n < 60; n++) { const D = Damage.make('sedan'); Object.assign(D.at, { x: n % 7, z: 0, vz: -20 * rnd(), vx: 5 * rnd(), set: true }); D.strained(n % 20, 1); Damage.move(1 / 60, W); most = max(most, Damage.loose.length); } ok('never more than 24', most <= 24, most); for (let i = 0; i < 60 * 30; i++) Damage.move(1 / 60, W);
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 6000; i++) Damage.move(1 / 60, W); const us = Number(process.hrtime.bigint() - t0) / 6e6; ok('24 of them at rest cost next to nothing', us < 60 && Damage.loose.every(o => o.rest && Number.isFinite(o.p[0])), `${us.toFixed(1)} us a picture`); ok('none behind the wall', Damage.loose.every(o => o.p[2] > -60.05));
  Damage.clear(); const D = Damage.make('coupe'); Object.assign(D.at, { x: -.8, z: -25, yaw: 0, vx: 0, vz: 0, set: true }); D.strained(16, 1); for (let i = 0; i < 300; i++) Damage.move(1 / 60, W); const o = Damage.loose.find(o => o.on), z = o.p[2]; const c = drive(Damage.make('coupe'), 7, { gas: .3 }, W); ok('a plate on the road is run over and kicked on', c.p[2] < z - 3 && abs(o.p[2] - z) > .05 && o.on, `moved ${(z - o.p[2]).toFixed(2)} m, the car is ${(z - c.p[2]).toFixed(0)} m on`);
}
{ // nothing torn stands in another vehicle: parts are pushed out of one that stands, and a door opens only as far as the car beside it lets it
  const other = { type: 'sedan', x: 0, z: 0, y: 0, yaw: .3, dmg: null }, W = WORLD(); W.others = (x, z, f) => f(0, 0, 1, 0, 0, other);
  const worst = () => { let deep = 0; for (const o of Damage.loose) if (o.on && o.p[1] > .25) deep = max(deep, Damage.within(other, o.p[0], o.p[2], [0, 0])); return deep; };
  Damage.clear(); for (const [i, x, z] of [[4, -.9, .2], [6, 1.6, -1], [0, .2, 1.6], [2, 0, 4.2]]) { const D = Damage.make('coupe'); Object.assign(D.at, { x, y: 0, z, yaw: 0, vx: 0, vz: 0, w: 0, set: true }); D.strained(i, 1); }
  for (let i = 0; i < 90; i++) Damage.move(1 / 60, W); const parts = Damage.loose.filter(o => o.on).length, deep = worst(); for (let i = 0; i < 1200; i++) Damage.move(1 / 60, W);
  ok('a part that falls into a standing car is outside of it a second and a half later, and comes to rest', parts === 4 && deep < .05 && worst() < .05 && Damage.loose.every(o => !o.on || o.rest), `${parts} parts, ${deep.toFixed(2)} m deep, then ${worst().toFixed(2)}`);
  const D = Damage.make('coupe'); Object.assign(D.at, { x: 2.3, y: 0, z: 0, yaw: 0, set: true }); other.yaw = 0; const near = Damage.room(D, -.79, -.62, 1.25, -1, 1.2), free = Damage.room(D, .79, -.62, 1.25, 1, 1.2);
  ok('a torn door rests against the car beside it', near > .1 && near < .6 && free === 1.2, `${near.toFixed(2)} rad there, ${free.toFixed(2)} on the free side`); Damage.clear();
}
console.log(bad ? `${bad} BAD` : 'all ok: the damage'); process.exit(bad ? 1 : 0);
