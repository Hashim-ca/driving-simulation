// The corner colours of a pane are no colours: they tell light.js about the window (Face.glass in buildings.js). Whoever takes them for paint gets pink and blue. This builds the city twice,
// once with the codes and once with a plain grey in their place: everything else must have the same colours in both. And every pane must stand upright in the material that knows glass.
// Run: node tests/panes.js
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), src = path.join(__dirname, '../src'), world = require('./world.js');
const CODE = 'a[k] = i === 1 || i === 2 ? r1 : r0; a[k + 1] = i > 1 ? 255 : 0; a[k + 2] = hang * 32 + w.tone * 8 + dice; a[k + 3] = code;', text = fs.readFileSync(path.join(src, 'buildings.js'), 'utf8');
if (!text.includes(CODE)) { console.log('FAIL Face.tell in buildings.js has changed: put its line in here'); process.exit(1); }
const other = fs.mkdtempSync(path.join(os.tmpdir(), 'panes-')); for (const f of fs.readdirSync(src)) fs.symlinkSync(path.join(src, f), path.join(other, f)); fs.unlinkSync(path.join(other, 'buildings.js')); fs.writeFileSync(path.join(other, 'buildings.js'), text.replace(CODE, 'a[k] = a[k + 1] = a[k + 2] = 64; a[k + 3] = 100;'));
const look = dir => world(dir).meshes.filter(m => m.C).map(m => ({ name: m.name, file: m.file, P: m.P, I: m.I, C: m.C }));
const A = look(src), B = look(other); fs.rmSync(other, { recursive: true }); let panes = 0, lying = 0; const leaks = new Map();
if (A.length !== B.length) console.log('note: not the same number of meshes', A.length, B.length);
// corners may be welded differently: what counts is the set of [place, colour] in each material
const key = (m, i) => m.P[i * 3].toFixed(2) + ',' + m.P[i * 3 + 1].toFixed(2) + ',' + m.P[i * 3 + 2].toFixed(2), glass = (m, i) => m.name === 'plain' && m.C[i] >>> 24 < 200, had = new Map();
for (const m of B) for (let i = 0; i < m.C.length; i++) if (!glass(m, i)) { const k = m.name + ' ' + key(m, i); let s = had.get(k); if (!s) had.set(k, s = []); s.push(m.C[i]); }
for (const m of A) {
  for (let i = 0; i < m.C.length; i++) if (!glass(m, i)) { const s = had.get(m.name + ' ' + key(m, i)); if (s && s.includes(m.C[i])) continue; const k = m.name + ' ' + m.file, l = leaks.get(k) || leaks.set(k, { n: 0, at: key(m, i), c: m.C[i], was: s && s[0] }).get(k); l.n++; }
  if (m.name === 'plain') for (let t = 0; t < m.I.length; t += 3) { const [a, b, c] = [m.I[t], m.I[t + 1], m.I[t + 2]]; if (!glass(m, a)) continue; panes++; const p = (i, e) => m.P[i * 3 + e], u = [0, 1, 2].map(e => p(b, e) - p(a, e)), v = [0, 1, 2].map(e => p(c, e) - p(a, e)), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.abs(n[1]) > .5 * Math.hypot(...n)) lying++; }
}
let bad = 0; for (const [k, l] of leaks) { bad += l.n; console.log('     ', k, l.n, 'corners, one at', l.at, 'colour', [l.c & 255, l.c >> 8 & 255, l.c >> 16 & 255].join(), 'instead of', l.was === undefined ? 'nothing there' : [l.was & 255, l.was >> 8 & 255, l.was >> 16 & 255].join()); }
console.log(bad ? 'FAIL' : 'ok  ', `colours taken from a pane of glass: ${bad} corners`); console.log(lying ? 'FAIL' : 'ok  ', `panes that do not stand upright: ${lying} of ${panes / 2}`); process.exit(bad || lying ? 1 : 0);
