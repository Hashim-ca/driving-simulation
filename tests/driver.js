// Signals before a turn and the two ways to use the pedals. Run with node tests/driver.js.
const assert = require('node:assert/strict'), Car = require('../src/car.js'), Touch = require('../src/touch.js');

{ // Take the hoisted handlers from the game's outer block before boot. Supply a clock and controls instead of a browser.
  const main = require('node:fs').readFileSync(require.resolve('../src/main.js'), 'utf8');
  const { signals, roam, seatYaw, pan, controls } = new Function(main.replace(/^\{$/m, '{ return { signals, roam, seatYaw, pan, controls };'))();
  { // An open settings panel sends blur. A phone leaving the page may send only pagehide or visibilitychange.
    const win = new EventTarget(), document = new EventTarget(), elements = {}, input = {};
    const $ = id => elements[id] ||= Object.assign(new EventTarget(), {
      classList: { add() {}, remove() {}, toggle() {} }, querySelector() { return this; }, style: {}
    });
    require('node:vm').runInNewContext(`(${controls})()`, {
      $, document, input, Touch, keys: {}, was: {}, orb: {}, held: false, muted: false, car: { speed: 0, play: 0 },
      addEventListener: win.addEventListener.bind(win), matchMedia: () => ({}), store: { get() {} }, Sound: { pause() {} },
      signals() {}, options() {}, pan() {}, repair() {}
    });
    const key = (code, type = 'keydown') => win.dispatchEvent(Object.assign(new Event(type), { code }));
    const horn = (type, pointerId = 1) => $('horn').dispatchEvent(Object.assign(new Event(type), { pointerId }));
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      horn('pointerdown'); horn(end, 2); input.read(1 / 60);
      assert.equal(input.horn, 1, 'another finger leaves the horn alone');
      horn(end); input.read(1 / 60); assert.equal(input.horn, 0);
    }
    for (const stop of ['blur', 'pagehide', 'visibilitychange']) for (const code of ['KeyW', 'KeyS']) {
      key(code); horn('pointerdown');
      for (let i = 0; i < 30; i++) input.read(1 / 60);
      assert.equal(input.horn, 1); assert.equal(code === 'KeyW' ? input.gas : input.brake, 1);
      (stop === 'visibilitychange' ? document : win).dispatchEvent(new Event(stop));
      input.read(1 / 60);
      assert.deepEqual([input.horn, input.gas, input.brake], [0, 0, 0], stop + ' releases all held inputs on the first frame back');
    }
    key('KeyW'); input.read(1 / 60); key('KeyW', 'keyup'); input.read(1 / 60);
    assert(input.gas > 0 && input.gas < .3, 'ordinary key release still eases the pedal');
  }
  for (const wide of [390 / 844, 1, 1.6, 16 / 9, 844 / 390, 32 / 9]) {
    const fov = wide < 1 ? 78 : Math.max(50, Math.min(64, 62 - (wide - 1.6) * 9));
    for (const pitch of [-.45, -.07, 0, .35]) for (const look of [-1.4, -1, 0, .62, 1.4]) {
      const y = seatYaw(look, pitch, wide, fov), t = Math.tan(fov * Math.PI / 360);
      for (const x of [-wide * t, wide * t]) for (const h of [-t, t]) {
        const ahead = Math.cos(y) * (Math.cos(pitch) - h * Math.sin(pitch)) + x * Math.sin(y);
        assert.ok(ahead > 0, 'all four corners stay inside the modelled cabin');
      }
    }
  }
  assert.equal(seatYaw(-1, -.125, 390 / 844, 78), -1, 'a portrait glance can still center the mirror');
  const left = new EventTarget(), right = new EventTarget(), win = new EventTarget(), stalk = new Touch.Stalk();
  const orb = { id: null, mirror: 0, y: 0, p: 0, v: 0, t: 0 }, Cabin = { V: { yaw: .42, pitch: -.125, fov: 78 } };
  let pending;
  const env = {
    orb, stalk, Cabin, seatYaw, state: 'drive', camMode: 2, held: false, intro: 0, reduce: false, P: { speed: 0 }, input: {},
    $: id => ({ leftSignal: left, rightSignal: right })[id], document: win, addEventListener: win.addEventListener.bind(win),
    setTimeout(fn) { pending = fn; return 1; }, clearTimeout() { pending = null; }
  };
  const step = require('node:vm').runInNewContext(`(${signals})(() => {}); (${roam})`, env);
  const frame = (dt, wide = 390 / 844) => step(dt, wide, Cabin.V);
  const move = require('node:vm').runInNewContext(`(${pan})`, env);
  env.innerWidth = 844;
  // Drag 30 CSS pixels in a fifth of a second. Let go, rest a finger first, or cancel.
  const drag = (hz, fps, wait, end = 'pointerup') => {
    orb.y = 0;
    const event = (type, timeStamp, clientX, pointerId = 3) => move({ type, pointerId, timeStamp, clientX, clientY: 130, preventDefault() {}, target: { closest() { return false; } } });
    event('pointerdown', 0, 430);
    for (let j = 1; j <= hz / 5; j++) event('pointermove', 1000 * j / hz, 430 + 150 * j / hz);
    const held = orb.y;
    assert(Math.abs(held - .225 * (env.camMode === 2 ? 1 : -1)) < 1e-8);
    event('pointerup', 200, 460, 4);
    assert.equal(orb.id, 3, 'a second finger cannot end a pan');
    event(end, 200 + wait, 460);
    for (let i = 0; i < fps / 2; i++) frame(1 / fps);
    return orb.y - held;
  };
  const flick = drag(60, 60, 0);
  assert(flick > .1 && flick < .13, 'a quick swipe coasts');
  for (const hz of [30, 60, 120]) for (const fps of [24, 60, 120]) {
    assert(Math.abs(drag(hz, fps, 0) - flick) < 1e-8, 'same pan across touch and display rates');
    assert.equal(drag(hz, fps, 600), 0, 'look stays put when lifting after a pause');
    assert.equal(drag(hz, fps, 0, 'pointercancel'), 0, 'a cancel never throws the camera');
  }
  env.camMode = 0;
  assert(Math.abs(drag(60, 60, 0) + flick) < 1e-8, 'chase orbits in the opposite direction');
  env.camMode = 2; env.reduce = true;
  assert.equal(drag(60, 60, 0), 0, 'reduced motion stops with the finger');
  env.reduce = false; orb.y = 0;
  const send = (el, type, pointerId = 1) => el.dispatchEvent(Object.assign(new Event(type), { pointerId }));
  const hold = () => { const fn = pending; pending = null; fn?.(); };
  for (const panFirst of [true, false]) {
    orb.id = panFirst ? 2 : null;
    send(left, 'pointerdown'); orb.id = 2; hold();
    assert.equal(orb.mirror, 0, 'a pan keeps the view');
    send(left, 'pointerup'); orb.id = null;
    assert.equal(stalk.side, 0, 'a blocked glance is not a signal');
  }
  send(left, 'pointerdown'); send(left, 'pointerup');
  assert.equal(stalk.side, 2, 'a short tap still works');
  for (const cancel of ['pointercancel', 'lostpointercapture', 'blur']) {
    send(right, 'pointerdown'); send(cancel === 'blur' ? win : right, cancel); hold();
    assert.equal(orb.mirror, 0, 'cancel clears the pending glance');
    send(right, 'pointerdown'); hold(); send(left, 'pointerup', 2);
    assert.equal(orb.mirror, 1, 'a different finger cannot end the glance');
    for (let i = 0; i < 30; i++) frame(1 / 60);
    assert(Math.abs(Cabin.V.yaw + orb.y + 1) < .01, 'keep the passenger mirror centered on a bend');
    send(cancel === 'blur' ? win : right, cancel);
    for (let i = 0; i < 30; i++) frame(1 / 60);
    assert.equal(orb.y, 0, 'look forward again even when stopped');
    assert.equal(stalk.side, 2, 'cancel preserves the previous signal');
  }
  env.reduce = true;
  send(left, 'pointerdown'); hold(); frame(1 / 60);
  assert(Math.abs(Cabin.V.yaw + orb.y - .62) < .001, 'reduced motion checks the driver mirror immediately');
  send(left, 'pointerup'); frame(1 / 60);
  assert.equal(orb.y, 0); assert.equal(stalk.side, 2);
  env.reduce = false;
  for (const hz of [24, 60, 120]) for (const [wide, fov] of [[390 / 844, 78], [1.6, 62], [32 / 9, 50]]) {
    const pitch = wide < 1 ? -.125 : -.07;
    Cabin.V = { yaw: 0, pitch, fov };
    const visible = () => seatYaw(orb.y, pitch, wide, fov);
    const turn = goal => {
      const from = visible(), range = goal - from;
      let last = 0;
      for (let i = 0; i < hz / 3; i++) {
        frame(1 / hz, wide);
        const progress = (visible() - from) / range;
        if (!i) assert(progress > 0 && progress < .15, 'start turning at once without a jump');
        assert(progress >= last - 1e-9 && progress <= 1 + 1e-9, 'no reversal or overshoot');
        last = progress;
      }
      assert(last > .99, 'finish the glance within a third of a second');
    };
    send(right, 'pointerdown'); hold(); turn(seatYaw(-1, pitch, wide, fov));
    send(right, 'pointerup'); turn(0);
    // Let go on the way there, then check the other side while the view is still coming back.
    send(right, 'pointerdown'); hold();
    for (let i = 0; i < hz / 8; i++) frame(1 / hz, wide);
    const halfway = visible();
    send(right, 'pointerup'); frame(1 / hz, wide);
    assert(halfway < visible() && visible() < 0, 'return from the current bearing');
    send(left, 'pointerdown'); hold(); turn(seatYaw(.62, pitch, wide, fov));
    send(left, 'pointerup'); turn(0);
    assert.equal(stalk.side, 2, 'looking right preserves the left signal');
  }
}

for (const hz of [30, 60, 120]) {
  const s = new Touch.Stalk(), car = { speed: 0, sn: 0, play: 0, braking: false, accel: 0 }, input = { gas: 0, drift: 0 };
  const drive = (seconds, speed, sn, sim = false) => {
    car.speed = speed; car.sn = sn;
    for (let n = 0; n < seconds * hz; n++) s.step(1 / hz, car, input, sim);
    return s.side;
  };
  s.tap(2);
  assert.equal(drive(45, 0, 0), 2, 'signal through a red light');
  assert.equal(drive(2, 8, 0), 2, 'signal before moving over');
  assert.equal(drive(1, 8, -.08), 2, 'a correction is not the turn');
  assert.equal(drive(1, 8, .6), 2);
  assert.equal(drive(1, 8, 0), 0, 'self-cancel after the turn');
  s.tap(1);
  assert.equal(drive(.4, 7, -.5), 1);
  assert.equal(drive(1, 7, 0), 1, 'three flashes even for a short manoeuvre');
  assert.equal(drive(1, 7, 0), 0);
  s.tap(1); s.tap(2);
  assert.equal(drive(3, 27, 0), 2, 'change sides at speed');
  assert.equal(drive(8, 27, 0), 0, 'forgotten signal');
  assert.equal(drive(.5, 8, -.6), 1, 'assisted mode signals by itself');
  s.tap(1);
  assert.equal(drive(1, 8, -.6), 0, 'a cancelled signal stays off through the bend');
  drive(1, 8, 0);
  assert.equal(drive(1, 8, .6, true), 0, 'simulation waits for the stalk');
  s.tap(1);
  assert.equal(drive(1, 8, 0, true), 1, 'manual signal in simulation');
  car.reversing = true;
  assert.equal(drive(.2, -1, 0), 0);
  car.reversing = false; s.tap(2);
  drive(3, 19, .5, true);
  car.accel = -10; car.braking = true;
  assert.equal(drive(.1, 19, 0, true), 2);
  assert.equal(drive(.6, 12, 0, true), 0, 'turn ends during emergency braking');
  assert.equal(drive(1, .5, 0, true), 3, 'emergency hazards take priority');
  s.tap(1);
  assert.equal(drive(5, 0, 0, true), 3);
  input.gas = .4;
  assert.equal(drive(.2, 1, 0, true), 0, 'hazards clear on moving away');
}

const g = { mid: 300, top: 710, way: 130, foot: 844 }, dt = 1 / 60;
for (const speed of [0, 10, 23, 40]) {
  const p = new Touch.Foot(), car = { speed, gear: 2 };
  p.direct = true; p.down(340, 760, 0, g, speed);
  assert.equal(p.read(dt, car).gas, .2, 'same first touch at every speed');
  p.move(340, 710, 25, speed);
  const half = p.read(dt, car).gas;
  assert(half > .5 && half < .6, 'a quick half press does not floor it');
  assert.equal(p.read(dt, { ...car, speed: 60 }).gas, half, 'same position, same power');
  p.move(340, 620, 50, speed);
  assert.equal(p.read(dt, car).gas, 1);
  p.move(340, 810, 80, speed);
  assert.equal(p.read(dt, car).gas, 0);
  p.move(340, 790, 120, speed);
  assert(p.read(dt, car).gas < .2, 'gentle reapplication even at speed');
  p.up();
  assert.equal(p.read(dt, car).gas, 0);
}

const s = new Touch.Steer(), car = { speed: 16, play: 0, constructor: Car };
s.wish = s.raw = 1;
for (let t = 0; t < 90; t++) s.feet(dt, car, .4, 0, false);
assert(s.foot.grip && s.foot.drag && s.foot.round && s.foot.gas < .4, 'assists still available by default');
s.direct = true;
for (const brake of [0, .5, 1]) {
  const f = s.feet(dt, car, .4, brake, false);
  assert.deepEqual([f.gas, f.brake, f.grip, f.drag, f.round], [.4, brake, 0, 0, 0], 'direct input even on full lock');
}
s.direct = false; s.wish = s.raw = 0;
assert.equal(s.feet(dt, car, .4, 0, false).gas, .4, 'no leftover lift when switching back');
console.log('ok   mirror checks and panning, signals, emergency hazards, direct and assisted pedals');
