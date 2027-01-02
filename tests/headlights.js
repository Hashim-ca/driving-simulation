// node tests/headlights.js. Real suspension, PlayCanvas body transforms and light uniforms, no town or browser.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = path.resolve(process.env.SRC || path.join(__dirname, '../src'));
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
const main = read('main.js'), sky = read('sky.js'), index = read('index.html');
const Car = require(path.join(src, 'car.js')), Damage = require(path.join(src, 'damage.js'));
const lib = { exports: {} };
new Function('module', 'exports', read('../node_modules/playcanvas/build/playcanvas.min.js'))(lib, lib.exports);
const pc = lib.exports, app = { graphicsDevice: new pc.NullGraphicsDevice(), root: { findByName: () => ({ light: {} }) } };
const uniform = name => app.graphicsDevice.scope.resolve(name).value;
for (const file of ['damage', 'car', 'sky', 'weather', 'wreck']) {
  const i = index.indexOf('<script src="' + file + '.js"');
  assert.ok(i >= 0 && i < index.indexOf('<script src="main.js"'), file + ' before main');
}
// Exercise the actual preset selector up to its surface update. The sky textures are tested in weather.js.
const settings = {};
const Weather = new Function('Light', 'Sky', 'window', read('weather.js').replace('surface(L);', 'surface(L); return;') +
  '\nreturn Weather;')({ plain: {} }, {}, settings);
Weather.init(app);
const player = new pc.GraphNode(), body = new pc.GraphNode();
player.addChild(body);
const car = new Car({ ground: () => 0, surf: () => 0 });
function drive(steps, gas, brake, steer = 0) {
  for (let i = 0; i < steps; i++) { car.save(); car.step({ steer, gas, brake, hand: 0 }, 1 / 120); }
  player.setPosition(...car.p);
  player.setRotation(new pc.Quat(...car.q));
  body.setLocalEulerAngles(car.pitch * .2, 0, car.roll * .2);
}
drive(360, 0, 1);
body.setLocalPosition(0, -car.p[1], -car.aft);
assert.ok(main.includes('extras(player.children[0].getWorldTransform().data, V)'), 'the body, not the camera or chassis');
const code = main.slice(main.indexOf('const origin = new Float32Array(4)'), main.indexOf('// Look.lampsOf finds pairs'));
const pools = [];
const paint = new Function('app', 'car', 'Weather', 'Damage', 'pool', 'const POOL = {}, day = 0, lit = false; let camMode;\n' +
  code + '\nreturn (mode,m) => { camMode = mode; extras(m, {}); };')(app, car, Weather, Damage, f => pools.push(f));
const point = (x, y, z) => body.getWorldTransform().transformPoint(new pc.Vec3(x, y, z));
const vec = a => new pc.Vec3(a[0], a[1], a[2]);
function frame(name, mode = 2, left = 1, right = 1) {
  Weather.set(name);
  pools.length = 0;
  paint(mode, body.getWorldTransform().data);
  const o = uniform('beam_origin'), f = uniform('beam_axis'), r = uniform('beam_across');
  const night = Number(name === 'night' || name === 'wetnight'), dipped = night || Number(name === 'rain' || name === 'fog');
  assert.equal(uniform('lt_night'), night);
  assert.equal(o ? o[3] : 0, dipped, name + ' controls dipped lamp beams');
  if (!dipped) return;
  // Compare both predicted beam outlets against the model's lamp mouths (coupe.py, metres).
  for (const x of [-.632, .632]) {
    const mouth = vec(o).add(vec(r).mulScalar(x));
    assert.ok(mouth.distance(point(x, .606, -2.012)) < .0001, 'lamp position');
    assert.ok(mouth.add(vec(f).mulScalar(35)).distance(point(x, .606, -37.012)) < .0001, '35 m aim');
  }
  const up = new pc.Vec3().cross(vec(r), vec(f));
  assert.ok(vec(o).add(up).distance(point(0, 1.606, -2.012)) < .0001, 'roll and vertical cutoff');
  if (!night) return;
  assert.deepEqual([f[3], r[3]], [left, right], name + ' lamp damage');
  assert.ok(pools.every(d => d < 0), 'no second front pool');
}
frame('clear');
assert.equal(car.run, 0);
frame('night', 0); // waiting to start, no damage object
assert.ok(Math.abs(uniform('beam_origin')[1] - .606) < .0001);
const origin = uniform('beam_origin');
drive(120, 1, 0);
assert.equal(car.run, 1);
frame('wetnight');
assert.ok(uniform('beam_axis')[1] > .01, 'squat points upwards');
drive(95, 1, 0, .55);
frame('night', 1);
assert.ok(Math.abs(uniform('beam_across')[1]) > .003, 'corners with the body');
drive(55, 0, 1);
frame('night');
assert.ok(uniform('beam_axis')[1] < -.01, 'braking points downwards');
player.setPosition(283, 4, -169);
player.setEulerAngles(-3, 93, 6);
frame('wetnight');
assert.ok(uniform('beam_axis')[0] < -.98, 'positive yaw points towards negative X');
assert.equal(uniform('beam_origin'), origin, 'reuse uniform buffers');
car.D = Damage.make('coupe');
const P = Damage.P, part = car.D.part;
part[P.lampRL] = part[P.lampRR] = 3;
part[P.lampFL] = part[P.lampFR] = 1;
frame('night');
part[P.lampFL] = 2;
frame('night', 0, 0, 1);
part[P.lampFR] = 3;
frame('night', 2, 0, 0);
part[P.lampFL] = 0;
frame('wetnight', 2, 1, 0);
car.D.mend();
car.run = 0; car.dead = true; // the motor can still take the car home
frame('night');
for (const name of ['clear', 'morning', 'golden', 'fog', 'rain']) {
  frame(name, 0); frame(name); frame('wetnight');
}
// Record the actual pooled patches and the two white reversing bars from behind.
{
  const setup = main.slice(main.indexOf('  const RUN ='), main.indexOf('  const SIG_K ='));
  const patches = [], bars = [], m = new pc.Mat4().data;
  const render = new Function('app', 'car', 'Weather', 'Damage', 'Look', setup + code +
    '\nconst camMode = 0, day = .3; let lit; return (m, brake) => { lit = brake; extras(m, {x:0,y:1,z:9}); };')(
    app, car, Weather, Damage, { pool: (...args) => patches.push(args), lamp: x => bars.push(x) });
  const draw = (d, brake) => { car.D = d; patches.length = bars.length = 0; render(m, brake); };
  for (const name of ['clear', 'rain', 'fog', 'night', 'wetnight']) for (const action of ['idle', 'brake', 'reverse']) {
    Weather.set(name);
    const brake = action === 'brake', d = Damage.make('coupe');
    car.reversing = action === 'reverse';
    draw(null, brake);
    const full = patches.slice(), both = bars.slice();
    assert.equal(full.length, 1 + (action !== 'idle') + (!Weather.night));
    assert.equal(both.length, car.reversing ? 16 : 0);
    for (const [fl, fr, rl, rr, front, rear] of [[1, 1, 1, 1, 1, 1], [2, 0, 0, 3, .5, .5],
      [0, 3, 2, 0, .5, .5], [3, 2, 0, 0, 0, 1], [0, 0, 2, 3, 1, 0], [3, 3, 3, 3, 0, 0]]) {
      d.part[P.lampFL] = fl; d.part[P.lampFR] = fr; d.part[P.lampRL] = rl; d.part[P.lampRR] = rr;
      draw(d, brake);
      const scale = p => p[1] < 0 ? front : rear;
      assert.deepEqual(patches, full.filter(scale).map(p => p.map((v, i) => i < 6 ? v : v * scale(p))), name + ' ' + action);
      assert.deepEqual(bars, both.filter(x => x < 0 ? rl < 2 : rr < 2), 'only intact reversing bars');
    }
    d.mend(); draw(d, brake);
    assert.deepEqual(patches, full); assert.deepEqual(bars, both);
  }
}
// End-on at 12 m. Measure the colour sent to the halo pass, before exposure.
{
  const m = new pc.Mat4().data, lamps = [], pair = [false, true].map(red => ({ red, p: [0, .7, red ? 2 : -2], w: .1, h: .05 }));
  const own = { glow: [...pair, { ...pair[1], stop: true }] };
  const render = new Function('Weather', 'Look', 'player', 'Damage',
    main.slice(main.indexOf('  let dead ='), main.indexOf('  const shadM =')) +
    main.slice(main.indexOf('  const riderPair ='), main.indexOf('  function vehicle(')) + `
    const day = 1, line = 9, Sky = {};
    let lit;
    return (m, V, traffic, brake, flash, damage) => {
      Sky.flat = !['clear', 'golden'].includes(Weather.name); // preset selector stub stops before the sky update
      lit = brake;
      dead = damage;
      if (traffic) roadLights({ flash }, m, { glow: player.glow.slice(0, 2) }, V, 12, brake);
      else playerLights(m, V);
    };`)(Weather, { lamp: (...args) => lamps.push(args) }, own, Damage);
  for (const traffic of [false, true]) {
    function light(name, rear, brake = false, flash = 0, damage = null) {
      Weather.set(name);
      lamps.length = 0;
      render(m, { x: 0, y: .7, z: rear ? 12 : -12 }, traffic, brake, flash, damage);
      if (name === 'rain' || name === 'fog') assert.equal(lamps.length, damage ? 0 : !traffic && rear && brake ? 2 : 1, name + ' visible lamps');
      if (!damage) return lamps[0][5];
    }
    const running = light('clear', false), tail = light('clear', true);
    settings.SOMA_WET = true;
    if (traffic) {
      assert.equal(light('morning', false), light('fog', false));
      assert.equal(light('morning', true), light('fog', true));
    }
    for (const name of traffic ? ['golden', 'clear'] : ['morning', 'golden', 'clear']) {
      assert.equal(light(name, false), running);
      assert.equal(light(name, true), tail);
      assert.equal(Weather.wet, 1);
    }
    settings.SOMA_WET = false;
    for (const name of ['rain', 'fog']) {
      const beam = light(name, false), rear = light(name, true);
      assert.ok(beam > running && rear > tail, name + ' brighter at both ends');
      assert.ok(light(name, true, true) >= 2 * rear, name + ' brake contrast');
      if (!traffic) continue;
      assert.ok(light(name, false, false, .2) > beam, name + ' flashing brightens the headlamps');
      const d = Damage.make('van');
      d.part[P.lampFR] = d.part[P.lampRR] = 2;
      light(name, false, false, 0, d); light(name, true, true, 0, d);
    }
  }
}
// Confirm the shader actually uses the same handedness and damage order as the CPU.
const glsl = sky.replace(/\s+/g, '');
assert.ok(glsl.includes('if(beam_origin.w>0.0)dDiffuseLight+=dippedBeam(vPositionW,worldNormal)'));
assert.ok(glsl.includes('-dot(ray,cross(beam_across.xyz,beam_axis.xyz))'));
assert.ok(glsl.includes('vec2(0.632,-0.632)') && glsl.includes('vec2(beam_axis.w,beam_across.w)'));
console.log('ok  player beams: two lamp mouths, 35 m aim, pitch, roll, steering, engine, damage, repair, 7 skies');
