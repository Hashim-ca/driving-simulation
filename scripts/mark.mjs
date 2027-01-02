// The fingerprint of everything that can change a shader's text: the game's code and the engine's version. src/shaders.json carries the one it was made for; if they differ,
// the build leaves the file out and "npm test" fails. Files that make no program do not count. scripts/shaders.py reads the fingerprint off the built page.
// Usage: node scripts/mark.mjs   says whether the file fits, exit 1 if not
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), NOT = /^(audio|diagnostics|sim|car|road|touch|type|unpack|load|builder|paint|lots_data|tech_list|smoke_puffs|shaders|route|places|nav|pace|beats)\.js$/;
export function mark() {
  const h = createHash('sha1').update(JSON.parse(readFileSync(join(root, 'node_modules/playcanvas/package.json'))).version);
  for (const f of readdirSync(join(root, 'src')).filter(f => f.endsWith('.js') && !NOT.test(f)).sort()) h.update('\0' + f + '\0').update(readFileSync(join(root, 'src', f)));
  return h.digest('hex').slice(0, 12);
}
export function fresh() { const f = join(root, 'src/shaders.json'); return existsSync(f) && readFileSync(f, 'utf8').slice(0, 40).startsWith(`{"mark":"${mark()}"`); }
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { if (fresh()) console.log('ok   src/shaders.json fits the code'); else { console.error('BAD  src/shaders.json is OLD: the code has changed since. Run "npm run shaders" (needs Python with Playwright), then build again'); process.exit(1); } }
