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

// left and right feel the same around the middle, also when the thumb comes down near the edge of the screen, and full lock stays in reach on both sides
{ const s = new Touch.Steer(), at_ = (x0, d) => { s.down(x0, 90); s.move(x0 + d); return s.raw; }; ok('20 px to the left and to the right, thumb down 60 px from the edge', `${at_(60, -20).toFixed(3)} ${at_(60, 20).toFixed(3)}`, Math.abs(at_(60, -20) + at_(60, 20)) < .03); ok('  full lock to the left in reach', at_(60, -52), at_(60, -52) === -1); }

// 30, 60 and 120 pictures a second: the same movement gives the same wheel
{ const run = fps => { const s = new Touch.Steer(), car = at(0, 0, 0, 14), L = []; s.down(90, 90); for (let f = 1; f <= fps; f++) { s.move(90 + 50 * Math.sin(f / fps * 9)); s.read(1 / fps, car); if (f % (fps / 30) === 0) L.push(s.wish); } return L; }, A = run(120); let off = 0; for (const f of [30, 60]) run(f).forEach((w, i) => { off = Math.max(off, Math.abs(w - A[i])); }); ok('30, 60 and 120 pictures a second differ by', off.toFixed(4), off < .02); }

// Both camera views sample the same wheel. The hands ease into a turn, but a kerb or a jolt at the rim acts at once.
{
  const car = new Car({ ground: () => 0, surf: () => 0 }), hold = { steer: .5, brake: 1 };
  for (let i = 0; i < 12; i++) car.step(hold, 1 / 120);
  const first = car.handwheel();
  ok('wheel follows the turn without snapping to lock', first.toFixed(3), first > 0 && first < 9 * car.steer);
  for (let i = 0; i < 120; i++) car.step(hold, 1 / 120);
  const steady = car.handwheel();
  ok('held wheel settles at the model ratio', steady.toFixed(3), Math.abs(steady - 9 * car.steer) < .001);
  car.tug = .015; car.rim = .125;
  ok('immediate tug and optional rim kick', car.handwheel().toFixed(3), Math.abs(car.handwheel() - steady - .26) < 1e-6 && Math.abs(car.handwheel(true) - steady - .135) < 1e-6);
  car.reset(0, 0, 0);
  ok('reset centres the hands', car.handwheel(), car.handwheel() === 0);
}

// A move can carry the whole stroke. Only the first 5 px belong to the resting thumb.
{
  const G = { mid: 299, top: 703, way: Touch.reach(390, 844), foot: 844 }, stops = [];
  for (const hz of [30, 60, 120, 15]) {
    const car = new Car({ ground: () => 0, surf: () => 0 }), foot = new Touch.Foot();
    car.v[2] = -40 / 2.237;
    foot.down(258, 759, 0, G, car.speed);
    for (let i = 0; i < 600; i++) {
      if (i > 0 && i <= 8 && i % (120 / hz) === 0) foot.move(258, 759 - 36 * i / 8, i * 1000 / 120, car.speed);
      const q = foot.read(1 / 120, car);
      car.step({ steer: 0, gas: 0, brake: q.brake, hand: 0 }, 1 / 120);
      if (car.speed < .1) break;
    }
    stops.push(-car.p[2]);
    ok((hz === 15 ? 'one move' : hz + ' Hz') + ', brake after 36 px and metres to stop from 40 mph', foot.b.toFixed(3) + ' ' + stops.at(-1).toFixed(2), foot.b > .67 && foot.b < .72 && car.speed < .1);
  }
  const spread = Math.max(...stops) - Math.min(...stops);
  ok('metres between stops', spread.toFixed(2), spread < .5);

  const foot = new Touch.Foot(), car = { speed: 12, gear: 1 };
  foot.down(258, 759, 0, G, car.speed);
  foot.move(258, 764, 10, car.speed);
  ok('5 px still lets a held press squeeze', foot.read(.6, car).brake, foot.b === Touch.P.PRESS);
  foot.move(258, 783, 640, car.speed);
  ok('ease off 24 px in one move', foot.b.toFixed(3), foot.b > .14 && foot.b < .17);
  foot.up(650);
  ok('lift releases the brake', foot.read(DT, car).brake, foot.out.brake === 0);
}

// lifting and braking by itself: never in ordinary cornering, gently where the tires run out, and the driver's feet win at once
{ const Car_ = { constructor: Car, play: 0 }, side = (v, w) => v * v * Math.tan(w * Car.lock(v)) / 2.45 / 9.81; let early = 0, hard = 0, quick = 0;
  for (const v of [4, 7, 10, 13, 16, 22]) for (let w = .05; w <= 1; w += .05) { const s = new Touch.Steer(), car = { ...Car_, constructor: Car, speed: v }; s.raw = s.wish = w; let was = 0, F; for (let i = 0; i < 40; i++) { F = s.feet(DT, car, .4, 0, false); quick = Math.max(quick, F.drag - was); was = F.drag; } if (side(v, w) < .7 && (F.drag || F.gas < .4)) early++; hard = Math.max(hard, F.drag); }
  ok('steps in below .7 g', early + ' times', early === 0); ok('hardest brake of its own', hard.toFixed(2), hard <= .4); ok('  comes in over tenths of a second, a picture adds', quick.toFixed(3), quick < .03);
  const go = (gas, brake, full, place) => { const s = new Touch.Steer(), car = { constructor: Car, play: 0, speed: 16 }; s.raw = s.wish = .9; for (let i = 0; i < 40; i++) s.feet(DT, car, .4, 0, false, .9, 0, .5); const F = s.feet(DT, car, gas, brake, full, .9, 0, place); return F.drag === 0 && F.gas === gas; };
  ok('gone in the same picture: thumb up on Gas, full gas, brake', [go(.6, 0, false, .6), go(1, 0, true, 1), go(0, .5, false, -1)].join(' '), go(.6, 0, false, .6) && go(1, 0, true, 1) && go(0, .5, false, -1)); }

console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
