// The whole city worked out without a browser, as plain triangles: const { City, Buildings, map, meshes } = require('./city.cjs')()
// meshes: [{ name, position, colour, index }], name = the material it is drawn with.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '../../src');
// files that need a graphics chip or a player; the city stands without them
const LEFT_OUT = /^(car|main|textures|sky|audio|cabin|touch|smoke|smoke_puffs|light|look|fade|edge|water|lurch)\.js$/;

// Stands in for the engine and the page: every question gets the same answer, nothing happens.
function dummy() {
  const answer = new Proxy(function () { }, {
    get: (_, key) => {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === Symbol.iterator) return function* () { };
      if (key === 'length') return 0;
      return key === 'then' ? undefined : answer;
    },
    apply: () => answer,
    construct: () => answer,
    set: () => true,
    has: () => true,
  });
  return answer;
}

function page() {
  const nothing = dummy();
  const partly = own => new Proxy(own, { get: (t, k) => k in t ? t[k] : nothing, set: (t, k, v) => { t[k] = v; return true; } });
  const measureText = text => ({
    width: String(text).length * 10, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3,
    actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(text).length * 10,
  });
  const getImageData = (x, y, width, height) => ({ data: new Uint8ClampedArray(Math.max(4, width * height * 4)), width, height });
  const context = partly({ measureText, getImageData });
  const canvas = (width = 300, height = 150) => ({ width, height, getContext: () => context });
  const quiet = { ...console, warn() { }, log() { } };
  const world = {
    pc: nothing, document: partly({ createElement: name => name === 'canvas' ? canvas() : nothing }), Tex: partly({ canvas }),
    Look: nothing, Fade: nothing, Sky: nothing, Light: nothing, performance, console: quiet, location: { search: '' }, localStorage: nothing,
    navigator: nothing, addEventListener() { }, matchMedia: () => ({ matches: false }), devicePixelRatio: 1, innerWidth: 400, innerHeight: 800,
    setTimeout, URLSearchParams,
  };
  world.window = world.self = world;
  return vm.createContext(world);
}

function plain(name, cooked) {
  const { data, n, c, i } = cooked.q;
  const bytes = ArrayBuffer.isView(data) ? data : new Uint8Array(data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const stride = bytes.byteLength / n;
  const position = new Float32Array(n * 3);
  const colour = new Uint8Array(n * 3);
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 3; k++) {
      position[v * 3 + k] = view.getFloat32(v * stride + k * 4, true);
      colour[v * 3 + k] = view.getUint8(v * stride + stride - 4 + k);
    }
  }
  return { name, position, colour, index: Uint32Array.from(i).subarray(0, c) };
}

module.exports = function buildCity() {
  const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const files = [...html.matchAll(/src="([a-z_]+\.js)"/g)].map(m => m[1]).filter(f => !LEFT_OUT.test(f));
  const code = files.map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  const { City, Buildings, Trains } = vm.runInContext(code + '\n;({ City, Buildings, Trains })', page());
  const map = JSON.parse(fs.readFileSync(path.join(SRC, 'city.json')));
  Trains.prep(map);
  for (const step of City.plan(map)) void step;
  const houses = Buildings.list.filter(q => !q.drop && !q.gone);
  const meshes = [];
  for (const [kind, name, cooked] of City.save()) if (kind === 'mesh' && cooked) meshes.push(plain(name, cooked));
  return { City, Buildings, houses, map, meshes };
};
