// The far world without a browser: node tests/far.js   (part of npm test)
// Towers: sound numbers, as high as the map says, within their budget. Shaders of far.js and water.js: no word the shader language keeps for itself, and if glslangValidator is
// installed, every text goes through it. Clouds: the made pictures are there and fit the list of places.
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');
const SRC = path.join(__dirname, '../src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
let failed = 0;
const ok = (what, value, good) => {
  console.log(good ? 'ok  ' : 'FAIL', what + ':', value);
  if (!good) failed++;
};

const got = {};
class Mesh {
  setPositions(p) { got.positions = p; }
  setNormals(n) { got.normals = n; }
  setColors32() { }
  setVertexStream() { }
  setIndices(i) { got.indices = i; }
  update() { }
}
class Texture { constructor(device, o) { Object.assign(this, o); } }
const rule = read('buildings.js').match(/Buildings\.beyond = (.*);/)[1];
const map = JSON.parse(read('city.json'));
const world = { Light: { DECL: '', MAP: '' }, Tex: { sent: t => t }, City: { Buf: class { } }, performance, console };
world.pc = { FloatPacking: { float2Half: v => v }, Mesh, Texture };
world.window = world;
vm.createContext(world);
world.Buildings = { list: map.b.map((b, i) => ({ b, i })), beyond: vm.runInContext(rule, world) };
const giving = (file, names) => read(file).replace(/\n\}\s*$/, `\n  window.TEXTS = Object.assign(window.TEXTS || {}, { ${names} });\n}\n`);
vm.runInContext(read('far.js'), world);
vm.runInContext(giving('sky.js', 'HAZEFN, GRAIN, DOMEVS: VS, DOMEFS: FS'), world);
vm.runInContext(giving('water.js', 'WATER_VS, WATER_FS, SOLID_VS, SOLID_FS, LINE_VS, LINE_FS, RUN_VS'), world);
const { Far, TEXTS } = world;

const work = Far.towers({});
while (!work.next().done);
const count = got.positions.length / 3;
const tops = world.Buildings.list.filter(world.Buildings.beyond).map(q => q.b[3] / 100);
let highest = 0;
for (let i = 1; i < got.positions.length; i += 3) highest = Math.max(highest, got.positions[i]);
ok('towers of the map drawn in the distance', tops.length, tops.length >= 5);
ok('every number is one', count + ' corners', [...got.positions, ...got.normals].every(Number.isFinite));
ok('every triangle has its corners', got.indices.length / 3 + ' triangles', got.indices.every(i => i < count) && got.indices.length / 3 < 16000);
ok('heights of the map kept', tops.map(Math.round).join(' '), tops.every(h => got.positions.some((y, i) => i % 3 === 1 && Math.abs(y - h) < .02)));
ok('nothing higher than the highest there is', highest.toFixed(0) + ' m', highest < 560);

const texts = {
  dome: [TEXTS.DOMEVS, TEXTS.DOMEFS],
  tower: [Far.VS, Far.FS(TEXTS.HAZEFN, TEXTS.GRAIN)],
  cloud: [Far.CLOUDVS, Far.CLOUDFS(TEXTS.HAZEFN, TEXTS.GRAIN)],
  water: [TEXTS.WATER_VS, TEXTS.WATER_FS],
  solid: [TEXTS.SOLID_VS, TEXTS.SOLID_FS],
  line: [TEXTS.LINE_VS, TEXTS.LINE_FS],
  traffic: [TEXTS.RUN_VS, TEXTS.SOLID_FS],
};
const KEPT = /\b(?:float|int|bool|vec[234])\s+(?:[^;(]*,\s*)?(long|short|half|fixed|double|input|output|sample|filter|active|common|partition|smooth|flat|noise|patch|resource|superp|cast|namespace|using|template|this|union|enum|typedef|goto|inline|static|extern|interface|unsigned|sizeof)\s*[=,;)]/;
const compiler = spawnSync('glslangValidator', ['--version']).status === 0;
const own = fs.mkdtempSync(path.join(os.tmpdir(), 'far-'));
const engine = s => s
  .replace('#include "gammaPS"', 'vec3 gammaCorrectOutput(vec3 c) { return c; }')
  .replace('#include "tonemappingPS"', 'float getExposure() { return 1.0; } vec3 toneMap(vec3 c) { return c; }');
for (const [name, pair] of Object.entries(texts)) {
  pair.forEach((text, pixel) => {
    const word = text.replace(/\/\/.*/g, '').match(KEPT);
    let trouble = word ? 'the word ' + word[1] : '';
    if (compiler) {
      const head = pixel ? '#define varying in\nout highp vec4 colour;\n#define gl_FragColor colour\n' : '#define varying out\n#define attribute in\n';
      const file = path.join(own, name + (pixel ? '.frag' : '.vert'));
      fs.writeFileSync(file, '#version 300 es\nprecision highp float; precision highp int;\n#define texture2D texture\n#define texture2DLod textureLod\n' + head + engine(text));
      const r = spawnSync('glslangValidator', [file], { encoding: 'utf8' });
      if (r.status) trouble = r.stdout.split('\n').filter(l => /ERROR/.test(l)).slice(0, 2).join(' ');
    }
    ok(`shader ${name} ${pixel ? 'pixels' : 'corners'}`, trouble || 'fine', !trouble);
  });
}
fs.rmSync(own, { recursive: true });

const places = JSON.parse(read('far.js').match(/const PLACES = (\[\[[^]*?\]\]);/)[1]);
ok('places of clouds', places.length, places.length === 16 && places.every(([x, z]) => Math.hypot(x, z) > 9000));
for (const f of ['clouds.jpg', 'cirrus.jpg']) {
  const size = fs.statSync(path.join(__dirname, '../media', f)).size;
  ok('media/' + f, size + ' bytes', size > 20000 && size < 90000);
}
process.exit(failed ? 1 : 0);
