// Writes the finished game into a folder of another website, to be served below a path of its own.
// Usage: node scripts/site.mjs <folder> <address>    e.g. node scripts/site.mjs ../my-site/public/soma-drive https://example.org/soma-drive
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync, readdirSync, renameSync, existsSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const [out, address] = process.argv.slice(2); if (!out || !address) { console.error('Usage: node scripts/site.mjs <folder> <address>'); process.exit(1); }
const url = address.replace(/\/$/, ''), path = new URL(url).pathname + '/', about = 'Drive a sports car through a real piece of San Francisco: South Park, the Embarcadero, 2nd to 4th Street. It runs in your phone’s browser, nothing to install.', name = 'SoMa Drive: drive San Francisco in your browser';
// The finished city along with the game? true: a phone that is slow, on a line that is fast, loads up to 11.7 MB more on its first visit and drives sooner (src/load.js, Load.choose);
// true: slow phones on a good line fetch the finished city instead of building it (Load.choose). CITY=1 or CITY=0 in front of the command says it for one time
const CITY = process.env.CITY ? process.env.CITY === '1' : true;
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); await build({ out, city: CITY });
for (const f of ['pc.js', 'test.html', 'city.json', 'media/scenes.json', 'media/posters.json']) rmSync(join(out, f), { force: true }); // only for the tests and the build
// Every file lies in a folder named after its own contents, v-<hash>/, the pictures and typefaces together in one. So a browser may keep each of them for good, and a new version costs
// only what has really changed: the engine, the baked light, the map, the pictures and every script or model that is as it was are taken from what the phone has. One hash over
// everything, as it was before, made whoever came back after a release load all nine megabytes anew. The other site has to send "Cache-Control: public, max-age=31536000, immutable"
// for <path>/v-*/ (data/out_fast_bytes.md); without it all works as before, only the second visit asks for every file again
{
  const at = f => join(out, f), sum = L => { const h = createHash('sha1'); for (const b of L) h.update(b); return 'v-' + h.digest('hex').slice(0, 10); }, moved = new Map(); // name as the code says it -> new place
  const all = f => readdirSync(at(f), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(e => e.isDirectory() ? all(join(f, e.name)) : [join(f, e.name)]);
  const put = (f, to) => { mkdirSync(join(out, dirname(to)), { recursive: true }); renameSync(at(f), at(to)); };
  { const M = all('media'), v = sum(M.flatMap(f => [f + '\0', readFileSync(at(f))])); renameSync(at('media'), at('media~')); mkdirSync(at(v)); renameSync(at('media~'), at(v + '/media')); moved.set('media/', v + '/media/'); }
  const files = readdirSync(out, { withFileTypes: true }).filter(e => e.isFile() && e.name !== 'index.html').map(e => e.name), code = files.filter(f => /\.js$/.test(f) && f !== 'playcanvas.min.js');
  for (const f of [...all('models'), ...files.filter(f => !code.includes(f))]) { const v = sum([readFileSync(at(f))]); put(f, `${v}/${f}`); moved.set(f, `${v}/${f}`); }
  rmSync(at('models'), { recursive: true, force: true });
  // the names stand in the code as "media/..., 'mirror.json', \`roofs.json\`": right after a quote, a bracket or, in the typefaces, the address before them
  const tell = t => { for (const [a, b] of moved) t = t.replace(new RegExp(`(?<=["'\`(}])${a.replace(/[.]/g, '\\.')}${a.endsWith('/') ? '' : '(?=["\'\`)])'}`, 'g'), () => b); return t; };
  for (const f of code) { const text = tell(readFileSync(at(f), 'utf8')); writeFileSync(at(f), text); const v = sum([text]); put(f, `${v}/${f}`); moved.set(f, `${v}/${f}`); }
  const page = readFileSync(at('index.html'), 'utf8'), done = tell(page); for (const [a, b] of moved) if (!done.includes(b) && !code.some(f => readFileSync(at(moved.get(f)), 'utf8').includes(b))) throw new Error(`site.mjs: nobody asks for ${a}`);
  const lost = [...done.matchAll(/<script[^>]* src="([^"]+)"/g)].map(m => m[1]).filter(f => !existsSync(at(f))); if (lost.length) throw new Error('site.mjs: not there: ' + lost); writeFileSync(at('index.html'), done);
}
for (const f of ['card.jpg', 'icon.png', 'icon-180.png']) copyFileSync(join(dirname(fileURLToPath(import.meta.url)), f), join(out, f));
// chats and search engines keep a share picture by its address, so a new picture gets a new one
const card = `card-${createHash('sha1').update(readFileSync(join(out, 'card.jpg'))).digest('hex').slice(0, 8)}.jpg`; copyFileSync(join(out, 'card.jpg'), join(out, card));
// opened from the Home Screen it runs without the browser's bars
writeFileSync(join(out, 'app.webmanifest'), JSON.stringify({ id: path, name: 'SoMa Drive', short_name: 'SoMa Drive', start_url: path.replace(/\/$/, ''), scope: path.replace(/\/$/, ''), display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'any', background_color: '#16181a', theme_color: '#16181a', icons: [{ src: path + 'icon-180.png', sizes: '180x180', type: 'image/png' }, { src: path + 'icon.png', sizes: '512x512', type: 'image/png' }] }));
const head = `<base href="${path}">
<link rel="manifest" href="${path}app.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="${path}icon-180.png">
<link rel="canonical" href="${url}"><meta name="description" content="${about}">
<meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:title" content="${name}"><meta property="og:site_name" content="SoMa Drive"><meta property="og:description" content="${about}">
<meta property="og:image" content="${url}/${card}"><meta property="og:image:alt" content="A dark blue sports car on the Embarcadero, palms and the Bay Bridge behind it"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`;
const file = join(out, 'index.html'), page = readFileSync(file, 'utf8'), done = page.replace('<title>', () => head + '\n<title>').replace('<title>SoMa Drive</title>', `<title>${name}</title>`).replace(/<meta name="claude:search"[^>]*>\n?/, ''); if (done === page) throw new Error('index.html has no <title>');
writeFileSync(file, done);
