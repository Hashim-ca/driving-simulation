// Do people have a clear way? Follows every pavement loop the way people walk it (Sim.band: the free width at each metre) and looks along it and to both sides at the height of shins, hips and
// heads: whatever is drawn there stands in somebody's way without their knowing. Then lets the crowd walk through the city and measures how long bodies rub along things.
// Run: node tests/walk.js [source folder] [-v]      --write: what is in the way goes into src/city.json (ways), which Sim reads. To be run again when houses or street furniture have changed
'use strict';
const fs = require('fs'), args = process.argv.slice(2), verbose = args.includes('-v'), write = args.includes('--write'), src = args.find(a => a[0] !== '-');
const { meshes, Sim, City, d } = require('./world.js')(src);
const S = require('./rays.js')(meshes, m => !m.local && !/^(lamps|wire|rails|leaf|walk|road|marks|ground)$/.test(m.name)), B = d.play, tmp = [0, 0, 0], HIGH = [.3, .6, 1, 1.5];
const LIMIT = .5, RUB = 10; // looks in a thousand that may meet something; seconds in a thousand that may be spent rubbing along something, over eight walks: one walk alone says anything from 8 to 12 for the same city, four still 8.3 to 10.4

function ways(learn) {
  const found = new Map(), points = new Map(); let looks = 0, hits = 0;
  const look = (x, y, z, x1, y1, z1, h) => {
    const l = Math.hypot(x1 - x, y1 - y, z1 - z); if (l < .2 || l > 2.5) return; looks++; let any = false;
    for (const [a, b, c, e, f, g] of [[x, y, z, x1, y1, z1], [x1, y1, z1, x, y, z]]) {
      const n = S.look(a, b, c, (e - a) / l, (f - b) / l, (g - c) / l, l, learn ? 3 : 0);
      for (let i = 0; i < n; i++) {
        const q = S.hitT[i], px = a + (e - a) / l * q, pz = c + (g - c) / l * q; any = true; points.set(Math.round(px * 5) + ',' + Math.round(pz * 5), [Math.round(px * 20), Math.round(pz * 20)]);
        if (!i) { const m = S.meshes[S.mesh[S.hitI[0]]], id = `${m.name} @${Math.round(px / 2) * 2},${Math.round(pz / 2) * 2}`, o = found.get(id) || found.set(id, { n: 0, h: new Set(), at: [px, pz] }).get(id); o.n++; o.h.add(h); }
      }
    }
    if (any) hits++;
  };
  for (const L of Sim.loops) for (let i = 0, n = L.free.length; i < n; i++) {
    const a = Sim.band(L, i), b = Sim.band(L, i + 1); if (!a || !b) continue; const lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]); if (hi < lo) continue;
    L.at(i / n * L.len, tmp); const [x, z, yaw] = tmp.slice(); if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; L.at((i + 1) % n / n * L.len, tmp); const c = Math.cos(yaw), s = Math.sin(yaw), c1 = Math.cos(tmp[2]), s1 = Math.sin(tmp[2]);
    for (let u = lo; u <= hi + .001; u += .2) for (const h of HIGH) {
      const X = x + c * u, Z = z - s * u, X1 = tmp[0] + c1 * u, Z1 = tmp[1] - s1 * u, y = City.ground(X, Z) + h; look(X, y, Z, X1, City.ground(X1, Z1) + h, Z1, h);
      if (u === lo) look(X, y, Z, X - c * .26, y, Z + s * .26, h); if (u + .2 > hi + .001) look(X, y, Z, X + c * .26, y, Z - s * .26, h); // the shoulder on either side
    }
  }
  return { found, points, looks, hits };
}
if (write) {
  const f = require('path').resolve(src || __dirname + '/../src', 'city.json'), all = new Map(); for (let i = 0; d.ways && i < d.ways.length; i += 2) all.set(Math.round(d.ways[i] / 4) + ',' + Math.round(d.ways[i + 1] / 4), [d.ways[i], d.ways[i + 1]]);
  for (let k = 0; k < 5; k++) { const { points, hits } = ways(true), W = []; for (const [id, p] of points) if (!all.has(id)) { all.set(id, p); W.push(...p); } console.log('round', k, 'looks that met something', hits, 'new points', W.length / 2); if (!W.length) break; Sim.learn(W); for (const L of Sim.loops) L.free = new Array(L.free.length); }
  const text = fs.readFileSync(f, 'utf8').replace(/,"ways":\[[^\]]*\]/, ''), W = [...all.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]).flat(); fs.writeFileSync(f, text.replace(/\}\s*$/, `,"ways":${JSON.stringify(W)}}`)); console.log(W.length / 2, 'points written');
}
const { found, looks, hits } = ways(false), list = [...found].sort((a, b) => b[1].n - a[1].n); for (const [id, f] of list.slice(0, verbose ? 60 : 6)) console.log(String(f.n).padStart(5), id.padEnd(34), 'at heights', [...f.h].join(' '), ' ', f.at.map(v => v.toFixed(1)).join(' '));
const none = Sim.loops.reduce((a, L) => a + L.free.filter(f => f === null).length, 0), len = Sim.loops.reduce((a, L) => a + L.free.length, 0);

// ---------- and now they walk, with the player driving along at 25 mph
const lanes = Sim.lanes.filter(l => !l.rail && l.len > 60), P = { x: 0, z: 0, yaw: 0, speed: 0, vx: 0, vz: 0 }, speeds = [1.377, 1.237, 1.354, 1.275, 1.281, 1.069, 1.4, 2.49, 1.211, 1.228, 1.214, 1.296, 1.3, 1.291, 1.346, 1.251, 1.198, 1.253]; let T = 0; Sim.walked = Sim.rubbed = 0;
for (const from of [0, 3, 7, 11, 15, 19, 23, 27]) { T = 0; for (let k = from; T < 600; k++) { const l = lanes[k * 37 % lanes.length]; l.at(l.len / 2, tmp); P.x = tmp[0]; P.z = tmp[1]; P.yaw = tmp[2]; if (P.x < B[0] || P.x > B[1]) continue; Sim.placeAll(P); for (let i = 0; i < 30 * 60; i++, T += 1 / 60) Sim.pedStep(1 / 60, P, speeds); } }
const a = hits / looks * 1000, b = Sim.rubbed / Sim.walked * 1000;
console.log(a > LIMIT ? 'FAIL' : 'ok  ', `things in people's way: ${hits} of ${looks} looks, ${a.toFixed(2)} in a thousand, at most ${LIMIT}; in ${found.size} places. ${none} of ${len} metres of pavement are too narrow`);
console.log(b > RUB ? 'FAIL' : 'ok  ', `${Math.round(Sim.walked)} s walked, ${Sim.rubbed.toFixed(1)} s along something: ${b.toFixed(2)} in a thousand, at most ${RUB}`);
process.exit(a > LIMIT || b > RUB ? 1 : 0);
