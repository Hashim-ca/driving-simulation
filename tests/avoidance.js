// node tests/avoidance.js. Bryant, clear.js seed 5, approach 200. See data/out_deflection.md.
const assert = require('node:assert/strict'), { world, Sim, City } = require('./crowd.js'), Car = require('../src/car.js'), { sin, cos, abs, max, hypot } = Math;
const dir = 5.585238472738874, v = 15.089025853502783, input = { steer: 0, gas: .3, hand: 0, brake: 0, drift: 0 };
function approach(city) {
  const car = new Car(city);
  car.reset(148.8967510419194, -255.0689606817525, dir - Math.PI);
  car.v = [sin(dir) * v, 0, cos(dir) * v];
  for (const w of car.wheels) w.spin = v / (w.r || .34);
  return car;
}
function drive(car, care) {
  car.care = care;
  for (let i = 0; i < 2; i++) { car.save(); car.step(input, 1 / 120); }
  const yaw = car.yaw;
  return { yaw, x: car.p[0] - sin(yaw) * car.aft, z: car.p[2] - cos(yaw) * car.aft, vx: car.v[0], vz: car.v[2], speed: car.speed, noise: Math.min(1, car.skid + .3), horn: 0 };
}
function gap(P, q) {
  const x = q.x - P.x, z = q.z - P.z, a = abs(x * sin(P.yaw) + z * cos(P.yaw)) - 2.28, b = abs(x * cos(P.yaw) - z * sin(P.yaw)) - .95;
  return (a > 0 && b > 0 ? hypot(a, b) : max(a, b)) - .28;
}
const car = approach(world), control = approach({ ...world, near(x, z, visit) {
  world.near(x, z, s => {
    if (s[0] === 131.66 && s[1] === -237.07 && s[2] === 131.68 && s[3] === -218.23) return;
    visit(s);
  });
} });
Sim.scenes.length = Sim.lines.length = 0;
const walker = { ...Sim.peds[0] };
const q = Object.assign(Sim.peds[33], { on: true, mode: 'loop', st: 'walk', L: Sim.loops[23], d: 161.41330319118293, dir: -1, off: 1.2,
  x: 132.09635102225903, z: -235.03950498002888, yaw: -3.141027138102754, spin: -.0007796254637649875, v: 1.3706136940702012, pace: 1.0956145266981863 });
Sim.peds.splice(0, Sim.peds.length, q);
let peak = 0, correction = 0, count = 0, closest = Infinity;
for (let f = 0; f <= 112; f++) {
  const P = drive(car, Sim.care), C = drive(control, Sim.care), { x, z } = q;
  // In the crowd the near pass prompted a glance, without a random sidestep.
  if (f === 50) { q.ease = 4.8; q.gaze = 2.57; q.follow = true; }
  q.leap = 0;
  Sim.pedStep(1 / 60, P, [1.251]);
  assert.ok(q.on && City.open(q.x, q.z), 'walker outside the building at ' + f);
  closest = Math.min(closest, gap(P, q));
  peak = max(peak, hypot(q.x - x, q.z - z) * 60);
  correction = max(correction, q.leap);
  if (q.leap > .09) count++;
  if (f < 88) assert.deepEqual(P, C);
  if (f === 85) assert.equal(car.knocks[0].what, 'kerb');
  if (f === 88) {
    assert.equal(car.knocks[1].what, 'wall');
    assert.ok(car.knocks[1].nx > .99 && P.vx - C.vx > 7, 'B104 deflects the car toward the bay');
  }
  if (f === 90) assert.ok(abs(P.vx + 2.274) < .01 && abs(P.vz - 9.229) < .01, 'matched velocity after contact');
}
assert.ok(closest >= 0, 'body clear throughout the deflection');
assert.ok(count <= 12 && correction <= .9578 && peak <= 62.54, 'no worse than the recorded separation');
console.log(`B104: minimum gap ${closest.toFixed(4)} m, ${count} frames over 9 cm, largest correction ${correction.toFixed(4)} m, peak ${peak.toFixed(2)} m/s`);

// Replay just the step into each closed cell. The car has already committed to this pose.
function landing(name, step, P, endX, endZ, limit) {
  const { x, z, yaw } = step;
  const person = { ...walker, ...step, who: step.i, on: true, mode: 'home', held: true, home: [x, z, yaw], wx: x, wz: z, kx: x, kz: z,
    act: 2, from: yaw, to: yaw, alarm: 1, px: step.ox + step.ux * step.far, pz: step.oz + step.uz * step.far };
  Sim.peds.splice(0, Sim.peds.length, person);
  assert.ok(City.open(x, z), name + ' starts outside');
  Sim.pedStep(1 / 60, P, [step.i === 3 ? 1.275 : 1.281]);
  assert.ok(person.on && gap(P, person) >= 0, name + ' emergency separation');
  const open = City.open(person.x, person.z);
  console.log(`${name}: ${person.leap.toFixed(4)} m correction, ${open ? 'open' : 'closed'} cell`);
  if (!open) assert.ok(hypot(person.x - endX, person.z - endZ) < .001, name + ' unrecognised wall entry');
  assert.ok(person.leap <= limit, name + ' larger correction');
  return open;
}
const swerve = landing('B308', { i: 3, x: 66.078400, z: -242.764373, yaw: 1.460547, at: .64, an: .3935, far: 1.9, rate: 1.6,
  ox: 67.292175, oz: -243.308453, ux: -.912517, uz: .409040, bar: .05 },
  { x: 64.176805, z: -244.488649, yaw: -2.160079, speed: 2.528110, vx: 1.713778, vz: 1.976264 }, 65.545942, -242.069760, .8353);
const chase = landing('B013', { i: 4, x: -290.097086, z: -217.444805, yaw: 2.351228, at: .65, an: .4195, far: 2.3, rate: 1,
  ox: -290.162715, oz: -219.026837, ux: .041448, uz: .999141 },
  { x: -288.108112, z: -215.908719, yaw: .593237, speed: 11.539436, vx: -6.002277, vz: -9.867756 }, -290.452265, -217.149438, .4311);
if (process.argv.includes('--strict')) assert.ok(!count && swerve && chase, 'large Bryant correction or closed landing cell');
