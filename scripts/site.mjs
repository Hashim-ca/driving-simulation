// Writes the finished game into a folder of another website, to be served below a path of its own.
// Usage: node scripts/site.mjs <folder> <address>    e.g. node scripts/site.mjs ../personal-site/public/drive-around-soma https://www.hashimkhawaja.com/drive-around-soma
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync, readdirSync, renameSync } from 'node:fs'; import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const [out, address] = process.argv.slice(2); if (!out || !address) { console.error('Usage: node scripts/site.mjs <folder> <address>'); process.exit(1); }
const url = address.replace(/\/$/, ''), path = new URL(url).pathname + '/', about = 'Drive through San Francisco’s SoMa in your browser: South Park, the Embarcadero, 2nd to 4th Street.';
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); await build({ out });
for (const f of ['pc.js', 'test.html', 'city.json', 'media/scenes.json', 'media/posters.json']) rmSync(join(out, f), { force: true }); // only for the tests and the build
// Everything but the page itself lies in a folder named after its contents: v-<hash>. So a browser may keep it for good, and a new version is a new folder. For that the other site has to
// send "Cache-Control: public, max-age=31536000, immutable" for <path>/v-*/ (data/out_fast_bytes.md); without it all works as before, only the second visit asks for every file again
const all = f => readdirSync(f, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1).flatMap(e => e.isDirectory() ? all(join(f, e.name)) : [join(f, e.name)]), h = createHash('sha1'); for (const f of all(out)) h.update(f.slice(out.length) + '\0').update(readFileSync(f)); const v = 'v-' + h.digest('hex').slice(0, 10), things = readdirSync(out).filter(f => f !== 'index.html'); mkdirSync(join(out, v)); for (const f of things) renameSync(join(out, f), join(out, v, f));
for (const f of ['card.jpg', 'icon.png', 'icon-180.png']) copyFileSync(join(dirname(fileURLToPath(import.meta.url)), f), join(out, f));
// opened from the Home Screen it runs without the browser's bars
writeFileSync(join(out, 'app.webmanifest'), JSON.stringify({ id: path, name: 'SoMa Drive', short_name: 'SoMa Drive', start_url: path.replace(/\/$/, ''), scope: path.replace(/\/$/, ''), display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'any', background_color: '#16181a', theme_color: '#16181a', icons: [{ src: path + 'icon-180.png', sizes: '180x180', type: 'image/png' }, { src: path + 'icon.png', sizes: '512x512', type: 'image/png' }] }));
const head = `<base href="${path}${v}/">
<link rel="manifest" href="${path}app.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="${path}icon-180.png">
<link rel="canonical" href="${url}"><meta name="description" content="${about}">
<meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:title" content="SoMa Drive"><meta property="og:description" content="${about}">
<meta property="og:image" content="${url}/card.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`;
const file = join(out, 'index.html'), page = readFileSync(file, 'utf8'), done = page.replace('<title>', () => head + '\n<title>').replace(/<meta name="claude:search"[^>]*>\n?/, ''); if (done === page) throw new Error('index.html has no <title>');
writeFileSync(file, done);
