// Traffic flashers on the dash camera and in the mirrors. Run with node tests/indicators.js.
'use strict';
const assert = require('node:assert/strict'), vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../src/main.js'), 'utf8');
// Read the rendering functions before the page boots, as in driver.js.
const { trafficBlink, vehicle, blink, glow, poolPower } = new Function(source.replace(/^\{$/m, '{ return { trafficBlink, vehicle, blink, glow, poolPower };'))();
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

// Two rings of light, but one streak on a wet road: the last number is the share of the streak.
{
  const streaks = [], ring = vm.runInNewContext(`(${blink})`, { blind: () => false, Look: { lamp: (...a) => streaks.push(a[13]) } });
  ring(pose, [{ p: [1, .5, 1.9], red: true }], 1, 0, 1, 7, true);
  assert.deepEqual(streaks.sort(), [0, 1]);
}

// The head lamps of a tram: none in clear weather, two that look at the eye at night, none from behind.
{
  const t = require('node:fs').readFileSync(require.resolve('../src/trains.js'), 'utf8'), calls = [], Trains = {}, Weather = { night: 0 }, Sky = {};
  const fronts = [0, 1.3, -11, 0, -1, 1, 1.8, 1.3, -11, 0, -1, 1]; fronts.n = 12;
  vm.runInNewContext(t.slice(t.indexOf('  Trains.shine ='), t.indexOf('  function print1(')), { Trains, Weather, Sky, fronts, hypot: Math.hypot, min: Math.min, max: Math.max, Look: { lamp: (...a) => calls.push(a) } });
  const seen = (z, night) => { Weather.night = night; Sky.flat = !!night; calls.length = 0; Trains.shine({ x: 0, y: 1.2, z }); return calls.length; };
  assert.deepEqual([seen(-50, 0), seen(-50, 1), seen(40, 1)], [0, 2, 0]);
  assert.ok(calls.flat().every(Number.isFinite));
}

// Follow the actual vehicle pass to Look.lamp and Look.pool. Turn across the street
// and ride towards -x, so a lamp misplaced in world space cannot pass the check.
{
  const m = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 276, 3, 99, 1];
  const V = { x: 0, y: 4.3, z: 99 }, Weather = {}, Sky = {}, KIT = {}, lights = [], pools = [];
  const helper = source.slice(source.indexOf('  const riderPair ='), source.indexOf('  function vehicle('));
  const Damage = require('../src/damage.js'), blind = source.slice(source.indexOf('  let dead ='), source.indexOf('  function glow('));
  const render = vm.runInNewContext(blind + poolPower + helper + '\n' + glow + '\n(' + vehicle + ')', {
    Weather, Sky, KIT, Seen: { V, inView: () => true, boxed: () => true, hidden: () => false, shades: () => false },
    Look: { lamp: (...args) => lights.push(args), pool: (...args) => pools.push(args) },
    Damage, Bodies: { of: () => null, soon: () => true }, Broken: { past() {} },
    zoom: 1, step: 0, tick: 0, RIDE: {}, worn: null, Wear: { STRIDE: {}, of: () => [0, 0, 0] }, put() {}
  });
  const car = [-.7, .7].flatMap(x => [true, false].map(red => ({ red, p: [x, .65, red ? 2 : -2], w: .1, h: .05 })));
  function view(type, distance, { night = 1, br = 0, thin = 1, parked = false, link = {}, dmg } = {}) {
    const bike = type !== 'van';
    KIT[type] = { end: 115, L: [[null, 100, 115]], col: [[[1, 1, 1]]], glow: bike ? [] : car };
    lights.length = pools.length = 0;
    Weather.night = night; Sky.flat = !!night; V.x = m[12] + distance;
    render({ type, bike, link: parked ? undefined : link, x: m[12], y: m[13], z: m[14], col: 0, br, thin, dmg }, m);
    for (const args of [...lights, ...pools]) assert.ok(args.every(Number.isFinite), type + ' has finite lights');
  }
  // Lens centres in models/street_vehicles.py, expressed as distance along the bike and height.
  const mounts = {
    cyclist: [.245, .87, .455, .975], cargobike: [1.115, .50, .872, .80], ebike_r: [.905, .52, .805, .80],
    scooter_r: [.604, .182, .465, 1.066], scooter_h: [.604, .182, .465, 1.066]
  };
  for (const [type, [rear, tail, front, head]] of Object.entries(mounts)) {
    view(type, 12, { night: 0 });
    assert.equal(lights.length + pools.length, 0, type + ' in clear daylight');
    for (const behind of [true, false]) {
      view(type, behind ? 12 : -12);
      assert.ok(lights.length > 0, type + ' lamp visible end on');
      for (const [x, y, z, w, h, r, g, b] of lights) {
        assert.ok(Math.abs(x - m[12] - (behind ? rear : -front)) < .09 && Math.abs(y - m[13] - (behind ? tail : head)) < .09 &&
          Math.abs(z - m[14]) < .05 && w > 0 && h > 0, type + ' light follows its lens');
        assert.ok(behind ? r > 4 * Math.max(g, b) : Math.min(r, g, b) > .6 * Math.max(r, g, b), type + ' red behind, white ahead');
      }
      assert.equal(pools.length, 1, type + ' projects one patch');
      const [x, z, fx, fz, w, l, r, g, b] = pools[0];
      assert.ok(x < m[12] - front && z === m[14] && fx === -1 && fz === 0, type + ' beam aims ahead from either view');
      assert.ok(w > 0 && w < 1 && l > 1.5 && l < 4.5 && Math.min(r, g, b) > 0, type + ' narrow, short beam');
    }
    view(type, 12, { parked: true });
    assert.equal(lights.length + pools.length, 0, type + ' parked');
  }
  view('cyclist', 12);
  const rear = lights[0][5], power = pools[0][6];
  view('cyclist', 12, { br: 1 });
  assert.equal(lights[0][5], rear, 'the bike has a steady tail light even during braking');
  view('cyclist', 12, { thin: .5 });
  assert.ok(lights[0][5] > 0 && lights[0][5] < rear && pools[0][6] > 0 && pools[0][6] < power, 'rider and beam fade together');
  for (const state of [{ thin: 0 }, { link: null }]) {
    view('cyclist', 12, state);
    assert.equal(lights.length + pools.length, 0, 'no light left when a cyclist disappears');
  }
  view('cyclist', 54);
  assert.ok(pools[0][6] > 0 && pools[0][6] < power, 'headlamp patch fades before the cutoff');
  view('cyclist', 55);
  assert.ok(!pools.length && lights.length, 'at 55 m the lamp remains but the patch is gone');
  view('cyclist', 84);
  assert.ok(lights[0][5] > 0 && lights[0][5] < rear, 'distant lens fades');
  view('cyclist', 90);
  assert.equal(lights.length + pools.length, 0, 'lights culled at 90 m');

  view('van', 12, { night: 0 });
  assert.equal(lights.length, 2); assert.equal(pools.length, 0);
  const day = lights[0][5];
  view('van', 12);
  assert.equal(lights.length, 2); assert.equal(pools.length, 1);
  const night = lights[0][5];
  assert.ok(night > day && pools[0][4] > 1 && pools[0][5] > 4.5, 'a van keeps its two rear lamps and wide throw');
  view('van', 12, { br: 1 });
  assert.ok(lights[0][5] > night, 'braking still brightens the van tail lamps');

  // At night a head lamp carries as far as the car is drawn, spreads a little with distance and goes out with the car.
  view('van', -12); const close = lights[0];
  view('van', -90); const far = lights[0];
  assert.ok(far[5] > .9 * close[5] && far[3] > close[3] && far[3] < .6, 'seen for blocks, and no ball of light');
  view('van', -112); assert.ok(lights[0][5] < .25 * close[5], 'fades before the car goes');
  view('van', -90, { night: 0 }); assert.equal(lights.length, 0, 'by day as before');

  // A damaged van mid-fade. View from ahead to check the surviving side as well as the patch.
  const dmg = Damage.make('van'), P = Damage.P;
  view('van', -45);
  const pair = pools[0];
  dmg.part[P.lampRL] = dmg.part[P.lampRR] = 3;
  for (const [left, right, count] of [[1, 1, 2], [2, 0, 1], [0, 3, 1], [2, 3, 0]]) {
    dmg.part[P.lampFL] = left; dmg.part[P.lampFR] = right;
    view('van', -45, { dmg });
    assert.equal(lights.length, count);
    if (count === 1) assert.equal(lights[0][2] < m[14], left > 1, 'surviving front lens');
    assert.deepEqual(pools, count ? [pair.map((v, i) => i < 6 ? v : v * count / 2)] : [], 'van pool follows the front pair');
  }
  dmg.mend();
  view('van', -45, { dmg });
  assert.deepEqual(pools, [pair], 'repair restores the original pool');

  // Check the actual glow vertices. The road slopes along x. The rider is 40 cm
  // inside a raised path, so sampling the road under two corners sinks the beam.
  const look = require('node:fs').readFileSync(require.resolve('../src/look.js'), 'utf8');
  // A lamp 40 m ahead can be above eye level even on a modest grade. The
  // incoming and reflected rays should make equal angles with the road.
  {
    let slope, patch, sample;
    const h = (x, z) => 8 + slope * (.6 * x + .8 * z), glow = { n: 0 };
    const reflect = vm.runInNewContext(look.slice(look.indexOf('  const inRoad ='), look.indexOf('  Look.lamp =')) + '\ninRoad', {
      Look: { pool: (...p) => { patch = p; } }, City: { h, ground: h }, glow, MAXG: 360,
      window: { SOMA_WET: true }, Ground: { wet: (x, z) => { sample = [x, z]; return .8; } }
    });
    const cast = (up, far = 40) => { patch = null; reflect(0, h(0, 0) + up, 0, .18, 1, .1, .1, .6 * far, h(.6 * far, .8 * far) + 1.2, .8 * far); };
    const middle = () => patch[0] * .6 + patch[1] * .8; // metres from the lamp to the middle of its streak
    for (slope of [0, -.035, .035]) for (const up of [.72, 4.9]) {
      cast(up);
      assert.ok(patch && patch[6] > 0, 'wet reflection survives both directions of the hill');
      assert.deepEqual(sample, [patch[0], patch[1]], 'read the film beneath the displaced glow');
      const length = patch[5];
      // A streak runs from the ray's hit towards the lamp. The middle third of it is what one sees.
      const angles = d => Math.atan2(slope * d - up, d) + Math.atan2(slope * (40 - d) + 1.2, 40 - d) - 2 * Math.atan(slope);
      if (up > 1) assert.ok(Math.abs(angles(middle() + .5 * length)) < 1e-8, 'equal angles about the grade');
      else {
        let lo = 0, hi = 40; // equal angles, found by halving
        for (let i = 0; i < 60; i++) { const d = (lo + hi) / 2; if (angles(d) < 0) lo = d; else hi = d; }
        assert.ok(middle() < lo && middle() > lo - .55 * length, 'between the ray and the lamp');
      }
      assert.ok(middle() - .46 * length < 0 || up > 1, 'a tail lamp\'s streak hangs at its bumper');
      assert.ok(middle() - length / 3 > 0, 'nothing bright behind the lamp');
    }
    // It comes and goes softly, and never leaps while the car rolls on.
    slope = 0;
    for (const up of [.72, 4.9, 9]) {
      let last = null;
      for (let far = 125; far > 3; far -= .25) {
        cast(up, far);
        const now = patch ? [far - middle(), patch[5], patch[6]] : null;
        if (now && last) { assert.ok(Math.abs(now[0] - last[0]) < .6 && Math.abs(now[1] - last[1]) < .6, 'no leap'); assert.ok(Math.abs(now[2] - last[2]) < .05, 'no blink'); }
        else if (now) assert.ok(far < 120.1 && now[2] < .05, 'fades in');
        last = now;
      }
      assert.ok(last, 'a lamp close by has its streak');
    }
    glow.n = 301; cast(.72);
    assert.equal(patch, null, 'leave the last slots for lights');
  }
  // By day the road mirrors a bright sky too: whatever lamp it is, its streak is a quarter of the one at night.
  {
    const got = [], begin = look.indexOf('  Look.lamp ='), run = night => { got.length = 0; const Look = {};
      vm.runInNewContext(look.slice(begin, look.indexOf('\n', begin)), { Look, glow: { n: 0, D: new Float32Array(400) }, MAXG: 9, window: { Weather: 1 }, Weather: { wet: 1, night }, inRoad: (...a) => got.push(a[4]), Math });
      Look.lamp(0, 1, 0, .2, .2, 1, .5, .1, 1, 0, 0, 1, 20); return got[0]; };
    assert.equal(run(1), 1); assert.equal(run(0), .25);
  }
  let kerb = 98.6;
  const ground = x => 3 + .04 * (x - 276), surface = (x, z) => ground(x) + (z >= kerb ? .15 : 0);
  const batch = { D: new Float32Array(72), n: 0 };
  const City = { h: ground, ground: surface }, Sim = { riderHeight: ground };
  const pool = vm.runInNewContext(look.slice(look.indexOf('  Look.pool ='), look.indexOf('  Look.lamps =')) + '\nLook.pool', {
    Look: {}, glow: batch, MAXG: 2, Sky: {}, City, Sim
  });
  for (const [type, edge] of [['cyclist', 98.6], ['cyclist', 99.4], ['van', 98.6]]) {
    kerb = edge;
    view(type, 12);
    batch.n = 0; pool(...pools[0]);
    assert.equal(batch.n, 1);
    for (let i = 0; i < 36; i += 9) {
      const [x, y, z] = batch.D.subarray(i, i + 3);
      if (type === 'cyclist') assert.ok(Math.abs(y - surface(x, m[14]) - .045) < .015, 'beam follows the centre of a raised or at-grade track');
      else assert.ok(Math.abs(y - surface(x, z) - .035) < .001, 'van still samples the road under each corner');
    }
  }
  // A crest between the corners and a painted strip above a kerb cut. A second
  // patch must not move the first four vertices in the shared glow batch.
  const first = batch.D.slice(0, 36);
  view('cyclist', 12);
  const [cx, cz] = pools[0];
  City.h = City.ground = x => ground(x) - .03 * Math.abs(x - cx);
  for (const paint of [0, .168]) {
    Sim.riderHeight = (x, z) => City.h(x, z) + paint;
    batch.n = 1; pool(...pools[0]);
    assert.equal(batch.n, 2);
    assert.deepEqual(batch.D.slice(0, 36), first);
    const mid = (batch.D[37] + batch.D[55]) * .5;
    assert.ok(Math.abs(mid - Sim.riderHeight(cx, cz) - .045) < .001, 'beam clears a crest and raised paint');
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
// A car beside the view is left out, one whose corner reaches into it is not. Checked against the eight corners themselves.
{
  const half = .4, V = { x: 0, y: 1.6, z: 0, fx: 0, fy: 0, fz: -1, rx: 1, ry: 0, rz: 0, ch: Math.cos(half), sh: Math.sin(half) };
  const boxed = vm.runInNewContext('const all = false; ' + source.slice(source.indexOf('    const boxed ='), source.indexOf('    const casts =')) + '\nboxed', { V, Math });
  const box = [0, 0, .95, 2.35, 1.5], more = 1;
  let out = 0, shown = 0;
  for (let i = 0; i < 4000; i++) {
    const x = (i * .618034 % 1 - .5) * 24, z = (i * .754878 % 1) * -24 + 8, yaw = i * .569840 % 1 * 6.283, c = Math.cos(yaw), s = Math.sin(yaw);
    const m = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, 0, z, 1];
    let inside = false;
    for (const e of [-1, 0, 1]) for (const f of [-1, -.5, 0, .5, 1]) {
      const px = x + c * e * box[2] + s * f * box[3], pz = z - s * e * box[2] + c * f * box[3];
      if (-pz > 0 && Math.abs(px) * V.ch + pz * V.sh < 0) inside = true;
    }
    const says = boxed(m, box, more);
    if (inside) { shown++; assert.ok(says, `a car in the picture is drawn: ${x.toFixed(1)}, ${z.toFixed(1)}`); }
    if (!says) out++;
  }
  assert.ok(shown > 500 && out > 1000, `cars beside the picture are left out: ${shown} shown, ${out} left out`);
  assert.equal(boxed([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 0, 1, 1], box, more), false, 'a parked car level with the camera');
}
console.log('ok   independent traffic flashers, mirror passes, recycling, rear lamps, rider lights, dashboard arrows and cars beside the picture');
