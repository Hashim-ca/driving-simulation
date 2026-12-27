// The finished city (scripts/crate.mjs, src/crate.js) is the city a phone works out itself, to the last bit. Run: node tests/crate.js   (two minutes; three more if it has to be packed first)
// scripts/crate.mjs has compared every number already when it packed: with one deal of the billboards, unpacked by itself. Here the worker of the game does all of it, as on a phone:
//   1. with another deal: the boards dealt anew (Ads.again) against a city that was built with that deal
//   2. with the second part missing: what it works out on its own to fill the gap
'use strict';
const path = require('path'), at = p => path.join(__dirname, '..', p);
(async () => {
  const { crate, record, same } = await import('../scripts/crate.mjs'), { files } = await crate({}), src = at('src'), media = at('media/fonts'); let bad = 0; const say = (ok, s) => { console.log(ok ? 'ok    ' : 'WRONG ', s); if (!ok) bad++; };
  for (const seed of [7, 12345]) {
    const built = (await record(src, media, { seed })).L, sent = (await record(src, media, { seed, files })).L, of = L => { const M = new Map(); for (const m of L) if (m.name !== 'later' && !m.end && !m.done) M.set(m.ship ? 'mesh ' + m.ship : m.late !== undefined ? 'late' : m.over ? 'over' : m.name + (m.name === 'mesh' ? ' ticket ' + m.v.ship : ''), m); return M; }, A = of(built), B = of(sent), wrong = [];
    for (const [k, m] of A) { const o = B.get(k); if (!o) { wrong.push(k + ' is missing'); continue; } if (k === 'Ads') { m.v.log = o.v.log = null; } for (const v of [m.v, o.v]) if (v) { delete v.ms; if (v.stats) delete v.stats.ms; } /* how long it took */ const d = same(m, o, k); if (d) wrong.push(d); } for (const k of B.keys()) if (!A.has(k)) wrong.push(k + ' is new');
    say(!wrong.length, `deal ${seed}: ${A.size} messages of the worker compared ${wrong.slice(0, 5).join(' | ')}`);
    if (seed === 7) {
      const late = sent.find(m => m.name === 'later').v.map(o => o.id), got = (await record(src, media, { seed, files, cut: true })).L, after = got.slice(got.findIndex(m => m.over) + 1).filter(m => m.ship), miss = []; for (const id of late) { const m = after.find(m => m.ship === id), d = m ? same(A.get('mesh ' + id), m, 'mesh ' + id) : 'mesh ' + id + ' never came'; if (d) miss.push(d); }
      say(!miss.length && after.length === late.length, `second part cut off: ${after.length} of ${late.length} meshes worked out instead ${miss.slice(0, 5).join(' | ')}`);
    }
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
