// Does the weather leave the clear afternoon as it was, and is fog what it says? Runs src/weather.js against a made-up engine. Run: node tests/weather.js
'use strict';
const fs = require('fs');
const half = v => v * 1000; // numbers with three places in a list of whole ones
class Vec { constructor(name) { this.name = name; this.value = null; } setValue(v) { this.value = v; } }
const names = new Map();
const scope = { resolve: n => { if (!names.has(n)) names.set(n, new Vec(n)); return names.get(n); } };
class Texture { constructor(dev, o) { Object.assign(this, o); } }
const added = [];
class Mesh { setPositions(v) { this.n = v.length / 12; } setUvs() { } setColors32(v) { this.marked = v.every(q => q === 0); } setIndices(v) { this.last = Math.max(...v); } update() { } }
class Material { constructor() { this.p = {}; } setParameter(n, v) { this.p[n] = Array.isArray(v) ? v.slice() : v; } update() { } }
class Entity { constructor(name) { this.name = name; this.enabled = true; } addComponent(kind, o) { this.mesh = o.meshInstances[0]; } }
const pc = {
  FloatPacking: { float2Half: half }, Texture, SHADOWUPDATE_NONE: 0, Mesh, Entity, ShaderMaterial: Material, BoundingBox: class { }, Vec3: class { },
  MeshInstance: class { constructor(mesh, material) { Object.assign(this, { mesh, material }); } },
};
let bridge = false;
const BASE = { sky_f0: [.85, 1.18, 1.62], sky_f1: [-.9, -1.1, -1.3], sky_f2: [6.8, 7.4, 7.4], sky_sun: [-.8, .447, .4, 2.3e-4], sky_sunRGB: [5, 4.4, 3.6], sky_amb: [.6, .77, 1.06], sky_ground: [.3, .32, .35], lt_hor: [1.3, 1.6, 2], lt_zen: [.3, .6, 1.5], sky_lut: { name: 'lut' }, sky_env: { name: 'env' } };
for (const n in BASE) scope.resolve(n).setValue(BASE[n]);
const sun = { intensity: 5, shadowUpdateMode: 2, color: { r: 1, g: .95, b: .85, set(r, g, b) { this.r = r; this.g = g; this.b = b; } } }, sunny = () => .7, shaded = [], aimed = [], swept = [], swapped = [];
const bay = { p: { uSky: { data: 'sky of its own' }, far_high: { data: 'clear horizon' } }, getParameter(n) { return this.p[n]; }, setParameter(n, data) { this.p[n] = { data }; } };
const app = { graphicsDevice: { scope }, root: { addChild: e => added.push(e), findByName: () => ({ light: sun }), findComponents: () => [{ meshInstances: [{ material: bay }] }] } };
const realSky = (() => {
  const vm = require('vm'), W = { Light: { DECL: '' }, OwnShade: { glsl: () => '' }, pc: { FloatPacking: { float2Half: half } }, performance, console };
  W.window = W; vm.createContext(W);
  return vm.runInContext(fs.readFileSync(__dirname + '/../src/sky.js', 'utf8') + '\n;Sky', W);
})();
const Light = { open: () => bridge ? .02 : .8, plain: { sky: [.6, .77, 1.06], sun: [7, 6, 5] }, shade: (dev, sky, light) => shaded.push([sky, light]), swap: (a, b) => { swapped.push(b); return true; } };
const Sky = { sunDir: [-.8, .447, .4], sunColor: [5, 4.4, 3.6], skyLight: [.39, .65, 1.11], sunny, at: realSky.at, phaseM: realSky.phaseM, aim: s => { Sky.sunDir = s; aimed.push(s); }, sweep: s => { swept.push(s); Sky.sunny = () => .4; } };
const Load = { model: async n => 'buf:' + n };
const Sim = {}, win = {}, Ads = { plane: {} };
const Weather = new Function('Look', 'Load', 'pc', 'Light', 'Sky', 'Sim', 'Ads', 'window', 'innerWidth', 'innerHeight', fs.readFileSync(__dirname + '/../src/weather.js', 'utf8') + '\nreturn Weather;')({ glowing: () => new Material() }, Load, pc, Light, Sky, Sim, Ads, win, 390, 844);

let bad = 0;
const ok = (what, good, value = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, value); };
const now = () => JSON.stringify([...names].filter(([n]) => n in BASE).map(([n, v]) => [n, v.value]));
const before = now();
// Look up a ray in the bay's sky disc as water.js does. Use the nearest
// texel here. The real sampler interpolates the waves between them.
function reflected(x, y, z) {
  const t = bay.p.uSky.data;
  const at = v => Math.min(t.width - 1, Math.floor((v / (1 + y) + 1) * .5 * t.width));
  const i = 4 * (at(z) * t.width + at(x));
  return [...t.levels[0].slice(i, i + 3)].map(v => v / 1000);
}
function reflectsSky() {
  const low = scope.resolve('lt_hor').value, high = scope.resolve('lt_zen').value;
  return [0, .5, 1].every(up => reflected(Math.sqrt(1 - up * up), up, 0).every((v, i) =>
    Math.abs(v - low[i] - (high[i] - low[i]) * up) < .08 * Math.abs(high[i] - low[i]) + .001));
}
// What one sees of the sky (SKYCOL in sky.js) and of the haze before it (skyHaze), at a bearing from the sun and a height, both in degrees
function seen(bearing, up) {
  const S = scope.resolve('sky_sun').value, f = [0, 1, 2].map(i => scope.resolve('sky_f' + i).value), t = scope.resolve('sky_lut').value, b = bearing * Math.PI / 180, e = up * Math.PI / 180;
  const flat = Math.hypot(S[0], S[2]), x = (S[0] * Math.cos(b) - S[2] * Math.sin(b)) / flat, z = (S[0] * Math.sin(b) + S[2] * Math.cos(b)) / flat, C = Math.cos(e) * flat * Math.cos(b) + Math.sin(e) * S[1];
  const u = Math.abs(b) / Math.PI * 47, v = Math.sqrt(e / (Math.PI / 2)) * 31, i = Math.min(46, u | 0), j = Math.min(30, v | 0);
  const at = (c, half) => { const q = (I, J) => t.levels[0][((J + half) * 48 + I) * 4 + c] / 1000, m = (a, b, k) => a + (b - a) * k; return m(m(q(i, j), q(i + 1, j), u - i), m(q(i, j + 1), q(i + 1, j + 1), u - i), v - j); };
  const bay = .5 + .5 * x, w = (.55 + .2 * bay * bay) * Math.exp(-Math.sin(e) * (15 - 3 * bay)), k = ((1 + Math.cos(b)) / 2) ** 6;
  return { sky: [0, 1, 2].map(c => (at(c, 0) * .0596831 * (1 + C * C) + at(c, 32) * Math.min(3.2, realSky.phaseM(C))) * (1 - w) + f[0][c] * 1.08 * w), haze: [0, 1, 2].map(c => f[0][c] + Math.cos(b) * f[1][c] + k * f[2][c]) };
}
const meets = () => Math.max(...[0, 30, 60, 90, 120, 180, -45, -90, -150].map(b => { const q = seen(b, 0); return Math.max(...q.sky.map((v, c) => Math.abs(v / q.haze[c] - 1))); }));
const clock = (() => { const nav = fs.readFileSync(__dirname + '/../src/nav.js', 'utf8'), lines = nav.split('\n').filter(l => /^  const (HOUR|clock) = /.test(l)).join('\n'); let at = 0; const f = new Function('Nav', 'Weather', 'performance', lines + '\nreturn clock;')({}, Weather, { now: () => at }); return minutes => { at = minutes * 6e4; return f(); }; })();
ok('the clock starts at 1:20 under the clear sky', clock(0) === '1:20' && clock(3) === '1:23');
Ads.plane.enabled = true;
Weather.prepare(app);
Weather.prepare(app);
ok('dry glass is ready before cabin warm-up', scope.resolve('cb_rain').value === 0);
// The shortcut is live during shader warm-up. A delayed click must not overwrite the saved sky.
const main = fs.readFileSync(__dirname + '/../src/main.js', 'utf8');
const pending = [], saved = {}, button = { classList: { add() {}, remove() {} }, setAttribute() {} };
const press = new Function('window', 'Weather', '$', 'setTimeout', 'requestAnimationFrame', 'store', 'toast', 'reduce',
  main.slice(main.indexOf('  let changing ='), main.indexOf('  // Mending:')) + '\nreturn () => weather(Weather.next());')(
  win, Weather, () => button, f => pending.push(f), f => f(), { set(k, v) { saved[k] = v; } }, () => {}, false);
press();
ok('V during warm-up queues no weather or preference change', !pending.length);
Weather.init(app);
ok('to remember the clear sky changes nothing', now() === before && !shaded.length);
ok('the game begins in clear weather, on a dry road', Weather.name === 'clear' && Weather.wet === 0);
(async () => {
Weather.set('snow');
ok('a weather there is not is not taken', Weather.name === 'clear' && now() === before);
Weather.set(Weather.next());
const mSun = scope.resolve('sky_sun').value, mF2 = scope.resolve('sky_f2').value;
const toward = reflected(...mSun), away = reflected(-mSun[0], mSun[1], -mSun[2]);
ok('morning waves facing the sun catch a warmer glow than waves facing away',
  toward[0] > away[0] + .4 && toward[0] - away[0] > 2 * (toward[2] - away[2]));
ok('morning mist comes first after clear: more than 1000 m to see (mist, not fog) and less than 2000, real 08:30 PST sun over the bay, warm forward haze, no shadow pass', Weather.name === 'morning' && Sky.flat && Weather.wet === 0 && Weather.night === 0 && mSun[2] > .95 && mSun[1] > .15 && mSun[1] < .21 && 3.912 / mSun[3] > 1000 && 3.912 / mSun[3] < 2000 && mF2[0] > mF2[2] * 1.8 && sun.intensity === 0 && sun.shadowUpdateMode === 0);
// The table is the same left and right of the sun, the pale band of SKYCOL is not: some 6 % are left, two or three steps of 255
ok('in the morning the sky meets the haze at the horizon, all round', meets() < .07, meets().toFixed(3));
ok('at half past eight', clock(0) === '8:30');
await Weather.set(Weather.next());
ok('at four, and a drive of five minutes counts', clock(0) === '4:00' && clock(5) === '4:05');
{ const q = seen(90, 0).haze; ok('across the low sun the haze is pale, not teal', q[0] > .9 * q[2] && q[1] < 1.1 * q[2], q.map(v => v.toFixed(2)).join(' ')); }
ok('golden hour comes after the morning', Weather.name === 'golden' && !Sky.flat && Weather.wet === 0);
const gSun = scope.resolve('sky_sun').value, gCol = scope.resolve('sky_sunRGB').value, gCube = scope.resolve('sky_env').value.levels;
ok('golden sun is low in the west and warm', gSun[1] > .12 && gSun[1] < .18 && gSun[0] < -.95 && gCol[0] > gCol[2] * 2.5, gSun.slice(0, 3).map(v => v.toFixed(3)).join(' '));
ok('golden hour keeps real sun shadows and swaps its own baked light', sun.shadowUpdateMode === 2 && sun.intensity > 3 && swapped.at(-1) === 'buf:light_golden' && aimed.length === 1 && swept.length === 1);
ok('golden mirror has all 8 levels and 6 faces', gCube.length === 8 && gCube.every(l => l.length === 6) && gCube[7][0].length === 4);
const goldenSun = Sky.sunny;
ok('lt_night is off in golden hour', Weather.night === 0 && scope.resolve('lt_night').value === 0);
Weather.set(Weather.next());
ok('night comes after golden hour: dark sky, no sun, lit windows on', Weather.name === 'night' && Weather.night === 1 && scope.resolve('lt_night').value === 1 && Sky.flat && sun.intensity === 0 && sun.shadowUpdateMode === 0 && scope.resolve('lt_zen').value[2] < .15 && scope.resolve('lt_zen').value[2] > scope.resolve('lt_zen').value[0]);
const west = seen(0, 3).sky, pale = seen(0, 14).sky, east = seen(180, 3).sky;
ok('half an hour after sunset the west is orange low down', west[0] > 1.5 * west[2] && west[0] > 2.5 * east[0], west.map(v => v.toFixed(2)).join(' '));
ok('blue again 14 degrees up', pale[2] > pale[0], pale.map(v => v.toFixed(2)).join(' '));
ok('and none of it in the east', east[2] > 1.4 * east[0] && Math.abs(seen(180, 0).haze[0] - .082) < .001, east.map(v => v.toFixed(2)).join(' '));
ok('at night the sky meets the haze', meets() < .03, meets().toFixed(3));
ok('at half past five, and nobody tows a banner', clock(0) === '5:30' && !Ads.plane.enabled);
ok('the road is dry at night', Weather.wet === 0 && scope.resolve('wx_wet').value === 0);
ok('at night the bay reflects a bright horizon and dark sky overhead', reflectsSky());
await Weather.set('golden');
ok('back from night restores golden exposure without another sweep or probe upload',
  Sky.sunny === goldenSun && Sky.sunny() > 0 && !Sky.flat && swept.length === 1 && swapped.length === 1 &&
  scope.resolve('sky_env').value.levels === gCube && scope.resolve('lt_night').value === 0);
Weather.set('night');
Weather.set(Weather.next());
ok('beads on the glass at wet night', scope.resolve('cb_rain').value === 1);
ok('wet night keeps a little of the afterglow, and its sky meets the haze', meets() < .03 && seen(0, 3).sky[0] < .75 * west[0]);
ok('wet night keeps its own reflected sky gradient', reflectsSky());
ok('wet night pairs night and rain with dimmer drops and no sun', Weather.name === 'wetnight' && Weather.night === 1 && Weather.wet === 1 && Sim.wet && scope.resolve('lt_night').value === 1 && scope.resolve('wx_wet').value === 1 && added[0].enabled && added[0].mesh.material.p.wx_sky[0] < .5 && sun.intensity === 0 && sun.shadowUpdateMode === 0);
Weather.set(Weather.next());
const fog = scope.resolve('sky_sun').value;
ok('in fog nobody tows a banner either', !Ads.plane.enabled && clock(0) === '1:20');
ok('fog: less than 1000 m to see, more than 200', 3.912 / fog[3] < 1000 && 3.912 / fog[3] > 200, Math.round(3.912 / fog[3]) + ' m');
ok('the sun stays where it is, but does not shine', fog.slice(0, 3).join() === BASE.sky_sun.slice(0, 3).join() && sun.intensity === 0 && Sky.sunny() === 0);
ok('no shadow map is drawn for it', sun.shadowUpdateMode === 0);
const cube = scope.resolve('sky_env').value.levels, sky = scope.resolve('sky_lut').value.levels[0];
ok('the mirror has all its levels and faces', cube.length === 8 && cube.every(l => l.length === 6) && cube[7][0].length === 4);
let odd = 0;
for (const face of cube[0]) for (let o = 0; o < face.length; o += 4) {
  const k = 8 - 7 * face[o + 3] / 255, [r, g, b] = [0, 1, 2].map(c => (face[o + c] / 255 * k) ** 2);
  if (!(r <= g + .02 && g <= b + .02 && b < r * 1.3)) odd++;
}
ok('the mirror is grey, a shade blue, at every point', odd === 0, odd);
let low = 1e9, high = 0;
for (let j = 0; j < 32; j++) for (let i = 0; i < 48; i++) {
  const up = (j / 31) ** 2 * Math.PI / 2, C = Math.cos(up) * Math.cos(i / 47 * Math.PI) * Math.hypot(.8, .4) + Math.sin(up) * .447, v = sky[(j * 48 + i) * 4 + 1] / 1000 * .0596831 * (1 + C * C);
  low = Math.min(low, v); high = Math.max(high, v);
}
ok('the sky is the same all round and lighter overhead', Math.abs(low - 1.34) < .01 && Math.abs(high - 1.70) < .01, low.toFixed(2) + ' to ' + high.toFixed(2));
ok('the bay mirrors the grey sky', bay.p.uSky.data !== 'sky of its own');
ok('a single disabled mesh is ready to warm before it rains', added.length === 1 && !added[0].enabled);
const fogBay = bay.p.uSky.data, fogHorizon = bay.p.far_high.data;
ok('fog turns the reflected gradient the other way up', reflectsSky());
ok('leaving wet night for fog clears dry-preset glass', scope.resolve('cb_rain').value === 0);
ok('the road is dry in fog', Weather.wet === 0 && scope.resolve('wx_wet').value === 0);
Weather.set(Weather.next());
ok('rain puts beads back on the glass', scope.resolve('cb_rain').value === 1);
ok('rain: the road is wet, and one sees farther than in fog', Weather.name === 'rain' && Sim.wet && Weather.wet === 1 && scope.resolve('wx_wet').value === 1 && 3.912 / scope.resolve('sky_sun').value[3] > 2000);
const rainBay = bay.p.uSky.data, rainHorizon = bay.p.far_high.data;
ok('rain reflects its own overcast sky', reflectsSky());
ok('rain darkens the bay and the distant towers together', rainBay.levels[0][0] < fogBay.levels[0][0] && rainHorizon[0] < fogHorizon[0]);
Weather.set('fog');
ok('fog returns to the same sky textures', bay.p.uSky.data === fogBay && bay.p.far_high.data === fogHorizon);
Weather.set('rain');
ok('rain reuses its own horizon', bay.p.uSky.data === rainBay && bay.p.far_high.data === rainHorizon);
const drops = added[0], eye = { x: 0, y: 2, z: 0 };
ok('the drops are one mesh, and their corners fit numbers of two bytes', added.length === 1 && drops.enabled && drops.mesh.mesh.last < 65536, drops.mesh.mesh.n);
for (let i = 0; i < 60; i++) { eye.x += 15 / 60; Weather.step(1 / 60, eye); }
ok('they are drawn by the program of the lamps, marked as drops', drops.mesh.mesh.marked);
const p = drops.mesh.material.p, way = p.wx_way;
ok('to one who drives they come from ahead, and still fall', way[0] < -.2 && way[1] < -.08, way.map(v => v.toFixed(2)).join(' '));
ok('they fall 5.5 m a second', Math.abs(p.wx_fell[1] + 5.5) < .1, p.wx_fell[1].toFixed(2));
// At 15 m/s along x the same drop streaks much farther across the side
// window than the windscreen. Evaluate the shader's exposure on both rays.
const gain = new Function('d', 'inv', 'const min = Math.min; return ' + (Weather.DROP.match(/fade \*= ([^;]+)/)?.[1] || '1'));
const front = Math.hypot(way[1], way[2]), side = Math.hypot(way[0], way[1]);
const light = (span, d) => span * gain(d, 1 / (span * d));
ok('a long streak carries the same light as a short one', side > 2 * front &&
  [3.5, 6].every(d => Math.abs(light(side, d) / light(front, d) - 1) < .03));
ok('looking into the rain keeps the normal exposure', light(front, 4) === front && gain(4, 1e4) === 1);
// Switching from the chase camera to the seat moves the eye down and forward
// in one picture. The rain should still pass a moving car at the same speed.
for (const hz of [30, 60, 120]) {
  const dt = 1 / hz, v = [0, 0, -12];
  for (let i = 0; i < hz; i++) { eye.z += v[2] * dt; Weather.step(dt, eye); }
  const before = p.wx_way;
  eye.y -= 1; eye.z -= 6;
  Weather.step(dt, eye, true, v);
  ok('the seat change keeps the falling streak at ' + hz + ' Hz',
    p.wx_way[1] < -.12 && p.wx_way.every((u, i) => Math.abs(u - before[i]) < .001), p.wx_way.map(x => x.toFixed(3)).join(' '));
  eye.y += 1;
}
ok('from the seat the drops fall round the eye', Math.hypot(...p.wx_ahead) === 0);
win.SOMA = { P: { x: eye.x, z: eye.z - 7 } };
Weather.step(1 / 60, eye);
ok('from behind the car they fall before the camera, round the car', Math.abs(p.wx_ahead[2] + 7) < .001 && p.wx_ahead[0] === 0);
delete win.SOMA;
bridge = true;
for (let i = 0; i < 90; i++) Weather.step(1 / 60, eye);
ok('none under a bridge', drops.mesh.material.p.wx_much < .01);
bridge = false;
Weather.set('wetnight');
Weather.step(1 / 60, eye, false, [0, 0, -12]);
ok('starting wet night in the open uses the current speed and sky', p.wx_much > .79 && p.wx_way[2] > .27);
bridge = true;
Weather.set('rain');
Weather.step(1 / 60, eye);
ok('a shower starts under cover without a flash of rain', p.wx_much === 0);
await Weather.set(Weather.next());
ok('the clear horizon is restored', bay.p.far_high.data === 'clear horizon');
ok('and back: every number and picture is the one it was', now() === before && sun.intensity === 5 && sun.shadowUpdateMode === 2 && Weather.wet === 0 && Weather.night === 0 && scope.resolve('wx_wet').value === 0 && scope.resolve('lt_night').value === 0 && !Sky.flat && bay.p.uSky.data === 'sky of its own' && swapped.at(-1) === 'buf:light' && swept.length === 2);
ok('and no drops', !drops.enabled && added.length === 1);
ok('the light in the shade as well', shaded.at(-1)[0] === Light.plain.sky && shaded.at(-1)[1] === Light.plain.sun);
ok('normal traffic spacing returns after rain', Sim.wet === false);
win.SOMA_WET = true;
for (const sky of ['golden', 'night', 'wetnight', 'fog', 'rain', 'clear']) {
  await Weather.set(sky);
  const falling = sky === 'rain' || sky === 'wetnight';
  ok('the margins stay beaded after a shower under ' + sky, scope.resolve('cb_rain').value === 1);
  ok('drops only fall under a rain sky', drops.enabled === falling);
  ok('the light of golden hour stays in golden hour: ' + sky, swapped.at(-1) === (sky === 'golden' ? 'buf:light_golden' : 'buf:light'));
  ok('after rain keeps its own surface and longer gaps under ' + sky, Sim.wet && Weather.wet === 1 && scope.resolve('wx_wet').value === +falling);
}
const count = swapped.length, late = Weather.set('golden');
Weather.set('night');
await late;
ok('a late golden bake cannot replace night', !Sky.sunny() && Weather.night === 1 && swapped.length === count);
win.READY = 1;
press(); press();
ok('only one change can be pending after startup', pending.length === 1);
await pending.shift()?.();
ok('the first accepted press advances from the selected night sky', Weather.name === 'wetnight' && saved['soma-weather'] === 'wetnight');
await round();
process.exit(bad ? 1 : 0);
})();

// Once more with the real sky, the real baked light and the engine's own textures, over a town of four roofs and a tree: clear weather after any sky, and after any two, is the clear weather of the
// start, in every number and on the graphics chip. The chip is a list here; what it is sent is copied, and a texture sent without a source is nought, as WebGL makes it
async function round() {
  const vm = require('vm'), real = await import('playcanvas'), chip = new Map(), vars = new Map(), blank = [];
  const scope = { resolve: n => { if (!vars.has(n)) vars.set(n, { value: null, setValue(v) { this.value = v; } }); return vars.get(n); } };
  const copy = l => Array.isArray(l) ? l.map(copy) : l && l.slice();
  const dev = {
    scope, _vram: { tex: 0, texture: 0 }, maxTextureSize: 4096, maxCubeMapSize: 4096, maxVolumeSize: 2048, isWebGL2: true, texturesToUpload: new Set(), textures: [], onTextureCreated() { }, onTextureDestroyed() { }, _isHTMLElementInterface: () => false, _isBrowserInterface: () => false,
    createTextureImpl: () => ({ propertyChanged() { }, destroy() { }, uploadImmediate(d, t) { if (!t._levels[0]) blank.push(t.name); chip.set(t, t._levels[0] ? copy(t._levels) : [new Uint16Array(t.width * t.height * 4)]); t._needsUpload = false; } }),
  };
  const roof = {}, leaf = {}, box = (x, z, w, d, y) => [[x, y, z, x + w, y, z, x + w, y, z + d, x, y, z + d], [0, 1, 2, 0, 2, 3]], yes = [box(10, 10, 20, 15, 12.345), box(50, 14, 18, 30, 31.07), box(12, 60, 40, 12, 7.9), box(80, 70, 9, 9, 58.21)].map(([p, i]) => ({ material: roof, mesh: { getPositions: o => o.push(...p), getIndices: o => o.push(...i) } }));
  yes.push({ material: leaf, mesh: { getPositions: o => o.push(40, 6.3, 50, 0, 0, 0, 41.5, 7.1, 51, 0, 0, 0), getIndices() { } } });
  const sun = { ...{ intensity: 5, shadowUpdateMode: 2 }, color: { r: 1, g: .95, b: .85, set(r, g, b) { this.r = r; this.g = g; this.b = b; } } }, bay = { p: { uSky: { data: [1, 2, 3] }, far_high: { data: [4, 5, 6] } }, getParameter(n) { return this.p[n]; }, setParameter(n, data) { this.p[n] = { data }; } };
  const app = { graphicsDevice: dev, root: { addChild() { }, findByName: n => n === 'yes' ? { render: { meshInstances: yes } } : { light: sun }, findComponents: () => [{ meshInstances: [{ material: bay }] }] } };
  const bake = k => { // what scripts/pack.mjs hands over, small, with other numbers for each hour
    const d = { x0: -60, z0: -60, gs: 4, gw: 70, gh: 60, ws: 8, ww: 32, wh: 28, wl: 8, tw: 9, th: 8, ps: 8, pw: 32, ph: 28, by: 'x'.repeat(16) }, head = Buffer.from(JSON.stringify(d)), list = [d.gw * d.gh * 2, d.ww * d.wh * d.wl * 2, d.tw * d.th, d.pw * d.ph * 16], at = 4 + (head.length + 3 & ~3), o = new Uint8Array(at + list.reduce((a, b) => a + b));
    new Uint32Array(o.buffer, 0, 1)[0] = head.length; o.set(head, 4);
    let q = at; list.forEach((n, l) => { for (let i = 0; i < n; i++) o[q++] = (i * 7 + k * 53 + l * 11) % (l === 2 ? 64 : 251); });
    return o.buffer;
  };
  const pc = { ...real, Mesh, Entity, ShaderMaterial: Material, BoundingBox: class { }, Vec3: class { }, MeshInstance: class { constructor(mesh, material) { Object.assign(this, { mesh, material }); } } };
  const Tex = { sent: t => { if (!t._needsUpload) t.releaseSources(); return t; } }, Load = { light: Promise.resolve([bake(0)]), model: async n => bake(n === 'light' ? 0 : 1) }, City = { mats: { roof, leaf }, drop() { }, free() { }, h: (x, z) => 2 + x * .01 + z * .003 }, Sim = {}, Ads = { plane: { enabled: true } }, W = { pc, Tex, Load, City, OwnShade: { glsl: () => '' }, Street: { lights: [30, 10, 30, 1] }, TextDecoder, performance, console, setTimeout };
  W.window = W; vm.createContext(W);
  const [Light, Sky] = ['light', 'sky'].map(f => vm.runInContext(fs.readFileSync(__dirname + '/../src/' + f + '.js', 'utf8') + '\n;' + (f === 'sky' ? 'Sky' : 'Light'), W));
  await Load.light; await null;
  for (const gen of [() => Light.build(app), () => Light.probes(dev)]) { const g = gen(); let v; while (!(v = g.next()).done) await v.value; }
  const city = (() => { const g = Sky.cityMap(app, false); let v; while (!(v = g.next()).done); return v.value; })(), N = Sky.at(26.55, 198.38), set = (n, v) => scope.resolve(n).setValue(v);
  N.fit.forEach((f, i) => set('sky_f' + i, f));
  const first = { sky_sun: [...N.sun, N.haze], sky_sunRGB: N.sunColor, sky_amb: N.amb, sky_ground: N.farGround, lt_hor: N.hor, lt_zen: N.zen, sky_lut: new real.Texture(dev, { name: 'sky', width: 2, height: 1, format: real.PIXELFORMAT_RGBA16F, mipmaps: false, levels: [new Uint16Array(8).fill(5)] }), sky_env: { name: 'env' }, sky_city: city.tex, sky_L: N.sun };
  for (const n in first) set(n, first[n]);
  Light.shade(dev, N.amb, N.back);
  Sky.aim = S => { Sky.sunDir = S; set('sky_L', S); };
  const win = {}, Weather = new Function('Look', 'Load', 'pc', 'Light', 'Sky', 'Sim', 'Ads', 'window', 'innerWidth', 'innerHeight', fs.readFileSync(__dirname + '/../src/weather.js', 'utf8') + '\nreturn Weather;')({ glowing: () => new Material() }, Load, pc, Light, Sky, Sim, Ads, win, 390, 844);
  Weather.prepare(app); Weather.init(app); Sim.wet = false;
  const places = []; for (let x = -60; x < 200; x += 9) for (let z = -60; z < 150; z += 9) places.push([x, z]);
  const state = () => {
    const o = {}, put = (n, v) => { o[n] = v; }; for (const [n, q] of vars) { const v = q.value; put(n, v && chip.has(v) ? copy(chip.get(v)) : v && v.length ? Array.from(v) : v); }
    put('sun', [sun.intensity, sun.shadowUpdateMode, sun.color.r, sun.color.g, sun.color.b]); put('Sky', [Sky.sunDir, Sky.sunColor, Sky.skyLight, !!Sky.flat].map(v => Array.from(v.length ? v : [v]))); put('Light', [Light.plain.sky, Light.plain.sun]); put('bay', [bay.p.uSky.data, bay.p.far_high.data]);
    put('places', places.map(([x, z]) => [Sky.sunny(x, z), Light.open(x, z), Light.tint(x, z)])); put('rest', [Weather.name, Weather.wet, Weather.night, Sim.wet, Ads.plane.enabled]); return o;
  };
  const start = state(), tall = real.FloatPacking.half2Float ? real.FloatPacking.half2Float : h => { const e = h >> 10 & 31, m = h & 1023; return (h & 32768 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * m / 1024); };
  const other = now => { // names of what differs. How high a shadow reaches is worked out again from heights kept in steps of 3 mm, and the texture holds steps of up to 3 cm: one of those is let be
    const out = []; for (const n of new Set([...Object.keys(start), ...Object.keys(now)])) {
      if (n === 'sky_city') { const a = start[n][0], b = now[n][0]; let far = 0, rest = 0; for (let i = 0; i < a.length; i++) if ((i & 3) < 2) far = Math.max(far, Math.abs(tall(a[i]) - tall(b[i]))); else if (a[i] !== b[i]) rest++; if (far > .035 || rest) out.push(`sky_city (${far.toFixed(2)} m, ${rest} others)`); }
      else if (require('util').isDeepStrictEqual(start[n], now[n]) === false) out.push(n);
    } return out;
  };
  ok('the small town has sun and shade, and its map is on the chip', new Set(start.places.map(p => p[0])).size > 1 && start.sky_city[0].some(v => v), start.sky_city[0].length / 4);
  const skies = Weather.NAMES.filter(n => n !== 'clear'), wrong = []; let tried = 0;
  for (const a of skies) for (const b of [null, ...skies]) {
    if (a === b) continue;
    await Weather.set(a); if (a === 'golden') { const g = state(); if (!g.sky_city[0].some((v, i) => (i & 3) === 2 && v) || g.sky_city[0].every((v, i) => v === start.sky_city[0][i])) wrong.push('golden has no map of its own'); }
    if (b) await Weather.set(b); await Weather.set('clear'); tried++;
    const d = other(state()); if (d.length) wrong.push([a, b].filter(Boolean).join(', ') + ': ' + d.join(' '));
  }
  ok('clear after every other sky, and after every two, is the clear of the start', tried === 36 && !wrong.length, tried + ' ways' + (wrong.length ? '\n     ' + wrong.slice(0, 8).join('\n     ') : ''));
  ok('no texture is sent without a picture', !blank.length, blank.slice(0, 3).join(' '));
}
