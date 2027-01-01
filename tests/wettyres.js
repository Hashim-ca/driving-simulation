// Matched runs over flat asphalt. Compare the three rolling sounds before the compressor (data/out_wettyres.md).
'use strict';
const fs = require('fs'), assert = require('node:assert/strict'), Car = require('../src/car.js'), { Offline, fft } = require('./webaudio.js');
const code = fs.readFileSync(process.argv[2] || __dirname + '/../src/audio.js', 'utf8'), SR = 48000, runs = [[20, 'map'], [30, 'map'], [45, 'map'], [60, 'map'], [45, 'uniform'], [45, 'seat']], end = 5 * runs.length;
function render(water) {
  let seed = 7;
  const math = Object.create(Math), win = {}, Weather = { name: 'clear', wet: 0 };
  math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const Sound = new Function('window', 'self', 'document', 'addEventListener', 'Math', 'Weather', code + '\nreturn Sound;')(win, win, {}, () => {}, math, Weather);
  const ctx = new Offline(2, end * SR, SR);
  Sound.start(false, ctx);
  const n = Sound._nodes();
  n.master.disconnect();
  for (const [g] of n.car.src[0]) if ([n.roar.g.p, n.hum.g.p, n.hiss.g.p].includes(g.gain)) g.connect(ctx.destination);
  const car = new Car({ ground: () => 0, surf: () => 0 }), eye = { x: 0, y: 1.6, z: 6 }, cam = { getPosition: () => eye, forward: { x: 0, y: 0, z: -1 } };
  // A wet stretch, then a two-metre puddle across the lane. The wheel centres cross it separately.
  let road = 0;
  const field = (x, z) => road || (-z >= 3.5 * car.speed && -z < 3.5 * car.speed + 2 ? water : 0);
  car.run = 0; car.on = 4;
  for (let i = 0; i < end * 60; i++) {
    const t = i / 60, [kmh, kind] = runs[Math.floor(t / 5)], seat = kind === 'seat', v = kmh / 3.6, s = t % 5;
    car.v[2] = -v; car.p[2] = -v * s;
    eye.y = seat ? .3 : 1.6; eye.z = car.p[2] + (seat ? .3 : 6);
    road = s >= .5 && s < 2.5 ? water : 0;
    Weather.wet = kind === 'uniform' ? road : water;
    car.w.wet = kind === 'uniform' ? null : field;
    for (const w of car.wheels) w.wet = car.w.wet ? field(w.x, car.p[2] + w.z) : 0;
    ctx.until(t);
    Sound.update(1 / 60, { car, cam, input: {}, state: 'drive' });
  }
  ctx.until(end);
  return ctx.res;
}
function energy(channels, start, stop) {
  const F = 2048, out = [0, 0, 0, 0], re = new Float64Array(F), im = new Float64Array(F);
  for (const x of channels) for (let a = Math.round(start * SR); a + F <= stop * SR; a += F / 2) {
    for (let i = 0; i < F; i++) re[i] = x[a + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / F));
    im.fill(0); fft(re, im);
    for (let i = 1; i < F / 2; i++) {
      const f = i * SR / F, q = f * f, p = re[i] ** 2 + im[i] ** 2;
      const r = 12194 ** 2 * q * q / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2));
      out[0] += p * r * r;
      const k = Math.round(3 * Math.log2(f / 1000));
      if (k === 0 || k === 3 || k === 6) out[1 + k / 3] += p;
    }
  }
  return out;
}
const dry = render(0), wet = render(1);
function compare(a, b) {
  const ref = energy(dry, a, b), change = energy(wet, a, b).map((p, i) => 10 * Math.log10(p / ref[i]));
  console.log(a.toFixed(1), ...change.map(v => v.toFixed(2)));
  return change;
}
console.log('start (s), wet minus dry in dB (A, then thirds at 1, 2 and 4 kHz)');
for (const [j, [kmh, kind]] of runs.entries()) {
  console.log(kmh, 'km/h', kind);
  const t = 5 * j, [level, mid, high, top] = compare(t + 1, t + 2.5);
  const [splash, low, , hiss] = compare(t + 3.5, t + 3.65), tail = compare(t + 4.6, t + 5);
  if (process.argv[2]) continue; // measure a historical build
  assert.ok(tail.every(v => Math.abs(v) < .1), 'back to dry');
  if (kind === 'seat') {
    assert.ok(level > 4 && level < 5 && mid > 3 && mid < 4, 'keep the cabin mix');
    continue;
  }
  assert.ok(level > 3 && level < 6 && Math.abs(mid) < 1.5, 'no midrange surge');
  assert.ok(high > 4 && high < 9 && top > high + 3 && (kmh < 30 || top > 11), 'bright spray');
  if (kind === 'map') assert.ok(splash > 1 && splash < level && hiss > low + 3, 'brief bright puddle');
}
