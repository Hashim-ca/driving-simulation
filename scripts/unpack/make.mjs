// Compiles unpack.c to WebAssembly and writes it into src/unpack.js. Only needed after a change of the model coder; needs clang with wasm-ld.
// Usage: node scripts/unpack/make.mjs
import { readFileSync, writeFileSync, rmSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), file = here + '../../src/unpack.js', src = readFileSync(file, 'utf8'), a = src.indexOf('  // contexts\n'), text = src.slice(a, src.indexOf('  const F1 = ', a)), names = [...text.matchAll(/\b(X_\w+) = /g)].map(m => m[1]);
const places = new Function('let CTX = 0; const NUM = 1, room = n => (CTX += n) - n, nums = n => room(n * NUM);' + text + '; return { CTX, ' + names.join() + ' }')(), out = here + 'unpack.wasm';
execFileSync('clang', ['--target=wasm32', '-Os', '-nostdlib', '-ffp-contract=off', '-fno-builtin', '-mnontrapping-fptoint', '-fvisibility=hidden', ...Object.entries(places).map(([k, v]) => `-D${k}=${v}`), '-Wl,--no-entry', '-Wl,--export-dynamic', '-Wl,-z,stack-size=16384', '-Wl,--strip-all', '-o', out, here + 'unpack.c'], { stdio: 'inherit' });
const w = readFileSync(out); rmSync(out); writeFileSync(file, src.replace(/  const WASM = '[^']*';/, () => `  const WASM = '${w.toString('base64')}';`)); console.log(`${w.length} bytes of WebAssembly in src/unpack.js`);
