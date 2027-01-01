// Potholes: where they may lie, and what they do to the car. Run: node tests/potholes.js
// No parked car stands with a wheel in one, none lies on a crossing or a pavement, and at every speed of the town the car goes over them with a thump and nothing worse.
'use strict';
const Car = require('../src/car.js');
const { Ground, City, Sim, Road, d } = require('./world.js')();

const MPH = 2.237, STEP = 1 / 120;
let bad = 0;
const ok = (name, value, lo, hi, unit = '') => { const good = value >= lo && value <= hi; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}: ${(+value).toFixed(3)}${unit}  [${lo}..${hi}]`); };

const holes = Ground.holes;
ok('potholes in the map', holes.length, 15, 110); // all of them reported ones (tests/reports.js)

const parked = Sim.standing.filter(s => !Sim.blocks(s.x, s.z, s.yaw, s.type));
const inHole = parked.filter(car => holes.some(([x, z, r]) => {
  const dx = x - car.x, dz = z - car.z, s = Math.sin(car.yaw), c = Math.cos(car.yaw);
  return Math.abs(dx * c - dz * s) < Sim.halfW(car.type) + .08 + r && Math.abs(dx * s + dz * c) < Sim.TYPES[car.type] / 2 + .2 + r; // within the outline of the car, which may be a moped
}));
ok('parked cars over a pothole', inHole.length, 0, 0);

const toLine = (x, z, [x1, z1, x2, z2]) => { const ex = x2 - x1, ez = z2 - z1, t = Math.max(0, Math.min(1, ((x - x1) * ex + (z - z1) * ez) / (ex * ex + ez * ez))); return Math.hypot(x - x1 - ex * t, z - z1 - ez * t); };
ok('potholes on a crossing', holes.filter(([x, z, r]) => d.x.some(q => toLine(x, z, q.map(v => v / 100)) < 1.6 + r)).length, 0, 0);
ok('potholes on a pavement', holes.filter(([x, z]) => City.surf(x, z) !== 0).length, 0, 0);

// one wheel goes through the deepest one, on an otherwise flat street; the same street without holes to compare with
const deep = holes.reduce((a, b) => b[2] > a[2] ? b : a), here = { x: deep[0], z: deep[1] };
const HEADINGS = [0, Math.PI / 2];
const drive = (mph, yaw, road) => {
  const car = new Car({ ground: () => 0, surf: () => 0, road }), V = mph / MPH, side = -.80;
  const start = [here.x - side * Math.cos(yaw) + Math.sin(yaw) * V * .9, here.z + side * Math.sin(yaw) + Math.cos(yaw) * V * .9];
  car.reset(...start, yaw); car.v = [-Math.sin(yaw) * V, 0, -Math.cos(yaw) * V];
  const out = { up: 0, jolt: 0, turn: 0, seen: 0, off: 0, lean: 0 }; let was = 0;
  for (let i = 0; i < 1.9 / STEP; i++) {
    car.step({ steer: 0, brake: 0, gas: Math.max(0, Math.min(1, .12 + (V - car.speed) * .5)) }, STEP);
    if (i > 40) { out.up = Math.max(out.up, Math.abs(car.v[1] - was) / STEP / 9.81); out.jolt = Math.max(out.jolt, ...car.wheels.map(w => w.jolt)); out.lean = Math.max(out.lean, Math.abs(car.roll) + Math.abs(car.pitch)); }
    if (car.wheels.some(w => w.srf === 6)) out.seen++;
    was = car.v[1];
  }
  out.turn = Math.abs(Math.atan2(Math.sin(car.yaw - yaw), Math.cos(car.yaw - yaw))) * 57.3; out.off = Math.abs((car.p[0] - start[0]) * Math.cos(yaw) - (car.p[2] - start[1]) * Math.sin(yaw));
  return out;
};
for (const mph of [8, 15, 25, 40, 60]) for (const yaw of HEADINGS) {
  const a = drive(mph, yaw, Road), n = `${mph} mph, heading ${yaw ? 'west' : 'north'}`;
  console.log(`     ${n}: body ${a.up.toFixed(2)} g, jolt ${a.jolt.toFixed(2)}, lean ${a.lean.toFixed(2)} deg, ${a.seen} steps in the hole`);
  ok(`${n}: a wheel meets it`, a.seen, 1, 130); // steps of 1/120 s, front and rear wheel together
  ok('  the body moves', a.up, .05, 1.1, ' g');
  ok('  the car keeps its way', a.off, 0, .15, ' m');
  ok('  and its heading', a.turn, 0, 1, ' deg');
}
// straight over both tracks of 4th Street north of Townsend, on level ground: the rails are felt as steel, and no wheel hangs in the air over their grooves
for (const mph of [15, 25, 40, 60]) {
  const car = new Car({ ground: () => 0, surf: () => 0, road: Road }), V = mph / MPH; let least = 9, steel = 0;
  car.reset(-263.5, 46.3, Math.PI / 2); car.v = [-V, 0, 0];
  for (let i = 0; i < 28 / V / STEP; i++) { car.step({ steer: 0, brake: 0, gas: Math.max(0, Math.min(1, .12 + (V - car.speed) * .5)) }, STEP); if (i > 40) for (const w of car.wheels) { least = Math.min(least, w.load / w.n0); if (w.srf === 5) steel++; } }
  ok(`${mph} mph over the rails on 4th Street: the lightest wheel still carries`, least, .4, 1, ' of its share'); ok('  steps on steel', steel, 1, 200);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
