// node tests/wetlook.js. A wheel and a patch of road should agree on where it rained.
// Use PlayCanvas's textures, materials and shader keys without building a city or opening a browser.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const lib = { exports: {} };
new Function('module', 'exports', fs.readFileSync(__dirname + '/../node_modules/playcanvas/build/playcanvas.min.js', 'utf8'))(lib, lib.exports);
const pc = { ...lib.exports, Entity: class { addComponent() {} } }, lang = pc.SHADERLANGUAGE_GLSL;
const source = ['sky', 'ground'].map(name => fs.readFileSync(__dirname + '/../src/' + name + '.js', 'utf8')).join('\n');
const load = new Function('pc', 'Tex', 'City', 'window', 'Light', 'OwnShade', 'fetch', source);
function make(wet) {
  const dev = new pc.NullGraphicsDevice(), app = { graphicsDevice: dev, root: { addChild() {} }, scene: { sky: {}, fog: {} } };
  const win = { SOMA_WET: wet }, Tex = new Proxy({}, { get: () => () => null });
  new Function('window', 'pc', fs.readFileSync(__dirname + '/../src/look.js', 'utf8'))(win, pc);
  load(pc, Tex, { d: {}, packs: () => [] }, win, { DECL: '' }, { glsl: () => '' }, undefined);
  win.Sky.texts(app);
  const g = win.Ground;
  assert.equal(g.wet(0, 0), 0); // before the city is ready
  // Ground.save().seed in the packed city and either worker path, December 2026.
  // Keep the patch locations fixed for the braking comparison even when the city changes.
  g.load({ seed: 1468961969, above: { decks: [], M: [] }, dips: new Map(), cooked: [], ms: 0 });
  for (const _ of g.finish(app)) { }
  const noise = g.mats.road.getParameter('gd_noise').data, bytes = noise.lock();
  noise.unlock();
  noise.releaseSources(); // the running game drops texture sources once they are on the chip
  return { g, bytes, dev };
}
const dry = make(false), rain = make(true);
assert.deepEqual(rain.bytes, dry.bytes);
// Wear multiplies a finished picture. As the road fades into haze the
// multiplier must approach one, for both dark oil and bright survey paint.
const wear = dry.g.mats.wear.shaderDesc;
assert.deepEqual(wear, rain.g.mats.wear.shaderDesc);
assert.match(wear.vertexGLSL, /exp\(-distance\(aPosition, view_position\) \* sky_sun\.w\)/);
assert.match(wear.fragmentGLSL, /mix\(vec3\(1\.0\), mark, vP\.w\)/);
const share = new Function('clear', 'lt_night', 'mix',
  'return ' + wear.vertexGLSL.match(/vP = vec4\(aPosition, (.*)\);/)[1]);
const contrast = (d, see, night = 0) => share(Math.exp(-3.912 * d / see), night, (a, b, t) => a + (b - a) * t);
assert.equal(contrast(0, 600), 1);
assert.ok(contrast(10, 600) > .7 && contrast(50, 600) < .31, 'oil fades along a foggy street');
assert.ok(contrast(50, 480) < contrast(50, 600) && contrast(50, 600) < contrast(50, 4000));
assert.ok(Math.abs(contrast(50, 2600, 1) - Math.exp(-3.912 * 50 / 2600)) < 1e-6, 'street lamps preserve contrast at night');
console.log('ok   road wear contrast at 50 m in fog and rain', contrast(50, 600).toFixed(2), contrast(50, 4000).toFixed(2));
for (const k of ['road', 'paint', 'walk']) {
  const a = dry.g.mats[k], b = rain.g.mats[k];
  assert.equal(a.getShaderChunks(lang).key, b.getShaderChunks(lang).key, 'weather must not add programs');
  const reflection = b.getShaderChunks(lang).get('reflectionEnvPS');
  assert.equal(reflection.match(/samplerCube mir_map/g).length, 1, 'one cube for rain and drying streets');
  assert.match(reflection, /wetStreet/);
  assert.match(reflection, /gd_rain/);
  assert.match(b.getShaderChunks(lang).get('reflectionEnvPS'), /samplerCube sky_env/);
  assert.equal(a.getParameter('gd_rain').data, 0);
  assert.equal(b.getParameter('gd_rain').data, 1);
}
// The streak of a lamp is a long flat patch. Its middle, the part one sees, lies on the road over a crest and in a dip,
// and stays level while it is pushed across a kerb. The share for the streak leaves the halo alone.
{
  const look = fs.readFileSync(__dirname + '/../src/look.js', 'utf8'), glow = { D: new Float32Array(9 * 36), n: 0 }, cut = (a, b) => look.slice(look.indexOf(a), look.indexOf(b));
  let bend = 0;
  const City = { h: (x, z) => 3 + bend * z * z, ground: (x, z) => City.h(x, z) + (x > .5 ? .15 : 0) };
  const Look = new Function('glow', 'MAXG', 'City', 'Sky', 'Sim', 'window', 'Weather', 'const Look = {};' + cut('  const inRoad =', '  Look.lamps =') + 'return Look;')(glow, 360, City, {}, {}, { Weather: { wet: 1 } }, { wet: 1 });
  // the middle half, across both triangles, stays above the pavement and near the road
  const height = (u, v) => { const P = i => glow.D[i * 9 + 1], a = (u + 1) / 2, c = (v + 1) / 2; return a >= c ? P(0) + (P(1) - P(0)) * a + (P(2) - P(1)) * c : P(0) + (P(3) - P(0)) * c + (P(2) - P(3)) * a; };
  let last;
  for (bend of [-.002, -.0005, 0, .0005, .0012]) for (const x of [0, .4, .6, 2]) {
    glow.n = 0; Look.pool(x, 3, 0, 1, .4, 24, 1, 1, 1, 2);
    assert.equal(glow.n, 1);
    for (let v = -.5; v <= .5; v += .05) for (const u of [-.5, 0, .5]) {
      const over = height(u, v) - City.h(x, 3 + 24 * v);
      assert.ok(over > .2 - 1e-5 && over < .55, 'the streak lies on the road, over a crest and in a dip');
    }
    if (x) assert.ok(Math.abs(height(0, 0) - last) < 1e-5, 'a kerb does not move it'); else last = height(0, 0);
  }
  bend = .01; glow.n = 0; Look.pool(0, 0, 0, 1, .4, 24, 1, 1, 1, 2); assert.equal(glow.n, 0, 'none floats over a sharp dip');
  bend = 0;
  const lamp = (...share) => { glow.n = 0; Look.lamp(0, 9, -40, .7, .6, .9, .6, .3, 1, 0, 0, 5, 0, ...share); return [glow.n, glow.D.slice((glow.n - 1) * 36 + 5, (glow.n - 1) * 36 + 8), glow.D[5]]; };
  const full = lamp(), third = lamp(1 / 3), none = lamp(0);
  assert.deepEqual([full[0], third[0], none[0]], [2, 2, 1]);
  assert.deepEqual(full[1], third[1]); assert.deepEqual(full[1], none[1]);
  assert.ok(Math.abs(full[2] / third[2] - 3) < 1e-5);
}
// Sample the tile as the shader does at the nearest level, including negative world
// coordinates and both edges of the repeat. Work per channel before mixing the colours.
const pixel = (x, y, c) => rain.bytes[4 * ((y & 255) * 256 + (x & 255)) + c] / 255;
function onScreen(x, z) {
  const u = 10 * x + 3 * z - .5, v = -3 * x + 11 * z - .5, i = Math.floor(u), j = Math.floor(v);
  const mix = (a, b, t) => a + (b - a) * t, sample = c => {
    const row = y => mix(pixel(i, y, c), pixel(i + 1, y, c), u - i);
    return mix(row(j), row(j + 1), v - j);
  };
  const h = .50 * sample(0) + .12 * sample(1) + .38 * sample(2);
  const t = Math.min(1, Math.max(0, (h - .31) / (.68 - .31)));
  return mix(.12, 1, t * t * (3 - 2 * t));
}
let damp = 0, pools = 0, count = 0;
for (const x of [-277, 0, 276, 668]) for (let n = -1200; n < 1200; n++) {
  const z = n * .137, w = rain.g.wet(x, z);
  assert.equal(dry.g.wet(x, z), 0);
  assert.ok(Math.abs(w - onScreen(x, z)) < 1e-12);
  assert.ok(Math.abs(w - rain.g.wet(x, z - .00001)) < .001);
  if (w < .3) damp++;
  if (w > .86) pools++;
  count++;
}
assert.ok(damp > count * .03 && pools > count * .03 && pools < count * .4);
console.log('ok', count, 'positions,', damp, 'drying,', pools, 'standing water, same programs in both weathers');

// Start on different patches of the city's water field. A flat test road isolates the pull
// of unequal grip at the four wheels from slopes, potholes, metal plates and kerbs.
const Car = require('../src/car.js'), dt = 1 / 120, foot = { brake: 1, gas: 0, steer: 0 };
function brake(x, z, wet, care = 0) {
  const car = new Car({ ground: () => 0, surf: () => 0, wet });
  car.reset(x, z, 0);
  for (let i = 0; i < 120; i++) car.step(foot, dt);
  car.v[2] = -60 / 2.237; car.care = care;
  let drift = 0, yaw = 0;
  for (let i = 0; i < 1200; i++) {
    car.step(foot, dt);
    drift = Math.max(drift, Math.abs(car.p[0] - x));
    yaw = Math.max(yaw, Math.abs(car.yaw) * 180 / Math.PI);
    if (car.speed < .1) return { metres: z - car.p[2], drift, yaw };
  }
  assert.fail(`did not stop at ${x}, ${z}`);
}
const save = brake(0, 0, null, 1), stops = [];
assert.ok(save.metres > 28 && save.metres < 32);
for (let i = 0; i < 48; i++) {
  const x = -150 + i * 53 % 880, z = -300 + i * 71 % 520;
  const stop = brake(x, z, rain.g.wet), emergency = brake(x, z, rain.g.wet, 1);
  assert.ok(Math.abs(emergency.metres - save.metres) < 1e-8, `emergency stop changed at ${x}, ${z}`);
  assert.ok(stop.drift < .35 && stop.yaw < 1.25, `pulled sideways at ${x}, ${z}`);
  stops.push(stop.metres);
}
const lo = Math.min(...stops), hi = Math.max(...stops), average = stops.reduce((a, b) => a + b) / stops.length;
assert.ok(lo > 37 && hi < 44 && hi - lo > 2 && Math.abs(average - 40.21) < .75);
console.log('ok', stops.length, 'stops from 60 mph in metres, min / mean / max', lo.toFixed(2), average.toFixed(2), hi.toFixed(2), 'emergency', save.metres.toFixed(2));
rain.dev.destroy(); dry.dev.destroy();
