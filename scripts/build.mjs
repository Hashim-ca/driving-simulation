// Puts the game together in dist/: the code as it is, every model packed in a small JSON file (scripts/pack.mjs; any static host serves those), and an index.html that
// knows their sizes for the loading bar. Usage: node scripts/build.mjs [--cdn]   --cdn loads the PlayCanvas engine from jsDelivr instead of a local copy
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, cpSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { pack, bundle } from './pack.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => join(root, ...p), CDN = 'https://cdn.jsdelivr.net/npm/playcanvas@2.24.2/build/playcanvas.min.js';

export function build({ cdn = false, out = at('dist'), quiet = false } = {}) {
  const engine = at('node_modules/playcanvas/build'); if (!existsSync(engine)) throw new Error('The PlayCanvas engine is missing. Run "npm install" first.');
  rmSync(join(out, 'models'), { recursive: true, force: true }); mkdirSync(join(out, 'models'), { recursive: true });
  const html = readFileSync(at('src/index.html'), 'utf8'), js = [...html.matchAll(/<script src="([\w.]+\.js)"/g)].map(m => m[1]);
  for (const f of [...js, 'city.json', 'light.json'].filter(f => f !== 'light.json' || existsSync(at('src', f)))) copyFileSync(at('src', f), join(out, f));
  if (existsSync(at('media'))) cpSync(at('media'), join(out, 'media'), { recursive: true }); // pictures of the loading screen
  const sizes = {}, glb = {}; for (const dir of ['cars', 'people', 'animals', 'trains']) for (const f of readdirSync(at('models', dir)).filter(f => f.endsWith('.glb')).sort()) {
    let b = readFileSync(at('models', dir, f)); if (b.length % 4) b = Buffer.concat([b, Buffer.alloc(4 - b.length % 4, ' ')]); const n = basename(f, '.glb'), s = pack(b); glb[n] = b; writeFileSync(join(out, 'models', n + '.json'), s); sizes[n] = s.length;
  }
  const meta = JSON.parse(readFileSync(at('models/people/meta.json'))), speeds = []; for (let n = 0; `p${n}` in meta && `p${n}` in sizes; n++) speeds.push(meta['p' + n]); // walking speed of each person
  const city = readFileSync(at('src/city.json')).length, total = Object.values(sizes).reduce((a, b) => a + b, 0) + city, models = Object.fromEntries(Object.entries(sizes).sort((a, b) => b[1] - a[1]));
  // models travel in a few bundles that end at about the same time: a car with its simpler versions, all people together. The driver's cabin is on its own, and early: the first drive waits for it
  const kin = {}; for (const n in sizes) { const k = /^p\d/.test(n) ? n : n.replace(/_(mid|lo)$/, ''); (kin[k] = kin[k] || []).push(n); } delete kin.cabin; const groups = Array.from({ length: 5 }, () => ({ s: 0, m: [] })), weigh = L => L.reduce((a, n) => a + sizes[n], 0);
  for (const L of Object.values(kin).sort((a, b) => weigh(b) - weigh(a))) { const g = groups.reduce((a, b) => b.s < a.s ? b : a); g.s += weigh(L); g.m.push(...L.sort((a, b) => a.length - b.length || (a < b ? -1 : 1))); }
  const packs = [groups[0].m, ['cabin'], ...groups.slice(1).map(g => g.m)].map((m, i) => { const b = bundle(m.map(n => [n, glb[n]])), f = `models/${'abcdef'[i]}.${createHash('sha1').update(b).digest('hex').slice(0, 10)}.png`; writeFileSync(join(out, f), b); return { f, n: b.length, m }; });
  const read = f => existsSync(at('media', f)) ? JSON.parse(readFileSync(at('media', f))) : null, words = read('posters.json') || {}; // the posters of the loading screen: picture, cut-out in front of the name, focus x y, top of the name (share of the height), lines, ink, side
  const scenes = (read('scenes.json') || []).map(s => { const w = words[s.id] || { lines: [s.place], ink: '#fff' }; return [s.file, s.front || '', ...s.focus, s.sky ? s.sky[0] : .07, w.lines, w.ink, (w.align === 'right' ? 1 : 0) + (w.wide === 'right' ? 2 : 0)]; });
  const page = html.replace('S = SCENES', () => 'S = ' + JSON.stringify(scenes)).replace('const META = SPEEDS;', () => `window.BYTES = ${total}; window.CITY = ${city}; window.MODELS = ${JSON.stringify(models)}; window.PACKS = ${JSON.stringify(packs)}; const META = ${JSON.stringify(speeds)};`); if (page === html) throw new Error('src/index.html: the line "const META = SPEEDS;" is gone');
  // 54 Japanese marks in one search pattern of the engine are written as codes: with them a browser keeps its whole text at two bytes a letter, 5.8 MB instead of 2.9
  if (!cdn) writeFileSync(join(out, 'playcanvas.min.js'), readFileSync(join(engine, 'playcanvas.min.js'), 'utf8').replace(/[^\x00-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))); writeFileSync(join(out, 'index.html'), page.replace('PCURL', cdn ? CDN : 'playcanvas.min.js'));
  copyFileSync(join(engine, 'playcanvas.dbg.js'), join(out, 'pc.js')); writeFileSync(join(out, 'test.html'), page.replace('PCURL', 'pc.js')); // for the tests: the engine with its checks switched on
  if (!quiet) console.log(`Built dist/: ${js.length} scripts, ${Object.keys(sizes).length} models, ${speeds.length} people, ${(total / 1e6).toFixed(1)} MB of data`); return { js, sizes, total };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) build({ cdn: process.argv.includes('--cdn') });
