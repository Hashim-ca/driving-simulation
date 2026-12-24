// Puts the game together in dist/: the code without its remarks and blanks, the models packed in four bundles (scripts/pack.mjs), and an index.html that
// knows their sizes for the loading bar. Usage: node scripts/build.mjs [--cdn]   --cdn loads the PlayCanvas engine from jsDelivr instead of a local copy
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, cpSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { pack, packMap } from './pack.mjs';
import { engine as trim } from './engine.mjs';
const esbuild = await import('esbuild').catch(() => null); // makes the scripts smaller: a quarter less to download. Without it they go out as they are

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => join(root, ...p), CDN = 'https://cdn.jsdelivr.net/npm/playcanvas@2.24.2/build/playcanvas.min.js';

export async function build({ cdn = false, out = at('dist'), quiet = false } = {}) {
  const engine = at('node_modules/playcanvas/build'); if (!existsSync(engine)) throw new Error('The PlayCanvas engine is missing. Run "npm install" first.');
  rmSync(join(out, 'models'), { recursive: true, force: true }); mkdirSync(join(out, 'models'), { recursive: true });
  const html = readFileSync(at('src/index.html'), 'utf8'), js = [...html.matchAll(/<script src="([\w.]+\.js)"/g)].map(m => m[1]);
  for (const f of [...js, 'city.json', ...(existsSync(at('src/shaders.json')) ? ['shaders.json'] : [])]) if (esbuild && f.endsWith('.js')) writeFileSync(join(out, f), esbuild.transformSync(readFileSync(at('src', f), 'utf8'), { minify: true, legalComments: 'none' }).code); else copyFileSync(at('src', f), join(out, f)); // names that other files use stay
  if (existsSync(at('media'))) cpSync(at('media'), join(out, 'media'), { recursive: true }); // pictures of the loading screen
  // everything big travels in five bundles: the baked light, the cars, each followed by its simpler versions, the driver's cabin (early: the first drive waits for it), the people, the rest
  const group = { ...(existsSync(at('src/light.json')) ? { light: [['light', readFileSync(at('src/light.json'))]] } : {}), cars: [], cabin: [], people: [], rest: [] }; for (const dir of ['cars', 'people', 'animals', 'trains']) for (const f of readdirSync(at('models', dir)).filter(f => f.endsWith('.glb'))) {
    let b = readFileSync(at('models', dir, f)); if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - b.length % 4, ' ')]); const n = basename(f, '.glb'); (group[n] || group[dir] || group.rest).push([n, b]);
  }
  const key = n => n.replace(/\d+/, d => d.padStart(3, '0')).replace(/_mid$/, '~1').replace(/_lo$/, '~2'), sizes = {}, packs = []; for (const [g, L] of Object.entries(group)) { const { file, size } = await pack(L.sort((a, b) => key(a[0]) < key(b[0]) ? -1 : 1)), f = `models/${g}.${createHash('sha1').update(file).digest('hex').slice(0, 10)}.png`; writeFileSync(join(out, f), file); Object.assign(sizes, size); packs.push({ f, n: file.length, m: L.map(l => l[0]) }); }
  const meta = JSON.parse(readFileSync(at('models/people/meta.json'))), speeds = []; for (let n = 0; `p${n}` in meta && `p${n}` in sizes; n++) speeds.push(meta['p' + n]); // walking speed of each person
  const whole = new Function(readFileSync(at('src/load.js'), 'utf8') + ';return Load.whole')(), map = packMap(readFileSync(at('src/city.json'), 'utf8'), whole), MAP = [`models/map.${createHash('sha1').update(map).digest('hex').slice(0, 10)}.json`, gzipSync(map).length], shaders = existsSync(at('src/shaders.json')) ? gzipSync(readFileSync(at('src/shaders.json'))).length : 0, total = packs.reduce((a, p) => a + p.n, MAP[1] + shaders); writeFileSync(join(out, MAP[0]), map); // the map; its size as it comes over the line
  const read = f => existsSync(at('media', f)) ? JSON.parse(readFileSync(at('media', f))) : null, words = read('posters.json') || {}; // the posters of the loading screen: picture, cut-out in front of the name, focus x y, top of the name (share of the height), lines, ink, side
  const scenes = (read('scenes.json') || []).map(s => { const w = words[s.id] || { lines: [s.place], ink: '#fff' }; return [s.file, s.front || '', ...s.focus, s.sky ? s.sky[0] : .07, w.lines, w.ink, (w.align === 'right' ? 1 : 0) + (w.wide === 'right' ? 2 : 0)]; });
  const page = html.replace('S = SCENES', () => 'S = ' + JSON.stringify(scenes)).replace('const META = SPEEDS;', () => `window.BYTES = ${total}; window.MAP = ${JSON.stringify(MAP)}; window.SHADERS = ${shaders}; window.MODELS = ${JSON.stringify(sizes)}; window.PACKS = ${JSON.stringify(packs)}; const META = ${JSON.stringify(speeds)};`); if (page === html) throw new Error('src/index.html: the line "const META = SPEEDS;" is gone');
  // the engine: only what the game uses (scripts/engine.mjs). Whole, when esbuild is missing: 54 Japanese marks in one search pattern are then written as codes, or a browser keeps the text at two bytes a letter
  if (!cdn) writeFileSync(join(out, 'playcanvas.min.js'), esbuild ? await trim(esbuild, engine, at('src')) : readFileSync(join(engine, 'playcanvas.min.js'), 'utf8').replace(/[^\x00-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))); writeFileSync(join(out, 'index.html'), page.replace('PCURL', cdn ? CDN : 'playcanvas.min.js'));
  copyFileSync(join(engine, 'playcanvas.dbg.js'), join(out, 'pc.js')); writeFileSync(join(out, 'test.html'), page.replace('PCURL', 'pc.js')); // for the tests: the engine with its checks switched on
  if (!quiet) console.log(`Built dist/: ${js.length} scripts, ${Object.keys(sizes).length} models, ${speeds.length} people, ${(total / 1e6).toFixed(1)} MB of data`); return { js, sizes, total };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await build({ cdn: process.argv.includes('--cdn') });
  // src/shaders.json holds the finished shader texts (scripts/shaders.py reads them off the running game). When the shaders have changed since, it is made anew; --old-shaders leaves it.
  // Where there is no Python with Playwright the old one stays: the game notices and makes what differs in the old way
  const file = at('src/shaders.json'), words = readdirSync(at('src')).filter(f => /\.js$/.test(f)).sort().flatMap(f => readFileSync(at('src', f), 'utf8').split('\n').filter(l => /\b(vec[234]|float|uniform|varying|sampler\w+|gl_\w+|\w*Material|material|shaderChunks)\b|#(define|if|endif|else)/.test(l))).join('\n');
  const mark = createHash('sha1').update(words + JSON.parse(readFileSync(at('node_modules/playcanvas/package.json'))).version).digest('hex').slice(0, 12), old = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (!old.startsWith(`{"mark":"${mark}"`) && !process.argv.includes('--old-shaders')) {
    console.log('The shaders have changed: reading their finished texts off the running game, two loads ...'); const r = spawnSync('python3', [at('scripts/shaders.py'), at('dist')], { stdio: 'inherit', timeout: 9e5, env: { ...process.env, MARK: mark } });
    if (r.status !== 0) console.warn('That did not work; src/shaders.json stays as it was. The game runs all the same, only its start is slower.'); else { copyFileSync(file, at('dist/shaders.json')); const n = readFileSync(file).length; for (const f of ['index.html', 'test.html']) { const p = at('dist', f); writeFileSync(p, readFileSync(p, 'utf8').replace(/window\.SHADERS = \d+;/, `window.SHADERS = ${n};`).replace(/window\.BYTES = (\d+);/, (_, b) => `window.BYTES = ${+b + n - old.length};`)); } }
  }
}
