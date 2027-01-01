// A van at a full kerb on Bryant. On the same stretch of real road, try both a free lane and a car in the blind spot.
// node tests/delivery.js
'use strict';
const assert = require('node:assert/strict');
const { Sim, parked } = require('./town.js')(undefined, 34, 0);
const P = { x: -258, z: -248, yaw: -Math.PI / 2, speed: 0, horn: 0 };
const count = Sim.cars.length;
for (const car of parked) if (car.box) car.box.who = car; // what main.js does before placeAll
const reserved = Sim.cars.filter(c => c.bike || c.type === 'bus' || c.type === 'lrv').map(c => [c, c.type, c.link]);
for (const x of [-258, 15, -230, 40]) {
  P.x = x; Sim.placeAll(P);
  if (Sim.cars.some(c => c.link && c.pick?.delivery)) break;
}
const courier = Sim.cars.find(c => c.link && c.pick?.delivery);
assert.ok(courier, 'a van was dispatched to an occupied kerb on Bryant');
assert.equal(Sim.cars.length, count, 'uses the ordinary traffic pool');
for (const [c, type, link] of reserved) assert.ok(c.type === type && c.link === link, 'keeps riders and transit on their own routes');
const dispatched = courier.link, stop = courier.pick;
const [x, z] = dispatched.at(stop.s);
assert.ok(dispatched.L.right && !dispatched.bus && !dispatched.halt && !dispatched.bike && !dispatched.rail && dispatched.len - stop.s >= 38);
assert.ok(parked.some(c => Math.hypot(x - c.x, z - c.z) < 6), 'a car already occupies the kerb');
for (let s = -3; s <= 3; s++) {
  const [x, z] = dispatched.at(stop.s + s);
  assert.ok(!Sim.bikes.some(B => B.within(x, z, 2.25)), 'bike lane stays clear along the whole van');
}
assert.ok(!dispatched.xw?.some(w => Math.abs(w.s - stop.s) < 10), 'off the crossing');
console.log('ok   dispatch on', dispatched.st, 'at', x.toFixed(1), z.toFixed(1));

// The dispatch can be in a right-turn-only lane. Recreate it on Bryant between 4th and 3rd,
// with two through lanes and a driver going straight, independent of the courier's destination.
const through = lane => lane.mv.find(m => m.turn === 'S');
const k = Sim.links.find(l => l.st === 'Bryant' && l.L.right && !l.bike && l.len > 200 && through(l));
const plan = { ...stop, k }, left = k.side.find(q => !q.right && !q.k.bus && !q.ends).k;
assert.ok(through(k) && through(left), 'the van and the passing lane both lead straight on');
function enter(lane, s, v, type, pick = null) {
  const [x, z, yaw] = lane.at(s);
  const c = { ...courier, x, z, yaw, type, len: Sim.TYPES[type], link: lane, L: lane.L, goal: -1, mv: through(lane), s, v, pick, think: 0, wits: .4, f: 1, born: 1 };
  lane.cars.push(c); Sim.cars.push(c);
  return c;
}
function reset() {
  Sim.cars.length = Sim.peds.length = 0;
  for (const l of Sim.links) l.cars.length = 0;
  for (const j of Sim.J) j.act.length = 0;
  [P.x, P.z, P.yaw] = k.at(5); P.horn = 0;
}
function run(hz, occupied, call = false) {
  reset();
  const at = 147, p = { ...plan, s: at, by: Sim.t + 28 };
  const van = enter(k, at - 40, 8, 'van', p), rear = enter(k, at - 102, 10, 'sedan');
  if (occupied) enter(left, rear.s, 10, 'cross').think = 60;
  let lamps = false, braking = false, departure = false, signal = false, pass = false, queue = false, resumed = false;
  let start = -1, end = -1, gap = Infinity;
  for (let i = 0; i < 41 * hz; i++) {
    if (call && p.t >= 4 && !P.horn) { [P.x, P.z, P.yaw] = k.at(van.s - 15); P.horn = 1; }
    const lane = rear.link, x = rear.x;
    Sim.step(1 / hz, P);
    if (lane === k && rear.link === left) assert.ok(Math.abs(rear.x - x - rear.v / hz) < .05, 'keeps moving as the lane change starts on Bryant');
    if (van.pick === p) {
      if (van.sig === 3 && van.v > 3) lamps = true;
      if (van.a < -.5) braking = true;
      if (p.t >= 0 && start < 0) start = i;
      if (p.t > .2) {
        assert.ok(van.v < .03 && Math.abs(van.s - at) < 1.2, 'van holds its position');
        if (van.sig === 2) departure = true;
        if (rear.link === k && rear.v < .1 && van.s - rear.s < 12) queue = true;
      }
      if (rear.sig === 2 && rear.link === k) signal = true;
      if (rear.link === left && rear.x > van.x + van.len) pass = true;
    } else if (end < 0) end = i;
    // The passing driver may merge back ahead of the van. Check both axes, even during the lane change.
    if (van.link === k && (rear.link === k || rear.link === left)) {
      const a = Math.abs(Math.sin(rear.yaw)), b = Math.abs(Math.cos(rear.yaw)), w = Sim.halfW(rear.type);
      const along = Math.abs(van.x - rear.x) - van.len / 2 - rear.len / 2 * a - w * b;
      const across = Math.abs(van.z - rear.z) - Sim.halfW(van.type) - rear.len / 2 * b - w * a;
      gap = Math.min(gap, Math.max(along, across));
    }
    if (end >= 0 && van.v > 2 && (!occupied || rear.v > 2 && rear.s > at - 5)) { resumed = true; break; }
  }
  assert.ok(lamps && braking && departure && start > 0 && end > start && resumed && gap > .5, 'signals, stops, leaves no jam or contact');
  assert.ok(occupied ? queue && !pass : signal && pass && !queue, occupied ? 'waits when blocked' : 'signals before merging and overtakes in a clear lane');
  const hold = (end - start) / hz;
  console.log('ok  ', hz, 'Hz', occupied ? 'queued and restarted' : 'merged and passed', 'van stopped', hold.toFixed(2), 's', call ? 'after horn' : '');
  return hold;
}
const free = run(30, false), blocked = run(60, true);
assert.ok(Math.abs(free - blocked) < .05, 'stop duration independent of frame rate');
assert.ok(run(30, true, true) < blocked - 2, 'the driver responds to the horn');

// A person comes around the front while a driver is passing in the next lane. Compare to a clear path and a walk parallel to the kerb.
function passWith(hz, kind) {
  reset();
  const van = enter(k, 147, 0, 'van', { ...plan, s: 147, t: 2, end: 16 });
  const passing = enter(left, 107, 11, 'sedan');
  passing.nosy = 6.6; passing.think = 60;
  let person;
  if (kind === 'ride') {
    // An unexpected crossing outside a bike lane. The real vehicle step drives the rider on a test path.
    const L = new Sim.Path([[van.x + 5, van.z + 24], [van.x + 5, van.z - 30]]);
    const lane = { L, len: L.len, at: (s, out) => L.at(s, out), cap: [4, 4], mv: [], bike: true, cars: [] };
    person = enter(lane, 5, 4, 'cyclist');
    person.bike = 1;
  } else {
    person = { x: van.x + 4.6, z: van.z + .95, v: 1.5, yaw: 0, on: kind !== 'empty' };
    Sim.peds.push(person);
  }
  let nearest = Infinity, past = false, beside = 100, slowest = 100;
  for (let i = 0; i < 12 * hz; i++) {
    const t = i / hz;
    if (kind === 'cross') { person.v = t < 2.4 ? 0 : 1.5; person.z = van.z + .95 - person.v * Math.max(0, t - 2.4); }
    if (kind === 'walk') { person.yaw = van.yaw; person.x += person.v / hz; }
    Sim.step(1 / hz, P);
    const gap = person.x - passing.x - passing.len / 2;
    if (Math.abs(person.z - passing.z) < Sim.halfW(passing.type) + (person.bike ? person.len / 2 : .3) && gap > -passing.len) nearest = Math.min(nearest, gap);
    if (Math.abs(passing.x - van.x) < 3) beside = Math.min(beside, passing.v);
    slowest = Math.min(slowest, passing.v);
    if (passing.x > van.x + 9) { past = true; break; }
  }
  assert.ok(past, 'continues when clear');
  if (kind === 'cross' || kind === 'ride') assert.ok(Number.isFinite(nearest) && nearest > .3 && slowest < 5, 'slows and gives room to a person emerging from the blind spot');
  else assert.ok(beside < 8 && slowest > 5, 'eases off without stopping needlessly');
  console.log('ok  ', hz, 'Hz', kind, 'slowest', slowest.toFixed(2), 'm/s', Number.isFinite(nearest) ? 'clearance ' + nearest.toFixed(2) + ' m' : '');
}
passWith(30, 'empty');
passWith(30, 'walk');
for (const rate of [20, 30, 60, 120]) {
  passWith(rate, 'cross');
  passWith(rate, 'ride');
}

// The signal can change while someone is still in front of the van. They stop there longer than the normal lookout.
reset();
const leaving = enter(k, 147, 0, 'van', { ...plan, s: 147, t: 15.8, end: 16 });
const walker = { x: leaving.x + 4.1, z: leaving.z, yaw: 0, v: 0, on: true };
Sim.peds.push(walker);
for (let i = 0; i < 300; i++) {
  if (i >= 120) { walker.v = 1.5; walker.z -= walker.v / 30; }
  Sim.step(1 / 30, P);
  if (i === 15) assert.equal(leaving.pick, null, 'finished the stop');
  if (Math.abs(leaving.z - walker.z) < 1.4) assert.equal(leaving.s, 147, 'waits while the person is still in front');
}
assert.ok(leaving.s > 151 && leaving.v > 2, 'pulls away after the person clears the lane');
console.log('ok   departure yields until clear');

// Repositioning the player normally repopulates the road ahead from unseen traffic.
// Even a sparse traffic pool must not steal cars with a passenger, delivery, crash or parking manoeuvre in progress.
reset();
const moving = enter(k, 157, 1, 'sedan'); moving.pk = { kind: 'out' };
const cab = enter(k, 129, 6, 'robotaxi', { k, s: 170, t: -1, off: 0 });
const parcel = enter(k, 90, 5, 'van', { ...plan, s: 140 });
const wreck = enter(k, 60, 0, 'cross'); wreck.bad = 1;
const before = Sim.cars.map(c => [c, c.n, c.type, c.pick, c.pk]);
for (const x of [15, 40, 75]) {
  P.x = x; Sim.placeAll(P);
}
for (const [c, n, type, task, parking] of before) {
  assert.ok(c.n === n && c.type === type && c.link === k && c.pick === task && c.pk === parking, 'keeps busy vehicles assigned to their existing tasks');
}
console.log('ok   no active taxi, parking, delivery or disabled vehicle recycled');

// Follow the same van through a cruise, a delivery and a restart. Only the following driver reacts to the wet road.
function follow(wet) {
  reset(); Sim.wet = wet;
  const p = { ...plan, s: 174, by: Sim.t + 28, end: 9 };
  const van = enter(k, 80, 9, 'van', p), rear = enter(k, 61, 9, 'sedan');
  van.top = 9; van.think = rear.think = 60;
  rear.T = 1.25; rear.s0 = 2.4;
  const path = [];
  let cruise, stopped, least = Infinity, resumed = false;
  for (let i = 0; i < 35 * 30; i++) {
    Sim.step(1 / 30, P);
    const gap = van.s - rear.s - (van.len + rear.len) / 2;
    least = Math.min(least, gap);
    if (i < 600) path.push(van.s);
    if (i === 150) cruise = gap;
    if (van.pick && p.t > 4 && !rear.v) stopped = gap;
    if (!van.pick && rear.s > p.s && rear.v > 2) { resumed = true; break; }
  }
  assert.ok(least > 1 && stopped > 2 && resumed, 'stops safely and starts again');
  return { path, cruise, stopped };
}
assert.equal(Sim.wet, false, 'dry by default');
const dry = follow(false), wet = follow(true);
Sim.wet = false;
assert.deepEqual(wet.path, dry.path, 'identical lead vehicle motion');
assert.ok(wet.cruise > dry.cruise + 1, 'more space while moving after rain');
assert.ok(Math.abs(wet.stopped - dry.stopped) < .1, 'same standing gap');
console.log('ok   following gap (m) dry, after rain, stopped', ...[dry.cruise, wet.cruise, wet.stopped].map(x => x.toFixed(2)));

// The next lane is empty, but the two step vans ahead have started braking for the courier.
// At the end of the signal about 12 m of the original lane remain for a 30 m lane change.
function shortQueue(hz) {
  reset();
  const stopX = k.at(190)[0];
  const van = enter(k, 190, 0, 'van', { ...plan, s: 190, t: 1, end: 16 });
  const front = enter(k, 179, 2, 'stepvan'), lead = enter(k, 162, 6, 'stepvan'), rear = enter(k, 138, 10, 'cross');
  for (const c of [front, lead, rear]) { c.a = 0; c.s0 = 2.1; c.T = 1.25; c.think = 60; }
  rear.lc = { on: 0, t: 1.4, to: left, right: false, d: 30, s: 0, off: 0, from: null, back: 0, k: null };
  let signalled = false, stopped = false, resumed = false;
  for (let i = 0; i < 35 * hz; i++) {
    Sim.step(1 / hz, P);
    if (van.pick) {
      if (rear.sig === 2) signalled = true;
      assert.ok(rear.link === k, 'cancels the merge before clipping the braking queue');
      assert.ok(lead.s - rear.s > (lead.len + rear.len) / 2 + 1, 'keeps clear of the last step van');
      if (!rear.lc && rear.v < .1 && lead.v < .1) stopped = true;
    } else if (rear.x > stopX && rear.v > 2) { resumed = true; break; }
  }
  assert.ok(signalled && stopped && resumed, 'signals, waits and clears the delivery stop');
  console.log('ok  ', hz, 'Hz short gap behind a delivery queue');
}
shortQueue(30);
shortQueue(60);

// A player sliding out of the lane on the left has no forward speed. Assume
// 6 m/s sideways and 5.5 m/s² of deceleration, stopping in the sedan's lane.
function slideIn(hz) {
  reset();
  const rear = enter(k, 75, 10, 'sedan'), [x, z, yaw] = k.at(89);
  rear.think = 60; rear.a = 0; rear.T = 1.2;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let least = Infinity;
  for (let i = 0; i < 2.5 * hz; i++) {
    const t = Math.min(i / hz, 6 / 5.5), side = -3.5 + t * (6 - 2.75 * t), v = 6 - 5.5 * t;
    Sim.step(1 / hz, { x: x + rx * side, z: z + rz * side, yaw, speed: 0, vx: rx * v, vz: rz * v });
    least = Math.min(least, 89 - rear.s - 2.28 - rear.len / 2);
  }
  assert.ok(least > .5 && rear.v < .1, 'brakes before the sliding car reaches the lane');
  console.log('ok  ', hz, 'Hz cross-lane slide, gap', least.toFixed(2), 'm');
}
slideIn(30);
slideIn(60);

// A sedan waiting on red at 2nd and Bryant must see the same crossing traffic
// whether the approaching player is driving, reversing or sliding sideways.
{
  const turn = Sim.J.flatMap(j => j.mv).find(m => m.from.st === '2nd' && m.to.st === 'Bryant' && m.turn === 'R' && !m.nor && !m.bike);
  const straight = turn.j.mv.find(m => m.to === turn.to && m.turn === 'S' && m.ax !== turn.ax);
  const [x, z, yaw] = straight.from.at(straight.from.len - 10);
  function accepts(player) {
    reset();
    Sim.t = 0; while (Sim.t < 70 && Sim.light(turn.j.s, straight.ax) !== 'g') Sim.t++;
    assert.equal(Sim.light(turn.j.s, turn.ax), 'r');
    const c = enter(turn.from, turn.from.len - 3.2, 0, 'sedan');
    c.mv = turn; c.held = 2; c.go = c.red = false; c.wait = c.dwell = 0;
    Sim.step(1 / 60, { x, z, ...player });
    return c.go;
  }
  assert.equal(accepts({ yaw, speed: 10 }), false);
  assert.equal(accepts({ yaw: yaw + Math.PI, speed: -10 }), false);
  assert.equal(accepts({ yaw: yaw + Math.PI / 2, speed: 0, vx: -10 * Math.sin(yaw), vz: -10 * Math.cos(yaw) }), false);
  assert.equal(accepts({ yaw, speed: 0 }), true);
  console.log('ok   right turn on red waits for a sliding car');
}

// Four cars are stopped on Bryant at the red light. A crossover signals left
// while the step van in front brakes for the queue. The other lane is empty.
function signalQueue(hz, queued) {
  reset();
  const cross = through(k).ax === 'x' ? 'z' : 'x';
  Sim.t = 0;
  while (Sim.t < 70 && (Sim.light(k.j.s, cross) !== 'g' || Sim.walkLeft(k.j.s, cross) < 10)) Sim.t++;
  assert.equal(Sim.light(k.j.s, through(k).ax), 'r');
  const stop = k.len - 3.5;
  if (queued) for (const d of [0, 8, 16, 24]) enter(k, stop - d, 0, 'sedan');
  enter(k, stop - 33, queued ? 2 : 10, 'sedan');
  const lead = enter(k, stop - 50, queued ? 6 : 10, 'stepvan'), rear = enter(k, stop - 70, 10, 'cross');
  for (const c of Sim.cars) { c.a = 0; c.T = 1.25; c.s0 = 2.1; c.think = 60; }
  rear.lc = { on: 0, t: 1.4, to: left, right: false, d: 30, s: 0, off: 0, from: null, back: 0, k: null };
  for (let i = 0; i < 6 * hz; i++) {
    Sim.step(1 / hz, P);
    if (queued) {
      assert.ok(rear.link === k, 'cancels a lane change through a braking queue');
      assert.ok(lead.s - rear.s > (lead.len + rear.len) / 2 + 1, 'stays clear of the step van');
    }
  }
  if (!queued) assert.ok(rear.link === left, 'can still merge when the same gap is moving');
}
for (const hz of [30, 60]) { signalQueue(hz, true); signalQueue(hz, false); }
console.log('ok   leaves room to change lanes alongside a queue at red');

// Both directions on 2nd have green. A sedan turning left onto Brannan
// must give the player driving straight the same priority as other traffic.
{
  const turn = Sim.J.flatMap(j => j.mv).find(m => m.turn === 'L' && !m.bike && m.from.st === '2nd' && m.to.st === 'Brannan' && Math.cos(m.at(0)[2]) > .8);
  const straight = turn.j.mv.find(n => n.turn === 'S' && n.ax === turn.ax && !n.bike && !n.rail && n.clr[turn.i] >= 0 && Math.cos(n.at(0)[2]) < -.8);
  function approach(hz, speed, rolling = false) {
    reset();
    Sim.t = 0;
    while (Sim.t < 70 && (Sim.light(turn.j.s, turn.ax) !== 'g' || Sim.walkLeft(turn.j.s, turn.ax) < 24)) Sim.t++;
    assert.equal(Sim.light(turn.j.s, straight.ax), 'g');
    const c = enter(turn.from, turn.from.len - (rolling ? 11 : 3.2), rolling ? 6 : 0, 'sedan');
    c.mv = turn; c.go = c.red = false; c.wait = c.dwell = c.a = 0; c.look = 1; c.think = 60;
    for (let i = 0; i < 20 * hz && c.link !== turn.to; i++) {
      const s = speed * i / hz - (rolling ? 64 : 28), [x, z, yaw] = straight.from.L.at(straight.from.b + s);
      Sim.step(1 / hz, { x, z, yaw, speed });
      if (speed <= 0) { assert.ok(c.go, 'no delay for a stopped or receding car'); return; }
      if (s < straight.clr[turn.i] + 2.28) assert.ok(!c.go && c.link === turn.from, 'waits for oncoming traffic to clear the turn');
    }
    assert.ok(c.link === turn.to, 'completes the turn on the same green');
  }
  approach(30, 8); approach(60, 8); approach(30, 11, true); approach(60, 0); approach(60, -8);
  console.log('ok   left turn on green yields to the player');
}
