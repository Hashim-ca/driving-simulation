// Packs a .glb for the web: numbers as differences (src/unpack.js), then DEFLATE, then base64 in a JSON string, because every static host serves and compresses .json.
// It is undone at once as a check: what a phone gets is bit for bit the model. Finished ones are kept in node_modules/.cache, so only a changed model takes time.
import { deflateRawSync } from 'node:zlib'; import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const code = readFileSync(new URL('../src/unpack.js', import.meta.url), 'utf8'), Unpack = new Function(code + ';return Unpack')(), CACHE = fileURLToPath(new URL('../node_modules/.cache/soma-drive', import.meta.url));
export function pack(glb) {
  const file = join(CACHE, createHash('sha1').update(code).update(glb).digest('hex') + '.json'); if (existsSync(file)) return readFileSync(file, 'utf8');
  const g = new Uint8Array(glb), size = Buffer.alloc(4); size.writeUInt32LE(g.length); const d = deflateRawSync(Unpack.rows(g, false), { level: 9 }), s = JSON.stringify('!' + Buffer.concat([size, d]).toString('base64'));
  if (Buffer.compare(Buffer.from(Unpack.rows(Unpack.inflate(d, g.length), true)), Buffer.from(g))) throw new Error('scripts/pack.mjs: a model does not come back as it was');
  mkdirSync(CACHE, { recursive: true }); writeFileSync(file + '.' + process.pid, s); renameSync(file + '.' + process.pid, file); return s;
}
