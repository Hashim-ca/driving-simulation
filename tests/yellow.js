// One sedan, one green step to request the junction, then yellow. Distances from the front bumper.
const { Sim } = require('./town.js')(process.env.SRC, 1, 0), dt = 1 / 60, peaks = [], means = [], gaps = [];
const seed = Sim.cars[0], len = Sim.TYPES.sedan;
for (const k of Sim.links) k.cars.length = 0;
Sim.cars.length = 1;
let passed = 0, late = 0, flips = 0;
for (const [st, x, z] of [['2nd', 276, 129], ['3rd', -1, -63], ['Brannan', 276, -63]]) {
  const k = Sim.links.find(k => !k.rail && !k.bike && k.st === st && k.j?.x === x && k.j.z === z && k.len > 70 && k.mv.some(m => m.turn === 'S'));
  const m = k.mv.find(m => m.turn === 'S'), P = { x: x + 45, z: z + 45, yaw: 0, speed: 0 };
  for (const v of [9, 10, 11]) for (let d = 10; d <= 28; d++) {
    const s = k.len - len / 2 - d - v * dt, [x, z, yaw] = k.at(s);
    const c = Sim.cars[0] = { ...seed, type: 'sedan', len, L: k.L, link: k, mv: m, s, x, z, yaw, v, a: 0, f: 1, T: 1.3, pick: null, go: false, no: false };
    k.cars.push(c); m.j.act.length = 0;
    Sim.t = 140 + (m.ax === 'x' ? 27 : 65) - 19 * m.j.s.ph - 1.5 * dt;
    Sim.step(dt, P);
    if (!c.go) throw Error('no green reservation ' + [st, v, d]);
    let peak = 0, stop = false;
    for (let i = 1; i <= 720; i++) {
      const before = c.v;
      Sim.step(dt, P);
      peak = Math.max(peak, (before - c.v) / dt);
      const g = k.len - c.s - len / 2, l = Sim.light(m.j.s, m.ax);
      if (i === 1) { if (l !== 'y') throw Error('phase'); stop = !c.go; }
      if (c.go === stop) { flips++; break; }
      if (st === '2nd' && v === 10 && d === 21 && i % 60 === 0) console.log(i / 60, g.toFixed(2), c.v.toFixed(2), c.a.toFixed(2));
      if (g <= 0) {
        passed++; if (l === 'r' || stop) late++;
        for (let t = 0; t < 600 && m.j.act.some(q => q.c === c); t++) {
          if (c.link === m.to && c.s > len / 2) break;
          Sim.step(dt, P);
        }
        if (c.link !== m.to || c.s <= len / 2) throw Error('lost reservation or blocked exit');
        Sim.step(dt, P);
        if (m.j.act.some(q => q.c === c)) throw Error('reservation held after exit');
        m.to.cars.length = 0;
        break;
      }
      if (!c.v) { if (m.j.act.some(q => q.c === c)) throw Error('reserved while stopped'); peaks.push(peak); means.push(v / (i * dt)); gaps.push(g); break; }
      if (i === 720) throw Error('unresolved');
    }
    k.cars.length = 0;
  }
}
const stats = a => { a.sort((a, b) => a - b); return [0, .5, .85, .95, 1].map(p => a[Math.round(p * (a.length - 1))].toFixed(2)); };
console.log({ passed, late, flips, stops: peaks.length, hard: peaks.filter(p => p > 4).length, peaks: stats(peaks), means: stats(means), gaps: stats(gaps) });
if (late || flips || passed !== 84 || peaks.length !== 87 || peaks.some(p => p > 3.5) || gaps.some(g => g < .6 || g > 1)) throw Error('yellow approach');
