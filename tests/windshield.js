// Exercise the cabin's actual wipe uniform and sound cue without a graphics device.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/cabin.js'), 'utf8');
const run = new Function('Cabin', 'dev', 'glass', 'Light', 'calm', 'clamp', 'strip', 'bare',
  source.slice(source.indexOf('const FULL ='), source.indexOf('let tick = 0, turn')) + 'return wiper;');

function ride(calm = false) {
  const cabin = {}, rain = { value: 1 }, P = { speed: 0, x: 0, z: 0 };
  let sky = 1, wipe;
  const step = run(cabin, { scope: { resolve: () => rain } }, { setParameter(k, v) { if (k === 'cb_wipe') wipe = v; } },
    { open: () => sky }, calm, (v, a, b) => Math.max(a, Math.min(b, v)), () => {}, true);
  return (speed, frames, hz = 60, open = 1, wet = 1) => {
    P.speed = speed; sky = open; rain.value = wet;
    for (let i = 0; i < frames; i++) step(1 / hz, P);
    return { load: wipe[2], angle: Math.atan2(wipe[1], wipe[0]), cues: cabin.wipes };
  };
}

function near(a, b) { assert.ok(Math.abs(a - b) < 1e-8, a + ' vs ' + b); }
const drive = ride();
near(drive(0, 60).load, 1);
near(drive(10, 60).load, 2 + 4.7 / 5.5);
near(drive(-5, 60).load, 3 + 2.35 / 5.5);
near(drive(-15, 60).load, 3 + 2.35 / 5.5);
near(drive(20, 60, 60, .12).load, 3 + 2.35 / 5.5);
near(drive(0, 60, 60, .195).load, 3.5 + 2.35 / 5.5);
near(drive(20, 1, 60, 1, 0).load, 0);
assert.deepEqual(ride(true)(30, 600), { load: 2, angle: 0, cues: 0 });

for (const hz of [20, 30, 60, 120]) for (const speed of [0, 12, 25, 40]) {
  const move = ride(), fill = 5 / (1 + speed * .47 / 5.5);
  let n = 0, p;
  do { p = move(speed, 1, hz); n++; } while (!p.cues && n < 6 * hz);
  assert.ok(Math.abs(n / hz - fill) <= 1 / hz + 1e-8);
  near(p.load, 5);
  near(p.angle, 0);
  for (let i = 1; i <= 1.4 * hz; i++) {
    const sweep = move(0, 1, hz, 0);
    near(sweep.angle, .845 * (1 - Math.cos(Math.PI * i / (.7 * hz))));
    assert.equal(sweep.cues, 1);
  }
  const rest = move(0, 1, hz, 0);
  assert.deepEqual(rest, { load: 0, angle: 0, cues: 1 });
  assert.equal(move(speed, n, hz).cues, 2);
}
console.log('windshield: signed exposure, shelter, reduced motion and both strokes at 20–120 Hz ok');
