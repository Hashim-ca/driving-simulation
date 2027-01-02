// Matched wind alone at the car bus. Pass an older audio.js to print its levels without checking the fit.
'use strict';
const fs = require('fs'), assert = require('node:assert/strict'), Car = require('../src/car.js'), Damage = require('../src/damage.js'), { Offline } = require('./webaudio.js');
const code = fs.readFileSync(process.argv[2] || __dirname + '/../src/audio.js', 'utf8'), SR = 48000, speeds = [0, 20, 30, 40, 60, 80, 100, 120, 140];
// Restart each speed with identical gusts and noise so speed is the only changing input.
function render(open, kmh) {
  let seed = 7;
  const math = Object.create(Math), win = {};
  math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const Sound = new Function('window', 'self', 'document', 'addEventListener', 'Math', 'Damage', code + '\nreturn Sound;')(win, win, {}, () => {}, math, Damage);
  const ctx = new Offline(2, 4 * SR, SR);
  Sound.start(false, ctx);
  const n = Sound._nodes();
  n.master.disconnect();
  for (const [g] of n.car.src[0]) if (g.gain === n.wind.g.p) g.connect(ctx.destination);
  const car = new Car({ ground: () => 0, surf: () => 0 }), eye = { x: 0, y: .3, z: .3 }, cam = { getPosition: () => eye, forward: { x: 0, y: 0, z: -1 } };
  car.run = 0; car.on = 4; car.D = Damage.make('coupe'); car.D.whole = !open; car.D.glass[2] = open;
  car.v[2] = -kmh / 3.6;
  for (let i = 0; i < 240; i++) {
    car.p[2] -= car.speed / 60; eye.z = car.p[2] + .3;
    Sound.update(1 / 60, { car, cam, input: {}, state: 'drive' });
    ctx.until((i + 1) / 60);
  }
  let sum = 0;
  for (const ch of ctx.res) for (let i = (2) * SR; i < (4) * SR; i++) sum += ch[i] ** 2;
  return sum / (4 * SR);
}
const shut = speeds.map(v => render(0, v)), open = speeds.map(v => render(1, v)), excess = open.map((p, i) => p - shut[i]), db = p => 10 * Math.log10(p);
const target = [0, 8.25, 14.5, 17.25, 18.5, 20]; // Rossi & Nicolini, Table 1, mean rise from 40 km/h
console.log('km/h, shut and open dBFS RMS, opening power relative to 40 km/h (dB)');
for (const [i, speed] of speeds.entries()) console.log(speed, ...[db(shut[i]), db(open[i]), db(excess[i] / excess[3])].map(x => x.toFixed(2)));
if (!process.argv[2]) {
  assert.equal(open[0], 0);
  assert.equal(shut[2], 0);
  assert.ok(Math.abs(db(open[5] / shut[5]) - 11.25) < .5, 'keep the 80 km/h mix');
  assert.ok(excess.slice(1).every((p, i) => p > excess[i]));
  for (const [i, rise] of target.entries()) assert.ok(Math.abs(db(excess[i + 3] / excess[3]) - rise) < 2, speeds[i + 3] + ' km/h');
}
