// Can one look into a house where there is no window? Walls are drawn from their front only: from behind they are not there, and one sees the sky through them. So a look from the street that
// meets the back of a wall before it meets any front has slipped in through a hole: a gap over a door, a corner that does not close, a wall that stops short.
// Second part, from the pavement: 3 and 5.5 m before every front a fan of looks goes straight up the wall and two along it, 2 cm apart. A slit is where they slip through between two pieces of the SAME front:
// a belt without an underside, a sash without a reveal, a door lower than its opening. The looks from the lanes lie 40 cm apart up there and never met them.
// Run: node tests/holes.js [source folder] [-v]      LIMIT: looks in a thousand that may end so      SLITS: fans in a thousand that may show a slit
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

// ---------- close by
const SLITS = 20, CLOSE = 60, FINE = .02;
const PATH = 1.35; // height of the eye
const drawn = (t, dx, dy, dz) => S.two[S.mesh[t]] || front(t, dx, dy, dz);
// one look: 0 nothing, 1 meets a front, 2 slips through. dist: how far, level
let dist = 0;
function cast(x, y, z, dx, dy, dz) {
  const n = S.look(x, y, z, dx, dy, dz, CLOSE, CLOSE);
  if (!n) return 0;
  const t = S.hitI[0], d = S.hitT[0];
  dist = d;
  if (drawn(t, dx, dy, dz)) return 1;
  if (!WALL.test(S.meshes[S.mesh[t]].name)) return 0;
  for (let i = 1; i < n; i++) if (drawn(S.hitI[i], dx, dy, dz)) return S.hitT[i] - d < DEEP ? 1 : 2;
  return 2;
}
const slits = new Map(), spots = new Set(), ahead = [0, 0, 0];
let fans = 0, open = 0;
// a fan of looks to points of the wall D away; to(k) gives [along, up] from the eye. Slits are runs that begin and end at this wall
function fan(px, pz, nx, nz, D, count, to) {
  const x = px + nx * D, z = pz + nz * D, y = City.h(x, z) + PATH;
  let from = null, last = false, any = 0;
  fans++;
  for (let k = 0; k < count; k++) {
    const [u, h] = to(k), l = Math.hypot(D, h, u), kind = cast(x, y, z, (-nx * D - nz * u) / l, h / l, (-nz * D + nx * u) / l);
    const here = kind === 1 && Math.abs(dist * D / l - D) < .5; // meets this wall
    if (kind === 2) { if (last) from = [u, h]; } else {
      if (here && from && Math.hypot(u - from[0], h - from[1]) < 1.2) {
        any = 1;
        const wx = px - nz * (u + from[0]) / 2, wz = pz + nx * (u + from[0]) / 2, up = y + (h + from[1]) / 2 - City.h(px, pz), id = `${Math.round(wx / 8) * 8},${Math.round(wz / 8) * 8} ${Math.round(up)} m up`;
        const f = slits.get(id) || slits.set(id, { n: 0, cm: 0 }).get(id), cm = Math.hypot(u - from[0], h - from[1]) * 100;
        f.n++;
        if (cm > f.cm) Object.assign(f, { cm, at: [wx, up, wz, x, z] });
      }
      from = null;
    }
    last = here;
  }
  open += any;
}
for (const l of Sim.lanes) {
  if (l.rail || l.len < 6) continue;
  for (let s = 2; s < l.len - .5; s += 3) {
    l.at(s, at); l.at(s + .5, ahead);
    const [x, z] = at, q = Math.hypot(ahead[0] - x, ahead[1] - z);
    if (q < .1 || x < -330 || x > 1100 || Math.abs(z) > 300) continue;
    for (const side of [-1, 1]) {
      const dx = -(ahead[1] - z) / q * side, dz = (ahead[0] - x) / q * side;
      if (!S.look(x, City.h(x, z) + 3, z, dx, 0, dz, 30, .01) || !front(S.hitI[0], dx, 0, dz)) continue;
      const t = S.hitI[0] * 3, d = S.hitT[0], flat = Math.hypot(S.nrm[t], S.nrm[t + 2]);
      if (d < 3 || flat < .5) continue;
      const nx = S.nrm[t] / flat, nz = S.nrm[t + 2] / flat, px = x + dx * d, pz = z + dz * d, key = Math.round(px / 2.5) + ',' + Math.round(pz / 2.5);
      if (spots.has(key)) continue;
      spots.add(key);
      for (const D of [3, 5.5]) {
        const ex = px + nx * D, ez = pz + nz * D, n = S.look(ex, City.h(ex, ez) + 2.35, ez, -nx, 0, -nz, 30, .01);
        if (!n || Math.abs(S.hitT[0] - D) > 1.5) continue; // something stands between
        fan(px, pz, nx, nz, D, 15 / FINE, k => [0, .5 + k * FINE]);
        if (D === 3) for (const h of [1.2, 4.7]) fan(px, pz, nx, nz, D, 8 / FINE, k => [-4 + k * FINE, h]);
      }
    }
  }
}
for (const [id, f] of [...slits].sort((a, b) => b[1].n * b[1].cm - a[1].n * a[1].cm).slice(0, verbose ? 150 : 10)) console.log(String(f.n).padStart(6), id.padEnd(22), `${f.cm.toFixed(0)} cm`.padStart(7), ' at', f.at.slice(0, 3).map(v => v.toFixed(2)).join(' '), ' from', f.at.slice(3).map(v => v.toFixed(2)).join(' '));
const part = open / fans * 1000;
console.log(part > SLITS ? 'FAIL' : 'ok  ', `slits in a front seen from the pavement: ${open} of ${fans} fans, ${part.toFixed(1)} in a thousand, at most ${SLITS}; in ${slits.size} places`);
process.exit(share > LIMIT || part > SLITS ? 1 : 0);
