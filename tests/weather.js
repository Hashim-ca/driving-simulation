// Does the weather leave the clear afternoon as it was, and is fog what it says? Runs src/weather.js against a made-up engine. Run: node tests/weather.js
'use strict';
const fs = require('fs');
const half = v => v * 1000; // numbers with three places in a list of whole ones
class Vec { constructor(name) { this.name = name; this.value = null; } setValue(v) { this.value = v; } }
const names = new Map();
const scope = { resolve: n => { if (!names.has(n)) names.set(n, new Vec(n)); return names.get(n); } };
class Texture { constructor(dev, o) { Object.assign(this, o); } }
const pc = { FloatPacking: { float2Half: half }, Texture, SHADOWUPDATE_NONE: 0 };
const BASE = { sky_f0: [.85, 1.18, 1.62], sky_f1: [-.9, -1.1, -1.3], sky_f2: [6.8, 7.4, 7.4], sky_sun: [-.8, .447, .4, 2.3e-4], sky_sunRGB: [5, 4.4, 3.6], sky_amb: [.6, .77, 1.06], sky_ground: [.3, .32, .35], lt_hor: [1.3, 1.6, 2], lt_zen: [.3, .6, 1.5], sky_lut: { name: 'lut' }, sky_env: { name: 'env' } };
for (const n in BASE) scope.resolve(n).setValue(BASE[n]);
const sun = { intensity: 5, shadowUpdateMode: 2 }, sunny = () => .7, shaded = [];
const bay = { p: { uSky: { data: 'sky of its own' } }, getParameter(n) { return this.p[n]; }, setParameter(n, data) { this.p[n] = { data }; } };
const app = { graphicsDevice: { scope }, root: { findByName: () => ({ light: sun }), findComponents: () => [{ meshInstances: [{ material: bay }] }] } };
const Light = { plain: { sky: [.6, .77, 1.06], sun: [7, 6, 5] }, shade: (dev, sky, light) => shaded.push([sky, light]) }, Sky = { sunDir: [-.8, .447, .4], sunny };
const Weather = new Function('pc', 'Light', 'Sky', fs.readFileSync(__dirname + '/../src/weather.js', 'utf8') + '\nreturn Weather;')(pc, Light, Sky);

let bad = 0;
const ok = (what, good, value = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, value); };
const now = () => JSON.stringify([...names].filter(([n]) => n in BASE).map(([n, v]) => [n, v.value]));
const before = now();
Weather.init(app);
ok('to remember the clear sky changes nothing', now() === before && !shaded.length);
ok('the game begins in clear weather, on a dry road', Weather.name === 'clear' && Weather.wet === 0);
Weather.set('snow');
ok('a weather there is not is not taken', Weather.name === 'clear' && now() === before);
Weather.set(Weather.next());
const fog = scope.resolve('sky_sun').value;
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
ok('the road is dry in fog', Weather.wet === 0 && scope.resolve('wx_wet').value === 0);
Weather.set(Weather.next());
ok('rain: the road is wet, and one sees farther than in fog', Weather.name === 'rain' && Weather.wet === 1 && scope.resolve('wx_wet').value === 1 && 3.912 / scope.resolve('sky_sun').value[3] > 2000);
Weather.set(Weather.next());
ok('and back: every number and picture is the one it was', now() === before && sun.intensity === 5 && sun.shadowUpdateMode === 2 && Weather.wet === 0 && scope.resolve('wx_wet').value === 0 && Sky.sunny === sunny && !Sky.flat && bay.p.uSky.data === 'sky of its own');
ok('the light in the shade as well', shaded.at(-1)[0] === Light.plain.sky && shaded.at(-1)[1] === Light.plain.sun);
process.exit(bad ? 1 : 0);
