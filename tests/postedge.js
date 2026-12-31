// Flexposts: the distant ribbon must fit behind a nearby tube, even on a phone.
// Run with node tests/postedge.js. No city build or browser needed.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), { max, min, PI, cos, tan, abs } = Math;
const read = name => fs.readFileSync(require.resolve('../src/' + name + '.js'), 'utf8');

// Keep the real flexpost, instance selection, ribbon and shadow geometry.
function scene(paired) {
  const drawn = {}, City = { root: { addChild() {} }, mats: { wire: 'wire', plain: 'shadow', detail: 'tube' }, app: { scene: { layers: { getLayerById: () => ({ addShadowCasters() {} }) } } } };
  const pc = {
    Mesh: class { clear() {} update() {} setPositions(v) { this.p = v; } setNormals(v) { this.n = v; } setColors32(v) { this.c = v; } setIndices(v) { this.i = v; } },
    MeshInstance: class { constructor(mesh, name) { drawn[name] = this; this.mesh = mesh; } setInstancing() {} },
    Entity: class { addComponent() {} addChild() {} }, GraphNode: class {}, VertexBuffer: class { unlock() {} }, VertexFormat: { getDefaultInstancingFormat() {} },
    ShaderMaterial: class { constructor(o) { Object.assign(this, o); } setParameter() {} update() {} }
  };
  const window = {}, Sky = { glsl: { HAZEFN: '' } };
  const { Street, Posts, Detail } = new Function('pc', 'City', 'Sky', 'Shade', 'window', 'Sound', [read('street'), read('detail'), read('posts'), 'return { Street, Posts, Detail };'].join('\n'))(pc, City, Sky, {}, window, { play() {} });
  if (paired) Array.from(Detail.start(City.root)); else delete window.Detail;
  Posts.place = () => [0, 3].map(x => ({ x, y: 0, z: 0, tint: x ? [226, 178, 34] : null, lx: 0, lz: 0, rx: 0, rz: 0, vx: 0, vz: 0 }));
  Posts.init(City.app);
  if (paired) Detail.update(0, 10, 0, -1);
  return { Posts, Detail, drawn, wire: Street.wire() };
}
const A = scene(false), B = scene(true), a = A.drawn.wire.mesh, b = B.drawn.wire.mesh;
for (const d of [3, 7, 10, 16, 20, 30, 41, 44]) {
  B.Detail.update(0, d, 0, -1);
  assert.equal(B.drawn.tube.instancingCount, 2, 'in view through the end of the fade');
}
B.Detail.update(0, 52, 0, -1);
assert.equal(B.drawn.tube.instancingCount, 0, 'only the ribbon at a distance');
B.Detail.update(0, 10, 0, -1);
assert.deepEqual(a.i, b.i);
assert.deepEqual(Array.from(a.c).filter((_, i) => i % 4 === 3), [0, 255, 0, 255, 0, 255, 0, 255]);
for (let i = 3; i < b.c.length; i += 4) {
  assert.ok(b.c[i] > 25 && b.c[i] < 230, 'both sides of white and yellow posts marked');
  assert.equal(b.c[i] > 127, a.c[i] > 127);
}
const shaft = [];
B.Detail.models.flexpost({ turn(rings, sides, c, kind) { if (kind === 'tint') shaft.push(...rings[1], sides); } });
const [radius, shoulder, sides] = shaft, inner = radius * cos(PI / sides);
assert.ok(b.p[7] <= shoulder && shoulder - b.p[7] < .005 && a.p[7] > shoulder, 'only the paired ribbon stops below the rounded cap');

// Read the vertex shader's radius calculation, with JS stand-ins for the GLSL built-ins.
const v = B.wire.vertexGLSL, formula = v.slice(v.indexOf('float R ='), v.indexOf('float wide ='));
const R = new Function('aKind', 'px', 'd', 's', 'max', 'mix', 'smoothstep', 'length', formula.replace(/\bfloat /g, 'let ') + '\nreturn R;');
const mix = (a, b, k) => a + k * (b - a), smooth = (a, b, x) => { const k = max(0, min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const width = (mesh, d, px) => R({ a: mesh.c[3] / 255, b: mesh.c[2] / 255 }, px, d, { xz: 1 }, max, mix, smooth, x => x);
const soft = +B.wire.fragmentGLSL.match(/vR \+ ([.\d]+) - abs\(x\)/)[1];
// Include the bottom quality rung at one pixel per point, the phone's 24 Hz
// battery saver, and the seat camera's wider 78 degree field in portrait.
let worst = 0;
for (const [height, fov] of [[320, 60.5], [390, 34], [390, 60], [568, 78], [800, 37], [844, 66], [844, 78]]) for (const hz of [24, 30, 60]) {
  let last = 0;
  for (let i = 0; ; i++) {
    const d = 60 - i * 25 / hz; if (d < 3) break;
    const px = 2 * tan(fov * PI / 360) * d / height, old = width(a, d, px), r = width(b, d, px);
    assert.ok(abs(old * px - .046) < 1e-6, 'ribbon used alone keeps full width');
    assert.ok(r >= .399 * old, 'a ribbon remains while the tube is loading');
    // At 320 px the ribbon's minimum width can expose a trace of its soft
    // fringe at 9–10 m. Limit that to 0.075 px (under 5% opacity).
    if (d <= 10) assert.ok(r + soft <= inner / px + (height === 320 && d > 8 ? .075 : 0), 'no bright rim outside the tube');
    if (d >= 41) assert.ok(abs(r - old) < 1e-6, 'full width by the mesh fade');
    const edge = max(0, min(1, (r + soft - inner / px) / (2 * soft)));
    if (i && d > 18) worst = max(worst, abs(edge - last));
    last = edge;
  }
}
assert.ok(worst < .06, 'no sudden jump at the handoff');
const cap = b.p[7]; let bend = 0;
const car = { p: [.3, 0, 12], yaw: 0, aft: 0, v: [0, 0, -13.4], half: [.95, 2.28] };
for (let i = 0; i < 180; i++) {
  car.p[2] -= 13.4 / 60;
  for (const q of [A, B]) q.Posts.step(1 / 60, car);
  assert.deepEqual(A.drawn.shadow.mesh.p, B.drawn.shadow.mesh.p, 'the caster still follows a bending post');
  bend = max(bend, abs(b.p[8]));
  for (let k = 0; k < 3; k++) assert.ok(abs(b.p[6 + k] - cap * b.n[6 + k]) < 1e-5, 'tip follows the bend');
}
assert.ok(bend > .7, 'a passing car actually bent the post');
console.log('ok   flexposts, full fallback, close edges and bending. Largest coverage step', worst.toFixed(3));
