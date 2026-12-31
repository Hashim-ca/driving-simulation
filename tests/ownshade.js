// The travelling shadow map of the player's car (src/ownshade.js): the shader and the drawing must mean the same place. Run: node tests/ownshade.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const world = vm.createContext({ Math });
const Own = vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/ownshade.js'), 'utf8') + ';OwnShade', world);
const sun = [-.7985, .4469, .4034].map((v, _, a) => v / Math.hypot(...a)), text = Own.glsl(sun);
// a chip that takes notes
const values = {}, scope = { resolve: n => ({ setValue: v => { values[n] = v.length ? Array.from(v) : v; } }) };
class Empty { }
world.pc = {
  Texture: Empty, RenderTarget: Empty, ShaderUtils: { createShader: () => 0 }, BlendState: {}, DepthState: {},
  RenderPass: class { init() { } setClearDepth() { } render() { this.execute(); } },
};
const yaw = .7, at = [612.3, 2.1, 48.7], c = Math.cos(yaw), s = Math.sin(yaw), M = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, ...at, 1];
const car = { visible: true, mesh: { vertexBuffer: 1, primitive: [0], indexBuffer: [0], aabb: { center: { x: 0, y: .65, z: 0 }, halfExtents: { x: .95, y: .65, z: 2.25 } } }, node: { enabled: true, getWorldTransform: () => ({ data: M }) } };
Own.init({ scope, setDrawStates() { }, setVertexBuffer() { }, setShader() { }, draw() { } }, sun, car);
Own.on = true;
Own.draw();
const mul = (A, p) => [0, 1, 2].map(r => A[r] * p[0] + A[r + 4] * p[1] + A[r + 8] * p[2] + A[r + 12]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const across = +text.match(/\* (0\.\d+) \+ 0\.5;/)[1], deep = +text.match(/\+ 0\.045\) \* (0\.\d+);/)[1];
let worst = 0;
const check = () => {
  const [X, Y, Z] = [values.os_x, values.os_y, values.os_z];
  for (const p of [[0, 0, 0], [.9, .1, 2.2], [-.9, 1.2, -2.2], [0, 1.3, 1.9]]) {
    const drawn = mul(values.os_view, mul(values.os_place, p)).map(v => v * .5 + .5), w = mul(M, p), d = w.map((v, i) => v - values.os_c[i]);
    const read = [dot(d, X) * across + .5, dot(d, Y) * across + .5, .5 - dot(d, Z) * deep];
    worst = Math.max(worst, ...read.map((v, i) => Math.abs(v - drawn[i])));
    if (read.slice(0, 2).some(v => v < .02 || v > .98)) worst = 9; // the car must fit
    if (read.slice(0, 2).some((v, k) => v < values.os_r[k] || v > values.os_r[k + 2])) worst = 9; // and lie in the part that is read
  }
};
check();
Own.aim([-.9832, .1436, -.1129].map((v, _, a) => v / Math.hypot(...a)));
Own.draw();
check();
const good = worst < 2e-4 && car.visible === false;
console.log(good ? 'ok  ' : 'WRONG', `what is drawn and what is read are the same place, to ${(worst * 6400).toFixed(3)} mm; the car has left the city's map: ${!car.visible}`);
process.exit(good ? 0 : 1);
