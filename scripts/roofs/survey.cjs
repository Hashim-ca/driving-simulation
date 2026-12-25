// Every level roof of the city: its outline, what covers it, its walls seen from inside. Used by make.cjs.
const { Space, CELL } = require('./space.cjs');

const SAMPLE = 0.5; // metres between two looks at the edge of a roof
const key = (x, z) => Math.round(x * 100) + ',' + Math.round(z * 100);

// roof triangles that share corners at one height belong together
function groups(meshes) {
  const parent = new Map();
  const find = a => {
    while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); }
    return a;
  };
  const triangles = [];
  for (const m of meshes) {
    if (m.name !== 'roof') continue;
    for (let i = 0; i < m.index.length; i += 3) {
      const c = [0, 1, 2].map(k => Array.from(m.position.subarray(m.index[i + k] * 3, m.index[i + k] * 3 + 3)));
      if (Math.max(...c.map(p => p[1])) - Math.min(...c.map(p => p[1])) > .02) continue;
      const colour = Array.from(m.colour.subarray(m.index[i] * 3, m.index[i] * 3 + 3));
      const names = c.map(p => key(p[0], p[2]) + ',' + Math.round(p[1] * 50) + ',' + colour);
      for (const n of names) if (!parent.has(n)) parent.set(n, n);
      parent.set(find(names[1]), find(names[0]));
      parent.set(find(names[2]), find(names[0]));
      triangles.push({ c, colour, name: names[0] });
    }
  }
  const out = new Map();
  for (const t of triangles) {
    const g = find(t.name);
    if (!out.has(g)) out.set(g, []);
    out.get(g).push(t);
  }
  return [...out.values()];
}

function outline(triangles) {
  const count = new Map();
  for (const { c } of triangles) {
    for (let k = 0; k < 3; k++) {
      const a = c[k], b = c[(k + 1) % 3], other = c[(k + 2) % 3];
      const n = [key(a[0], a[2]), key(b[0], b[2])].sort().join('|');
      if (count.has(n)) count.get(n).times++;
      else count.set(n, { a: [a[0], a[2]], b: [b[0], b[2]], other: [other[0], other[2]], times: 1 });
    }
  }
  const edges = [];
  for (const e of count.values()) {
    const length = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    if (e.times !== 1 || length < .05) continue;
    const t = [(e.b[0] - e.a[0]) / length, (e.b[1] - e.a[1]) / length];
    let out = [-t[1], t[0]];
    if ((e.other[0] - e.a[0]) * out[0] + (e.other[1] - e.a[1]) * out[1] > 0) out = [t[1], -t[0]];
    edges.push({ a: e.a, b: e.b, t, out, length });
  }
  return edges;
}

// Looks outward over the edge at one spot: { wall: height of the wall's top, at: how far inside the outline it begins, bare: its back is missing },
// { open: true } where the roof ends in the air, or null where it goes on level
function edgeAt(space, edge, u, y) {
  const at = d => [edge.a[0] + edge.t[0] * u + edge.out[0] * d, edge.a[1] + edge.t[1] * u + edge.out[1] * d];
  let from = null;
  for (let d = -.6; d <= .06; d += .02) if (space.exactTop(...at(d)) > y + .06) { from = d; break; }
  if (from === null) return space.exactTop(...at(.12)) < y - .3 ? { open: true } : null;
  const wall = space.exactTop(...at(from + .03));
  const [x, z] = at(from - .35);
  const hit = space.look(x, y + Math.min(.12, (wall - y) / 2), z, edge.out[0], edge.out[1], 1.2);
  return { wall: Math.max(wall, y + .08), at: from, bare: !hit || !hit.front };
}

const same = (p, q) => {
  if (!p || !q) return p === q;
  if (p.open || q.open) return !!p.open === !!q.open;
  return p.bare === q.bare && Math.abs(p.wall - q.wall) < .04 && Math.abs(p.at - q.at) < .03;
};

// runs of the edge that look alike: [{ edge, from, to, look }]
function runs(space, edges, y) {
  const out = [];
  for (const edge of edges) {
    const n = Math.max(1, Math.round(edge.length / SAMPLE)), step = edge.length / n;
    const looks = [];
    for (let i = 0; i < n; i++) looks.push(edgeAt(space, edge, (i + .5) * step, y));
    // close to a corner the wall round the corner is in the way: take what stands a little farther along
    const quiet = Math.min(Math.floor((n - 1) / 2), Math.ceil(.7 / step));
    for (let i = 0; i < quiet; i++) { looks[i] = looks[quiet]; looks[n - 1 - i] = looks[n - 1 - quiet]; }
    let start = 0;
    for (let i = 1; i <= n; i++) {
      if (i < n && same(looks[i], looks[start])) continue;
      if (looks[start]) out.push({ edge, from: start * step, to: i * step, look: looks[start] });
      start = i;
    }
  }
  return out;
}

// The part of a roof nothing stands on, in squares of a quarter of a metre along x and z
class Floor {
  constructor(space, triangles, y) {
    const all = triangles.flatMap(t => t.c);
    this.x0 = Math.min(...all.map(p => p[0]));
    this.z0 = Math.min(...all.map(p => p[2]));
    this.nx = Math.ceil((Math.max(...all.map(p => p[0])) - this.x0) / CELL) + 1;
    this.nz = Math.ceil((Math.max(...all.map(p => p[2])) - this.z0) / CELL) + 1;
    this.free = new Uint8Array(this.nx * this.nz);
    this.inside = 0;
    for (const { c } of triangles) this.fill(c);
    this.area = this.inside * CELL * CELL;
    this.things = 0; // squares under something that stands on the roof
    this.open = 0;
    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        const o = j * this.nx + i;
        if (!this.free[o]) continue;
        const h = space.top(this.x0 + i * CELL, this.z0 + j * CELL) - y;
        if (h > .07) this.free[o] = 0;
        if (h > 1.6 && h < 6) this.things++;
        this.open += this.free[o];
      }
    }
  }

  fill(c) {
    const [a, b, d] = c;
    const turn = (b[0] - a[0]) * (d[2] - a[2]) - (d[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(turn) < 1e-7) return;
    const x = [a[0], b[0], d[0]], z = [a[2], b[2], d[2]];
    for (let j = Math.ceil((Math.min(...z) - this.z0) / CELL); j <= (Math.max(...z) - this.z0) / CELL; j++) {
      for (let i = Math.ceil((Math.min(...x) - this.x0) / CELL); i <= (Math.max(...x) - this.x0) / CELL; i++) {
        const px = this.x0 + i * CELL, pz = this.z0 + j * CELL;
        const u = ((px - a[0]) * (d[2] - a[2]) - (d[0] - a[0]) * (pz - a[2])) / turn;
        const v = ((b[0] - a[0]) * (pz - a[2]) - (px - a[0]) * (b[2] - a[2])) / turn;
        if (u < -1e-6 || v < -1e-6 || u + v > 1.000001 || this.free[j * this.nx + i]) continue;
        this.free[j * this.nx + i] = 1;
        this.inside++;
      }
    }
  }

  isFree(x, z) {
    const i = Math.round((x - this.x0) / CELL), j = Math.round((z - this.z0) / CELL);
    return i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.free[j * this.nx + i] === 1;
  }

  // calls back for places all over a rectangle: middle, half length along u, half width across
  sweep(x, z, u, half, across, visit) {
    const n = Math.ceil(half / (CELL * .45)), m = Math.ceil(across / (CELL * .45));
    for (let i = -n; i <= n; i++) {
      for (let j = -m; j <= m; j++) {
        const a = half * i / (n || 1), d = across * j / (m || 1);
        if (visit(x + u[0] * a - u[1] * d, z + u[1] * a + u[0] * d) === false) return false;
      }
    }
    return true;
  }

  fits(x, z, u, half, across, room = 0) {
    if (!this.isFree(x, z)) return false;
    return this.sweep(x, z, u, half + room, across + room, (px, pz) => this.isFree(px, pz));
  }

  take(x, z, u, half, across) {
    this.sweep(x, z, u, half, across, (px, pz) => {
      const i = Math.round((px - this.x0) / CELL), j = Math.round((pz - this.z0) / CELL);
      if (i >= 0 && j >= 0 && i < this.nx && j < this.nz) this.free[j * this.nx + i] = 0;
    });
  }
}

const inOutline = (ring, x, z) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
};

// the house a roof belongs to, its facts, and what the survey notes about this very part
function owner(city, x, z, y) {
  const ringOf = q => q.b[8].map(e => [e[0] / 100, e[1] / 100]);
  const hits = city.houses.filter(q => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && inOutline(ringOf(q), x, z));
  hits.sort((p, q) => Math.abs(p.top - y) - Math.abs(q.top - y) || p.area - q.area);
  const house = hits[0] || null;
  const named = hits.find(q => q.id) || house;
  const rec = (hits.find(q => q.rec) || {}).rec || null;
  const facts = named && city.Buildings.facts[named.id] || {};
  const base = rec && Number.isFinite(rec.base) ? rec.base : city.City.h(x, z);
  const parts = (rec && rec.roof || []).filter(p => p.p && p.p.length > 2 && inOutline(p.p, x, z));
  parts.sort((p, q) => Math.abs(base + p.top - y) - Math.abs(base + q.top - y));
  return { id: named && named.id || rec && rec.id || '', house, facts, rec, part: parts[0] || null, above: y - city.City.h(x, z) };
}

module.exports = function survey(city) {
  const space = new Space(city.meshes);
  const roofs = [];
  for (const triangles of groups(city.meshes)) {
    const y = triangles[0].c[0][1];
    const floor = new Floor(space, triangles, y);
    if (floor.open * CELL * CELL < 1) continue; // under another roof
    const size = t => Math.abs((t.c[1][0] - t.c[0][0]) * (t.c[2][2] - t.c[0][2]) - (t.c[2][0] - t.c[0][0]) * (t.c[1][2] - t.c[0][2]));
    const big = triangles.reduce((a, b) => size(b) > size(a) ? b : a);
    const x = (big.c[0][0] + big.c[1][0] + big.c[2][0]) / 3, z = (big.c[0][2] + big.c[1][2] + big.c[2][2]) / 3;
    const edges = outline(triangles);
    const long = edges.reduce((a, b) => b.length > a.length ? b : a);
    roofs.push({ triangles, y, x, z, floor, edges, runs: runs(space, edges, y), along: long.t, colour: triangles[0].colour, ...owner(city, x, z, y) });
  }
  return { space, roofs };
};
