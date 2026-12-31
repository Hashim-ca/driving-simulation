// Traffic flashers on the dash camera and in the mirrors. Run with node tests/indicators.js.
'use strict';
const assert = require('node:assert/strict'), vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../src/main.js'), 'utf8');
// Read the rendering functions before the page boots, as in driver.js.
const { trafficBlink, vehicle, blink } = new Function(source.replace(/^\{$/m, '{ return { trafficBlink, vehicle, blink };'))();
const make = x => Object.seal({ type: 'van', x, z: -25, sig: 2, n: 1, alarm: 0, blinkTrip: -1, blinkSide: 0, blinkAt: 0, blinkHz: 0 });
for (const hz of [20, 30, 60, 120]) {
  const a = make(7), b = make(15), start = 43.1;
  let rises = 0, previous = false, apart = 0;
  for (let frame = 0; frame < 12 * hz; frame++) {
    const t = start + frame / hz, on = trafficBlink(a, t);
    assert.equal(trafficBlink(a, t), on, 'the same frame in another mirror');
    if (!frame) assert.ok(on && trafficBlink(b, t), 'both first flashes are on');
    if (on && !previous) rises++;
    if (on !== trafficBlink(b, t)) apart++;
    previous = on;
    a.x += 7 / hz;
  }
  assert.ok(rises >= 17 && rises <= 19, 'steady rate even as the car moves');
  assert.ok(apart > hz, 'two cars that signalled together drift apart');
}
const s = make(4);
assert.ok(trafficBlink(s, 2));
assert.ok(!trafficBlink(s, 2.45));
s.sig = 3; assert.ok(trafficBlink(s, 2.45), 'switching to hazards starts both sides immediately');
assert.ok(!trafficBlink(s, 2.90));
s.n++; assert.ok(trafficBlink(s, 2.90), 'recycled slot with the same signal gets a fresh clock');
assert.ok(!trafficBlink(s, 3.35));
s.sig = 1; assert.ok(trafficBlink(s, 3.35), 'changing side starts on');
s.alarm = 1; assert.ok(!trafficBlink(s, 3.35), 'alarm has its own clock');

// The entire offscreen part of a turn still counts, and going dark then signalling again resets the clock.
const Sim = { t: 17 }, offscreen = vm.runInNewContext(`(${vehicle})`, {
  trafficBlink, Sim, KIT: { van: { end: 110 } }, Seen: { V: { x: 200, z: 0 } }, zoom: 1
});
const q = make(3); offscreen(q);
assert.ok(!trafficBlink(q, 17.45));
q.sig = 0; Sim.t = 17.46; offscreen(q);
q.sig = 2; assert.ok(trafficBlink(q, 17.48));
const parked = { x: 15, z: -12, sig: 3 };
assert.ok(trafficBlink(parked, 100) && !trafficBlink(parked, 100.45), 'parked hazards work without a trip counter');

// A driver already signalling at the kerb keeps the same clock when the car becomes a moving one.
const sim = require('node:fs').readFileSync(require.resolve('../src/sim.js'), 'utf8');
const transfer = vm.runInNewContext(sim.slice(sim.indexOf('  const LOOKS ='), sim.indexOf('  function pullOut(')) + '\nsame');
parked.sig = 2;
assert.ok(trafficBlink(parked, 102));
const moving = { n: 19, sig: 2 };
const leave = 102 + 2.8 / parked.blinkHz;
assert.ok(!trafficBlink(parked, leave));
transfer(moving, parked);
assert.ok(!trafficBlink(moving, leave), 'no extra flash at the moment of pulling out');
assert.equal(moving.blinkHz, parked.blinkHz);

// Check the actual amber lamp calls seen from the car behind.
const lamps = new Set(), draw = vm.runInNewContext(`(${blink})`, {
  blind: () => false, Look: { lamp: x => lamps.add(x < 0 ? 'left' : 'right') }
});
const pose = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
for (const [side, expected] of [[1, ['right']], [2, ['left']], [3, ['left', 'right']]]) {
  for (const on of [true, false]) {
    lamps.clear();
    draw(pose, [-1, 1].map(x => ({ p: [x, .5, 1.9], red: true })), side, 0, 1, 7, on);
    assert.deepEqual([...lamps], on ? expected : []);
  }
}

// Draw the cockpit dial on the same screen across changes, including its cached dark phase.
{
  const cabin = require('node:fs').readFileSync(require.resolve('../src/cabin.js'), 'utf8');
  const dial = new Function('window', cabin.replace(/^\{$/m, '{ return dial;'))({});
  const noop = () => {}, arrows = [], screen = { w: 640, h: 262, g: {
    createLinearGradient: () => ({ addColorStop: noop }), fillRect: noop, save: noop, translate: noop, rotate: noop, restore: noop, stroke: noop, fill: noop
  } };
  const drawDial = vm.runInNewContext(`(${dial})`, {
    STICK: {}, ills: () => [], clock: () => '', clamp: x => x, ss: () => 1, arch: noop, put: noop, FONT: noop, box: noop,
    INK: '', DIM: '', COOL: '', HOT: '', WIND: [],
    arrow(g, x, y, r, angle) {
      const left = x < screen.w / 2;
      assert.equal(angle, left ? -Math.PI / 2 : Math.PI / 2, 'each arrow points outwards');
      arrows.push(left ? 'left' : 'right');
    }
  });
  for (const [sig, sigOn, expected] of [[0, false, []], [1, true, ['right']], [2, true, ['left']], [3, true, ['left', 'right']], [3, false, []]]) {
    arrows.length = 0;
    assert.ok(drawDial(screen, { wake: 9, oil: 62, trip: 0, P: { speed: 0, yaw: 0 }, car: { th: 0, sig, sigOn } }), 'indicator changes refresh the dial');
    assert.deepEqual(arrows.sort(), expected, 'the dash shows the same sides as the lamps');
  }
}
console.log('ok   independent traffic flashers, mirror passes, recycling, rear lamps and dashboard arrows');
