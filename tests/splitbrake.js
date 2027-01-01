// Full braking with the wheels of one side on something slippery: steel, paint, water. What was read and measured: data/out_splitbrake.md.   node tests/splitbrake.js
const assert = require('node:assert/strict'), Car = require('../src/car.js'), dt = 1 / 120, MPH = 2.237;
const DRY = {}, WET = { wet: 1 }, PAINT = { paint: 1 }, STEEL = { on: 5 }, WETPAINT = { wet: 1, paint: 1 }, WETSTEEL = { wet: 1, on: 5 };

// The ground changes along x = 0, under the middle of the car. drive: a plain driver who holds the heading and the line, from a quarter of a second on
function stop({ left, right, real = 1, mph = 40, drive = false, care = 0, brake = 1, patches = true }) {
  const at = x => x < 0 ? left : right, road = { p: [0, 0, 0], y: [0], on: 0, paint: 0, feel() { const s = at(this.p[0]); this.on = s.on || 0; this.paint = s.paint || 0; } };
  const car = new Car({ ground: () => 0, surf: () => 0, road, wet: patches ? x => at(x).wet || 0 : null });
  car.real = real; car.reset(0, 0, 0);
  for (let i = 0; i < 120; i++) car.step({ steer: 0, gas: 0, brake: 1 }, dt);
  car.v = [0, 0, -mph / MPH]; car.care = care; for (const w of car.wheels) w.l = 0;
  const z = car.p[2]; let yaw = 0, rate = 0, drift = 0;
  for (let i = 0; i < 2400; i++) {
    const steer = drive && i > 30 ? Math.max(-1, Math.min(1, car.p[0] * .5 - car.yaw * 6 - car.o[1] * .8)) : 0;
    car.step({ steer, gas: 0, brake }, dt);
    yaw = Math.max(yaw, Math.abs(car.yaw) * 57.3); rate = Math.max(rate, Math.abs(car.o[1]) * 57.3); drift = Math.max(drift, Math.abs(car.p[0]));
    if (Math.hypot(car.v[0], car.v[2]) < .1) return { length: z - car.p[2], x: car.p[0], yaw, rate, drift, end: [...car.p, ...car.v, ...car.o, ...car.q].join() };
  }
  throw new Error('the car did not stop');
}
const show = (name, s) => console.log('ok  ', name.padEnd(44), `${s.length.toFixed(2)} m, yaw ${s.yaw.toFixed(1)} deg, ${s.rate.toFixed(1)} deg/s, aside ${s.drift.toFixed(2)} m`);

// Hands off. Before the rear axle heeded steel and paint: 6.3, 3.4, 10.5 and 3.7 degrees
for (const [name, left, right, real, yaw, drift] of [['plain, steel', DRY, STEEL, 1, 4.6, 1.75], ['plain, paint', DRY, PAINT, 1, 2.8, .75], ['plain, wet steel on a wet road', WET, WETSTEEL, 1, 5, 3.5], ['normal, steel', DRY, STEEL, 0, 3.2, .85]]) {
  const a = stop({ left, right, real, mph: 60 }), b = stop({ left: right, right: left, real, mph: 60 });
  assert.ok(a.yaw < yaw && a.drift < drift, `${name}: ${a.yaw} deg, ${a.drift} m`);
  assert.ok(a.x < 0 && b.x > 0 && Math.abs(a.x + b.x) < .05, `${name}: pulls to the side with grip, both ways alike`);
  show(`60 mph, hands off, ${name}`, a);
}

// No grip is added and none thrown away: a stop on two surfaces lies between the stops on either, and a driver holds it straight
for (const mph of [25, 40, 60]) for (const [name, left, right, real] of [['steel', DRY, STEEL, 1], ['paint', DRY, PAINT, 1], ['wet paint', WET, WETPAINT, 1], ['wet steel', WET, WETSTEEL, 1], ['steel, normal', DRY, STEEL, 0]]) {
  const s = stop({ left, right, real, mph, drive: true }), good = stop({ left, right: left, real, mph }), bad = stop({ left: right, right, real, mph });
  assert.ok(good.length < s.length && s.length < bad.length, `${name} at ${mph}: ${good.length} < ${s.length} < ${bad.length}`);
  assert.ok(s.drift < .25 && s.yaw < 1.5, `${name} at ${mph}: held straight`);
  if (mph === 40) show(`40 mph, driver, ${name}`, s);
}

// A road without a map of water (the dry game) is the same road
assert.deepEqual(stop({ left: DRY, right: STEEL, patches: false }), stop({ left: DRY, right: STEEL }));

// Nothing turns the car on even ground, and a foot too light for the ABS is left alone
for (const real of [0, 1]) {
  for (const even of [DRY, PAINT, STEEL, WET, WETSTEEL]) assert.ok(stop({ left: even, right: even, real }).yaw < .1, 'even ground does not turn the car');
  assert.equal(stop({ left: DRY, right: PAINT, real: 0 }).end, stop({ left: DRY, right: DRY, real: 0 }).end, 'paint is asphalt in the normal handling');
}
assert.ok(stop({ left: DRY, right: STEEL, brake: .3 }).yaw < .25, 'no pull below the ABS');
for (const [left, right] of [[DRY, STEEL], [WET, WETSTEEL]]) for (const real of [0, 1]) {
  const s = { left, right, real, mph: 60 };
  assert.equal(stop(s).end, stop(s).end, 'the same to the last bit');
  assert.equal(stop({ ...s, care: 1 }).end, stop({ left: {}, right: right.on ? { on: 5 } : {}, real, mph: 60, care: 1 }).end, 'the stop for a person ignores water here as before');
}
console.log('split braking ok');
