// Builds the game, serves it, and builds again when a file in src/ or models/ changes (then reload the page).
// Usage: node scripts/serve.mjs [port]   Open the second address on a phone in the same Wi-Fi.
import { createServer } from 'node:http';
import { createReadStream, statSync, watch } from 'node:fs';
import { join, dirname, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { build } from './build.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(root, 'dist'), port = +(process.argv[2] || process.env.PORT || 8080);
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
await build();
createServer((q, r) => {
  let p; try { p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { p = ''; } const f = join(dist, p.endsWith(sep) || p === '.' || !p ? 'index.html' : p); let s; try { s = f.startsWith(dist) && statSync(f); } catch { }
  if (!s || !s.isFile()) { r.writeHead(404); r.end('Not found'); return; } r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream', 'content-length': s.size, 'cache-control': 'no-store' }); if (q.method === 'HEAD') r.end(); else createReadStream(f).pipe(r);
}).on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. Try: npm start -- ${port + 1}` : e.message); process.exit(1); }).listen(port, () => {
  console.log(`\n  On this computer:  http://localhost:${port}`); for (const l of Object.values(networkInterfaces()).flat()) if (l && l.family === 'IPv4' && !l.internal) console.log(`  On your phone:     http://${l.address}:${port}`); console.log('\n  Ctrl+C stops it.\n');
});
let t; for (const d of ['src', 'models', 'media']) try { watch(join(root, d), { recursive: true }, (e, f) => { if (!f || !/\.(js|json|html|glb|webp)$/.test(f)) return; clearTimeout(t); t = setTimeout(async () => { try { await build(); console.log('Changed:', f, '- reload the page'); } catch (e) { console.error(e.message); } }, 300); }); } catch { }
