// The driver's arms and legs stay whole numbers and the hands stay at the wheel, whatever the car does: cabin.js and lurch.js as they are, without a picture.
// Once a renamed spring made both arms vanish, and no other test saw it. Run: node tests/arms.mjs   (part of npm test)
import fs from 'fs';
import * as engine from '../node_modules/playcanvas/build/playcanvas.mjs';

const read = f => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const source = read('cabin.js'), end = source.lastIndexOf('}');
const inner = source.slice(0, end) + '\n  Cabin.test = { parse, place, node, HANDS, STICK, setup(d, m, options) { dev = d; meta = m; o = options; }, turn(v) { swing = v; } };\n}\nreturn Cabin;';
const look = read('look.js'), Look = { BACK: { x: .7, y: .3 }, CRACK: /Look\.CRACK = `([^`]*)`/.exec(look)[1] }, Sky = { glsl: { MAP: '' } };

class Stored { constructor(...a) { this.data = a.at(-1); } }
class Format { constructor(d, list) { this.size = list.reduce((s, q) => s + q.components * (q.type === engine.TYPE_INT8 || q.type === engine.TYPE_UINT8 ? 1 : 2), 0); } }
class Mesh { constructor() { this.indexBuffer = []; this.primitive = []; } }
const pc = { ...engine, VertexBuffer: Stored, IndexBuffer: Stored, VertexFormat: Format, Mesh }, frame = new engine.Mat4();
const Lurch = new Function('window', read('lurch.js') + '\nreturn Lurch;')({});
const Cabin = new Function('window', 'pc', 'Sky', 'Look', 'Lurch', inner)({}, pc, Sky, Look, Lurch), T = Cabin.test;

const file = fs.readFileSync(new URL('../models/cars/cabin.glb', import.meta.url)), model = T.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
T.setup({}, model.extras, { body: { getWorldTransform: () => frame } });
const limb = () => ({ mi: { setParameter() { } }, m: new engine.Mat4(), fore: new engine.Mat4(), up: new engine.Mat4(), bones: new Float32Array(168) });
for (const n of ['wheel', 'arm0', 'arm1']) T.node[n] = limb();

let bad = 0, widest = 0, slack = 0; const fail = t => { if (bad++ < 10) console.log('FAIL', t); };
const car = { v: [0, 0, 0], o: [0, 0, 0], q: [0, 0, 0, 1], speed: 0, accel: 0, steer: 0, angle: 0, play: 0, shift: 0, cog: 1, gLat: 0, tremor: 0, abs: 0, beat: 0, shove: [0, 0, 0] }, C = { car, input: { gas: 0, brake: 0 } };
for (let i = 0; i < 1800; i++) { // half a minute: bends both ways to full lock, bumps, hard braking, gears
  const t = i / 60; car.speed = 12 + 10 * Math.sin(t * .4); car.accel = 8 * Math.sin(t * 1.1); car.v = [0, .5 * Math.sin(t * 19), -car.speed]; car.steer = .5 * Math.sin(t * .7) * Math.sin(t * .23); car.o[1] = car.steer * 2; car.gLat = car.speed * car.o[1] / 9.81;
  C.input.gas = Math.max(0, Math.sin(t)); C.input.brake = Math.max(0, -Math.sin(t)); if (i % 200 === 0) { car.shift++; car.cog = 1 + i / 200 % 6; }
  T.turn(car.steer * 9); Cabin.view(1 / 60, car, 2.1, false); T.place(1 / 60, C);
  if (!Cabin.V.p.every(Number.isFinite) || !Number.isFinite(Cabin.V.roll + Cabin.V.pitch + Cabin.V.yaw)) fail(`the eye at ${t.toFixed(2)} s`);
  for (const [k, n] of Object.entries(T.node)) for (const q of ['m', 'fore', 'up', 'bones']) if (![...(n[q].data || n[q])].every(Number.isFinite)) fail(`${k}.${q} at ${t.toFixed(2)} s is no number`);
  for (const a of [0, 1]) { // forearm and upper arm meet at the elbow, and the upper arm ends at the shoulder, which moves by centimetres only
    const A = model.extras.arms[a], n = T.node['arm' + a], at = (m, p) => m.transformPoint(new engine.Vec3(...p)), gap = at(n.fore, A.elbow).distance(at(n.up, A.elbow)), away = at(n.up, A.shoulder).distance(new engine.Vec3(...A.shoulder));
    if (gap > .002) fail(`arm ${a} is torn at the elbow by ${(gap * 1000).toFixed(0)} mm at ${t.toFixed(2)} s`);
    slack = Math.max(slack, away); if (away > .15) fail(`arm ${a} ends ${(away * 100).toFixed(0)} cm from its shoulder at ${t.toFixed(2)} s`);
  }
  for (const a of [0, 1]) { // the palm: within a hand's breadth of the rim, unless it is on its way to the selector
    if (T.HANDS[a].t < 1 || a && T.STICK.k > 0) continue; const [x, y, z] = model.extras.arms[a].palm, p = T.node['arm' + a].m.transformPoint(new engine.Vec3(x, y, z)), h = model.extras.hub, off = Math.abs(Math.hypot(p.x - h[0], p.y - h[1], p.z - h[2]) - model.extras.rim);
    widest = Math.max(widest, off); if (off > .07) fail(`hand ${a} is ${(off * 1000).toFixed(0)} mm off the rim at ${t.toFixed(2)} s`);
  }
}
// Driving straight on while the gears change every moment: the head gives by one degree at most, softly, and never swings back and forth
{
  let most = 0, jerk = 0, last = null, speed = 0; car.speed = 10; car.steer = 0; car.o[1] = 0; car.gLat = 0; car.accel = 0; car.v = [0, 0, -10]; T.turn(0); for (let i = 0; i < 300; i++) { Cabin.view(1 / 60, car, .46, false); T.place(1 / 60, C); }
  for (let i = 0; i < 1200; i++) {
    car.soon = i % 23 < 9; if (i % 71 === 0) { car.shift++; car.cog = 2 + i / 71 % 5; } T.turn(0); T.place(1 / 60, C); Cabin.view(1 / 60, car, .46, false); const y = Cabin.V.yaw * 57.3;
    if (last !== null) { jerk = Math.max(jerk, Math.abs(y - last - speed)); speed = y - last; } last = y; most = Math.max(most, Math.abs(y));
  }
  if (most > 1 || jerk > .02) fail(`the head turns ${most.toFixed(2)} degrees at the selector, its speed changes by ${jerk.toFixed(3)} degrees a picture`);
  console.log('     ', `at the selector the head turns ${most.toFixed(2)} degrees, its speed changes by at most ${jerk.toFixed(3)} degrees a picture`);
}
console.log(bad ? 'FAIL' : 'ok  ', `arms, legs and eye over 30 s; the palms at most ${(widest * 1000).toFixed(0)} mm from the rim, the arms at most ${(slack * 100).toFixed(1)} cm from the shoulders`); process.exit(bad ? 1 : 0);
