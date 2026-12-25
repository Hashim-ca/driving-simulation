// Can one look into a house where there is no window? Walls are drawn from their front only: from behind they are not there, and one sees the sky through them. So a look from the street that
// meets the back of a wall before it meets any front has slipped in through a hole: a gap over a door, a corner that does not close, a wall that stops short.
// Run: node tests/holes.js [source folder] [-v]      LIMIT: looks in a thousand that may end so
'use strict';
const args = process.argv.slice(2);
const verbose = args.includes('-v');
const src = args.find(a => a !== '-v');
const { meshes, Sim, City } = require('./world.js')(src);
const WALL = /^(f_|ground|plain$|hero$|roof$)/; // what has a back that must not be seen
const S = require('./rays.js')(meshes, m => !m.local && !/^(lamps|wire|leaf|detail)$/.test(m.name));

const LIMIT = 1.9; // what is left are slivers at corners, glass ends of halls and wings behind trees
const STEP = 14; // metres between two places on a lane
const ROUND = 260, UP = 34; // looks round and up
const FAR = 120;
const DEEP = 3; // metres: what stands closer behind the missing back fills the hole, nobody notices

const at = [0, 0, 0], seen = new Set(), found = new Map();
let looks = 0, through = 0;
const front = (t, dx, dy, dz) => { const q = t * 3; return S.nrm[q] * dx + S.nrm[q + 1] * dy + S.nrm[q + 2] * dz < 0; };

for (const l of Sim.lanes) {
  if (l.rail || l.len < 10) continue;
  for (let s = 4; s < l.len; s += STEP) {
    l.at(s, at);
    const [x, z] = at;
    if (x < -330 || x > 1100 || Math.abs(z) > 300) continue;
    const key = Math.round(x / 9) + ',' + Math.round(z / 9);
    if (seen.has(key)) continue;
    seen.add(key);
    const y = City.h(x, z) + 1.35;
    for (let a = 0; a < ROUND; a++) for (let u = 0; u < UP; u++) {
      const g = (a + (u % 2) / 2) / ROUND * 6.28318, e = -.1 + (u + .37) / UP * .85;
      const dx = Math.sin(g) * Math.cos(e), dy = Math.sin(e), dz = Math.cos(g) * Math.cos(e);
      const n = S.look(x, y, z, dx, dy, dz, FAR, FAR);
      if (!n) continue;
      looks++;
      const t = S.hitI[0], m = S.meshes[S.mesh[t]];
      if (S.two[S.mesh[t]] || front(t, dx, dy, dz) || !WALL.test(m.name)) continue;
      const d = S.hitT[0];
      let next = 1e9;
      for (let i = 1; i < n; i++) if (S.two[S.mesh[S.hitI[i]]] || front(S.hitI[i], dx, dy, dz)) { next = S.hitT[i]; break; }
      if (next - d < DEEP) continue;
      through++;
      const px = x + dx * d, py = y + dy * d, pz = z + dz * d;
      const id = `${m.name} @${Math.round(px / 6) * 6},${Math.round(pz / 6) * 6}`;
      const f = found.get(id) || found.set(id, { n: 0 }).get(id);
      if (!f.n++) f.at = [px, py - City.h(px, pz), pz, x, z];
    }
  }
}

const list = [...found].sort((a, b) => b[1].n - a[1].n);
for (const [id, f] of list.slice(0, verbose ? 80 : 10)) console.log(String(f.n).padStart(6), id.padEnd(30), 'at', f.at.slice(0, 3).map(v => v.toFixed(1)).join(' '), ' from', f.at.slice(3).map(v => v.toFixed(0)).join(' '));
const share = through / looks * 1000;
console.log(share > LIMIT ? 'FAIL' : 'ok  ', `looks through a hole in a wall: ${through} of ${looks}, ${share.toFixed(2)} in a thousand, at most ${LIMIT}; in ${found.size} places`);
process.exit(share > LIMIT ? 1 : 0);
