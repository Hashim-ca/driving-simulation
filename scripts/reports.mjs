// npm run reports: asks the city for the reports of the last year and writes src/reports_list.js, the list that comes with the game. What is asked for, and what never: src/reports.js
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), Reports = createRequire(import.meta.url)('../src/reports.js'), city = JSON.parse(readFileSync(root + 'src/city.json'));
const today = Math.floor(Date.now() / 864e5), from = today - 365;

const get = async url => { for (let i = 0; ; i++) try { const r = await fetch(url, { signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 300)); return await r.json(); } catch (e) { if (i > 2) throw e; } };
const singles = Reports.read(await get(Reports.ask(from)));
if (singles.length < 200) throw new Error(`only ${singles.length} reports: the data has changed, nothing written`);
const to = singles.reduce((m, r) => Math.max(m, r.day), 0); // the last day may be half there: the list ends before it
const whole = singles.filter(r => r.day < to);

// only what lies along a street one can drive in
const lines = [...city.lanes.map(l => l.slice(2)), ...city.names.flatMap(n => n[1])].map(l => l.map(v => v / 100)), [X0, X1, Z0, Z1] = city.play;
const near = (x, z, r) => lines.some(l => { for (let i = 0; i + 3 < l.length; i += 2) { const ex = l[i + 2] - l[i], ez = l[i + 3] - l[i + 1], t = Math.max(0, Math.min(1, ((x - l[i]) * ex + (z - l[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(x - l[i] - ex * t, z - l[i + 1] - ez * t) < r) return true; } return false; });
const here = whole.filter(r => r.x > X0 && r.x < X1 && r.z > Z0 && r.z < Z1 && near(r.x, r.z, 32)), list = Reports.keep(Reports.merge([], here), to), D = Reports.pack(list, to);
writeFileSync(root + 'src/reports_list.js', `// What people reported to the city along these streets, up to ${Reports.date(to - 1)}. Written by scripts/reports.mjs (npm run reports) from "311 Cases", data.sf.gov vw6y-z8j6, public domain (PDDL).\n// rows: kind, x and z in steps of ${D.step} m, days before \`to\`, times in a year, how many of them are open\nconst REPORTS = ${JSON.stringify(D)};\n`);
const T = {}; for (const r of here) (T[r.k] = T[r.k] || [0, 0, 0, 0])[0]++; for (const r of here) { if (to - r.day <= 90) T[r.k][1]++; if (r.open) T[r.k][2]++; } for (const p of list) T[p.k][3]++;
console.log(`${singles.length} reports in a year in the frame, ${here.length} along our streets, ${list.length} places shown; up to ${Reports.date(to - 1)}\n${'kind'.padEnd(12)}year  90 d  open  places shown`);
for (const k in T) console.log(k.padEnd(12) + T[k].map(v => String(v).padStart(4)).join('  '));
