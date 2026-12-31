// Does the traffic flow? node tests/flow.js [minutes at each place]
// The real map with its traffic and nobody in its way: the player's car stands off the road at four places in turn. Counts how fast traffic is, who stands too long, who stands in whom, how often lanes are
// changed, what drives there and what a step costs. SRC=folder measures another sim.js, so that old and new can be laid side by side. Fails if somebody is stuck or two bodies overlap
const path = require('path'), { City, Sim } = require('./town.js')(process.env.SRC || path.join(__dirname, '../src'), +process.env.CARS || 34, 0), { sin, cos, abs, hypot, max, min } = Math, MIN = +process.argv[2] || 6, DT = 1 / 30;
const PLACES = [[170, -139, Math.PI / 2], [-60, -20, 0], [300, 190, 0], [-240, 60, Math.PI / 2]], P = { x: 0, z: 0, yaw: 0, speed: 0 };
const box = q => ({ x: q.x, z: q.z, a: -sin(q.yaw), b: -cos(q.yaw), l: q.len / 2, w: Sim.halfW(q.type) });
const deep = (A, B) => { const dx = B.x - A.x, dz = B.z - A.z; let m = 9; for (const [x, z] of [[A.a, A.b], [-A.b, A.a], [B.a, B.b], [-B.b, B.a]]) { const r = Q => Q.l * abs(Q.a * x + Q.b * z) + Q.w * abs(-Q.b * x + Q.a * z); m = min(m, r(A) + r(B) - abs(dx * x + dz * z)); if (m <= 0) return 0; } return m; };
const S = { v: 0, n: 0, out: 0, looks: 0, lanes: 0, hard: 0, km: 0, passed: 0 }, stuck = [], laid = [], kinds = {}, was = new Map(), stand = new Map(); let ms = 0, steps = 0;
for (const [x, z, yaw] of PLACES) {
  Object.assign(P, { x, z, yaw }); Sim.placeAll(P); stand.clear(); was.clear(); const N = MIN * 60 / DT;
  for (let i = 0; i < N; i++) {
    const t0 = process.hrtime.bigint(); Sim.step(DT, P); ms += Number(process.hrtime.bigint() - t0) / 1e6; steps++;
    for (const c of Sim.cars) { if (!c.link || c.type === 'lrv') { stand.delete(c); continue; } if (!c.bike) { S.km += c.v * DT / 1000; const w = was.get(c); if (c.a < -4 && !(w && w.hard)) S.hard++; if (c.lc && c.lc.on && !(w && w.lane)) S.lanes++; if (c.link.turn && w && w.link !== c.link) S.passed++; was.set(c, { hard: c.a < -4, lane: c.lc && c.lc.on, link: c.link }); } const t = c.v < .1 && !c.dbl ? (stand.get(c) || 0) + DT : 0; if (t > 150 && !(stand.get(c) > 150)) stuck.push(`${c.type} at ${c.x.toFixed(0)},${c.z.toFixed(0)} on ${c.link.st} ${(i * DT).toFixed(0)} s`); stand.set(c, t); }
    if (i % 15) continue; const L = Sim.cars.filter(c => c.link && c.type !== 'lrv'); S.looks++; S.out += L.filter(c => !c.bike).length; for (const c of L) if (!c.bike) { S.v += c.v; S.n++; kinds[c.type] = (kinds[c.type] || 0) + 1; }
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) if (abs(L[a].x - L[b].x) + abs(L[a].z - L[b].z) < 24) { const e = deep(box(L[a]), box(L[b])); if (e > .12) { const k = L[a].type + '/' + L[b].type + ' ' + L[a].link.st; if (!laid.some(q => q.k === k && i * DT - q.t < 20)) laid.push({ k, t: i * DT, e, at: L[a].x.toFixed(0) + ',' + L[a].z.toFixed(0) }); } }
  }
}
const all = Object.values(kinds).reduce((a, b) => a + b, 0), share = f => (Object.entries(kinds).reduce((a, [k, v]) => a + (f(k) ? v : 0), 0) / all * 100).toFixed(1), hours = steps * DT / 3600;
console.log(`${(hours * 60).toFixed(0)} minutes: mean speed ${(S.v / S.n).toFixed(2)} m/s, ${(S.out / S.looks).toFixed(1)} vehicles out, ${(S.passed / hours).toFixed(0)} junctions passed an hour, ${(S.lanes / S.km).toFixed(2)} lane changes and ${(S.hard / S.km).toFixed(2)} hard brakes a km; ${(ms / steps).toFixed(3)} ms a step`);
console.log(`driverless ${share(k => Sim.AUTO[k])}%, buses ${share(k => k === 'bus')}%, lorries and coaches ${share(k => /truck|stepvan|garbage|coach/.test(k))}%`);
for (const s of stuck.slice(0, 6)) console.log('   stands too long: ' + s); for (const q of laid.slice(0, 6)) console.log(`   in one another ${q.e.toFixed(2)} m: ${q.k} at ${q.at} after ${q.t.toFixed(0)} s`);
const LIMIT = 2; console.log(stuck.length > LIMIT || laid.length > LIMIT ? `FAIL ${stuck.length} stuck, ${laid.length} in one another` : `ok   the traffic flows (${stuck.length} stuck, ${laid.length} in one another)`); process.exitCode = stuck.length > LIMIT || laid.length > LIMIT ? 1 : 0;
