// Writes the finished game into a folder of another website, to be served below a path of its own.
// Usage: node scripts/site.mjs <folder> <address>    e.g. node scripts/site.mjs ../personal-site/public/drive-around-soma https://www.hashimkhawaja.com/drive-around-soma
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';

const [out, address] = process.argv.slice(2); if (!out || !address) { console.error('Usage: node scripts/site.mjs <folder> <address>'); process.exit(1); }
const url = address.replace(/\/$/, ''), path = new URL(url).pathname + '/', about = 'Drive through San Francisco’s SoMa in your browser: South Park, the Embarcadero, 2nd to 4th Street.';
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); build({ out });
for (const f of ['pc.js', 'test.html', 'media/scenes.json', 'media/posters.json']) rmSync(join(out, f), { force: true }); // only for the tests and the build
copyFileSync(join(dirname(fileURLToPath(import.meta.url)), 'card.jpg'), join(out, 'card.jpg'));
const head = `<base href="${path}">
<link rel="canonical" href="${url}"><meta name="description" content="${about}">
<meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:title" content="SoMa Drive"><meta property="og:description" content="${about}">
<meta property="og:image" content="${url}/card.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`;
const file = join(out, 'index.html'), page = readFileSync(file, 'utf8'), done = page.replace('<title>', () => head + '\n<title>').replace(/<meta name="claude:search"[^>]*>\n?/, ''); if (done === page) throw new Error('index.html has no <title>');
writeFileSync(file, done);
