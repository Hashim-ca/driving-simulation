// Puts the game together in dist/: the code without its remarks and blanks, the models packed in four bundles (scripts/pack.mjs), and an index.html that
// knows their sizes for the loading bar. Usage: node scripts/build.mjs [--cdn]   --cdn loads the PlayCanvas engine from jsDelivr instead of a local copy
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, cpSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { pack, packMap } from './pack.mjs';
import { fine } from './fine.mjs';
import { spare } from './spare.mjs';
import { engine as trim } from './engine.mjs';
import { mark, fresh } from './mark.mjs';
import { crate } from './crate.mjs';
const esbuild = await import('esbuild').catch(() => null); // makes the scripts smaller: a quarter less to download. Without it they go out as they are

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => join(root, ...p), CDN = 'https://cdn.jsdelivr.net/npm/playcanvas@2.24.2/build/playcanvas.min.js';

// city: true works out the finished city if it is not in the cache yet (half a minute, more on a busy machine), false leaves it out, else it comes along if it is there
export async function build({ cdn = false, out = at('dist'), quiet = false, city = process.env.CITY ? process.env.CITY === '1' : undefined } = {}) {
  const engine = at('node_modules/playcanvas/build'); if (!existsSync(engine)) throw new Error('The PlayCanvas engine is missing. Run "npm install" first.');
  rmSync(join(out, 'models'), { recursive: true, force: true }); mkdirSync(join(out, 'models'), { recursive: true });
  const texts = fresh(); rmSync(join(out, 'shaders.json'), { force: true }); // finished shader texts that no longer fit the code stay at home: the game would make every program twice
  const html = readFileSync(at('src/index.html'), 'utf8'), js = [...html.matchAll(/<script src="([\w.]+\.js)"/g)].map(m => m[1]);
  js.push('diagnostics.js'); // fetched on demand by the phone test
  for (const f of [...js, 'city.json', ...(texts ? ['shaders.json'] : []), ...(existsSync(at('src/mirror.json')) ? ['mirror.json'] : [])]) if (esbuild && f.endsWith('.js')) writeFileSync(join(out, f), esbuild.transformSync(readFileSync(at('src', f), 'utf8'), { minify: !process.env.PLAIN, legalComments: 'none' }).code); else copyFileSync(at('src', f), join(out, f)); // names that other files use stay
  if (existsSync(at('media'))) cpSync(at('media'), join(out, 'media'), { recursive: true }); // pictures of the loading screen
  // everything big travels in bundles: the baked light, the cars, each followed by its simpler versions, the driver's cabin (early: the first drive waits for it), the people, the rest.
  // The cars are one bundle a kind, what is small in one, and the people three: whoever comes back after a release loads only the bundles that changed. All in all that is 2 % more
  const group = { ...(existsSync(at('src/light.json')) ? { light: [['light', readFileSync(at('src/light.json'))]] } : {}), ...(existsSync(at('src/light_golden.json')) ? { light_golden: [['light_golden', readFileSync(at('src/light_golden.json'))]] } : {}), cars: [], cabin: [], people: [], rest: [], late: [] }, LATE = { coupe_in: 'late' }, SMALL = /^(cargobike|cyclist|dock|driver|ebike|kiosk|leaf|moped|pax|scooter|steer)/; // late: fetched after the start, by whoever wants it (Load.model). It does not count for the loading bar
  for (const dir of ['cars', 'people', 'animals', 'trains']) for (const f of readdirSync(at('models', dir)).filter(f => f.endsWith('.glb'))) {
    let b = fine(readFileSync(at('models', dir, f))); if (dir === 'cars' && /_mid\.glb$/.test(f) && !SMALL.test(f)) b = spare(b, { max: .004, tint: 5, bend: .9 }); /* a middle car, seen from 20 m on, loses the triangles nobody can see from there */ if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - b.length % 4, ' ')]); const n = basename(f, '.glb'); const g = LATE[n] || (group[n] ? n : dir === 'cars' && !SMALL.test(n) ? 'cars_' + n.replace(/_(mid|lo)$/, '') : dir === 'people' && /^p\d+$/.test(n) ? 'people_' + 'abc'[Math.floor(n.slice(1) / 6)] : dir in group ? dir : 'rest'); (group[g] = group[g] || []).push([n, b]);
  }
  const key = n => n.replace(/\d+/, d => d.padStart(3, '0')).replace(/_mid$/, '~1').replace(/_lo$/, '~2'), sizes = {}, packs = []; for (const g of ['light', 'cars', ...Object.keys(group).filter(g => g.startsWith('cars_')).sort(), 'cabin', ...Object.keys(group).filter(g => g.startsWith('people')).sort(), 'rest', 'late', 'light_golden']) { const L = group[g]; if (!L || !L.length) continue; const { file, size } = await pack(L.sort((a, b) => key(a[0]) < key(b[0]) ? -1 : 1)), f = `models/${g}.${createHash('sha1').update(file).digest('hex').slice(0, 10)}.png`; writeFileSync(join(out, f), file); Object.assign(sizes, size); packs.push({ f, n: file.length, m: L.map(l => l[0]), ...(g === 'late' || g === 'light_golden' ? { late: 1 } : {}) }); }
  const meta = JSON.parse(readFileSync(at('models/people/meta.json'))), speeds = []; for (let n = 0; `p${n}` in meta && `p${n}` in sizes; n++) speeds.push(meta['p' + n]); // walking speed of each person
  const whole = new Function(readFileSync(at('src/load.js'), 'utf8') + ';return Load.whole')(), map = packMap(readFileSync(at('src/city.json'), 'utf8'), whole), MAP = [`models/map.${createHash('sha1').update(map).digest('hex').slice(0, 10)}.json`, gzipSync(map).length], shaders = texts ? gzipSync(readFileSync(at('src/shaders.json'))).length : 0, total = packs.reduce((a, p) => a + (p.late ? 0 : p.n), MAP[1] + shaders); writeFileSync(join(out, MAP[0]), map); // the map; its size as it comes over the line
  const box = city === false ? null : await crate({ src: at('src'), media: at('media/fonts'), quiet, make: city === true }), finished = box && { files: box.files.map(f => { const name = `models/${f.name}.${createHash('sha1').update(f.data).digest('hex').slice(0, 10)}.png`; writeFileSync(join(out, name), f.data); return [name, f.data.length]; }), reports: box.reports };
  if (!box && city === undefined && !quiet) console.log('Without the finished city: phones work it out themselves. With it: node scripts/build.mjs --city');
  const codemark = createHash('sha1').update(js.map(f => readFileSync(at('src', f), 'utf8')).join('\n') + MAP[0]).digest('hex').slice(0, 12); // names the game's code and map: what a browser has kept from another one is thrown away (src/keep.js)
  const read = f => existsSync(at('media', f)) ? JSON.parse(readFileSync(at('media', f))) : null, words = read('posters.json') || {}; // the posters of the loading screen: picture, cut-out in front of the name, focus x y, top of the name (share of the height), lines, ink, side, a tiny preview that is part of the page
  const scenes = (read('scenes.json') || []).map(s => { const w = words[s.id] || { lines: [s.place], ink: '#fff' }; return [s.file, s.front || '', ...s.focus, s.sky ? s.sky[0] : .07, w.lines, w.ink, (w.align === 'right' ? 1 : 0) + (w.wide === 'right' ? 2 : 0), ...(s.tiny ? [s.tiny] : [])]; });
  const page = html.replace('S = SCENES', () => 'S = ' + JSON.stringify(scenes)).replace('const META = SPEEDS;', () => `window.BYTES = ${total}; window.MAP = ${JSON.stringify(MAP)}; window.CRATE = ${JSON.stringify(finished)}; window.SHADERS = ${shaders}; window.SHADERMARK = '${mark()}'; window.CODEMARK = '${codemark}'; window.MODELS = ${JSON.stringify(sizes)}; window.PACKS = ${JSON.stringify(packs)}; const META = ${JSON.stringify(speeds)};`); if (page === html) throw new Error('src/index.html: the line "const META = SPEEDS;" is gone');
  // the engine: only what the game uses (scripts/engine.mjs). Whole, when esbuild is missing: 54 Japanese marks in one search pattern are then written as codes, or a browser keeps the text at two bytes a letter
  if (!cdn) writeFileSync(join(out, 'playcanvas.min.js'), esbuild ? await trim(esbuild, engine, at('src')) : readFileSync(join(engine, 'playcanvas.min.js'), 'utf8').replace(/[^\x00-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))); writeFileSync(join(out, 'index.html'), page.replace('PCURL', cdn ? CDN : 'playcanvas.min.js'));
  copyFileSync(join(engine, 'playcanvas.dbg.js'), join(out, 'pc.js')); writeFileSync(join(out, 'test.html'), page.replace('PCURL', 'pc.js')); // for the tests: the engine with its checks switched on
  if (!texts) console.warn('\n!!! src/shaders.json is OLD: the code has changed since. This build is right but starts slower: it goes without the file. Before a release: npm run shaders\n');
  if (!quiet) console.log(`Built dist/: ${js.length} scripts, ${Object.keys(sizes).length} models, ${speeds.length} people, ${(total / 1e6).toFixed(1)} MB of data`); return { js, sizes, total };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await build({ cdn: process.argv.includes('--cdn'), city: process.argv.includes('--city') || undefined });
