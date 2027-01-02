// Ground: roads, paint, kerbs, gutters, sidewalks, park surfaces, tracks, seawall, docks and pools.
// Ground.build(d, kit) makes its own meshes and materials (road, paint, walk, grass, wear) and adds them to the scene.
// Every surface is cut to the same triangles as the road, so nothing floats or sinks; heights match City.ground:
//   road = City.h, kerbed areas = City.h + .15 minus Ground.dip (curb ramps and driveways, which this file adds to City.ground).
// Street hardware draws the crossing ramps, drains and manholes. If it sets Street.kerbBy = 'ground' and skips them, they are drawn here
// instead: ramps really cut into the sidewalk, cast covers and gutter grates.
// Ground.holes: potholes [x, z, half width, number of the report]. Ground.stats after the build: {tris, meshes, ms, parts}.
// Ground.wet(x,z): after rain, how much water lies under a tyre (0..1). Same field as the shader, zero on a dry day.
const Ground = {}; window.Ground = Ground;
{
  const C = v => v / 100, UP = .15, FLAG = .9144, TILE = 240, clamp = (v, a, b) => v < a ? a : v > b ? b : v, span = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z); // Math.hypot guards against numbers that never come here, and takes many times as long
  const hash = (a, b = 0) => { let h = Math.imul((a | 0) + 71, 374761393) ^ Math.imul((b | 0) + 13, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * rand();

  // ---------- buffers: position, normal, two uv sets, colour with the surface kind in alpha
  class GB { constructor() { const C = City.Col; this.p = new C(); this.n = new C(Int16Array); /* normals as the graphics chip gets them, a third less memory while loading */ this.t = new C(Float32Array, 128); this.c = new C(Uint8Array, 128); this.i = new C(Uint32Array, 48); } v(x, y, z, n, m, c, k) {
    const P = this.p, N = this.n, T = this.t, K = this.c, o = P.length, q = o / 3, w = q * 4; if (o + 3 > P.a.length) P.room(o + 3); if (o + 3 > N.a.length) N.room(o + 3); if (w + 4 > T.a.length) T.room(w + 4); if (w + 4 > K.a.length) K.room(w + 4);
    let a = P.a; a[o] = x; a[o + 1] = y; a[o + 2] = z; a = N.a; a[o] = Math.round(n[0] * 32767); a[o + 1] = Math.round(n[1] * 32767); a[o + 2] = Math.round(n[2] * 32767); a = T.a; a[w] = m[0]; a[w + 1] = m[1]; a[w + 2] = m[2]; a[w + 3] = m[3]; a = K.a; a[w] = Math.round(c[0]); a[w + 1] = Math.round(c[1]); a[w + 2] = Math.round(c[2]); a[w + 3] = Math.round(k); P.length = N.length = o + 3; T.length = K.length = w + 4; return q; } }
  const rare = k => k > 12.5 && k < 17.5 || k > 26.5 && k < 31.5 || k > 33.5; // drawn by the shader of the grass, see there
  let bufs, now, nowM, nowI, nowJ; const buf = (mat, x, z) => { const i = Math.floor(x / TILE), j = Math.floor(z / TILE); if (now && mat === nowM && i === nowI && j === nowJ) return now; const k = mat + '|' + i + '|' + j; let b = bufs.get(k); if (!b) bufs.set(k, b = new GB()); nowM = mat; nowI = i; nowJ = j; return now = b; };
  let lists = false; // true: everything but the triangles, see Ground.build
  let parts; const count = (part, n) => parts[part] = (parts[part] || 0) + n;

  // ---------- the terrain as it is drawn: 8 m cells, finer where the ground twists
  let G, F2, sub, gx, gz; const inFine = (i, j) => F2 && i >= (F2.x0 - G.x0) / G.s && i < (F2.x0 - G.x0) / G.s + (F2.n - 1) / 4 && j >= (F2.z0 - G.z0) / G.s && j < (F2.z0 - G.z0) / G.s + (F2.m - 1) / 4; // cells drawn from the 2 m points of City.fine
  const terrain = d => {
    G = d.h; F2 = City.fine; const n = G.n, m = G.m, D = G.d; sub = new Uint8Array(n * m).fill(1); gx = new Float32Array(n * m); gz = new Float32Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i; if (i < n - 1 && j < m - 1) { const t = Math.abs(D[k] + D[k + n + 1] - D[k + 1] - D[k + n]) / 400; const x = G.x0 + i * G.s, z = G.z0 + j * G.s; let open = false; for (let a = 0; a <= 4 && !open; a++) for (let b = 0; b <= 4; b++) if (!City.surf(x + a * 2, z + b * 2)) { open = true; break; } sub[k] = inFine(i, j) ? 4 : open ? t > .08 ? 4 : t > .02 ? 2 : 1 : t > .06 ? 2 : 1; }
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), c = Math.max(0, j - 1), e = Math.min(m - 1, j + 1); gx[k] = -(D[j * n + b] - D[j * n + a]) / 100 / ((b - a) * G.s); gz[k] = -(D[e * n + i] - D[c * n + i]) / 100 / ((e - c) * G.s);
    }
  };
  const cellAt = (x, z) => clamp((z - G.z0) / G.s | 0, 0, G.m - 2) * G.n + clamp((x - G.x0) / G.s | 0, 0, G.n - 2);
  // efficiency: no small functions made on the way. This runs hundreds of times a frame (every wheel, foot and paw), and they were a sixth of all garbage
  const corner = (k, i, j, fine, p, r, q) => { const D = G.d; if (fine) return F2.d[(((G.z0 + j * G.s - F2.z0) / 2 | 0) + r) * F2.n + ((G.x0 + i * G.s - F2.x0) / 2 | 0) + p] * 100; p /= q; r /= q; return (D[k] * (1 - p) + D[k + 1] * p) * (1 - r) + (D[k + G.n] * (1 - p) + D[k + G.n + 1] * p) * r; };
  const ht = (x, z) => { // height of the drawn triangles
    const k = cellAt(x, z), i = k % G.n, j = k / G.n | 0, q = sub[k], s = G.s / q, u = (x - G.x0 - i * G.s) / s, w = (z - G.z0 - j * G.s) / s, a = clamp(u | 0, 0, q - 1), b = clamp(w | 0, 0, q - 1), fine = q === 4 && inFine(i, j), fu = u - a, fw = w - b;
    if (q === 1 && !fine) { const D = G.d, n = G.n, y0 = D[k + n], y1 = D[k + 1]; if (fu + fw <= 1) { const o = D[k]; return (o + (y1 - o) * fu + (y0 - o) * fw) / 100; } const o = D[k + n + 1]; return (o + (y0 - o) * (1 - fu) + (y1 - o) * (1 - fw)) / 100; }
    const y0 = corner(k, i, j, fine, a, b + 1, q), y1 = corner(k, i, j, fine, a + 1, b, q), up = fu + fw <= 1, o = up ? corner(k, i, j, fine, a, b, q) : corner(k, i, j, fine, a + 1, b + 1, q); // the diagonal runs from (0, 1) to (1, 0)
    return (up ? o + (y1 - o) * fu + (y0 - o) * fw : o + (y0 - o) * (1 - fu) + (y1 - o) * (1 - fw)) / 100;
  };
  // Which layer lies on top where two share a place: millimetres by kind of paving (see KIND in tests/layers.js), fitted to the heights as built (scripts/ranks.py), so that as little as possible is in
  // doubt. All others have 0; paint has 5 and a little more the fresher it is, for it lies on all of them
  const RANK = Ground.RANK = { 1: 4.5, 11: 1.5, 12: 2, 17: 4.5, 21: 3, 23: 3, 24: 7, 25: 7, 29: 1, 31: 0.5, 33: 1.5 };
  let NEAR = .45;
  Ground.near = n => { // the camera's near plane has moved
    NEAR = n;
    for (const name of ['paint', 'walk', 'grass']) if (Ground.mats) Ground.mats[name].setParameter('gd_near', n);
    if (window.Shade && Shade.near) Shade.near(n);
    if (window.Street && Street.near) Street.near(n);
  };
  Ground.lie = o => { G = City.d.h; F2 = City.fine; sub = o.sub.slice(); gx = o.gx.slice(); gz = o.gz.slice(); return { height: ht, slope: nrm }; }; // for crate.js: heights and slopes from what Ground.save left
  Ground.height = ht; // road surface exactly as drawn (within 2 cm of City.h where wheels go)
  const nrm = (x, z) => { const k = cellAt(x, z), n = G.n; if (inFine(k % n, k / n | 0)) { const a = City.h(x - 1, z) - City.h(x + 1, z), b = City.h(x, z - 1) - City.h(x, z + 1), l = span(a, 2, b); return [a / l, 2 / l, b / l]; } const u = clamp((x - G.x0) / G.s - k % n, 0, 1), w = clamp((z - G.z0) / G.s - (k / n | 0), 0, 1), L = f => (f[k] * (1 - u) + f[k + 1] * u) * (1 - w) + (f[k + n] * (1 - u) + f[k + n + 1] * u) * w, a = L(gx), b = L(gz), l = span(a, 1, b); return [a / l, 1 / l, b / l]; };

  // ---------- convex polygons [[x, z], ...]
  const area = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a[1] * b[0] - a[0] * b[1]; } return s / 2; }; // positive when it faces up
  const mid = P => { let x = 0, z = 0; for (const p of P) { x += p[0]; z += p[1]; } return [x / P.length, z / P.length]; };
  const SIDE = new Float64Array(64), cut = (P, a, b, c) => { // by the line a x + b z + c = 0: [negative side, positive side]
    const L = P.length, f = L <= 64 ? SIDE : new Float64Array(L); let hasN = false, hasP = false; for (let i = 0; i < L; i++) { const q = P[i], v = f[i] = a * q[0] + b * q[1] + c; if (v < -1e-4) hasN = true; if (v > 1e-4) hasP = true; } if (!hasP) return [P, null]; if (!hasN) return [null, P]; const n = [], p = [];
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, A = P[i], B = P[j], u = f[i], w = f[j]; if (u <= 1e-4) n.push(A); if (u >= -1e-4) p.push(A); if (u < -1e-4 && w > 1e-4 || u > 1e-4 && w < -1e-4) { const t = u / (u - w), q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; n.push(q); p.push(q); } }
    return [n.length > 2 ? n : null, p.length > 2 ? p : null];
  };
  const flat = (P, tol) => { // does the polygon already lie on the terrain?
    const H = P.map(p => ht(p[0], p[1])), n = P.length; const ok = (i, j) => Math.abs(ht((P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2) - (H[i] + H[j]) / 2) < tol && Math.abs(ht(P[i][0] * .75 + P[j][0] * .25, P[i][1] * .75 + P[j][1] * .25) - H[i] * .75 - H[j] * .25) < tol;
    for (let i = 0; i < n; i++) if (!ok(i, (i + 1) % n)) return false; for (let i = 2; i < n - 1; i++) if (!ok(0, i)) return false; for (let i = 1; i < n - 1; i++) { // inside each triangle of the fan, every two metres or so: a dip between the edges would poke through what is painted there
      const a = P[0], b = P[i], c = P[i + 1], m = clamp(Math.ceil(Math.max(span(b[0] - a[0], b[1] - a[1]), span(c[0] - a[0], c[1] - a[1]), span(c[0] - b[0], c[1] - b[1])) / 2.2), 3, 12); for (let u = 1; u < m; u++) for (let v = 1; v < m - u; v++) { const q = u / m, w = v / m, o = 1 - q - w; if (Math.abs(ht(a[0] * o + b[0] * q + c[0] * w, a[1] * o + b[1] * q + c[1] * w) - H[0] * o - H[i] * q - H[i + 1] * w) > tol) return false; }
    }
    return true;
  };
  const drape = (P, tol, out) => {
    if (Math.abs(area(P)) < 2e-4) return; if (flat(P, tol)) return out(P);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    const two = (a, b, c) => { const [n, p] = cut(P, a, b, c); if (n && p) { drape(n, tol, out); drape(p, tol, out); return true; } return false; }, line = (lo, hi, o, s) => { const k = Math.floor((lo - o) / s + 1e-5) + 1, l = o + k * s; if (l >= hi - 1e-4) return null; const k2 = Math.floor(((lo + hi) / 2 - o) / s + .5); return o + Math.max(k, Math.min(k2, Math.ceil((hi - o) / s - 1e-5) - 1)) * s; };
    let l = line(x0, x1, G.x0, G.s); if (l !== null && two(1, 0, -l)) return; l = line(z0, z1, G.z0, G.s); if (l !== null && two(0, 1, -l)) return;
    const s = G.s / sub[cellAt((x0 + x1) / 2, (z0 + z1) / 2)]; if (s < G.s) { l = line(x0, x1, G.x0, s); if (l !== null && two(1, 0, -l)) return; l = line(z0, z1, G.z0, s); if (l !== null && two(0, 1, -l)) return; }
    const i = Math.floor(((x0 + x1) / 2 - G.x0) / s), j = Math.floor(((z0 + z1) / 2 - G.z0) / s); if (two(1, 1, -(G.x0 + G.z0 + (i + j + 1) * s))) return; out(P);
  };
  // what lies flat in the roadway is written down: Ground.laid is asked about it
  const note = (mat, P, up) => { if (mat === 'walk' || mat === 'paint') { const [x, z] = mid(P); if ((up.call ? up(x, z) : up) < .06) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } if (Math.min(x1 - x0, z1 - z0) > .5) for (let i = Math.floor(x0 / 8); i <= x1 / 8; i++) for (let j = Math.floor(z0 / 8); j <= z1 / 8; j++) { const k = i * 4096 + j; low.has(k) ? low.get(k).push(P) : low.set(k, [P]); } } } };
  // draw a polygon already on the terrain: up = height above it (number or function), map = (x, z) -> [u, v, s, t]
  const fill = (mat, P, up, map, col, kind, part) => {
    const c = mid(P); if (mat === 'walk' && (kind === 10 || kind === 12 || kind === 19 || kind > 27.5 && kind < 34.5)) P = P.map(([x, z]) => { const e = .008 / (span(x - c[0], z - c[1]) || 1); return [x + (x - c[0]) * e, z + (z - c[1]) * e]; }); /* neighbours overlap by a hair, or the dark road below shows through the seams */ if (lists) return note(mat, P, up);
    const B = buf(mat === 'walk' && rare(kind) ? 'grass' : mat, c[0], c[1]), n = P.length, rev = area(P) < 0, id = []; for (let q = 0; q < n; q++) { const [x, z] = P[rev ? (n - q) % n : q]; /* the same first corner either way: flat() has tried the fan from there */ id.push(B.v(x, ht(x, z) + (up.call ? up(x, z) : up), z, nrm(x, z), map(x, z), col.call ? col(x, z) : col, kind)); }
    for (let q = 1; q < n - 1; q++) B.i.push(id[0], id[q], id[q + 1]); count(part || mat, n - 2);

    note(mat, P, up);
  };
  // is there track paving or a coloured lane in the roadway here? no second slab is laid over it
  const low = Ground.low = new Map(); Ground.laid = (x, z) => (low.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) || []).some(P => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; });
  const steep = (x, z) => nrm(x, z)[1] < .985; // more than ten degrees: a bank, not a street
  const lay = (mat, P, up, map, col, kind, part, tol = .004) => (Road.add(part, P), lists && (mat !== 'walk' && mat !== 'paint' || !up.call && up >= .06)) || drape(P, tol, Q => fill(mat, Q, up, map, col, kind, part));
  const simplify = (P, tol) => { // Douglas-Peucker, open line
    const keep = new Uint8Array(P.length), st = [[0, P.length - 1]]; keep[0] = keep[P.length - 1] = 1;
    while (st.length) { const [a, b] = st.pop(), A = P[a], B = P[b], dx = B[0] - A[0], dz = B[1] - A[1], l = dx * dx + dz * dz; let m = tol, k = -1; for (let i = a + 1; i < b; i++) { const t = l ? clamp(((P[i][0] - A[0]) * dx + (P[i][1] - A[1]) * dz) / l, 0, 1) : 0, e = span(P[i][0] - A[0] - dx * t, P[i][1] - A[1] - dz * t); if (e > m) { m = e; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
    return P.filter((_, i) => keep[i]);
  };
  class Grid { constructor(s) { this.s = s; this.m = new Map(); this.last = NaN; this.list = null; } add(x0, z0, x1, z1, o) { const s = this.s; this.last = NaN; for (let i = Math.floor(Math.min(x0, x1) / s); i <= Math.floor(Math.max(x0, x1) / s); i++) for (let j = Math.floor(Math.min(z0, z1) / s); j <= Math.floor(Math.max(z0, z1) / s); j++) { const k = i * 4096 + j; const l = this.m.get(k); l ? l.push(o) : this.m.set(k, [o]); } } at(x, z) { const k = Math.floor(x / this.s) * 4096 + Math.floor(z / this.s); if (k !== this.last) { this.last = k; this.list = this.m.get(k) || []; } return this.list; } } // most questions come from the same cell as the one before

  // ---------- streets on the grid: half a block here is newer, the next one older
  const SX = [[276, 267.2, 285], [-1, -11, 9.4], [-277, -288.2, -267.3]], SZ = [[-256, -264.8, -243.4], [-63, -71.3, -51.2], [129, 122, 142.5], [250, 228.6, 271.6]];
  const CUTX = { 276: [-216, -101, -26, 72, 176], '-1': [-203, -150, -98, -18, 57, 146, 197], '-277': [-158, -93, -22, 66, 184] }, CUTZ = { '-256': [-231, -142, -60, 73, 186], '-63': [-205, -125, -67, 44, 121, 199, 236], 129: [-189, -100, -40, 33, 150, 218], 250: [-196, -67, 69, 141, 220] };
  // When each block was last paved and what the city's inspectors thought of it: DataSF "Pavement Condition Index" (5aye-4rtt), read 24 December 2026. x0, x1, z0, z1, year, score (100 new, under 50 poor).
  // Where the table gives a score only, the year is estimated from it [4th, Townsend west of 3rd and east of 2nd, King, the Embarcadero]
  const BLOCKS = [[267.2, 285, -460, 271.6, 2020.6, 91], [-11, 9.4, -460, -264.8, 2009, 66], [-11, 9.4, -264.8, 142.5, 2005.8, 75], [-11, 9.4, 142.5, 228.6, 2008.9, 80], [-11, 9.4, 271.6, 460, 2007, 86], [-288.2, -267.3, -264.8, 228.6, 2015, 82], [-288.2, -267.3, 271.6, 460, 2008, 79], // 2nd, 3rd, 4th
    [-460, 372, -264.8, -243.4, 2003.9, 63], [372, 760, -275, -230, 2012, 80], [760, 940, -275, -230, 2023.8, 94], // Bryant
    [-460, -267.3, -71.3, -51.2, 2015, 84], [-267.3, 372, -71.3, -51.2, 2019.5, 95], [372, 745, -76, -46, 2019.4, 89], [-460, -11, 122, 142.5, 2013, 82], [-11, 267.2, 122, 142.5, 2026.75, 100], [285, 372, 122, 142.5, 2011, 79], [372, 470, 120, 165, 2016, 90], // Brannan, Townsend: new since October 2026 between 2nd and 3rd
    [-460, 292, 228.6, 271.6, 2002, 72], // King
    [-75, -61, -243.4, -71.3, 2026.4, 100], [-75, -61, -51.2, 122, 2000, 62], [-132, -118, -243.4, -71.3, 2006, 80], [-267.3, -132, -196, -178, 2020, 97], [-267.3, -132, -136, -120, 2010, 83], [-460, -288.2, -136, -120, 2024.4, 100], [-460, -288.2, 26, 48, 2001, 61], [-150, -90, 40, 122, 1999, 58], // Ritch, Zoe, Welsh, Freelon, Bluxome, Lusk and Clyde
    [131, 143, -243.4, -71.3, 2025.6, 94], [9.4, 267.2, -182, -132, 2025.6, 93], [9.4, 131, -221, -207, 2007, 79], [143, 267.2, -221, -207, 2007, 78], [9.4, 131, -110, -97, 2008, 82], [202, 216, -51.2, 122, 2008, 82], [58, 75, 40, 122, 2002, 68], // Jack London Alley, South Park, Taber, Varney, Stanford, Clarence
    [362, 380, -46, 122, 2025.6, 95], [285, 362, -137, -121, 2024.5, 100], [285, 372, -196, -180, 2000, 57], [398, 545, -196, -180, 2018, 91], [450, 470, -230, -196, 2026.6, 100], [540, 566, -230, 60, 2010, 84], [868, 886, -460, -275, 2026.6, 100], [760, 782, -460, -170, 2014, 86]]; // Colin P Kelly, De Boom, Federal, Rincon, Delancey, Main, Beale
  // which way the street runs, for the seams, cracks and streaks in its surface: 0 along z, 1 along x, 2 the slant of the Embarcadero. The surface's own frame: metres across, metres along
  const frame = (x, z) => { if (SX.some(s => Math.abs(x - s[0]) < 11)) return 0; if (x > 440 && Math.abs(x * .663 + z * .749 - 465.7) < 34) return 2; const b = blockAt(x, z); return b && b[1] - b[0] < b[3] - b[2] ? 0 : 1; }, along2 = (f, x, z) => f === 0 ? [x, z] : f === 1 ? [z, x] : [x * .663 + z * .749 - 465.7, z * .663 - x * .749];
  let askX = NaN, askZ = NaN, told = null; const blockAt = (x, z) => { if (x === askX && z === askZ) return told; askX = x; askZ = z; for (const b of BLOCKS) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) return told = b; return told = null; };
  // share of light that asphalt gives back: about .09 when new, .13 to .145 when the sun has bleached the binder and the stones lie bare; paler than that, a street against the sun looks like concrete (measured against concrete and paint in photos of these streets)
  const bleach = year => .086 + .074 * (1 - Math.exp(-(2027 - year) / 8.5));
  const code = v => 255 * Math.pow(v, 1 / 2.2), tint = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)], ASPH = [1, 1, 1].map(k => code(.142 * k)), WARM = Math.pow(1.005, 1 / 2.2), COLD = Math.pow(.985, 1 / 2.2), GREY = k => { const g = code(k); return [g * WARM, g, g * COLD]; }, CEMENT = k => { const g = code(k); return [g * 1.013, g, g * .981]; }; // cement is a little yellow: 1.03 to 1 to .96 in the sun beside white paint that is neutral (photo) // vertex colours are stored with gamma 2.2
  const job = (x, z) => { // paving jobs inside a block: half a block was often laid a season later
    const a = SX.find(s => x > s[1] && x < s[2]), b = x < 292 && SZ.find(s => z > s[1] && z < s[2]); if (a && b) return 1; const k = .09 + .10 * worn(x, z); if (a) return 1 - k + 2 * k * hash(a[0] * 7, CUTX[a[0]].filter(c => c < z).length); if (b) return 1 - k + 2 * k * hash(b[0] * 5, CUTZ[b[0]].filter(c => c < x).length); return 1; };
  const tone = (x, z) => { const b = blockAt(x, z); return b ? Math.min(.145, bleach(b[4]) * job(x, z)) : .150 + .008 * Math.sin(x * .021 + z * .013 + 1.3) + .004 * Math.sin(z * .037 - x * .017); }, asphalt = (x, z) => GREY(tone(x, z));
  const worn = (x, z) => { const b = blockAt(x, z), alley = b && b[4] < 2016 && Math.min(b[1] - b[0], b[3] - b[2]) < 17; return clamp((100 - (b ? b[5] : 74)) / 45 + (alley ? .18 : 0), 0, 1); }, region = (x, z) => blockAt(x, z) ? 1 : 0; // 0 like new, 1 broken up. Rubbish trucks and vans turn in the alleys, which are thinner than a street

  // ---------- what is painted on the real streets, read off the USGS aerial photo (public domain, 0.4 m a pixel, so good to about 0.3 m)
  // Each street has its own frame: s runs along it, o across it. ns: x = c + o, z = s. ew: x = s, z = c + o. path: from the inbound track, o toward the bay.
  // cover: [s0, s1, o0, o1] where this table replaces the lines of the map data. L: [style, s, o, s, o, ...]
  // styles: y double yellow, Y yellow solid with the broken line on its +o side, Z the same on its -o side, w white, d lane dashes, o short dots, e short yellow dashes (middle of a two-way bicycle lane), B heavy white
  // A: arrows [kind, s, o, facing]; kind l r a (ahead) S (shared lane, on green). facing + or - along s. G/R: solid green / red [s0, s1, o0, o1]. T: green or red blocks [colour, s0, s1, step, length, o0, o1]
  // X: wide crossings [s0, s1, o0, o1]. H: striped yellow islands [s0, s1, o0, o1]. P: concrete [s0, s1, o0, o1]. M: [s, o0, o1] limit lines. K: words [text, s, o, facing]
  // The photo sits (1.3, 1.4) m off the city's kerb survey, the same as OpenStreetMap; SHIFT puts the table back on the kerbs.
  const SHIFT = [1.3, 1.4], SURVEY = {
    // 3rd between Townsend and King is not as on the photo any more: since 29 March 2024 a two-way bicycle lane runs along the east kerb, then a hatched strip with posts, then the parked cars. Signs with numbers in DataSF m48z-6ji4;
    // what is painted where is read off the plan drawing (sfmta.com/media/38522), so good to about 1 m
    '3rd': { ns: -1, cover: [[-247, 116, -9, 8], [141, 226, 3.4, 9.5], [275, 319, 3.4, 9.5]], hatch: [[147.5, 151.3, 2.6, 5.35], [151.3, 167.5, 4.55, 5.35], [167.5, 179.2, 2.6, 5.35], [182.3, 186.7, 2.6, 5.35], [186.7, 209.2, 4.55, 5.35], [209.2, 221.3, 2.6, 5.35], [276.5, 304, 4.55, 5.35]], bike: [[153, 7.65, '-'], [190, 7.65, '-'], [215, 7.65, '-'], [150, 6.2, '+'], [187, 6.2, '+'], [212, 6.2, '+'], [300, 7.45, '-'], [283, 6.1, '+']],
      G: [[147, 179.2, 5.45, 8.35], [182.3, 221.3, 5.45, 8.35], [276.3, 317, 5.45, 7.9]], L: [/* beyond Bryant and beyond King the photo's lines go on as they arrive: ASSUMED, as for the other streets that leave the map */ ['d', -345, -1.3, -270, -1.3], ['d', -345, -4.4, -270, -4.4], ['d', -345, -7.3, -270, -7.3], ['d', 279, -1.35, 330, -1.35], ['d', 279, -5, 330, -5], ['e', 276.3, 6.75, 317, 6.75], ['w', 276.5, 4.55, 304, 4.55], ['w', 147.5, 2.6, 151.3, 2.6], ['w', 151.3, 4.55, 167.5, 4.55], ['w', 167.5, 2.6, 179.2, 2.6], ['w', 182.3, 2.6, 186.7, 2.6], ['w', 186.7, 4.55, 209.2, 4.55], ['w', 209.2, 2.6, 221.3, 2.6], ['e', 147, 6.95, 179.2, 6.95], ['e', 182.3, 6.95, 221.3, 6.95], ['d', -243, -4.4, 116, -4.4], ['d', -110, -1.1, 116, -1.1], ['w', -243, -1.3, -155, -.7], ['w', -155, -.7, -107, 2.3], ['w', -243, 2.8, -160, 3], ['o', -157, 3, -76, 2.4], ['o', -199, 5.8, -173, 5.8], ['o', -157, 5.9, -76, 5.8], ['w', -48.5, 2, 116, 2.3], ['w', -48.5, 5.6, 116, 5.8], ['d', -243, -7.3, -160, -7.3], ['d', -112, -6.9, -80, -6.9]],
      R: [[-243, -155, -1.2, 2.7], [-48.5, -20.5, 2.1, 5.5], [13, 20, 2.1, 5.5], [23.5, 114.5, 2.2, 5.7]], T: [['g', 180.1, 181, 3, 1.1, 5.45, 8.35], ['g', 129.2, 140, 1.28, .7, 6.9, 8.6], ['r', -16.5, -4, 5.1, 1.4, 2.1, 5.5], ['r', 3.2, 10, 5, 1.4, 2.1, 5.5]], tri: [[-155, -.6, -155, 2.9, -110, 2.7]],
      K: [['BUS', -211, .8, '-'], ['TAXI', -224, .8, '-'], ['ONLY', -236, .8, '-'], ['BUS', -174, .8, '-'], ['TAXI', -186.5, .8, '-'], ['ONLY', -199, .8, '-'], ['BUS', -23, 3.8, '-'], ['TAXI', -34.5, 3.8, '-'], ['ONLY', -46, 3.8, '-'], ['BUS', 42.5, 3.8, '-'], ['TAXI', 30.5, 3.8, '-'], ['ONLY', 18, 3.8, '-'], ['BUS', 107, 4, '-'], ['TAXI', 95.5, 4, '-'], ['ONLY', 83.5, 4, '-']],
      A: [['r', -223.6, 4.5, '-'], ['r', -175.5, 4.2, '-'], ['r', -147, 4.4, '-'], ['r', -111.5, 4.1, '-'], ['r', -83.5, 4.1, '-'], ['l', -107, -8, '-']], M: [[-48.7, -9, 7]], P: [[-150, -80, 6.3, 11], [-49, 116, 6.3, 11], [-240, -205, 6.6, 11]] },
    // the west side was in the shade of the houses on the photo. That its green lane runs in one piece from Bryant to Townsend, a protected one, is in the city's list of bike lanes (DataSF ygmz-vaxd, read December 2026)
    '2nd': { ns: 276, cover: [[-243, 112, -10, 9], [141, 228, -7, 7]], L: [/* ASSUMED */ ['y', -328, -1.7, -269, -1.7], ['y', -241, -1.7, -171, -1.5], ['w', -241, 1.7, -214, 1.7], ['w', -241, 5.1, -165, 5.1], ['w', -213, -5.3, -178, -5.3], ['y', -146, .8, -82, .8], ['w', -146, 4.2, -80, 4.2], ['w', -132, -5, -82, -5], ['y', -47, -2, -34, -2, -28, -.5, -18, .6, 12, .6, 50, .2, 70, -.5, 82, -.5, 110, -.2], ['w', -47, 1.9, -35, 1.9], ['w', -47, 4.7, 113, 4.3], ['w', -12, -3.4, 29, -3.4], ['w', 74, -3.2, 110, -3], ['y', 142, -1.1, 160, -1.2, 228, -1.3], ['w', 144, 2.1, 226, 1.9], ['w', 144, 3.8, 226, 3.8], ['o', 144, .9, 226, .9]],
      G: [[-240, -198, 6, 7.6], [-178, -162, 6, 7.6], [-240, -222, -8.7, -6.95], [-214, -166, -8.7, -6.95], [-147, -82, -8.3, -6.6], [-146, -128, 5.4, 7.3], [-113, -80, 5.4, 7.3], [-47, -26, 5.4, 7.2], [-9, 29, 5.2, 7.1], [44, 68, 5, 6.9], [-47, -20, -8.3, -6.6], [-20, 111, -8.9, -7.2], [91, 113.5, 4.9, 6.7]], T: [['g', -221, -214.5, 3.6, 1.5, -8.7, -6.95], ['g', -165, -148, 3.8, 1.5, -8.5, -6.7], ['g', -196, -180, 3.8, 1.5, 6, 7.6], ['g', -126, -114, 3.8, 1.2, 5.4, 7.3], ['g', -20.5, -11, 3.6, 1.2, 5.3, 7.1], ['g', 32, 42, 3.6, 1.2, 5.1, 7]],
      A: [['a', -234, -.2, '-'], ['a', -219, -.2, '-'], ['r', -220.5, 3.2, '-'], ['r', -235, 3.2, '-'], ['a', -36, .1, '-'], ['r', -42.5, 3.2, '-'], ['r', -36, 3.2, '-'], ['a', -100, -2.2, '+'], ['a', -88, -2.2, '+'], ['l', 100.5, -1.6, '+'], ['S', 146.5, -3.4, '+'], ['S', 177.5, -3.4, '+'], ['S', 207, -3.4, '+']], bike: [[-230, 6.8, '-'], [-90, 6.4, '-'], [-38, 6.3, '-'], [4, 6.2, '-'], [50, 6, '-'], [104, 5.8, '-'], [160, 2.9, '-'], [200, 2.8, '-'], [-204, -7.8, '+'], [-90, -7.5, '+'], [20, -8.1, '+'], [92, -8.1, '+']], M: [[-240.5, -1.5, 5], [-173, -5.2, -1.7], [-146, .9, 4.2], [-82.5, -5, .7], [-47.3, -1.8, 4.7], [110.3, -7.8, -.3]], hatch: [[60, 73, -7.2, -3.4]] },
    Brannan: { ew: -61, P: [[16, 131, 3.7, 9.15], [142, 262, 3.7, 9.15], [291, 372, 3.7, 9.15]], cover: [[-263, -13, -11, 6], [11, 262, -11, 6], [291, 736, -10, 4]], L: [/* west of 4th as they arrive there: ASSUMED; the bicycle lanes are in the city's list */ ['y', -390, -.9, -304, -.9], ['w', -390, -8.9, -304, -8.9], ['w', -390, -7.5, -304, -7.5], ['w', -390, 2.2, -304, 2.2], ['w', -390, 3.5, -304, 3.5], ['w', -261, -8.9, -132, -8.9], ['w', -261, -7.5, -132, -7.5], ['w', -122, -8.9, -73, -8.9], ['w', -122, -7.6, -73, -7.6], ['w', -58, -7.8, -15, -7.8], ['w', -58, -9.1, -15, -9.1], ['w', -261, -4.2, -246, -4.2], ['Y', -231, -4.2, -76, -4.4], ['Z', -228, -.9, -100, -1.2], ['y', -260, -.9, -228, -.9], ['y', -60, -4.6, -20, -4.6], ['w', -60, -1.4, -20, -1.4], ['w', -262, 2.2, -73, 2.1], ['w', -262, 3.5, -73, 3.5], ['w', -61, 2, -20, 2], ['w', -61, 3.4, -20, 3.4], ['w', 16, -7.7, 45, -7.7], ['w', 16, -9.6, 262, -9.4], ['w', 60, -7.9, 130, -8.2], ['Y', 46, -4.7, 130, -4.8], ['Z', 46, -1.5, 114, -1.6], ['w', 115.5, -1.6, 131, -1.6], ['w', 13, 2, 128, 1.7], ['w', 13, 3.3, 128, 3], ['Y', 142, -4.8, 262, -4.8], ['Z', 142, -1.6, 220, -1.6], ['w', 222, -1.6, 262, -1.6], ['w', 143, -8.3, 262, -8.4], ['w', 143, 1.6, 203, 1.6], ['w', 143, 2.9, 203, 2.9],
        ['w', 292, -5.2, 307, -5.2], ['y', 292, -2.2, 322, -2.2], ['w', 292, -8.5, 312, -8.5], ['w', 330, -8.5, 385, -8.6], ['Y', 322, -5.2, 386, -5.3], ['Z', 322, -2.2, 372, -2.2], ['w', 292, 1.5, 350, 1.5], ['w', 292, 2.9, 350, 2.9], ['y', 420, -2.4, 472, -2.4], ['w', 420, -7.1, 475, -7.1], ['w', 420, -5.4, 475, -5.4], ['w', 482, -6.4, 536, -6.4], ['w', 482, -4.6, 536, -4.6], ['y', 482, -1.6, 536, -1.6], ['y', 567, -2.7, 650, -2.8, 727, -2.9, 737, .1], ['w', 567, -7.4, 735, -7.6], ['w', 567, -5.9, 735, -6]],
      H: [[12.5, 45, -4.3, -1.3], [388, 419, -4.2, -2.2]], T: [['g', 46, 60, 3.7, 1.2, -9.3, -8], ['g', 214, 234, 3.6, 1.2, 1.5, 3], ['g', 314.5, 330, 3.7, 1.2, -9.8, -8.6]],
      A: [['l', -214, -2.6, '-'], ['l', -207, -2.6, '+'], ['l', 68.5, -3.1, '-'], ['l', 75.7, -3.1, '+'], ['l', 117, -3.2, '+'], ['l', 129, -3.2, '+'], ['l', 158.5, -3.2, '-'], ['l', 166, -3.2, '+'], ['l', 197, -3.2, '-'], ['l', 204, -3.2, '+'], ['l', 298, -3.7, '-'], ['l', 334.5, -3.7, '-'], ['l', 341.5, -3.7, '+'], ['l', 367, -3.7, '+'], ['a', 30, -6.2, '-'], ['a', -40, .3, '+'], ['a', -27, .3, '+'], ['S', 387, -.6, '+'], ['S', 428, -.8, '+'], ['S', 470.5, -.8, '+'], ['S', 572, -1, '+'], ['S', 611.5, -1, '+'], ['S', 651, -1.1, '+'], ['S', 690.5, -1.1, '+']], bike: [[-245, -8.2, '-'], [-190, -8.2, '-'], [-95, -8.2, '-'], [-245, 2.85, '+'], [-195, 2.85, '+'], [-138, 2.8, '+'], [-42, 2.7, '+'], [30, 2.6, '+'], [80, 2.5, '+'], [155, 2.3, '+'], [38, -8.6, '-'], [335, 2.2, '+'], [440, -6.2, '-'], [520, -5.5, '-'], [630, -6.6, '-']], M: [[-261.7, -7.5, -1], [-73.3, -4, 2], [-62, -7.8, -4.8], [-19.5, -4.4, 3.4], [15.3, -7.7, -4.7], [291.7, -8.5, -2.4]],
      P: [[-262, -145, 3.9, 11], [-140, -76, 3.9, 11], [-60, -16, 3.9, 11], [13, 128, 3.7, 11], [143, 205, 3.3, 11], [292, 362, 3.2, 9], [-262, -145, -14, -9.4], [-112, -74, -14, -9.5]], K: [['KEEP', -69.5, .9, '+'], ['CLEAR', -65, .9, '+'], ['KEEP', -69.5, -2.6, '+'], ['CLEAR', -65, -2.6, '+'], ['CLEAR', -69.5, -6.2, '-'], ['KEEP', -65, -6.2, '-']] },
    // Townsend before 3rd: a lane for buses only that turns left, beside the ordinary left-turn lane (SFMTA board, 17 March 2020; signs CENTER LANE BUSES ONLY of June 2023, DataSF m48z-6ji4). That it is red, says ONLY with an arrow, and that the
    // bicycle lane runs green along the kerb there, is taken from the plan drawing of the 3rd Street quick-build (sfmta.com/media/38522, winter 2023/24), not from a photo
    Townsend: { ew: 132, /* east of 2nd the yellow line runs in one piece to Colin P Kelly (the map data has only its last 12 m). It is drawn on the axis of our map, which lies up to 1 m south of the one on the photo there */ R: [[-83, -19.6, -1.5, 1.6]], K: [['ONLY', -38, .05, '+']], G: [[256.8, 260.6, -1.6, 1.5], [-72, -19.6, 5.95, 7.85]], cover: [[-262, -139, -11, 7], [-128, -14, -11, 7], [11, 262, -11, 7], [286, 366, -11, 7]], L: [/* west of 4th as they arrive there: ASSUMED; that both ways have a bicycle lane, a protected one, is in the city's list (data/out_streetlife.md) */ ['y', -390, -1.8, -304, -1.8], ['w', -390, 1.4, -304, 1.4], ['w', -390, 5.1, -304, 5.1], ['w', -390, -8.2, -304, -8.2], ['y', 288.7, -3.5, 312, -3.4, 349, -3.1, 365.5, -3.1], ['w', -255, -4.8, -195, -4.8], ['o', -195, -4.8, -150, -4.8], ['y', -257, -1.8, -151, -1.8], ['w', -234, -9.2, -148, -9.2], ['w', -234, -8.2, -148, -8.2], ['w', -260, 5.1, -147, 5.1], ['w', -260, 1.4, -151, 1.4], ['y', -126, -2, -110, -1.9, -104, -2.6, -97, -4.3, -92, -5, -20, -5.1], ['w', -83, -1.6, -20, -1.6], ['w', -126, 1.7, -20, 1.7], ['w', -126, 3.7, -90, 3.7, -74, 5.4, -20, 5.4], ['w', -72, 5.85, -20, 5.85], ['w', -126, -8.3, -72, -8.3], ['d', -120, -5, -100, -5.4], ['w', 14, -8.4, 60, -8.4], ['Y', 30, -5.2, 262, -5.2], ['Z', 30, -1.4, 116, -1.9, 208, -2.2], ['w', 217, -1.8, 262, -1.8], ['w', 13, 2, 262, 1.6], ['w', 13, 3.3, 262, 2.9], ['w', 72, -8.5, 262, -8.6], ['w', 72, -9.9, 262, -10]], H: [[13, 29.5, -5, -1.2]],
      T: [['g', -345, -305, 3.65, 1.2, 1.9, 3.5], ['g', -345, -305, 3.65, 1.2, -9.8, -8.2], ['g', -258.5, -235, 3.65, 1.2, -9.8, -8.2], ['g', -257.5, -151, 3.65, 1.2, 1.9, 3.5], ['g', -61, -18, 3.7, 1.2, -10, -8.6]], A: [['l', -224.5, -3.3, '-'], ['l', -194, -3.3, '-'], ['l', -81, -3.3, '+'], ['l', -53, -3.3, '+'], ['l', -25, -3.3, '+'], ['l', -28, .05, '+'], ['l', 59.5, -3.2, '-'], ['l', 66, -3.2, '+'], ['l', 93, -3.2, '-'], ['l', 100, -3.2, '+'], ['l', 126.5, -3.5, '-'], ['l', 133, -3.5, '+'], ['l', 160.5, -3.5, '-'], ['l', 167, -3.5, '+'], ['l', 217.5, -3.4, '+'], ['l', 246, -3.4, '+'], ['S', 303.5, -5.9, '-'], ['S', 343.5, -5.6, '-'], ['S', 301.5, -1.4, '+'], ['S', 341.5, -1, '+']], bike: [[-200, -8.7, '-'], [-160, -8.7, '-'], [-115, 2.7, '+'], [-62, 6.9, '+'], [-27, 6.9, '+'], [40, 2.6, '+'], [110, 2.4, '+'], [190, 2.2, '+'], [150, -9.3, '-'], [240, -9.3, '-']], M: [[-256.7, -7.8, -2], [-150.6, -1.6, 5], [-127.5, -8.3, -2.2], [-19.3, -5, 5.3]], P: [[-126, -16, 4.2, 12], [13, 262, 3.7, 12], [13, 262, -14, -10.3], [-234, -148, -14, -9.8], [-262, -148, 5.5, 12]] },
    Bryant: { ew: -254, cover: [[-267, -14, -10, 7], [12, 264, -10, 6]], L: [/* ASSUMED */ ['d', -390, -6.9, -304, -6.9], ['d', -390, -3.9, -304, -3.9], ['d', -390, -.8, -304, -.8], ['d', -390, 2.3, -304, 2.3], ['o', -266, -6.9, -152, -7.2], ['o', -266, -3.9, -152, -4], ['w', -151, -7.3, -17, -7], ['w', -151, -4, -17, -4.1], ['d', -262, -.8, -18, -1], ['d', -262, 2.3, -18, 1.9], ['o', 13, -4.4, 200, -4.5], ['w', 203, -5.6, 262, -5.8], ['w', 203, -4.6, 262, -4.6], ['d', 16, -1.4, 262, -1.6], ['d', 16, 1.8, 262, 1.4], /* beyond 2nd: both lines begin where the dotted ones through the junction arrive (GUIDES, off the aerial photo); how far they run, and that the outer one is whole, is ASSUMED */ ['w', 284, -4.3, 366, -4.1], ['d', 284, -.7, 366, -.3]], A: [['l', -260, -8.6, '+'], ['l', -260, -5.4, '+'], ['l', -227.5, -8.6, '+'], ['l', -227.5, -5.4, '+'], ['l', -194, -8.6, '+'], ['l', -194, -5.5, '+'], ['l', -151.5, -8.8, '+'], ['l', -151.5, -5.6, '+'], ['l', -102.5, -8.6, '+'], ['l', -102.5, -5.5, '+'], ['l', -55.5, -8.6, '+'], ['l', -55.5, -5.5, '+'], ['l', 72.5, -7.4, '+'], ['l', 133, -7.4, '+'], ['l', 202, -7.6, '+']], M: [[-16.5, -9.6, 4.9]], P: [[-262, -18, 5.4, 12], [14, 262, 4.7, 12], [-262, -18, -14, -10.3], [14, 262, -14, -10.3]] },
    '4th': { ns: -277, cover: [[-246, 116, -8, 8], [143, 228, -10.4, 8]], L: [['w', -245, 3.8, -78, 4.1], ['w', -176, -6.8, -78, -6.7], ['w', -245, -4.8, -178, -5.2], ['w', -52, 4.2, 116, 4.2], ['w', -52, -6, -37, -5.6, -21, -3.8, 116, -3.4], ['d', -21, -7, 112, -7], ['w', 144, -3.4, 226, -3.4], ['y', 144, 4.2, 226, 4.2], ['d', 146, -6.7, 200, -6.7]],
      R: [[-244, -227, -4.5, 3.2], [-210, -193, -5, 3.7], [-176.5, -160, -6.4, 3.8], [-143, -133.5, -6.3, -3.8], [-143, -133.5, 1.5, 4], [-123, -113.5, -6.3, -3.8], [-123, -113.5, 1.5, 4], [-103.5, -94, -6.3, -3.8], [-103.5, -94, 1.5, 4], [-85.5, -77, -6.3, -2.4], [-85.5, -77, .6, 4], [-51.5, -37, -5.7, 4], [-21, -6, -3.6, 3.6], [9, 24, -3.5, 3.6], [39, 54, -3.4, 3.6], [69, 84, -3.2, 3.7], [99, 114, -3, 4], [144, 159.5, -3, 4], [175.5, 191, -3.1, 4], [206, 221, -3.1, 4]], K: [['ONLY', -13.5, -1.8, '+'], ['ONLY', -13.5, 1.8, '-'], ['ONLY', 16.5, -1.8, '+'], ['ONLY', 16.5, 1.8, '-'], ['ONLY', 46.5, -1.7, '+'], ['ONLY', 46.5, 1.8, '-'], ['ONLY', 76.5, -1.6, '+'], ['ONLY', 76.5, 1.9, '-'], ['ONLY', 183, -1.4, '+'], ['ONLY', 183, 2.2, '-'], ['ONLY', -201.5, -2.6, '+'], ['ONLY', -201.5, 1.8, '-'], ['ONLY', -168, -2.8, '+'], ['ONLY', -168, 1.8, '-']], A: [['a', -6, 6, '+'], ['a', 27, 6, '+'], ['r', 202, -5.2, '+'], ['a', 186, -7.8, '+']] },
    King: { ew: 250, cover: [[-262, -14, -20, 19], [12, 262, -20, 19]], L: [/* ASSUMED */ ['d', -390, -15.9, -304, -16.4], ['d', -390, 13.6, -304, 13.6], ['d', -390, 10.4, -304, 10.4], ['w', -258, -13.4, -213, -13.4], ['d', -210, -15.4, -146, -15.4], ['d', -258, -16.8, -213, -16.8], ['d', -262, 10.4, -152, 10.4], ['d', -262, 13.6, -152, 13.6], ['d', -128, -14.6, -24, -14.6], ['w', -99, 5.8, -20, 5.8], ['w', -99, 8.8, -20, 8.8], ['w', -99, 11.9, -20, 11.9], ['d', -132, 15.1, -20, 15.1], ['w', 18, -13.6, 50, -13.5], ['w', 18, -10.6, 52, -10.5], ['d', 60, -13.8, 126, -14.6], ['d', 140, -14.8, 262, -14.8], ['d', 18, 14, 124, 13.6], ['d', 140, 13, 262, 13], ['w', 210, 9.5, 262, 9.7], ['w', 20, 16.5, 262, 16.2]],
      G: [[20, 124, 16.6, 17.5], [138, 262, 16.4, 17.3]], A: [['l', -256, -12.3, '-'], ['l', -217, -12.3, '-'], ['l', -99, 4.3, '+'], ['l', -76, 4.4, '+'], ['l', -52, 4.4, '+'], ['l', -25, 4.4, '+'], ['l', 45.5, -12, '-'], ['l', 45.5, -9, '-'], ['l', 67, -12, '-'], ['l', 67, -9, '-'], ['l', 210, 8, '+'], ['l', 230, 8.2, '+']], M: [[-259, -18.6, -12], [-19.5, 4.2, 16.6], [17.5, -16.5, -8.8]], P: [[-262, -146, -11.9, 6.3], [-126, -99, -11.4, 5.6], [-99, -20, -11.4, 3.9], [14, 84, -6.6, 9.4], [84, 126, -9.6, 9.4], [138, 262, -10.9, 8.6]] },
    Embarcadero: { path: [[285, 247], [330, 246.5], [372, 243], [410, 233], [446, 218], [480, 197], [515.9, 165.7], [643.2, 52.6], [760, -51.2], [937.9, -208.6], [985.4, -251.9], [1022.6, -294.8]], cover: [[8, 930, -17, 23]],
      L: [['d', 12, -11, 60, -9.6, 110, -7.3, 150, -5.3, 225, -10], ['w', 10, -7.8, 37, -7.6], ['w', 40, -6.8, 60, -5.6, 100, -3.6, 140, -1.6, 180, -3.6, 212, -5.8], ['d', 20, 15.6, 100, 16.4, 180, 17.3, 212, 17], ['w', 20, 12.4, 90, 13, 180, 13.6], ['w', 183, 14, 220, 14], ['w', 20, 18.2, 60, 19.3, 90, 19.2, 110, 20.2, 150, 21, 208, 20.3], ['w', 259, -7.4, 297, -7.1], ['w', 262, -4.1, 305, -4.9, 314, -6.7, 340, -7.4, 400, -6.8, 548, -6.4], ['d', 262, -10.8, 410, -10.4], ['d', 424, -9.8, 550, -9.9], ['w', 300, -12.9, 410, -13], ['w', 424, -13, 552, -13], ['w', 262, 12.6, 330, 11.4, 420, 13, 508, 13.2], ['d', 262, 15.4, 330, 14.5, 380, 14.8, 418, 16.5], ['d', 432, 16.8, 548, 16.8], ['w', 262, 18.6, 300, 17.4, 330, 16.6, 370, 16.6, 390, 17.9, 418, 19.4], ['w', 432, 19.4, 550, 19.6], ['w', 508, 13.6, 549, 13.6], ['w', 586, -4.1, 615, -4.1, 630, -5.2, 640, -6.9, 812, -7.1], ['w', 586, -7.3, 626, -7.3], ['d', 588, -10.4, 812, -10.1], ['w', 630, -13.2, 812, -13.2], ['w', 586, 13.6, 716, 13.6, 722, 11.9, 812, 12], ['w', 718, 13.4, 812, 13.4], ['d', 586, 16.8, 812, 16.5], ['w', 586, 19.7, 812, 19.6], ['w', 846, -3.8, 930, -3.9], ['w', 846, -6.8, 900, -6.9], ['d', 850, -9.6, 930, -9.8], ['w', 848, -12.9, 930, -12.9], ['w', 846, 13.6, 930, 13.7], ['d', 846, 16.4, 930, 16.4], ['w', 846, 19.4, 930, 19.4]],
      Gp: [[1.2, 50, -14.9, 85, -13.4, 115, -11.7], [1.2, 20, 18.8, 60, 20, 90, 19.9, 110, 20.9, 150, 21.7, 208, 21], [1.2, 330, -13.6, 410, -13.7], [1.2, 422, -13.7, 552, -13.7], [1.2, 262, 19.3, 300, 18.1, 330, 17.3, 370, 17.3, 390, 18.6, 418, 20.1], [1.2, 430, 20.1, 552, 20.3], [1.2, 584, 20.3, 814, 20.3], [1.2, 630, -13.9, 814, -13.9], [1.2, 847, -13.6, 868, -13.6], [1.2, 844, 20.1, 930, 20.1]], T: [['g', 12, 48, 4, 1.4, -15.8, -14.5], ['g', 588, 629, 3.7, 1.2, -14.5, -13.2], ['g', 872, 912, 4, 1.3, -14.4, -13.1]],
      A: [['l', 34, -6.7, '-'], ['l', 183, 12.6, '+'], ['l', 203, 12.6, '+'], ['l', 217, 12.6, '+'], ['l', 296, -5.9, '-'], ['l', 262, -5.8, '-'], ['l', 512.5, 12.2, '+'], ['l', 529, 12.2, '+'], ['l', 546, 12.2, '+'], ['l', 588, -5.7, '-'], ['l', 618, -5.7, '-'], ['l', 720, 12.6, '+'], ['l', 748, 12.6, '+'], ['l', 773, 12.6, '+'], ['l', 885, -5.3, '-'], ['l', 924, -5.3, '-']], bike: [[80, 20, '+'], [130, 21.3, '+'], [300, 18.1, '+'], [380, 17.9, '+'], [480, 20.2, '+'], [660, 20.3, '+'], [780, 20.3, '+'], [900, 20.1, '+'], [370, -13.7, '-'], [480, -13.7, '-'], [700, -13.9, '-'], [780, -13.9, '-']],
      X: [[222.5, 229.5, 11.4, 20.7], [251, 258, 13.7, 19.8], [247.5, 255.5, -16.9, -4.7], [411, 417.5, -13.6, -6.9], [423, 430, 13.7, 20.6], [552, 559, -16.4, -6.9], [577, 584, -16.4, -4], [552, 559, 11.8, 20.9], [577, 584, 13.8, 20.9], [814.5, 821, -16.4, -7.3], [837, 844, -16.4, -4.2], [814.5, 821, 11.4, 20.6], [837, 843, 13.8, 20.6]], M: [[220, 11.4, 21], [259, -14, -4.4], [421.5, -14.4, -6.6], [418.5, 13.4, 20.8], [549.3, 11.8, 20.8], [586.5, -14.4, -4.4], [811.8, 11.8, 20.8], [846.8, -14.4, -4.2]],
      med: [[[10, -7.5], [38, -6.4], [60, -5.4], [100, -3.4], [140, -1.4], [180, -3.4], [212, -5.6], [259, -4], [305, -4.7], [314, -6.5], [340, -7.2], [400, -6.6], [560, -6.2], [577, -4], [615, -3.9], [630, -5], [640, -6.7], [815, -6.9], [846, -3.6], [930, -3.7]], [[10, 12], [90, 12.8], [180, 13.4], [184, 11.2], [220, 11.2], [258, 12.4], [330, 11.2], [420, 12.8], [506, 13], [510, 11.4], [560, 11.4], [577, 13.4], [716, 13.4], [722, 11.7], [815, 11.7], [844, 13.4], [930, 13.5]]] }
  };

  // storm drains where the city has them: DataSF "Stormwater inlets, drains and catch basins" (jtgq-b7c5), 24 December 2026, decimetres
  const DRAINS = [-3379, -2647, -3379, -2450, -3229, -534, -3218, -714, -3050, -2697, -3044, 1378, -2987, 2707, -2952, -2451, -2948, -1921, -2944, -1854, -2928, 424, -2927, -1323, -2925, -721, -2924, 1222, -2918, -523, -2918, 254, -2915, -1259, -2915, 2285, -2888, -2439, -2879, -2835, -2878, -1820, -2878, -1358, -2878, -1225, -2878, -1026, -2878, -888, -2878, 826, -2875, 483, -2873, 224, -2872, -483, -2872, -204, -2868, 1177, -2864, 1483, -2688, -1225, -2688, -783, -2687, -499, -2686, -289, -2685, 521, -2684, -1951, -2684, -1822, -2684, 84, -2683, -1358, -2680, 1120, -2680, 2323, -2663, 1434, -2648, -1257, -2648, -721, -2647, -2651, -2647, -1321, -2646, -1917, -2644, -536, -2619, 1222, -2601, -2451, -2597, 2697, -2524, 2541, -2522, 2440, -2360, -1896, -2327, -2652, -2245, -2451, -2098, -1856, -2019, 2321, -1722, 2696, -1486, 2696, -1484, 2340, -1468, 1400, -1444, 1210, -1440, 702, -1403, -535, -1373, -1847, -1358, 311, -1340, 1214, -1331, -2652, -1317, -2444, -1256, 2696, -1203, -2443, -1202, -722, -909, 1407, -744, 1203, -721, -2435, -714, 374, -710, -1, -645, 768, -629, -2443, -622, -2652, -610, -529, -602, -719, -193, 2696, -124, 1201, -120, -518, -116, -731, -115, -2663, -109, -2444, -109, 618, -108, -159, -108, 142, -107, 922, -101, 2249, 79, -160, 79, 142, 80, 903, 86, -987, 89, -2105, 89, -1671, 89, -1498, 92, -2443, 94, -518, 95, 1197, 98, -2663, 98, -732, 100, 1414, 105, 2283, 131, -1447, 182, 2692, 350, -176, 351, 2283, 552, -2450, 604, 1209, 711, 1209, 751, 1399, 1315, 2303, 1317, -2447, 1424, -2448, 1482, -722, 1847, 2687, 1848, 2299, 1884, 1397, 2027, 1207, 2029, 268, 2036, -533, 2037, -723, 2134, 1206, 2136, 268, 2556, 2414, 2559, 2298, 2559, 2685, 2582, 1205, 2652, 1409, 2653, -1708, 2658, -2706, 2671, -360, 2672, -1499, 2679, 1818, 2680, 2235, 2702, 429, 2807, 424, 2814, 2100, 2845, -414, 2849, -2693, 2868, 2309, 2898, -2636, 2899, 1254, 2911, -1858, 2918, -1271, 2924, -725, 2926, -2477, 2930, 2679, 3086, -1922, 3196, 1378, 3212, 1206, 3612, 1357, 3650, -726, 3659, -2652, 3673, 1222, 3680, -101, 3721, -2479, 3735, 2279, 3775, 204, 3792, 1136, 3819, -2734, 3838, -2633, 3937, -2479, 4016, 2597, 4055, -2638, 4297, 2139, 4306, -2480, 4516, -2669, 4608, -2651, 4608, -2567, 4627, -2476, 4814, 1750, 4853, 1594, 4951, 1530, 5017, 2400, 5329, 1292, 5415, -728, 5429, -562, 5430, -21, 5432, 364, 5465, -1842, 5477, -1957, 5576, -551, 5589, -2583, 5598, -1636, 5599, 329, 5605, -22, 5619, -737, 5631, 1023, 5841, 836, 5979, -2692, 6020, 1269, 6051, -551, 6168, 536, 6213, -719, 6463, -728, 6478, 270, 6536, -1605, 6589, -2469, 6661, -1729, 6775, -554, 6780, -1, 6848, -739, 7014, -2469, 7115, -305, 7145, -305, 7147, -552, 7161, -552, 7195, -616, 7364, -710, 7407, -683, 7560, -2464, 7563, -704, 7590, -2659, 7611, -1343, 7614, -1160, 7624, -1970, 7636, -2391, 7642, -266, 7683, -300, 7723, -1328, 7748, -2478, 7771, -1960, 7785, -2659, 7785, -1173, 8026, -587, 8101, -654, 8170, -1229, 8220, -2648, 8262, -2648, 8549, -1057, 8619, -2647, 8664, -1667, 8671, -2482, 8684, -2659, 8850, -1949, 8851, -2482, 8869, -2672, 9215, -2156, 9244, -2292, 9362, -2401, 9512, -2432, 9596, -2288];
  // dotted lines that lead the turning lanes through the junctions, off the same aerial photo: x, z, x, z ...
  const GUIDES = [[282, -258.3, 267, -256.1], [283, -254.7, 267, -252.8], [267.8, -258.9, 273.3, -260.6, 276.7, -266.1], [-16.1, -262.2, -7.8, -262.8, -5, -268.3], [2.9, -269.4, 5.2, -267, 9, -266], [-291.7, -266.8, -281.7, -256.2, -278, -246], [7.2, 238.9, 2.2, 240.5, -1.7, 243.3], [-5, 247.8, -7.8, 254.4, -14.4, 258.3], [-1.1, 252.2, -6.7, 257.8, -12.2, 259.4], [6.7, 263.9, -12.2, 265.5]];
  // =====================================================================================================================
  // these live on in the game, so they stand outside the build: a function made in there would keep all of its tables in memory
  const rampS = (r, x, z) => (x - r.x) * -r.n[1] + (z - r.z) * r.n[0], rampD = (r, x, z) => (x - r.x) * r.n[0] + (z - r.z) * r.n[1];
  const dip1 = (r, x, z) => { const s = Math.abs(rampS(r, x, z)), e = rampD(r, x, z); if (s >= r.a || e >= r.D || e < -1) return 0; return r.H0 * Math.max(0, 1 - Math.max(0, e) / r.D - Math.max(0, s - r.w) / r.f); };
  const dipper = m => (x, z) => { const l = m.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)); if (!l) return 0; let v = 0; for (const r of l) v = Math.max(v, dip1(r, x, z)); return v; };
  const lowered = (g0, surf) => (x, z) => { const y = g0(x, z), e = Ground.dip(x, z); return e && surf(x, z) ? y - e : y; };
  // the raised bike lane of 2nd Street lies on the pavement, right behind the kerb: whatever stands at the kerb stands behind it (street.js)
  Ground.cycle = (x, z) => { const o = x - 276 - SHIFT[0], s = z - SHIFT[1]; return o > 5 && o < 9 && [...SURVEY['2nd'].G, ...SURVEY['2nd'].T.map(t => [t[1], t[2], t[5], t[6]])].some(g => g[2] > 0 && s > g[0] - .5 && s < g[1] + .5); };
  Ground.berms = [[106.9, -160.3, 2.3, .53], [97.7, -155.5, 2.4, .53], [97.7, -165.1, 2.2, .53], [98.9, -161.4, 1.8, .5]]; // x, z, radius, height; the hoops in buildings.js come down on them
  const inPoly = (L, x, z) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if (L[i][1] > z !== L[j][1] > z && x < (L[j][0] - L[i][0]) * (z - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; };
  let above, dips; const underfoot = () => { // City.ground from here on: what is drawn, with the podium courtyards and the park's mounds
    const surf = City.surf, { decks, M } = above, all = decks.reduce((a, q) => [Math.min(a[0], q.x0), Math.max(a[1], q.x1), Math.min(a[2], q.z0), Math.max(a[3], q.z1)], [1e9, -1e9, 1e9, -1e9]);
    const onDeck = (x, z) => { let y = -1e9; if (x > all[0] && x < all[1] && z > all[2] && z < all[3]) for (const q of decks) if (q.y > y && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && inPoly(q.L, x, z)) y = q.y; return y; }; Ground.deck = onDeck;
    City.ground = (x, z) => { const y = ht(x, z); if (!City.kerbed(x, z)) return y; let u = UP - Ground.dip(x, z) + (City.layer(x, z) & 1 ? .015 : surf(x, z) === 2 ? .018 : 0); if (x > 56 && x < 217 && z > -171 && z < -147) for (const q of M) { const e = span(x - q[0], z - q[1]) / q[2]; if (e < 1) u = Math.max(u, UP + .012 + q[3] * Math.pow(Math.cos(e * Math.PI / 2), 1.5)); } return Math.max(y + u, onDeck(x, z)); };
  };
  // triangle V[a], V[b], V[c] (whole centimetres) into a mask of W x H points, k points a metre from (x0, z0)
  const raster = (M, W, H, k, x0, z0, V, a, b, c) => {
    const x1 = (V[a * 2] / 100 - x0) * k, z1 = (V[a * 2 + 1] / 100 - z0) * k, x2 = (V[b * 2] / 100 - x0) * k, z2 = (V[b * 2 + 1] / 100 - z0) * k, x3 = (V[c * 2] / 100 - x0) * k, z3 = (V[c * 2 + 1] / 100 - z0) * k, D = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(D) < 1e-6) return;
    const j1 = Math.min(H - 1, Math.max(z1, z2, z3)), i0 = Math.max(0, Math.ceil(Math.min(x1, x2, x3))), i1 = Math.min(W - 1, Math.max(x1, x2, x3)), ux = (z2 - z3) / D, vx = (z3 - z1) / D;
    for (let j = Math.max(0, Math.ceil(Math.min(z1, z2, z3))); j <= j1; j++) { const u0 = (x3 - x2) * (j - z3) / D - ux * x3, v0 = (x1 - x3) * (j - z3) / D - vx * x3; for (let i = i0; i <= i1; i++) { const u = ux * i + u0, v = vx * i + v0; if (u >= -1e-12 && v >= -1e-12 && u + v <= 1 + 1e-12) M[j * W + i] = 1; } }
  };
  const shrink = (A, B, W, H, R, step, j0, j1) => { for (let j = Math.max(R, j0); j < Math.min(H - R, j1); j++) for (let i = R; i < W - R; i++) { let v = 1; for (let q = -R; q <= R && v; q++) v = A[j * W + i + q * step]; B[j * W + i] = v; } }; // only what has R points of its own kind on both sides
  // only: 'lists' works out all that others ask the ground about (heights, ramps, lines, what is in the books) and leaves out its triangles, a quarter of the whole city's time:
  // then another worker draws them at the same time, City.floor
  Ground.build = function* (d, kit, only) { // a generator: each yield lets the page breathe while loading
    lists = only === 'lists'; const T0 = performance.now(), { shade, H } = kit, surf = City.surf, PL = d.play; bufs = new Map(); now = null; parts = {}; yield; terrain(d); yield;
    { // bare soil on the Embarcadero that is lawn by now: in front of 100 Brannan (street picture of 2025), the strip by Pier 30 and the marina green
      const S = (d.site || {}).ground || {}, LAWN = [[763, 781, -108, -81], [750, 764, -7, 9], [394, 412, 272, 286], [418, 482, 255, 291]]; if (S.dirt && S.lawn) { const [V, I] = S.dirt, [W, J] = S.lawn, keep = []; for (let k = 0; k < I.length; k += 3) { const t = [I[k], I[k + 1], I[k + 2]], x = (V[t[0] * 2] + V[t[1] * 2] + V[t[2] * 2]) / 300, z = (V[t[0] * 2 + 1] + V[t[1] * 2 + 1] + V[t[2] * 2 + 1]) / 300; if (LAWN.some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3])) for (const i of t) { J.push(W.length / 2); W.push(V[i * 2], V[i * 2 + 1]); } else keep.push(...t); } S.dirt[1] = keep; }
      for (const [x, z, l, yaw] of [[765.4, -85.3, 3.4, .74], [769.0, -88.6, 2.8, .74], [772.9, -92.1, 3.6, .74], [776.8, -95.6, 2.8, .72], [768.2, -99.2, 3.2, .1], [773.6, -101.6, 2.6, .1]]) { const y = City.h(x, z) + UP, c = Math.cos(yaw), s = Math.sin(yaw), g = .92 + .16 * hash(x * 10, z); kit.box(kit.buf('plain', x, z), x, y - .06, z, l, .50, .56, yaw, tint([164, 160, 152], g), tint([182, 178, 170], g)); for (const o of [-.28, .28]) kit.addSeg(x - c * l / 2 + s * o, z + s * l / 2 + c * o, x + c * l / 2 + s * o, z - s * l / 2 + c * o); } // long blocks of granite to sit on
    }
    // The exit from the freeway to Harrison Street. It was traced in two halves that do not meet: at x 555 the asphalt jumped 5 m sideways with square corners, and two rails ran along the middle of it. The roadway is
    // drawn from its axis instead (OpenStreetMap; width, pale shoulders and edge lines off the USGS photo): what was traced as paving becomes soil here, and EXIT is laid on it further down
    const EXIT = { path: [[539.4, -270.3], [544.3, -270.7], [551.4, -271.6], [558.1, -272.9], [565, -274.7], [571.7, -277.5], [578, -280.8], [584.2, -284.8], [590.1, -289.2], [595.1, -293.5], [600, -298.6], [604.9, -304.5], [606.6, -307.1]].map(p => [p[0] - SHIFT[0], p[1] - SHIFT[1]]) };
    { const S = (d.site || {}).ground || {}, D = S.dirt; if (D) for (const t of ['asphalt', 'concrete']) if (S[t]) { const [V, I] = S[t], keep = []; for (let k = 0; k < I.length; k += 3) { const T = [I[k], I[k + 1], I[k + 2]], x = (V[T[0] * 2] + V[T[1] * 2] + V[T[2] * 2]) / 300, z = (V[T[0] * 2 + 1] + V[T[1] * 2 + 1] + V[T[2] * 2 + 1]) / 300; if (x > 536 && x < 610 && z < -263.8 && z > -309 && z > -266 - (x - 536) * .62 - 14 && z < -258 - Math.max(0, x - 560) * .5) for (const i of T) { D[1].push(D[0].length / 2); D[0].push(V[i * 2], V[i * 2 + 1]); } else keep.push(...T); } S[t][1] = keep; } }
    const inPlay = (x, z, m = 0) => x > PL[0] - m && x < PL[1] + m && z > PL[2] - m && z < PL[3] + m, isRoad = (x, z) => inPlay(x, z, 4) && surf(x, z) === 0;
    const none = (x, z) => [9, 0, z, x], mine = !!(window.Street && Street.kerbBy === 'ground');

    // ---------- kerb rings: cleaned, turned so that the sidewalk is on the right-hand side of travel
    const shoreG = new Grid(8); for (const L of d.shore || []) for (let i = 0; i + 3 < L.length; i += 2) { const s = L.slice(i, i + 4).map(C); shoreG.add(s[0] - 1, s[1] - 1, s[0] + 1, s[1] + 1, s); shoreG.add(...s, s); }
    const segD = (x, z, s) => { const ex = s[2] - s[0], ez = s[3] - s[1], t = clamp(((x - s[0]) * ex + (z - s[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); return span(x - s[0] - ex * t, z - s[1] - ez * t); };
    const wet = (x, z) => { for (const s of shoreG.at(x, z)) if (segD(x, z, s) < .35) return true; return false; };
    const rings = [], runs = [], runG = new Grid(12), segG = new Grid(8);
    yield; for (const [src, K] of [[0, d.kerb], [1, d.islk]]) for (const L of K) {
      let P = []; for (let i = 0; i < L.length; i += 2) { const p = [C(L[i]), C(L[i + 1])], q = P[P.length - 1]; if (!q || span(p[0] - q[0], p[1] - q[1]) > .02) P.push(p); }
      if (P.length < 4 || !P.some(p => inPlay(p[0], p[1], 40))) continue; let far = 0, m = 0; P.forEach((p, i) => { const e = span(p[0] - P[0][0], p[1] - P[0][1]); if (e > m) { m = e; far = i; } });
      P = [...simplify(P.slice(0, far + 1), .045), ...simplify(P.slice(far), .045).slice(1)]; let vote = 0;
      for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]], l = span(b[0] - a[0], b[1] - a[1]); if (l < 1) continue; const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; vote += l * ((surf(x + nx * .8, z + nz * .8) ? 1 : 0) - (surf(x - nx * .8, z - nz * .8) ? 1 : 0)); }
      if (vote < 0) P.reverse(); const R = { P, src, s: [0] }; for (let i = 1; i < P.length; i++) R.s.push(R.s[i - 1] + span(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); rings.push(R);
      for (let i = 0; i + 1 < P.length; i++) segG.add(P[i][0], P[i][1], P[i + 1][0], P[i + 1][1], { R, i, a: P[i], b: P[i + 1], s: [...P[i], ...P[i + 1]] });
      // long straight runs carry the scoring of the sidewalk
      const own = []; let s = 0; for (let i = 1; i < P.length; i++) { const a = P[s], q = i + 1 < P.length ? Math.abs(Math.atan2(Math.sin(Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]) - Math.atan2(P[i][1] - a[1], P[i][0] - a[0])), Math.cos(Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]) - Math.atan2(P[i][1] - a[1], P[i][0] - a[0])))) : 9; if (q > .03) { const l = span(P[i][0] - a[0], P[i][1] - a[1]); if (l > (src ? 3 : 7)) own.push({ a, b: P[i], l, t: [(P[i][0] - a[0]) / l, (P[i][1] - a[1]) / l], src }); s = i; } }
      own.forEach((r, i) => {
        r.n = [-r.t[1], r.t[0]]; r.v = (x, z) => (x - r.a[0]) * r.n[0] + (z - r.a[1]) * r.n[1]; r.u = (x, z) => (x - r.a[0]) * r.t[0] + (z - r.a[1]) * r.t[1]; r.o = 0; r.p = FLAG; r.th = Math.atan2(r.t[1], r.t[0]);
        // square corners share one grid: start the count at the crossing kerb and stretch it a hair to land on the next one
        const ends = [own[(i + own.length - 1) % own.length], own[(i + 1) % own.length]].map(q => { if (q === r || Math.abs(r.t[0] * q.t[0] + r.t[1] * q.t[1]) > .06) return null; const c = r.t[0] * -q.t[1] + r.t[1] * q.t[0]; return ((q.a[0] - r.a[0]) * -q.t[1] + (q.a[1] - r.a[1]) * q.t[0]) / c; });
        const [e0, e1] = ends; if (e0 !== null) r.o = e0 + UP; else if (e1 !== null) r.o = e1 - UP; if (e0 !== null && e1 !== null && e1 - e0 > 5) r.p = (e1 - e0 - 2 * UP) / Math.round((e1 - e0 - 2 * UP) / FLAG);
        r.id = runs.length; runs.push(r); runG.add(Math.min(r.a[0], r.b[0]) - 12, Math.min(r.a[1], r.b[1]) - 12, Math.max(r.a[0], r.b[0]) + 12, Math.max(r.a[1], r.b[1]) + 12, r);
      });
    }
    const nearRun = (x, z, max = 14, lo = -.4) => {
      let b = null, m = max * max;
      for (const r of runG.at(x, z)) {
        const dx = x - r.a[0], dz = z - r.a[1], v = dx * r.n[0] + dz * r.n[1]; if (v < lo || v > max) continue;
        const u = dx * r.t[0] + dz * r.t[1], o = u < 0 ? -u : u > r.l ? u - r.l : 0, e = v * v + o * o; if (e < m) { m = e; b = r; }
      }
      return b;
    };
    const nearSeg = (x, z, max) => { let b = null, m = max; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of segG.at(x + i * 8, z + j * 8)) { const e = segD(x, z, s.s); if (e < m) { m = e; b = s; } } return b; };

    // ---------- curb ramps where marked crossings meet a kerb, and driveways at garages
    const ramps = [], dipG = new Grid(4);
    const addRamp = (x, z, n, w, f, D, H0, dome) => { if (span(x - 502.6, z - 153.6) < 1.6 /* this kerb is drawn whole, a dip would only sink the feet */ || ramps.some(r => span(r.x - x, r.z - z) < (r.w + w) / 2 + .5)) return; const r = { x, z, n, w: w / 2, a: w / 2 + f, f, D, H0, dome }; ramps.push(r); dipG.add(x - 3.4, z - 3.4, x + 3.4, z + 3.4, r); };
    Ground.dip = dipper(dips = dipG.m);
    if (mine) for (const [X1, Z1, X2, Z2] of d.x || []) for (const s of [1, -1]) {
      const a = s > 0 ? [C(X1), C(Z1)] : [C(X2), C(Z2)], b = s > 0 ? [C(X2), C(Z2)] : [C(X1), C(Z1)], l = span(b[0] - a[0], b[1] - a[1]), o = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let best = null;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of segG.at(b[0] + i * 8, b[1] + j * 8)) { if (q.R.src) continue; const ex = q.b[0] - q.a[0], ez = q.b[1] - q.a[1], c = o[0] * ez - o[1] * ex; if (Math.abs(c) < 1e-6) continue; const t = ((q.a[0] - b[0]) * ez - (q.a[1] - b[1]) * ex) / c, u = ((q.a[0] - b[0]) * o[1] - (q.a[1] - b[1]) * o[0]) / c; if (u < 0 || u > 1 || t < -Math.min(5, l / 2) || t > 5) continue; const x = b[0] + o[0] * t, z = b[1] + o[1] * t, el = span(ex, ez), n = [-ez / el, ex / el]; if (n[0] * o[0] + n[1] * o[1] < .35 || surf(x + n[0] * 1.4, z + n[1] * 1.4) !== 1) continue; if (!best || Math.abs(t) < Math.abs(best[4])) best = [x, z, n, 0, t]; }
      if (best && !wet(best[0], best[1])) { const n = best[2], k = n[0] * o[0] + n[1] * o[1]; addRamp(best[0], best[1], k > .82 ? n : o, 1.5, .75, 1.55, .13, 1); }
    }
    yield; for (const s of [...d.shops || [], ...d.cuts || []]) if (s[5] === 'garage') { let x = C(s[0]), z = C(s[1]); const a = Math.sin(s[2]), b = Math.cos(s[2]); for (let q = 0; q < 24 && surf(x, z) !== 0; q++) { x += a * .4; z += b * .4; } const g = surf(x, z) === 0 && nearSeg(x, z, 1.4); if (g) { const e = span(g.b[0] - g.a[0], g.b[1] - g.a[1]); addRamp(x, z, [-(g.b[1] - g.a[1]) / e, (g.b[0] - g.a[0]) / e], s[12] || 3.7, .5, 1.1, .12, 0); } }
    City.ground = lowered(City.ground, surf);

    const eachTri = (t, f) => { const [V, I] = t; for (let k = 0; k < I.length; k += 3) f([0, 1, 2].map(q => [C(V[I[k + q] * 2]), C(V[I[k + q] * 2 + 1])])); };
    const eachTriY = function* (t, f) { const [V, I] = t; for (let k = 0; k < I.length; k += 3) { f([0, 1, 2].map(q => [C(V[I[k + q] * 2]), C(V[I[k + q] * 2 + 1])])); if (k % 48 === 0) yield; } };

    // ---------- sidewalks: concrete flags scored from the kerb, cut around ramps, dropped under buildings
    const bg = new Uint8Array(1500 * 760), bx = -420, bz = -380; for (const b of d.b) { yield; for (let k = 0; k < b[1].length; k += 3) raster(bg, 1500, 760, 1, bx, bz, b[0], b[1][k], b[1][k + 1], b[1][k + 2]); }
    const roofed = (x, z) => { const i = Math.round(x - bx), j = Math.round(z - bz); if (i < 1 || j < 1 || i > 1498 || j > 758) return false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (!bg[(j + a) * 1500 + i + b]) return false; return true; };
    const deep = new Uint8Array(1500 * 760); { const t = new Uint8Array(1500 * 760); for (let j = 0; j < 760; j += 128) { yield; shrink(bg, t, 1500, 760, 3, 1, j, j + 128); } for (let j = 0; j < 760; j += 128) { yield; shrink(t, deep, 1500, 760, 3, 1500, j, j + 128); } }
    const under = (x, z) => { const i = x - bx + .5 | 0, j = z - bz + .5 | 0; return i > 0 && j > 0 && i < 1500 && j < 760 && deep[j * 1500 + i] === 1; }; // well inside: entrances are set back up to 3 m, and there the pavement goes on
    const hidden = P => { if (!under((P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3)) return false; for (let i = 0; i < 3; i++) { const a = P[i], b = P[(i + 1) % 3], n = Math.ceil(span(b[0] - a[0], b[1] - a[1])); for (let q = 0; q <= n; q++) if (!under(a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n)) return false; } const c = mid(P); return under(c[0], c[1]); };
    // generic sidewalk that a surveyed surface covers completely is left out
    const cg = new Uint8Array(3000 * 1520), cbx = -420, cbz = -380; for (const t in (d.site || {}).ground || {}) { const [V, I] = d.site.ground[t]; for (let k = 0; k < I.length; k += 3) { if (k % 384 === 0) yield; raster(cg, 3000, 1520, 2, cbx, cbz, V, I[k], I[k + 1], I[k + 2]); } }
    const cov = (x, z) => { const i = (x - cbx) * 2 + .5 | 0, j = (z - cbz) * 2 + .5 | 0; if (i < 1 || j < 1 || i > 2998 || j > 1518) return false; const k = j * 3000 + i; return (cg[k - 1] & cg[k + 1] & cg[k - 3000] & cg[k + 3000]) === 1 || under(x, z); };
    const covered0 = P => { if (!cov((P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3)) return false; const [a, b, c] = P, n = Math.max(1, Math.ceil(Math.max(span(b[0] - a[0], b[1] - a[1]), span(c[0] - a[0], c[1] - a[1]), span(c[0] - b[0], c[1] - b[1])) * 1.5)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n; if (!cov(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v)) return false; } return true; };
    const inRing = (L, x, z) => { let c = false; for (let i = 0, n = L.length, j = n - 2; i < n; j = i, i += 2) { const zi = C(L[i + 1]), zj = C(L[j + 1]); if (zi > z !== zj > z && x < (C(L[j]) - C(L[i])) * (z - zi) / (zj - zi) + C(L[i])) c = !c; } return c; };
    const promB = (d.prom || []).map(L => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (let i = 0; i < L.length; i += 2) { a = Math.min(a, L[i]); b = Math.max(b, L[i]); c = Math.min(c, L[i + 1]); e = Math.max(e, L[i + 1]); } return [C(a), C(b), C(c), C(e), L]; }), prom = (x, z) => x > 300 && promB.some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inRing(b[4], x, z));
    const WALK = CEMENT(.32), PROM = CEMENT(.285), NEW = CEMENT(.37) /* 2nd Street, poured again with the rebuilding */, ISL = CEMENT(.30), P30 = [839, -70, 982, -195], pier30 = (x, z) => x > 838 && x < 1181 && (x - P30[0]) * (P30[3] - P30[1]) - (z - P30[1]) * (P30[2] - P30[0]) < 0 && z > -200 && z < 112 && (x - 1180) * .749 + (z + 32) * .663 < 3 && surf(x, z) !== 0;
    const flagMap = r => (x, z) => [(r.u(x, z) - r.o) / r.p, (r.v(x, z) - UP) / FLAG, r.v(x, z), r.th];
    const world = { u: (x, z) => x, v: (x, z) => z, o: 0, p: FLAG, th: 0 };
    const top = (P, kind, col, part, depth = 3, lift = 0) => {
      { const m = mid(P); if (steep(m[0], m[1])) return lay('walk', P, UP + lift, (x, z) => [x, z, 0, 0], GREY(.20), 33, part, .007); } // a bank held by plain concrete
      if (depth === 3 && (roofed(...mid(P)) || !P.some(p => !roofed(p[0], p[1]) && nearRun(p[0], p[1], 7)))) depth = 0;
      let one = null, two = null; for (const p of [...P, mid(P)]) { const r = nearRun(p[0], p[1]); if (!r) continue; if (!one) one = r; else if (r !== one && !two && Math.abs(Math.sin(r.th - one.th)) + Math.abs(r.v(p[0], p[1]) - one.v(p[0], p[1])) * .3 > .03) two = r; }
      if (two && depth) { const L = cut(P, one.n[0] - two.n[0], one.n[1] - two.n[1], -(one.a[0] * one.n[0] + one.a[1] * one.n[1]) + two.a[0] * two.n[0] + two.a[1] * two.n[1]); if (L[0] && L[1]) { for (const q of L) if (Math.abs(area(q)) > .01) top(q, kind, col, part, depth - 1, lift); return; } }
      const c = mid(P), r = nearRun(c[0], c[1]) || one || world; lay('walk', P, UP + lift, flagMap(r), col, kind, part, lift ? .006 : depth || c[0] > 300 || cov(c[0], c[1]) ? .007 : .014); // pieces cut to different depths must not gape
    };
    const RC = new Uint8Array(128 * 128), rc = v => clamp(Math.floor(v / 16) + 40, 0, 127); for (const r of ramps) for (let i = rc(r.x - 3.2); i <= rc(r.x + 3.2); i++) for (let j = rc(r.z - 3.2); j <= rc(r.z + 3.2); j++) RC[j * 128 + i] = 1; // squares of 16 m with a ramp
    const rampNear = (x0, x1, z0, z1) => { for (let j = rc(z0), J = rc(z1), I = rc(x1); j <= J; j++) for (let i = rc(x0); i <= I; i++) if (RC[j * 128 + i]) return true; return false; };
    const slab = (P, kind, col, part) => { // take the ramps out, then lay the rest
      let L = [P]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      if (rampNear(x0, x1, z0, z1)) for (const r of ramps) { if (r.x + 3.2 < x0 || r.x - 3.2 > x1 || r.z + 3.2 < z0 || r.z - 3.2 > z1) continue; const t = [-r.n[1], r.n[0]], sL = v => [t[0], t[1], -(r.x * t[0] + r.z * t[1]) - v], dL = v => [r.n[0], r.n[1], -(r.x * r.n[0] + r.z * r.n[1]) - v], out = [];
        for (let q of L) { for (const [l, side] of [[sL(-r.a), 0], [sL(r.a), 1], [dL(-1), 0], [dL(r.D), 1]]) { if (!q) break; const h = cut(q, ...l); if (h[side]) out.push(h[side]); q = h[1 - side]; } if (q) ramp(q, r, sL, dL); } L = out; }
      for (const q of L) if (Math.abs(area(q)) > .002) top(q, kind, col, part);
    };
    const ramp = (P, r, sL, dL) => {
      let L = [P]; const by = l => { const o = []; for (const q of L) for (const h of cut(q, ...l)) if (h && Math.abs(area(h)) > 1e-4) o.push(h); L = o; }; by(sL(-r.w)); by(sL(r.w)); const mids = L.filter(q => Math.abs(rampS(r, ...mid(q))) < r.w), side = L.filter(q => !mids.includes(q)); L = mids; const done = L; L = side;
      const t = [-r.n[1], r.n[0]]; L = L.flatMap(q => Math.abs(area(q)) < .1 ? [q] : (() => { const s = rampS(r, ...mid(q)) > 0 ? 1 : -1, a = s * t[0] / r.f + r.n[0] / r.D, b = s * t[1] / r.f + r.n[1] / r.D; return cut(q, a, b, -(r.x * a + r.z * b) - r.w / r.f - 1).filter(Boolean); })()); L.push(...done);
      const map = (x, z) => [rampS(r, x, z), rampD(r, x, z), .4, Math.atan2(t[1], t[0])], c1 = tint(WALK, 1.06); for (const q of L) { const dome = r.dome && Math.abs(rampS(r, ...mid(q))) < r.w; fill('walk', q, (x, z) => UP - dip1(r, x, z), map, c1, dome ? 18 : 11, 'ramps'); }
    };
    const P30L = (() => { const l = span(P30[2] - P30[0], P30[3] - P30[1]), a = (P30[3] - P30[1]) / l, b = -(P30[2] - P30[0]) / l; return [a, b, -(a * P30[0] + b * P30[1])]; })();
    // the Embarcadero median is laid with rough granite setts, browner between the rails; the streetcar platforms are large grey slabs (street view, January and May 2025)
    const EP = SURVEY.Embarcadero.path, embAt = (x, z) => { let m = 1e9, r = null, S = 0; for (let i = 0; i + 1 < EP.length; i++) { const ex = EP[i + 1][0] - EP[i][0], ez = EP[i + 1][1] - EP[i][1], l = span(ex, ez), px = x - SHIFT[0] - EP[i][0], pz = z - SHIFT[1] - EP[i][1], t = (px * ex + pz * ez) / l, c = clamp(t, 0, l), e = span(px - ex / l * c, pz - ez / l * c); if (e < m) { m = e; r = [S + t, (-px * ez + pz * ex) / l]; } S += l; } return r; };
    const setts = (x, z) => { const [s, o] = embAt(x, z); return [o, s, 0, 0]; }, emb = (x, z) => { if (x < 300 || x > 1060) return false; const [s, o] = embAt(x, z); return s > 40 && s < 1080 && o > -11.5 && o < 15; }, SETT = [1.07, 1, .90].map(k => code(.165 * k)), JUNCT = [[218, 262], [408, 432], [548, 588], [811, 848]];
    yield; const walkTri = (P, n) => {
      const c = mid(P); if (hidden(P) || covered0(P)) { count('walk hidden', 1); return; } if (n && inPlay(c[0], c[1], 4) && Math.abs(area(P)) > 5 && (cov(...c) || P.some(p => cov(p[0], p[1])))) { let m = 0, k = 0; for (let i = 0; i < 3; i++) { const q = P[(i + 1) % 3], e = span(P[i][0] - q[0], P[i][1] - q[1]); if (e > m) { m = e; k = i; } } const a = P[k], b = P[(k + 1) % 3], e = P[(k + 2) % 3], h = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; walkTri([a, h, e], n - 1); walkTri([h, b, e], n - 1); return; } // in halves, so that what lies under a surveyed surface can be left out
      if (c[0] > 820 && c[1] < 125 && c[1] > -215) { for (const q of cut(P, ...P30L)) if (q) { const m = mid(q); if (pier30(m[0], m[1])) lay('road', q, UP, none, (x, z) => tint(ASPH, 1.05 + .04 * Math.sin(x * .05) * Math.sin(z * .06)), 110, 'pier deck', .01); else slab(q, prom(m[0], m[1]) ? 12 : 10, prom(m[0], m[1]) ? PROM : WALK, 'walk'); } return; }
      if (c[0] < 540 && !inPlay(c[0], c[1], 34)) return lay('walk', P, UP, flagMap(world), WALK, 10, 'walk far', .05);
      if (emb(c[0], c[1])) return lay('walk', P, UP, setts, SETT, 26, 'medians', .007);
      const p = prom(c[0], c[1]); slab(P, p ? 12 : 10, p ? PROM : c[0] > 262 && c[0] < 292 ? NEW : WALK, 'walk');
    }; if (!lists) yield* eachTriY(d.side, P => walkTri(P, 7));
    if (!lists) yield* eachTriY(d.isl, P => inPlay(...mid(P), 34) && emb(...mid(P)) ? lay('walk', P, UP, setts, SETT, 26, 'medians', .007) : inPlay(...mid(P), 34) ? top(P, 10, ((x, z) => x < -262 && x > -292 && Math.abs(x + 277) > 2.4 && Math.abs(z) < 262 ? GREY(.17) : ISL)(...mid(P)), 'medians') : lay('walk', P, UP, flagMap(world), ISL, 10, 'medians', .05));

    if (!lists) for (const q of d.low || []) yield* eachTriY(q[1], P => lay('walk', P, UP + .016, (x, z) => { if (x < 300) return [x, z, 0, 0]; const [s, o] = embAt(x, z); return [s, o, 0, 0]; }, [132, 129, 122], 33, 'medians', .006));

    // ---------- park and planting
    const own = (x, z) => [x, z, 0, 0];
    if (!lists) { yield* eachTriY(d.sf.path, P => lay('walk', P, .166, own, [190, 185, 174], 13, 'park', .005)); yield* eachTriY(d.sf.play, P => lay('walk', P, .172, own, [176, 122, 78], 14, 'park', .008));
    yield* eachTriY(d.sf.grass, P => { if (inPlay(...mid(P), 90)) lay('grass', P, .168, own, [104, 120, 74], 0, 'grass', .006); }); yield* eachTriY(d.sf.bed, P => lay('grass', P, .174, own, [92, 78, 62], 1, 'grass', .01)); }

    // ---------- kerbs with a rounded nose and a concrete gutter pan
    const red = [1.3, .30, .22].map(k => code(.215 * k)), CAP = { 1: [206, 158, 40], 2: [66, 128, 78], 3: red, 4: [52, 98, 160] }, KERB = CEMENT(.325), GUT = CEMENT(.265), zones = new Map();
    const zone = (x, z, l, col) => { const g = nearSeg(x, z, 3.2); if (!g || g.R.src) return; const e = span(g.b[0] - g.a[0], g.b[1] - g.a[1]), t = clamp(((x - g.a[0]) * (g.b[0] - g.a[0]) + (z - g.a[1]) * (g.b[1] - g.a[1])) / (e * e || 1), 0, 1), s = g.R.s[g.i] + t * e; zones.has(g.R) ? zones.get(g.R).push([s - l, s + l, col]) : zones.set(g.R, [[s - l, s + l, col]]); };
    yield; /* no red at the hydrants: the ones in the photos on Brannan and 3rd stand at bare kerbs */ for (const [X, Z, c] of d.pr.meter || []) if (CAP[c]) zone(C(X), C(Z), 3.05, CAP[c]);
    yield; for (const q of window.Street && Street.zones ? Street.zones(d) : []) zone(...q);
    { // red kerb where nobody may stand: six metres before a crossing, on the side the cars come from, and a step on both sides of some driveways (photos of July 2026)
      const L = []; for (const l of d.lanes) for (let i = 2; i + 3 < l.length; i += 2) L.push([C(l[i]), C(l[i + 1]), C(l[i + 2]), C(l[i + 3])]); const G2 = new Grid(12); for (const q of L) { const l = span(q[2] - q[0], q[3] - q[1]); if (l < 1) continue; for (let u = 0; u <= l; u += 8) { const x = q[0] + (q[2] - q[0]) * u / l, z = q[1] + (q[3] - q[1]) * u / l; G2.add(x - 9, z - 9, x + 9, z + 9, [...q, l]); } }
      for (const r of ramps) { const n = r.n, t = [-n[1], n[0]]; if (!r.dome) { if (hash(r.x * 7, r.z * 7) < .4) for (const s of [1, -1]) zone(r.x + t[0] * s * (r.a + .75), r.z + t[1] * s * (r.a + .75), .75, red); continue; }
        let m = 9, u = null; for (const q of G2.at(r.x, r.z)) { const e = segD(r.x, r.z, q), T = [(q[2] - q[0]) / q[4], (q[3] - q[1]) / q[4]]; if (e < m && Math.abs(T[0] * t[0] + T[1] * t[1]) > .85) { m = e; u = T; } } if (!u || hash(r.x * 3, r.z * 5) < .25) continue; const v = u[0] * t[0] + u[1] * t[1] > 0 ? -1 : 1; zone(r.x + t[0] * v * 5.2, r.z + t[1] * v * 5.2, 2.9, red); } }
    const wets = new Map(), wetAt = (R, s) => { let v = 0; for (const [a, b, c, e] of wets.get(R) || []) v = Math.max(v, s <= a || s >= e ? 0 : s < b ? (s - a) / (b - a) : s > c ? (e - s) / (e - c) : 1); return v; };
    for (let i = 0; i < DRAINS.length; i += 2) { // water that somebody has hosed off his doorstep, on its way down the gutter to the drain
      const x = DRAINS[i] / 10, z = DRAINS[i + 1] / 10, g = hash(x * 10, z * 10) < .28 && nearSeg(x, z, 3); if (!g || g.R.src) continue;
      const ex = g.b[0] - g.a[0], ez = g.b[1] - g.a[1], len = span(ex, ez), s = g.R.s[g.i] + clamp(((x - g.a[0]) * ex + (z - g.a[1]) * ez) / (len || 1), 0, len), l = 6 + 14 * hash(z * 10, x * 10), W = ht(...g.a) > ht(...g.b) ? [s - l, s - l * .5, s, s + .6] : [s - .6, s, s + l * .5, s + l];
      wets.has(g.R) ? wets.get(g.R).push(W) : wets.set(g.R, [W]);
    }
    yield; for (const R of rings) {
      yield;
      const P = R.P, n = P.length, S = R.s, Z = zones.get(R) || [], N = P.map((p, i) => { const a = P[i ? i - 1 : n - 2], b = P[i < n - 1 ? i + 1 : 1], u = [p[0] - a[0], p[1] - a[1]], w = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lw = Math.hypot(...w) || 1; let x = u[1] / lu + w[1] / lw, z = -u[0] / lu - w[0] / lw; const l = span(x, z) || 1; x /= l; z /= l; const k = 1 / Math.max(.5, x * u[1] / lu - z * u[0] / lu); return [x, z, k]; }); // outward, mitred
      let last = null; for (let i = 0; i + 1 < n; i++) {
        const a = P[i], b = P[i + 1], l = S[i + 1] - S[i], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, o = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; if (!inPlay(mx, mz, 26) || wet(mx, mz) || wet(a[0] * .9 + b[0] * .1, a[1] * .9 + b[1] * .1)) { last = null; continue; }
        const outer = surf(mx + o[0] * .9, mz + o[1] * .9); if (outer && l > .7) { last = null; continue; } const near = inPlay(mx, mz, 6), br = new Set([0, 1]);
        for (const z of [...Z, ...wets.get(R) || []]) for (const v of z.length > 3 ? z : [z[0], z[1]]) { const t = (v - S[i]) / l; if (t > .002 && t < .998) br.add(t); }
        if (!R.src) for (const r of new Set([...dipG.at(mx, mz), ...dipG.at(a[0], a[1]), ...dipG.at(b[0], b[1])].concat(l > 4 ? ramps.filter(r => segD(r.x, r.z, [...a, ...b]) < 2) : []))) { const s0 = rampS(r, a[0], a[1]), s1 = rampS(r, b[0], b[1]); for (const v of [-r.a, -r.w, r.w, r.a]) { const t = (v - s0) / (s1 - s0); if (t > .002 && t < .998) br.add(t); } }
        const T = [...br].sort((p, q) => p - q); let cu = 0; { const bend = (p, q, n) => { const A = [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p], E = [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], y0 = ht(...A), y1 = ht(...E); if (n && (q - p) * l > 4 && [.25, .5, .75].some(t => Math.abs(ht(A[0] + (E[0] - A[0]) * t, A[1] + (E[1] - A[1]) * t) - y0 - (y1 - y0) * t) > .010)) { const m = (p + q) / 2; T.push(m); bend(p, m, n - 1); bend(m, q, n - 1); } }; for (let q = 0, n = T.length; q + 1 < n; q++) bend(T[q], T[q + 1], 4); T.sort((p, q) => p - q); }
        for (let q = 0; q < T.length; q++) {
          const t = T[q], col = v => { const s = S[i] + v * l; for (const z of Z) if (s > z[0] && s < z[1]) return z[2]; return null; }, paint = q + 1 < T.length ? col((t + T[q + 1]) / 2) : cu, node = pt => {
            const A = N[i], Bn = N[i + 1], nx = t === 0 ? A[0] : t === 1 ? Bn[0] : o[0], nz = t === 0 ? A[1] : t === 1 ? Bn[1] : o[1], k = t === 0 ? A[2] : t === 1 ? Bn[2] : 1, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, dp = R.src ? 0 : Ground.dip(x - nx * .02, z - nz * .02), s = S[i] + t * l, B = buf('walk', mx, mz), kc = pt || KERB, fl = pt ? 1 : 0, wet = wetAt(R, s);
            const at = (off, y, N3, v, c, kind, flag = fl) => { const X = x + nx * off * k, Zz = z + nz * off * k; return B.v(X, ht(X, Zz) + y, Zz, N3, [s, v, v, flag], c, kind); }, u = UP - dp, tn = nrm(x, z), lip = Math.min(.03, u * .4), f = [];
            f.push(at(-UP, UP - (R.src ? 0 : Ground.dip(x - nx * UP, z - nz * UP)) + .003, tn, 1.3, kc, 24), at(.0, u + .003, [nx * .25, .97, nz * .25], 1.15, kc, 24), at(.038, u - lip, [nx * .9, .44, nz * .9], 1, kc, 24), at(.052, -.03, [nx, .02, nz], 0, kc, 24));
            if (near) f.push(at(.05, .008, [-nx * .07, .997, -nz * .07], .05, GUT, 25, wet), at(.61, .006, [-nx * .035, 1, -nz * .035], .61, GUT, 25, wet)); return { B, f };
          };
          const cur = node(q ? cu : paint); if (last && (q || last.i === i) && last.B === cur.B) for (const [e, g] of near ? [[0, 1], [1, 2], [2, 3], [4, 5]] : [[1, 2], [2, 3]]) if (last.f[g] !== undefined && cur.f[g] !== undefined) { const [p, r, u, w] = [last.f[e], last.f[g], cur.f[g], cur.f[e]]; cur.B.i.push(p, u, r, p, w, u); count(e === 4 ? 'gutters' : 'kerbs', 2); }
          last = cur; last.i = i; if (q && paint !== cu && q + 1 < T.length) { last = node(paint); last.i = i; } cu = paint;
        }
        last = last && i + 1 < n ? { ...last, i: i + 1 } : null; if (last) { last = null; }
      }
    }

    // ---------- lanes, for wear, stop bars and checks on the paint
    const lanes = Sim.drawn(d).map(r => ({ st: r.st, dir: r.sg, P: r.p })), // where the traffic drives (sim.js)
       laneG = new Grid(6);
    const walkLine = (P, step, f) => { let left = 0, s = 0; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = span(b[0] - a[0], b[1] - a[1]); if (l < 1e-3) continue; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let q = left; for (; q < l; q += step) f(a[0] + t[0] * q, a[1] + t[1] * q, t, s + q); left = q - l; s += l; } };
    yield; for (const L of lanes) walkLine(L.P, 2, (x, z, t) => { if (inPlay(x, z, 10)) laneG.add(x - 2.4, z - 2.4, x + 2.4, z + 2.4, [x, z, t[0], t[1]]); });
    const track = (x, z) => { let m = 9, o = 9; for (const q of laneG.at(x, z)) { const e = span(x - q[0], z - q[1]); if (e < m) { m = e; o = Math.abs((x - q[0]) * -q[3] + (z - q[1]) * q[2]); } } return Math.exp(-(((o - .8) / .36) ** 2)); }; // 1 in a wheel path

    const frameOf = V => { // (s, o) -> [x, z] and back
      if (V.ns !== undefined) { const c = V.ns + SHIFT[0], e = SHIFT[1]; V.inv = (x, z) => [z - e, x - c]; V.dir = () => [0, 1]; return (s, o) => [c + o, s + e]; } if (V.ew !== undefined) { const c = V.ew + SHIFT[1], e = SHIFT[0]; V.inv = (x, z) => [x - e, z - c]; V.dir = () => [1, 0]; return (s, o) => [s + e, c + o]; }
      const P = V.path.map(p => [p[0] + SHIFT[0], p[1] + SHIFT[1]]), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + span(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const on = s => { let i = 0; while (i < P.length - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i]); return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; };
      V.dir = s => { const a = on(s - 3), b = on(s + 3), l = span(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }; V.inv = (x, z) => { let m = 1e9, r = [-999, 0]; for (let i = 0; i + 1 < P.length; i++) { const ex = P[i + 1][0] - P[i][0], ez = P[i + 1][1] - P[i][1], l = span(ex, ez), t = ((x - P[i][0]) * ex + (z - P[i][1]) * ez) / l, c = clamp(t, 0, l), e = span(x - P[i][0] - ex / l * c, z - P[i][1] - ez / l * c); if (e < m) { m = e; r = [t < 0 && !i ? -999 : S[i] + t, ((x - P[i][0]) * -ez + (z - P[i][1]) * ex) / l]; } } return r; };
      return (s, o) => { const p = on(s), t = V.dir(s); return [p[0] - t[1] * o, p[1] + t[0] * o]; };
    };
    const between = (V, s, o) => V.cover.some(a => s >= a[1] && o > a[2] && o < a[3] && V.cover.some(b => b !== a && s <= b[0] && b[0] - a[1] < 32)); // in the junction between two blocks of the survey
    // ---------- paint
    const ink = new Grid(4);
    // mark: a stripe from a to b (metres), width w. k 1 white, 2 yellow, 3 green, 4 red. o0/o1: this end carries on into the next piece
    const mark = (k, a, b, w, wear, o0 = 0, o1 = 0, part = 'paint', up = k > 2 ? .010 : .020, dirt = 0) => { // lines lie clearly above the coloured lanes: both follow the road only to within 4 mm, and would cut into each other
      const l = span(b[0] - a[0], b[1] - a[1]); if (l < .04 || part !== 'ramp lines' && (steep(a[0], a[1]) || steep(b[0], b[1]))) return; { const B = blockAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), bad = worn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); wear = clamp(wear * (B && B[4] > 2025.4 ? .3 : .95 + .5 * bad), .01, .98); } if (k < 3) ink.add(a[0], a[1], b[0], b[1], [a[0], a[1], b[0] - a[0], b[1] - a[1], Math.ceil(l / .6)]); const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], p = [-t[1], t[0]], e = .02, W = w / 2 + e, f = o0 ? 0 : e, g = o1 ? 0 : e, P = [[-f, -W], [l + g, -W], [l + g, W], [-f, W]].map(([s, u]) => [a[0] + t[0] * s + p[0] * u, a[1] + t[1] * s + p[1] * u]);
      const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], Lt = l + f + g + (o0 ? 60 : 0) + (o1 ? 60 : 0), s0 = f + (o0 ? 60 : 0), m = [Math.floor((w + 2 * e) * 100 + .5) + clamp(wear, .01, .98), Lt]; lay('paint', P, up, (x, z) => [(x - a[0]) * p[0] + (z - a[1]) * p[1] + W, (x - a[0]) * t[0] + (z - a[1]) * t[1] + s0, m[0], m[1]], asphalt(c[0], c[1]), k + 8 * Math.round(31 * clamp(dirt, 0, 1)), part, k > 2 ? .002 : .004);
    };
    const shape = (k, P, wear, up = k > 2 ? .013 : .022) => { const c = mid(P); lay('paint', P, up, (x, z) => [50, 50, 10000 + clamp(wear, .01, .98), 100], asphalt(c[0], c[1]), k, 'symbols', .003); };
    const place = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (a, b) => [x + a * c + b * s, z - a * s + b * c]; }; // a to the driver's right, b toward the driver

    yield; { // stripes and crossings from the map data, with repairs
      const M = d.mk, Q = []; for (let i = 0; i < M.length; i += 9) { const v = k => [C(M[i + k]), C(M[i + k + 1])], a = v(1), b = v(3), c = v(5), e = v(7); Q.push({ k: M[i] + 1, a: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], b: [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], w: span(a[0] - e[0], a[1] - e[1]) }); }
      for (const q of Q) { q.l = span(q.b[0] - q.a[0], q.b[1] - q.a[1]); q.m = [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2]; q.bar = q.k === 1 && Math.abs(q.w - .6) < .03 && Math.abs(q.l - 3.1) < .06; q.xw = q.bar || q.k === 1 && Math.abs(q.w - .2) < .015 || q.k === 1 && Math.abs(q.w - .3) < .015; q.t = [(q.b[0] - q.a[0]) / q.l, (q.b[1] - q.a[1]) / q.l]; }
      const J = [[507, 175], [757, -41], [953, -210]], barG = new Grid(4), near = (p, q) => span(p[0] - q[0], p[1] - q[1]);
      yield; for (const q of Q) {
        if (q.k === 2 && q.m[0] > 300 && J.some(j => near(j, q.m) < 17)) q.off = 'centre line crossing a junction'; else if (inPlay(...q.m, 4) && surf(...q.m) && surf(...q.a) && surf(...q.b)) q.off = 'on the sidewalk';
        if (!q.bar && q.xw && q.w > .15 && q.w < .25) q.off = 'old crossing edge'; if (q.bar && !q.off) { if (surf(q.m[0], q.m[1])) q.off = 'bar on the kerb'; else if (barG.at(...q.m).some(r => near(r.m, q.m) < 1.5 && Math.abs(r.t[0] * q.t[0] + r.t[1] * q.t[1]) < .5)) q.off = 'two crossings overlap'; else barG.add(q.m[0] - 1.5, q.m[1] - 1.5, q.m[0] + 1.5, q.m[1] + 1.5, q); }
      }
      // centre lines that jump sideways where the lane layout changes: join them with a taper
      const Y = Q.filter(q => q.k === 2 && !q.off && q.l > 2.6); const joins = []; for (const q of Y) for (const r of Y) { if (r === Y[0]) yield;
        const dx = r.a[0] - q.b[0], dz = r.a[1] - q.b[1]; if (dx > 4.5 || dx < -4.5 || dz > 4.5 || dz < -4.5 || q === r || r.off || q.off || Math.abs(q.t[0] * r.t[0] + q.t[1] * r.t[1]) < .999) continue; const along = dx * q.t[0] + dz * q.t[1], side = dx * -q.t[1] + dz * q.t[0]; if (Math.abs(along) > .6 || Math.abs(side) < .3 || Math.abs(side) > 3.9) continue;
        const tw = Y.filter(o => o !== r && !o.off && near(o.a, r.a) < .4), me = Y.filter(o => o !== q && !o.off && near(o.b, q.b) < .4); if (tw.length !== 1 || me.length !== 1) continue; const s1 = (q.b[0] - me[0].b[0]) * -q.t[1] + (q.b[1] - me[0].b[1]) * q.t[0], s2 = (r.a[0] - tw[0].a[0]) * -q.t[1] + (r.a[1] - tw[0].a[1]) * q.t[0]; if (s1 * s2 > 0 && !joins.some(j => j[0] === q || j[1] === r)) joins.push([q, r]);
      } for (const [q, r] of joins) { q.b = r.b.slice(); r.off = 'taper'; q.l = near(q.a, q.b); q.t = [(q.b[0] - q.a[0]) / q.l, (q.b[1] - q.a[1]) / q.l]; }
      { // the aerial survey replaces the lines it covers, and what the map data leaves lying in the junction between two surveyed blocks: ends of lines a few metres long, which are not on the photo
        for (const k in SURVEY) { const V = SURVEY[k]; V.st = k; V.at = frameOf(V); for (const q of Q) if (!q.off && !(q.bar && !V.X)) { const [s, o] = V.inv(q.m[0], q.m[1]); if (V.cover.some(c => s > c[0] && s < c[1] && o > c[2] && o < c[3]) && (!q.xw || V.X)) q.off = 'replaced by the aerial survey'; else if (!q.xw && between(V, s, o)) q.off = 'scrap left in a junction'; } }
      }
      const eq = (p, q) => near(p, q) < .03, L = Ground.lines = Q.filter(q => !q.off); Ground.repairs = {}; for (const q of Q) if (q.off) Ground.repairs[q.off] = (Ground.repairs[q.off] || 0) + 1;
      yield; const paintLine = (q, i) => {
        const o = L[i - 1], n = L[i + 1], o0 = !q.bar && o && o.k === q.k && eq(o.b, q.a) && Math.abs(o.t[0] * q.t[0] + o.t[1] * q.t[1]) > .9, o1 = !q.bar && n && n.k === q.k && eq(n.a, q.b) && Math.abs(n.t[0] * q.t[0] + n.t[1] * q.t[1]) > .9, h = hash(q.m[0] * 3, q.m[1] * 3);
        if (q.bar) { const c = q.m, e = 2.1; q.a = [c[0] - q.t[0] * e, c[1] - q.t[1] * e]; q.b = [c[0] + q.t[0] * e, c[1] + q.t[1] * e]; } if (q.bar) { const w = track(...q.m); return mark(1, q.a, q.b, q.w, .22 + .34 * w + .12 * h, 0, 0, 'crossings', .020, w); } if (q.k > 2) return mark(q.k, q.a, q.b, q.w, q.k === 4 ? .46 : .34, o0, o1, 'colour lanes'); mark(q.k, q.a, q.b, q.w, .30 + .16 * hash(q.m[0] / 40, q.m[1] / 40) + (q.l < 3 ? .1 : 0), o0, o1, 'lines');
      }; for (let i = 0; i < L.length; i++) { paintLine(L[i], i); if (!(i & 15)) yield; }
      // King St toward the Embarcadero has traffic but no lines in the data: draw them from its two lanes
      const K = lanes.filter(l => l.st === 'King' && l.dir === '+x'); if (K.length > 1) { const A = [], B = []; for (const [l, o] of [[K[0], A], [K[1], B]]) walkLine(l.P, 1, (x, z, t) => { if (x > 296 && x < 474) o.push([x, z, t]); }); let s = 0; A.forEach((p, i) => { let b = null, m = 5; for (const q of B) { const e = near(p, q); if (e < m) { m = e; b = q; } } if (!b || i + 1 >= A.length) return; const t = p[2], c = [(p[0] + b[0]) / 2, (p[1] + b[1]) / 2]; s++; if (s % 9 === 0 && m > 2) mark(1, c, [c[0] + t[0] * 2.7, c[1] + t[1] * 2.7], .11, .4, 0, 0, 'lines'); }); }
    }
    const spread = (L, st, f) => { for (let i = 0; i + 3 < L.length; i += 2) { const n = Math.max(1, Math.ceil((L[i + 2] - L[i]) / st)); for (let q = 0; q < n; q++) { const at = t => [L[i] + (L[i + 2] - L[i]) * t, L[i + 1] + (L[i + 3] - L[i + 1]) * t]; f(at(q / n), at((q + 1) / n), i + q > 0, q < n - 1 || i + 5 < L.length); } } };
    const surveyed = []; for (const k in SURVEY) {
      const V = SURVEY[k], at = V.at, st = V.path ? 9 : 24, ok = (a, b) => isRoad((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), line = (c, L, w, wr, off = 0) => spread(L, st, (p, q, o0, o1) => { const a = at(p[0], p[1] + off), b = at(q[0], q[1] + off); if (!ok(a, b)) return; mark(c, a, b, w, wr, o0, o1, 'lines'); const g = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], painted = (s, o) => [...V.R || [], ...V.G || [], ...(V.T || []).map(t => [t[1], t[2], t[5], t[6]])].some(q => s > q[0] - 1 && s < q[1] + 1 && o > q[2] - .5 && o < q[3] + .5), old = c === 1 && worn(...g) > .45 && hash(L[0] * 3, L[1] * 7) < .6 ? (hash(L[1] * 5, L[0]) < .5 ? -.34 : .34) : 0; if (old && !painted((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + off + old)) { const e = at(p[0], p[1] + off + old), f = at(q[0], q[1] + off + old); if (ok(e, f)) mark(1, e, f, w, .80, o0, o1, 'ghost lines'); } }), /* a line that was painted anew a foot away leaves its ghost */ dash = (c, L, w, len, step, off = 0) => { for (let i = 1; i + 3 < L.length; i += 2) for (let s = L[i] + 1; s + len < L[i + 2]; s += step) { const o = t => L[i + 1] + (L[i + 3] - L[i + 1]) * (t - L[i]) / (L[i + 2] - L[i]) + off, a = at(s, o(s)), b = at(s + len, o(s + len)); if (ok(a, b)) mark(c, a, b, w, .32 + .2 * hash(s * 7, L[i]), 0, 0, 'lines'); } };
      for (const l of V.L) { const y = l[0], P = l.slice(1); if (y === 'd') dash(1, l, .12, 2.9, 9.8); else if (y === 'o') dash(1, l, .14, .75, 4.6); else if (y === 'e') dash(2, l, .1, .9, 2.7); else if (y === 'w') line(1, P, .13, .30 + .12 * hash(P[0], P[1] * 10)); else if (y === 'B') line(1, P, .3, .3); else if (y === 'y') { line(2, P, .1, .30, -.12); line(2, P, .1, .30, .12); } else { const g = y === 'Y' ? 1 : -1; line(2, P, .1, .32, -.12 * g); dash(2, l, .1, 2.4, 6.2, .12 * g); } }
      const lift = (x, z) => UP - Ground.dip(x, z) + .018, onWalk = (a, b) => k === '2nd' && [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].every(p => surf(p[0], p[1]) === 1), area2 = (c, s0, s1, o0, o1, wr = .42) => { for (let s = s0; s < s1 - .01; s += 24) { const e = Math.min(s1, s + 24), a = at(s, (o0 + o1) / 2), b = at(e, (o0 + o1) / 2); if (ok(a, b)) mark(c, a, b, o1 - o0, wr, s > s0, e < s1, 'colour lanes'); else if (onWalk(a, b)) mark(c, a, b, o1 - o0, wr, s > s0, e < s1, 'colour lanes', lift); } };
      for (const g of V.G || []) area2(3, ...g); for (const g of V.R || []) area2(4, ...g, .40); for (const [c, s0, s1, step, len, o0, o1] of V.T || []) for (let s = s0; s < s1; s += step) area2(c === 'g' ? 3 : 4, s, s + len, o0, o1, .40); for (const [w, ...P] of V.Gp || []) spread(P, 9, (p, q, o0, o1) => { const a = at(...p), b = at(...q); if (ok(a, b)) mark(3, a, b, w, .36, o0, o1, 'colour lanes'); });
      for (const t of V.tri || []) shape(4, [at(t[0], t[1]), at(t[2], t[3]), at(t[4], t[5])], .40);
      for (const [s, o0, o1] of V.M || []) { const a = at(s, o0), b = at(s, o1); if (ok(a, b)) mark(1, a, b, .32, .42, 0, 0, 'stop bars'); surveyed.push([s, (o0 + o1) / 2]); }
      for (const [s0, s1, o0, o1] of V.X || []) { const n = Math.round((o1 - o0) / 1.35); for (let i = 0; i < n; i++) { const o = o0 + (i + .5) * (o1 - o0) / n, a = at(s0 + .3, o), b = at(s1 - .3, o); if (ok(a, b)) mark(1, a, b, .62, .24 + .45 * track(...at((s0 + s1) / 2, o)), 0, 0, 'crossings'); } for (const s of [s0, s1]) { const a = at(s, o0), b = at(s, o1); if (ok(a, b)) mark(1, a, b, .3, .3, 0, 0, 'crossings'); } }
      for (const [s0, s1, o0, o1] of V.H || []) { for (const o of [o0, o1]) line(2, [s0, o, s1, o], .15, .3); for (let s = s0 + .4; s + 3 < s1; s += 4.2) mark(2, at(s, o0), at(s + (o1 - o0), o1), .2, .34, 0, 0, 'lines'); } for (const [s0, s1, o0, o1] of V.hatch || []) { for (let s = s0; s + 3 < s1; s += 3) mark(1, at(s, o0), at(s + (o1 - o0) * .8, o1), .25, .34, 0, 0, 'lines'); line(1, [s0, o1, s1, o1], .12, .3); }
      for (const [s0, s1, o0, o1] of V.P || []) for (let s = s0; s < s1 - .01; s += 24) { const e = Math.min(s1, s + 24), P = [at(s, o0), at(e, o0), at(e, o1), at(s, o1)]; lay('walk', P, .0015, (x, z) => { const r = V.inv(x, z); return [(o1 < 0 ? o1 - r[1] : r[1] - o0) - 1.5, r[0], 0, 0]; } /* metres from the edge of the asphalt, less 1.5 */, CEMENT(.228 + .030 * hash(s0, o0 * 10)) /* .19 to .22 with its grime, as measured (data/out_real_ground.md); at .30 it was as pale as the pavement and read as one */, 19, 'concrete lanes', .002); }
      if (V.med) { const E = (L, s) => { let i = 0; while (i < L.length - 2 && L[i + 1][0] < s) i++; return L[i][1] + (L[i + 1][1] - L[i][1]) * (s - L[i][0]) / (L[i + 1][0] - L[i][0]); }; for (let s = 10; s < 930; s += 8) { if ([[230, 247], [559, 577], [821, 837]].some(j => s + 8 > j[0] && s < j[1])) continue; const a = [E(V.med[0], s), E(V.med[1], s)], b = [E(V.med[0], s + 8), E(V.med[1], s + 8)]; lay('walk', [at(s, a[0]), at(s + 8, b[0]), at(s + 8, b[1]), at(s, a[1])], .0015, (x, z) => { const r = V.inv(x, z); return [r[1], r[0], 0, 0]; }, SETT, 26, 'median setts'); } }
    }
    for (const g of GUIDES) { const n = g.length / 2, P = i => { i = clamp(i, 0, n - 1); return [g[i * 2] + SHIFT[0], g[i * 2 + 1] + SHIFT[1]]; }, L = []; for (let i = 0; i + 1 < n; i++) for (let q = 0; q < 8; q++) { const t = q / 8, [a, b, c, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; L.push([0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t * t * t))); } L.push(P(n - 1)); walkLine(L, 1.75, (x, z, t) => { const a = [x, z], b = [x + t[0] * .62, z + t[1] * .62]; if (isRoad(...a) && isRoad(...b)) mark(1, a, b, .13, .40, 0, 0, 'lines'); }); }
    // limit lines: 0.3 m wide, 1.2 m short of the crossing, on every lane that is about to enter a signalled junction
    yield; { const done = [], xg = new Grid(6); for (const q of d.x || []) { const e = q.map(C); xg.add(...e, e); } for (const L of lanes) { let hit = null; walkLine(L.P, .25, (x, z, t) => { if (!inPlay(x, z) || (hit && span(hit[0] - x, hit[1] - z) < 14)) return; for (const e of xg.at(x, z)) { if (segD(x, z, e) > .15) continue; const a = [e[0], e[1]], b = [e[2], e[3]], l = span(b[0] - a[0], b[1] - a[1]); if (Math.abs((b[0] - a[0]) * t[0] + (b[1] - a[1]) * t[1]) > .5 * l) continue; hit = [x, z]; const s = d.sig.find(s => { const u = s[0] - x, w = s[1] - z, e = u * t[0] + w * t[1]; return e > 3 && e < 32 && Math.abs(u * -t[1] + w * t[0]) < 24; }); if (!s) return; if (['3rd', '2nd', 'Brannan', 'Townsend', 'Bryant', 'King', 'Embarcadero'].some(k => { const V = SURVEY[k], q = V.inv(x - t[0] * 4, z - t[1] * 4); return (V.M || []).some(m => Math.abs(m[0] - q[0]) < 7 && q[1] > m[1] - 1 && q[1] < m[2] + 1); })) { done.push([x - t[0] * 3, z - t[1] * 3]); return; } const p = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], c = [x - t[0] * 3.05, z - t[1] * 3.05]; if (!isRoad(...c) || done.some(q => span(q[0] - c[0], q[1] - c[1]) < 1.4)) return; done.push(c);
        // across every lane on this side: step outward line by line while the strips are wide enough to drive in, and stop at a yellow line
        const b0 = [c[0] - t[0] * 4, c[1] - t[1] * 4], side = [1, -1].map(g => { const r = [-t[1] * g, t[0] * g], O = []; for (const q of Ground.lines) { if (q.bar || q.k > 2 || q.l < 2 || Math.abs(q.m[0] - b0[0]) + Math.abs(q.m[1] - b0[1]) > 26 || Math.abs(q.t[0] * t[0] + q.t[1] * t[1]) < .97) continue; const e = q.t[0] * t[0] + q.t[1] * t[1], s = ((b0[0] - q.a[0]) * t[0] + (b0[1] - q.a[1]) * t[1]) / e; if (s < -.5 || s > q.l + .5) continue; const o = (q.a[0] + q.t[0] * s - b0[0]) * r[0] + (q.a[1] + q.t[1] * s - b0[1]) * r[1]; if (o > .6 && o < 16) O.push([o, q.k]); }
          let k = 0; while (k < 16 && isRoad(c[0] + r[0] * k, c[1] + r[1] * k)) k += .2; O.push([k - .3, 3]); O.sort((u, w) => u[0] - w[0]); let e = 1.62, from = -1.6; for (const [o, k2] of O) { if (o > k + .1) break; if (o - from < 2.55 || o - from > 5.2) { if (k2 === 3 || o - from > 5.2) break; if (o - from < .4) { from = o; continue; } break; } e = o; from = o; if (k2 > 1) break; } return e - .1; }), q = v => [c[0] - t[1] * v, c[1] + t[0] * v];
        for (let v = -side[1]; v < side[0]; v += 3.4) done.push(q(v)); mark(1, q(-side[1]), q(side[0]), .3, .5, 0, 0, 'stop bars'); return; } }); }
      Ground.stops = done; // and at stop signs in the alleys: across the right-hand half
      d.signs.forEach(([k, X, Z, yaw]) => { if (d.sgn[k] !== 'stop') return; const x = C(X), z = C(Z), t = [-Math.sin(yaw), -Math.cos(yaw)], best = [[-t[1], t[0]], [t[1], -t[0]]].map(p => { let a = 0; while (a < 4 && !isRoad(x + p[0] * a, z + p[1] * a)) a += .25; let b = a; while (b < 16 && isRoad(x + p[0] * b, z + p[1] * b)) b += .25; return [b - a, a, p]; }).filter(q => q[0] > 2.5 && q[0] < 13).sort((a, b) => a[1] - b[1])[0]; if (!best) return; const [w, a, p] = best, e = a + Math.min(w, w > 7 ? w / 2 : w) - .35, q = v => [x + p[0] * v, z + p[1] * v]; mark(1, q(a + .65), q(e), .3, .45, 0, 0, 'stop bars'); }); }

    // arrows, bicycles, words
    const poly = (F, k, L, wear, up) => { for (const q of L) shape(k, q.map(p => F(p[0], p[1])), wear, up); };
    // the shaft bends round into the head in one sweep, as in the city's own stencil
    const BEND = [[0, 1.25, 0], [0, .16, 0], [.03, -.10, .3], [.11, -.33, .7], [.23, -.49, 1.1], [.40, -.56, 1.5708]].map(([x, y, a]) => [[x - Math.cos(a) * .08, y - Math.sin(a) * .09], [x + Math.cos(a) * .08, y + Math.sin(a) * .09]]), ARROW = s => [...BEND.slice(1).map((q, i) => [BEND[i][0], BEND[i][1], q[1], q[0]]), [[.38, -.06], [.96, -.56], [.38, -1.06]]].map(q => q.map(p => [s * p[0], p[1]])), AHEAD = [[[-.06, 1.1], [.06, 1.1], [.06, -.1], [-.06, -.1]], [[-.26, -.1], [.26, -.1], [0, -.95]]];
    const near2 = (x, z) => .32 + .16 * track(x, z);
    const covered = (x, z) => Object.values(SURVEY).some(V => { const [s, o] = V.inv(x, z); return V.cover.some(c => s > c[0] && s < c[1] && o > c[2] && o < c[3]) || between(V, s, o); });
    yield; for (const [k, X, Z, yaw] of d.arr) { const x = C(X), z = C(Z); if (isRoad(x, z) && !covered(x, z)) poly(place(x, z, yaw), 1, ARROW(k ? 1 : -1), near2(x, z)); }
    const bar = (x1, y1, x2, y2, w) => { const l = span(x2 - x1, y2 - y1), a = -(y2 - y1) / l * w / 2, b = (x2 - x1) / l * w / 2; return [[x1 + a, y1 + b], [x2 + a, y2 + b], [x2 - a, y2 - b], [x1 - a, y1 - b]]; }, wheel = (x, y, r) => Array.from({ length: 8 }, (_, i) => { const a = i * .7854, b = a + .7854, q = r - .055; return [[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(b) * r, y + Math.sin(b) * r], [x + Math.cos(b) * q, y + Math.sin(b) * q], [x + Math.cos(a) * q, y + Math.sin(a) * q]]; });
    const BIKE = [...wheel(-.33, .35, .26), ...wheel(.33, .35, .26), bar(-.33, .35, -.12, -.12, .055), bar(-.12, -.12, .22, -.12, .055), bar(-.12, -.12, .02, .35, .055), bar(-.33, .35, .02, .35, .055), bar(.02, .35, .22, -.12, .055), bar(.33, .35, .17, -.28, .055), bar(-.24, -.17, -.02, -.17, .07), bar(.17, -.28, .32, -.30, .06)], CHEV = [0, .42].flatMap(o => [bar(-.42, -.62 - o, 0, -.98 - o, .13), bar(.42, -.62 - o, 0, -.98 - o, .13)]);
    const facing = (V, s, f) => { const t = V.dir(s), g = f === '+' ? 1 : -1; return Math.atan2(-t[0] * g, -t[1] * g); };
    yield; for (const k in SURVEY) { const V = SURVEY[k]; for (const [a, s, o, f] of V.A || []) { const y = facing(V, s, f), w = a === 'S' ? .95 : 1.15, fits = v => { const p = V.at(s, o + v); return isRoad(...p) && [[-w, 0], [w, 0], [-w, -1], [w, -1], [0, 1.6]].every(q => isRoad(...place(p[0], p[1], y)(...q))); }, mv = [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2].find(fits); if (mv === undefined) continue; const [x, z] = V.at(s, o + mv), F = place(x, z, y); if (a === 'S') { const h = [[-.95, 1.7], [.95, 1.7], [.95, -2], [-.95, -2]]; poly(F, 3, [h], .3); poly(F, 1, BIKE.concat(CHEV), .3, .024); } else poly(F, 1, a === 'a' ? AHEAD.map(q => q.map(p => [p[0] * 1.35, p[1] * 1.3])) : ARROW(a === 'r' ? 1 : -1).map(q => q.map(p => [p[0] * 1.25, p[1] * 1.35])), near2(x, z)); } for (const [s, o, f] of V.bike || []) { const [x, z] = V.at(s, o); if (!isRoad(x, z)) continue; const F = place(x, z, facing(V, s, f)); poly(F, 1, BIKE, .30, .024); poly((a, b) => F(a, b - 1.9), 1, AHEAD, .30, .024); } }
    yield; { // block letters, 2.4 m long so that a driver reads them as normal
      const v = (x, a = 0, b = 1) => [[x, a], [x + .24, a], [x + .24, b], [x, b]], h = (y, a = 0, b = 1) => [[a, y], [b, y], [b, y + .1], [a, y + .1]], GL = { B: [v(0), h(0, .24, .9), h(.45, .24, .9), h(.9, .24, .9), v(.76, .05, .48), v(.76, .52, .95)], U: [v(0), v(.76), h(.9, .24, .76)], S: [h(0), h(.45), h(.9), v(0, .1, .45), v(.76, .55, .9)], T: [h(0), v(.38, .1, 1)], A: [v(0, .06), v(.76, .06), h(0, .1, .9), h(.5, .24, .76)], X: [[[0, 0], [.26, 0], [1, 1], [.74, 1]], [[1, 0], [.74, 0], [0, 1], [.26, 1]]], I: [v(.38)], O: [v(0), v(.76), h(0, .24, .76), h(.9, .24, .76)], N: [v(0), v(.76), [[.24, 0], [.24, .28], [.76, 1], [.76, .72]]], L: [v(0), h(.9, .24, 1)], C: [v(0), h(0, .24, 1), h(.9, .24, 1)], E: [v(0), h(0, .24, 1), h(.45, .24, .85), h(.9, .24, 1)], K: [v(0), [[.24, .42], [.24, .6], [1, .08], [.8, 0], [.72, 0]], [[.34, .46], [.55, .38], [1, 1], [.74, 1]]], P: [v(0), h(0, .24, .9), h(.45, .24, .9), v(.76, .05, .5)], R: [v(0), h(0, .24, .9), h(.45, .24, .9), v(.76, .05, .5), [[.4, .55], [.62, .55], [1, 1], [.74, 1]]], Y: [v(.38, .45, 1), [[0, 0], [.26, 0], [.62, .5], [.38, .5]], [[1, 0], [.74, 0], [.38, .5], [.62, .5]]] };
      const word = (s, x, z, yaw) => { const F = place(x, z, yaw), w = s.length > 4 ? .42 : s.length > 3 ? .52 : .66, g = .15, W = s.length * (w + g) - g; [...s].forEach((c, i) => poly((a, b) => F(-W / 2 + i * (w + g) + a * w, (b - 1) * 2.4), 1, GL[c], .26 + .16 * hash(x + i, z), .024)); };
for (const k in SURVEY) { const V = SURVEY[k]; for (const [t, s, o, f] of V.K || []) { const [x, z] = V.at(s, o); if (isRoad(x, z)) word(t, x, z, facing(V, s, f)); } }
    }
    // parking stall ticks at metered kerbs
    yield; for (const [X, Z, c] of d.pr.meter || []) { const x = C(X), z = C(Z); if (c === 5 || !inPlay(x, z)) continue; const r = nearRun(x, z, 2); if (!r) continue; const v = r.v(x, z), a = [x - r.n[0] * (v + 2.05), z - r.n[1] * (v + 2.05)]; if (!isRoad(...a) || !isRoad(x - r.n[0] * (v + 3), z - r.n[1] * (v + 3))) continue; mark(1, [a[0] - r.t[0] * .3, a[1] - r.t[1] * .3], [a[0] + r.t[0] * .3, a[1] + r.t[1] * .3], .1, .5, 0, 0, 'stalls'); mark(1, [a[0] + r.n[0] * .07, a[1] + r.n[1] * .07], [a[0] + r.n[0] * .6, a[1] + r.n[1] * .6], .1, .5, 0, 0, 'stalls'); }

    // ---------- concrete in the road: bus pads, track slabs; iron: manholes, valve covers, drain grates, sidewalk vaults
    const strip = (mat, a, b, w0, w1, up, col, kind, part, s0 = 0) => { const l = span(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], p = [-t[1], t[0]], P = [[0, w0], [l, w0], [l, w1], [0, w1]].map(([s, u]) => [a[0] + t[0] * s + p[0] * u, a[1] + t[1] * s + p[1] * u]); lay(mat, P, up, (x, z) => [(x - a[0]) * p[0] + (z - a[1]) * p[1], (x - a[0]) * t[0] + (z - a[1]) * t[1] + s0, w1 - w0, l], col, kind, part); };
    yield; for (const [X, Z] of d.pr.stop || []) { const x = C(X), z = C(Z), r = nearRun(x, z, 6); if (!r || r.src) continue; const u = r.u(x, z), at = (s, v) => [r.a[0] + r.t[0] * s - r.n[0] * v, r.a[1] + r.t[1] * s - r.n[1] * v], a = clamp(u - 9, 2, r.l - 4), b = clamp(u + 9, 4, r.l - 2); if (b - a < 8 || !isRoad(...at((a + b) / 2, 2)) || !isRoad(...at(a, 3)) || !isRoad(...at(b, 3))) continue; strip('walk', at(a, .61), at(b, .61), -3.05, 0, .003, CEMENT(.29), 19, 'bus pads'); }
    const disc = (x, z, r, up, kind, col, n = 14) => { const P = Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r]); Road.add('iron', P); fill('walk', P, up, (a, b) => [(a - x) / r, (b - z) / r, r, hash(x, z) * 6], col, kind, 'iron'); }, IRON = [.142, .120, .110].map(code) /* brown grey, half as light as the concrete round it (photo) */;
    const holes = [], hole = (x, z, r = .34) => { if (!isRoad(x, z) || holes.some(h => span(h[0] - x, h[1] - z) < 2)) return; holes.push([x, z, r]); disc(x, z, r, .006, 21, tint(IRON, .9 + .25 * hash(x, z)), r > .2 ? 16 : 8); };
    Ground.lids = holes; // for clutter.js, which lets a few of them steam and forgets the list
    if (mine) { for (const [k, a, b] of SX) for (let z = -276; z < 300; z += 46) hole((a + b) / 2 + (hash(k, z) - .5) * 5, z + 14 * hash(z, k)); for (const [k, a, b] of SZ) for (let x = -330; x < 290; x += 48) hole(x + 15 * hash(x, k), (a + b) / 2 + (hash(k, x) - .5) * 5); }
    yield; for (const [k, a] of [...d.sig]) for (let i = mine ? 0 : 2; i < 7; i++) hole(k + (hash(k * 3 + i, a) - .5) * 20, a + (hash(a * 3 + i, k) - .5) * 18, i < 2 ? .34 : i < 5 ? .11 : .16);
    if (mine) for (const l of lanes) if (/King|Bryant|Brannan|Townsend/.test(l.st)) { let n = 0; walkLine(l.P, 57, (x, z) => { if (x > 300 && n++ % 2) hole(x + 1.1, z + .8); }); }
    yield; Ground.drains = []; for (let i = 0; i < DRAINS.length; i += 2) { // cast grates in the gutter
      const x = DRAINS[i] / 10, z = DRAINS[i + 1] / 10, g = nearSeg(x, z, 3); if (!g || g.R.src) continue; const l = span(g.b[0] - g.a[0], g.b[1] - g.a[1]), t = [(g.b[0] - g.a[0]) / l, (g.b[1] - g.a[1]) / l], n = [-t[1], t[0]], u0 = clamp((x - g.a[0]) * t[0] + (z - g.a[1]) * t[1], 0, l), at = (s, v) => [g.a[0] + t[0] * s + n[0] * v, g.a[1] + t[1] * s + n[1] * v];
      if (l < 1.2) continue; const s = [0, .8, -.8, 1.6, -1.6, 2.4, -2.4].map(v => u0 + v).find(s => s > .55 && s < l - .55 && isRoad(...at(s, -.9)) && !wet(...at(s, -.3)) && [-.6, 0, .6].every(e => !Ground.dip(...at(s + e, .03)))); if (s === undefined) continue; const p = at(s, -.35); if (steep(p[0], p[1]) || Ground.drains.some(q => span(q[0] - p[0], q[1] - p[1]) < 1.4)) continue;
      if (mine) strip('walk', at(s - .48, 0), at(s + .48, 0), -.55, -.1, .007, tint(IRON, .8), 22, 'iron'); Ground.drains.push([...p, { t, n }]);
    }
    yield; for (const r of runs) { // sidewalk vault lids and utility boxes behind the kerb
      const c = [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2]; if (r.src || r.l < 24 || !inPlay(...c)) continue; const at = (s, v) => [r.a[0] + r.t[0] * s + r.n[0] * v, r.a[1] + r.t[1] * s + r.n[1] * v]; let p;
      for (let q = 7 + 6 * hash(c[0], c[1]); q < r.l - 7; q += 13 + 16 * hash(q * 3, c[0])) { p = at(q, .85); if (surf(...p) !== 1 || surf(...at(q, 1.8)) !== 1 || ramps.some(m => span(m.x - p[0], m.z - p[1]) < 3)) continue; const big = hash(q, c[1]) > .72, w = big ? .5 : .22, h = big ? .75 : .3; const k = at(q - h, .62), e = at(q + h, .62); strip('walk', k, e, 0, 2 * w, UP + .004, big ? [128, 127, 122] : [150, 147, 139], 23, 'iron'); }
    }
    // the last four rows lie over the sewer works on Bryant and Federal (excavation permit until 25 December 2026, see art.js)
    const PLATES = [[-88, -251.6, 3], [-40, -251.6, 3], [470, -188.4, 2], [512, -188.4, 2]].flatMap(([x, z, n]) => Array.from({ length: n }, (_, i) => [x + i * 2.73 + 1.35, z + (i & 1) * .14, 2.71, 1.8]));
    for (const [x, z, w, l] of [...PLATES, [279.5, 36, 1.9, 3.1], [-5.5, -118, 1.6, 2.6], [82, -58.5, 2.6, 1.7]]) strip('walk', [x, z - l / 2], [x, z + l / 2], 0, w, .016, [120, 118, 114], 36, 'steel plates');
    // granite setts round the trees on 2nd St between Harrison and Brannan (SF Public Works)
    yield; for (const [X, Z] of d.trees) { const x = C(X), z = C(Z); if (Math.abs(x - 276) > 15 || z > -66 || z < -300 || surf(x, z) !== 1) continue; const e = .95; lay('walk', [[x - e, z - e], [x - e, z + e], [x + e, z + e], [x + e, z - e]], UP + .004, (a, b) => [a - x, b - z, 0, 0], [122, 120, 117], 26, 'tree wells'); }
    // the Embarcadero Ribbon: white concrete 1.52 m wide with a 0.2 m strip of glass block, from Townsend St north
    yield; { const R = [[618, 113], [634, 99], [731, 14.5], [760.8, -14.3], [812.8, -59], [841.7, -82.2], [854.7, -95.2], [885, -121], [907.5, -141.4], [952, -184.8], [984, -209], [1007, -229.5]].map(p => [p[0] + SHIFT[0], p[1] + SHIFT[1]]); let last = null, s = 0; walkLine(R, 4, (x, z) => { const p = [x, z], ok = surf(x, z) === 1 && last && surf(...last) === 1 && surf((x + last[0]) / 2 + 1, (z + last[1]) / 2 + 1) === 1 && surf((x + last[0]) / 2 - 1, (z + last[1]) / 2 - 1) === 1; if (ok) strip('walk', last, p, -.76, .76, UP + .004, [172, 168, 158], 17, 'ribbon', s); s += 4; last = p; }); }

    // ---------- surveyed surfaces (d.site.ground), laid over the generic sidewalk or road, with their parking stalls and edges
    const site = d.site || {}, SG = site.ground || {}, LOOK = { // material, colour, kind, lift
      /* concrete is the ground the others were surveyed on: they lie 9 mm above it, or both would show in shards */ concrete: ['walk', CEMENT(.33), 10, .013], driveway: ['walk', CEMENT(.29), 33, .022], stone: ['walk', GREY(.26), 29, .022], brick: ['walk', [140, 90, 76], 28, .022], asphalt: ['road', tint(ASPH, 1.02), 120, .022], parking: ['road', tint(ASPH, .97), 136, .022], deck: ['walk', [150, 128, 102], 16, .024], gravel: ['walk', [186, 160, 122], 30, .022], dirt: ['grass', [128, 106, 80], 1, .022], planting: ['grass', [98, 66, 50], 1, .030], hedge: ['grass', [70, 58, 44], 1, .030], lawn: ['grass', [104, 120, 74], 0, .030], play: ['walk', [176, 122, 78], 14, .022], court: ['walk', [92, 122, 104], 31, .022], track: ['walk', [1.05, 1, .92].map(k => code(.165 * k)), 32, .012], bed: GREY(.128) /* on 4th and through the junctions the tracks lie in asphalt and dark concrete */ };
    // South Park has its own tones: cast concrete with dark joints, tan decomposed granite, dark mulch, green artificial turf (Landezine photos 3, 19, 22). SOURCED
    const PARK = { concrete: ['walk', [116, 112, 105], 31, .013], gravel: ['walk', [192, 157, 108], 30, .015], planting: ['grass', [74, 58, 45], 1, .012], play: ['grass', [68, 104, 40], 0, .016] }, inOval = (x, z) => x > 56.6 && x < 216.2 && z > -170.6 && z < -148;
    const rise = P => { let n = 0; for (const p of [...P, mid(P), ...P.map((p, i) => { const q = P[(i + 1) % P.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; })]) n += surf(p[0], p[1]) ? 1 : 0; return n / (P.length * 2 + 1); };
    // what was surveyed from the air crosses the kerbs here and there: it is cut along the kerb itself, and every piece lies on the pavement or on the road. (Halving the triangles until they
    // fitted left torn edges along whole blocks)
    const within = (a, b, P) => { let u = 0, v = 1; const sg = area(P) > 0 ? 1 : -1; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], ex = (q[0] - p[0]) * sg, ez = (q[1] - p[1]) * sg, fa = (a[1] - p[1]) * ex - (a[0] - p[0]) * ez, fb = (b[1] - p[1]) * ex - (b[0] - p[0]) * ez; if (fa > 0 && fb > 0) return 0; if (fa > 0) u = Math.max(u, fa / (fa - fb)); else if (fb > 0) v = Math.min(v, fa / (fa - fb)); } return (v - u) * span(b[0] - a[0], b[1] - a[1]); }; // how much of the line a-b lies inside
    const kerbed = (x, z) => { const g = nearSeg(x, z, 1.2); if (!g) return surf(x, z) !== 0 || z < -299.7 && z > -304 && x > 540 && x < 760 /* City.surf ends at -300 and says road beyond, but the kerb of the viaduct's roadway lies at -304: half of the soil between was missing, in saw teeth */; const ex = g.b[0] - g.a[0], ez = g.b[1] - g.a[1], l = ex * ex + ez * ez, t = ((x - g.a[0]) * ex + (z - g.a[1]) * ez) / l, c = clamp(t, 0, 1), dx = x - g.a[0] - ex * c, dz = z - g.a[1] - ez * c, d = span(dx, dz); if (t >= 0 && t <= 1) return dx * -ez + dz * ex > 0; return d > .02 ? surf(x + dx / d * (.75 - Math.min(d, .7)), z + dz / d * (.75 - Math.min(d, .7))) !== 0 : surf(x, z) !== 0; }; // the pavement lies on the right-hand side of every kerb line
    const settle = P => f => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      const near = new Set(); for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++) for (let j = Math.floor(z0 / 8); j <= Math.floor(z1 / 8); j++) for (const g of segG.at(i * 8 + 4, j * 8 + 4)) if (Math.max(g.a[0], g.b[0]) > x0 && Math.min(g.a[0], g.b[0]) < x1 && Math.max(g.a[1], g.b[1]) > z0 && Math.min(g.a[1], g.b[1]) < z1) near.add(g);
      let L = [P]; for (const g of near) { const l = span(g.b[0] - g.a[0], g.b[1] - g.a[1]), a = (g.b[1] - g.a[1]) / l, b = -(g.b[0] - g.a[0]) / l, c = -(a * g.a[0] + b * g.a[1]), o = []; for (const q of L) if (within(g.a, g.b, q) > .03) for (const h of cut(q, a, b, c)) { if (h && Math.abs(area(h)) > 2e-3) o.push(h); } else o.push(q); L = o; }
      for (const q of L) { const m = mid(q); f(q, kerbed(m[0], m[1]) ? UP : 0); }
    };
    // unit pavers: dusty rose-grey in the Bayside Village drive, beige-grey on the pavements around it, red brick elsewhere; granite setts in the Embarcadero strips
    const pave = (t, K, x, z) => { if (t !== 'brick' && t !== 'stone') return [K[1], K[2]]; const [s, o] = SURVEY.Embarcadero.inv(x, z); if (x > 290 && s > 0 && s < 960 && o > -8 && o < 34) return [SETT, 26]; if (x > 555 && x < 770 && z > -262 && z < -30) return x > 642 && z > -235 && z < -92 && t === 'brick' ? [[158, 140, 137], 34] : [[176, 167, 154], 34]; return t === 'brick' ? [[150, 98, 84], 28] : [K[1], K[2]]; };
    const exit = (() => { // its bands, 3 m a piece, and the hole they need in the soil: soil is drawn before asphalt of the same height, so it cannot lie under it
      const at = frameOf(EXIT), P = EXIT.path; let L = 0; for (let i = 1; i < P.length; i++) L += span(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const n = Math.round(L / 3), S = Array.from({ length: n + 1 }, (_, i) => L * i / n), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wide = s => .72 + .28 * smooth(0, 8, s) - .22 * smooth(L - 14, L, s), band = (mat, s, e, lo, hi, up, map, col, kind, part, tol) => { const Q = cut([at(s, lo(s)), at(e, lo(e)), at(e, hi(e)), at(s, hi(s))], 0, 1, 304)[1]; if (Q) lay(mat, Q, up, map, col, kind, part, tol); } /* there the viaduct's own roadway takes over */;
      const hole = S.slice(1).map((e, i) => { const s = S[i], Q = [at(s, -4.1 * wide(s)), at(e, -4.1 * wide(e)), at(e, 4.6 * wide(e)), at(s, 4.6 * wide(s))]; return { Q: area(Q) < 0 ? Q.reverse() : Q, x0: Math.min(...Q.map(p => p[0])), x1: Math.max(...Q.map(p => p[0])), z0: Math.min(...Q.map(p => p[1])), z1: Math.max(...Q.map(p => p[1])) }; });
      const spare = P => { if (mid(P)[0] < 520 || mid(P)[0] > 640 || mid(P)[1] > -255) return [P]; let L = [P]; for (const h of hole) { const out = []; for (let q of L) { if (q.every(p => p[0] <= h.x0) || q.every(p => p[0] >= h.x1) || q.every(p => p[1] <= h.z0) || q.every(p => p[1] >= h.z1)) { out.push(q); continue; } const whole = q, bits = []; for (let i = 0; i < 4 && q; i++) { const a = h.Q[i], b = h.Q[(i + 1) % 4], c = cut(q, a[1] - b[1], b[0] - a[0], (b[1] - a[1]) * a[0] - (b[0] - a[0]) * a[1]); if (c[1]) bits.push(c[1]); q = c[0]; } out.push(...(q ? bits : [whole])); } L = out; } return L; };
      return { at, L, n, S, wide, band, spare };
    })();
    yield; for (const t in SG) { const K = LOOK[t]; if (t === 'pool' || !K || !SG[t]) continue; yield* eachTriY(SG[t], P0 => { for (const P of t === 'dirt' || t === 'planting' ? exit.spare(P0) : [P0]) { const c = mid(P); if (!inPlay(c[0], c[1], 45) || (SG[t] !== SG.track && roofed(c[0], c[1]) && hidden(P))) continue; (t === 'track' && c[0] < -262 && c[0] > -292 ? f => f(P, 0) /* 4th St: level with the road all over, the median lies on top and gives the edge */ : settle(P))((Q, up) => { const m = mid(Q), r = nearRun(m[0], m[1], 14) || world; if (!up && t !== 'track' && t !== 'asphalt' && t !== 'parking' && (t !== 'driveway' || nearSeg(m[0], m[1], 5))) return; /* paving that sticks out over the kerb */ if (!up && (t === 'asphalt' || t === 'parking') && inPlay(m[0], m[1], 4)) return; if (t === 'track' && Math.abs(m[0] - 277) < 14 && m[1] < 236) return; // the green cycle track on 2nd St is painted from the lane survey
         const O = PARK[t]; if (O && inOval(m[0], m[1])) return lay(O[0], Q, UP + O[3], O[0] === 'walk' ? own : none, O[1], O[2], 'site ' + t, .006);
         if (up && (t === 'asphalt' || t === 'parking') && m[0] > 480) { const [s, o] = embAt(m[0], m[1]); if (o > -12 && o < 16 && s < 1080) return; if (o > 15 && o < 25 && s < 1080) return top(Q, 12, PROM, 'site concrete', 3, K[3]); } // the median and the edge of the promenade carry no asphalt: what the survey shows there is its own offset
         const [col0, kind] = pave(t, K, m[0], m[1]), col = t === 'track' && m[0] < -262 && m[0] > -292 ? LOOK.bed : col0; if (m[0] > 480 && K[0] === 'walk') { const [s, o] = embAt(m[0], m[1]); if (!up && o > 15 && o < 40 && s < 1000) return 0; /* slivers of paving that stick out over the gutter */ if (up && o > 19 && o < 62 && (t === 'concrete' || t === 'stone')) return top(Q, 12, PROM, 'site ' + t, 3, K[3]);
           if (o > -11.5 && o < 15 && s < 1080 && (t === 'track' || !JUNCT.some(j => s > j[0] && s < j[1]))) return lay('walk', Q, up ? up + K[3] : .0060, setts, SETT, 26, 'site setts', up ? .006 : .003); } // the median is all setts, but for the crossings
          if (up && kind === 10) return top(Q, 10, col, 'site ' + t, 3, K[3]); lay(K[0], Q, up ? up + K[3] : t === 'track' ? .0065 : .0035, K[0] === 'walk' ? (kind === 26 ? setts : kind === 10 || kind === 28 || kind === 29 || kind === 34 ? flagMap(r) : own) : none, col, kind, 'site ' + t, up ? .006 : .003); }); } }); }
    if (d.site && SG.dirt) { // the exit to Harrison Street, see EXIT above
      const { at, L, n, S, wide, band } = exit;
      const edge = (s, g) => (g < 0 ? 4.2 : 4.7) * wide(s) - .55 * (.5 + .27 * Math.sin(s * .83 + g) + .23 * Math.sin(s * 2.1 + g * 3)), SOIL = [128, 106, 80], DUST = [122, 116, 104];
      for (let i = 0; i < n; i++) { const s = S[i], e = S[i + 1]; band('road', s, e, v => -2.9 * wide(v), v => 2.9 * wide(v), UP + .022, none, tint(ASPH, 1.02), 120, 'site asphalt', .006);
        band('walk', s, e, v => -4.2 * wide(v), v => -2.9 * wide(v), UP + .022, own, GREY(.20), 33, 'site concrete', .006); band('walk', s, e, v => 2.9 * wide(v), v => 4.7 * wide(v), UP + .022, own, GREY(.20), 33, 'site concrete', .006);
        for (const g of [-1, 1]) for (let k = 0; k < 2; k++) { const a = S[i] + (S[i + 1] - S[i]) * k / 2, b = S[i] + (S[i + 1] - S[i]) * (k + 1) / 2; band('grass', a, b, v => g * edge(v, g), v => g * (edge(v, g) + 1.1), UP + .040, none, (x, z) => { const [v, o] = EXIT.inv(x, z), t = clamp((Math.abs(o) - edge(v, g)) / 1.1, 0, 1); return SOIL.map((c, q) => DUST[q] + (c - DUST[q]) * t); }, 1, 'site dirt', .006); } // soil washes over the edge of the paving and thins out on it
        for (const [k, o] of [[2, -2.75], [1, 2.75]]) if (at(s, o)[1] > -302.5) mark(k, at(s, o * wide(s)), at(e, o * wide(e)), .13, .38, i > 0, i < n - 1, 'ramp lines', UP + .042); }
      const rail = (o, a) => [a, ...S.filter((s, i) => i % 2 === 0 && s > 5).map(s => at(s, o * wide(s))).filter(p => p[1] > -304)];
      for (const q of site.lines || []) { const p = q.p || []; if (q.t !== 'guardrail') continue; if (/^Ramp barrier, south/.test(q.note)) q.p = rail(5, [539, -263.9]); else if (/^Ramp barrier, north/.test(q.note)) q.p = rail(-4.6, [539, -272.8]); else { const e = p[p.length - 1]; if (e && e[0] === 555 && (e[1] === -265 || e[1] === -274.3)) p[p.length - 1] = [539, e[1] === -265 ? -263.9 : -272.8]; } }
    }
    // the slab each track lies in, wherever no track lane is surveyed: part of the road surface, so that crossings and tyre marks lie on top of it
    yield; { const K = LOOK.track; for (const L of d.rail || []) if (!L[0]) for (let i = 1; i + 3 < L.length; i += 2) { const a = [C(L[i]), C(L[i + 1])], b = [C(L[i + 2]), C(L[i + 3])], l = span(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 5.5)), px = -(b[1] - a[1]) / l, pz = (b[0] - a[0]) / l; if (l < .1 || !inPlay((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 45)) continue;
      for (let k = 0; k < n; k++) { const at = (t, o) => [a[0] + (b[0] - a[0]) * t / n + px * o, a[1] + (b[1] - a[1]) * t / n + pz * o], m = at(k + .5, 0); if (City.kerbed(...m) || [[.05, 0], [.5, 0], [.95, 0], [.5, .9], [.5, -.9]].every(([t, o]) => Ground.laid(...at(k + t, o)))) continue; lay('walk', [at(k, -1.32), at(k + 1, -1.32), at(k + 1, 1.32), at(k, 1.32)], .0035, flagMap(nearRun(m[0], m[1], 14) || world), LOOK.bed, K[2], 'track slabs', .002); } } }
    yield; for (let k = 0, Q = d.planks || []; k < Q.length; k += 4) { // the park's planks: long tablets with rounded ends, lying a finger's breadth proud
      const [x0, x1, z0, z1] = Q.slice(k, k + 4).map(C), r = .3, P = []; for (const [x, z, a] of [[x0 + r, z0 + r, Math.PI], [x1 - r, z0 + r, 1.5 * Math.PI], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, .5 * Math.PI]]) for (let i = 0; i < 4; i++) P.push([x + Math.cos(a + i * Math.PI / 6) * r, z + Math.sin(a + i * Math.PI / 6) * r]);
      lay('walk', P, UP + .024, own, tint([164, 162, 155], .95 + .1 * hash(k, 3)), 31, 'planks', .007);
    }
    if ((d.planks || []).length) for (const [x, z, r, hgt] of Ground.berms) { // low round mounds in the turf where the climbing frame dips
      const n = 16, R = [1, .82, .6, .36, 0], y = q => hgt * Math.pow(Math.cos(q * Math.PI / 2), 1.5), B = buf('grass', x, z), at = (q, i) => { const a = i / n * 2 * Math.PI, X = x + Math.cos(a) * r * q, Z = z + Math.sin(a) * r * q, s = (y(Math.min(1, q + .04)) - y(Math.max(0, q - .04))) / (.08 * r), l = span(s, 1); return B.v(X, ht(X, Z) + UP + .012 + y(q), Z, [-s * Math.cos(a) / l, 1 / l, -s * Math.sin(a) / l], [0, 0, 0, 0], PARK.play[1], 0); };
      const V = R.map(q => Array.from({ length: n + 1 }, (_, i) => at(q, i))); for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const [a, b, c, e] = [V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]]; B.i.push(a, c, b); if (j < R.length - 2) B.i.push(a, e, c); count('planks', 2); } kit.addPost(x, z, r * .55);
    }
    const inPoly = (L, x, z) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if (L[i][1] > z !== L[j][1] > z && x < (L[j][0] - L[i][0]) * (z - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; };
    const ears = L => { const I = L.map((_, i) => i), T = []; let g = 0; const a2 = (a, b, c) => (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]); while (I.length > 3 && g++ < 4000) { let cut = false; for (let i = 0; i < I.length; i++) { const a = L[I[(i + I.length - 1) % I.length]], b = L[I[i]], c = L[I[(i + 1) % I.length]]; if (a2(a, b, c) <= 1e-9) continue; if (I.some(k => { const p = L[k]; return p !== a && p !== b && p !== c && a2(a, b, p) >= 0 && a2(b, c, p) >= 0 && a2(c, a, p) >= 0; })) continue; T.push([a, b, c]); I.splice(i, 1); cut = true; break; } if (!cut) { I.splice(0, 1); } } if (I.length === 3) T.push(I.map(i => L[i])); return T; };
    const podiums = [];
    yield; { // decks and courtyards standing on a podium: a slab at the surveyed height with concrete sides
      const done = podiums; (site.raised || []).forEach((q, n) => { const K = LOOK[q.t] || (q.t === 'pool' ? ['walk', [120, 196, 205], 15] : LOOK.concrete); let L = (q.p || []).map(p => [+p[0], +p[1]]); if (L.length > 3 && span(L[0][0] - L[L.length - 1][0], L[0][1] - L[L.length - 1][1]) < .01) L.pop(); if (L.length < 3 || !inPlay(...L[0], 60)) return; if (area(L) < 0) L.reverse(); let y = +q.y; for (const e of done) if (L.some(p => inPoly(e.L, p[0], p[1])) || inPoly(L, ...e.L[0])) y = Math.max(y, e.y + .015); done.push({ L, y }); const c0 = mid(L), B = buf(K[0] === 'walk' && rare(K[2]) ? 'grass' : K[0], ...c0), S = buf('walk', ...c0), r = nearRun(c0[0], c0[1], 14) || world, M = K[2] === 15 ? (x, z) => [x, z, .5, 0] : K[2] === 10 || K[2] > 27 ? flagMap(r) : own;
        for (const T of ears(L)) { const id = T.map(p => B.v(p[0], y, p[1], [0, 1, 0], M(p[0], p[1]), K[1], K[2])); B.i.push(...id); count('site raised', 1); }
        if (/concrete|deck|brick|stone|asphalt/.test(q.t)) for (let i = 0, s = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length], l = span(b[0] - a[0], b[1] - a[1]), N = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l]; if (l < .05) continue; const v = [[a, ht(...a) - .1, 0], [b, ht(...b) - .1, l], [b, y, l], [a, y, 0]].map(([p, h, u], k) => S.v(p[0], h, p[1], N, [s + u, k > 1 ? 1 : .1, 1, 0], [172, 166, 155], 24)); S.i.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]); s += l; count('site raised', 4); } });
    }
    if (SG.pool) eachTri(SG.pool, P => lay('walk', P, UP + .03, (x, z) => [x, z, .5, 0], [120, 196, 205], 15, 'pools'));
    const flatUp = (x, z) => (surf(x, z) ? UP : 0) + .021;
    yield; for (const q of site.parking || []) for (const [x1, z1, x2, z2, n] of q.rows || []) { // one row: n stalls side by side from end to end, lines across it
      const l = span(x2 - x1, z2 - z1); if (!(l > 1)) continue; const k = Math.max(1, Math.round(+n || l / 2.6)), t = [(x2 - x1) / l, (z2 - z1) / l], yaw = Number.isFinite(q.stall_yaw_deg) ? q.stall_yaw_deg * Math.PI / 180 : null; let a = yaw === null ? [-t[1], t[0]] : [Math.sin(yaw), Math.cos(yaw)]; if (Math.abs(a[0] * t[1] - a[1] * t[0]) < .45) a = [-t[1], t[0]];
      for (let i = 0; i <= k; i++) { const c = [x1 + (x2 - x1) * i / k, z1 + (z2 - z1) * i / k], e = v => [c[0] + a[0] * v, c[1] + a[1] * v]; let lo = -2.5, hi = 2.5; if (q.p && q.p.length > 2) { while (lo < 0 && !inPoly(q.p, ...e(lo))) lo += .25; while (hi > 0 && !inPoly(q.p, ...e(hi))) hi -= .25; } if (hi - lo < 1.4) continue; const m = e((lo + hi) / 2); mark(1, e(lo), e(hi), .1, .42, 0, 0, 'site stalls', flatUp(...m)); }
    }
    yield; { // fences, railings, walls, gates, hedges, stairs, bollards, guardrails
      const rgb = (c, f) => { try { return c ? H(c) : H(f); } catch { return H(f); } }, gy = (x, z) => ht(x, z) + (surf(x, z) ? UP : 0), side = (B, a, b, ya, yb, y0, y1, c, k, th = 0) => { const l = span(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * th, (b[0] - a[0]) / l * th], v = [[a, ya + y0], [b, yb + y0], [b, yb + y1], [a, ya + y1]].map(([p, y], i) => B.v(p[0] + n[0], y, p[1] + n[1], [n[0] ? n[0] / Math.abs(th) : 0, .05, n[1] ? n[1] / Math.abs(th) : 0], [i === 1 || i === 2 ? l : 0, i > 1 ? 1 : .1, i > 1 ? 1.1 : .1, 0], c, k)); th < 0 ? B.i.push(v[0], v[2], v[1], v[0], v[3], v[2]) : B.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); count('site edges', 2); };
      const block = (mat, a, b, y0, y1, w, c, k) => { const B = buf(mat, ...a), ya = gy(...a), yb = gy(...b), l = span(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w, (b[0] - a[0]) / l * w]; side(B, a, b, ya, yb, y0, y1, c, k, w); side(B, a, b, ya, yb, y0, y1, c, k, -w); const v = [[a, 1, ya], [b, 1, yb], [b, -1, yb], [a, -1, ya]].map(([p, g, y], i) => B.v(p[0] + n[0] * g, y + y1, p[1] + n[1] * g, [0, 1, 0], [i === 1 || i === 2 ? l : 0, 1.15, 1.15, 0], c, k)); B.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); count('site edges', 2); };
      let total = 0; for (const q of site.lines || []) { const P = q.p || []; for (let i = 0; i + 1 < P.length; i++) total += span(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); } const gap = total > 1500 ? .34 : .17;
      for (const q of site.lines || []) {
        const t = q.t, P = (q.p || []).map(p => [+p[0], +p[1]]).filter(p => Number.isFinite(p[0] + p[1])), hgt = +q.h || { wall: 1.2, hedge: 1.1, guardrail: .75, bollards: .9, railing: 1.05 }[t] || 1.5; if (P.length < 2 || !inPlay(...P[0], 30) && !inPlay(...P[1], 30)) continue;
        if (t === 'stairs' || t === 'ramp') { if (t === 'ramp') continue; const a = P[0], b = P[P.length - 1], l = span(b[0] - a[0], b[1] - a[1]), n = clamp(Math.round(hgt / .16), 1, 14); for (let i = 0; i < n && l > .4; i++) { const f = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; block('walk', f(i / n), f(1), .16 * i, .16 * (i + 1), .9, [172, 167, 157], 24); } continue; }
        if (t === 'wall' && /seat wall/i.test(q.note) && P.length > 4) { // solid cast concrete: battered faces, a flat top to sit on, wedges where the outline widens
          const L = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = span(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 4)); kit.addSeg(a[0], a[1], b[0], b[1]); for (let k = 0; k < n; k++) L.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } if (area(L) < 0) L.reverse();
          const B = buf('walk', ...mid(L)), Bt = buf('grass', ...mid(L)), c = tint(rgb(q.c, '#bdb8ab'), .9), top = L.map(p => gy(...p) + hgt); let s = 0; for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length, a = L[i], b = L[j], l = span(b[0] - a[0], b[1] - a[1]) || 1, N = [(b[1] - a[1]) / l, .12, -(b[0] - a[0]) / l], o = .05, v = [[a, gy(...a) - .06, o, 0], [b, gy(...b) - .06, o, l], [b, top[j], 0, l], [a, top[i], 0, 0]].map(([p, y, e, u], k) => B.v(p[0] + N[0] * e, y, p[1] + N[2] * e, N, [s + u, k > 1 ? 1 : .1, k > 1 ? 1.1 : .1, 0], c, 24)); B.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); s += l; count('site edges', 2); }
          for (const T of ears(L)) { Bt.i.push(...T.map(p => Bt.v(p[0], top[L.indexOf(p)], p[1], [0, 1, 0], own(p[0], p[1]), tint(c, 1.04), 31))); count('site edges', 1); } continue;
        }
        // a wall or hedge runs through its corners: every piece goes on by what the bend takes from its outer side, and an open end gets a face
        const ring = span(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < .05, turnAt = i => { const N = P.length, j = ring ? (i + N - 1) % (N - 1) : i, p = P[ring && !j ? N - 2 : j - 1], q = P[j], u = P[j + 1]; if (!p || !u) return null; const a = Math.atan2(q[1] - p[1], q[0] - p[0]), b = Math.atan2(u[1] - q[1], u[0] - q[0]), d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); return Math.min(1.5, Math.tan(Math.min(d, 2.6) / 2)); };
        const through = (mat, i, u0, u1, y0, y1, w, c, k) => { const p = P[i], q = P[i + 1], l = span(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], at = u => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u], a = at(u0), b = at(u1), e0 = u0 ? 0 : turnAt(i), e1 = u1 < 1 ? 0 : turnAt(i + 1); if (e0) { a[0] -= d[0] * e0 * w; a[1] -= d[1] * e0 * w; } if (e1) { b[0] += d[0] * e1 * w; b[1] += d[1] * e1 * w; } block(mat, a, b, y0, y1, w, c, k);
          for (const [o, e, s] of [[a, e0, 1], [b, e1, -1]]) if (e === null) { const B = buf(mat, ...o), y = gy(...o), n = [-d[1] * w, d[0] * w]; for (const f of [2e-4, -2e-4]) side(B, [o[0] - n[0], o[1] - n[1]], [o[0] + n[0], o[1] + n[1]], y, y, y0, y1, c, k, f); } };
        for (let i = 0; i + 1 < P.length; i++) {
          const a = P[i], b = P[i + 1], l = span(b[0] - a[0], b[1] - a[1]); if (l < .1) continue; const n = Math.max(1, Math.round(l / (t === 'bollards' ? 1.5 : t === 'guardrail' ? 1.9 : 2.4))), at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; if (t !== 'bollards') kit.addSeg(a[0], a[1], b[0], b[1], t === 'wall' || t === 'hedge' ? 0 : 4);
          if (t === 'wall') { if (/seat wall/i.test(q.note) && a[0] > 640) q.c = '#96928a'; const m = Math.max(1, Math.ceil(l / 8)); for (let k = 0; k < m; k++) { through('walk', i, k / m, (k + 1) / m, -.05, hgt - .07, .10, rgb(q.c, '#b7b0a2'), 24); through('walk', i, k / m, (k + 1) / m, hgt - .07, hgt, .14, tint(rgb(q.c, '#b7b0a2'), 1.08), 24); } continue; }
          if (t === 'hedge') { const m = Math.max(1, Math.ceil(l / 6)); for (let k = 0; k < m; k++) through('grass', i, k / m, (k + 1) / m, 0, hgt, .38, rgb(q.c, '#4d6336'), 2); continue; }
          if (/five horizontal bars/.test(q.note)) continue; // the one on the sea wall, drawn there: shoreline()
          const kerbside = /ballpark kerb/.test(q.note), steel = /teal steel|platform rail/.test(q.note), tube = t === 'railing' && /platform|teal steel|marina edge/.test(q.note), c = kerbside ? H('#2f463c') : steel ? H('#224a5d') : tube && /n end/.test(q.note) ? H('#2a5c4d') : rgb(q.c, t === 'guardrail' ? '#a5a9aa' : '#2c2f31'), K = kit.buf('plain', ...a), T = kit.buf('two', ...a);
          for (let k = 0; k <= n; k++) { if (k === n && i + 2 < P.length) break; const p = at(k / n), y = gy(...p); if (t === 'bollards') { if (kerbside && p[0] > 150) continue; City.stand('bollardPost', p[0], y, p[1], 0, c, [1, hgt / .9]); kit.cyl(K, [p[0], y, p[1]], [p[0], y + hgt, p[1]], .09, .085, 8, c); kit.addPost(p[0], p[1], .1); } else kit.cyl(K, [p[0], y, p[1]], [p[0], y + (t === 'guardrail' ? .72 : hgt + .06), p[1]], .035, .035, tube ? 7 : 4, c, false); }
          if (t === 'bollards') continue; const rail = (y0, y1) => { if (tube) { // round steel, each length painted when its turn came
              const m = Math.ceil(n / 2), top = y1 - y0 > .04, thick = top ? .030 : .017, mid = (y0 + y1) / 2; for (let k = 0; k < m; k++) { const p = at(k / m), r = at((k + 1) / m); kit.cyl(K, [p[0], gy(...p) + mid, p[1]], [r[0], gy(...r) + mid, r[1]], thick, thick, top ? 7 : 5, tint(c, .92 + .16 * hash(k, a[0] + a[1])), false); } return; }
            for (let k = 0; k < n; k++) { const p = at(k / n), r = at((k + 1) / n), y = gy(...p), w = gy(...r); T.quad([p[0], y + y0, p[1]], [r[0], w + y0, r[1]], [r[0], w + y1, r[1]], [p[0], y + y1, p[1]], c); } };
          if (t === 'guardrail') { rail(.45, .56); rail(.62, .74); continue; } if (/timber slats/i.test(q.note)) { const m = Math.floor(l / .15); for (let k = 0; k < m; k++) { const p = at((k + .1) / m), r = at((k + .82) / m), y = gy(...p), u = hgt - .12 * hash(k * 7, a[0]), w = tint(c, .85 + .35 * hash(k, a[1])); T.quad([p[0], y + .04, p[1]], [r[0], y + .04, r[1]], [r[0], y + u, r[1]], [p[0], y + u, p[1]], w); } rail(.35, .42); continue; } rail(hgt - .05, hgt); if (/teal steel|platform rail|horizontal bars|marina edge/i.test(q.note)) { for (const y of [.18, .39, .60, .81]) rail(y, y + .035); continue; } rail(.10, .15); const m = Math.floor(l / gap); for (let k = 0; k < m; k++) { const p = at((k + .3) / m), r = [p[0] + (b[0] - a[0]) / l * .022, p[1] + (b[1] - a[1]) / l * .022], y = gy(...p); T.quad([p[0], y + .12, p[1]], [r[0], y + .12, r[1]], [r[0], y + hgt - .02, r[1]], [p[0], y + hgt - .02, p[1]], c); }
        }
      }
    }

    // heavy square planters between the trees along the ballpark on King Street, filled to a hand below the rim. SOURCED: street views of August 2024; GUESS: how many. What grows in them: plants.js
    yield; for (const [x, z] of City.tubs(d)) { const y = ht(x, z) + UP, g = .9 + .2 * hash(x, 1), side = tint([104, 102, 98], g), K = tint([122, 120, 114], g), B = kit.buf('plain', x, z); kit.box(B, x, y - .05, z, 1.9, .77, 1.05, 0, side, tint([46, 38, 30], .8 + .4 * hash(x, 2)));
      for (const [a, b, w, l] of [[0, -.475, 1.9, .10], [0, .475, 1.9, .10], [-.90, 0, .10, .85], [.90, 0, .10, .85]]) kit.box(B, x + a, y + .72, z + b, w, .13, l, 0, side, K);
      count('site edges', 60); kit.addSeg(x - .95, z - .5, x + .95, z - .5); }

    // ---------- wear: darkens or lightens what is under it. uv = across, along, w, l; colour r = strength
    const wear = (P, up, map, k, str, part = 'wear', tol = .007) => lay('wear', P, up, map, [clamp(str * 255, 0, 255), 0, 0], k, part, tol), wstrip = (a, b, w, up, k, str, s0 = 0, part, tot = 0) => { const l = span(b[0] - a[0], b[1] - a[1]); if (l < .03) return; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], p = [-t[1], t[0]], P = [[0, -w], [l, -w], [l, w], [0, w]].map(([s, u]) => [a[0] + t[0] * s + p[0] * u, a[1] + t[1] * s + p[1] * u]); wear(P, up, (x, z) => [(x - a[0]) * p[0] + (z - a[1]) * p[1], (x - a[0]) * t[0] + (z - a[1]) * t[1] + s0, w, tot || l], k, str, part); };
    const inked = (x, z, t, p, w, l) => { const e = Math.abs(t[0]) * l + Math.abs(p[0]) * w, g = Math.abs(t[1]) * l + Math.abs(p[1]) * w; for (let i = Math.floor((x - e) / 4); i <= Math.floor((x + e) / 4); i++) for (let j = Math.floor((z - g) / 4); j <= Math.floor((z + g) / 4); j++) for (const q of ink.at(i * 4 + 2, j * 4 + 2)) for (let k = 0; k <= q[4]; k++) { const u = q[0] + q[2] * k / q[4] - x, v = q[1] + q[3] * k / q[4] - z; if (Math.abs(u * t[0] + v * t[1]) < l && Math.abs(u * p[0] + v * p[1]) < w) return true; } return false; }; // lines are painted after a patch, never under one
    const drip = (x, z, r, str) => wear([[x - r, z - r], [x - r, z + r], [x + r, z + r], [x + r, z - r]], .013, (u, v) => [(u - x) / r, (v - z) / r, r, 0], 4, str, 'oil');
    yield; for (const [X, Z, yaw] of d.parked || []) { const x = C(X), z = C(Z), u = -Math.sin(yaw), w = -Math.cos(yaw); if (!inPlay(x, z) || rand() < .3) continue; for (let i = 0, n = 1 + rand() * 3; i < n; i++) { const a = rr(.7, 2), b = rr(-.35, .35), r = rand() < .3 ? rr(.35, .6) : rr(.12, .3), px = x + u * a + w * b, pz = z + w * a - u * b; if (isRoad(px, pz) && isRoad(px + r, pz + r) && isRoad(px - r, pz - r)) drip(px, pz, r, rr(.45, 1)); } } // engines drip where cars stand: the front is where the engine is
    yield; for (const L of d.rail || []) if (!L[0]) { const P = []; for (let i = 1; i < L.length; i += 2) P.push([C(L[i]), C(L[i + 1])]); for (const o of [-.80, .80]) { let last = null; walkLine(P, 6, (x, z, t) => { const p = [x - t[1] * o, z + t[0] * o]; if (last && isRoad(...p) && isRoad(...last)) wstrip(last, p, .10, .013, 5, .75, 0, 'rail grime'); last = p; }); } }
    yield; for (const [x, z] of Ground.stops) for (let i = 0; i < 4; i++) { const r = rr(.25, .8), a = x + rr(-.7, .7), b = z + rr(-.7, .7); wear([[a - r, b - r], [a - r, b + r], [a + r, b + r], [a + r, b - r]], .013, (u, v) => [(u - a) / r, (v - b) / r, r, 0], 4, rr(.3, .75), 'oil'); }
    // ---------- what the years have done: trenches, patches, cracks, holes. They are part of the road surface itself, which is cut along their outlines (roadPoly) and marked for the shader
    // (BROKEN), so nothing lies on top of anything. What, where and how often: docs/lived_roads.md
    const joint = (x, z) => x < 292 && SX.some(s => x > s[1] && x < s[2]) && SZ.some(s => z > s[1] && z < s[2]);
    const mended = [], mendG = new Grid(12), WHAT = { patch: 0, trench: 1, lateral: 2, round: 3, blob: 4, gator: 5, cracks: 6, hole: 7, puddle: 8 };
    const WAYS = [{ t: [0, 1], n: [1, 0] }, { t: [1, 0], n: [0, 1] }, { t: [-.749, .663], n: [.663, .749] }]; // t along the street, n across it, by Ground's frame()
    const overlap = (p, q) => { // two rectangles
      for (const [a, b] of [[p, q], [q, p]]) for (const [d, h] of [[a.t, a.l / 2], [a.n, a.w / 2]]) if (Math.abs((b.x - a.x) * d[0] + (b.z - a.z) * d[1]) > h + (Math.abs(b.t[0] * d[0] + b.t[1] * d[1]) * b.l + Math.abs(b.n[0] * d[0] + b.n[1] * d[1]) * b.w) / 2 + .02) return false;
      return true;
    };
    const reach = p => [Math.abs(p.t[0]) * p.l / 2 + Math.abs(p.n[0]) * p.w / 2, Math.abs(p.t[1]) * p.l / 2 + Math.abs(p.n[1]) * p.w / 2], crossed = (x, z, r) => (d.x || []).some(q => segD(x, z, q.map(C)) < r);
    // w across the street, l along it, in metres. o.size: brightness of a patch (.5 like the street) or half width of a hole; o.own: a number of its own, 0 to 1; o.over: lines may lie on it. Gives false where it does not fit
    const mend = (what, x, z, w, l, o = {}) => {
      const way = o.way ?? frame(x, z), { t, n } = WAYS[way]; w = Math.min(66, Math.max(1, Math.round(w / .1))) * .1; l = Math.min(60, Math.max(1, Math.round(l / .2))) * .2; // the shader is told in these steps
      const p = { what: WHAT[what], x, z, way, t, n, w, l, size: o.size ?? .5, own: o.own ?? rand(), bad: worn(x, z) }, at = (s, u) => [x + t[0] * s * l / 2 + n[0] * u * w / 2, z + t[1] * s * l / 2 + n[1] * u * w / 2], [ex, ez] = reach(p);
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of mendG.at(x + i * ex, z + j * ez)) if (q.asked !== p && overlap(p, q)) return false; else q.asked = p;
      for (const [s, u] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0], [0, 0]]) { const q = at(s, u); if (!isRoad(...q) || Ground.laid(...q)) return false; }
      if (!o.over && inked(x, z, t, n, w / 2 + .08, l / 2 + .08)) return false;
      mended.push(p); mendG.add(x - ex, z - ez, x + ex, z + ez, p); count(what, 1); if (p.what < 5) Road.add('patches', [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]); else if (what === 'gator') Road.rough(x, z, t, l / 2, w / 2); return p;
    };
    // stones that the wheels have broken out, most of them thrown back along the street
    const gravel = (x, z, r, p, n) => { const B = kit.buf('plain', x, z); for (let i = 0; i < n; i++) {
      const a = rand() * 6.2832, e = r * (.95 + .9 * rand() * rand()), u = Math.cos(a) * e * 1.25 + (rand() < .4 ? rr(0, 1.6) * r / .4 : 0), v = Math.sin(a) * e, X = x + p.t[0] * u + p.n[0] * v, Z = z + p.t[1] * u + p.n[1] * v; if (!isRoad(X, Z)) continue;
      const q = rand() < .15 ? rr(.022, .036) : rr(.009, .021), y = ht(X, Z), turn = rand() * 6.28, c = rand() < .45 ? [92, 90, 87] : [138, 130, 118], C4 = [0, 1, 2, 3].map(k => [X + Math.cos(turn + k * 1.57) * q * (.75 + .5 * hash(i, k)), y - .003, Z + Math.sin(turn + k * 1.57) * q * (.75 + .5 * hash(k, i))]), top = [X + q * .2, y + q * rr(.7, 1.2), Z - q * .15];
      for (let k = 0; k < 4; k++) B.quad(C4[(k + 1) % 4], C4[k], top, top, tint(c, .85 + .1 * k)); count('gravel', 2); } };
    const way2 = (x, z) => frame(x, z) === 2, parkedG = new Grid(8); for (const [X, Z, yaw] of d.parked || []) parkedG.add(C(X) - 4, C(Z) - 4, C(X) + 4, C(Z) + 4, [C(X), C(Z), Math.sin(yaw), Math.cos(yaw)]);
    const underCar = (x, z, r) => parkedG.at(x, z).some(([a, b, s, c]) => Math.abs((x - a) * c - (z - b) * s) < 1.3 + r && Math.abs((x - a) * s + (z - b) * c) < 3.1 + r);
    const pothole = (x, z, r, o = {}) => { const own = o.own ?? rand(), big = r > .42 ? 1.1 : 0, p = !crossed(x, z, 2.6) && !underCar(x, z, r) && !Ground.holes.some(h => (h[0] - x) ** 2 + (h[1] - z) ** 2 < o.gap) && mend('hole', x, z, 2 * r + 1.1 + big, 2.6 * r + 1.4 + 2 * big, { size: r, own, way: o.way }); if (p) { gravel(x, z, r, p, big ? 34 : 7); Road.hole(x, z, p.t, r * 1.18, r * .92, .052 + .080 * r); Ground.holes.push([x, z, r, o.id]); } return p; }; Ground.holes = []; const sprayed = [];
    for (const o of [-5.2, 0, 5.2]) mend('patch', -152.7, -254 + o, 5.2, 8.2, { size: .37, own: .1, over: 1 }); // the whole roadway dug up and filled here: aerial photo
    const fit = f => { for (let k = 0; k < 2; k++) if (f(k)) return; }; // another place close by if the first does not do
    const LANES = []; { // the middle of every driven lane, and of the alleys, which have none
      for (const L of lanes) LANES.push(L.P); for (const [, W] of d.names) for (const l of W) { const P = []; for (let i = 0; i < l.length; i += 2) P.push([C(l[i]), C(l[i + 1])]); const m = P[P.length >> 1]; if (P.length > 1 && !SX.some(s => m[0] > s[1] && m[0] < s[2]) && !(m[0] < 292 && SZ.some(s => m[1] > s[1] && m[1] < s[2])) && !laneG.at(...m).length) LANES.push(P, P); } // twice: they are three cars wide
    }
    // Every pothole is a real one, reported to the city within a year (reports.js, data/out_311.md). A report names a house or a corner: the hole lies in the wheel track nearest to it where there is room, off
    // crossings and parked cars. Oldest first, so that a new one never moves another. The more often it was reported, the larger; from five times on somebody has sprayed a ring round it [assumed]
    yield; { const told = window.Reports ? Reports.shown(d.reports, 'pothole').sort((a, b) => a.day - b.day || a.x - b.x || a.z - b.z) : [], near = told.map(() => []); Ground.unplaced = [];
      for (const [i, P] of LANES.entries()) if (i < lanes.length || LANES[i - 1] !== P) walkLine(P, 1.2, (x, z, t) => { for (let k = 0; k < told.length; k++) { const p = told[k], e = span(x - p.x, z - p.z); if (e < 46 && inPlay(x, z)) near[k].push([e, x, z, t]); } });
      told.forEach((p, k) => {
        const u = hash(p.x * .37, p.z * .53), h = Math.min(.70, .34 + .11 * Math.pow(p.n - 1, .8) + .10 * u), own = hash(p.z * .71, p.x * .29), side = u < .5 ? -.84 : .84; let done = null;
        for (const [, x, z, t] of near[k].sort((a, b) => a[0] - b[0])) { for (const o of [side, -side]) { const X = x - t[1] * o, Z = z + t[0] * o; if (done = pothole(X, Z, h, { own, way: frame(X, Z), gap: 20, id: p.id })) { if (p.n > 4) sprayed.push([X, Z, h * 1.5 + .35]); break; } } if (done) break; }
        if (!done) Ground.unplaced.push(p.id);
      }); }
    // covers sit in a square or a ring of their own asphalt, laid when the cover was set to the height of the new street
    yield; for (const [x, z, r] of holes) if (r > .2 && rand() < .35 + .5 * worn(x, z)) rand() < .5 ? mend('round', x, z, 2 * r + .5, 2 * r + .5, { size: rr(.30, .46), over: 1 }) : mend('patch', x, z, 2 * r + rr(.4, .9), 2 * r + rr(.4, .9), { size: rr(.30, .62), over: 1 }); else if (r <= .2 && rand() < .5) mend('patch', x, z, .6, .6, { size: rr(.30, .60), over: 1 });
    // the trench: water, gas, power or glass fibre, a straight strip along the whole block, with a side cut to every other house
    const BLOCKS2 = []; for (const [k, a, b] of SX) for (const [z0, z1] of [[-290, -266], [-242, -72], [-50, 121], [144, 227], [273, 300]]) BLOCKS2.push([0, a, b, z0, z1]); for (const [k, a, b] of SZ) for (const [x0, x1] of [[-338, -290], [-266, -12], [11, 266]]) BLOCKS2.push([1, a, b, x0, x1]);
    for (const b of BLOCKS) if (Math.min(b[1] - b[0], b[3] - b[2]) < 23 && !BLOCKS2.some(q => q[0] ? b[2] >= q[1] - 3 && b[3] <= q[2] + 3 : b[0] >= q[1] - 3 && b[1] <= q[2] + 3)) BLOCKS2.push(b[1] - b[0] < b[3] - b[2] ? [0, b[0], b[1], b[2] + 2, b[3] - 2] : [1, b[2], b[3], b[0] + 2, b[1] - 2]); BLOCKS2.push([1, -76, -46, 380, 540], [1, -76, -46, 570, 735], [1, -270, -235, 380, 455], [1, -270, -235, 475, 545]);
    yield; for (const [way, a, b, s0, s1] of BLOCKS2) {
      const at = (o, s) => way ? [s, o] : [o, s], m = at((a + b) / 2, (s0 + s1) / 2), bad = worn(...m); let lines = bad < .08 ? 0 : bad < .35 ? +(rand() < .6) : bad < .65 ? 1 : 2;
      for (let n = 0; n < 9 && lines; n++) {
        const o = rr(a + 1.6, b - 1.6), w = rr(.55, 1.05), size = rand() < .7 ? rr(.26, .42) : rr(.56, .68), own = rand(), from = s0 + (s1 - s0) * rr(0, .25), to = s1 - (s1 - s0) * rr(0, .25); let laid = 0;
        for (let s = from; s + 3 < to; s += 6) { const l = Math.min(6, to - s); if (mend('trench', ...at(o, s + l / 2), w, l, { size, own, way })) laid += l; }
        if (laid < 12) continue; lines--;
        for (let s = from + rr(3, 9); s < to - 2; s += rr(12, 30)) { const g = rand() < .5 ? -1 : 1, wide = rr(.55, .9), sz = rand() < .7 ? size : rr(.32, .6); let len = Math.min(12, (g > 0 ? b - o : o - a) - w / 2 - .7); for (let tries = 0; tries < 6 && len > 1.2; tries++, len -= .8) { const half = len > 6.2 ? 2 : 1; let ok = 0; for (let q = 0; q < half; q++) ok += mend('lateral', ...at(o + g * (w / 2 + .03 + len * (q + .5) / half), s), len / half - .02, wide, { size: sz, own, way, over: 1 }) ? 1 : 0; if (ok) break; } }
      }
    }
    // along every lane: cracked skin where the wheels run, patches of all ages, open cracks and tarred ones. The worse the block, the more
    yield; for (const [i, P] of LANES.entries()) { let done = 0; const tick = []; walkLine(P, 3, (x, z, t) => tick.push([x, z, t])); for (const [x, z, t] of tick) {
      if (!(done++ & 31)) yield; const bad = worn(x, z); if (bad < .06 || !inPlay(x, z) || joint(x, z) && rand() < .6) continue; const wet = z > 225 || way2(x, z), pit = wet ? (x > 292 ? .05 : x < -20 ? .03 : 0) : bad > .65 ? .30 * bad * bad : bad > .4 ? .025 : 0, r = rand() * 3.1, side = rand() < .5 ? -.84 : .84, alley = i >= lanes.length ? rr(-2.2, 2.2) : 0, on = (o, s) => [x - t[1] * (o + alley) + t[0] * s, z + t[0] * (o + alley) + t[1] * s], j = rr(-1, 1);
      if (r < pit + .75 * bad) fit(k => mend('gator', ...on(side * (k & 1 ? -1 : 1) + rr(-.1, .1), j + rr(-1, 1) * k), rr(1.0, 1.7), rr(2.4, 9) * (.5 + bad) / (1 + k * .5), { own: rand() }));
      else if (r < 1.75 * bad + .22) fit(k => mend(rand() < .25 + .2 * bad ? 'blob' : 'patch', ...on(rr(-1.2, 1.2), j + rr(-1, 1) * k), rr(.6, 1.9), rr(.7, 3.8), { size: rand() < .72 ? rr(.25, .43) : rr(.55, .70) }));
      else if (r < 2.0 * bad + .27) mend('patch', ...on(0, j), rr(2.3, 2.9), rr(4, 12), { size: rand() < .7 ? rr(.27, .42) : rr(.55, .64) }); // a whole lane planed off and laid again
      else if (r < 2.0 * bad + .27 + .35 * Math.min(1, bad * 2.5)) !joint(x, z) && mend('cracks', ...on(rr(-.6, .6), j), rr(2.2, 2.9), rr(7, 12), { size: hash(P[0][0], P[0][1]) < .55 ? 1 : 0 });
    } }
    yield; for (const [x, z, r] of Ground.drains) { if (rand() > .30) continue; const l = rr(1.6, 4.5), w = rr(.7, 1.2), way = frame(x, z); mend('puddle', x - r.n[0] * (.45 + w / 2) + r.t[0] * rr(-1.5, 1.5), z - r.n[1] * (.45 + w / 2) + r.t[1] * rr(-1.5, 1.5), w, l, { way, over: 1 }); }
    // Paint over the asphalt patch at (6.3, 263.2). Rejecting it would move repairs all over town.
    // Third across King: white ends and a yellow centre dash on each bar, with the rails clear (data/out_thirdpaint.md).
    for (const [z, n] of [[232, 9], [263, 6]]) for (let i = 0; i < n; i++) {
      const a = z + i * 1.524 - .305, b = a + .61;
      mark(3, [7.2, a], [7.2, b], 2.64, .4, 0, 0, 'colour lanes');
      for (const x of [5.75, 8.65]) mark(1, [x, a], [x, b], .15, .4, 0, 0, 'lines');
      mark(2, [7.2, a], [7.2, b], .10, .4, 0, 0, 'lines', .026);
    }
    // ---------- road, in 8 m cells cut along streets, paving jobs, the middle between two lanes and the edges of patches; left out where the sidewalk hides it.
    // uv: metres from the middle of the lane, how much traffic (over 1 where cars stand at a light); across and along a patch, -1 to 1. Alpha: 0 to 199 how worn, from 200 a patch
    const segs = new Grid(8); for (const L of lanes) { const P = simplify(L.P, .06), long = P.reduce((v, p, i) => i ? v + span(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0); let s = 0; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = span(b[0] - a[0], b[1] - a[1]), from = s; s += l; if (l < .3) continue; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; if (!inPlay(x, z, 90)) continue; const g = { a, t, l, from, long, n: [-t[1], t[0]], q: Math.abs(t[1]) > .72 ? 1 : 0 }; for (let k = 0, m = Math.ceil(l / 8); k <= m; k++) { const X = a[0] + t[0] * l * k / m, Z = a[1] + t[1] * l * k / m; segs.add(X - 5, Z - 5, X + 5, Z + 5, g); } } }
    const across = (g, x, z) => (x - g.a[0]) * g.n[0] + (z - g.a[1]) * g.n[1];
    const laneAt = (x, z, q) => { // the lane whose middle is nearest, within 5.5 m; q: only those along (0) or across (1) the map
      let b = null, m = 5.5 * 5.5;
      for (const g of segs.at(x, z)) {
        if (q >= 0 && g.q !== q) continue;
        const dx = x - g.a[0], dz = z - g.a[1], u = dx * g.t[0] + dz * g.t[1], o = dx * g.n[0] + dz * g.n[1], v = u < 0 ? u : u > g.l ? u - g.l : 0, e = o * o + v * v;
        if (e < m - 1e-6) { m = e; b = g; }
      }
      return b;
    };
    const stopG = new Grid(12); for (const q of Ground.stops) stopG.add(q[0] - 31, q[1] - 31, q[0] + 31, q[1] + 31, q);
    const crowd = (x, z, t) => { let v = 1; for (const q of stopG.at(x, z)) { const dx = q[0] - x, dz = q[1] - z; if (dx * dx + dz * dz > 900) continue; const u = dx * t[0] + dz * t[1], o = Math.abs(dx * t[1] - dz * t[0]); if (u > -3 && o < 2.2) v = Math.max(v, 1 + clamp(1 - u / 28, 0, 1)); } return v; };
    Ground.low.clear(); const patchG = new Grid(8); for (const p of mended) { const [e, g] = reach(p); patchG.add(p.x - e, p.z - g, p.x + e, p.z + g, p); }
    const plainRoad = (x, z) => [9, 0, ...along2(1, x, z)];
    const WIDE = [7, 13]; // the half size (steps of 5 and 10 cm) travels in the same number as the place: so many metres apart that neither can be mistaken for the other
    const emit = (P, g, pt) => {
      const m = mid(P), ax = frame(m[0], m[1]), traffic = (x, z) => { if (!g) return 0; const s = g.from + (x - g.a[0]) * g.t[0] + (z - g.a[1]) * g.t[1]; return crowd(x, z, g.t) * clamp(Math.min(s, g.long - s) / 9, 0, 1); }; // the tracks of a lane fade in and out at its ends
      if (!pt) return fill('road', P, 0, (x, z) => [g ? across(g, x, z) : 9, traffic(x, z), ...along2(ax, x, z)], blockAt(m[0], m[1]) ? asphalt(m[0], m[1]) : asphalt, 2 * Math.round(99 * worn(m[0], m[1])) + (ax ? 0 : 1), 'road');
      P = P.map(([x, z]) => { const e = .002 / (span(x - m[0], z - m[1]) || 1); return [x + (x - m[0]) * e, z + (z - m[1]) * e]; }); // a hair larger, so that no light comes through where three pieces meet
      const k = [Math.round(pt.w / .1) * WIDE[0], Math.round(pt.l / .2) * WIDE[1]], bad = 4 * Math.round(31 * pt.bad), T = [code(pt.size), GREY(tone(pt.x, pt.z))[1], code(pt.own)];
      fill('road', P, 0, (x, z) => { const dx = x - pt.x, dz = z - pt.z; return [g ? across(g, x, z) : 9, traffic(x, z) + bad, dx * pt.n[0] + dz * pt.n[1] + k[0], dx * pt.t[0] + dz * pt.t[1] + k[1]]; }, T, 200 + 3 * pt.what + pt.way, 'road');
    };
    // cut where another lane is nearer, or the band of oil in the middle of one lane would end at a false edge. Gives every piece with its lane to f
    const inLanes = (P, q, f, n = 7) => {
      const c = mid(P), g = laneAt(c[0], c[1], q);
      if (g && n) for (let k = 0; k < 2 * P.length; k++) { // the corners, then the middles of the sides
        const i = k >> 1, a = P[i], b = P[(i + 1) % P.length], x = k & 1 ? (a[0] + b[0]) / 2 : a[0], z = k & 1 ? (a[1] + b[1]) / 2 : a[1];
        const h = laneAt(x, z, g.q); if (!h || h === g) continue;
        const same = g.t[0] * h.t[0] + g.t[1] * h.t[1] > 0 ? 1 : -1, u = across(g, x, z), w = across(h, x, z) * same; if (Math.abs(Math.abs(u) - Math.abs(w)) < .02) continue;
        const between = u * w < 0 || Math.abs(u - w) > .8; // two lines are as far from both lanes: one halfway between them, one through the place where they cross
        for (let m = between ? 1 : -1, t = 0; t < 2; t++, m = -m) {
          const A = g.n[0] + m * same * h.n[0], B = g.n[1] + m * same * h.n[1], K = -(g.a[0] * g.n[0] + g.a[1] * g.n[1]) - m * same * (h.a[0] * h.n[0] + h.a[1] * h.n[1]), l = span(A, B); if (l < .004) continue;
          const [d, e] = cut(P, A / l, B / l, K / l); if (d && e && Math.abs(area(d)) > .02 && Math.abs(area(e)) > .02) { inLanes(d, q, f, n - 1); inLanes(e, q, f, n - 1); return; }
        }
      }
      f(P, g);
    };
    const roadPoly = P => { // split where a street or a paving job ends, then round the patches
      let L = [P]; const by = (a, b, c, test) => { const o = []; for (const q of L) { if (test && !test(mid(q))) { o.push(q); continue; } for (const r of cut(q, a, b, c)) if (r && Math.abs(area(r)) > 1e-3) o.push(r); } L = o; }, c = mid(P), s = 9;
      for (const b of BLOCKS) if (c[0] > b[0] - s && c[0] < b[1] + s && c[1] > b[2] - s && c[1] < b[3] + s) { const X = m => m[0] > b[0] - .01 && m[0] < b[1] + .01, Z = m => m[1] > b[2] - .01 && m[1] < b[3] + .01; by(1, 0, -b[0], Z); by(1, 0, -b[1], Z); by(0, 1, -b[2], X); by(0, 1, -b[3], X); }
      for (const [k, a, b] of SX) if (c[0] > a - s && c[0] < b + s) for (const q of CUTX[k]) if (Math.abs(c[1] - q) < s) by(0, 1, -q, m => m[0] > a && m[0] < b); if (c[0] < 300) for (const [k, a, b] of SZ) if (c[1] > a - s && c[1] < b + s) for (const q of CUTZ[k]) if (Math.abs(c[0] - q) < s) by(1, 0, -q, m => m[1] > a && m[1] < b);
      for (const q of L) {
        const m0 = mid(q), J = joint(m0[0], m0[1]) ? 1 : -1, near = new Set(patchG.at(m0[0], m0[1])); for (const p of q) for (const o of patchG.at(p[0], p[1])) near.add(o);
        inLanes(q, J, (P, g) => { // lanes first, then the repairs: a patch in one lane leaves the others whole
          let rest = [P];
          for (const p of near) {
            const w = p.n, u0 = p.x * p.t[0] + p.z * p.t[1], v0 = p.x * w[0] + p.z * w[1], o = [];
            for (const whole of rest) {
              let r = whole; const out = [];
              for (const [n, e, side] of [[p.t, p.l / 2 - u0, 0], [p.t, -p.l / 2 - u0, 1], [w, p.w / 2 - v0, 0], [w, -p.w / 2 - v0, 1]]) { const h = cut(r, n[0], n[1], e); if (h[side]) out.push(h[side]); r = h[1 - side]; if (!r) break; }
              if (!r || Math.abs(area(r)) <= 1e-3) { o.push(whole); continue; } // it does not reach in here: nothing is cut
              emit(r, g, p); o.push(...out);
            }
            rest = o;
          }
          for (const r of rest) if (Math.abs(area(r)) > 1e-4) emit(r, g, null);
        });
      }
    };
    yield; if (!lists) for (let j = 0; j < G.m - 1; j++) for (let i = 0; i < G.n - 1; i++) {
      if (!(i & 15)) yield; if (d.landcell && d.landcell[j * (G.n - 1) + i] !== 1) continue; const x = G.x0 + i * G.s, z = G.z0 + j * G.s, s = G.s; let hid = inPlay(x + 4, z + 4, 0);
      if (hid) for (const st of [2, .5]) { for (let a = 0; hid && a <= s; a += st) for (let b = 0; b <= s; b += st) if (!surf(x + a, z + b)) { hid = false; break; } if (!hid) break; } if (hid) { count('road cells hidden', 1); continue; }
      if (!inPlay(x + 4, z + 4, 24)) { // out of reach: join cells into long strips where they are nearly flat
        let n = 1; const lin = m => { for (const z0 of [z, z + s]) { const y0 = City.h(x, z0), y1 = City.h(x + m * s, z0); for (let a = 1; a < m; a++) if (Math.abs(City.h(x + a * s, z0) - y0 - (y1 - y0) * a / m) > .04) return false; } return true; };
        while (n < 8 && i + n < G.n - 1 && (!d.landcell || d.landcell[j * (G.n - 1) + i + n] === 1) && !inPlay(x + n * s + 4, z + 4, 24) && lin(n + 1)) n++;
        fill('road', [[x, z], [x, z + s], [x + n * s, z + s], [x + n * s, z]], 0, plainRoad, asphalt, 114, 'road far'); i += n - 1; continue;
      }
      const q = sub[j * G.n + i], e = s / q; for (let a = 0; a < q; a++) for (let b = 0; b < q; b++) { const X = x + a * e, Z = z + b * e; if (q === 1 && flat([[X, Z], [X, Z + e], [X + e, Z + e], [X + e, Z]], .002)) { roadPoly([[X, Z], [X, Z + e], [X + e, Z + e], [X + e, Z]]); continue; } roadPoly([[X, Z], [X, Z + e], [X + e, Z]]); roadPoly([[X + e, Z], [X, Z + e], [X + e, Z + e]]); }
    }
    if (d.shoretri && !lists) yield* eachTriY(d.shoretri, P => lay('road', P, 0, plainRoad, asphalt, 114, 'road'));

    { const pits = (d.trees || []).map(q => [C(q[0]), C(q[1])]), spray = (x, z, a, l, up, c, plain) => { const t = [Math.cos(a), Math.sin(a)], p = [-t[1], t[0]], P = [[0, -.36], [l, -.36], [l, .36], [0, .36]].map(([s, u]) => [x + t[0] * s + p[0] * u, z + t[1] * s + p[1] * u]); const col = [150 + 100 * rand(), c * 40, plain ? 128 : rand() < .4 ? 255 : 0]; if (pits.some(q => Math.abs(q[0] - x - t[0] * l / 2) < l / 2 + 1.5 && Math.abs(q[1] - z - t[1] * l / 2) < l / 2 + 1.5)) return; /* nobody sprays on the earth of a tree */ lay('wear', P, up, (u, v) => [(u - x) * p[0] + (v - z) * p[1], (u - x) * t[0] + (v - z) * t[1], .36, l], col, 8, 'utility marks', .02); };
      for (const [x, z, R] of sprayed) lay('wear', [[x - R, z - R], [x - R, z + R], [x + R, z + R], [x + R, z - R]], .014, (u, v) => [u - x, v - z + R, R, 2 * R], [235, 40, 64], 8, 'utility marks', .02); // somebody has sprayed a ring round the hole, so that it gets mended, or at least seen
      for (const r of runs) { const mend = worn(r.a[0] - r.n[0] * 3, r.a[1] - r.n[1] * 3); if (r.src || r.l < 30 || hash(r.a[0], r.a[1]) < .5 - .4 * mend) continue; const n = 1 + (r.l / 70 * (1 + mend) | 0); for (let i = 0; i < n; i++) { const s = rr(6, r.l - 6), c = [0, 1, 1, 2, 3, 4, 4][rand() * 7 | 0], on = rand() < .4, v = on ? rr(.7, 1.6) : -rr(1.4, 4), x = r.a[0] + r.t[0] * s + r.n[0] * v, z = r.a[1] + r.t[1] * s + r.n[1] * v; if (!inPlay(x, z) || wet(r.a[0] + r.t[0] * s, r.a[1] + r.t[1] * s) || (on ? surf(x, z) !== 1 : !isRoad(x, z))) continue; const a = Math.atan2(r.t[1], r.t[0]) + (rand() < .3 ? 1.57 : 0); for (let q = 0; q < 1 + rand() * 2; q++) spray(x + r.t[0] * q * 2.3 + r.n[0] * q * .1, z + r.t[1] * q * 2.3 + r.n[1] * q * .1, a + rr(-.08, .08), rr(.6, 1.7), on ? UP + .012 : .014, c); } }
      for (const p of mended) { if (p.what > 2 || p.bad < .3 || rand() > .05) continue; // the next hole that somebody means to dig: corners of a box beside an older repair, white or in the colour of the pipe
        const l = rr(1.2, 2.6), w = rr(.8, 1.3), far = (p.l + l) / 2 + rr(.4, 1.6), box = { ...p, x: p.x + p.t[0] * far, z: p.z + p.t[1] * far, l, w }, c = [0, 1, 4, 4][rand() * 4 | 0], a = Math.atan2(p.t[1], p.t[0]), at = (u, v) => [box.x + p.t[0] * u + p.n[0] * v, box.z + p.t[1] * u + p.n[1] * v];
        if (mendG.at(box.x, box.z).some(q => overlap(box, q)) || ![[-l, -w], [-l, w], [l, -w], [l, w]].every(([u, v]) => isRoad(...at(u / 2, v / 2)))) continue;
        for (const g of [-1, 1]) for (const e of [-1, 1]) { const k = rr(.30, .55); spray(...at(g > 0 ? l / 2 - k : -l / 2, e * w / 2), a, k, .014, c, 1); spray(...at(g * l / 2, e > 0 ? w / 2 - k : -w / 2), Math.atan2(p.n[1], p.n[0]), k, .014, c, 1); } } }
    // seams where one paving job meets the next, and tyre arcs in the junctions
    yield; for (const [k, a, b] of SX) for (const q of [...CUTX[k], ...SZ.flatMap(s => [s[1], s[2]])]) wstrip([a + .4, q], [b - .4, q], .03, .014, 3, .42, 0, 'seams'); for (const [k, a, b] of SZ) for (const q of CUTZ[k]) wstrip([q, a + .4], [q, b - .4], .03, .014, 3, .42, 0, 'seams');
    yield; for (const [x, z, t] of d.sig) if (t === 0) for (let i = 0; i < 6; i++) { const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1, r = rr(6.5, 11), cx = x + sx * rr(9, 11), cz = z + sz * rr(9, 11); let p = null; for (let q = 0; q <= 8; q++) { const a = q / 8 * 1.5708, n = [cx - sx * Math.cos(a) * r, cz - sz * Math.sin(a) * r]; if (p && isRoad(...n) && isRoad(...p)) wstrip(p, n, .14, .013, 5, rr(.18, .4), q, 'arcs'); p = n; } }
    yield; for (const [x, z] of Ground.stops) { const g = laneAt(x, z, -1); if (!g || rand() < .62) continue; const l = rr(2.5, 8), from = rr(1, 7), o = across(g, x, z), str = rr(.35, .8); for (const w of [-.8, .8]) { const at = u => [x - g.t[0] * u - g.n[0] * (o - w), z - g.t[1] * u - g.n[1] * (o - w)], a = at(from + l), b = at(from + rr(0, .5)); if (isRoad(...a) && isRoad(...b)) wstrip(a, b, .11, .013, 5, str, 0, 'skids'); } } // someone braked hard here
    for (const [x, z, R] of [[-279, -256, 5.2], [770, -266, 4.6]]) for (const w of [0, 1.5]) { // circles at night, by people who are not from here
      const N = 60, turn = q => q / N * 11.5 + w * .25, wide = q => R + w + .9 * Math.sin(turn(q) * .55), at = (q, e) => [x + q * .04 + Math.cos(turn(q)) * (wide(q) + e), z + Math.sin(turn(q)) * (wide(q) + e)];
      for (let q = 0; q < N; q++) { const P = [at(q, -.11), at(q, .11), at(q + 1, .11), at(q + 1, -.11)]; if (!P.every(p => isRoad(...p))) continue; const a = at(q, 0), b = at(q + 1, 0), l = span(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; wear(P, .013, (u, v) => [(u - a[0]) * n[0] + (v - a[1]) * n[1], q * l, .11, N * l], 5, .42 + .3 * Math.sin(turn(q) * 1.7), 'arcs'); }
    }
    yield; for (const [x, z, r] of Ground.drains || []) { const w = rr(.9, 1.8), a = rr(-.3, .3), c = [x + r.t[0] * a, z + r.t[1] * a]; wear([[-w * 1.7, -.55], [w * 1.7, -.55], [w * 1.7, .5], [-w * 1.7, .5]].map(([s, v]) => [c[0] + r.t[0] * s - r.n[0] * v, c[1] + r.t[1] * s - r.n[1] * v]), .018, (u, v) => [((u - c[0]) * r.t[0] + (v - c[1]) * r.t[1]) / w / 1.7, ((u - c[0]) * -r.n[0] + (v - c[1]) * -r.n[1]) / .55, 1, 0], 6, rr(.3, .6), 'damp'); }

    yield; { // from here on City.ground is the height of what is drawn, for feet, wheels and bases: the same triangles, what the survey laid on the pavement, the park's planks and mounds, and the podium courtyards
      { const lays = (j0, j1) => { for (let j = j0; j < j1; j++) for (let i = 0; i < 3000; i++) if (cg[j * 3000 + i]) City.setLayer(cbx + i / 2, cbz + j / 2); }; for (let j = 0; j < 1520; j += 128) { yield; lays(j, Math.min(1520, j + 128)); } } // surveyed paving: 1.5 cm proud
      for (const q of [d.sf.path, d.sf.play]) eachTri(q, P => { const X = P.map(p => p[0]), Z = P.map(p => p[1]); for (let x = Math.ceil(Math.min(...X) * 2) / 2; x <= Math.max(...X); x += .5) for (let z = Math.ceil(Math.min(...Z) * 2) / 2; z <= Math.max(...Z); z += .5) { let n = 0, m = 0; for (let k = 0; k < 3; k++) { const a = P[k], b = P[(k + 1) % 3], c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]); c > 0 ? n++ : m++; } if (!n || !m) City.setLayer(x, z); } });
      above = { decks: podiums.map(({ L, y }) => { const X = L.map(p => p[0]), Z = L.map(p => p[1]); return { L, y, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; }), M: (d.planks || []).length ? Ground.berms : [] }; underfoot();
    }
    yield; shoreline(d, kit, wet); yield; for (const k in SURVEY) SURVEY[k].at = SURVEY[k].inv = SURVEY[k].dir = null; for (const a of [cg, bg, deep]) City.free(a); for (const g of [ink, laneG, segG, runG]) g.m.clear(); /* the plans the streets were drawn from, 13 MB: the functions that stay would hold on to them for good */
    if (lists) { bufs = null; parts = null; } Ground.stats = { ms: Math.round(performance.now() - T0) };
  };

  // ---------- seawall and railing, docks, pools. The wall also keeps cars out of the bay
  function shoreline(d, kit) {
    const { cyl, shade, H, addSeg } = kit; if (!d.shore) return;
    const h = City.h, wl = (window.Water && Water.level !== undefined ? Water.level : -.4), cope = [178, 173, 163], face = [132, 127, 117], rl = H('#4b5357');
    const quad = (B, P, n, uv, c, k) => { const id = P.map((p, i) => B.v(...p, n, uv[i], c, k)); B.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); count('seawall', 2); };
    // from the ferry side of the ballpark to the bridge the rail is pale steel with five bars, elsewhere dark with four
    const pale = (d.site.lines || []).filter(q => /five horizontal bars/.test(q.note)).flatMap(q => q.p.slice(1).map((b, i) => [...q.p[i], ...b])), isPale = (x, z) => pale.some(([ax, az, bx, bz]) => { const X = bx - ax, Z = bz - az, t = clamp(((x - ax) * X + (z - az) * Z) / (X * X + Z * Z), 0, 1); return span(x - ax - X * t, z - az - Z * t) < 2; });
    for (const L of d.shore) { let s = 0; for (let i = 0; i + 3 < L.length; i += 2) {
      const x1 = C(L[i]), z1 = C(L[i + 1]), x2 = C(L[i + 2]), z2 = C(L[i + 3]), l = span(x2 - x1, z2 - z1); if (l < .05) continue; let nx = (z2 - z1) / l, nz = -(x2 - x1) / l; const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2; if (City.surf(mx + nx * .8, mz + nz * .8)) { nx = -nx; nz = -nz; } const n = Math.max(1, Math.round(l / 12)); // n points to the water
      for (let k = 0; k < n; k++) {
        let a = [x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n], b = [x1 + (x2 - x1) * (k + 1) / n, z1 + (z2 - z1) * (k + 1) / n], u0 = s + l * k / n, u1 = s + l * (k + 1) / n; if ((b[0] - a[0]) * nz - (b[1] - a[1]) * nx < 0) { [a, b] = [b, a]; [u0, u1] = [u1, u0]; }
        const ya = ht(...a) + .15, yb = ht(...b) + .15, B = buf('walk', ...a), P = (p, y, o) => [p[0] + nx * o, y, p[1] + nz * o], W = .36, T = .26; // coping: 0.45 m wide, 0.26 m high, over a stained concrete wall
        quad(buf('grass', ...a), [P(b, wl - 1.2, 0), P(a, wl - 1.2, 0), P(a, ya, 0), P(b, yb, 0)], [nx, 0, nz], [[u1, wl - 1.2 - yb, 0, 0], [u0, wl - 1.2 - ya, 0, 0], [u0, 0, 0, 0], [u1, 0, 0, 0]], face, 27);
        quad(B, [P(b, yb - .1, .09), P(a, ya - .1, .09), P(a, ya + T, .09), P(b, yb + T, .09)], [nx, .1, nz], [[u1, .1, .1, 0], [u0, .1, .1, 0], [u0, 1, 1, 0], [u1, 1, 1, 0]], cope, 24); quad(B, [P(b, yb + T, .09), P(a, ya + T, .09), P(a, ya + T, -W), P(b, yb + T, -W)], [0, 1, 0], [[u1, 1.1, 1.1, 0], [u0, 1.1, 1.1, 0], [u0, 1.3, 1.3, 0], [u1, 1.3, 1.3, 0]], cope, 24); quad(B, [P(a, ya - .02, -W), P(b, yb - .02, -W), P(b, yb + T, -W), P(a, ya + T, -W)], [-nx, .1, -nz], [[u0, .1, .1, 0], [u1, .1, .1, 0], [u1, 1, 1, 0], [u0, 1, 1, 0]], cope, 24);
        if (a[0] > 1040 || a[1] < -320 || a[1] > 330) continue; const K = kit.buf('plain', ...a), o = -.12, p = P(a, ya + T, o), q = P(b, yb + T, o); light = isPale(...mid([a, b])), c = light ? H('#868d8f') : rl; cyl(K, p, [p[0], p[1] + .86, p[2]], .034, .034, 6, c, false); for (const u of light ? [.12, .30, .48, .66, .84] : [.22, .42, .62, .84]) cyl(K, [p[0], p[1] + u, p[2]], [q[0], q[1] + u, q[2]], u > .8 ? .03 : .014, u > .8 ? .03 : .014, u > .8 ? 6 : 4, c, false);
      }
      addSeg(x1, z1, x2, z2, 4); s += l;
    } }
    const [V, I] = d.docks; for (let i = 0; i < I.length; i += 3) { const P = [0, 1, 2].map(q => [C(V[I[i + q] * 2]), C(V[I[i + q] * 2 + 1])]), B = buf('grass', ...P[0]), id = P.map(p => B.v(p[0], wl + .55, p[1], [0, 1, 0], [p[0], p[1], 0, 0], [158, 146, 126], 16)); B.i.push(...id); count('docks', 1); }
    for (const L of d.pool || []) { // tiled basin seen through clear water, with a pale coping
      const P = []; for (let i = 0; i < L.length - 2; i += 2) P.push([C(L[i]), C(L[i + 1])]); if (P.length < 3) continue; const c = mid(P), y = h(...c) + .19, B = buf('walk', ...c), Bp = buf('grass', ...c), up = [0, 1, 0], m = Bp.v(c[0], y, c[1], up, [c[0], c[1], 1, 0], [120, 196, 205], 15), s = area(P) > 0 ? 1 : -1, ring = P.map(p => Bp.v(p[0], y, p[1], up, [p[0], p[1], 0, 0], [120, 196, 205], 15)), O = P.map(p => { const e = span(p[0] - c[0], p[1] - c[1]), k = 1 + .5 / e; return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]; });
      P.forEach((p, i) => { const j = (i + 1) % P.length; s > 0 ? Bp.i.push(m, ring[i], ring[j]) : Bp.i.push(m, ring[j], ring[i]); const v = [p, P[j], O[j], O[i]].map((q, k) => B.v(q[0], y + .035, q[1], up, [q[0], q[1], .4, 0], [206, 200, 188], 11)); s > 0 ? B.i.push(v[0], v[2], v[1], v[0], v[3], v[2]) : B.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); count('pools', 3); });
    }
  }

  // The street is drying in patches. Read the existing noise tile twice over: once here for
  // the tyres and once in gRain for the picture. Use the chip's half-pixel convention, also
  // across the seam on the negative side of the origin. No separate map or worker payload.
  let rainTile = null;
  const waterAt = (x, z) => {
    const i = ((z & 255) * 256 + (x & 255)) * 4;
    return (.50 * rainTile[i] + .12 * rainTile[i + 1] + .38 * rainTile[i + 2]) / 255;
  };
  Ground.wet = (x, z) => {
    if (!rainTile) return 0;
    const u = x * 10 + z * 3 - .5, v = z * 11 - x * 3 - .5, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const a = waterAt(i, j) * (1 - s) + waterAt(i + 1, j) * s, b = waterAt(i, j + 1) * (1 - s) + waterAt(i + 1, j + 1) * s;
    const q = clamp((a * (1 - t) + b * t - .31) / .37, 0, 1);
    return .12 + .88 * q * q * (3 - 2 * q);
  };

  // ---------- textures: r, g smooth noise, b medium noise, a fine white noise; all tile
  function noiseTex(dev) {
    const N = 256, out = new Uint8Array(N * N * 4), f = (base, oct, c, gain) => { const v = new Float32Array(N * N); let amp = 1, tot = 0; for (let o = 0, m = base; o < oct && m <= N; o++, m *= 2, amp *= gain) { const L = new Float32Array(m * m).map(() => rand()); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * m / N, w = y * m / N, a = u | 0, b = w | 0, p = u - a, q = w - b, s = p * p * (3 - 2 * p), t = q * q * (3 - 2 * q), a1 = (a + 1) % m, b1 = (b + 1) % m; v[y * N + x] += amp * ((L[b * m + a] * (1 - s) + L[b * m + a1] * s) * (1 - t) + (L[b1 * m + a] * (1 - s) + L[b1 * m + a1] * s) * t); } tot += amp; } let lo = 1e9, hi = -1e9; for (const q of v) { lo = Math.min(lo, q); hi = Math.max(hi, q); } for (let i = 0; i < N * N; i++) out[i * 4 + c] = 255 * (v[i] - lo) / (hi - lo); };
    f(4, 6, 0, .55); f(4, 5, 1, .6); f(16, 4, 2, .7); f(128, 2, 3, 1);
    const t = new pc.Texture(dev, { name: 'groundNoise', width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: 4, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT });
    const bytes = t.lock(); bytes.set(out); rainTile = window.SOMA_WET ? bytes : null; t.unlock(); return t;
  }

  // ---------- shaders. Each works out colour, normal and gloss together in getAlbedo; the other chunks hand the results on.
  // What costs a phone most is here: half of an upright picture is road. Road, paint and pavement make three texture reads each, grass and the rare surfaces six. What changes slowly (paving
  // years, condition, traffic, patches, large soft blotches) comes with the corners of the triangles
  const HEAD = `
    uniform vec3 material_diffuse; uniform sampler2D gd_noise; uniform sampler2D gd_road; uniform sampler2D gd_map; vec3 gN; float gG; float gA = 1.0; // slope, shine, how much of the sky is seen
    vec2 gHash(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
    float gKind() { return floor(vVertexColor.a * 255.0 + 0.5); }
    // how much of the finest grain a pixel of px metres can show: some twelve metres round the eye. Only there it is read
    float gNear(float px) { return 1.0 - smoothstep(0.0060, 0.0240, px); }
    // Rain (weather.js). Water fills the pores: what is rough and drinks it, soak, falls to little more than half its light; its lumps drown and it shines. In the hollows it stands as a film
    uniform float wx_wet;
    void gWet(vec2 p, float px, float soak, inout vec3 c) {
      if (wx_wet <= 0.0) return;
      vec4 n = textureLod(gd_noise, p * vec2(0.023, 0.019) + 0.7, 0.0), k = textureLod(gd_noise, p * 0.21 + 0.1, max(0.0, log2(px * 54.0)));
      float film = wx_wet * smoothstep(0.51, 0.58, n.r * 0.50 + n.b * 0.25 + k.b * 0.25);
      c *= (1.0 - soak * wx_wet) * (1.0 - 0.20 * film);
      gG = mix(mix(gG, 0.70, 0.85 * wx_wet), 0.97, film);
      gN *= (1.0 - 0.50 * wx_wet) * (1.0 - 0.97 * film);
    }`;
  // One more read of groundNoise after rain. It is fixed to the city so it meets itself at
  // painted lines, patches and the edges of tiles. Blur the field when one pixel covers many
  // stones. The amounts, shine and drying rates here are artistic choices.
  const RAIN = `
    uniform float gd_rain;
    float gBasin;
    float gRain(vec2 p, float px) {
      vec3 n = textureLod(gd_noise, mat2(10.0, -3.0, 3.0, 11.0) * p / 256.0, log2(max(1.0, px * 10.0))).rgb;
      // The two longer waves describe depressions several metres across. The finer blue
      // channel still matters at the contact patch, but not every wet stone holds a pool.
      gBasin = 0.12 + 0.88 * smoothstep(0.31, 0.68, dot(n.rg, vec2(0.75, 0.25)));
      return 0.12 + 0.88 * smoothstep(0.31, 0.68, dot(n, vec3(0.50, 0.12, 0.38)));
    }
    float gTrack, gRunoff;
    void gWater(inout vec3 albedo, float damp, float pool, float darken) {
      // Water soaks into the stone first, then covers its peaks. A pool has a horizontal
      // surface even on a crowned road. Preserve the pools already drawn in real hollows.
      // Grit still stands above a shallow rim. Delay the mirror finish and the flattening
      // of the surface there, leaving both the dry stone and the deep centre unchanged.
      float film = max(pool * (0.65 + 0.35 * pool), smoothstep(0.78, 0.93, gG));
      albedo *= (1.0 - damp * darken) * (1.0 - 0.16 * pool);
      gN = mix(gN * (1.0 - 0.72 * damp), vec3(0.0, 1.0, 0.0) - dVertexNormalW, 0.98 * film);
      gG = max(gG, mix(0.20 + 0.39 * damp, 0.93, film));
    }`;
  // The paint and glass already have a moving picture of this block (look.js). Reuse it for
  // the street, correcting for where it was taken. Below the surface the picture gives way
  // to the local light, as it does far away. The engine takes care of the Fresnel term.
  const RAIN_MIRROR = `
      if (gd_rain > 0.5) {
        vec3 o = vPositionW - mir_now + mir_off;
        float dist = length(o), weight = smoothstep(0.30, 0.76, gloss) * (1.0 - smoothstep(13.0, 46.0, dist));
        if (weight > 0.0) {
          // A film broken by grit blurs the street. Only standing water sees distinct windows.
          float span = 14.0 + 0.4 * dist, blur = 4.2 - 2.8 * smoothstep(0.42, 0.94, gloss);
          vec3 seen = textureLod(mir_map, o + r * span, blur).rgb;
          vec3 street = processEnvironment(seen * seen * 8.0);
          c = mix(c, street, 0.93 * weight);
        }
        return c;
      }`;
  // gd_road, gd_map (walk): r brightness, gb slope, a shine (textures.js, pack)
  // What the years have done to the roadway, drawn only where a piece of road is marked for it (Ground.build, MENDED). The mark sits in the corners of the triangles:
  //   alpha 200 + 3 * what + which way the street runs (0 along z, 1 along x, 2 the slant)     uv1  metres from the middle, across and along, and the half size (see WIDE)
  //   red  how bright the patch is, 1/2 = like the street; or how wide the pothole     blue  a number of its own     uv0.y  traffic + 4 * how worn the block is
  const BROKEN = `
  #ifndef GD_PAINT
    uniform sampler2D gd_crack; uniform vec3 gd_sun;
    vec2 gTurn(vec2 v, float way) { return way < 0.5 ? v : way < 1.5 ? v.yx : vec2(dot(v, vec2(0.663, 0.749)), dot(v, vec2(-0.749, 0.663))); } // from the world to the street and
    vec2 gBack(vec2 v, float way) { return way < 0.5 ? v : way < 1.5 ? v.yx : vec2(dot(v, vec2(0.663, -0.749)), dot(v, vec2(0.749, 0.663))); } // back
    // a pothole: how far inside its rim, metres
    float gRim(vec2 l, float r, float own) { vec3 n = textureLod(gd_noise, l * 0.55 + own * 7.3, 0.0).rgb, f = textureLod(gd_noise, l * 1.7 + own * 3.1, 1.6).rgb; return r * (1.0 + (n.r - 0.5) * 1.1) - length(l * vec2(1.0, 0.76)) + (n.b - 0.5) * 0.17 * r / 0.3 + (f.b - 0.5) * 0.070 + (f.r - 0.5) * 0.030; }
    // how deep it is there, metres: the top layer breaks away first and leaves a step, below lies what the street was built on
    float gPit(vec2 l, float r, float own, float soft) {
      vec3 n = textureLod(gd_noise, l * 0.62 + own * 11.9, 0.0).rgb; float e = gRim(l, r, own), a = own * 40.0; vec2 k = l - r * (0.15 + 0.35 * fract(own * 5.7)) * vec2(cos(a), sin(a)); // the deeper part lies to one side
      float e2 = min(e - 0.01, r * (0.72 + (n.g - 0.5) * 1.0) - length(k * vec2(1.0, 0.8)) + (n.b - 0.5) * 0.09);
      return (0.020 + 0.026 * r) * smoothstep(-soft, 0.022 + soft, e) + (0.032 + 0.054 * r) * smoothstep(-soft, 0.05 + 0.30 * r + soft, e2) + (n.b - 0.5) * 0.008 * smoothstep(0.0, 0.03, e);
    }
    void broken(float what, float way, vec2 l, vec2 hs, float own, float size, float px, vec2 q, vec2 qx, vec2 qy, vec4 b, vec4 c, vec3 grit, float fine, float bad, inout vec3 tone, inout float lum, inout float m, inout vec2 g, inout float shine) {
      vec2 room = hs - abs(l), off = l * vec2(1.0, 0.58) / max(length(l * vec2(1.0, 0.58)), 0.01); float pw = px * 0.6 + 0.0015;
      if (what < 6.5) { // the skin of the road: fine net in the wheel tracks, open cracks far apart, or the same run full of tar
        if (what < 5.5) {
          float edge = min(room.x * 1.6, room.y * 0.7) + (b.b - 0.5) * 0.30 + (b.a - 0.5) * 0.12, mk = smoothstep(0.02, 0.42, edge), net = 0.34 + 0.10 * own, far = smoothstep(0.010, 0.045, px); vec4 n = textureGrad(gd_crack, q * net + own * 3.7, qx * net, qy * net);
          float d = n.r * 0.012 / net + (c.a - 0.5) * 0.005, w = mk * (0.0015 + 0.0042 * smoothstep(0.30, 0.75, b.a)) + 0.0001, line = clamp((w - d) / pw + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / pw + 0.25) * step(0.001, mk);
          float gone = mk * smoothstep(0.52, 0.30, n.a * 0.6 + b.r * 0.5 + c.b * 0.25), ck = max(mix(line, 0.17 * mk, far), gone * 0.55 * (1.0 - 0.6 * far)); // where three cracks meet the corners come off
          m *= (1.0 + (n.b - 0.5) * 0.34 * mk * (1.0 - 0.5 * far)) * (1.0 + 0.16 * mk * (b.r - 0.35)) * (1.0 - 0.74 * ck); g += (n.gb - 0.5) * 0.16 * mk * (1.0 - far); shine *= 1.0 - 0.7 * ck;
          tone = mix(tone, tone * vec3(1.10, 1.0, 0.86), 0.5 * mk * b.g); // fines washed up from below
        } else { // one crack that wanders along the lane, with two that leave it sideways. Each grows thin before it ends
          vec4 u = textureLod(gd_noise, vec2(l.y * 0.031 + own * 5.3, own), 0.0), v = textureLod(gd_noise, vec2(own, l.y * 0.21 + own), 0.0), o = textureLod(gd_noise, vec2(l.x * 0.16 + own * 3.1, own * 2.7), 0.0);
          float x0 = (u.r - 0.5) * 1.5 * hs.x + (v.b - 0.5) * 0.30 + (c.r - 0.5) * 0.02, side = l.x - x0, thick = size > 0.5 ? 0.006 + 0.012 * v.r + 0.008 * c.g : 0.003 + 0.004 * v.r, w1 = thick * smoothstep(0.0, 1.4, room.y);
          vec2 at = hs.y * (vec2(0.15, -0.25) + 0.5 * vec2(own, -fract(own * 7.0))), away = l.y - at - (o.b - 0.5) * 0.5 - (o.r - 0.5) * 0.9 - (c.g - 0.5) * 0.02, w2 = thick * 0.8 * smoothstep(0.0, 0.8, room.x) * smoothstep(-0.02, 0.02, vec2(side, -side));
          vec3 d = abs(vec3(side, away)), w = vec3(w1, w2) + 0.0001, h = clamp((w - d) / pw + 0.5, 0.0, 1.0) * min(vec3(1.0), 2.0 * w / pw) * step(0.0005, w); float line = max(h.x, max(h.y, h.z));
          if (size > 0.5) { line *= smoothstep(0.22, 0.40, c.r * 0.55 + b.b * 0.45); tone = mix(tone, vec3(0.046, 0.048, 0.053), line * 0.86); m = mix(m, 1.0, line * 0.7); g *= 1.0 - 0.85 * line; shine = mix(shine, 0.36, line); } else { m *= 1.0 - 0.70 * line; shine *= 1.0 - line; }
        }
      } else if (what < 7.5) { // a hole, with the cracked skin round it that let the water in
        float e = gRim(l, size, own); vec4 n = textureGrad(gd_crack, q * 0.40 + own * 3.7, qx * 0.40, qy * 0.40); float far = smoothstep(0.010, 0.045, px), sort_ = fract(own * 17.3), turn = own * 90.0, one = sort_ < 0.36 ? 0.0 : sort_ < 0.70 ? smoothstep(-0.10, 0.30, dot(l, vec2(cos(turn), sin(turn))) + (b.r - 0.5) * 0.5) : 1.0, mk = one * smoothstep(-0.35 - 0.7 * fract(own * 23.0) - 0.5 * size, -0.05, e + (b.b - 0.5) * 0.45) * smoothstep(0.0, 0.25, min(room.x, room.y));
        float w = 0.0018 + 0.0050 * mk, line = clamp((w - n.r * 0.030 - (c.a - 0.5) * 0.005) / pw + 0.5, 0.0, 1.0) * mk; m *= (1.0 + (n.b - 0.5) * 0.36 * mk * (1.0 - 0.5 * far)) * (1.0 - 0.74 * mix(line, 0.18 * mk, far)); g += (n.gb - 0.5) * 0.20 * mk * (1.0 - far);
        // chips and dust that the wheels have thrown out
        float big = smoothstep(0.40, 0.46, size), fan = smoothstep(-0.42 - 0.75 * big, 0.0, e + (b.b - 0.5) * 0.4 * big) * smoothstep(0.0, 0.3, min(room.x, room.y)), crumb = fan * smoothstep(0.62 - 0.12 * fan, 0.70 - 0.10 * fan, c.a * 0.7 + c.b * 0.45) * (1.0 - far); tone = mix(tone, vec3(0.105, 0.094, 0.078), fan * fan * (0.34 + 0.22 * b.r)); tone = mix(tone, mix(vec3(0.050), vec3(0.23, 0.21, 0.18), step(0.5, fract(c.a * 9.0))), 0.62 * crumb); g += (grit.bg - 0.5) * 0.5 * big * fan * fine; m *= 1.0 - 0.12 * smoothstep(-0.25, 0.0, e) * b.b;
        float pe = (abs(dot(off, qx)) + abs(dot(off, qy))) * 0.6 + 0.0015, in_ = clamp(e / pe + 0.5, 0.0, 1.0); if (in_ > 0.0) {
          vec3 V = vPositionW - view_position, N = dVertexNormalW; float down = max(0.02, -dot(V, N)); vec2 ray = gTurn((V + N * down).xz, way) / down, sun = gTurn(gd_sun.xz, way) / gd_sun.y; float soft = min(0.10, 0.45 * px), deep = 0.052 + 0.080 * size, s0 = 0.0, s = deep;
          for (int i = 1; i <= 12; i++) { float t = deep * float(i) / 12.0, over = t - gPit(l + ray * t, size, own, soft); if (over > 0.0) { for (int k = 0; k < 4; k++) { float h = 0.5 * (s0 + t); if (h > gPit(l + ray * h, size, own, soft)) t = h; else s0 = h; } s = t; break; } s0 = t; }
          vec2 at = l + ray * s; float h0 = gPit(at, size, own, soft), sx = gPit(at + vec2(0.012, 0.0), size, own, soft) - h0, sy = gPit(at + vec2(0.0, 0.012), size, own, soft) - h0, lit = 1.0;
          for (int i = 1; i <= 8; i++) { float up = h0 * (float(i) - 0.3) / 8.0; lit = min(lit, 1.0 - smoothstep(-0.001, 0.006 + 0.10 * up, h0 - up - gPit(at + sun * up, size, own, soft))); }
          vec3 rough = textureLod(gd_road, at * 0.13 + own, max(0.0, log2(px * 133.0))).rgb, chips = textureLod(gd_road, at.yx * 0.30 + own, max(0.0, log2(px * 307.0))).rgb, sand = textureLod(gd_noise, at * 1.9 + own, max(0.0, log2(px * 480.0))).rga; float low = smoothstep(0.35, 0.85, h0 / deep + (sand.r - 0.5) * 0.35), pool = step(0.62, fract(own * 9.1));
          vec3 base = mix(tone * vec3(0.98, 0.92, 0.84) * mix(0.46, 0.80, sand.b), mix(vec3(0.074, 0.067, 0.058), vec3(0.128, 0.115, 0.098), sand.r), low); // the cut edge is dark with binder, the bed is gravel, sand and dust
          if (fract(own * 13.3) > 0.74) { vec2 k = at * vec2(4.9, 9.4) + vec2(own * 4.0, 0.0); k.x += 0.5 * mod(floor(k.y), 2.0); vec2 j = abs(fract(k) - 0.5); base = mix(base, vec3(0.120, 0.066, 0.050) * (0.7 + 0.6 * fract(floor(k.x) * 0.618 + floor(k.y) * 0.377)), low * smoothstep(0.47, 0.42, max(j.x, j.y)) * smoothstep(0.75, 0.45, sand.g)); } // the bricks of the first paving
          vec2 lean = vec2(sx, sy) / 0.012 * (1.0 - smoothstep(0.03, 0.12, px)) + ((rough.gb - 0.5) * 2.2 + (chips.gb - 0.5) * 1.6) * (1.0 - far); float stones = (0.30 + 0.9 * rough.r + 0.5 * chips.r) * (0.72 + 0.56 * sand.b), dim = (1.0 - 0.35 * smoothstep(0.0, deep, h0)) * (1.0 - 0.28 * smoothstep(0.2, 1.4, length(vec2(sx, sy)) / 0.012)), glow = 0.10; vec3 bed = base * stones;
          if (pool > 0.5) { float wet = smoothstep(-0.012, 0.004, h0 - deep * 0.74); bed *= mix(1.0, 0.45, smoothstep(-0.030, 0.0, h0 - deep * 0.74)); lean *= 1.0 - wet; bed = mix(bed, vec3(0.030, 0.027, 0.022), 0.75 * wet); lit = mix(lit, 1.0, wet); glow = mix(0.30, 0.95, wet); dim = mix(dim, 1.0, 0.5 * wet); } // rain that has nowhere to go
          lean = mix(-sun * 1.2, lean, lit); float blur = smoothstep(0.10, 0.40, px); bed = mix(bed, mix(vec3(0.072, 0.065, 0.056), vec3(0.030, 0.028, 0.026), smoothstep(0.35, 0.06, down / length(V))), blur); lean *= 1.0 - blur; tone = mix(tone, bed, in_); m = mix(m, 1.0, in_); lum = mix(lum, 1.0, in_); g = mix(g, lean, in_); shine = mix(shine, glow, in_); gA = mix(1.0, mix(dim, 0.72, blur), in_);
        }
      } else { // water that stands in a hollow after the street was washed
        vec3 n = textureLod(gd_noise, l * 0.33 + own * 7.3, 0.0).rgb, f = textureLod(gd_noise, l * 1.3 + own * 3.1, 0.0).rgb; float e = (0.80 - length(l / hs) + (n.r - 0.5) * 1.3 + (n.b - 0.5) * 0.5) * min(hs.x, hs.y) + (f.b - 0.5) * 0.12 + (c.b - 0.5) * 0.03, damp = smoothstep(-0.16, 0.0, e + (c.a - 0.5) * 0.05), film = smoothstep(-pw, 0.035 + pw, e) * smoothstep(0.0, 0.10, min(room.x, room.y)); damp *= smoothstep(0.0, 0.16, min(room.x, room.y));
        m *= 1.0 - 0.42 * damp; shine = mix(mix(shine, 0.40, damp), 0.955, film); g *= 1.0 - 0.97 * film; m *= 1.0 - 0.35 * film;
      }
    }
  #endif`;
  const ASPHALT = RAIN + `
    vec3 asphalt(vec2 p, vec3 tone, vec4 uv, float al, float px, out vec4 c) { // c: sand and the holes between stones, for the paint as well
      bool cut = al > 199.5, sq = fract(al * 0.5) > 0.25; vec2 q = uv.zw, l_ = vec2(0.0), hs = vec2(1.0); // the street's own frame from the corners (Ground.frame): x across, y along it
      float what = 9.0, way = 0.0, own = 0.0, size = 0.0, in_ = 0.0;
      #ifndef GD_PAINT
      if (cut) { al -= 199.99; what = floor(al / 3.0); way = floor(al - what * 3.0); sq = way < 0.5; q = gTurn(p, way) - (way > 1.5 ? vec2(465.7, 0.0) : vec2(0.0)); hs = floor(uv.zw / vec2(7.0, 13.0) + 0.5); l_ = uv.zw - hs * vec2(7.0, 13.0); hs *= vec2(0.05, 0.1); al = floor(uv.y * 0.25); uv.y -= al * 4.0; al *= 6.4; size = tone.r; own = tone.b; tone = tone.g * vec3(1.005, 1.0, 0.985); }
      #endif
      vec4 b = texture2D(gd_noise, q * vec2(0.118, 0.056) + 0.31); // stains and blotches from a hand to some metres, a little longer along the street than across
      // one picture of stones, turned and moved from one place to the next so that nothing is seen to repeat
      mat2 M = b.g > 0.5 ? mat2(0.2910, 0.0, 0.0, 0.2910) : mat2(0.2150, 0.1610, -0.1610, 0.2150); vec4 s = textureGrad(gd_road, M * p, M * dFdx(p), M * dFdy(p));
      c = vec4(0.5); if (px < 0.05) c = textureLod(gd_noise, p * 1.31 + 0.17, max(0.0, log2(px * 260.0))); c = mix(c, vec4(0.5), smoothstep(0.025, 0.05, px)); // not seen from 25 m on
      vec3 grit = vec3(0.5); float fine = gNear(px); if (fine > 0.0) grit = textureGrad(gd_road, p.yx * 1.13 + 0.4, dFdx(p.yx) * 1.13, dFdy(p.yx) * 1.13).rgb; // sand and chips between the stones
      float bad = al * 0.005025, rim = 9.0, side = 0.01; vec2 to = vec2(0.0);
      #ifndef GD_PAINT
      if (what < 4.5) { // the street dug up and filled again: cut by a saw, round a cover, or shovelled in by hand
        vec2 a = hs - abs(l_); if (what > 0.5 && what < 1.5) a.y = 9.0; if (what > 1.5 && what < 2.5) a.x = 9.0; // a long trench goes on into the next piece
        if (what < 2.5) { rim = min(a.x, a.y) + (c.r - 0.5) * 0.02 - (what < 0.5 ? 0.05 - (b.b - 0.5) * 0.13 - (b.a - 0.5) * 0.045 : 0.01 - (b.a - 0.5) * 0.02); to = a.x < a.y ? vec2(-sign(l_.x), 0.0) : vec2(0.0, -sign(l_.y)); } else { float r = length(l_); to = -l_ / max(r, 0.01); rim = hs.x - r + (c.r - 0.5) * 0.02;
          if (what > 3.5) { vec4 n = textureLod(gd_noise, l_ * 0.45 + own * 7.3, 0.0); r = length(l_ / hs); rim = min(hs.x, hs.y) * (1.0 - r + (n.r - 0.5) * 0.7) - 0.05 + (n.b - 0.5) * 0.10 + (c.b - 0.5) * 0.03; } }
        side = 0.7 * (abs(dot(to, gTurn(dFdx(p), way))) + abs(dot(to, gTurn(dFdy(p), way)))) + 0.0015; in_ = clamp(rim / side + 0.5, 0.0, 1.0); tone *= mix(1.0, 0.05 + 1.90 * size, in_);
      }
      #endif
      float old = smoothstep(0.075, 0.165, tone.g), l = (1.0 + (s.r * 2.0 - 1.0) * (0.62 + 0.30 * old)) * (0.75 + c.a * 0.30 + c.b * 0.20) * (0.85 + b.a * 0.30) * (1.0 + (grit.r - 0.5) * fine * (0.85 + 0.50 * old));
      // wheels rub the binder off the stones and polish them; between them engines drip
      float o = abs(uv.x) - 0.84, tr = exp(-o * o * 9.5) * min(1.0, uv.y), oil = exp(-uv.x * uv.x * 5.5) * uv.y * (0.45 + 0.55 * old), drip = smoothstep(0.66, 0.78, c.b + 0.10 * b.b) * (0.14 + 0.20 * min(1.0, oil)), m = 0.83 + b.r * 0.15 + b.b * 0.19 + bad * (b.r - 0.45) * 0.20 - drip + tr * (0.01 + 0.17 * b.r * c.b + 0.05 * b.a) * old - oil * (0.07 + 0.30 * b.b * (0.45 + 0.55 * b.a)) * (1.0 + 0.5 * bad) - max(0.0, uv.y - 1.0) * (oil + tr) * (0.03 + 0.12 * b.a), n = 1.05 - 0.12 * tr;
      float rub = tr * smoothstep(0.40, 0.60, b.g * 0.42 + b.a * 0.28 + c.g * 0.30 + (grit.r - 0.5) * 0.30 * fine) * (1.0 - 0.45 * smoothstep(0.012, 0.06, px)); // only the tops of the stones are polished, here and there: against the sun the track glitters in pieces; far off the stones scatter it
      // every pass of the paver left a strip of its own and a seam, which opens first; age and buses do the cracks across. Some were run full of tar
      // Tar was poured by hand: blue-black, now a finger wide and now a hand, and it stops where the crack did
      vec2 st = vec2(q.x * 0.27 + 0.18, q.y * 0.213), id = floor(st), h = gHash(vec2(floor(id.x * 0.5), id.y)); float strip = floor(st.x + 0.5), seam = (fract(st.x + 0.5) - 0.5) * 3.7, on = fract(id.x * 0.618 + floor(q.y * 0.0435) * 0.7548);
      float beside = smoothstep(-0.13, 0.13, seam + (b.b - 0.5) * 0.35 + (c.b - 0.5) * 0.20), here = beside < 0.5 ? strip : strip + 1.0; // neighbours run into each other over some centimetres; anywhere else one strip is enough
      float era = gHash(vec2(here + 30.0, floor(q.y * 0.0217 + fract(here * 0.618 - 0.618)))).x; if (beside > 0.0 && beside < 1.0) { float next = strip + strip + 1.0 - here; era = mix(era, gHash(vec2(next + 30.0, floor(q.y * 0.0217 + fract(next * 0.618 - 0.618)))).x, beside < 0.5 ? beside : 1.0 - beside); }
      vec2 e = vec2(0.0), w = vec2(0.001), k = vec2(0.0); float ck = 0.0, sl = 0.0;
      vec2 split = vec2(step(on, 0.15 + bad * 0.95), step(h.x, bad * 0.80)); if (split.x + split.y > 0.0) { // on most of the road neither the seam nor a crack is open
        e = vec2(seam + b.b * 0.10 + c.r * 0.05 - 0.075, (fract(st.y) - 0.3 - 0.4 * h.x) * 4.7 + (b.r - 0.5) * 2.2 + (b.b - 0.5) * (0.08 + 0.42 * b.g) + (c.g - 0.5) * 0.12 + (c.b - 0.5) * 0.035); float pw = 0.9 * px; split *= step(abs(e), vec2(0.045, 0.465) + pw); // no crack is wider than 37 mm, no fork leaves its crack by more than 42 cm
        if (split != vec2(0.0)) { vec2 h2 = gHash(id + 9.0), tar = step(vec2(0.72, 0.50), vec2(fract(on * 5.3), h.y)); w = 0.003 + tar * (0.004 + 0.012 * c.g + 0.014 * smoothstep(0.52, 0.72, b.a * 0.4 + c.r * 0.6)) + c.b * 0.004;
        float run_ = smoothstep(0.30, 0.50, b.g + (b.b - 0.5) * 0.16); w.x *= run_; w.y *= smoothstep(0.02, 0.16, b.r * 0.6 + 0.4 * b.g - 0.62 * h2.x + 0.05); float fork = min(0.42, max(0.0, b.g - 0.50 - 0.16 * h2.y) * 3.2) * (h2.y > 0.5 ? 1.0 : -1.0); if (abs(e.y - fork) < abs(e.y)) { e.y -= fork; w.y *= 0.7; } // it wanders, parts in two, and stops
        k = split * vec2(step(0.02, run_), 1.0) * smoothstep(0.0, 0.003, w) * (1.0 - in_);
        k *= clamp((w + pw + 0.002 - abs(e)) / (pw + 0.002), 0.0, 1.0) * min(vec2(1.0), w / pw); vec2 sl2 = k * tar * (1.0 - 0.62 * tr * smoothstep(0.30, 0.62, c.b * 0.6 + b.r * 0.4)) * smoothstep(0.24, 0.40, c.r * 0.55 + b.b * 0.45); ck = max(k.x, k.y); sl = max(sl2.x, sl2.y); }
      }
      m *= (1.0 - ck * 0.62 * (1.0 - sl)) * (1.0 + (era - 0.48) * (0.17 + 0.32 * bad)); tone *= mix(vec3(1.045, 1.0, 0.930), vec3(1.0), smoothstep(0.35, 0.75, era)); tone = mix(tone, vec3(0.046, 0.048, 0.053), sl * 0.86); l = mix(l, 1.0, sl * 0.6); m = mix(m, 1.0, sl * 0.7);
      gG = mix(s.a * 0.36 + 0.09 * rub + (grit.g - 0.5) * 0.16 * fine + 0.05 * (1.0 - old), 0.34, sl); w = max(w, vec2(0.001)); k *= clamp(e / w, -1.0, 1.0) * 0.12 * clamp(1.5 - px / w, 0.0, 1.0); vec2 g = ((s.gb - 0.5) * n + (grit.bg - 0.5) * 0.7 * fine) * (1.0 - 0.75 * sl) + (sq ? k : k.yx);
      #ifndef GD_PAINT
      if (cut) {
        vec2 qg = gTurn(g, way);
        if (what < 4.5) { // the joint: a dark line, a band of tar over it, or open again; the filling has settled, or was heaped up
          float kind = fract(own * 5.31), sunk = fract(own * 9.17), jw = what > 3.5 ? 0.010 : kind < 0.60 ? 0.007 : kind < 0.82 ? 0.018 : 0.032, far = 0.85 * side, line = clamp((jw + (c.b - 0.5) * jw - abs(rim - (kind > 0.82 ? 0.0 : jw * 0.6))) / far + 0.5, 0.0, 1.0) * min(1.0, 2.0 * jw / far) * (what > 3.5 ? 0.55 : 1.0);
          m *= 1.0 + in_ * (b.a - 0.5) * 0.10; tone = mix(tone, vec3(0.024), line * (kind > 0.60 ? 0.88 : 0.68)); gG = mix(gG, kind > 0.82 ? 0.46 : 0.26, line);
          float bend = what > 3.5 ? -0.055 : sunk > 0.40 ? 0.10 * sunk : -0.05; qg += to * bend * exp(-max(0.0, rim) / (what > 3.5 ? 0.16 : 0.11)) * step(-0.01, rim) * (1.0 - smoothstep(0.05, 0.2, px)); if (what > 3.5) { qg *= 1.0 + 0.8 * in_; gG *= 1.0 - 0.4 * in_; }
        } else broken(what, way, l_, hs, own, size, px, q, gTurn(dFdx(p), way), gTurn(dFdy(p), way), b, c, grit, fine, bad, tone, l, m, qg, gG);
        g = gBack(qg, way);
      }
      #endif
      gTrack = tr;
      if (gd_rain > 0.5) {
        // Long hollows along the paving joints and the inside edge of a sunken repair.
        // The same noise already used for wear runs lengthwise in each street's frame.
        float line = abs(seam + 0.95 * (b.r - 0.5) + 0.09 * (b.b - 0.5));
        float low = 1.0 - smoothstep(0.09, 0.92, line);
        low = max(low, smoothstep(0.0, 0.06, rim) * (1.0 - smoothstep(0.08, 0.34, rim)));
        // Away from moving traffic, towards the gutter. A missing lane has uv.x = 9.
        float verge = 0.49 * smoothstep(1.42, 2.90, abs(uv.x)) * (1.0 - step(6.0, abs(uv.x)));
        gRunoff = 0.36 * max(low, verge) + 0.16 * (b.g - 0.5);
      }
      gN = vec3(g.x, 0.0, g.y);
      return tone * (l * m) * vec3(1.0225 - 0.045 * b.g, 1.0, 0.97 + 0.055 * b.g);
    }`;
  const ROAD = HEAD + BROKEN + ASPHALT + `
    void getAlbedo() {
      vec2 p = vPositionW.xz; float px = length(fwidth(p)); vec4 f;
      #ifndef GD_PAINT
        vec3 c = asphalt(p, vVertexColor.rgb, vec4(vUv0, vUv1), vVertexColor.a * 255.0, px, f);
      #else
        vec3 c = asphalt(p, vVertexColor.rgb, vec4(9.0, 0.0, p), 0.0, px, f); float code = gKind(), k = mod(code, 8.0), dirt = floor(code * 0.125) * 0.03226;
        float W = floor(vUv1.x) * 0.01, wear = fract(vUv1.x), run = 0.0; if (k > 2.5 && W > 2.4 && W < 90.0) { run = abs(vUv0.x - 0.5 * W) - 0.88; run = exp(-run * run * 14.0); wear += run * (0.03 + 0.36 * smoothstep(0.40, 0.72, texture2D(gd_noise, vUv0 * vec2(0.11, 0.027)).r)); } else if (k > 2.5 && W > 90.0) wear += 0.26 * smoothstep(0.45, 0.72, texture2D(gd_noise, p * vec2(0.23, 0.031)).r); vec2 u = vUv0, fw = max(fwidth(u), vec2(0.0005)), e = min(u, vec2(W, vUv1.y) - u) - 0.018 + (f.b - 0.5) * 0.010 + f.a * 0.008, i = clamp(e / max(vec2(0.005), fw) + 0.5, 0.0, 1.0);
        float top = c.g / max(0.02, vVertexColor.g); // it goes first where a stone stands up, stays in the holes, breaks off in flakes and splits with the road below
        float film = smoothstep(wear - 0.07, wear + 0.07, f.b * 0.40 + f.g * 0.30 + f.r * 0.22 + 0.24 - 0.16 * top + (k > 2.5 ? 0.12 : 0.0));
        float sp = abs(fract(u.y * 0.57 + f.r * 0.04) - 0.5) * 1.75 + f.b * 0.06 - 0.03, sw = 0.003 + 0.010 * wear, hw = 0.5 * fw.y; if (k < 2.5 && wear > 0.2 && u.y < 49.0) film *= 1.0 - clamp((sw + hw + 0.002 - sp) / (hw + 0.002), 0.0, 1.0) * min(1.0, sw / hw) * 0.9;
        film = mix(film, 0.90 - wear * 0.50, smoothstep(0.004, 0.03, max(fw.x, fw.y)));
        vec3 ink = k < 1.5 ? vec3(0.72, 0.71, 0.67) : k < 2.5 ? vec3(0.66, 0.37, 0.045) : k < 3.5 ? vec3(0.170, 0.310, 0.120) : vec3(0.370, 0.047, 0.046);
        if (k < 2.5 && W > 0.5 && W < 0.75) { vec4 y = texture2D(gd_noise, vec2(u.x * 0.55, u.y * 0.045) + p * 0.021); ink *= 1.0 - 0.34 * smoothstep(0.46, 0.66, y.b * 0.7 + y.r * 0.3); film *= 1.0 - 0.55 * smoothstep(0.56, 0.72, y.g * 0.6 + y.b * 0.4) * (0.3 + wear); } // tyres have crossed every bar in another place
        else if (k > 2.5) { vec4 y = texture2D(gd_noise, p * 0.043), z = texture2D(gd_noise, vUv0 * vec2(0.31, 0.021) + 0.3); ink *= (0.72 + 0.40 * y.r + 0.24 * z.b) * (1.0 - 0.26 * run * z.r); ink = mix(ink, vec3(dot(ink, vec3(0.3, 0.6, 0.1))) * 1.25, 0.16 + 0.22 * y.g); }
        ink *= (0.76 + 0.26 * f.r - 0.20 * wear) * (1.0 - 0.34 * dirt * (0.6 + 0.8 * f.r)) * mix(1.0, top, k < 2.5 ? 0.22 : 0.45) * (1.0 - 0.30 * run * f.b);
        float cover = i.x * i.y * film * (0.96 - wear * 0.10); c = mix(c, ink, cover); gN *= 1.0 - 0.5 * cover; gG = mix(gG, k < 2.5 ? 0.40 - 0.1 * wear : 0.26, cover);
        gTrack = run;
      #endif
      if (gd_rain > 0.5) {
        // Traffic clears two tracks. The crown stays dark and damp, while water that
        // drains into a lower strip can stand high enough to mirror the street.
        float wet = gRain(p, px);
        // Let the waterline follow the same stones that interrupt the striping. Their
        // two scales of relief already fade out as the pixel grows beyond a few cm.
        float level = 0.48 * mix(wet, gBasin, 0.55) + gRunoff - 0.035 * gTrack + dot(f.rb - 0.5, vec2(0.032, 0.060));
        float fuzz = 0.075 + min(0.12, px * 0.35);
        float pool = smoothstep(0.65 - fuzz, 0.65 + fuzz, level);
        gWater(c, wet * (1.0 - 0.16 * gTrack), pool, 0.53);
      } else gWet(p, px, 0.42, c);
      dAlbedo = material_diffuse * c;
    }`;
  const JOINT = `
      #define JOINT(d, w, s) (clamp(1.0 - (d) / max(w, s), 0.0, 1.0) * min(1.0, (w) / (s) * 1.4))
      #define EVERY(x, l) (abs(fract((x) / (l) + 0.5) - 0.5) * (l))`;
  const WALK = HEAD + RAIN + JOINT + (window.Lived ? Lived.DECL : '') + `
    void getAlbedo() {
      vec2 p = vPositionW.xz, u = vUv0, e = vUv1; float k = gKind(); vec3 c = vVertexColor.rgb; vec2 gx = dFdx(u), gy = dFdy(u), fw = max(abs(gx) + abs(gy), vec2(1e-4));
      vec4 b = texture2D(gd_noise, p * 0.071 + 0.4), f = texture2D(gd_noise, p * 0.55); bool flags = k < 12.5 && k != 11.0, yard = k < 10.5 && e.x > 7.5 && p.x < 292.0, bare = yard || k > 18.5 && k < 20.5; vec2 id = floor(u), v = u;
      if (yard) { v = p * mat2(0.9994, 0.035, -0.035, 0.9994) / vec2(4.6, 5.3); id = floor(v * vec2(0.5, 0.34)) + 20.0; } if (k > 25.5 && k < 26.5) { v = u * (p.x > 300.0 ? vec2(4.651, 7.407) : vec2(9.524)); v.x += 0.5 * mod(floor(v.y), 2.0) + 0.22 * fract(floor(v.y) * 0.618); id = floor(v); }
      vec2 h = gHash(id + 3.0), w = u, lv = lvPlace(p); /* rough and busy: lived.js */ if (bare) { w = p * 0.93; gx = dFdx(p) * 0.93; gy = dFdy(p) * 0.93; } // h: every flag, slab and stone for itself
      float cell = bare ? 12.0 : h.x < 0.96 - 0.15 * lv.x ? floor(h.x * 10.0) : 10.0 + floor(h.y * 5.99); vec4 wt = textureGrad(gd_map, (fract(w) + vec2(mod(cell, 4.0), 3.0 - floor(cell * 0.25))) * 0.25, gx * 0.25, gy * 0.25); // one flag in twenty has something the matter, on a rough street one in six
      float m = 0.875 + b.g * 0.18 + f.b * 0.05, px = max(fw.x, fw.y), l = wt.r * 2.0, turn = 0.0; gG = 0.18; gN = vec3(f.r - f.g, 0.0, f.b - f.a) * 0.05;
      if (yard) { // behind the sidewalk: old slabs and worn asphalt, poured whenever there was money
        vec2 t = min(fract(v), 1.0 - fract(v)) * vec2(4.6, 5.3); float as = step(0.42, h.x), r2 = fract(h.y * 7.0 + floor(v.x) * 0.37 + floor(v.y) * 0.61);
        c = mix(c * (0.62 + 0.25 * r2), vec3(0.128 + 0.045 * r2) * vec3(1.02, 1.0, 0.96), as); m *= (1.0 - 0.38 * (1.0 - smoothstep(0.004, 0.012 + 0.6 * (fw.x + fw.y), min(t.x, t.y)))) * mix(1.0, l, 0.22 + 0.36 * as) * (1.0 - 0.36 * smoothstep(0.56, 0.74, b.g + f.b * 0.3 - 0.15)); gN = vec3(wt.g - 0.5, 0.0, wt.b - 0.5);
      } else if (flags) { // scored flags. The city mends its walks a few at a time
        float far = smoothstep(0.02, 0.35, px); vec2 job = gHash(floor(id / vec2(k < 11.0 ? 6.0 : 4.0, 5.0)) + 7.0);
        m *= 0.80 + mix(h.y * 0.08, 0.04, far) + job.x * 0.13 + (b.r - 0.5) * 0.30 + (b.g - 0.5) * 0.10; m *= h.y > 0.975 - 0.05 * lv.x ? (k < 11.0 ? 0.74 : 0.90) : h.y < 0.030 ? 1.18 : 1.0; m *= l * mix(1.0, l, 0.35 + 0.4 * job.y);
        c *= vec3(1.02 - 0.05 * job.x, 1.0, 0.96 + 0.05 * job.x) * (1.0 - 0.45 * JOINT(EVERY(u.x, 6.0), 0.016, fw.x)); // expansion joint every sixth line
        turn = 1.3; gG = wt.a * 0.8; m *= mix(0.87, 1.0, smoothstep(0.0, 0.9, e.x + f.r * 0.5 - 0.25)) * (1.0 - 0.18 * smoothstep(0.50, 0.85, b.r + f.b * 0.35 - 0.175)); // trodden grime
        if (k < 11.0) { // what a year of feet leaves. More of it where many walk, and where nobody washes
          vec4 g = texture2D(gd_noise, p * 0.19 + 0.13); float dirt = 0.35 * lv.x + 0.65 * lv.x * lv.x, wet = smoothstep(0.52, 0.68, g.r * 0.72 + f.b * 0.28); m *= 1.0 - (0.04 + 0.22 * dirt) * wet - 0.10 * dirt; // old spills that ran into each other
          vec2 jt = min(fract(u), 1.0 - fract(u)); float seam = min(jt.x, jt.y) * 0.914; m *= 1.0 - 0.13 * smoothstep(0.42, 0.66, g.b * 0.6 + b.r * 0.4) * (1.0 - smoothstep(0.02, 0.10, seam + (f.b - 0.5) * 0.09)); float shy = 0.25 + 0.75 * max(1.0 - smoothstep(0.2, 1.1, e.x), smoothstep(2.4, 3.4, e.x)), green = lv.x * shy * smoothstep(0.53, 0.68, g.g * 0.45 + f.r * 0.55) * (1.0 - smoothstep(0.006, 0.024 + fw.x, seam + (f.a - 0.5) * 0.02)); c = mix(c, mix(vec3(0.085, 0.080, 0.060), vec3(0.070, 0.082, 0.034), f.g), green * 0.7); // soil and moss in the joints, in pieces, most by the kerb and under the walls
          if (h.x > 0.996 && lv.x > 0.4) { float in_ = smoothstep(0.02, 0.05, seam + (f.b - 0.5) * 0.09); c = mix(c, vec3(0.135), in_); m = mix(m, 0.72 + 0.4 * f.b + 0.3 * g.r, in_); } // a slab made good with asphalt, years ago: one a block
          float fr = 1.0 - smoothstep(0.012, 0.045, px); if (fr > 0.0) { // gum: black spots, each trodden flat, a few still pale
            vec2 q = p * 2.9, i = floor(q), a = gHash(i), e2 = gHash(i + 41.0); vec2 o = (fract(q) - 0.22 - 0.56 * a) / 2.9; o.x *= 0.75 + 0.5 * e2.x; float rad = 0.009 + 0.013 * e2.y, spot = 1.0 - smoothstep(rad - 0.002, rad + 0.002 + px * 0.5, length(o) + (f.a - 0.5) * 0.006);
            float many = clamp(0.09 + 0.42 * lv.y * smoothstep(0.42, 0.62, g.b * 0.7 + b.a * 0.3) + 0.10 * dirt, 0.0, 0.6); m *= 1.0 - spot * fr * step(fract(a.x * 7.0 + e2.x * 3.0), many) * (e2.x > 0.88 ? -0.22 : 0.46); }
        }
      } else if (k < 11.5) m *= mix(0.9, 1.0, smoothstep(0.0, 0.5, e.x)) * (1.0 - 0.10 * step(0.8, u.y) * smoothstep(0.38, 0.5, abs(fract(u.y * 5.0) - 0.5)));
      else if (k < 18.5) { // truncated domes
        vec2 q = fract(u * 16.667) * 2.0 - 1.0; float pad = 1.0 - smoothstep(0.0, 0.01, max(abs(u.x) - 0.70, abs(u.y - 0.48) - 0.32)), r = length(q), fr = 1.0 - smoothstep(0.012, 0.03, px); m *= (1.0 + (0.10 - 0.24 * smoothstep(0.40, 0.78, r)) * fr) * (0.86 + 0.2 * f.b) * (1.0 - 0.3 * smoothstep(0.55, 0.75, b.r));
        wt.gb = 0.5 + q * smoothstep(0.38, 0.5, r) * (1.0 - smoothstep(0.66, 0.8, r)) * fr * pad; turn = 0.9; c = mix(c, vec3(0.62, 0.345, 0.035), pad);
      } else if (k < 20.5) { // concrete slabs in the road, old, their stones laid bare
        float o = u.x + 1.5; m *= (1.0 - 0.5 * JOINT(EVERY(u.y, 4.57), 0.012, fw.y)) * (0.92 + 0.14 * fract(floor(u.y / 4.57 + 0.5) * 0.618)) * (1.0 - 0.28 * exp(-o * o * 4.9) * (0.5 + b.r)) * (1.0 - 0.40 * exp(-max(o, 0.0) * 1.9) * smoothstep(0.30, 0.70, b.b * 0.6 + f.b * 0.4)) /* tyres carry the road's black over the joint, here more, there less */ * (1.0 - 0.24 * smoothstep(0.50, 0.72, b.g + f.b * 0.45 - 0.225)) * mix(1.0, l, 0.55); gN = vec3(wt.g - 0.5, 0.0, wt.b - 0.5) * 1.2;
        float slab = floor(u.y / 4.57 + 0.5), lot = fract(slab * 0.618 + floor(p.x * 0.031) * 0.377 + floor(p.y * 0.031) * 0.211), y = (fract(u.y / 4.57 + 0.5) - 0.5) * 4.57, skew = (lot - 0.2) * 2.2, cd = abs(y - skew - o * (lot - 0.2) * 0.9 - (b.r - 0.5) * 1.1 - (f.r - 0.5) * 0.30 - (f.a - 0.5) * 0.02), ch = 0.004 + 0.006 * f.b, cp = fw.y * 0.6 + 0.001; if (lot < 0.42) m *= 1.0 - 0.62 * clamp((ch - cd) / cp + 0.5, 0.0, 1.0) * min(1.0, 2.0 * ch / cp); // two slabs in five have broken across
      } else if (k < 21.5) { // cast cover: ring, raised squares, a seat gap and a collar of newer asphalt
        float r = length(u); vec2 q = fract(u * e.x * 22.2) - 0.5, t = abs(q); float g = max(t.x, t.y), fr = 1.0 - smoothstep(0.02, 0.10, fw.x * e.x * 6.0), bump = (1.0 - smoothstep(0.26, 0.36, g)) * step(r, 0.80); m *= mix(0.98, 0.62 + 0.70 * bump, fr) * (1.0 - 0.72 * smoothstep(0.045, 0.02, abs(r - 0.90)));
        c *= mix(vec3(0.94, 0.98, 1.02), vec3(1.12, 0.95, 0.80), smoothstep(0.35, 0.75, b.g + f.r * 0.5 - 0.25)); gN = vec3(q.x, 0.0, q.y) * smoothstep(0.24, 0.32, g) * (1.0 - smoothstep(0.38, 0.46, g)) * fr * step(r, 0.80); gG = 0.34 + 0.08 * bump;
      } else if (k < 23.5) { // gutter grate, vault lids
        bool lid = k > 22.5; vec2 g = lid ? min(u, e - u) : min(vec2(u.x + 0.55, u.y), vec2(-0.10 - u.x, e.y - u.y)); float rim = min(g.x, g.y), slot = smoothstep(0.20, 0.27, abs(fract(u.y * 13.33) - 0.5)) * step(0.045, rim);
        m *= lid ? (1.0 - 0.6 * (1.0 - smoothstep(0.006, 0.014 + fw.x, rim))) * (1.0 - 0.18 * smoothstep(0.03, 0.02, abs(rim - 0.045))) * (1.0 - 0.5 * smoothstep(0.03, 0.022, length(u - e * 0.5))) : 1.0 - 0.88 * slot; if (!lid) gG = 0.4 - 0.4 * slot;
      } else if (k < 25.5) { // kerb: paint chips off the nose first, grime at the foot. Then the gutter, and what the wind leaves there: leaves, grit
        m *= 1.0 - 0.5 * JOINT(EVERY(u.x, 3.05), 0.012, fw.x);
        if (k < 24.5) { float chip = smoothstep(0.42, 0.58, 0.14 * (lv.x - 0.45) + f.b * 0.34 + b.r * 0.30 + b.b * 0.36 + 0.18 * smoothstep(0.9, 1.05, e.x) * (1.0 - smoothstep(1.1, 1.2, e.x))); c = mix(c, vec3(0.25), step(0.5, e.y) * chip); m *= (0.62 + 0.38 * smoothstep(0.0, 0.55, u.y + (f.b - 0.5) * 0.5)) * (1.0 - 0.25 * smoothstep(0.55, 0.75, b.g) * smoothstep(0.3, 0.7, u.y)) * (1.0 - 0.35 * smoothstep(1.26, 1.30, u.y));
          vec4 n1 = texture2D(gd_noise, vec2(u.x * 0.83, u.y * 0.9)), n2 = texture2D(gd_noise, vec2(u.x * 0.11, u.y * 1.7 + 0.3)); float face = smoothstep(0.10, 0.30, u.y) * (1.0 - smoothstep(0.92, 1.12, u.y)), nose = smoothstep(0.72, 0.98, u.y) * (1.0 - smoothstep(1.10, 1.22, u.y)), hit = smoothstep(0.58, 0.68, n1.b * 0.62 + n1.a * 0.16 + b.r * 0.30 + 0.05 * lv.x);
          m *= (0.86 + 0.28 * n1.r) * (1.0 - 0.30 * face * smoothstep(0.52, 0.72, n2.b * 0.65 + n1.b * 0.35)) * (1.0 - 0.16 * smoothstep(0.55, 0.75, texture2D(gd_noise, vec2(u.x * 2.3, u.y * 0.08)).b) * face); // tyres rub along it, rain runs down it
          c = mix(c, vec3(0.235, 0.220, 0.195) * (0.75 + 0.5 * n1.a), nose * hit * 0.8); gN += vec3(n1.b - 0.5, 0.0, n1.r - 0.5) * 0.9 * nose * (1.0 - smoothstep(0.02, 0.08, fw.x)); }
        else { float dq = f.a * 0.42 + f.b * 0.34 + b.b * 0.42 - 0.54 - u.y * 1.15, dw = 0.04 + 0.9 * fwidth(dq); /* no harder than a pixel, or it breaks up into dots */ m *= mix(0.55, 1.0, smoothstep(0.05, 0.36, u.y + f.b * 0.12 - 0.06)) * (1.0 - 0.5 * smoothstep(0.585, 0.608, u.y)); c = mix(c, (vec3(0.045, 0.036, 0.027) + vec3(0.055, 0.028, 0.006) * smoothstep(0.45, 0.62, f.g)) * (0.7 + 0.6 * f.a), smoothstep(-dw, dw, dq) * (0.8 - 0.8 * smoothstep(0.05, 0.4, fw.x))); }
      } else if (k < 26.5) { // granite setts: small ones round the trees of 2nd St, rough blocks in uneven courses on the Embarcadero
        vec2 t = abs(fract(v) - 0.5); float sx = max(fw.x * 4.651, fw.y * 7.407), fr = 1.0 - smoothstep(0.14, 0.50, sx); float rust = p.x > 300.0 ? smoothstep(1.75, 1.35, min(abs(u.x), abs(u.x - 7.3))) : 0.0; // browner in the track, from iron and brakes
        if (p.x > 300.0) { // dark rounded stones set in pale mortar (photo of the station at Brannan)
          vec2 o = fract(v) - 0.5 - (h - 0.5) * vec2(0.40, 0.30), d = o / (vec2(0.27, 0.29) * (0.62 + 0.62 * fract(h * 7.0))); float r = length(d) + (f.a - 0.5) * 0.30, stone = mix(0.21, 1.0 - smoothstep(0.86 - sx * 1.5, 1.08 + sx * 1.5, r), fr), slab = JOINT(EVERY(u.y, 3.05), 0.012, fw.y);
          vec4 sand = texture2D(gd_noise, p * 1.7); c = mix(vec3(0.232, 0.222, 0.202) * (0.58 + 0.34 * f.b + 0.50 * sand.a), vec3(0.108, 0.112, 0.117) * (0.60 + 0.62 * h.x + 0.28 * sand.b), stone) * mix(vec3(1.0), vec3(0.89, 0.83, 0.75), rust) * (1.0 - 0.45 * slab); m *= 1.0 - 0.24 * smoothstep(0.50, 0.75, b.g + f.b * 0.4 - 0.2); mat2 T = mat2(dFdx(p), dFdy(p)) * inverse(mat2(gx, gy)); d = T * d * 0.20 * stone * fr; gN = vec3(d.x, 0.0, d.y); /* domes, turned from the track's frame into the world's */ gG = 0.14 + 0.24 * stone * fr;
        } else { m *= mix(0.90, 0.70 + 0.52 * h.x, fr) * (1.0 - 0.55 * smoothstep(0.38, 0.47 + sx, max(t.x, t.y) + f.a * 0.10 - 0.05) * fr) * (1.0 - 0.22 * smoothstep(0.50, 0.75, b.g + f.b * 0.4 - 0.2)); c *= vec3(1.05 - 0.10 * h.y, 1.0, 0.93 + 0.12 * h.y); gN *= 1.0 + 2.0 * fr; gG = 0.12; }
      } else { // slabs under the rails, driveways
        bool rail = k < 32.5; float z = rail ? 1.22 : 3.05; vec2 g = min(fract(u / z), 1.0 - fract(u / z)) * z; float jn = max(JOINT(g.x, 0.012, fw.x), JOINT(g.y, 0.012, fw.y));
        m *= rail ? (0.90 + 0.14 * fract(floor(u.y / 12.2) * 0.618 + floor(u.x / 3.6) * 0.377)) * (1.0 - mix(0.10, 0.34, smoothstep(0.135, 0.155, vVertexColor.g)) * jn) : (1.0 - 0.4 * jn) * (1.0 - 0.25 * smoothstep(0.55, 0.8, b.r + f.b * 0.3 - 0.15));
      }
      { // the skin of the concrete: sand laid bare, pores, a gloss that changes from grain to grain
        bool kerb = k > 23.5 && k < 25.5; vec2 q = (kerb ? u : p) * 2.6; float fine = gNear(length(fwidth(p)) + (kerb ? 0.4 * fw.y : 0.0)); if (fine > 0.0 && (k < 11.5 || k > 18.5)) { vec4 n = textureGrad(gd_noise, q, dFdx(q), dFdy(q)), o = textureGrad(gd_noise, q.yx * 0.37 + 0.3, dFdx(q.yx) * 0.37, dFdy(q.yx) * 0.37); m *= 1.0 + ((n.a - 0.5) * 0.46 + (o.b - 0.5) * 0.10 + (o.a - 0.5) * 0.22) * fine; m *= 1.0 - 0.13 * fine * smoothstep(0.62, 0.78, n.b) * smoothstep(0.40, 0.55, o.r); gN += vec3(n.b - o.b, 0.0, n.a - o.a) * 0.10 * fine; gG *= 1.0 + (n.a - 0.5) * 0.5 * fine; }
      }
      if (k > 24.5 && k < 25.5 && e.y > 0.002) { // water in the gutter: a film that mirrors the sky, dark wet concrete round it
        float w = e.y * 0.36 - max(0.0, u.y - 0.07) + (b.b - 0.5) * 0.20 * e.y + (f.b - 0.5) * 0.10, wp = fw.y * 0.6 + 0.003, damp = smoothstep(-0.10, 0.02, w + (f.a - 0.5) * 0.03), film = clamp(w / wp + 0.5, 0.0, 1.0);
        m *= 1.0 - 0.42 * damp - 0.20 * film; gG = mix(mix(gG, 0.42, damp), 0.96, film); gN *= 1.0 - 0.96 * film;
      }
      if (turn > 0.0) { float ct = cos(e.y), sn = sin(e.y); vec2 g = (wt.gb - 0.5) * turn; gN += vec3(ct * g.x - sn * g.y, 0.0, sn * g.x + ct * g.y); }
      if (gd_rain > 0.5) {
        float wet = gRain(p, length(fwidth(p))), pool = 0.0;
        if (k == 25.0) {
          // Runoff collects at the foot of the kerb, thinning towards the traffic.
          float edge = 0.41 * wet + 0.12 * e.y + 0.27 * (b.b - 0.5) + 0.14 * (f.b - 0.5) - u.y;
          pool = smoothstep(-0.045 - fw.y, 0.045 + fw.y, edge);
          wet = max(wet, smoothstep(-0.16, 0.0, edge));
        } else if (flags || k == 24.0) wet *= 0.68;
        gWater(c, wet, pool, 0.39);
      } else gWet(p, length(fwidth(p)), 0.36, c);
      dAlbedo = material_diffuse * c * m;
    }`;
  // grass and soil, and what is rare: planks, rubber, pools, decks, the Ribbon, gravel, courts, bricks, steel plates, the seawall
  const GRASS = HEAD + JOINT + `
    void getAlbedo() {
      vec2 p = vPositionW.xz, u = vUv0, e = vUv1; float k = gKind(), y = vPositionW.y; vec3 c = vVertexColor.rgb; bool hedge = k > 1.5 && k < 2.5, pool = k > 14.5 && k < 15.5, wall = k > 26.5 && k < 27.5; vec2 fw = max(fwidth(u), vec2(1e-4));
      vec4 a = texture2D(gd_noise, p * (pool ? 0.13 : 0.017)), b = texture2D(gd_noise, pool ? p * 0.16 + 0.5 : wall ? vec2(u.x * 0.21, u.y * 0.02) : p.yx * 0.09 + 0.2), f = texture2D(gd_noise, hedge ? vec2(p.x + p.y, y) * 1.3 : p * 0.58), g = texture2D(gd_noise, hedge ? vec2(p.x - p.y, y * 1.4) * 3.1 : p.yx * 2.3); float m = 1.0; gN = vec3(f.r - f.g, 0.0, f.b - f.a) * 0.05; gG = 0.18;
      if (hedge) { c *= (0.35 + 2.1 * f.b * g.b) * (0.7 + 0.6 * g.a); gN = vec3(f.b - 0.5, g.b - 0.5, g.r - 0.5) * 1.6; gG = 0.2; }
      else if (k < 1.5) { // clover and moss dark, thatch pale, bare where people cut across
        vec2 n = texture2D(gd_road, p / 1.7).gb - 0.5; vec3 s = texture2D(gd_map, b.r > 0.5 ? p / 1.9 : p.yx / 2.6).rgb; s *= s * vec3(4.45, 3.50, 8.50); m = 0.42 + a.r * 0.7 + b.b * 0.45; gN = vec3(n.x, 0.0, n.y) * 1.6; gG = 0.12;
        if (k < 0.5) { // lawn: lush and pale in soft clouds, coarse dark tussocks, straw where it is trodden, earth where it is trodden through, a few daisies
          float lush = smoothstep(0.34, 0.66, a.g * 0.5 + b.r * 0.35 + f.g * 0.15), wornE = b.g * 0.55 + a.b * 0.30 + f.b * 0.15, dry = smoothstep(0.53, 0.66, wornE), bare = smoothstep(0.66, 0.74, wornE + (g.b - 0.5) * 0.10);
          c = c * mix(vec3(0.92, 0.86, 0.44), vec3(0.62, 0.86, 0.21), lush); c *= mix(vec3(1.0), vec3(0.66, 0.78, 0.86), smoothstep(0.56, 0.72, f.r)); c = mix(c, vec3(0.170, 0.135, 0.066), dry * (0.35 + 0.45 * g.r)); c = mix(c, vec3(0.105, 0.080, 0.052), bare * 0.85);
          m = 0.70 + 0.36 * g.b + 0.24 * g.a + 0.20 * f.a; m *= 1.0 + 0.09 * (smoothstep(-0.35, 0.35, sin(dot(p, vec2(0.62, 0.78)) * 5.6 + b.r * 1.6)) - 0.5) * lush * (1.0 - dry); /* the mower went up and down, half a metre wide */ vec2 q = p * 11.0, h = gHash(floor(q)); float px = max(fwidth(q.x), fwidth(q.y)), dot_ = 1.0 - smoothstep(0.06 + 0.05 * h.y, 0.14 + px, length(fract(q) - 0.3 - 0.4 * h.yx)); c = mix(c, vec3(0.62, 0.62, 0.55), dot_ * step(0.93, h.x) * smoothstep(0.55, 0.68, b.a * 0.6 + a.r * 0.4) * (1.0 - dry) * min(1.0, 0.5 / max(px, 0.5)));
        } else { s = mix(vec3(1.0), vec3(s.g), 0.8); m *= 0.70 + 0.6 * f.b; }
        c *= s;
      } else {
        m = 0.70 + a.r * 0.24 + b.g * 0.22 + f.b * 0.14;
        if (k < 13.5) { // South Park planks: long cast tablets with rounded ends, laid across the oval
          float col = floor(u.x / 0.62), r = fract(col * 0.618), l = 2.6 + 1.7 * r, v = u.y + r * 7.0, q = fract(col * 0.377 + floor(v / l) * 0.618); vec2 h = vec2(0.31, l * 0.5), s = abs(vec2(fract(u.x / 0.62) * 0.62, fract(v / l) * l) - h); float j = smoothstep(-0.016 - fw.x, -0.004, length(max(s - h + 0.17, 0.0)) - 0.17); m *= (0.90 + 0.22 * q) * (1.0 - 0.42 * j); c *= vec3(1.0 + 0.03 * q, 1.0 - 0.01 * q, 1.0 - 0.06 * q);
        } else if (k < 14.5) { // poured rubber: small crumbs of three colours
          c = mix(c, c * vec3(0.55, 0.60, 0.66), smoothstep(0.52, 0.62, g.a)); c = mix(c, vec3(0.52, 0.44, 0.33), 0.6 * smoothstep(0.60, 0.70, g.b)); gN *= 1.6; gG = 0.12; c = mix(c, vec3(0.115, 0.235, 0.30) * (0.8 + 0.5 * g.a), 1.0 - smoothstep(0.985, 1.0, length((p - vec2(101.0, -161.0)) / vec2(6.4, 5.6)) + (b.g - 0.5) * 0.25));
        } else if (pool) { // pale tile floor under moving light
          vec2 t = abs(fract(p * 3.3) - 0.5); c *= mix(1.0, 0.50, sqrt(e.x)) * (1.0 - 0.10 * smoothstep(0.44, 0.49, max(t.x, t.y))); float q = 1.0 - abs(a.g + b.g - 1.0); q *= q; q *= q; q *= q; c += vec3(0.20, 0.26, 0.24) * q * sqrt(q); m = 1.0; gN = vec3(f.r - f.g, 0.0, f.g - f.b) * 0.12; gG = 0.96;
        } else if (k < 16.5) { float q = (p.x + p.y) * 4.876; m *= (0.80 + 0.35 * fract(floor(q) * 0.618)) * (1.0 - 0.6 * smoothstep(0.42, 0.49, abs(fract(q) - 0.5))); }
        else if (k < 17.5) { // the Ribbon
          float o = abs(u.x), gl = 1.0 - smoothstep(0.10, 0.10 + fw.x, o), br = smoothstep(0.42, 0.48, abs(fract(u.y * 5.0) - 0.5)); m *= (1.0 - 0.4 * JOINT(EVERY(u.y, 1.52), 0.008, fw.y)) * (1.0 - 0.35 * JOINT(abs(o - 0.752), 0.012, fw.x)); c = mix(c, vec3(0.27, 0.40, 0.37) * (0.8 + 0.4 * fract(floor(u.y * 5.0) * 0.618)) * (1.0 - 0.55 * br), gl); gG = mix(0.2, 0.9, gl * (1.0 - br)); gN *= 1.0 - 0.7 * gl;
        } else if (wall) { float w = y - WATER; m *= mix(0.42, 1.0, smoothstep(0.0, 0.9, w)) * (1.0 - 0.35 * smoothstep(0.45, 0.8, b.r)) * (1.0 - 0.4 * JOINT(EVERY(u.x - 3.05, 6.1), 0.02, fw.x)); c *= mix(vec3(0.62, 0.75, 0.55), vec3(1.0), smoothstep(0.1, 0.7, w)); }
        else if (k < 28.5) { // brick laid in herringbone at 45 degrees, bricks 0.1 by 0.2 m: two cells along x, then two along y
          vec2 q = mat2(0.7071, 0.7071, -0.7071, 0.7071) * u * 9.0, i = floor(q), r = fract(q); float t = mod(i.x + i.y, 4.0), h2 = mod(t, 2.0); if (t < 1.5) i.x -= h2; else { i.y -= h2; r = r.yx; }
          float fr = 1.0 - smoothstep(0.15, 0.6, max(fw.x, fw.y) * 9.0), h = gHash(i + 0.5).x; m *= mix(1.0, 0.74 + 0.52 * h, 0.2 + 0.8 * fr); c *= mix(vec3(1.0), vec3(1.12, 0.92, 0.84), h * fr); c = mix(c, vec3(0.30, 0.27, 0.23), (1.0 - smoothstep(0.05, 0.10, min(min(r.y, 1.0 - r.y), h2 < 0.5 ? r.x : 1.0 - r.x))) * fr * 0.75); gN *= 1.3;
        } else if (k < 29.5) { vec2 q = u * 1.5; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 t = min(fract(q), 1.0 - fract(q)), h = gHash(floor(q)); float fr = 1.0 - smoothstep(0.1, 0.5, max(fw.x, fw.y) * 1.5); m *= mix(1.0, 0.84 + 0.32 * h.x, fr) * (1.0 - 0.45 * (1.0 - smoothstep(0.012, 0.03 + fw.x, min(t.x, t.y))) * fr); c *= vec3(1.03 - 0.06 * h.y, 1.0, 0.95 + 0.08 * h.y); }
        else if (k < 30.5) { m *= 0.69 + 0.30 * g.b + 0.22 * g.a; c *= mix(vec3(1.05, 1.0, 0.92), vec3(0.95, 0.98, 1.02), g.r); m *= 1.0 - 0.18 * smoothstep(0.55, 0.8, b.g); gN *= 2.6; gG = 0.10; }
        else if (k < 31.5) { m *= 0.92 + 0.12 * f.b; gN *= 0.6; }
        else if (k < 34.5) { // unit pavers, 0.1 by 0.2 m, basket weave with thin sanded joints
          vec2 q = u * 4.572, i = floor(q), v = fract(q); if (mod(i.x + i.y, 2.0) < 0.5) v = v.yx; float px = max(fw.x, fw.y) * 0.9144, fr = 1.0 - smoothstep(0.02, 0.09, px), h = gHash(i * 2.0 + vec2(floor(v.y * 2.0), 0.5)).x, y2 = fract(v.y * 2.0); m *= mix(1.0, 0.84 + 0.32 * h, fr) * (1.0 - 0.42 * (1.0 - smoothstep(0.003, 0.007 + px, min(min(v.x, 1.0 - v.x) * 0.2, min(y2, 1.0 - y2) * 0.1))) * fr); c *= mix(vec3(1.04, 0.98, 0.95), vec3(0.96, 1.0, 1.04), h);
        } else { // steel plate over a trench: rolled skin worn bright, rust at the rim, cold patch round it
          vec2 q = min(u, e - u); bool plate = min(q.x, q.y) > 0.135 + f.b * 0.05; c = plate ? mix(mix(vec3(0.060, 0.056, 0.053), vec3(0.105, 0.102, 0.098), smoothstep(0.35, 0.7, b.b + f.r * 0.4 - 0.2)), vec3(0.085, 0.048, 0.028), smoothstep(0.50, 0.8, f.g + b.r * 0.6 - 0.3) * 0.7) : vec3(0.042); m = 1.0; gG = plate ? 0.44 : 0.2; }
      }
      dAlbedo = material_diffuse * c * m;
    }`;
  // The same share of visible road as contact shade (shade.js). Oil, tyre marks and
  // sprayed lines change the road below the haze, never the air in front of it.
  const WEARV = `
    attribute vec3 aPosition; attribute vec4 aUv; attribute vec4 aCol;
    uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform vec4 sky_sun; uniform float lt_night;
    varying vec4 vU; varying vec4 vC; varying vec4 vP;
    void main(void) {
      float clear = exp(-distance(aPosition, view_position) * sky_sun.w);
      vU = aUv; vC = aCol;
      vP = vec4(aPosition, clear / (clear + mix(6.0, 1.0, lt_night) * (1.0 - clear)));
      gl_Position = matrix_viewProjection * vec4(aPosition, 1.0);
    }`;
  const WEARF = `
    varying vec4 vU; varying vec4 vC; varying vec4 vP; uniform sampler2D gd_noise; uniform vec3 view_position;
    void main(void) {
      float k = floor(vC.a * 255.0 + 0.5), s = vC.r, m = 1.0, far = length(vP.xyz - view_position); vec2 p = vP.xz; vec4 a = texture2D(gd_noise, p * 0.19), b = texture2D(gd_noise, p * 0.9 + 0.3);
      if (k < 3.5) { float o = abs(vU.x) / vU.z + (b.b - 0.5) * 0.5; float w = fwidth(o); m = 1.0 - 0.52 * s * (1.0 - smoothstep(0.65 - w * 0.5, 1.0 + w, o)) / (1.0 + w); }
      else if (k < 4.5) { float r = length(vU.xy) + (a.b - 0.5) * 0.7 + (b.b - 0.5) * 0.35; m = 1.0 - s * (0.30 * (1.0 - smoothstep(0.35, 0.85, r)) + 0.42 * (1.0 - smoothstep(0.10, 0.42, r + (b.a - 0.5) * 0.5))) * (1.0 - smoothstep(0.8, 1.0, max(abs(vU.x), abs(vU.y)))); }
      else if (k < 5.5) { m = 1.0 - s * 0.42 * (1.0 - smoothstep(0.55, 1.0, abs(vU.x) / vU.z)) * (0.5 + b.r); }
      else if (k < 6.5) { float r = length(vU.xy * vec2(1.0, 0.9)) + (a.b - 0.5) * 0.55 + (b.b - 0.5) * 0.2; m = 1.0 - 0.36 * s * (1.0 - smoothstep(0.55, 0.80, r)); }
      else if (k < 7.5) { float o = abs(vU.x + (b.b - 0.5) * 0.06); float w = fwidth(vU.x); m = 1.0 - 0.62 * s * (1.0 - smoothstep(0.004, 0.016 + w, o)) * min(1.0, 0.016 / max(0.008, w)); }
      vec3 col = vec3(1.0); if (k > 7.5) { // sprayed by whoever has a pipe down there: blue water, orange phone, red power, yellow gas, white for the digger
        vec2 u = vec2(vU.x + (a.r - 0.5) * 0.10, vU.y); float l = vU.w, y = abs(u.y - l * 0.5), w = 0.017 + 0.012 * b.r, d = max(abs(u.x) - w, y - l * 0.5 + 0.06), tip = max(abs(abs(u.x) - (l * 0.5 - 0.06 - y) * 0.7) - w * 0.8, abs(l * 0.5 - 0.15 - y) - 0.09); if (u.y > l * 0.5 && abs(vC.b - 0.4) > 0.2) d = min(d, tip); if (vC.b > 0.75) d = min(d, max(abs(length(u - vec2(0.22, l * 0.62)) - 0.075) - 0.018, 0.0)); if (abs(vC.b - 0.25) < 0.1) d = abs(length(vec2(u.x, vU.y - l * 0.5)) - l * 0.44 + (b.b - 0.5) * 0.05) - 0.030; float in_ = (1.0 - smoothstep(-0.006, 0.016 + fwidth(vU.x), d)) * smoothstep(0.40, 0.66, b.b + s * 0.34);
        float q = floor(vC.g * 255.0 / 40.0 + 0.5); col = mix(vec3(1.0), q < 0.5 ? vec3(0.75, 1.10, 1.70) : q < 1.5 ? vec3(1.80, 1.15, 0.62) : q < 2.5 ? vec3(1.65, 0.72, 0.70) : q < 3.5 ? vec3(1.75, 1.45, 0.50) : vec3(1.75), in_ * s); m = 1.0; }
      m = mix(m, 1.0, smoothstep(70.0, 150.0, far));
      vec3 mark = m * mix(col, vec3(1.0), smoothstep(40.0, 90.0, far));
      gl_FragColor = vec4(mix(vec3(1.0), mark, vP.w) * 0.5, 1.0);
    }`;

  // ---------- materials and meshes
  // one mesh at a time, freed before the next: [material, its Buf]
  function* woven() {
    for (const [n, B] of City.packs(bufs, 4)) {
      const w1 = n === 'wear', c = B.p.length / 3, S = w1 ? 8 : 10, data = new ArrayBuffer(c * S * 4), f = new Float32Array(data), s = new Int16Array(data), u = new Uint32Array(data), P = B.p.a, N = B.n.a, T = B.t.a, K = new Uint32Array(B.c.a.buffer, 0, c);
      for (let i = 0, o = 0; i < c; i++, o += S) { f[o] = P[i * 3]; f[o + 1] = P[i * 3 + 1]; f[o + 2] = P[i * 3 + 2]; u[o + 3] = K[i]; f[o + 4] = T[i * 4]; f[o + 5] = T[i * 4 + 1]; f[o + 6] = T[i * 4 + 2]; f[o + 7] = T[i * 4 + 3]; if (!w1) for (let q = 0; q < 3; q++) s[o * 2 + 16 + q] = N[i * 3 + q]; }
      yield [n, B, data, c]; City.freeBuf(B);
    } bufs = null;
  }
  let cooked = null; Ground.cook = function* () { cooked = []; if (lists) return; for (const [n, B, data, c] of woven()) { cooked.push([n, City.cook(n === 'wear' ? 'wear' : 'ground', data, c, B.p.a, B.i)]); yield; } }; // on the other processor
  Ground.save = () => ({ seed, sub: sub.slice(), gx: gx.slice(), gz: gz.slice() /* copies: the worker goes on asking for heights */, above, dips, parts, cooked, lines: Ground.lines, stops: Ground.stops, drains: Ground.drains, holes: Ground.holes, unplaced: Ground.unplaced, repairs: Ground.repairs, ms: Ground.stats.ms });
  Ground.load = o => { seed = o.seed; G = City.d.h; F2 = City.fine; sub = o.sub; gx = o.gx; gz = o.gz; above = o.above; Ground.dip = dipper(dips = o.dips); parts = o.parts; cooked = o.cooked; Ground.lines = o.lines; Ground.stops = o.stops; Ground.drains = o.drains; Ground.holes = o.holes; Ground.unplaced = o.unplaced; Ground.repairs = o.repairs; Ground.stats = { ms: o.ms }; underfoot(); };
  Ground.floor = () => ({ cooked, parts }); // what the other worker hands over; the page puts it with the rest
  Ground.form = w1 => { const F = pc.TYPE_FLOAT32; return [[pc.SEMANTIC_POSITION, 3, F], [pc.SEMANTIC_COLOR, 4, pc.TYPE_UINT8, 1], ...w1 ? [[pc.SEMANTIC_TEXCOORD0, 4, F]] : [[pc.SEMANTIC_TEXCOORD0, 2, F], [pc.SEMANTIC_TEXCOORD1, 2, F], [pc.SEMANTIC_NORMAL, 4, pc.TYPE_INT16, 1]]]; }; // what the numbers of a corner are
  Ground.finish = function* (app) {
    const T0 = performance.now(), dev = app.graphicsDevice, noise = noiseTex(dev); dev.scope.resolve('wx_wet').setValue(0); yield;
    const pic = function* (n, ...a) { yield; return window.Paint && (yield* Paint.ready(n, ...a)) || Tex[n](...a); }, road = yield* pic('roadTex'), crack = yield* pic('crackTex'), walk = yield* pic('walkTex'), grass = yield* pic('grassTex'), grey = yield* pic('greyTex', 'road grey', 206); Ground.tex = { road: grey, walk: yield* pic('greyTex', 'walk grey', 236, 1), grass, noise }; yield;
    const water = (window.Water && Water.level !== undefined ? Water.level : -.4).toFixed(2);
    // Where two layers share a place within a few millimetres the eye must always see the same one on top: each kind is lifted by some millimetres (RANK), as an eye 1.2 m above
    // the road sees them, at any distance and in depth only: nothing moves in the picture. The offset is a fixed number of the depth range, so it asks for the camera's near plane (Ground.near)
    const RANKED = `
      uniform float gd_near;
      float gRank(float kind, float wear) {
        #ifdef GD_PAINT
          return 5.0 + 2.6 * (1.0 - wear) + 0.3 * mod(kind, 8.0);
        #else
          ${Object.entries(RANK).map(([kind, rank]) => `if (kind == ${kind}.0) return ${rank.toFixed(1)};`).join('\n          ')}
          return 0.0;
        #endif
      }`;
    const LIFT = 'gl_Position.z -= 0.00167 * gd_near * gRank(floor(vertex_color.a * 255.0 + 0.5), fract(vertex_texCoord1.x));';
    // on a wet road the street stands upside down: look.js
    const wetReflection = (dry, patches) => dry.replace('vec3 calcReflection', window.Look.WET + '\nvec3 calcDry').replace('void addReflection', `
      vec3 calcReflection(vec3 r, float gloss) { vec3 c = calcDry(r, gloss);
      ${patches ? RAIN_MIRROR : ''}
      return wx_wet > 0.0 ? wetStreet(vPositionW, r, gloss, c) : c; }
      void addReflection`);
    const std = (map, chunk, bias, defs) => { const m = new pc.StandardMaterial(); m.useMetalness = true; m.metalness = 0; m.gloss = .2; m.diffuseVertexColor = true; m.vertexColorGamma = true; m.diffuseMap = map; m.aoMap = noise; m.aoMapUv = 1; m.aoIntensity = 1; m.depthBias = bias; m.slopeDepthBias = bias; m.shaderChunksVersion = '2.24'; m.setParameter('gd_map', map); m.setParameter('gd_noise', noise); m.setParameter('gd_road', road); if (chunk === ROAD) { m.setParameter('gd_crack', crack); m.setParameter('gd_sun', window.Sky && Sky.sunDir || [-.92, .35, .17]); }
      const c = m.getShaderChunks(pc.SHADERLANGUAGE_GLSL); c.set('diffusePS', (defs || '') + chunk.replace(/WATER/g, `(${water})`)); c.set('normalMapPS', 'void getNormal() { dNormalW = normalize(dVertexNormalW + gN); }'); c.set('glossPS', 'void getGlossiness() { dGlossiness = gG + 0.0000001; }'); c.set('aoPS', 'void getAO() { dAo = gA; }');
      const patches = chunk === ROAD || chunk === WALK;
      if (patches) m.setParameter('gd_rain', rainTile ? 1 : 0);
      if (window.Look && window.Look.WET) c.set('reflectionEnvPS', wetReflection(pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL).get('reflectionEnvPS'), patches));
      if (bias) { c.set('litUserDeclarationVS', (defs || '') + RANKED); c.set('litUserMainEndVS', LIFT); m.setParameter('gd_near', NEAR); }
      m.update(); return m; };
    const mats = Ground.mats = { road: std(road, ROAD, 0), paint: std(road, ROAD, -2, '\n#define GD_PAINT\n'), walk: std(walk, WALK, -1), grass: std(grass, GRASS, -1) };
    const w = mats.wear = new pc.ShaderMaterial({ uniqueName: 'groundWear', attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0, aCol: pc.SEMANTIC_COLOR }, vertexGLSL: WEARV, fragmentGLSL: WEARF });
    w.blendType = pc.BLEND_MULTIPLICATIVE2X; w.depthWrite = false; w.depthBias = -3; w.slopeDepthBias = -3; w.setParameter('gd_noise', noise); w.update();
    const list = [];
    let tris = 0; for (const [n, B, data, c] of cooked || woven()) {
      yield; const w1 = n === 'wear', m = B.cooked ? City.serve(B) : City.raw(w1 ? 'wear' : 'ground', () => Ground.form(w1), data, c, B.p.a, B.i);
      const mi = new pc.MeshInstance(m, mats[n]); mi.castShadows = false; if (w1) mi.drawOrder = -1; list.push(mi); tris += B.i.length / 3; if (B.cooked) City.freeBuf(B);
    } cooked = null;
    const e = new pc.Entity('ground'); e.addComponent('render', { meshInstances: list, castShadows: false, receiveShadows: true }); app.root.addChild(e); Ground.stats = { tris, meshes: list.length, ms: Ground.stats.ms + Math.round(performance.now() - T0), parts };
  }
}
