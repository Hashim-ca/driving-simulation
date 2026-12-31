// node tests/outputs.mjs [src-directory] [other shaders.json files...]
// A cache made on a six-output GPU must give exactly the fragment header PlayCanvas would
// make on a four- or eight-output device. An extra location can prevent every program linking.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { platform } from 'playcanvas/build/playcanvas/src/core/platform.js';
import { Shader } from 'playcanvas/build/playcanvas/src/platform/graphics/shader.js';
import { ShaderDefinitionUtils } from 'playcanvas/build/playcanvas/src/platform/graphics/shader-definition-utils.js';
import { NullGraphicsDevice } from 'playcanvas/build/playcanvas/src/platform/graphics/null/null-graphics-device.js';

const src = process.argv[2] || fileURLToPath(new URL('../src/', import.meta.url));
const source = fs.readFileSync(path.join(src, 'shaders.js'), 'utf8');
const load = new Function('window', 'pc', source.slice(0, source.lastIndexOf('}')) + '\nreturn { attach: Shaders.attach, text }; }');
const marker = '#define gl_FragColor';
const header = t => { const i = t.indexOf(marker); assert.ok(i > 0, 'missing fragment output'); return t.slice(0, i); };

// Run the actual engine preprocessor, including the step that strips unused outputs on Apple.
const device = new NullGraphicsDevice(), original = platform.name;
device.isWebGL2 = true;
function expected(name, count) {
  platform.name = name; device.maxColorAttachments = count;
  const def = ShaderDefinitionUtils.createDefinition(device, {
    name: 'outputs', vertexCode: 'void main(){gl_Position=vec4(0.0);}',
    fragmentCode: 'void main(){gl_FragColor=vec4(0.0);}'
  });
  const shader = new Shader(device, def);
  const text = shader.definition.fshader.replace(/\n\s*\n+/g, '\n');
  shader.destroy();
  return header(text);
}

// Let attach() decide how to adapt the captured lines. Its WebGL hooks need a prototype,
// but no shader will be sent to a graphics chip.
async function check(data, name, count) {
  const want = expected(name, count);
  class Impl { link() {} finalize() {} destroy() {} loseContext() {} _compileShaderSource() {} }
  const { attach, text } = load({ SHADERMARK: data.mark }, { platform });
  const ready = Promise.resolve({ ...data, lines: data.lines.slice() });
  attach({ maxColorAttachments: count, capsDefines: new Map(), canvas: { addEventListener() {} }, createShaderImpl: () => new Impl() }, ready);
  await ready;
  for (const [, , f] of data.progs) {
    assert.equal(header(text(f)), want, `${data.mark} ${name}, ${count} outputs, fragment ${f}`);
  }
}

try {
  for (const file of [path.join(src, 'shaders.json'), ...process.argv.slice(3)]) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(data.progs.length);
    for (const name of ['linux', 'android', 'ios', 'osx']) for (const count of [4, 6, 8, 16]) await check(data, name, count);
    console.log(`ok   ${data.mark}  ${data.progs.length} programs match PlayCanvas at 4, 6, 8 and 16 outputs on Linux, Android, iOS and macOS`);
  }
} finally {
  platform.name = original;
  device.destroy();
}
