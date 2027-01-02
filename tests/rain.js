// Load the same four tyres, then brake hard at the same mark. No camera or renderer required.
const assert = require('node:assert/strict'), Car = require('../src/car.js'), dt = 1 / 120;
const flat = { ground: () => 0, surf: () => 0 };
function brake(wet, care = 0, plate = 0, start = 60 / 2.237, end = .1, plain = false, paint = 0, rotor = 30) {
  const road = { p: [0, 0, 0], y: [0], on: plate, paint, feel() {} };
  const car = new Car({ ...flat, wet, road });
  car.real = +plain;
  const foot = { brake: 1, steer: 0, gas: 0 };
  for (let i = 0; i < 120; i++) car.step(foot, dt);
  const z0 = car.p[2]; car.v[2] = -start; car.care = care; car.brakeT = rotor;
  for (let i = 0; i < 1200; i++) {
    const v = -car.v[2], z = car.p[2];
    car.step(foot, dt);
    if (-car.v[2] < end) return z0 - z + (z - car.p[2]) * (v - end) / (v + car.v[2]);
  }
  throw new Error('braking failed to stop the car');
}
const dry = brake(), damp = brake(() => .5), wet = brake(() => 1), steel = brake(() => 1, 0, 5);
assert.equal(brake(() => 0), dry);
// Match the speeds used in the Tyre Reviews road test, not the distances at a different start speed.
// Tolerances are for this original coupe. The comparable car and track are described in data/out_rain.md.
const trackDry = brake(null, 0, 0, 100 / 3.6, 5 / 3.6, true), trackWet = brake(() => 1, 0, 0, 80 / 3.6, 5 / 3.6, true);
assert.ok(Math.abs(trackDry - 33.1) < 1.5 && Math.abs(trackWet - 33.65) < 1);
console.log('ok   matched speed windows in plain physics (m) dry 100–5 / wet 80–5 km/h', trackDry.toFixed(2), trackWet.toFixed(2));
assert.ok(dry > 28 && dry < 32 && damp > dry && wet > damp && Math.abs(wet - 50.74) < 1);
assert.ok(steel > wet);
const slick = (water, on, paint, care = 0) => brake(() => water, care, on, 60 / 2.237, .1, true, paint);
const paint = slick(1, 0, 1), rail = slick(1, 5, 0);
assert.ok(wet < paint && paint < rail && rail === slick(1, 5, 1), 'wet paint and steel keep their separate limits');
assert.equal(slick(1, 0, 1, 1), slick(0, 0, 1, 1), 'safety braking on paint keeps its dry force');
assert.equal(slick(1, 5, 0, 1), slick(0, 5, 0, 1), 'safety braking on steel keeps its dry force');
assert.equal(brake(() => 1, 1), brake(null, 1)); // do not weaken the emergency stop
// A driver may already be pressing hard when the pedestrian safeguard starts to intervene.
const hot = care => brake(() => 1, care, 0, 60 / 2.237, .1, true, 0, 780);
for (const care of [.25, .5, 1]) assert.equal(hot(care), brake(null, care, 0, 60 / 2.237, .1, true));
// A caller can supply uniform dampness, or the driver can choose a drying road.
// A patch reading wins even when fog is on and the global weather also says wet.
const plainStop = (field, care = 0) => brake(field, care, 0, 60 / 2.237, .1, true);
const waterOnly = plainStop(() => 1), plainDry = plainStop(() => 0);
global.Weather = { name: 'fog', wet: 1 };
try {
  assert.equal(plainStop(() => 1), waterOnly);
  assert.equal(plainStop(() => 0), plainDry);
  assert.equal(plainStop(null), plainStop(1));
  assert.equal(plainStop(0), plainDry);
  assert.equal(plainStop(null, 1), plainStop(0, 1));
  global.Weather.wet = 0;
  assert.equal(plainStop(null), plainStop(.22));
} finally { delete global.Weather; }

// Keep the uniform falling-rain assumption distinct from a wheel-sampled full film.
global.Weather = { name: 'rain', wet: 1 };
try {
  const fallingRain = brake(null, 0, 0, 80 / 3.6, 5 / 3.6, true);
  assert.ok(Math.abs(fallingRain - 25.2) < 1, `falling rain stop was ${fallingRain.toFixed(2)} m`);
} finally { delete global.Weather; }
const split = new Car({ ...flat, wet: x => x < 0 ? .8 : 0 });
for (let i = 0; i < 120; i++) split.step({ brake: 1 }, dt);
for (const w of split.wheels) assert.equal(w.wet, w.x < 0 ? .8 : 0);
split.p[1] += 3; split.step({ brake: 0 }, dt);
assert.ok(split.wheels.every(w => !w.on && !w.wet));
split.brakeT = 620; split.reset(0, 0, 0);
assert.equal(split.brakeT, 30);
assert.ok(split.wheels.every(w => !w.wet && !w.loss));

// Fixed boundary down the road, initially between the wheels. Let each tyre sample the ground as the car moves.
function splitStop(side, plain, care = 0) {
  const car = new Car({ ...flat, wet: x => x * side > 0 ? 1 : 0 });
  car.real = +plain;
  const foot = { brake: 1, gas: 0, steer: 0 };
  for (let i = 0; i < 120; i++) car.step(foot, dt);
  const start = car.p[2];
  car.v[2] = -60 / 2.237; car.care = care;
  let drift = 0, yaw = 0;
  for (let i = 0; i < 1200; i++) {
    car.step(foot, dt);
    drift = Math.max(drift, Math.abs(car.p[0]));
    yaw = Math.max(yaw, Math.abs(car.yaw) * 180 / Math.PI);
    if (Math.hypot(car.v[0], car.v[2]) < .1) return { distance: start - car.p[2], x: car.p[0], drift, yaw };
  }
  throw new Error('failed to stop on split asphalt');
}
for (const plain of [false, true]) {
  const l = splitStop(-1, plain), r = splitStop(1, plain);
  assert.ok(l.x > 0 && r.x < 0 && Math.abs(l.x + r.x) < .05, 'pulls slightly toward the dry side');
  for (const stop of [l, r]) {
    assert.ok(stop.distance > 39 && stop.distance < 47 && stop.drift < 1.35 && stop.yaw < 3.5, 'bounded drift and yaw');
  }
  assert.deepEqual(splitStop(-1, plain, 1), splitStop(0, plain, 1), 'care keeps dry braking on split asphalt');
  console.log('ok   60 mph split asphalt', plain ? 'plain' : 'normal', 'peak drift (m) / yaw (degrees)', Math.max(l.drift, r.drift).toFixed(2), Math.max(l.yaw, r.yaw).toFixed(2));
}

// Repeat a steady turn at the same speed. As in dynamics.js, turn stability control
// off here to isolate the tyres. Average over the settled last two seconds.
function circle(water) {
  const car = new Car({ ...flat, wet: () => water }), target = 40 / 2.237;
  car.psm = 0;
  for (let i = 0; i < 120; i++) car.step({ steer: 0, gas: 0, brake: 1 }, dt);
  car.v[2] = -target;
  let speed = 0, lateral = 0;
  for (let i = 0; i < 600; i++) {
    const v = Math.hypot(car.v[0], car.v[2]);
    car.step({ steer: 1, gas: Math.min(1, Math.max(0, .2 + .5 * (target - v))), brake: 0 }, dt);
    if (i >= 360) { speed += v; lateral += v * car.o[1]; }
  }
  speed /= 240; lateral /= 240;
  assert.ok(Math.abs(speed - target) < .2, 'compare at the same speed');
  return speed * speed / lateral;
}
const radii = [0, .5, 1].map(circle);
assert.ok(radii[0] > 25 && radii[1] > radii[0] * 1.05 && radii[2] > radii[1] * 1.05 && Math.abs(radii[2] - 47.22) < 1.5);
console.log('ok   40 mph turn radius (m) dry, damp, wet', ...radii.map(x => x.toFixed(2)));

// Follow a shared link, then switch back with storage denied. Keep other URL options.
const vm = require('node:vm'), code = require('node:fs').readFileSync(__dirname + '/../src/roadweather.js', 'utf8');
function inspect(search, value, unavailable) {
  const page = { location: new URL('https://example.org/drive-around-soma' + search), URLSearchParams, URL, window: {},
    localStorage: { getItem() { if (unavailable) throw Error(); return value; }, setItem() { if (unavailable) throw Error(); } } };
  page.location.replace = url => { page.to = new URL(url); };
  vm.runInNewContext(code + '\nRoadWeather.set(!window.SOMA_WET)', page);
  assert.equal(page.location.searchParams.get('ads'), page.to.searchParams.get('ads'));
  assert.equal(page.to.searchParams.get('wet'), page.window.SOMA_WET ? '0' : '1');
  return page.window.SOMA_WET;
}
assert.equal(inspect('', '1'), true);
assert.equal(inspect('?test', '1'), false);
assert.equal(inspect('?test&wet&ads=7', null, true), true);
assert.equal(inspect('?wet=0', '1'), false);
assert.equal(inspect('', null, true), false);
console.log('ok   60 mph stop (m) dry, damp, wet, wet steel', ...[dry, damp, wet, steel].map(x => x.toFixed(2)));

// The real instanced vapour draw on an empty, level road. Keep the engine off
// so the only clouds come from the tyres. Positions in metres.
const smoke = new Function('window', 'pc', 'Image', 'Sim', 'Sky', 'Ground', 'Weather',
  require('node:fs').readFileSync(__dirname + '/../src/smoke.js', 'utf8') + '\nreturn Smoke;');
function wake(name, { speed = 16, level = 1, on = true, surface = 0, field, cars, work = 0 } = {}) {
  const weather = { name, wet: +(!!field || name === 'rain' || name === 'wetnight') };
  class Material { setParameter() {} update() {} }
  const pc = {
    Mesh: class { setPositions() {} setIndices() {} update() {} }, Entity: class { addComponent(k, o) { this.mi = o.meshInstances[0]; } },
    ShaderMaterial: Material, Texture: class {}, VertexFormat: class { static getDefaultInstancingFormat() {} },
    VertexBuffer: class { constructor(dev, fmt, count, o) { this.data = o.data; } unlock() {} },
    MeshInstance: class { setInstancing(vb) { this.rows = vb.data; } },
  };
  const S = smoke(
    { Weather: weather }, pc, class {}, { TYPES: { sedan: 4.6 } }, { flat: name !== 'clear' && name !== 'golden', sunDir: [0, 1, 0], glsl: { MAP: '' } }, { tex: {} }, weather);
  S.init({ graphicsDevice: { width: 844, height: 390, scope: { resolve: () => ({ setValue() {} }) } },
    root: { addChild() {} }, systems: { camera: { cameras: [] } } }, 'test');
  const car = new Car({ ...flat, wet: field }), eye = { x: 0, y: 2, z: 8 };
  const pose = { data: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }, body = { getWorldTransform: () => pose };
  S.level = level;
  car.run = 0; car.v[2] = -speed;
  for (const w of car.wheels) Object.assign(w, { on, grass: surface === 2, srf: surface, wet: field ? field(w.x, w.z) : 0, work: !speed && w.front ? 0 : work });
  let peak = 0;
  for (let i = 0; i < 60; i++) {
    car.p[2] = pose.data[14] = -speed * i / 60; eye.z = car.p[2] + 8;
    S.step(1 / 60, car, body, eye, cars);
    peak = Math.max(peak, S.drawn);
  }
  // Each shadow precedes its cloud batch and carries -1 in aB.y.
  let shadows = 0;
  while (shadows < S.drawn && S.mi.rows[shadows * 12 + 5] === -1) shadows++;
  return { peak, track: S.rub.mi.visible, heat: S.surf[0], shadows, clouds: S.drawn - shadows };
}
const near = { x: 1, z: -4, v: 14, type: 'sedan', yaw: 0 };
const rainWake = wake('rain').peak, darkWake = wake('wetnight').peak, low = wake('wetnight', { level: .45 }).peak;
const trafficWake = wake('rain', { speed: 0, cars: [near] }).peak;
assert.ok(rainWake > 0 && rainWake === darkWake && trafficWake > 0);
assert.ok(low > 0 && low < darkWake && darkWake < 60);
assert.equal(wake('clear').peak, 0);
assert.equal(wake('night', { speed: 0, cars: [near] }).peak, 0);
assert.equal(wake('fog').peak, 0);
assert.equal(wake('rain', { field: () => 0, cars: [near] }).peak, 0);
assert.ok(wake('clear', { field: () => .6 }).peak > 0);
for (const options of [{ on: false }, { surface: 1 }, { surface: 2 }, { speed: 2 }]) assert.equal(wake('rain', options).peak, 0);
assert.equal(wake('wetnight', { speed: 0, cars: [{ ...near, bike: true }, { ...near, type: 'lrv' }, { ...near, x: 42 }, { ...near, v: 0 }] }).peak, 0);
const slide = wake('clear', { work: 18000 }), shower = wake('rain', { work: 18000 });
assert.ok(slide.track && !shower.track && slide.heat > shower.heat);
console.log('ok   spray instances at 16 m/s in rain, wet night, low detail, nearby car', rainWake, darkWake, low, trafficWake);

// Wheelspin at a standstill, 60 kW at each rear tyre (data/out_smoke.md).
// Under a closed sky the cloud remains but casts no directional shadow.
const spin = { speed: 0, work: 60000 }, sun = wake('clear', spin);
assert.ok(sun.shadows > 0 && sun.clouds > 0);
assert.equal(wake('golden', spin).shadows, sun.shadows);
assert.equal(wake('clear', { ...spin, level: .45 }).shadows, 0);
for (const sky of ['fog', 'morning', 'night', 'rain', 'wetnight']) {
  const s = wake(sky, spin);
  assert.ok(s.clouds > 0 && s.shadows === 0, sky);
  if (sky !== 'rain' && sky !== 'wetnight') assert.equal(s.clouds, sun.clouds);
}
console.log('ok   smoke clouds and sun shadows after one second', sun.clouds, sun.shadows);

// The wiper seen from the seat: it goes while rain falls, one sweep for each five seconds of drops, and rests when the rain is over, under a bridge and for whoever asked for less motion.
{
  const fs = require('node:fs'), path = require('node:path'), read = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  const source = read('cabin.js'), inner = source.slice(0, source.lastIndexOf('}')) + '\n  Cabin.test = { wiper, set(d, g) { dev = d; glass = g; } };\n}\nreturn Cabin;';
  const lurch = new Function('window', read('lurch.js') + '\nreturn Lurch;')({}), blank = () => { const f = function () {}; return new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'prototype' ? t[k] : blank(), construct: () => ({}) }); };
  const ride = (rains, open, still, seconds) => {
    const falls = { value: rains }, seen = [], glass = { setParameter: (k, v) => { if (k === 'cb_wipe') seen.push([...v]); } };
    const cabin = new Function('window', 'pc', 'Sky', 'Look', 'Lurch', 'Light', 'matchMedia', inner)({}, blank(), { glsl: { MAP: '' } }, { BACK: { x: .7, y: .3 }, CRACK: '' }, lurch, { open: () => open }, () => ({ matches: still }));
    cabin.test.set({ scope: { resolve: () => falls } }, glass);
    for (let i = 0; i < seconds * 60; i++) cabin.test.wiper(1 / 60, { x: 0, z: 0 });
    return { wipes: cabin.wipes, seen, most: Math.max(...seen.map(v => Math.atan2(v[1], v[0]))) };
  };
  const shower = ride(1, 1, false, 64);
  assert.ok(shower.wipes >= 9 && shower.wipes <= 10 && shower.most > 1.6 && shower.most < 1.7, `${shower.wipes} sweeps in 64 s, up to ${shower.most}`);
  const turns = shower.seen.map(v => Math.atan2(v[1], v[0]));
  assert.ok(turns.every((a, i) => !i || Math.abs(a - turns[i - 1]) < .07), 'the blade never leaps');
  for (const [name, r] of [['dry', ride(0, 1, false, 20)], ['under a bridge', ride(1, 0, false, 20)], ['less motion', ride(1, 1, true, 20)]]) assert.ok(!r.wipes && r.most === 0, name + ': the blade rests');
  assert.ok(ride(0, 1, false, 1).seen.every(v => v[3] === 0), 'after the rain the swept glass stays clear');
  // Cabin.strip finds the wiper in the model of the car by its place
  const b = fs.readFileSync(path.join(__dirname, '../models/cars/coupe.glb')), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), M = J.meshes.find(m => m.name === 'matte').primitives[0];
  const view = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView]; return [28 + n + (v.byteOffset || 0) + (a.byteOffset || 0), v.byteStride || 0, a]; };
  const [p, step, A] = view(M.attributes.POSITION), [q, , I] = view(M.indices), wide = I.componentType === 5125 ? 4 : 2; assert.equal(A.componentType, 5126);
  const at = k => { const o = p + (wide > 2 ? b.readUInt32LE(q + k * 4) : b.readUInt16LE(q + k * 2)) * (step || 12); return [0, 4, 8].map(d => b.readFloatLE(o + d)); };
  let rods = 0; for (let k = 0; k < I.count; k += 3) rods += [k, k + 1, k + 2].every(c => { const [x, y, z] = at(c); return x > -.502 && x < .244 && y > .829 && y < .893 && z > -1.075 && z < -.980; });
  assert.equal(rods, 84, 'triangles of the wiper');
  console.log('ok   the wiper:', shower.wipes, 'sweeps in 64 s of rain, none when it is dry, under a bridge or for less motion');
}
