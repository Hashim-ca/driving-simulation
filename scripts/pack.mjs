// Packs a .glb for the web: numbers as differences (src/unpack.js), then DEFLATE, then base64 in a JSON string, because every static host serves and compresses .json.
// It is undone at once as a check: what a phone gets is bit for bit the model. Finished ones are kept in node_modules/.cache, so only a changed model takes time.
import { deflateRawSync, deflateSync, crc32 as crc_ } from 'node:zlib'; import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'; import { createHash } from 'node:crypto'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const code = readFileSync(new URL('../src/unpack.js', import.meta.url), 'utf8'), Unpack = new Function(code + ';return Unpack')(), CACHE = fileURLToPath(new URL('../node_modules/.cache/soma-drive', import.meta.url));
export function pack(glb) {
  const file = join(CACHE, createHash('sha1').update(code).update(glb).digest('hex') + '.json'); if (existsSync(file)) return readFileSync(file, 'utf8');
  const g = new Uint8Array(glb), size = Buffer.alloc(4); size.writeUInt32LE(g.length); const d = deflateRawSync(Unpack.rows(g, false), { level: 9 }), s = JSON.stringify('!' + Buffer.concat([size, d]).toString('base64'));
  if (Buffer.compare(Buffer.from(Unpack.rows(Unpack.inflate(d, g.length), true)), Buffer.from(g))) throw new Error('scripts/pack.mjs: a model does not come back as it was');
  mkdirSync(CACHE, { recursive: true }); writeFileSync(file + '.' + process.pid, s); renameSync(file + '.' + process.pid, file); return s;
}

// ---------- bundles: a few files in place of a hundred. A picture of one point whose private chunk 'soMa' holds the models one after the other: name, size packed, size, data (src/unpack.js reads it)
const crc = crc_ || (b => { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; }), u32 = (v, big) => { const b = Buffer.alloc(4); big ? b.writeUInt32BE(v) : b.writeUInt32LE(v); return b; };
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([u32(data.length, true), t, u32(crc(t), true)]); };
export function bundle(list) { // [[name, glb], ...]
  const L = list.map(([name, glb]) => { const s = JSON.parse(pack(glb)), z = Buffer.from(s.slice(1), 'base64'), d = z.subarray(4); return Buffer.concat([Buffer.from([name.length]), Buffer.from(name), u32(d.length), u32(glb.length), d]); });
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])), chunk('soMa', Buffer.concat([u32(L.length), ...L])), chunk('IDAT', deflateSync(Buffer.from([0, 0]))), chunk('IEND', Buffer.alloc(0))]);
}
