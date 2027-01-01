// How it feels to sit in the car and to look at it, held to what real cars and people do. Run: node tests/feel.js
const Car = require('../src/car.js'), Lurch = require('../src/lurch.js'), Road = require('../src/road.js');
const DT = 1 / 120, MPH = 2.237, DEG = 57.3, FLAT = { ground: () => 0, surf: () => 0 };
let bad = 0;
const check = (name, ok, value) => { console.log((ok ? 'ok   ' : 'FAIL ') + name.padEnd(74) + value); if (!ok) bad++; };
const hold = mph => c => Math.max(0, Math.min(1, .2 + (mph / MPH - c.speed) * .5));
const span = L => Math.max(...L) - Math.min(...L);

function rolling(mph, world = FLAT) { // a warm car that has been driving at this speed for a while
  const c = new Car(world);
  c.reset(20, 20, 0);
  c.run = 1;
  c.cold = 0;
  c.v = [0, 0, -mph / MPH];
  for (let i = 0; i < 240; i++) c.step({ steer: 0, gas: hold(mph)(c), brake: 0 }, DT);
  return c;
}

// A drive as main.js cuts it into pictures: frames(i) is the time between two of them. watch(car, chase, neck, t) once per picture
function drive(car, input, seconds, frames, watch) {
  const chase = new Lurch.Chase(), neck = new Lurch.Neck();
  let acc = 0, t = 0;
  chase.step(0, car, car.p[1], true);
  chase.turn(0, car.yaw, true);
  for (let i = 0; t < seconds; i++) {
    const dt = frames(i);
    t += dt;
    acc += dt;
    for (; acc >= DT - 1e-9; acc -= DT) car.step({ steer: 0, gas: 0, brake: 0, ...input(car, car.time0 = (car.time0 || 0) + DT) }, DT);
    chase.step(dt, car, car.p[1], false);
    chase.turn(dt, car.yaw, false);
    neck.step(dt, car, car.fwd[1], car.rot([1, 0, 0])[1]);
    watch(car, chase, neck, t);
  }
  return { chase, neck };
}
const at60 = () => 1 / 60;

{ // the page reads all scripts into one room: a name made twice stops the second script whole
  const fs = require('fs'), dir = __dirname + '/../src/', files = [...fs.readFileSync(dir + 'index.html', 'utf8').matchAll(/<script src="([\w]+\.js)"/g)].map(m => m[1]);
  let twice = '';
  try { new (require('vm').Script)(files.map(f => fs.readFileSync(dir + f, 'utf8')).join('\n;')); } catch (e) { twice = e.message; }
  check('no name is made twice by the scripts of the page', !twice, twice || files.length + ' scripts');
}
{ // dropped on its springs: how fast the body swings
  const c = rolling(0), Z = [];
  c.p[1] += .02;
  let was = 0;
  drive(c, () => ({ brake: 1 }), 2, () => DT, (c, _, __, t) => { const y = c.p[1] - c.ride; if (y * was < 0) Z.push(t); was = y; });
  const hz = 1 / (2 * (Z[2] - Z[1]));
  check('the body swings on its springs 1.3 to 2 times a second', hz > 1.3 && hz < 2, hz.toFixed(2) + ' Hz');
}
for (const [name, brake, most] of [['a light brake', .2, .20], ['a firm brake', .45, .40]]) {
  const c = rolling(30), A = [];
  let v = c.speed;
  drive(c, () => ({ brake }), 7, () => DT, c => { A.push([c.speed, (c.speed - v) / DT / 9.81]); v = c.speed; });
  const end = A.findIndex(a => a[0] < .05), last = Math.min(...A.slice(end - 8, end).map(a => a[1])), before = A[end - 36][1];
  check(name + ': the last tenths before standing still never bite harder', last > before - .03, `${before.toFixed(2)} g, then ${last.toFixed(2)} g`);
  check('  and the pull that lets go at the end is small', -last < most, (-last).toFixed(2) + ' g');
}
{
  const c = rolling(30), P = [], drawn = [], street = [];
  drive(c, (c, t) => ({ brake: t > 1.5 ? 1 : 0 }), 6, at60, (c, _, n) => { P.push(c.fwd[1] * DEG); street.push((c.fwd[1] + n.pitch) * DEG); });
  check('hard brake: the nose dives, 1.5 to 3 degrees', -Math.min(...P) > 1.5 && -Math.min(...P) < 3, (-Math.min(...P)).toFixed(2));
  check('  and comes up past the middle once, less than half of that', Math.max(...P) < -Math.min(...P) / 2, Math.max(...P).toFixed(2));
  check('  the eyes take out more than half of it', span(street) < span(P) * .5, `${span(P).toFixed(2)} and ${span(street).toFixed(2)} deg`);
}
{
  const c = rolling(35, { ...FLAT, road: Road }), car = [], cam = [], tremor = [];
  drive(c, c => ({ gas: hold(35)(c) }), 8, at60, (c, k) => { car.push(c.p[1] * 1000); cam.push(k.y * 1000); tremor.push(c.tremor * DEG); });
  const slow = L => L.map((v, i) => { const a = L.slice(Math.max(0, i - 24), i + 25); return v - a.reduce((p, q) => p + q, 0) / a.length; }); // the lie of the street taken off
  const rms = L => { const m = L.reduce((a, b) => a + b) / L.length; return Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / L.length); };
  check('worn road at 35 mph: the camera behind bobs less than the car', rms(slow(cam)) < rms(slow(car)) * .8, `${rms(slow(car)).toFixed(1)} and ${rms(slow(cam)).toFixed(1)} mm`);
  check('  and trembles by a twentieth of a degree or less', rms(tremor) < .05, rms(tremor).toFixed(3) + ' deg');
}
{ // streetcar rails: a round wheel bridges a groove of 42 mm (data/out_road_contact.md). The same street with and without them, far from the drive above
  delete require.cache[require.resolve('../src/road.js')]; // a second road, which the rails are laid into; Road stays without
  const railed = require('../src/road.js'), X = 300, Z = 100, sag = R => .021 ** 2 / (2 * R) * 1000;
  railed.rails([{ p: [[X, Z - 60], [X, Z + 63]] }]); // no joint between two pieces lies at Z
  let deep = 0, steel = 0;
  for (const reach of [.1, .15, .22]) for (let u = -1.2; u < 1.2; u += .01) { deep = Math.max(deep, (Road.h(X + u, Z, reach) - railed.h(X + u, Z, reach)) * 1000); if (railed.on === 5) steel++; }
  check('a wheel sinks into the groove of a rail no deeper than a round one can', deep > sag(.362) * .9 && deep < sag(.341) * 1.1, `${deep.toFixed(2)} mm of ${sag(.362).toFixed(2)} to ${sag(.341).toFixed(2)}`);
  check('  and the rail is still steel under the tread', steel > 30, steel + ' samples');
  const over = (road, mph, yaw, x) => { // the load of every wheel, step by step
    const c = new Car({ ...FLAT, road }), V = mph / MPH, L = [];
    c.reset(x + Math.sin(yaw) * 12, Z + Math.cos(yaw) * 12, yaw);
    c.v = [-Math.sin(yaw) * V, 0, -Math.cos(yaw) * V];
    for (let i = 0; i < 20 / V / DT; i++) { c.step({ steer: 0, gas: hold(mph)(c), brake: 0 }, DT); L.push(c.wheels.map(w => w.load / w.n0)); }
    return L;
  };
  for (const [name, yaw, x] of [['across', Math.PI / 2, X], ['along, left wheels on it', 0, X + .095]]) {
    let most = 0;
    for (const mph of [15, 25, 40, 60]) { const a = over(railed, mph, yaw, x), b = over(Road, mph, yaw, x); a.forEach((l, i) => l.forEach((v, k) => { most = Math.max(most, Math.abs(v - b[i][k])); })); }
    check(`  ${name}, 15 to 60 mph: no load changes by a tenth`, most > 0 && most < .1, (most * 100).toFixed(1) + ' %');
  }
}
{ // over the foot and the top of a hill of 6 percent at 25 mph
  const hill = (x, z) => .06 * Math.max(0, Math.min(40, -20 - z)), c = rolling(25, { ...FLAT, ground: hill }), off = [];
  c.p[2] = 20;
  drive(c, c => ({ gas: hold(25)(c) }), 8, at60, (c, k, _, t) => { if (t > 1) off.push(k.y - c.ride - hill(0, c.p[2])); });
  check('over a hill of 6 percent the camera keeps its height over the street', span(off) < .13, (span(off) * 100).toFixed(1) + ' cm');
}
for (const grade of [.08, .16]) { // up a hill, foot off everything, and no creeping back
  const c = new Car({ ...FLAT, ground: (x, z) => -z * grade });
  c.reset(0, 0, 0);
  c.run = 1;
  let roll = 0;
  drive(c, () => ({}), 4, () => DT, (c, _, __, t) => { if (t > 1) roll = Math.max(roll, Math.abs(c.speed)); });
  check(`standing on a hill of ${grade * 100} percent with no foot on anything`, roll < .01, (roll * 100).toFixed(2) + ' cm/s');
}
{ // the same ten seconds at 60, 30 and uneven pictures a second
  const wild = (c, t) => ({ gas: t < 3 ? .6 : 0, steer: t > 2 && t < 4 ? .4 : t > 5 && t < 6 ? -.5 : 0, brake: t > 7 ? .6 : 0 });
  const R = [at60, () => 1 / 30, i => [1 / 60, 1 / 60, .05, 1 / 60, 1 / 30][i % 5]].map(f => {
    const M = [];
    drive(rolling(20), wild, 10, f, (c, k, n, t) => { const s = Math.round(t * 10); if (Math.abs(t * 10 - s) < 1e-6) M[s] = [k.gap, k.y, k.side * .45, k.way[0] * 6, n.x, n.z, n.pitch * 6, n.roll * 6, k.lens / 10]; });
    return M;
  });
  let off = 0;
  for (const M of R.slice(1)) M.forEach((m, i) => { if (R[0][i]) m.forEach((v, j) => { off = Math.max(off, Math.abs(v - R[0][i][j])); }); });
  check('30, 60 and uneven pictures a second: the eye stands at the same place', off < .06, (off * 100).toFixed(1) + ' cm');
}
{
  const c = rolling(0), R = [];
  for (let i = 0; i < 120; i++) c.step({ steer: 0, gas: 0, brake: 0 }, DT);
  drive(c, () => ({}), 1, () => DT, c => R.push(Math.asin(c.rot([1, 0, 0])[1]) * DEG));
  check('idling: the body shivers, hardly to be seen', span(R) > .01 && span(R) < .06 && c.run === 1, span(R).toFixed(3) + ' deg');
  R.length = 0;
  drive(c, () => ({}), 9, () => DT, () => {});
  drive(c, () => ({}), 1, () => DT, c => R.push(Math.asin(c.rot([1, 0, 0])[1]) * DEG));
  check('  with the engine out it stands quite still', span(R) < .001 && c.run === 0, span(R).toFixed(4) + ' deg');
}
{ // the driver's head in a blow: sh = change of speed to the right and ahead, m/s, and of spin, rad/s, within .09 s
  const knock = (sh, fps, kind = Lurch.HEAD) => {
    const h = new Lurch(kind), car = { shove: [0, 0, 0], v: [0, 0, 0], scrape: 0 }, L = [], n = Math.round(.09 * fps);
    h.clear(car);
    for (let i = 0; i < fps * 2; i++) {
      if (i < n) for (let k = 0; k < 3; k++) car.shove[k] += sh[k] / n;
      h.step(1 / fps, car);
      L.push([i / fps, h.ahead, h.quake, h.turn, h.nod]);
    }
    return L;
  };
  const top = (L, k) => Math.max(...L.map(r => Math.abs(r[k]))), last = (L, k, e) => Math.max(...L.filter(r => Math.abs(r[k]) > e).map(r => r[0]));
  const wall = knock([0, -12, 0], 60), tap = knock([0, -1, 0], 60), back = knock([0, 6, 0], 60), corner = knock([2, -6, 2.5], 60);
  check('into a wall at 25 mph: the picture shivers by .8 to 1.6 degrees, for a moment', top(wall, 2) * DEG > .8 && top(wall, 2) * DEG < 1.6 && last(wall, 2, .003) < .4, `${(top(wall, 2) * DEG).toFixed(2)} deg, ${last(wall, 2, .003).toFixed(2)} s`);
  check('  a bump in parking does not make it shiver', top(tap, 2) === 0, (top(tap, 2) * DEG).toFixed(2) + ' deg');
  check('  the camera behind never shivers', top(knock([0, -12, 2], 60, Lurch.CHASE), 2) === 0, '');
  check('struck from behind: back into the seat, then forward nearly as far', Math.max(...back.map(r => r[1])) > -.7 * Math.min(...back.map(r => r[1])), `${(Math.min(...back.map(r => r[1])) * 100).toFixed(1)} and ${(Math.max(...back.map(r => r[1])) * 100).toFixed(1)} cm`);
  check('struck at a corner: the look stays behind the turn and is back within .5 s', top(corner, 3) * DEG > 2 && last(corner, 3, .01) < .5, `${(top(corner, 3) * DEG).toFixed(1)} deg, ${last(corner, 3, .01).toFixed(2)} s`);
  check('  all of it at 30 pictures a second as at 60', Math.abs(top(knock([0, -12, 0], 30), 1) / top(wall, 1) - 1) < .1 && Math.abs(top(knock([2, -6, 2.5], 30), 3) / top(corner, 3) - 1) < .1, '');
}
{ // full gas, held against published tests of the real car, from the first centimeter (data/out_drive.md, "What turns must be spun up too")
  const Car = require('../src/car.js'), dt = 1 / 120, M = 2.23694, go = (c, gas) => c.step({ steer: 0, gas, brake: 0 }, dt), mk = () => new Car({ ground: () => 0, surf: () => 0 }), T = [[60 / M, 2.5, 2.8, '60 mph'], [100 / 3.6, 2.8, 3, '100 km/h'], [100 / M, 6.1, 6.5, '100 mph'], [200 / 3.6, 9.6, 10.2, '200 km/h'], [150 / M, 14.5, 15.7, '150 mph'], [250 / 3.6, 16.8, 17.4, '250 km/h']], got = [];
  const c = mk(), z = c.p[2]; let t = 0, q = 0, qv = 0; while (t < 25 && got.length < T.length) { go(c, 1); const d = z - c.p[2]; if (d < .01) continue; t += dt; if (c.speed >= T[got.length][0]) got.push(t); if (!q && d >= 402.3) { q = t; qv = c.speed * M; } }
  check('full gas from a stand keeps to the road tests', got.length === T.length && T.every((w, i) => got[i] > w[1] && got[i] < w[2]) && q > 10.4 && q < 11 && qv > 127 && qv < 132, T.map((w, i) => `${w[3]} ${(got[i] || 0).toFixed(2)}`).join(', ') + ` s, quarter mile ${q.toFixed(2)} s at ${qv.toFixed(0)} mph`);
  const roll = (a, b) => { const c = mk(); for (let i = 0; i < 4800; i++) go(c, Math.max(0, Math.min(1, .12 + (a / M - c.speed) * .25))); let t = 0; while (c.speed * M < b && t < 9) { go(c, 1); t += dt; } return t; }, R = [roll(5, 60), roll(30, 50), roll(50, 70)];
  check('from a roll it waits for its gear first, but less than the real one (3.1, 2.0, 2.5 s)', R[0] > 2.65 && R[0] < 3.1 && R[1] > 1.3 && R[1] < 2 && R[2] > 1.9 && R[2] < 2.5, R.map(v => v.toFixed(2)).join(' '));
}
console.log(bad ? bad + ' FAILED' : 'all ok');
process.exitCode = bad ? 1 : 0;
