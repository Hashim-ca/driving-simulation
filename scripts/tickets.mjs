// Where and when parking tickets are written in these streets: `npm run tickets` asks the city's open data for sums and writes src/beats.js; what came out stands in data/out_tickets.md.
//
// Source: "SFMTA - Parking Citations & Fines", https://data.sf.gov/d/ab4h-6ztd, Public Domain Dedication and License, new every day, three days late.
// The question itself asks for sums only: how many tickets of one kind at one place in one hour of one day of the week, over thirteen weeks. No single ticket ever arrives here, and the columns
// with plates, states and ticket numbers are not named in it, nor will they be. tests/tickets.js holds this. The data names no officers; the one in the game is made up.
import { writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), at = f => fileURLToPath(new URL('../' + f, import.meta.url));

export const ASKED = ['the_geom', 'date_extract_hh(citation_issued_datetime) as hour', 'date_extract_dow(citation_issued_datetime) as day', 'violation_desc as kind', 'fine_amount as fine', 'count(*) as n'];
const TO = process.argv[2] || '2026-12-20', DAY = 864e5, FROM = new Date(Date.parse(TO) - 90 * DAY).toISOString().slice(0, 10); // thirteen whole weeks up to TO
// the map lies along the streets, not along the compass: metres from 3rd and Brannan, x along Bryant towards the bay, z along 2nd towards King Street. The two corners fix the turn
const O = [37.7797, -122.3938], KY = 110990, KX = 111320 * Math.cos(O[0] * Math.PI / 180), en = (la, lo) => [(lo - O[1]) * KX, (la - O[0]) * KY], a = en(37.7830916, -122.39362), b = en(37.7795294, -122.3981438), L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
const place = ([lo, la]) => { const [e, n] = en(la, lo); return [-(e * ux + n * uy), -e * uy + n * ux]; };
// the city's short words, and which of them the game can show at a car that stands at the kerb
const KINDS = { meter: ['METER DTN', 'MTR OUT DT', 'PRK METER'], limit: ['RES/OT', 'OT PK DT', 'OT OUT DT'], loading: ['YEL ZONE', 'TRK ZONE', 'WHITE ZONE'], barred: ['PRK PROHIB', 'RED ZONE', 'PK PHB OTD', 'TMP PK RES'], bike: ['BLK BIKE L'], double: ['DBL PARK'], bus: ['BUS ZONE'], sweep: ['STR CLEAN'] };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const q = new URLSearchParams({ $select: ASKED.join(','), $group: 'the_geom,hour,day,kind,fine', $where: `within_box(the_geom,37.7925,-122.4005,37.7735,-122.3850) and citation_issued_datetime between '${FROM}T00:00:00' and '${TO}T23:59:59'`, $limit: '50000' });
  const R = await (await fetch('https://data.sf.gov/resource/ab4h-6ztd.json?' + q)).json(); if (!Array.isArray(R) || R.length >= 5e4) throw new Error('The city answers otherwise than expected: ' + JSON.stringify(R).slice(0, 200));
  const { Sim } = require('../tests/world.js')(), roads = Sim.links.filter(k => !k.rail && !k.bike && k.len > 20), B = [], mid = [0, 0, 0];
  // a block: all lanes of one street between the same two crossings
  for (const k of roads) { const p = k.at(0, [0, 0, 0]), e = k.at(k.len, [0, 0, 0]), x = Math.abs(p[0] - e[0]) > Math.abs(p[1] - e[1]), i = x ? 0 : 1, lo = Math.min(p[i], e[i]), hi = Math.max(p[i], e[i]); k.at(k.len / 2, mid); let m = B.find(b => b.st === k.st && b.x === x && Math.min(hi, b.hi) - Math.max(lo, b.lo) > .5 * Math.min(hi - lo, b.hi - b.lo)); if (!m) B.push(m = { st: k.st, x, lo, hi, L: [], n: Array(24).fill(0), kinds: {}, fines: {} }); m.lo = Math.min(m.lo, lo); m.hi = Math.max(m.hi, hi); m.L.push(k); }
  let near = 0, all = 0, money = 0, hours = Array(24).fill(0), kinds = {}; const fines = {};
  for (const r of R) { const n = +r.n, [x, z] = place(r.the_geom.coordinates), kind = Object.keys(KINDS).find(k => KINDS[k].includes(r.kind)) || 'other'; all += n; let best = 32, m = null; for (const b of B) for (const k of b.L) { if (k.L.far(x, z, best)) continue; const [d] = k.L.near(x, z, k.a, k.b, best); if (d < best) { best = d; m = b; } } if (!m) continue;
    near += n; money += n * +r.fine; (fines[kind] = fines[kind] || {})[r.fine] = (fines[kind][r.fine] || 0) + n; kinds[r.kind] = (kinds[r.kind] || 0) + n; if (+r.day < 1 || +r.day > 5) continue; m.n[+r.hour] += n; hours[+r.hour] += n; m.kinds[kind] = (m.kinds[kind] || 0) + n; }
  const most = o => Object.entries(o).sort((a, b) => b[1] - a[1]), typical = k => +(most(fines[k] || {})[0] || [0])[0], cross = b => { const N = roads.filter(k => k.st !== b.st), c = v => { let d = 30, s = ''; for (const k of N) for (const u of [0, k.len]) { const p = k.at(u, [0, 0, 0]), o = b.L[0].at(b.L[0].len / 2, [0, 0, 0]); const e = Math.hypot(p[b.x ? 0 : 1] - v, p[b.x ? 1 : 0] - o[b.x ? 1 : 0]); if (e < d) { d = e; s = k.st; } } return s; }; return [c(b.lo - 8), c(b.hi + 8)]; };
  const out = B.filter(b => b.n.some(Boolean)).map(b => { const p = b.L[0].at(b.L[0].len / 2, [0, 0, 0]), o = Math.round(p[b.x ? 1 : 0]); return { st: b.st, seg: b.x ? [Math.round(b.lo), o, Math.round(b.hi), o] : [o, Math.round(b.lo), o, Math.round(b.hi)], n: b.n, sum: b.n.reduce((p, q) => p + q), at: b.n[12] + b.n[13], kinds: most(b.kinds), cross: cross(b) }; }).sort((p, q) => q.at - p.at || q.sum - p.sum);
  const weekdays = 65, F = Object.fromEntries(['meter', 'limit', 'loading', 'barred', 'bike', 'double', 'bus'].map(k => [k, typical(k)]));
  writeFileSync(at('src/beats.js'), `// Written by scripts/tickets.mjs, not by hand. Parking tickets on these streets from Monday to Friday, ${FROM} to ${TO}, summed by block and hour. Source: SFMTA - Parking Citations & Fines, data.sf.gov/d/ab4h-6ztd (PDDL).\n// L: street, the block from x, z to x, z in metres, tickets in each hour of the day over ${weekdays} working days. fine: what the city asks, in dollars, by kind of place\nconst Beats = { from: '${FROM}', to: '${TO}', days: ${weekdays}, fine: ${JSON.stringify(F)}, L: [\n${out.map(b => '  ' + JSON.stringify([b.st, ...b.seg, b.n])).join(',\n')}\n] };\nif (typeof module !== 'undefined') module.exports = Beats;\n`);
  const names = b => `${b.st}, ${b.cross.filter(Boolean).join(' to ')}`; console.log(JSON.stringify({ FROM, TO, rows: R.length, all, near, money, month: Math.round(near / 91 * 30.4), moneyMonth: Math.round(money / 91 * 30.4), hours, F, kinds: most(kinds).slice(0, 14), blocks: out.length }, null, 0)); for (const b of out.slice(0, 16)) console.log(names(b).padEnd(34), 'a working day', (b.sum / weekdays).toFixed(2), 'noon to two', (b.at / weekdays).toFixed(2), b.kinds.slice(0, 3).map(k => k.join(' ')).join(', '));
}
