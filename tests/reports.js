// The city's reports in the game: node tests/reports.js
// What is asked for, what is kept and what never gets in; the same report always lies in the same place; how much of what lies about is real.
'use strict';
const fs = require('fs'), path = require('path'), at = (...p) => path.join(__dirname, '..', ...p), Reports = require('../src/reports.js'); let bad = 0;
const ok = (name, v, lo, hi) => { const good = v >= lo && v <= hi; if (!good) bad++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}: ${+(+v).toFixed(3)}  [${lo}..${hi}]`); };

// ---------- nothing about people. The question, the list and the texts are searched for every word that must not be there
const NEVER = /encamp|homeless|shelter_bed|police|health|medical|needle|syringe|human|waste_or|urine|feces|noise|person|people|employee|muni_op|offensive|blocked_ped|address|request_id|service_request|media|status_notes|agency|neighborhood|supervisor|\bsource\b|residential|\*/i;
const list = fs.readFileSync(at('src/reports_list.js'), 'utf8'), D = new Function(list + ';return REPORTS')(), today = Reports.day('2026-12-27'), asks = [Reports.ask(today - 365), Reports.ask(today - 2, today - 366)].map(decodeURIComponent);
for (const q of asks) { const s = q.replace(/not_offensive/g, ''); ok('forbidden words in the question', (s.match(NEVER) || []).length, 0, 0); ok('columns asked for', q.match(/\$select=([^&]*)/)[1].split(',').length, 6, 6); }
ok('forbidden words in the list', (JSON.stringify(D).match(NEVER) || []).length, 0, 0); ok('texts in the list', (JSON.stringify([D.rows]).match(/[a-z]/gi) || []).length, 0, 0);
ok('kinds in the list that the file does not name', D.kinds.filter(k => !Reports.KINDS[k]).length, 0, 0); ok('numbers in a row that are not whole', D.rows.filter(v => !Number.isInteger(v)).length, 0, 0);
{ // an answer with things nobody asked for: they do not get past the door
  const p = { a: '37.7800', o: '-122.3940', t: '2026-12-26T10:00:00.000', p: 'Open' };
  const evil = [{ ...p, s: 'garbage_and_debris', d: 'human_waste_or_urine' }, { ...p, s: 'garbage_and_debris', d: 'needles_less_than_20' }, { ...p, s: 'offensive', d: 'pole' }, { ...p, s: 'encampment_reports' }, { ...p, s: 'garbage_and_debris' }, { ...p, s: '__proto__', d: 'constructor' }, { ...p, s: 'garbage_and_debris', d: 'furniture', a: '12' }, { ...p, s: 'garbage_and_debris', d: 'furniture', t: 'soon' }, null, 7, 'x'];
  ok('rows let in that must stay out', Reports.read(evil).length, 0, 0); ok('no answer at all', Reports.read({ error: true }).length, 0, 0);
  const good = Reports.read([{ ...p, s: 'garbage_and_debris', d: 'furniture', address: '1 SOME ST', name: 'x' }]); ok('a couch gets in', good.length, 1, 1); ok('columns that stay with it', Object.keys(good[0]).length, 5, 5);
}
// ---------- the list and what comes in later
const R = Reports.known(), n = k => Reports.shown(R, k).length; global.REPORTS = D; ok('places without the list', R.list.length, 0, 0);
const K = Reports.known(), count = k => Reports.shown(K, k).length; ok('places in the list', K.list.length, 200, 3000); ok('potholes', count('pothole'), 10, 300); ok('too old and closed', K.list.filter(p => !p.open && K.day - p.day > (p.k === 'pothole' ? 365 : 90)).length, 0, 0);
{
  const a = K.list.find(p => p.open === 1 && p.k !== 'pothole'), later = K.day + 1, closed = Reports.merge(K.list, [{ ...a, day: a.day, open: 0 }], K.day).find(p => p.k === a.k && p.x === a.x && p.z === a.z), again = Reports.merge(K.list, [{ ...a, day: later, open: 1 }], K.day).find(p => p.k === a.k && p.x === a.x && p.z === a.z);
  ok('closed since: open ones left', closed.open, 0, 0); ok('reported again: times more', again.n - a.n, 1, 1); ok('places after a new one', Reports.merge(K.list, [{ k: 'couch', x: 4, z: 4, day: later, open: 1 }], K.day).length - K.list.length, 1, 1);
}
// ---------- the words: street and cross street, no house number, no address
{
  const N = [['3rd Street', 0, -300, 0, 300], ['Brannan Street', -300, -60, 300, -60]], w = Reports.where(4, -50, N), all = K.list.map(p => Reports.what(p) + ' ' + Reports.state(p) + ' ' + Reports.when(p)); console.log('     for example:', Reports.what({ k: 'pothole' }) + ' on ' + w.on + ' ' + w.by + '. ' + Reports.state({ k: 'pothole', n: 9, open: 1 }));
  ok('texts with a word that must not be there', all.filter(t => NEVER.test(t)).length, 0, 0); ok('street and cross street', +(w.on === '3rd St' && w.by === 'at Brannan St'), 1, 1); ok('longest text, letters', Math.max(...all.map(t => t.length)), 10, 90);
}
// ---------- the town
if (!process.argv.includes('quick')) {
  const W = require('./world.js')(), { Ground, Clutter, Lived } = W, P = Reports.shown(K, 'pothole'), by = new Map(K.list.map(p => [p.id, p])), far = Ground.holes.map(h => { const p = by.get(h[3]); return p ? Math.hypot(p.x - h[0], p.z - h[1]) : 999; }).sort((a, b) => a - b);
  console.log(`     potholes: ${Ground.holes.length} in the road, every one of them reported; ${P.length} reported, ${Ground.unplaced.length} without room`);
  const got = k => Lived.marked.filter(m => m[0] === k).length, part = (...k) => k.reduce((a, k) => a + got(k), 0) / Math.max(1, k.reduce((a, k) => a + count(k), 0)), dumped = Clutter.told.stood.length / (Clutter.told.stood.length + Clutter.told.unplaced.length);
  { // nothing stands in a doorway, a garage or a path of less than 1.2 m
    const { Street, City, Sim } = W, narrow = [], mouth = []; for (const [id, x, z, w, deep, nx, nz] of Clutter.told.stood) { if (deep === undefined) continue; const tx = nz, tz = -nx; for (let a = -w / 2; a <= w / 2; a += .3) { let o = deep; while (o < deep + 3 && City.surf(x + tx * a + nx * o, z + tz * a + nz * o) === 1 && !Street.inBld(x + tx * a + nx * o, z + tz * a + nz * o)) o += .1; if (o - deep < 1.2) { narrow.push(id); break; } } if (Sim.gates().some(([X, Z, half]) => { const p = (X - x) * tx + (Z - z) * tz, q = (X - x) * nx + (Z - z) * nz; return Math.abs(p) < w / 2 + half && Math.abs(q) < 8; }) || City.shops.some(s => { const p = (s.x - x) * tx + (s.z - z) * tz, q = (s.x - x) * nx + (s.z - z) * nz; return Math.abs(p) < w / 2 + .9 && Math.abs(q) < 8; })) mouth.push(id); }
    ok('dumped things that leave less than 1.2 m to walk', narrow.length, 0, 0); ok('dumped things before a shop door or a garage', mouth.length, 0, 0);
  }
  ok('dumped things that stand, share of the reported', dumped, .7, 1); ok('loose rubbish', part('loose'), .9, 1); ok('tags on things', part('tagPole', 'tagBox', 'tagMail', 'tagHydrant', 'tagBin'), .75, 1); ok('walls with tags, against places reported', part('tagWall'), .4, 1); ok('  walls among them that stayed clean', Lived.marked.filter(m => m[0] === 'tagWall' && !m[3]).length, 0, 14); ok('things made up that people dump', Object.keys(Clutter.stats).filter(k => /^group (moving|flat|office|spilt)/.test(k)).length, 0, 0);
  ok('potholes that nobody reported', Ground.holes.filter(h => !by.has(h[3]) || by.get(h[3]).k !== 'pothole').length, 0, 0); ok('reported ones without room, share', Ground.unplaced.length / P.length, 0, .15);
  ok('from the reported place to the hole, middle one, m', far[far.length >> 1], 0, 18); ok('  the farthest, m', far[far.length - 1], 0, 46);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
