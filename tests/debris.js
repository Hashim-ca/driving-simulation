// What a collision throws about: node tests/debris.js
// Blows of 5, 15, 30 and 45 mph against a standing car. How much falls, how far it gets, and that all of it comes to rest on the road, flat, and costs nothing from then on.
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const box = vm.createContext({ Math, console, Float32Array, Uint8Array, Uint16Array, Int8Array, Map, Array, Object, Number, String, JSON, Infinity, NaN, isFinite });
box.window = box; vm.runInContext(read('damage.js') + '\n;window.Damage = Damage;', box); vm.runInContext(read('debris.js'), box);
const { Damage, Debris } = box;

let bad = 0;
const ok = (what, right, more = '') => { if (!right) bad++; console.log((right ? 'ok    ' : 'FAIL  ') + what + (more === '' ? '' : '   ' + more)); };
const slope = (x, z) => .02 * x - .015 * z; // a road with a camber, on a hill

function wreck(v) { // a car that has just met something at v m/s
  const D = Damage.make('coupe'), car = { p: [0, .46, 0], v: [0, 0, 0], o: [0, 0, 0], wheels: [], w: { ground: slope }, D };
  D.whole = false; Object.assign(D.at, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: -v, w: 0, set: true });
  return { D, car };
}
const nothing = () => { const s = Debris.state(); for (let i = 0; i < s.count; i++) s.LIES[i] = 1; return s.count; };
const median = a => a.sort((p, q) => p - q)[a.length >> 1];

const eye = { x: 0, z: 5 }, dt = 1 / 60;
const reach = {};
for (const mph of [5, 15, 30, 45]) {
  const v = mph / 2.237, { D, car } = wreck(v); Debris.step(dt, car, null, eye); const from = nothing();
  D.hit({ x: 0, y: .5, z: -2.28, nx: 0, ny: 0, nz: 1, v, energy: .5 * 1640 * v * v * .97, slide: 0, what: 'car', half: .8, over: 1 });
  const fell = Debris.state().count - from; let t = 0;
  while (t < 14) { Debris.step(dt, car, null, eye); t += dt; if (!Debris.state().moving) break; }
  const s = Debris.state(), far = []; let off = 0, steep = 0, nan = 0;
  for (let i = from; i < s.count; i++) {
    const [x, y, z] = [s.P[i * 3], s.P[i * 3 + 1], s.P[i * 3 + 2]], q = s.Q.subarray(i * 4, i * 4 + 4);
    if (!(x + y + z < 1e9)) nan++; if (Math.abs(y - slope(x, z)) > s.HALF[i * 3 + 1] + .004) off++;
    if (Math.abs(1 - 2 * (q[0] ** 2 + q[2] ** 2)) < .93) steep++; far.push(Math.hypot(x, z + 2.28));
  }
  reach[mph] = far.length ? median(far) : 0;
  console.log(`${mph} mph: ${fell} pieces, half of them within ${reach[mph].toFixed(1)} m, the last at rest after ${t.toFixed(1)} s`);
  if (mph === 5) ok('at 5 mph no more than a flake and a little dirt', fell <= 6, fell); else ok(`at ${mph} mph something falls`, fell > 12, fell);
  ok('all of it at rest', !s.moving && t < 13); ok('nothing hangs in the air or sinks', !off && !nan, off + nan); ok('it lies on its flat side', steep <= fell * .03, steep);
}
ok('the harder the blow, the farther it flies', reach[45] > reach[30] && reach[30] > reach[15]);

{ // a side window: a heap straight below it
  const { D, car } = wreck(0); Debris.step(dt, car, null, eye); const from = nothing();
  Damage.on('glass', D, { pane: 3, much: 1, x: 1, y: .95, z: 0, what: 'car' }); for (let i = 0; i < 180; i++) Debris.step(dt, car, null, eye);
  const s = Debris.state(), out = []; for (let i = from; i < s.count; i++) out.push(s.P[i * 3] - D.shape.w); ok('crumbs of a side window lie below it', out.length > 200 && median(out) > -.1 && median(out) < .6, `${out.length}, ${median(out).toFixed(2)} m from the door`);
}
{ // the store is full: the oldest make room, nothing grows
  const { D, car } = wreck(5); for (let k = 0; k < 12; k++) { Damage.on('glass', D, { pane: 1, much: 1, x: 0, y: 1, z: 1, what: 'car' }); Debris.step(dt, car, null, eye); } ok('never more than 1000 pieces', Debris.state().count <= 1000, Debris.state().count);
  // the quickest of several rounds: other programs may be at work on this machine
  const quickest = (rounds, n) => { let best = 1e9; for (let r = 0; r < rounds; r++) { const t = process.hrtime.bigint(); for (let i = 0; i < n; i++) Debris.step(dt, car, null, eye); best = Math.min(best, Number(process.hrtime.bigint() - t) / 1e6 / n); } return best; };
  const busy = quickest(6, 5); ok('a step with 1000 pieces in the air is short', busy < 4, busy.toFixed(2) + ' ms');
  for (let i = 0; i < 900; i++) Debris.step(dt, car, null, eye);
  const idle = quickest(20, 100); ok('once they lie they cost next to nothing', idle < .05, idle.toFixed(4) + ' ms');
}
if (bad) { console.log(`FAILED: ${bad}`); process.exit(1); }
console.log('debris: all well');
