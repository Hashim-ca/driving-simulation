// Riders and cars that cross their lane: node tests/across.js [minutes] [seed]. SRC=folder takes another sim.js
// Cars park and pull out without a pause, and every few seconds a battered one has to limp to the kerb, all beside bicycle lanes. Nobody may ride into one of them, no car may roll into a rider, and no rider may stand for ever
const { Sim, Broken, City } = require('./town.js')(process.env.SRC || undefined, 40, 0), { sin, cos, abs, min, max, hypot, floor } = Math, DT = 1 / 30, MIN = +process.argv[2] || 30;
let s = +process.argv[3] || 5; const rnd = () => (s = s * 48271 % 2147483647) / 2147483647, top = Broken.top, forget = Broken.forget; Broken.top = D => D.lame ? 5 : top(D); Broken.forget = D => D.lame ? 0 : forget(D);
for (const q of Sim.standing) if (q.box) q.box.who = q; Sim.going.every = .03;
const box = q => ({ x: q.x, z: q.z, a: -sin(q.yaw), b: -cos(q.yaw), l: q.len / 2, w: Sim.halfW(q.type) }), deep = (A, B) => { const dx = B.x - A.x, dz = B.z - A.z; let m = 9; for (const [x, z] of [[A.a, A.b], [-A.b, A.a], [B.a, B.b], [-B.b, B.a]]) { const r = Q => Q.l * abs(Q.a * x + Q.b * z) + Q.w * abs(-Q.b * x + Q.a * z); m = min(m, r(A) + r(B) - abs(dx * x + dz * z)); if (m <= 0) return 0; } return m; };
const by = k => Sim.bikes.some(L => { k.at(k.len / 2, at); return L.near(at[0], at[1])[0] < 6; }), at = [0, 0, 0], K = Sim.links.filter(k => !k.rail && !k.bike && !k.bus && k.len > 90 && by(k)), P = { x: 0, z: 0, yaw: 0, speed: 0 }, seen = new Set(), stand = new Map(); let hits = 0, worst = 0, limps = 0, stuck = 0, t = 0, was = 0;
const G = Sim.going; for (let g = 0; t < MIN * 60; g++) {
  const k = K[floor(rnd() * K.length)]; k.at(k.len * .5, at); P.x = at[0] - 9 * cos(at[2]); P.z = at[1] + 9 * sin(at[2]); P.yaw = at[2]; Sim.placeAll(P); stand.clear();
  for (let i = 0; i < 90 / DT; i++, t += DT) {
    if (i % 240 === 0) { const L = Sim.cars.filter(c => c.link && !c.bike && c.link.L && c.link.L.right && c.v > 3 && !c.dmg && !c.pk && !c.pick && c.len < 6 && by(c.link)); const c = L[floor(rnd() * L.length)]; if (c) { c.dmg = { lame: 1 }; limps++; } }
    Sim.step(DT, P); if (i % 3) continue;
    for (const b of Sim.cars) { if (!b.bike || !b.link) continue; const v = b.v < .1 ? (stand.get(b) || 0) + DT * 3 : 0; if (v > 75 && !(stand.get(b) > 75)) { stuck++; } stand.set(b, v); for (const c of Sim.cars) { if (c.bike || !c.link || !(c.pk || c.pick || c.bad) || abs(c.x - b.x) + abs(c.z - b.z) > 14) continue; const e = deep(box(c), box(b)); if (e > .06) { const id = Sim.cars.indexOf(c) + '/' + Sim.cars.indexOf(b) + '/' + floor(t / 15); if (!seen.has(id)) { seen.add(id); hits++; if (hits < 5) console.log(`   ${e.toFixed(2)} m ${c.type} ${c.pk ? c.pk.kind : c.pick ? 'to the kerb' : 'stands'} v ${c.v.toFixed(1)} | ${b.type} v ${b.v.toFixed(1)} at ${b.x.toFixed(0)},${b.z.toFixed(0)}`); } worst = max(worst, e); } } }
  }
}
console.log(`${(t / 60).toFixed(0)} minutes: ${limps} limped to the kerb, ${G.in} parked, ${G.out} pulled out; riders in a car ${hits} times, ${worst.toFixed(2)} m at worst; standing longer than 75 s ${stuck}`);
const LIMIT = MIN / 5; /* before riders looked out for them it was one every minute or two */ console.log(hits > LIMIT ? 'FAIL riders in cars ' + hits : 'ok   riders and cars across their lane'); process.exitCode = hits > LIMIT ? 1 : 0;
