// Nobody but the driver turns the wheel: node tests/hands.js   (part of npm test)
// The steering gets the car's place and heading, so a pull towards a lane or a line through a corner could creep in there. It must not: the wish follows from the thumb and the speed alone.
const Touch = require('../src/touch.js'), Car = require('../src/car.js'), DT = 1 / 60;
let bad = 0; const ok = (what, value, good) => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what + ':', value); };
const at = (x, z, yaw, speed) => ({ p: [x, 0, z], yaw, speed, play: 0, skid: 0, o: [0, 0, 0], w: { surf: () => 0 }, constructor: Car });

// the thumb rests, or is off the glass, wherever the car stands and however it points
let most = 0;
for (const down of [false, true]) for (const v of [2, 7, 13, 25, 40]) for (let i = 0; i < 60; i++) {
  const s = new Touch.Steer(), car = at(i * 13 - 380, i * 7 - 220, i * .37, v); if (down) s.down(90, 78);
  for (let k = 0; k < 90; k++) most = Math.max(most, Math.abs(s.read(DT, car)));
}
ok('steering with the thumb at rest or lifted, 600 places', most, most === 0);

// the same thumb gives the same wheel in every place
let apart = 0;
for (const v of [6, 13, 25]) for (const way of [-60, -25, -8, 8, 25, 60]) {
  const runs = []; for (let i = 0; i < 24; i++) { const s = new Touch.Steer(), car = at(i * 31 - 380, i * 17 - 220, i * .9, v), L = []; s.down(90, 78); for (let k = 0; k < 60; k++) { s.move(90 + way * Math.min(1, k / 10)); L.push(s.read(DT, car)); } runs.push(L); }
  for (const L of runs) L.forEach((w, k) => { apart = Math.max(apart, Math.abs(w - runs[0][k])); });
}
ok('difference between places under the same thumb', apart, apart === 0);

// lifted: the wheel is straight again soon, and stays there
{ const s = new Touch.Steer(), car = at(0, 0, 0, 13); s.down(90, 78); s.move(150); for (let k = 0; k < 30; k++) s.read(DT, car); s.up(); let k = 0; while (Math.abs(s.read(DT, car)) > .01 && k < 60) k++; ok('seconds until the wheel is straight after letting go', (k * DT).toFixed(2), k * DT < .25); }

// an undamaged car on a level road runs straight by itself
{ const car = new Car({ ground: () => 0, surf: () => 0, h: () => 0, hits: () => null }); car.reset(0, 0, 0); for (let i = 0; i < 120 * 14; i++) car.step({ steer: 0, gas: .25, brake: 0, hand: 0 }, 1 / 120); const far = Math.abs(car.p[2]), side = Math.abs(car.p[0]); ok('metres off the line after ' + far.toFixed(0) + ' m without a hand', side.toFixed(3), far > 100 && side < far * .002); }

console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
