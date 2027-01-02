// Contrast in linear light, before the camera curve. Run: node tests/fogvisibility.js
'use strict';
const fs = require('fs'), assert = require('node:assert/strict');
const read = file => fs.readFileSync(__dirname + '/../src/' + file + '.js', 'utf8');
const weather = read('weather'), sky = read('sky'), far = read('far');
const see = +weather.match(/fog: \{ see: ([\d.]+)/)[1], sigma = +weather.match(/([\d.]+) \/ L.see/)[1] / see;
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Read the ordinary material's fog factor, including the fade into the far clip.
const factor = new Function('l', 'sky_sun', 'sky_far', 'exp', 'smoothstep', 'return ' + sky.match(/float a = (1\.0 - exp\(-l [^;]+);/)[1]);
for (const l of [0, 50, 100, 300, 600]) {
  const transmission = 1 - factor(l, { w: sigma }, 950, Math.exp, smoothstep);
  assert.ok(Math.abs(transmission - .02 ** (l / 600)) < .00001, l + ' m: ' + transmission);
}

// Compare one channel at a time. Even a completely dark tower at infinity should leave no outline.
const [, limit, colour] = sky.match(/else if \(sky_sun.w >= ([\d.]+)\) col = ([^;]+);/);
const dome = new Function('d', 'col', 'vOpen', 'skyHaze', 'mix', 'smoothstep', 'return ' + colour);
const tower = new Function('d', 'getExposure', 'pow', 'mix', 'smoothstep', 'return ' + far.match(/mix\(skyHaze\(v\), c, clear\) \* ([^;]+);/)[1]);
for (const [, name, range] of weather.matchAll(/(\w+): \{ see: (\d+)/g)) assert.equal(sigma * see / range >= +limit, name === 'fog', name);
for (const exposure of [1, 1.15, 1.2]) {
  const open = exposure ** -.8;
  for (const y of [0, .05, .12, .20, .30]) {
    const air = 1.3, background = dome({ y }, 1.6, open, () => air, mix, smoothstep);
    const gain = tower({ y }, () => exposure, Math.pow, mix, smoothstep);
    assert.ok(Math.abs(1 - air * gain / background) < 1e-6, 'skyline at ' + y);
  }
  assert.equal(dome({ y: 1 }, 1.6, open, () => 1.3, mix, smoothstep), 1.6 * open);
}
console.log('ok  fog: 2% at 600 m, sky meets distant towers across the exposure range');
