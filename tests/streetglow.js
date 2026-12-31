'use strict';
const fs = require('fs'), assert = require('assert/strict');
const src = fs.readFileSync(__dirname + '/../src/light.js', 'utf8');
const lamp = [0, 9, 0, 0], Street = {}, W = { Street };
const tex = {}, app = { graphicsDevice: { scope: { resolve: n => ({ setValue: v => tex[n] = v }) } } };
const pc = { Texture: class { constructor(dev, o) { Object.assign(this, o); } destroy() { this.gone = true; } }, ShaderChunks: { get: () => ({}) } };
const h = { x0: -31.5, z0: -31.5, ps: 3, pw: 21, ph: 21, gw: 7, gh: 7, gs: 9, ww: 7, wh: 7, wl: 8, ws: 9, tw: 7, th: 7, by: Array(16).fill(8) };
function packet(code) {
  const json = new TextEncoder().encode(JSON.stringify(h)), off = 4 + ((json.length + 3) & ~3);
  const a = new Uint8Array(off + 7 * 7 * (2 + 8 * 2 + 1) + 21 * 21 * 16);
  new Uint32Array(a.buffer, 0, 1)[0] = json.length; a.set(json, 4); a.fill(code, off);
  return a.buffer;
}
const Load = { light: Promise.resolve([packet(129)]) };
const Light = new Function('pc', 'window', 'City', 'Street', 'Tex', 'Ground', 'Load', src + '\nreturn Light;')(pc, W, { h: () => 0 }, Street, { sent: t => t }, { tex: {} }, Load);
(async () => {
  for (const step of Light.build(app)) await step;
  Street.lights = lamp;
  for (const step of Light.probes(app.graphicsDevice)) await step;
  Light.surfaces({}, app.graphicsDevice);
  const probes = tex.lt_p;
  assert.equal(probes.arrayLength, 6);
  assert.equal(tex.lt_night, 0);
  const [a, b, c, d, down, up] = probes.levels[0];
  for (const q of [a, b, c, d]) assert(q.every(x => x === 129));
  const field = (q, x, z) => q.slice(((10 + z) * h.pw + 10 + x) * 4, ((10 + z) * h.pw + 11 + x) * 4);
  const y = (q, x, z = 0) => field(q, x, z)[1];
  for (let i = 1; i < 8; i++) {
    assert(y(down, i) < y(down, i - 1));
    assert.equal(y(down, i), y(down, 0, -i));
  }
  assert.deepEqual([...field(down, 9, 0)], [128, 0, 128, 0]);
  assert(field(up, -2, 0)[0] > 128 && field(up, 2, 0)[0] < 128);
  assert(field(down, 0, -2)[2] > 128 && field(down, 0, 2)[2] < 128);
  for (const value of [63, 129, 44]) {
    const old = tex.lt_p;
    assert.equal(Light.swap(app, packet(value)), true);
    const next = tex.lt_p.levels[0];
    assert(old.gone); assert.equal(next[0][0], value);
    assert.deepEqual(next[4], down); assert.deepEqual(next[5], up);
  }
  console.log('ok  falloff, incidence, no light beyond 26 m, all day probes retained, three swaps');
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
