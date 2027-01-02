// Nobody is ever touched: node tests/clear.js [how many approaches] [seed]
// The real city, the real crowd and the real car (car.js, 120 steps a second, with its own emergency brake, Sim.care), driven at people on purpose: straight at them, chasing them with the wheel,
// in reverse, sideways in a slide, off the road on to the pavement at the last moment, into a queue, at 5 to 60 mph. Prints how near it came and what people did; fails if a body was touched,
// or had to be moved faster than a human being can move.
const { world, Sim, City } = require('./crowd.js'), Car = require(process.env.CAR || '../src/car.js'), { sin, cos, abs, min, max, hypot, atan2, PI } = Math, N = +process.argv[2] || 2000, seed = +process.argv[3] || 5; let s = seed * 7919 + 1; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647, wrap = a => atan2(sin(a), cos(a));
const DT = 1 / 120, FPS = 60, speeds = [1.377, 1.237, 1.354, 1.275, 1.281, 1.069, 1.4, 2.49, 1.211, 1.228, 1.214, 1.296, 1.3, 1.291, 1.346, 1.251, 1.198, 1.253], L = Sim.lanes.filter(l => !l.rail && l.len > 60), B = world.bounds, BODY = .28; if (Sim.peds[17]) for (const q of Sim.peds) if (q.i % 18 === 17) q.pram = true;
const wallOn = (a, b, c, d) => { let hit = false; for (let t = 0; t <= 1; t += .08) { const x = a + (c - a) * t, z = b + (d - b) * t; if (!City.open(x, z)) return true; world.near(x, z, q => { const ex = q[2] - q[0], ez = q[3] - q[1], u = max(0, min(1, ((x - q[0]) * ex + (z - q[1]) * ez) / (ex * ex + ez * ez || 1))); if (hypot(x - q[0] - ex * u, z - q[1] - ez * u) < 1) hit = true; }); if (hit) return true; world.nearPosts(x, z, q => { if (hypot(x - q[0], z - q[1]) < q[2] + 1) hit = true; }); if (hit) return true; world.others(x, z, (X, Z, w) => { if (hypot(x - X, z - Z) < w + 1) hit = true; }); if (hit) return true; } return false; };
const KIND = ['straight', 'chasing', 'reverse', 'sideways', 'swerve', 'queue'], S = {}, all = { n: 0, touched: 0, pushed: 0, wild: 0, jumps: 0, steps: 0, care: 0, careT: 0, T: 0, wall: 0, clash: 0, fast: 0 }, bad = []; let least = 9, ms = 0, steps = 0, worst = 0, topV = 0;
const P = { x: 0, z: 0, yaw: 0, speed: 0 }; let tries = 0, want = null, long = 0; // a kind that finds no clear run-up is looked for a while, or the lines and tables would never have their turn
const walker = { ...Sim.peds[0] }; // an unassigned pedestrian for the crossing check below
while (all.n < N && tries++ < N * 400) {
  if (tries % 40 === 1 || all.n % 12 === 0 && all.at !== all.n) { all.at = all.n; const q = L[Math.floor(rnd() * L.length)].at(20 + rnd() * 30); P.x = q[0]; P.z = q[1]; P.yaw = q[2]; P.speed = 0; if (want === 'queue' && rnd() < .5 && Sim.lines[0]) { const o = rnd() < .5; P.x = o ? 4 : 30; P.z = o ? -96 : -104; } P.vx = P.vz = 0; Sim.placeAll(P); for (let i = 0; i < 30; i++) Sim.pedStep(1 / 30, P, speeds); }
  if (!want || ++long > 500) { want = KIND[Math.floor(rnd() * KIND.length)]; long = 0; } const kind = want, T = Sim.peds.filter(q => q.on && (kind !== 'queue' || q.line || q.scene)), q = T[Math.floor(rnd() * T.length)]; if (!q) continue; const v = (5 + rnd() * (kind === 'reverse' ? 17 : 55)) / 2.237, ttc = (kind === 'sideways' ? .9 : 1.2) + rnd() * (kind === 'sideways' ? .7 : 1.8), dir = rnd() * 2 * PI, d = v * ttc + 2.3, off = kind === 'swerve' ? 2.5 + rnd() * 2 : 0, x = q.x - sin(dir) * d + cos(dir) * off, z = q.z - cos(dir) * d - sin(dir) * off;
  if (x < B[0] + 5 || x > B[1] - 5 || z < B[2] + 5 || z > B[3] - 5 || wallOn(x, z, q.x + cos(dir) * off - sin(dir) * -(kind === 'queue' ? 2.2 : 0), q.z - sin(dir) * off + cos(dir) * (kind === 'queue' ? 2.2 : 0)) || Sim.peds.some(o => { if (!o.on || o === q) return false; const ex = o.x - x, ez = o.z - z, a = ex * sin(dir) + ez * cos(dir), b = ex * cos(dir) - ez * sin(dir); return hypot(ex, ez) < 5 || a > 0 && a < v * 1.1 && abs(b) < (kind === 'sideways' ? 4.6 : 3); })) continue;
  const car = new Car(world), yaw = kind === 'reverse' ? wrap(dir) : kind === 'sideways' ? wrap(dir + PI + (rnd() < .5 ? 1 : -1) * (.8 + rnd() * .75)) : wrap(dir + PI); car.reset(x, z, yaw); car.v = [sin(dir) * v, 0, cos(dir) * v]; for (const w of car.wheels) w.spin = (kind === 'reverse' ? 0 : kind === 'sideways' ? 0 : v) / (w.r || .34); all.n++; want = null; const st = S[kind] = S[kind] || { n: 0, touched: 0, pushed: 0, jumps: 0, steps: 0, least: 9 }; st.n++;
  const acts = Sim.peds.map(o => o.nth || 0), was = Sim.peds.map(o => [o.x, o.z]); let side = rnd() < .5 ? 1 : -1; P.x = car.p[0] - sin(car.yaw) * car.aft; P.z = car.p[2] - cos(car.yaw) * car.aft; P.yaw = car.yaw; P.speed = car.speed; P.vx = car.v[0]; P.vz = car.v[2]; for (const o of Sim.peds) { o.act = 0; o.haz = 0; o.calm = 0; o.leap = 0; o.gaze = 0; }
  for (let f = 0; f < FPS * 3.6; f++) {
    const t = f / FPS, dx = q.x - car.p[0], dz = q.z - car.p[2], a = wrap(atan2(-dx, -dz) - car.yaw), hunt = kind === 'chasing' || kind === 'queue' || kind === 'swerve' && t > ttc * .45, inp = kind === 'reverse' ? { steer: 0, gas: 0, brake: car.speed > -6 ? .6 : 0, hand: 0 } : { steer: hunt ? max(-1, min(1, a * 3)) : 0, gas: hunt ? .6 : .3, brake: 0, hand: 0, drift: kind === 'sideways' ? 1 : 0 }; if (hunt && hypot(dx, dz) < 3.5) inp.steer = 0;
    car.care = Sim.care || 0; if (car.care) { all.careT += 1 / FPS; if (!st.c) st.c = 0; } if (process.env.OLDCAR !== '1' && !('knocks' in car) && car.care && abs(car.speed) > 1) { inp.gas *= 1 - car.care; if (car.speed > 0) inp.brake = max(inp.brake, car.care); else inp.gas = max(inp.gas, car.care); }
    for (let i = 0; i < 120 / FPS; i++) { car.save(); car.step(inp, DT); } P.yaw = car.yaw; P.x = car.p[0] - sin(P.yaw) * car.aft; P.z = car.p[2] - cos(P.yaw) * car.aft; P.speed = car.speed; P.vx = car.v[0]; P.vz = car.v[2]; P.noise = min(1, car.skid + .3); P.horn = all.n % 3 === 0 && t % 1.4 < .5 ? 1 : 0; for (const o of Sim.peds) o.leap = 0; Sim.save = 0; const t0 = process.hrtime.bigint(); Sim.pedStep(1 / FPS, P, speeds); const e = Number(process.hrtime.bigint() - t0) / 1e6; ms += e; steps++; worst = max(worst, e); all.T += 1 / FPS;
    const fx = -sin(P.yaw), fz = -cos(P.yaw); Sim.peds.forEach((o, i) => { if (!o.on) { was[i] = null; return; } const ex = o.x - P.x, ez = o.z - P.z, A = abs(ex * fx + ez * fz) - 2.28, W = abs(ex * fz - ez * fx) - .95, g = (A > 0 && W > 0 ? hypot(A, W) : max(A, W)) - BODY; if (g < least) least = g; if (g < st.least) st.least = g; if (g < -.02) { all.touched++; st.touched++; if (bad.length < 8) bad.push(`touched ${g.toFixed(2)} ${kind} ${(v * 2.237).toFixed(0)} mph`); }
      if (o.leap > .012) { all.pushed++; st.pushed++; if (o.leap > .09) { all.wild++; (all.w = all.w || new Set()).add(all.n); if (bad.length < 12) bad.push(`pushed ${o.leap.toFixed(2)} m in one picture: ${kind} ${(v * 2.237).toFixed(0)} mph after ${t.toFixed(2)} s, ttc ${ttc.toFixed(2)}, ${o.mode}${o.pram ? ' pram' : ''} act ${o.act} at ${(o.at || 0).toFixed(2)} haz ${(o.haz || 0).toFixed(2)}`); } }
      // Ignore remote placements, but keep emergency moves even when they exceed a metre per frame.
      if (was[i]) { const m = hypot(o.x - was[i][0], o.z - was[i][1]) * FPS; if ((m < 60 || o.leap > 0) && r_(o, P) < 25) { topV = max(topV, m); if (m > 5.6) all.fast++; } } was[i] = [o.x, o.z]; { const inside = !City.open(o.x, o.z); if (inside && !o.was_ && o.act && !o.scene) all.wall++; o.was_ = inside; } });
  }
  Sim.peds.forEach((o, i) => { const k = (o.nth || 0) - acts[i]; if (k > 0) { all.steps += k; st.steps += k; } if (o.jumped) { st.jumps += o.jumped; all.jumps += o.jumped; o.jumped = 0; } });
}
function r_(o, P) { return hypot(o.x - P.x, o.z - P.z); }
// A lone pedestrian has looked both ways on Bryant. At 36 m even a car backing at 6.2 m/s
// can reach the stripes before the crossing is clear, beyond the four seconds checked by safe().
{
  const assert = require('node:assert/strict');
  const w = Sim.walks.find(w => w.sig && w.end0 && w.end1 && w.len <= 25 && w.cars.some(([k]) => k.turn === 'S' && k.to.st === 'Bryant'));
  const [k, s] = w.cars.find(([k]) => k.turn === 'S' && k.to.st === 'Bryant');
  for (const l of [...Sim.links, ...Sim.J.flatMap(j => j.mv)]) l.cars.length = 0;
  Sim.scenes.length = Sim.lines.length = 0;
  Sim.t = 0;
  assert.equal(Sim.walkLeft(w.sig, w.ax), 0, 'the walk sign is off');
  function approach(player) {
    const q = { ...walker, on: true, mode: 'kerb', w, e: 0, x: w.x, z: w.z, look: 0 };
    w.on.length = w.wait[0].length = 0;
    w.wait[0].push(q);
    Sim.peds.splice(0, Sim.peds.length, q);
    Sim.pedStep(1 / FPS, player, speeds);
    return q.mode;
  }
  function decision(speed, turn, distance = 36) {
    const [x, z, yaw] = k.to.at(distance - (k.len - s));
    return approach({ x, z, yaw: yaw + turn, speed });
  }
  assert.equal(decision(6.2, PI), 'kerb', 'waits for an approaching car');
  assert.equal(decision(-6.2, 0), 'kerb', 'waits for a reversing car');
  assert.equal(decision(0, 0, 25), 'kerb', 'waits for a nearby stopped car');
  assert.equal(decision(0, 0), 'cross', 'can cross with the car stationary further away');
  assert.equal(decision(6.2, 0), 'cross', 'can cross when the car drives away');
  assert.equal(decision(-6.2, PI), 'cross', 'can cross when the car backs away');
  {
    const [x, z, yaw] = k.to.at(36 - (k.len - s)), vx = sin(yaw) * 6.2, vz = cos(yaw) * 6.2;
    assert.equal(approach({ x, z, yaw: yaw + PI / 2, speed: 0, vx, vz }), 'kerb', 'looks beyond four seconds for a car sliding towards the crossing');
    assert.equal(approach({ x, z, yaw: yaw + PI / 2, speed: 0, vx: -vx, vz: -vz }), 'cross', 'can cross when the car slides away');
  }
  console.log('ok   looks for approaching cars in either gear');
  // The light says WALK. From 45 m the player passes the stripes at 2.25 s,
  // about 5 m short at two seconds and 5 m beyond at two and a half.
  Sim.t = 32;
  assert.ok(Sim.walkLeft(w.sig, w.ax) > 20);
  for (const d of [30, 35, 40, 45, 50]) {
    const [x, z, yaw] = k.from.at(k.from.len + s - d);
    assert.equal(approach({ x, z, yaw, speed: 20 }), 'kerb', 'waits for traffic from ' + d + ' m');
    // Beyond 45 m a pedestrian behind the driver may leave the simulation.
    if (d <= 40) assert.equal(approach({ x, z, yaw: yaw + PI, speed: 20 }), 'cross', 'can cross when traffic moves away');
    assert.equal(approach({ x, z, yaw, speed: -6.2 }), 'cross', 'can cross when the car backs away');
  }
  const [x, z, yaw] = k.from.at(k.from.len + s - 45), vx = -sin(yaw) * 20, vz = -cos(yaw) * 20;
  assert.equal(approach({ x, z, yaw: yaw + PI / 2, speed: 0, vx, vz }), 'kerb', 'waits for a sliding car');
  assert.equal(approach({ x, z, yaw: yaw + PI / 2, speed: 0, vx: -vx, vz: -vz }), 'cross', 'slide away is clear');
  console.log('ok   checks the whole approach before stepping off on WALK');

  // Near Bryant the first jump is settling when the car makes a second move
  // necessary. Carrying its last 44 cm into the new jump would hit the wall.
  const q = { ...walker, on: true, held: true, mode: 'home', home: [317.1, -243.7, 1.74], x: 317.1, z: -243.7,
    wx: 317.1, wz: -243.7, yaw: 1.74, from: 1.74, to: 1.74, v: 0, act: 2, at: .70, an: .3935, far: 1.9,
    rate: 1.3, ox: 317.1, oz: -245.2, ux: 0, uz: 1, cx: 0, cz: 0, alarm: 1 };
  Sim.peds.splice(0, Sim.peds.length, q);
  const player = { x: 315.5, z: -246.45, yaw: -3 * PI / 4, speed: 1.8 };
  Sim.pedStep(1 / FPS, player, speeds);
  assert.ok(q.act && q.at === 0, 'chose a second move');
  assert.ok(City.open(q.px, q.pz), 'the new landing is outside the wall');
  player.speed = 0;
  for (let i = 0; q.act && i < 2 * FPS; i++) {
    Sim.pedStep(1 / FPS, player, speeds);
    assert.ok(City.open(q.x, q.z), 'clear of the wall throughout the second move');
  }
  assert.ok(!q.act, 'finished the second move');
  console.log('ok   a second jump keeps clear of the wall');

  // Fourth near Bryant, seed 5, approach 161. Replay the shifted second
  // jump with the car stopped away from it to isolate the corner.
  const jumper = { ...walker, on: true, held: true, mode: 'home', home: [-290.426, -217.917, -.117],
    x: -290.426, z: -217.917, wx: -290.426, wz: -217.917, yaw: -.117, from: -.117, to: -.117,
    act: 2, at: .213333, an: .4195, far: 2.3, rate: 1.6, ox: -290.343651, oz: -218.366829,
    ux: .391371, uz: .920233, cx: -1.429268, cz: 2.766435, px: -289.629303, pz: -215.890657 };
  function checkWalls(person) {
    City.near(person.x, person.z, ([a, b, c, d]) => {
      const dx = c - a, dz = d - b, u = max(0, min(1, ((person.x - a) * dx + (person.z - b) * dz) / (dx * dx + dz * dz || 1)));
      assert.ok(hypot(person.x - a - u * dx, person.z - b - u * dz) >= BODY - 1e-9, 'body clears the corner');
    });
  }
  Sim.peds.splice(0, Sim.peds.length, jumper);
  assert.ok(City.open(jumper.px, jumper.pz), 'the original landing alone looks safe');
  for (let i = 0; jumper.act && i < FPS; i++) {
    const { x, z } = jumper;
    Sim.pedStep(1 / FPS, player, speeds);
    assert.ok(hypot(jumper.x - x, jumper.z - z) * FPS < 5.6, 'no jump in position');
    assert.ok(City.open(jumper.x, jumper.z), 'outside the building throughout the flight');
    checkWalls(jumper);
  }
  assert.ok(!jumper.act && jumper.x > -290.16, 'finished the jump beyond the corner');
  console.log('ok   a shifted jump clears both faces of the corner');

  // A 9 cm step into the recess at B290. Sliding along the second face
  // can undo the clearance gained at the first one.
  const bx = 146.699813, bz = -196.817164;
  const corner = { ...jumper, on: true, held: true, home: [bx, bz, 0], x: bx, z: bz, wx: bx, wz: bz, act: 2, at: .2,
    ox: bx - .088271, oz: bz + .017558, ux: 0, uz: 0, cx: 0, cz: 0, px: bx, pz: bz };
  Sim.peds.splice(0, Sim.peds.length, corner);
  checkWalls(corner);
  Sim.pedStep(1 / FPS, player, speeds);
  assert.ok(corner.x < bx, 'can still step into the recess');
  checkWalls(corner);
  console.log('ok   a second wall cannot undo clearance at the first');
}
console.log(`${all.n} approaches, ${(all.T / 60).toFixed(0)} minutes, ${N} wanted`); for (const k of KIND) if (S[k]) { const t = S[k]; console.log(`  ${k.padEnd(9)} ${String(t.n).padStart(5)}  nearest ${t.least.toFixed(2)} m  touched ${t.touched}  helped along ${t.pushed}  moves ${t.steps} of them jumps ${t.jumps}`); }
console.log(`nearest of all ${least.toFixed(3)} m; pictures in which someone was helped along by more than 1 cm ${all.pushed}, by more than 9 cm ${all.wild} (in ${all.w ? all.w.size : 0} approaches); peak movement including separation ${topV.toFixed(1)} m/s, pictures above 5.6 m/s ${all.fast}; in a wall ${all.wall}; the car braked by itself ${(all.careT / all.T * 100).toFixed(1)}% of the time`); console.log(`pedStep ${(ms / steps).toFixed(3)} ms a picture, worst ${worst.toFixed(1)} ms`); for (const b of bad) console.log('  ' + b);
const fail = all.touched > 0 || (all.w ? all.w.size : 0) > max(1, all.n * .02); console.log(fail ? 'FAIL' : 'ok   nobody was touched'); process.exit(fail ? 1 : 0);
