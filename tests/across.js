// Riders and cars that cross their lane: node tests/across.js [minutes] [seed]. SRC=folder takes another sim.js
// Every few seconds a battered car has to limp to the kerb beside bicycle lanes.
// No rider may ride into a car, be touched or be stranded. Ordinary arrivals and departures are in comings.js.
const { Sim, Broken, City } = require('./town.js')(process.env.SRC || undefined, 40, 0), { sin, cos, abs, min, max, hypot, floor } = Math, DT = 1 / 30, MIN = +process.argv[2] || 30;
let s = +process.argv[3] || 5; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647, top = Broken.top, forget = Broken.forget; Broken.top = D => D.lame ? 5 : top(D); Broken.forget = D => D.lame ? 0 : forget(D);
for (const q of Sim.standing) if (q.box) q.box.who = q; Sim.going.every = .03;
const box = q => ({ x: q.x, z: q.z, a: -sin(q.yaw), b: -cos(q.yaw), l: q.len / 2, w: Sim.halfW(q.type) }), deep = (A, B) => { const dx = B.x - A.x, dz = B.z - A.z; let m = 9; for (const [x, z] of [[A.a, A.b], [-A.b, A.a], [B.a, B.b], [-B.b, B.a]]) { const r = Q => Q.l * abs(Q.a * x + Q.b * z) + Q.w * abs(-Q.b * x + Q.a * z); m = min(m, r(A) + r(B) - abs(dx * x + dz * z)); if (m <= 0) return 0; } return m; };
const by = k => Sim.bikes.some(L => { k.at(k.len / 2, at); return L.near(at[0], at[1])[0] < 6; }), at = [0, 0, 0], K = Sim.links.filter(k => !k.rail && !k.bike && !k.bus && k.len > 90 && by(k)), P = { x: 0, z: 0, yaw: 0, speed: 0 }, seen = new Set(), stand = new Map(); let hits = 0, worst = 0, limps = 0, stuck = 0, t = 0, was = 0;
const driver = { ...Sim.cars.find(c => c.link && !c.bike && !c.home) }, rider = { ...Sim.cars.find(c => c.link && c.bike) };
const G = Sim.going; for (let g = 0; t < MIN * 60; g++) {
  const k = K[floor(rnd() * K.length)]; k.at(k.len * .5, at); P.x = at[0] - 9 * cos(at[2]); P.z = at[1] + 9 * sin(at[2]); P.yaw = at[2]; Sim.placeAll(P); stand.clear();
  for (let i = 0; i < 90 / DT; i++, t += DT) {
    if (i % 240 === 0) { const L = Sim.cars.filter(c => c.link && !c.bike && c.link.L && c.link.L.right && c.v > 3 && !c.dmg && !c.pk && !c.pick && c.len < 6 && by(c.link)); const c = L[floor(rnd() * L.length)]; if (c) { c.dmg = { lame: 1 }; limps++; } }
    Sim.step(DT, P); if (i % 3) continue;
    for (const b of Sim.cars) { if (!b.bike || !b.link) continue; const v = b.v < .1 ? (stand.get(b) || 0) + DT * 3 : 0; if (v > 75 && !(stand.get(b) > 75)) { stuck++; } stand.set(b, v); for (const c of Sim.cars) { if (c.bike || !c.link || !(c.pk || c.pick || c.bad) || abs(c.x - b.x) + abs(c.z - b.z) > 14) continue; const e = deep(box(c), box(b)); if (e > .06) { const id = Sim.cars.indexOf(c) + '/' + Sim.cars.indexOf(b) + '/' + floor(t / 15); if (!seen.has(id)) { seen.add(id); hits++; if (hits < 5) console.log(`   ${e.toFixed(2)} m ${c.type} ${c.pk ? c.pk.kind : c.pick ? 'to the kerb' : 'stands'} v ${c.v.toFixed(1)} | ${b.type} v ${b.v.toFixed(1)} at ${b.x.toFixed(0)},${b.z.toFixed(0)}`); } worst = max(worst, e); } } }
  }
}
console.log(`${(t / 60).toFixed(0)} minutes: ${limps} limped to the kerb, ${G.in} parked, ${G.out} pulled out; riders in a car ${hits} times, ${worst.toFixed(2)} m at worst; standing longer than 75 s ${stuck}`);
const LIMIT = MIN / 5; /* before riders looked out for them it was one every minute or two */ console.log(hits > LIMIT ? 'FAIL riders in cars ' + hits : 'ok   riders and cars across their lane'); process.exitCode = hits > LIMIT ? 1 : 0;

function enter(base, link, s, type, v) {
  const [x, z, yaw] = link.at(s);
  const c = { ...base, x, z, yaw, type, len: Sim.TYPES[type], s, v, link, L: link.L, goal: -1, mv: link.mv.find(m => m.turn === 'S'), think: 60, T: 1.2, wits: .4, f: 1, born: 1 };
  link.cars.push(c); Sim.cars.push(c); return c;
}

// Recreate two queues from seed 5 after the random drives, on their actual links.
// King has space farther along, across the cycle track. On Townsend the track
// bends in at the sedan's nose, though the middle of the car looks clear.
function kerb(st, x, z, start, type, bike) {
  const assert = require('node:assert/strict');
  Sim.cars.length = 0;
  for (const k of Sim.links) k.cars.length = 0;
  for (const j of Sim.J) j.act.length = 0;
  const lane = b => Sim.links.find(k => k.st === st && k.L.sg === '+x' && (b ? k.bike : k.L.right && !k.bike && !k.rail) && k.L.within(x, z, 5, k.a, k.b));
  const k = lane(false), path = lane(true), at = path.L.near(x, z, path.a, path.b)[1] - path.a;
  const c = enter(driver, k, start, type, 5);
  // On King two cars need the kerb before either has arrived.
  const next = st === 'King' && enter(driver, k, start - 18, 'cross', 5);
  if (next) next.dmg = { lame: 1 };
  const b = enter(rider, path, max(4, at - 52), bike, 4);
  c.dmg = { lame: 1 }; b.top = 4.8;
  const [px, pz, h] = k.at(start + 8), P = { x: px - 10 * cos(h), z: pz + 10 * sin(h), yaw: h, speed: 0 };
  // Brannan, from the same stress run. The driver has slowed to a crawl before
  // crossing the track and the rider is just coming level. Replay from there.
  const passing = st === 'Brannan';
  if (passing) {
    Sim.t = 389.7; c.v = .27; c.T = 1.55;
    c.pick = { k, s: 223.47, off: 4.38, I: 9, t: -1, limp: 1, step: 0, plan: 1 };
    b.s = 207.09; [b.x, b.z, b.yaw] = path.at(b.s); b.top = b.v = 4.88; b.T = 1.25;
  }
  for (let i = 0; i < (passing ? 12 : 17) / DT; i++) {
    Sim.step(DT, P);
    assert.ok(c.link === k && b.link === path && !b.pass && abs(b.off) < .05, st + ' keeps both on their routes');
    assert.equal(deep(box(c), box(b)), 0, st + ' no contact during the manoeuvre');
    if (next) {
      if (!i) assert.ok(c.pick && next.pick && abs(c.pick.s - next.pick.s) > (c.len + next.len) / 2, 'the two drivers choose separate spaces');
      assert.equal(deep(box(next), box(b)), 0, 'the second driver also waits for the rider');
    }
    if (passing && i === 36) assert.ok(c.s < start + .15 && b.v > 4, 'driver waits while the rider rolls by');
  }
  assert.ok(b.s > at + 10, st + ' the rider rolls through');
  if (st !== 'Townsend') assert.ok(c.bad && c.pick?.limp && c.pick.t >= 0 && c.sig === 3, st + ' still crosses to a clear stop with hazards');
  if (c.bad) {
    for (let i = -4; i <= 4; i++) {
      const d = c.len * i / 8;
      assert.ok(!path.L.within(c.x - d * sin(c.yaw), c.z - d * cos(c.yaw), Sim.halfW(type) + .52), st + ' leaves room for a cargo bike');
    }
    assert.ok(b.s > path.L.near(c.x, c.z, path.a, path.b)[1] - path.a + 3, st + ' the rider clears the stopped car');
  } else assert.ok(c.s > start + 50, st + ' the car seeks another gap');
  console.log('ok  ', st, bike, 'rode', (b.s - at).toFixed(1), 'm past the conflict');
}
kerb('King', 871.04, -118.50, 100.79, 'oldsedan', 'scooter_r');
kerb('Townsend', -81.02, 140.53, 22.866, 'sedan', 'cargobike');
kerb('Brannan', -48, -57, 211.47, 'oldsuv', 'cyclist');

// At 2nd and Brannan, the sedan and through rider are stopped together.
// Reverse their update order too. It should not decide who gets the green.
function turnAcross(hz, riderFirst, blocked = false) {
  const assert = require('node:assert/strict');
  Sim.cars.length = 0;
  for (const k of Sim.links) k.cars.length = 0;
  for (const j of Sim.J) { j.act.length = 0; for (const m of j.mv) m.cars.length = 0; }
  const turn = Sim.J.flatMap(j => j.mv).find(m => m.from.st === '2nd' && m.from.L.sg === '-z' && m.to.st === 'Brannan' && m.turn === 'R' && !m.bike);
  const straight = turn.j.mv.find(n => n.from.st === '2nd' && n.from.L.sg === '-z' && n.bike && n.turn === 'S');
  const j = turn.j, ax = turn.ax;
  Sim.t = 0;
  while (Sim.t < 70 && (Sim.light(j.s, ax) !== 'r' || !Sim.walkLeft(j.s, ax))) Sim.t++;
  assert.ok(Sim.t < 70 && straight.clr[turn.i] >= 0, 'both stop before the same conflict');
  const c = enter(driver, turn.from, turn.from.len - Sim.TYPES.sedan / 2 - .9, 'sedan', 0);
  const b = enter(rider, straight.from, straight.from.len - Sim.TYPES.cargobike / 2 - .9, 'cargobike', 0);
  c.mv = turn; b.top = 4.8;
  if (riderFirst) Sim.cars.reverse();
  if (blocked) enter(rider, straight.to, 2, 'cyclist', 0).wait = 20;
  const P = { x: j.x + 37, z: j.z - 31, yaw: 0, speed: 0 };
  let green = 0;
  for (let i = 0; i < 20 * hz; i++) {
    Sim.step(1 / hz, P);
    if (Sim.light(j.s, ax) !== 'g') continue;
    green++;
    if (blocked && c.go) { assert.ok(green <= hz + 2 && !b.go, 'a blocked bike lane does not hold the turn'); return; }
    if (!blocked && green === 1) assert.ok(b.go && !c.go, 'through rider gets the first green ahead of the right turn');
    assert.equal(deep(box(c), box(b)), 0, 'no overlap crossing the bike lane');
    if (!blocked && b.link === straight.to && c.link === turn.to) return;
  }
  assert.fail('the crossing clears on this green');
}
for (const hz of [30, 60]) { turnAcross(hz, false); turnAcross(hz, true); turnAcross(hz, false, true); }
console.log('ok   right turn yields to a rider starting on green');
