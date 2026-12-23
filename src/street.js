// Street hardware: lamps, signals, signs, meters, hydrants, racks, stops, rails, wires, platforms.
// kit: buf(material,x,z) returns the merged geometry buffer for that map tile; box(), cyl(), addText() draw into it.
// Fills City.lampBuf (signal lamp groups), City.signals and City.scoot.
// Lamp groups: `<phase><axis><r|y|g>` for traffic, `<phase><axis><w|h|c1..c9>` for pedestrians (see Street.pedLamp).
// Everything kerbside is placed from the surveyed kerb lines and moved off walls, doors, trees and crosswalk mouths.
const Street = {}; window.Street = Street;
Street.kerbBy = 'ground'; // ground.js cuts the crossing ramps into the sidewalk and draws covers, drains and hydrant and meter kerb paint
{
  // City records that are not in city.json, in decimetres (SFMTA meters.json and signs.json, December 2026):
  // pay stations, the numbered spaces they serve (no post of their own), and street name blades away from signals.
  const PAY = [191, -1657, 375, -1489, 356, -1657, 946, -2642, 1038, -2642, 729, -2439, 1527, -2442, 1308, -2643, 1796, -2645, 90, -1901, -100, -2054, 729, -2439, 462, -2641, 90, -1218, 2294, -2646, -2371, -2438, -3296, -2433, -3071, -2635, -2488, -2438, -2270, -1312, -1529, -2640, -2209, -2641, -1475, -2438, -2556, -1905, 8240, -2478, 8240, -2478, 7781, -2007, 8923, -1885, 8022, -1086, 8480, -1492, 7621, -1460, 7781, -1627, 8637, -1086, 8269, -2636, 9227, -1609, -3110, 3286, -2426, 3286, -1334, 2324, -1105, 2324, -715, 962, -105, 129, 85, 280, 2598, 1408, 3071, 1409, 3654, 903, 4634, 1904, 2657, 423, 3913, 2271, 3347, 1218, 3378, 1408, 2293, -2444, 4596, -2865, 2853, -2055, 4372, -2556, 4193, -2468, 3461, -2466, 4523, -2882, 3214, -2612, 2853, -2920, 2536, -1670, 2507, -1493, 2398, -1669, 2386, -715, 2660, -1204, 743, -519, 1410, -520, 842, -710, 1663, -711, 6012, 696, 6440, -538, 5623, 199, 6672, -718, 5598, 1063, 7142, -550, 6330, 415, 7124, -717, 6836, -34, -1066, -707, -404, -517, -166, -518, -1946, -1312, -1214, -1165, -1166, -516, -1972, -515, -714, -135, -484, -708, -100, -1170, -1383, -1899, -1214, -2199, -1418, -1311, -1860, -705, 5621, -360, 5429, -358, 3356, -714, 3654, -326, 6046, -550, 5432, 189, 5961, -721, 3153, -523, -3084, -509, -3177, -706, 710, 696, 709, 1004, 707, 1160, -104, 813, -106, 2088, 87, 2053, 86, 1076, 690, 1411, 87, 2053, -572, 1225, -735, 1416, 550, 1221, -108, 1709, 2293, 1408, 3283, 2298, 2846, 2045, 1740, 1409, 1798, 2314, 1696, 1219, -351, -2438, -631, -2640, -100, -2806, -854, -2443, -3050, 294, -3428, 294, -2996, 446, -3127, 294, -3214, 446, -1742, 1223];
  const PAID = [137, -1657, 137, -1657, 168, -1657, 220, -1657, 247, -1657, 278, -1657, 321, -1489, 353, -1489, 392, -1490, 302, -1657, 330, -1657, 385, -1657, 413, -1657, 913, -2642, 925, -2642, 936, -2642, 958, -2642, 971, -2642, 981, -2642, 993, -2642, 1004, -2642, 1016, -2642, 1028, -2642, 1047, -2643, 1058, -2643, 1069, -2643, -2401, -2438, -2386, -2438, -2355, -2438, -2340, -2438, -2340, -1312, -2315, -1312, -2297, -1312, -2247, -1312, -2225, -1312, -2456, 3286, -2440, 3286, -2410, 3286, -2397, 3286, -1356, 2324, -1344, 2324, -1324, 2324, -1315, 2324, 2565, 1408, 2576, 1408, 2587, 1408, 2609, 1407, 2621, 1408, 3019, 1409, 3038, 1409, 3058, 1409, 3086, 1409, 3101, 1409, 2481, -1670, 2509, -1670, 2619, -1670, 2395, -1493, 2395, -1493, 2424, -1493, 2449, -1493, 2476, -1493, 2531, -1493, 2558, -1493, 2587, -1493, 2612, -1493, 2293, -1669, 2294, -1669, 2314, -1669, 2426, -1669, 2453, -1670, 708, 1021, 709, 804, 710, 905, 707, 1100, 708, 1021, 709, 1041, 709, 1082, 710, 1060, 706, 1114, 707, 1130, 708, 1145, 708, 1174, -3101, 294, -3076, 294, -2990, 294, -2961, 294, -2933, 294, -3449, 294];
  const NAMES = [[-2248, 2552, '4TH ST'], [-2635, 2734, 'KING ST'], [3030, 2712, 'KING ST'], [3028, 2712, '2ND ST'], [5453, -723, 'DELANCEY ST'], [5475, -731, 'BRANNAN ST'], [5569, -531, 'DELANCEY ST'], [5588, -552, 'BRANNAN ST'], [-679, -616, 'RITCH ST'], [-1215, -726, 'ZOE ST'], [-716, 1205, 'RITCH ST'], [1328, -1373, 'JACK LONDON ALLEY'], [1323, -1376, 'SOUTH PARK'], [1328, -1802, 'JACK LONDON ALLEY'], [1316, -2183, 'TABER PL'], [1379, -2148, 'JACK LONDON ALLEY'], [104, -991, 'VARNEY PL'], [1338, -1058, 'VARNEY PL'], [106, -1500, 'SOUTH PARK'], [1337, -1808, 'SOUTH PARK'], [2861, -1925, 'FEDERAL ST'], [2860, -1328, 'DE BOOM ST'], [-2874, 487, 'BLUXOME ST'], [-2876, 452, 'BLUXOME ST'], [-2673, -1245, 'FREELON ST'], [-1206, -2449, 'ZOE ST'], [-2881, -1245, 'FREELON ST'], [-2778, -1872, 'WELSH ST'], [5613, -2363, 'DELANCEY ST'], [4560, -2433, 'RINCON ST'], [2084, 1316, 'STANFORD ST'], [3709, -624, 'COLIN P KELLY JR ST']];
  // Colours. The King Street and Embarcadero steel blue, black signal heads, yellow platform edges and
  // glass platform canopies follow photographs of 2nd & King (Wikimedia Commons, 2008 and 2017). Others are assumed.
  const LC = { g: [2, 150, 62], y: [185, 72, 2], r: [135, 2, 1], w: [150, 165, 185], h: [170, 32, 2], c: [170, 32, 2] }; // linear values for the unlit lamp material
  const TAU = Math.PI * 2;

  Street.build = function* (d, kit) { // a generator, see City.steps
    const { buf, box, cyl, shade, H, rand, addPost, addSeg, addText, Buf } = kit;
    const h = City.h, surf = City.surf, C = v => v / 100, pr = d.pr;
    const gy = (x, z) => h(x, z) + .15 - (window.Ground && Ground.dip ? Ground.dip(x, z) : 0); // sidewalk surface
    const GALV = H('#8f9598'), DARK = H('#34393c'), BLACK = H('#17191a'), BLUE = H('#4a6a80'), POWDER = H('#86a8bf'), blue = x => x > 480 ? POWDER : BLUE, // steel blue on King St, powder blue along the Embarcadero
      YEL = H('#e3b32c'), WHITE = H('#ecebe6'), CONC = H('#b9b5ab');
    const hw = City.hw = [], note = (k, x, y, z, r, top, o) => { hw.push([k, x, y, z, r, top, o]); }; // register, used by the checker script

    // ---------- small shapes
    // local frame: a to the right, u up, o out of the face; the face looks along (sin yaw, cos yaw)
    const frame = (x, y, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (a, u, o = 0) => [x + c * a + s * o, y + u, z - s * a + c * o]; };
    const plate = (B, P, a0, a1, u0, u1, o, col, uv) => B.quad(P(a0, u0, o), P(a1, u0, o), P(a1, u1, o), P(a0, u1, o), col, uv);
    const back = (B, P, a0, a1, u0, u1, o, col) => B.quad(P(a1, u0, o), P(a0, u0, o), P(a0, u1, o), P(a1, u1, o), col);
    const pipe = (B, pts, r0, r1, n, col) => { for (let i = 0; i + 1 < pts.length; i++) { const k = i / (pts.length - 1), l = (i + 1) / (pts.length - 1); cyl(B, pts[i], pts[i + 1], r0 + (r1 - r0) * k, r0 + (r1 - r0) * l, n, col, false); } };
    // surface of revolution; rows are [radius, height, colour of the band above]
    const lathe = (B, x, y, z, rows, n, col, turn = 0) => {
      for (let j = 0; j + 1 < rows.length; j++) { const [r0, v0, c] = rows[j], [r1, y1] = rows[j + 1], y0 = !j && !v0 && r0 ? -.08 : v0, sl = Math.hypot(y1 - y0, r0 - r1) || 1, ny = (r0 - r1) / sl, nh = (y1 - y0) / sl, k = B.p.length / 3, q = c || col;
        for (let i = 0; i <= n; i++) { const g = turn - i / n * TAU, cs = Math.cos(g), sn = Math.sin(g); B.v(x + cs * r0, y + y0, z + sn * r0, cs * nh, ny, sn * nh, 0, 0, q); B.v(x + cs * r1, y + y1, z + sn * r1, cs * nh, ny, sn * nh, 0, 1, q); }
        for (let i = 0; i < n; i++) { const a = k + i * 2; if (r0 > 0) B.i.push(a, a + 2, a + 1); if (r1 > 0) B.i.push(a + 1, a + 2, a + 3); } }
    };
    const disc = (B, P, a, u, o, r, n, col) => { const k = B.p.length / 3, m = P(a, u, o), e = P(a, u, o + 1), N = [e[0] - m[0], e[1] - m[1], e[2] - m[2]]; for (let i = 0; i < n; i++) { const g = (i + .5) / n * TAU; B.v(...P(a + Math.cos(g) * r, u + Math.sin(g) * r, o), ...N, 0, 0, col); } for (let i = 1; i + 1 < n; i++) B.i.push(k, k + i, k + i + 1); };
    const flat = (B, pts, col, up) => { const k = B.p.length / 3; for (const [x, z] of pts) B.v(x, h(x, z) + up, z, 0, 1, 0, x, z, col); for (let i = 1; i + 1 < pts.length; i++) B.i.push(k, k + i, k + i + 1); }; // points counter-clockwise from above
    const ccw = pts => { let s = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; }); return s > 0 ? pts.reverse() : pts; };

    // ---------- lookups: buildings, kerbs, things already standing
    const cells = (s) => { const m = new Map(); return { add(x0, z0, x1, z1, v) { for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) { const k = i * 4096 + j; m.has(k) ? m.get(k).push(v) : m.set(k, [v]); } }, at(x, z) { return m.get(Math.floor(x / s) * 4096 + Math.floor(z / s)) || []; } }; };
    const BG = cells(24); for (const b of d.b) { const r = b[0]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, C(r[i])); x1 = Math.max(x1, C(r[i])); z0 = Math.min(z0, C(r[i + 1])); z1 = Math.max(z1, C(r[i + 1])); } BG.add(x0 - 1, z0 - 1, x1 + 1, z1 + 1, [b[0], b[1], x0, x1, z0, z1]); }
    const inTri = (V, a, b, c, x, z) => { const X = i => C(V[i * 2]), Z = i => C(V[i * 2 + 1]), f = (p, q) => (X(q) - X(p)) * (z - Z(p)) - (Z(q) - Z(p)) * (x - X(p)), s = f(a, b), t = f(b, c), u = f(c, a); return (s >= 0 && t >= 0 && u >= 0) || (s <= 0 && t <= 0 && u <= 0); };
    const inBld = Street.inBld = (x, z) => BG.at(x, z).some(([V, I, x0, x1, z0, z1]) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; for (let i = 0; i < I.length; i += 3) if (inTri(V, I[i], I[i + 1], I[i + 2], x, z)) return true; return false; });
    const wall = (x, z) => { let m = 9; City.near(x, z, ([a, b, c, e]) => { const ex = c - a, ez = e - b, u = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); m = Math.min(m, Math.hypot(x - a - ex * u, z - b - ez * u)); }); return m; };

    const KG = cells(6), polys = [];
    yield; for (const [list, isl] of [[d.kerb, 0], [d.islk, 1]]) for (const L of list) {
      const P = { x: [], z: [], s: [0], isl, k: [] }; polys.push(P); for (let i = 0; i < L.length; i += 2) { P.x.push(C(L[i])); P.z.push(C(L[i + 1])); } P.b = [Math.min(...P.x), Math.max(...P.x), Math.min(...P.z), Math.max(...P.z)];
      for (let i = 0; i + 1 < P.x.length; i++) {
        const x1 = P.x[i], z1 = P.z[i], x2 = P.x[i + 1], z2 = P.z[i + 1], l = Math.hypot(x2 - x1, z2 - z1); P.s.push(P.s[i] + l); if (l < .02) { P.k.push(null); continue; }
        let nx = -(z2 - z1) / l, nz = (x2 - x1) / l; const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2; let a = 0; for (const q of [.5, .8, 1.2]) a += (surf(mx + nx * q, mz + nz * q) ? 1 : 0) - (surf(mx - nx * q, mz - nz * q) ? 1 : 0); if (!a) { P.k.push(null); continue; } if (a > 0) { nx = -nx; nz = -nz; }
        const k = { P, i, x1, z1, x2, z2, l, nx, nz }; P.k.push(k); KG.add(Math.min(x1, x2) - 6, Math.min(z1, z2) - 6, Math.max(x1, x2) + 6, Math.max(z1, z2) + 6, k);
      }
    }
    // nearest kerb: point on it, normal toward the road, signed distance behind it
    const kerbAt = Street.kerbAt = (x, z, isl = 1) => { let b = null, bd = 1e9; for (const k of KG.at(x, z)) { if (!isl && k.P.isl) continue; const t = Math.max(0, Math.min(1, ((x - k.x1) * (k.x2 - k.x1) + (z - k.z1) * (k.z2 - k.z1)) / (k.l * k.l))), px = k.x1 + (k.x2 - k.x1) * t, pz = k.z1 + (k.z2 - k.z1) * t, D = Math.hypot(x - px, z - pz); if (D < bd) { bd = D; b = { k, t, x: px, z: pz, nx: k.nx, nz: k.nz, d: D, s: k.P.s[k.i] + t * k.l }; } } return b; };
    const kerbFar = (x, z) => { let b = null, bd = 60; for (const P of polys) if (!P.isl && x > P.b[0] - bd && x < P.b[1] + bd && z > P.b[2] - bd && z < P.b[3] + bd) for (const k of P.k) { if (!k) continue; const t = Math.max(0, Math.min(1, ((x - k.x1) * (k.x2 - k.x1) + (z - k.z1) * (k.z2 - k.z1)) / (k.l * k.l))), D = Math.hypot(x - k.x1 - (k.x2 - k.x1) * t, z - k.z1 - (k.z2 - k.z1) * t); if (D < bd) { bd = D; b = [k.x1 + (k.x2 - k.x1) * t, k.z1 + (k.z2 - k.z1) * t]; } } return b; };
    const along = (P, s) => { const L = P.s[P.s.length - 1]; s = ((s % L) + L) % L; let a = 0, b = P.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; P.s[m] <= s ? a = m : b = m; } const l = P.s[b] - P.s[a] || 1, t = (s - P.s[a]) / l, k = P.k[a]; return k && { x: P.x[a] + (P.x[b] - P.x[a]) * t, z: P.z[a] + (P.z[b] - P.z[a]) * t, nx: k.nx, nz: k.nz, end: P.s[b], k }; };

    const OG = cells(4), taken = (x, z, r) => { OG.add(x - r - 1, z - r - 1, x + r + 1, z + r + 1, [x, z, r]); }, free = (x, z, r) => !OG.at(x, z).some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + r);
    // rails, so nothing stands where a train sweeps past
    const RG = cells(6); for (const L of d.rail) if (!L[0]) for (let i = 1; i + 3 < L.length; i += 2) { const q = [C(L[i]), C(L[i + 1]), C(L[i + 2]), C(L[i + 3])]; RG.add(Math.min(q[0], q[2]) - 3, Math.min(q[1], q[3]) - 3, Math.max(q[0], q[2]) + 3, Math.max(q[1], q[3]) + 3, q); }
    const LG = cells(8); for (const L of d.lanes) for (let i = 2; i + 3 < L.length; i += 2) { const q = [C(L[i]), C(L[i + 1]), C(L[i + 2]), C(L[i + 3])], n = Math.max(1, Math.ceil(Math.hypot(q[2] - q[0], q[3] - q[1]) / 40)); for (let k = 0; k < n; k++) { const f = t => [q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t], a = f(k / n), b = f((k + 1) / n); LG.add(Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.max(a[0], b[0]) + 3, Math.max(a[1], b[1]) + 3, [...a, ...b]); } }
    const inLane = (x, z, r) => LG.at(x, z).some(([a, b, c, e]) => { const X = c - a, Z = e - b, t = Math.max(0, Math.min(1, ((x - a) * X + (z - b) * Z) / (X * X + Z * Z || 1))); return Math.hypot(x - a - X * t, z - b - Z * t) < 1.55 + r; }); // half a car and a mirror
    const railAt = (x, z) => { let m = 9; for (const [a, b, c, e] of RG.at(x, z)) { const X = c - a, Z = e - b, t = Math.max(0, Math.min(1, ((x - a) * X + (z - b) * Z) / (X * X + Z * Z || 1))); m = Math.min(m, Math.hypot(x - a - X * t, z - b - Z * t)); } return m; };
    yield; for (const [X, Z] of d.trees) taken(C(X), C(Z), .5);
    yield; for (const s of City.shops || []) taken(s.x + s.nx * .8, s.z + s.nz * .8, .95);
    // crosswalk mouths: where each marked crossing meets the kerb
    const ramps = [];
    yield; for (const [X1, Z1, X2, Z2] of d.x) for (const [x, z, ox, oz] of [[C(X1), C(Z1), C(X2), C(Z2)], [C(X2), C(Z2), C(X1), C(Z1)]]) {
      const l = Math.hypot(ox - x, oz - z) || 1, ux = (ox - x) / l, uz = (oz - z) / l; let g = null; // walk from outside the end inward until the road starts
      for (let q = -4; q < Math.min(7, l / 2); q += .25) if (!surf(x + ux * q, z + uz * q) && surf(x + ux * (q - .5), z + uz * (q - .5))) { g = kerbAt(x + ux * q, z + uz * q); break; }
      if (!g || g.d > .8 || g.nx * ux + g.nz * uz < .45) continue; ramps.push(g); taken(g.x - g.nx * .8, g.z - g.nz * .8, 1.25);
    }

    // stand something at the kerb: slide along until the spot is on the sidewalk, clear of walls, doors, trees and other things
    const SL = [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1, -3.1, 4, -4, 5.2, -5.2, 6.5, -6.5];
    const spot = (x, z, set, r, isl = 1, gap = .35) => {
      const g = kerbAt(x, z, isl); if (!g || g.d > 6) return null; const P = g.k.P;
      for (const o of SL) { const a = along(P, g.s + o); if (!a) continue; const px = a.x - a.nx * set, pz = a.z - a.nz * set; if (!surf(px - a.nx * .3, pz - a.nz * .3) || !surf(px, pz) && set > .6 || inBld(px, pz) || wall(px, pz) < r + gap || !free(px, pz, r) || railAt(px, pz) < 1.75 + r || inLane(px, pz, r)) continue; const q = kerbAt(px, pz); if (q.d < Math.min(set, r + .15) - .06) continue; return { x: px, z: pz, y: gy(px, pz), yaw: Math.atan2(a.nx, a.nz), nx: a.nx, nz: a.nz, s: g.s + o, P }; }
      return null;
    };
    // keep something that stands away from the kerb where the survey has it, unless that is inside a wall or in the road
    const stay = (x, z, set, r) => { const g = kerbAt(x, z); if (surf(x, z) && (!g || g.d > set) && !inBld(x, z) && wall(x, z) > r + .1 && free(x, z, r) && railAt(x, z) > 1.75 + r && !inLane(x, z, r)) return { x, z, y: gy(x, z), yaw: g ? Math.atan2(g.nx, g.nz) : 0, nx: g ? g.nx : 0, nz: g ? g.nz : 1 }; return spot(x, z, set, r); };
    const claim = (k, p, r, top, post = r) => { taken(p.x, p.z, r); if (post) addPost(p.x, p.z, post); note(k, p.x, p.y, p.z, r, top); return p; };

    // ---------- street-name signs: white with black highway letters. The old ones on the corners are in capitals, with the hundred of the block and an
    // arrow the way the numbers rise; the new ones on the mast arms are in upper and lower case. Several names share one atlas cell, each sign shows its part.
    const mc = document.createElement('canvas').getContext('2d'), nameUV = {}, CAPH = 40, INKW = '#f3f3ee';
    const wide = s => s === '>' ? 58 : Type.width(mc, 'ov', CAPH, s, .02);
    const letter = names => { // pack names, widest first, into rows of at most 500 px
      const rows = []; for (const n of [...new Set(names)].filter(n => !nameUV[n]).sort((a, b) => wide(b) - wide(a))) { const w = Math.min(496, wide(n)) + 12, r = rows.find(r => r.w + w <= 508); if (r) { r.n.push([n, r.w, w]); r.w += w; } else rows.push({ n: [[n, 0, w]], w }); }
      for (const r of rows) { const uv = addText({ toString: () => 'names' + r.n.map(n => n[0]).join(), paint: (g, x, y) => { for (const [n, a, w] of r.n) if (n === '>') { g.fillRect(x + a + 8, y + 27, 32, 10); g.beginPath(); g.moveTo(x + a + 36, y + 12); g.lineTo(x + a + 62, y + 32); g.lineTo(x + a + 36, y + 52); g.fill(); } else Type.line(g, 'ov', CAPH, n, x + a + 6, y + 52, { tr: .02, al: 0, w: w - 12, min: .5 }); } }, INKW, '#101112'); if (!uv) continue; const U = (uv[2] - uv[0]) / 512, V = (uv[3] - uv[1]) / 64; for (const [n, a, w] of r.n) nameUV[n] = [uv[0] + (a + 2) * U, uv[1] + 1 * V, uv[0] + (a + w - 2) * U, uv[3] - 1 * V, (w - 4) / 62]; }
    };
    // the hundred of the block that begins at x, z and the way it runs; numbers rise toward King Street and toward 4th Street
    const near1 = (T, v) => T.find(q => Math.abs(q[0] - v) < 9), HUND = { '2ND ST': [[-256, 500], [-63, 600], [129, 700]], '3RD ST': [[-256, 500], [-63, 600], [129, 700]], '4TH ST': [[-256, 500], [-63, 600], [129, 700]], 'DELANCEY ST': [[-210, 500], [-41, 600]], 'BRYANT ST': [[770, 200], [276, 400], [-1, 500], [-277, 600]], 'BRANNAN ST': [[757, 200], [276, 300], [-1, 400], [-277, 500]], 'TOWNSEND ST': [[276, 100], [-1, 200], [-277, 300]], 'KING ST': [[276, 100], [-1, 200], [-277, 300]] };
    const block = (n, x, z) => { const T = HUND[n]; if (!T) return null; const ns = /^(\d|DEL)/.test(n), q = near1(T, ns ? z : x); return q && [String(q[1]), ns ? [0, 1] : [-1, 0]]; };
    const mixed = n => n.toLowerCase().replace(/(^|[ .])([a-z])/g, (m, a, b) => a + b.toUpperCase()), short = n => n.replace(/ ST$/, '');
    // black border, both sides; w, t in metres; b: [hundred, direction] or null. big: a mast-arm sign
    const blade = (n, x, y, z, yaw, w, t, b, big) => {
      const key = big ? mixed(n) : b ? short(n) : n, uv = nameUV[key]; if (!uv) return; const T = buf('text', x, z), B = buf('plain', x, z), WT = [255, 255, 255];
      for (const s of [1, -1]) {
        const Q = s > 0 ? frame(x, y, z, yaw) : frame(x, y, z, yaw + Math.PI), e = big ? .022 : .014; plate(B, Q, -w / 2, w / 2, 0, t, .008, BLACK); plate(T, Q, -w / 2 + e, w / 2 - e, e, t - e, .012, WT, [uv[0], uv[3] - .0006, uv[0] + .0004, uv[3] - .0002]);
        const m = big ? .07 : .03, side = b && nameUV[b[0]] ? (big ? .30 : .17) : 0, room = w - 2 * m - side, h = t * (big ? .66 : .74) * 62 / 52, nw = Math.min(room, h * uv[4]), cx = -side / 2, u0 = (t - h) / 2 - t * .015; plate(T, Q, cx - nw / 2, cx + nw / 2, u0, u0 + h, .016, WT, uv);
        if (side) { const q = nameUV[b[0]], v = nameUV['>'], hh = t * .42, qw = Math.min(side, hh * q[4]), c = w / 2 - m - side / 2 + .008, dir = Math.sign((Q(1, 0)[0] - Q(0, 0)[0]) * b[1][0] + (Q(1, 0)[2] - Q(0, 0)[2]) * b[1][1]) || 1, ah = t * .34, aw = ah * v[4]; plate(T, Q, c - qw / 2, c + qw / 2, t * .5, t * .5 + hh, .016, WT, q); plate(T, Q, c - aw / 2, c + aw / 2, t * .13, t * .13 + ah, .016, WT, dir > 0 ? v : [v[2], v[1], v[0], v[3]]); }
      }
    };

    // ---------- objects traced from aerial and street photos: the same kinds replace nearby city records, the rest are drawn at the end
    const SO = (d.site && d.site.objects) || [], traced = (re, t) => SO.filter(o => (!t || o.t === t) && re.test(o.note || '')).map(o => [o.x * 100, o.z * 100, o.yaw || 0]), join = (A, B, r) => [...A.filter((a, i) => !A.some((b, j) => j < i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 200)), ...(B || []).filter(b => !A.some(a => Math.hypot(a[0] - b[0], a[1] - b[1]) < r * 100))];
    const HYD = join(traced(/hydrant/i), pr.fire_hydrant, 9), BIN = join(traced(/litter bin/i), pr.waste_basket, 5), SEAT = join(traced(/wooden bench|metal bench|pale timber slats/i, 'bench'), pr.bench, 3), DOCKS = [...(pr.bicycle_rental || []), ...traced(/bay wheels/i).filter(a => !(pr.bicycle_rental || []).some(b => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1500))];

    // ---------- junctions
    const lanes = d.lanes.map(l => { const p = []; for (let i = 2; i < l.length; i += 2) p.push([C(l[i]), C(l[i + 1])]); return p; });
    const roads = (d.names || []).map(([n, L]) => [n, L.map(q => { const p = []; for (let i = 0; i < q.length; i += 2) p.push([C(q[i]), C(q[i + 1])]); return p; })]);
    const near = (p, x, z) => { let b = [1e9]; for (let i = 0; i + 1 < p.length; i++) { const [a, c] = p[i], ex = p[i + 1][0] - a, ez = p[i + 1][1] - c, l = ex * ex + ez * ez || 1e-6, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - c) * ez) / l)), D = Math.hypot(x - a - ex * t, z - c - ez * t); if (D < b[0]) { const q = Math.sqrt(l); b = [D, a + ex * t, c + ez * t, ex / q, ez / q]; } } return b; };
    const heading = (n, x, z) => { let b = [1e9]; for (const [m, L] of roads) if (m === n) for (const p of L) { const q = near(p, x, z); if (q[0] < b[0]) b = q; } return b; };
    const MAIN = { 276: '2nd St', '-1': '3rd St', '-277': '4th St' }, CROSS = { '-256': 'Bryant St', '-63': 'Brannan St', 129: 'Townsend St', 250: 'King St', '-161': 'South Park' };
    City.signals = d.sig.map(([x, z, t], i) => ({ x, z, t, ph: i % 2 })); City.lampBuf = {};
    const lamp = k => City.lampBuf[k] || (City.lampBuf[k] = new Buf());
    const junctions = d.sig.map(([x, z, t], i) => {
      let U = [1, 0], V = [0, 1], nu = CROSS[z], nv = MAIN[x];
      if (t === 1 && !nv) nv = 'Lusk St';
      if (t >= 2) { // through road first, then the side street
        const c = roads.map(([n]) => [n, heading(n, x, z)]).filter(q => q[1][0] < 22).sort((a, b) => a[1][0] - b[1][0]), thr = c.find(q => /Embarcadero/.test(q[0])) || c.find(q => /King/.test(q[0])) || c.find(q => /Bryant/.test(q[0])) || c[0];
        if (thr) { nu = thr[0]; const a = heading(nu, x, z), f = heading(nu, x + a[3] * 22, z + a[4] * 22), g = heading(nu, x - a[3] * 22, z - a[4] * 22), l = Math.hypot(f[1] - g[1], f[2] - g[2]) || 1; U = z === 250 ? [1, 0] : [(f[1] - g[1]) / l, (f[2] - g[2]) / l]; if (U[0] < 0) U = [-U[0], -U[1]]; }
        V = [-U[1], U[0]]; const side = c.find(q => q[0] !== nu && Math.abs(q[1][3] * U[0] + q[1][4] * U[1]) < .85); if (side && t === 3) { nv = side[0]; V = [side[1][3], side[1][4]]; if (V[1] < 0) V = [-V[0], -V[1]]; }
      }
      const side1 = roads.find(r => r[0] === (t === 1 ? (MAIN[x] ? 'South Park' : 'Lusk St') : '')), leg = D => t === 1 && Math.abs(MAIN[x] ? D[0] : D[1]) > .5 && !(side1 && side1[1].some(p => near(p, x + D[0] * 20, z + D[1] * 20)[0] < 6)) ? false : [16, 20, 25, 30].filter(q => { for (const o of [-4, 0, 4]) if (!surf(x + D[0] * q - D[1] * o, z + D[1] * q + D[0] * o)) return true; return false; }).length >= 3;
      const J = { x, z, t, ph: i % 2, U, V, nu, nv, wide: /King|Embarc/.test(nu || ''), legs: {} }; for (const [k, D] of [['U', U], ['-U', [-U[0], -U[1]]], ['V', V], ['-V', [-V[0], -V[1]]]]) J.legs[k] = t === 2 && /V/.test(k) ? false : leg(D);
      return J;
    });
    const nice = n => (n || '').toUpperCase(); { const all = junctions.flatMap(j => [[j.nu, j], [j.nv, j]]).filter(q => q[0]).map(([n, j]) => [nice(n), block(nice(n), j.x, j.z)]); letter(['>', ...all.map(q => mixed(q[0])), ...all.map(([n, b]) => b ? short(n) : n), ...all.flatMap(q => q[1] ? [q[1][0]] : []), ...NAMES.flatMap(([X, Z, n]) => { const b = block(n, X / 10, Z / 10); return b ? [short(n), b[0]] : [n]; })]); }

    // a three-section vehicle head: x,y,z is the bottom centre of the housing
    const vhead = (x, y, z, yaw, key, small) => {
      const B = buf('plain', x, z), T = buf('two', x, z), P = frame(x, y, z, yaw), s = small ? .24 : .35, w = small ? .13 : .172, r = small ? .095 : .145, H3 = s * 3;
      box(B, ...P(0, 0, 0), w * 2, H3, .2, yaw, BLACK); B.quad(P(-w, 0, -.1), P(w, 0, -.1), P(w, 0, .1), P(-w, 0, .1), BLACK);
      if (!small) { plate(B, P, -.31, .31, -.13, H3 + .13, .02, BLACK); back(B, P, -.31, .31, -.13, H3 + .13, .015, H('#2a2d2e')); }
      ['g', 'y', 'r'].forEach((c, q) => {
        const u = s * (q + .5); disc(B, P, 0, u, .105, r, 7, H({ g: '#0f2a22', y: '#33260c', r: '#330f0c' }[c]));
        disc(lamp(key + c), P, 0, u, .112, r * .97, 10, LC[c]);
        const A = small ? 3 : 5, l = small ? .13 : .25; for (let k = 0; k < A; k++) { const g = -.35 + k / A * 3.84, e = -.35 + (k + 1) / A * 3.84, v = r + .012; T.quad(P(Math.cos(g) * v, u + Math.sin(g) * v, .1), P(Math.cos(e) * v, u + Math.sin(e) * v, .1), P(Math.cos(e) * v, u + Math.sin(e) * v, .1 + l), P(Math.cos(g) * v, u + Math.sin(g) * v, .1 + l), BLACK); }
        if (small) { const L = lamp(key + c); for (const a of [-.045, .045]) disc(L, P, a, u - .02, .116, .034, 6, shade(LC[c], .25)); } // bicycle symbol: two wheels
      });
      note('head', ...P(0, 0, 0), .3, y + H3, { yaw, key });
    };
    const SEG = [[-.5, .5, .4, .5], [.4, .5, 0, .5], [.4, .5, -.5, 0], [-.5, .5, -.5, -.4], [-.5, -.4, -.5, 0], [-.5, -.4, 0, .5], [-.5, .5, -.05, .05]], DIG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
    // countdown pedestrian head: walking figure, raised hand and one digit, each in its own lamp group
    const phead = (x, y, z, yaw, key) => {
      const B = buf('plain', x, z), P = frame(x, y, z, yaw); box(B, x, y, z, .46, .42, .16, yaw, BLACK); buf('two', x, z).quad(P(-.24, .43, .07), P(.24, .43, .07), P(.24, .41, .27), P(-.24, .41, .27), BLACK);
      const W = lamp(key + 'w'), R = lamp(key + 'h'), q = (L, a0, a1, u0, u1, c, sk = 0) => L.quad(P(a0, u0, .086), P(a1, u0, .086), P(a1 + sk, u1, .086), P(a0 + sk, u1, .086), c), X = -.11, U = .2;
      disc(W, P, X, U + .135, .086, .03, 6, LC.w); q(W, X - .028, X + .028, U - .02, U + .1, LC.w); q(W, X - .075, X - .045, U - .16, U - .02, LC.w, .05); q(W, X + .035, X + .065, U - .16, U - .02, LC.w, -.045); q(W, X + .028, X + .085, U + .0, U + .03, LC.w); q(W, X - .08, X - .05, U - .01, U + .08, LC.w, .03);
      q(R, X - .06, X + .055, U - .15, U + .01, LC.h); for (let k = 0; k < 4; k++) q(R, X - .06 + k * .03, X - .036 + k * .03, U + .01, U + .11 + (k === 1 || k === 2 ? .035 : 0), LC.h); q(R, X + .055, X + .085, U - .1, U - .01, LC.h, .025);
      for (let n = 1; n < 10; n++) { const L = lamp(key + 'c' + n); for (const s of DIG[n]) { const [a, b, c, e] = SEG['abcdefg'.indexOf(s)]; q(L, .11 + a * .15, .11 + b * .15, U + c * .27, U + e * .27, LC.c); } }
      note('ped', x, y, z, .3, y + .42, { yaw, key });
    };

    const corner = (J, a, b) => { // nearest sidewalk point in the corner between leg a·U and leg b·V
      const { U, V } = J, mn = J.wide ? (/Emb/.test(J.nu) || J.x > 480 ? 11 : 17) : 7; let best = null, bd = 1e9;
      for (let p = J.t === 2 ? 1.5 : 6; p < 30; p += .75) for (let q = mn; q < 34; q += .75) { const D = p * p + q * q; if (D >= bd) continue; const x = J.x + U[0] * a * p + V[0] * b * q, z = J.z + U[1] * a * p + V[1] * b * q; if (surf(x, z) !== 1) continue; const g = kerbAt(x, z, 0); if (!g || g.d < .75 || g.d > 1.7 || inBld(x, z) || wall(x, z) < .5 || !free(x, z, .2) || inLane(x, z, .25)) continue;
        let e = 0; for (const o of [2.2, 3.4]) if (surf(x - g.nx * o, z - g.nz * o) !== 1) e = 1; if (e) continue; bd = D; best = { x, z, y: gy(x, z) }; }
      return best;
    };
    const ARM = (x, z) => [[276, 129], [-1, -256], [276, -161], [-137, 129], [876, -256]].every(q => q[0] !== x || q[1] !== z); // corners without mast arms, from the city's sign supports
    const masts = []; // signal poles; signs from the city list can hang on them above the heads
    yield; for (const J of junctions) {
      const { U, V } = J, neg = v => [-v[0], -v[1]], PC = J.wide ? blue(J.x) : GALV, arms = ARM(J.x, J.z), cs = {}, yawOf = f => Math.atan2(f[0], f[1]);
      for (const a of [1, -1]) for (const b of [1, -1]) { const p = corner(J, a, b); if (p) { cs[a + ',' + b] = p; p.arm = null; p.a = a; p.b = b; } }
      const at = (a, b) => cs[a + ',' + b];
      const flow = t => { let any = false, ok = false; for (const p of lanes) { const q = near(p, J.x - t[0] * 24, J.z - t[1] * 24); if (q[0] > (J.wide && Math.abs(t[0] * U[0] + t[1] * U[1]) > .7 ? 26 : 11)) continue; const c = q[3] * t[0] + q[4] * t[1]; if (Math.abs(c) < .8) continue; any = true; if (c > 0) ok = true; } return ok || !any; };
      for (const [ax, D, sgn, from] of [['x', U, 1, '-U'], ['x', U, -1, 'U'], ['z', V, 1, '-V'], ['z', V, -1, 'V']]) {
        const t = sgn > 0 ? D : neg(D); if (!J.legs[from] || !flow(t)) continue; // no road, or one way the other way
        const key = J.ph + ax, face = neg(t), yaw = yawOf(face), r = [-t[1], t[0]], o = ax === 'x' ? V : U, rs = Math.sign(r[0] * o[0] + r[1] * o[1]), pick = (f, s) => ax === 'x' ? at(sgn * f, s) : at(s, sgn * f);
        const F = pick(1, rs), G = pick(1, -rs), N = pick(-1, rs);
        const side = (p, dir, y, kk = key) => { if (p) vhead(p.x + r[0] * dir * .44 + face[0] * .04, p.y + y, p.z + r[1] * dir * .44 + face[1] * .04, yaw, kk); };
        side(F, -1, 3.05); if (J.t !== 2) side(G, 1, 3.05); if (J.wide) side(N, -1, 3.05);
        if (F && arms) { // mast arm over the approach lanes, with the cross street's name
          let L = 5.6; for (const p of lanes) { const q = near(p, J.x - t[0] * 24, J.z - t[1] * 24); if (q[0] < 26 && q[3] * t[0] + q[4] * t[1] > .8) { const lat = (F.x - q[1]) * r[0] + (F.z - q[2]) * r[1]; if (lat > 2 && lat < 14) L = Math.max(L, Math.min(9, lat)); } }
          F.arm = { r, L, yaw, t, key, name: nice(ax === 'x' ? J.nv : J.nu) };
        }
        if (J.x === 276 && ax === 'z' && N) { const p = N; vhead(p.x - r[0] * .3, p.y + 3.2, p.z - r[1] * .3, yaw, key, true); } // bicycle signal for the 2nd St cycle track
      }
      for (const k in cs) {
        const p = cs[k], B = buf('plain', p.x, p.z), a = p.a, b = p.b, x = p.x, y = p.y, z = p.z;
        if (p.arm) {
          const { r, L, yaw, t, name } = p.arm; lathe(B, x, y, z, [[.25, 0], [.22, .1], [.16, .7], [.13, .8], [.085, 6.5], [0, 6.56]], 8, PC); const tip = [x - r[0] * L, y + 6.35, z - r[1] * L];
          pipe(B, [[x, y + 5.45, z], [x - r[0] * L * .25, y + 6.0, z - r[1] * L * .25], [x - r[0] * L * .6, y + 6.28, z - r[1] * L * .6], tip], .065, .035, 5, PC);
          vhead(tip[0] - t[0] * .12, y + 5.3, tip[2] - t[1] * .12, yaw, p.arm.key); if (name) blade(name, x - r[0] * L * .5 - t[0] * .1, y + 5.62, z - r[1] * L * .5 - t[1] * .1, yaw, 1.83, .4, block(name, J.x, J.z), 1);
        } else lathe(B, x, y, z, [[.17, 0], [.15, .12], [.06, .16], [.057, 5.6], [0, 5.65]], 7, PC);
        addPost(x, z, .2); taken(x, z, .8); note('signal', x, y, z, .2, y + 6.5); masts.push({ x, z, y, r: p.arm ? .1 : .06 });
        // name blades on two opposite corners, each along its own street
        if (a === b && J.t !== 2) { if (nice(J.nu)) blade(nice(J.nu), x + U[0] * -a * .5, y + 5.33, z + U[1] * -a * .5, Math.atan2(-U[1], U[0]), .914, .203, block(nice(J.nu), J.x, J.z)); if (nice(J.nv)) blade(nice(J.nv), x + V[0] * -b * .5, y + 5.1, z + V[1] * -b * .5, Math.atan2(-V[1], V[0]), .914, .203, block(nice(J.nv), J.x, J.z)); }
        // pedestrian heads look across the road; the crossing runs with the traffic beside it
        const cross = J.t === 2 ? [['z', V, b, 1]] : [['x', U, a, J.legs[b > 0 ? 'V' : '-V']], ['z', V, b, J.legs[a > 0 ? 'U' : '-U']]];
        cross.forEach(([ax, D, s, ok], q) => { if (!ok) return; const f = [-D[0] * s, -D[1] * s], yaw = yawOf(f), e = [f[1], -f[0]], m = q ? -1 : 1; phead(x + f[0] * .2 + e[0] * m * .0, y + 2.28 + (q ? 0 : 0), z + f[1] * .2 + e[1] * m * .0, yaw, J.ph + ax);
          const g = yaw + Math.PI, Pb = frame(x, y, z, g); box(B, ...Pb(0, .98, .08), .11, .17, .07, g, YEL); disc(B, Pb, 0, 1.065, .117, .028, 6, GALV); });
      }
      // controller cabinet a few metres back from one corner
      const p = at(1, -1) || at(-1, 1) || at(1, 1); if (p && J.t !== 2) { const q = [[3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4], [5, 0], [0, 5], [0, -5], [-5, 0]].map(o => spot(p.x + o[0], p.z + o[1], .95, .5, 0)).find(Boolean); if (q) { const B = buf('plain', q.x, q.z), c = H('#7c8a80'), P = frame(q.x, q.y, q.z, q.yaw + Math.PI); box(B, q.x, q.y, q.z, 1.16, .14, .76, q.yaw, CONC); box(B, q.x, q.y + .14, q.z, 1.05, 1.55, .66, q.yaw, c, shade(c, 1.1)); plate(B, P, -.46, .46, .24, 1.6, .335, shade(c, .9)); plate(B, P, .3, .36, .8, .98, .345, DARK); claim('cabinet', q, .5, 1.7, .55); } }
    }

    // ---------- rail geometry used by lamps, wires and track
    const twoD = L => { const p = []; for (let i = 0; i < L.length; i += 2) p.push([C(L[i]), C(L[i + 1])]); return p; };
    const N = (d.railN || []).map(twoD), railD = (x, z) => N.reduce((m, p) => Math.min(m, near(p, x, z)[0]), 1e9);
    const seaward = (x, z) => { if (!N[0]) return false; const q = near(N[0], x, z); return (x - q[1]) * q[4] - (z - q[2]) * q[3] > 0 ? N[0][0][0] > N[0][N[0].length - 1][0] : N[0][0][0] < N[0][N[0].length - 1][0]; };
    const [px0, px1, pz0, pz1] = d.play, within = (x, z, m = 0) => x > px0 - m && x < px1 + m && z > pz0 - m && z < pz1 + m;
    const onPlat = (x, z, m = 0) => d.plat.some(([V]) => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (let i = 0; i < V.length; i += 2) { a = Math.min(a, C(V[i])); b = Math.max(b, C(V[i])); c = Math.min(c, C(V[i + 1])); e = Math.max(e, C(V[i + 1])); } if (x < a - m || x > b + m || z < c - m || z > e + m) return false; let w = false; for (let i = 0, j = V.length - 2; i < V.length; j = i, i += 2) { const xi = C(V[i]), zi = C(V[i + 1]), xj = C(V[j]), zj = C(V[j + 1]); if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) w = !w; const l = Math.hypot(xj - xi, zj - zi) || 1, t = Math.max(0, Math.min(1, ((x - xi) * (xj - xi) + (z - zi) * (zj - zi)) / (l * l))); if (m && Math.hypot(x - xi - (xj - xi) * t, z - zi - (zj - zi) * t) < m) return true; } return w; });

    // ---------- street lamps
    const poles = [], PG = cells(12), stand = (x, z, y, top) => { const p = { x, z, y, top }; poles.push(p); PG.add(x - 10, z - 10, x + 10, z + 10, p); return p; };
    const cobra = (p, H0, arm, col) => { const B = buf('plain', p.x, p.z), a = p.nx, b = p.nz, { x, y, z } = p; lathe(B, x, y, z, [[.19, 0], [.1, .6], [.055, H0]], 5, col); if (!arm) return; pipe(B, [[x, y + H0 - .75, z], [x + a * arm * .45, y + H0 + .02, z + b * arm * .45], [x + a * arm, y + H0 + .28, z + b * arm]], .042, .03, 3, col); const yaw = Math.atan2(a, b), P = frame(x + a * (arm + .25), y + H0 + .2, z + b * (arm + .25), yaw), g = H('#a9adaf'); box(B, ...P(0, .02, 0), .27, .09, .6, yaw, g, shade(g, 1.08)); B.quad(P(-.12, .018, -.26), P(.12, .018, -.26), P(.12, .018, .24), P(-.12, .018, .24), H('#f3e6c8')); };
    // Embarcadero and King St standard: fluted blue pole, scrolled cross arm, two hanging bell lanterns
    const lantern = (B, x, y, z) => lathe(B, x, y, z, [[0, -.34, H('#efe6cc')], [.17, -.1, blue(x)], [.07, .12, blue(x)], [.02, .24]], 6, blue(x));
    const twin = (x, y, z, ax, az, H0 = 8.2) => { const B = buf('plain', x, z); lathe(B, x, y, z, [[.36, 0], [.34, .18], [.21, .34], [.18, 1.0], [.12, 1.12], [.085, H0], [0, H0 + .42]], 7, blue(x)); for (const s of [1, -1]) { pipe(B, [[x, y + H0 - .75, z], [x + ax * s * .5, y + H0 - .3, z + az * s * .5], [x + ax * s * 1.0, y + H0 - .06, z + az * s * 1.0], [x + ax * s * 1.22, y + H0 - .22, z + az * s * 1.22]], .032, .024, 3, blue(x)); lantern(B, x + ax * s * 1.22, y + H0 - .46, z + az * s * 1.22); } };
    const postTop = (p, H0, col) => { const B = buf('plain', p.x, p.z); lathe(B, p.x, p.y, p.z, [[.17, 0], [.15, .3], [.07, .42], [.045, H0], [.13, H0 + .06, H('#efe8d6')], [.17, H0 + .42], [.2, H0 + .44], [.04, H0 + .62], [0, H0 + .7]], 7, col); };
    const major = (x, z) => [276, -1, -277].some(v => Math.abs(x - v) < 17) || [-256, -63, 129].some(v => Math.abs(z - v) < 14) && x < 1000 || railD(x, z) < 34, PK = twoD(d.park[0] || []), parkD = (x, z) => { let m = 1e9; for (let i = 0; i + 1 < PK.length; i++) m = Math.min(m, near([PK[i], PK[i + 1]], x, z)[0]); return m; };
    let pb = [1e9, -1e9, 1e9, -1e9]; for (const [x, z] of PK) pb = [Math.min(pb[0], x), Math.max(pb[1], x), Math.min(pb[2], z), Math.max(pb[3], z)]; const inPark = (x, z) => x > pb[0] && x < pb[1] && z > pb[2] && z < pb[3] || parkD(x, z) < 3;
    const twins = [], parkRing = []; for (let i = 0, s = 9; i + 1 < PK.length; i++) { const [a, b] = [PK[i], PK[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; s < l; s += 23) parkRing.push([(a[0] + (b[0] - a[0]) * s / l) * 100, (a[1] + (b[1] - a[1]) * s / l) * 100]); s -= l; } // spacing assumed
    yield; for (const [X, Z] of [...traced(/^park light/i), ...(pr.street_lamp || [])]) { // the park's own columns are surveyed
      const x = C(X), z = C(Z), rd = railD(x, z);
      if (rd < 12.5) { const p = stay(x, z, .55, .36); if (!p || twins.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 9) || onPlat(p.x, p.z, .6)) continue; const q = N.map(n => near(n, p.x, p.z)).sort((a, b) => a[0] - b[0])[0]; if (q[0] < 1.95) continue; twin(p.x, p.y, p.z, -q[4], q[3]); claim('twin', p, .36, 8.6); twins.push(stand(p.x, p.z, p.y, 8)); continue; }
      if (inPark(x, z)) { const p = stay(x, z, .55, .2); if (p && !poles.some(q => q.park && Math.hypot(q.x - p.x, q.z - p.z) < 9)) { stand(p.x, p.z, p.y, 3).park = 1; const g = H('#8f9698'); lathe(buf('plain', p.x, p.z), p.x, p.y, p.z, [[.13, 0], [.13, .03], [.095, .04], [.095, 4.25], [.085, 4.27, H('#ece6d4')], [.085, 4.82, H('#ece6d4')], [.095, 4.84], [.095, 5], [0, 5.01]], 8, g); claim('parklamp', p, .15, 5); } continue; }
      if (rd < 45 && x > 480 && seaward(x, z)) { const p = stay(x, z, .55, .2); if (p) { postTop(p, 4.2, blue(p.x)); claim('promlamp', p, .2, 4.9); } continue; }
      const p = spot(x, z, .62, .2); if (!p) continue; const big = major(p.x, p.z), H0 = big ? 8.6 : 6.6; cobra(p, H0, big ? 2.1 : 1.4, rd < 34 ? blue(p.x) : GALV); claim('lamp', p, .2, H0 + .4); stand(p.x, p.z, p.y, H0 - 1);
    }

    // ---------- track, overhead wire and its poles
    const WIRE = H('#26292a'), rc = H('#a3a9ad'), bed = H('#9d978b'), lr = d.rail.filter(L => !L[0]).map(L => { const p = []; for (let i = 1; i + 1 < L.length; i += 2) p.push([C(L[i]), C(L[i + 1])]); return p; });
    const lift = (x, z) => surf(x, z) === 1 ? .15 : 0, track = Street.track = []; // visible track pieces
    yield; for (const p of lr) for (let i = 0; i + 1 < p.length; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[i + 1], l = Math.hypot(x2 - x1, z2 - z1); if (l < .1 || !within((x1 + x2) / 2, (z1 + z2) / 2, 45) || Math.abs(x1 + 278) < 6 && z1 < -285) continue;
      const px = -(z2 - z1) / l, pz = (x2 - x1) / l, n = Math.max(1, Math.round(l / 5.5)); track.push([x1, z1, x2, z2]);
      for (let k = 0; k < n; k++) { // flush in the concrete track lane; follows raised crossings and the median
        const A = [x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n], E = [x1 + (x2 - x1) * (k + 1) / n, z1 + (z2 - z1) * (k + 1) / n], ya = h(...A), ye = h(...E), up = Math.max(lift(...A), lift(...E), lift((A[0] + E[0]) / 2, (A[1] + E[1]) / 2)), Q = (e, y, o, q) => [e[0] + px * o, y + up + q, e[1] + pz * o];
        buf('walk', ...A).quad(Q(A, ya, 1.32, .021), Q(E, ye, 1.32, .021), Q(E, ye, -1.32, .021), Q(A, ya, -1.32, .021), bed, [0, 0, l / n / 3.66, .72], bed, [0, 1, 0]);
        const R = buf('paint', ...A); for (const s of [-.7525, .7525]) { const g = s > 0 ? -.05 : .05, u = .034 + (up ? 0 : Math.max(lift(A[0] + px * s, A[1] + pz * s), lift(E[0] + px * s, E[1] + pz * s))); R.quad(Q(A, ya, s + .035, u), Q(E, ye, s + .035, u), Q(E, ye, s - .035, u), Q(A, ya, s - .035, u), rc, [0, 0, 1, 1], rc, [0, 1, 0]); if (k % 2 === 0) { const E2 = [Math.min(1, (k + 2) / n)].map(t => [x1 + (x2 - x1) * t, z1 + (z2 - z1) * t])[0], y2 = h(...E2); R.quad(Q(A, ya, s + g + .02, .033), Q(E2, y2, s + g + .02, .033), Q(E2, y2, s + g - .02, .033), Q(A, ya, s + g - .02, .033), H('#2b2c2c'), [0, 0, 1, 1], H('#2b2c2c'), [0, 1, 0]); } }
      }
      cyl(buf('wire', x1, z1), [x1, h(x1, z1) + 5.75, z1], [x2, h(x2, z2) + 5.75, z2], .011, .011, 3, WIRE, false);
    }
    const strand = (pts, r = .009) => { for (let i = 0; i + 1 < pts.length; i++) cyl(buf('wire', pts[i][0], pts[i][2]), pts[i], pts[i + 1], r, r, 3, WIRE, false); };
    // span wire from pole to pole that dips to the contact wires between them
    const span = (A, B, hits) => { const ya = A.y + Math.min(A.top, 7), yb = B.y + Math.min(B.top, 7); hits.sort((p, q) => Math.hypot(p[0] - A.x, p[2] - A.z) - Math.hypot(q[0] - A.x, q[2] - A.z)); strand([[A.x, ya, A.z], ...hits, [B.x, yb, B.z]]); };
    const ocs = []; // pairs of rail centres to support, with the direction out from the first toward the second
    if (N.length === 2) { let s = 0, next = 8; for (let i = 0; i + 1 < N[0].length; i++) { const [a, b] = [N[0][i], N[0][i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next < s + l) { const t = (next - s) / l, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, q = near(N[1], x, z); if (q[0] < 14 && within(x, z, 5)) ocs.push([x, z, q[1], q[2], 'twin']); next += 30; } s += l; } }
    yield; for (let z = -276; z < pz1; z += 31) { const xs = track.filter(t => Math.abs(t[0] + 278) < 8 && Math.abs(t[2] + 278) < 8 && (t[1] - z) * (t[3] - z) <= 0).map(t => t[0] + (t[2] - t[0]) * (z - t[1]) / (t[3] - t[1] || 1)); if (xs.length && Math.abs(z - 250) > 26) ocs.push([Math.min(...xs), z, Math.max(...xs), z, 'plain']); }
    yield; for (const [x1, z1, x2, z2, kind] of ocs) {
      const l = Math.hypot(x2 - x1, z2 - z1), ux = l > .5 ? (x2 - x1) / l : 1, uz = l > .5 ? (z2 - z1) / l : 0, side = (x, z, s) => {
        const have = poles.filter(p => { const dx = p.x - x, dz = p.z - z, o = (dx * ux + dz * uz) * s, a = Math.abs(dz * ux - dx * uz); return o > 1.7 && o < 14 && a < 11; }).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0]; if (have) return have;
        for (const a of [0, 2, -2, 4, -4, 7, -7, 10, -10]) for (let o = 1.95; o < 13; o += .25) { const px = x + ux * s * o - uz * a, pz = z + uz * s * o + ux * a, g = kerbAt(px, pz); if (surf(px, pz) !== 1 || g && g.d < .42 || onPlat(px, pz, .5) || inBld(px, pz) || !free(px, pz, .3) || railAt(px, pz) < 1.95 || inLane(px, pz, .3) || wall(px, pz) < .4) continue; const y = gy(px, pz); if (kind === 'twin') { twin(px, y, pz, ux, uz); } else lathe(buf('plain', px, pz), px, y, pz, [[.2, 0], [.12, .56], [.08, 7.6], [0, 7.7]], 6, GALV); claim('ocs', { x: px, y, z: pz }, .3, 8); return stand(px, pz, y, 7.4); }
        return null; };
      const A = side(x1, z1, -1), B = side(x2, z2, 1), hits = [[x1, h(x1, z1) + 5.83, z1]]; if (l > 1) hits.push([x2, h(x2, z2) + 5.83, z2]); if (A && B) span(A, B, hits); else if (A || B) { const p = A || B; pipe(buf('plain', p.x, p.z), [[p.x, p.y + 6.1, p.z], [A ? hits[hits.length - 1][0] : hits[0][0], h(p.x, p.z) + 6.05, A ? hits[hits.length - 1][2] : hits[0][2]]], .035, .025, 4, kind === 'twin' ? BLUE : GALV); }
    }
    // trolley bus wires: a pair over each bus lane on 2nd (Bryant to Townsend), 3rd (to Townsend) and Townsend (4th to 2nd)
    const TW = [['2nd', 0, 1, 276, pz0, 131], ['3rd', 1, 1, -1, pz0, 129], ['Townsend', 0, 0, 129, px0, 276]];
    yield; for (const [st, only, zdir, mid, lo, hi] of TW) {
      const all = d.lanes.map((l, i) => [l[0], lanes[i]]).filter(l => l[0] === st).map(l => l[1]), use = only ? [all[only]].filter(Boolean) : all, V = p => zdir ? p[1] : p[0], W = p => zdir ? p[0] : p[1];
      const lat = (p, v) => { for (let i = 0; i + 1 < p.length; i++) { const a = V(p[i]), b = V(p[i + 1]); if ((a - v) * (b - v) <= 0 && a !== b) return W(p[i]) + (W(p[i + 1]) - W(p[i])) * (v - a) / (b - a); } return null; }, pt = (v, w) => zdir ? [w, v] : [v, w];
      const smooth = (p, v) => { let s = 0, n = 0; for (let q = -16; q <= 16; q += 8) { const w = lat(p, v + q); if (w !== null) { s += w; n++; } } return n ? s / n : null; };
      for (const p of use) for (const o of [-.3, .3]) { let last = null; for (let v = lo - 20; v <= hi; v += 18) { const w = smooth(p, v); if (w === null) { last = null; continue; } const [x, z] = pt(v, w + o), q = [x, h(x, z) + 5.6, z]; if (last) strand([last, q], .008); last = q; } }
      for (let v = lo + 8; v < hi; v += 32) {
        const ends = [-1, 1].map(s => { const [cx, cz] = pt(v, mid), have = poles.filter(p => { const a = Math.abs((zdir ? p.z : p.x) - v), o = ((zdir ? p.x : p.z) - mid) * s; return a < 11 && o > 4 && o < 15; }).sort((p, q) => Math.abs((zdir ? p.z : p.x) - v) - Math.abs((zdir ? q.z : q.x) - v))[0]; if (have) return have;
          for (let o = 4; o < 15; o += .5) { const [x, z] = pt(v, mid + s * o); if (surf(x, z) !== 1) continue; const g = kerbAt(x, z, 0); if (!g || g.d > 1.5) continue; const p = spot(x, z, .62, .22, 0); if (!p) return null; lathe(buf('plain', p.x, p.z), p.x, p.y, p.z, [[.19, 0], [.12, .56], [.08, 8], [0, 8.1]], 6, GALV); claim('trolleypole', p, .22, 8); return stand(p.x, p.z, p.y, 7.6); } return null; });
        if (!ends[0] || !ends[1]) continue; const hits = []; for (const p of use) { const w = smooth(p, v); if (w !== null) for (const o of [-.3, .3]) { const [x, z] = pt(v, w + o); hits.push([x, h(x, z) + 5.68, z]); } } span(ends[0], ends[1], hits);
      }
    }

    // ---------- wooden utility poles and their lines
    yield; { const W = H('#6d5a46'), U = []; for (const [X, Z] of pr.pole || []) { const p = stay(C(X), C(Z), .55, .2); if (p && !U.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 8)) { claim('utility', p, .2, 10.4); U.push(p); } }
      const link = []; U.forEach((p, i) => { for (const [ax, s] of [[0, 1], [1, 1]]) { let b = null, bd = 48; U.forEach((q, j) => { if (i === j) return; const dx = q.x - p.x, dz = q.z - p.z, a = (ax ? dz : dx) * s, o = Math.abs(ax ? dx : dz); if (a > 6 && a < bd && o < 3) { bd = a; b = q; } }); if (b) { link.push([p, b]); const yaw = ax ? 0 : Math.PI / 2; p.yaw2 = p.yaw2 ?? yaw; b.yaw2 = b.yaw2 ?? yaw; } } });
      U.forEach((p, i) => { const B = buf('plain', p.x, p.z), yaw = p.yaw2 ?? 0; lathe(B, p.x, p.y, p.z, [[.17, 0], [.11, 10.3]], 6, W); for (const u of [9.7, 8.6]) box(B, p.x, p.y + u, p.z, 2.3, .11, .1, yaw, shade(W, .85)); if (i % 4 === 1) { const P = frame(p.x, p.y, p.z, yaw + Math.PI / 2), q = P(0, 7.1, .42); lathe(B, q[0], q[1], q[2], [[0, 0], [.24, .02], [.24, .85], [.1, .95], [0, .96]], 7, H('#8b9192')); } });
      for (const [a, b] of link) { const L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; for (const [o, u] of [[-1, 9.86], [1, 9.86], [.8, 8.76]]) { const sag = L * .012 + .1, q = (p, dy) => [p.x + nx * o, p.y + u - dy, p.z + nz * o]; strand([q(a, 0), [(a.x + b.x) / 2 + nx * o, (a.y + b.y) / 2 + u - sag, (a.z + b.z) / 2 + nz * o], q(b, 0)], .01); } const q = p => [p.x + nx * .14, p.y + 6.9, p.z + nz * .14]; strand([q(a), [(a.x + b.x) / 2 + nx * .14, (a.y + b.y) / 2 + 6.55, (a.z + b.z) / 2 + nz * .14], q(b)], .022); } }

    // ---------- meters and pay stations
    const paid = new Set(); for (const L of [PAY, PAID]) for (let i = 0; i < L.length; i += 2) paid.add(L[i] + ',' + L[i + 1]);
    const CAP = [H('#7d8386'), H('#e0b21f'), H('#3d8d4c'), H('#b5302a'), H('#2b5fae'), H('#232628')], BODY = H('#4b5154'), PROF = [[-.078, 0], [.078, 0], [.1, .2], [.058, .33], [-.058, .33], [-.1, .2]];
    yield; for (const [X, Z, c] of pr.meter || []) {
      const x = C(X), z = C(Z); if (paid.has(Math.floor(X / 10) + ',' + Math.floor(Z / 10))) continue;
      const p = spot(x, z, .5, .1, 1, .3); if (!p) continue; const B = buf('plain', p.x, p.z), yaw = p.yaw + Math.PI, P = frame(p.x, p.y + 1.07, p.z, yaw), hd = .062, cap = CAP[c]; // the screen faces the sidewalk
      cyl(B, [p.x, p.y, p.z], [p.x, p.y + 1.08, p.z], .034, .032, 3, GALV, false);
      for (let i = 1; i < 6; i++) { const [a0, u0] = PROF[i], [a1, u1] = PROF[(i + 1) % 6]; B.quad(P(a0, u0, hd), P(a0, u0, -hd), P(a1, u1, -hd), P(a1, u1, hd), i > 1 && i < 5 ? cap : BODY); }
      for (const s of [1, -1]) { const k = B.p.length / 3, n = P(0, 0, s), m = P(0, 0, 0); PROF.forEach(([a, u]) => B.v(...P(a * s, u, hd * s), n[0] - m[0], 0, n[2] - m[2], 0, 0, u > .3 ? cap : BODY)); B.i.push(k, k + 1, k + 2, k, k + 2, k + 5, k + 2, k + 3, k + 5, k + 3, k + 4, k + 5); }
      plate(B, P, -.055, .055, .14, .23, hd + .004, H('#9fb0a4')); claim('meter', p, .1, 1.4, .06);
    }
    yield; for (let i = 0; i < PAY.length; i += 2) { const p = spot(PAY[i] / 10, PAY[i + 1] / 10, .62, .24); if (!p) continue; const B = buf('plain', p.x, p.z), yaw = p.yaw + Math.PI, P = frame(p.x, p.y, p.z, yaw), c = H('#3b4348'); box(B, p.x, p.y, p.z, .3, 1.5, .24, yaw, c, shade(c, 1.2)); plate(B, P, -.11, .11, 1.12, 1.3, .124, H('#8ea39a')); plate(B, P, -.11, .11, .82, 1.06, .124, H('#9ba1a3')); plate(B, P, -.05, .05, .6, .72, .124, H('#c8ccca')); cyl(B, P(0, 1.5), P(0, 1.78), .02, .02, 4, GALV, false); B.quad(P(-.17, 1.74, .12), P(.17, 1.74, .12), P(.17, 1.86, -.12), P(-.17, 1.86, -.12), H('#1d2a3d')); B.quad(P(.17, 1.74, .12), P(-.17, 1.74, .12), P(-.17, 1.86, -.12), P(.17, 1.86, -.12), DARK); claim('paystation', p, .24, 1.8); }

    // ---------- signs: on a lamp post when one stands close by, else on a steel post
    const sg = d.sgn, SIZE = { stop: [.762, .762], oneway_r: [.914, .305], oneway_l: [.914, .305], dne: [.762, .762], ped: [.762, .762], noleft: [.61, .61], noright: [.61, .61], nouturn: [.61, .61], nor_red: [.61, .762], rtl: [.762, .762], ltl: [.762, .762], hump: [.61, .61], muni: [.46, .56], bikeway: [.61, .46], tow: [.31, .46], nopark: [.31, .46], p2hr: [.31, .46], load: [.31, .46], hc: [.31, .46], hist: [.46, .46] }, posts = {}, own = [];
    yield; for (const [k, X, Z, yaw0, lv] of d.signs) {
      const n = sg[k], [w, t] = SIZE[n] || [.61, .762], key = X + ',' + Z, park = /tow|nopark|p2hr|load|hc/.test(n); let S = posts[key];
      const x = C(X), z = C(Z), far = q => Math.hypot(q.x - x, q.z - z); if (S && S.u + t > S.max) S = null;
      if (!S) { // a signal pole, a lamp post, a post already standing here, or a new one
        const g = kerbAt(x, z), m = masts.filter(q => far(q) < 3.6 && !q.used).sort((a, b) => far(a) - far(b))[0], l = PG.at(x, z).filter(q => far(q) < 3.2 && q.top > 5 && !q.signs).sort((a, b) => far(a) - far(b))[0], o = own.filter(q => far(q) < 2.2 && q.u + t < 3.7).sort((a, b) => far(a) - far(b))[0];
        if (m && !park && t < .8) { m.used = 1; S = { x: m.x, y: m.y, z: m.z, u: 4.26, max: 5.08, r: m.r, g }; } else if (l) { l.signs = 1; S = { x: l.x, y: l.y, z: l.z, u: 2.2, max: 4.2, r: .1, g }; } else if (o) S = o; else { const p = spot(x, z, .55, .12, 1, .3); if (p) { S = { x: p.x, y: p.y, z: p.z, u: 2.15, max: 3.9, r: .035, g, own: 1 }; own.push(S); claim('sign', p, .12, 3, .06); } }
        posts[key] = S;
      }
      if (!S) continue; const y = S.y + S.u, F = frame(S.x, y, S.z, yaw0), B = buf('plain', S.x, S.z), o = S.r + .012, q = [(k % 8) / 8 + .001, 1 - ((k >> 3) + 1) / 4 + .002, (k % 8 + 1) / 8 - .001, 1 - (k >> 3) / 4 - .002]; S.u += t + .03;
      if (/oneway/.test(n)) { const m = (q[1] + q[3]) / 2, r = (q[3] - q[1]) * .29; q[1] = m - r; q[3] = m + r; }
      const yawF = yaw0; plate(buf('sign', S.x, S.z), F, -w / 2, w / 2, 0, t, o, [255, 255, 255], q);
      const bk = H('#a2a7a9'); if (n === 'stop') { const G = frame(S.x, y, S.z, yawF + Math.PI); disc(B, G, 0, t / 2, -o + .003, w / 2 * 1.04, 8, bk); } else if (n === 'ped') { const G = frame(S.x, y, S.z, yawF + Math.PI), kk = B.p.length / 3; for (const [a, u] of [[0, 0], [w / 2, t / 2], [0, t], [-w / 2, t / 2]]) B.v(...G(a, u, -o + .003), -Math.sin(yawF), 0, -Math.cos(yawF), 0, 0, bk); B.i.push(kk, kk + 1, kk + 2, kk, kk + 2, kk + 3); } else back(B, F, -w / 2, w / 2, 0, t, o - .003, bk);
      note('face', ...F(0, 0, o), w / 2, y + t, { yaw: yaw0, n });
    }
    yield; for (const S of own) cyl(buf('plain', S.x, S.z), [S.x, S.y, S.z], [S.x, S.y + S.u + .02, S.z], .03, .03, 5, GALV, false);
    yield; for (const [X, Z, n] of NAMES) { const x = X / 10, z = Z / 10, have = PG.at(x, z).filter(q => Math.hypot(q.x - x, q.z - z) < 4 && q.top > 5)[0]; let p = have; if (!p) { p = spot(x, z, .6, .12, 0, .3); if (!p) continue; cyl(buf('plain', p.x, p.z), [p.x, p.y, p.z], [p.x, p.y + 3.2, p.z], .038, .038, 6, GALV); claim('namepost', p, .12, 3.2, .06); p = stand(p.x, p.z, p.y, 3.2); p.top = 5.5; p.nm = 2.75; } const R = Object.keys(MAIN).length && roads.find(r => nice(r[0]).startsWith(n.slice(0, 7))), q = R ? R[1].map(l => near(l, p.x, p.z)).sort((a, b) => a[0] - b[0])[0] : [0, 0, 0, 1, 0]; p.nm = p.nm || 3.1; const s = (kerbAt(p.x, p.z) || { nx: 1, nz: 0 }), e = Math.sign(-(s.nx * q[3] + s.nz * q[4])) || 1; blade(n, p.x + q[3] * e * .54, p.y + p.nm, p.z + q[4] * e * .54, Math.atan2(-q[4], q[3]), .914, .203, block(n, x, z)); p.nm += .22; }

    // ---------- hydrants: slim white low-pressure ones and stout high-pressure ones with a blue top (Jones St zone, assumed here)
    HYD.forEach(([X, Z], i) => { const p = spot(C(X), C(Z), .6, .2); if (!p) return; const B = buf('plain', p.x, p.z), hp = i % 3 === 1, k = hp ? 1.3 : 1, top = hp ? H('#2a63a8') : WHITE, P = frame(p.x, p.y, p.z, p.yaw); lathe(B, p.x, p.y, p.z, [[.15 * k, 0], [.15 * k, .05], [.095 * k, .06], [.1 * k, .53], [.14 * k, .54], [.14 * k, .6, top], [.09 * k, .7, top], [.035, .8, top], [0, .86]], 6, WHITE); for (const [a, o] of [[1, 0], [-1, 0], [0, 1]]) { const r = o ? .06 * k : .045 * k, L = .1 * k; cyl(B, P(a * L * .7, .42, o * L * .7), P(a * L * 2, .42, o * L * 2), r, r, 4, hp ? H('#dcdad3') : WHITE); } claim('hydrant', p, .2, .86); });

    // ---------- bins, benches, tables, mail boxes, news racks, cabinets
    BIN.forEach(([X, Z], i) => { const p = stay(C(X), C(Z), .75, .36); if (!p) return; if (inPark(p.x, p.z)) { const g = H('#b4babb'); box(buf('plain', p.x, p.z), p.x, p.y, p.z, .56, .95, .56, p.yaw, g, H('#6d7274')); claim('bin', p, .31, .95); return; } const B = buf('plain', p.x, p.z), yaw = p.yaw + Math.PI, P = frame(p.x, p.y, p.z, yaw);
      if (i % 5 < 3) { const c = H('#3f4a45'); box(B, p.x, p.y, p.z, .64, 1.16, .66, yaw, c, c); box(B, ...P(0, 1.16, -.03), .6, .05, .56, yaw, DARK, H('#1a2536')); plate(B, P, -.26, .26, .86, 1.08, .334, H('#8c9494')); plate(B, P, -.2, .2, .9, .95, .34, DARK); plate(B, P, -.26, .26, .2, .8, .334, H('#56705f')); claim('bigbelly', p, .36, 1.2, .38); }
      else { const c = H('#2f5b46'); lathe(B, p.x, p.y, p.z, [[.24, 0], [.29, .06], [.29, .82], [.31, .84], [.31, .9, H('#24473a')], [.24, 1.05, H('#24473a')], [.13, 1.12, BLACK], [.0, 1.1]], 9, c); claim('bin', p, .31, 1.1); } });
    yield; for (const [X, Z] of SEAT) { const x = C(X), z = C(Z), p = stay(x, z, .9, .45) || (!inBld(x, z) && surf(x, z) && free(x, z, .3) && !inLane(x, z, .3) && wall(x, z) > .3 ? { x, z, y: gy(x, z), yaw: (g => g ? Math.atan2(g.nx, g.nz) : 0)(kerbAt(x, z)), nx: 0, nz: 1 } : null); if (!p) continue; const park = inPark(x, z), prom = x > 480 && seaward(x, z), yaw = park ? (x > 202 ? Math.atan2(197 - x, -159 - z) : z < -161 ? 0 : Math.PI) : prom ? p.yaw + Math.PI : p.yaw, B = buf('plain', p.x, p.z), P = frame(p.x, p.y, p.z, yaw), w = H(park ? '#cfc3aa' : '#8a6a48'), m = prom ? blue(x) : park ? H('#dadddb') : DARK, T = buf('two', p.x, p.z);
      for (const o of [-.115, .115]) box(B, ...P(0, .41, o), 1.75, .045, .2, yaw, w); for (const [u, o] of [[.56, -.27], [.71, -.31]]) T.quad(P(-.875, u, o), P(.875, u, o), P(.875, u + .12, o - .03), P(-.875, u + .12, o - .03), w); for (const a of [-.72, .72]) { box(B, ...P(a, 0, .18), .06, .41, .06, yaw, m); T.quad(P(a - .03, 0, -.2), P(a + .03, 0, -.2), P(a + .03, .84, -.36), P(a - .03, .84, -.36), m); } claim('bench', p, .45, .85, .5); }
    yield; for (const [X, Z, yaw] of pr.table || []) { const x = C(X), z = C(Z); if (inBld(x, z) || inPark(x, z) && SO.some(o => /cafe table|picnic table/i.test(o.note || ''))) continue; const y = h(x, z) + (surf(x, z) ? .17 : 0), B = buf('plain', x, z), P = frame(x, y, z, yaw), w = H('#8a6a48'); box(B, ...P(0, .72, 0), 1.8, .05, .76, yaw, w); for (const o of [-.66, .66]) box(B, ...P(0, .43, o), 1.8, .05, .26, yaw, w); for (const a of [-.62, .62]) { box(B, ...P(a, .36, 0), .07, .07, 1.5, yaw, DARK); box(B, ...P(a, 0, 0), .09, .72, .09, yaw, DARK); } addPost(x, z, .7); taken(x, z, .9); note('table', x, y, z, .8, .8); }
    yield; for (const [X, Z] of pr.post_box || []) { const p = stay(C(X), C(Z), .75, .34); if (!p) continue; const B = buf('plain', p.x, p.z), yaw = p.yaw + Math.PI, P = frame(p.x, p.y, p.z, yaw), c = H('#23467f'); for (const [a, o] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) box(B, ...P(a, 0, o), .05, .16, .05, yaw, c); box(B, ...P(0, .15), .52, .86, .5, yaw, c); const R = .26; for (let k = 0; k < 6; k++) { const g = k / 6 * Math.PI, e = (k + 1) / 6 * Math.PI, q = (t, a) => P(a, 1.01 + Math.sin(t) * R * .8, Math.cos(t) * .25); B.quad(q(g, -R), q(g, R), q(e, R), q(e, -R), c); } for (const s of [1, -1]) disc(B, frame(p.x, p.y, p.z, yaw + s * Math.PI / 2), 0, 1.01, .26, .245, 10, c); plate(B, P, -.17, .17, .86, .98, .256, shade(c, .6)); claim('mailbox', p, .34, 1.25, .36); }
    yield; { // news racks and utility boxes near a few corners; positions assumed
      let n = 0; for (const J of junctions) { if (J.t !== 0) continue; n++; for (const [ox, oz, kind] of [[(n % 2 ? 1 : -1) * 19, 13, 'news'], [-15, (n % 2 ? 1 : -1) * 24, 'util']]) { const p = spot(J.x + ox, J.z + oz, .85, .5, 0); if (!p) continue; const B = buf('plain', p.x, p.z), yaw = p.yaw + Math.PI, P = frame(p.x, p.y, p.z, yaw); if (kind === 'news') { const c = H('#2f5b46'); for (const a of [-.55, .55]) box(B, ...P(a, 0), .1, .42, .1, yaw, DARK); box(B, ...P(0, .4), 1.5, .86, .46, yaw, c, shade(c, 1.15)); for (let i = 0; i < 4; i++) { const a = -.56 + i * .373; plate(B, P, a - .16, a + .16, .72, 1.18, .235, H('#c9cfcc')); plate(B, P, a - .12, a + .12, .8, 1.1, .239, [H('#d8d2c0'), H('#8fa3b5'), H('#c9a27a'), H('#e7e5df')][(i + n) % 4]); plate(B, P, a - .16, a + .16, .46, .66, .235, shade(c, .8)); } claim('newsrack', p, .5, 1.3, .7); } else { const c = H('#6f7f74'); box(B, p.x, p.y, p.z, 1.1, 1.05, .6, yaw, c, shade(c, 1.12)); plate(B, P, -.02, .02, .08, .98, .305, DARK); claim('utilbox', p, .5, 1.1, .6); } } }
    }

    // ---------- bike racks (city records give the street address, so each goes to the nearest kerb), shared bikes and scooters
    City.scoot = []; // [x, y, z, heading, model, colour, lean]. Shared scooters and mopeds stand in short tidy rows of one fleet, now and then one askew
    const lot = (s => () => (s = s * 48271 % 2147483647) / 2147483647)(4711), leave = (c, y, yaw, t, col) => { const odd = lot() < .16; City.scoot.push([c[0], y, c[2], yaw + (lot() - .5) * (odd ? .7 : .10), t, col, t === 'scooter' ? .045 + lot() * .05 : 0]); };
    const share = (P, p, a0, n, i) => { const col = lot() < .6 ? 0 : 1, turn = [.32, 0, -.32][i % 3], type = i % 8 === 3 ? 'ebike' : 'scooter', step = type === 'ebike' ? .62 : .46; for (let q = 0; q < n; q++) { const c = P(a0 + q * step, 0, -.25); if (surf(c[0], c[2]) !== 1 || !free(c[0], c[2], .23) || inBld(c[0], c[2]) || wall(c[0], c[2]) < .9) continue; leave(c, gy(c[0], c[2]), p.yaw + turn, type, type === 'ebike' ? 0 : col); taken(c[0], c[2], .2); addPost(c[0], c[2], .2); } };
    (pr.rack || []).forEach(([X, Z], i) => { const g0 = kerbAt(C(X), C(Z), 0), at = g0 && g0.d < 6 ? [g0.x, g0.z] : kerbFar(C(X), C(Z)), p = at && spot(...at, .75, .4); if (!p) return; const B = buf('plain', p.x, p.z), P = frame(p.x, p.y, p.z, p.yaw), t = .36; pipe(B, [P(-t, 0), P(-t, .68), P(-t + .15, .84), P(t - .15, .84), P(t, .68), P(t, 0)], .026, .026, 5, GALV); claim('rack', p, .4, .87, .3); share(P, p, .95, [0, 3, 0, 1, 4, 0, 2, 0, 5, 0, 1, 3][i % 12], i); });
    // rows at corners, set back from the ramps, and corrals in the kerb lane near them: a painted box, four posts, three racks. The spots are assumed (../data/out_traffic.md)
    yield; { let n = 0; for (const J of junctions) { if (J.t !== 0) continue; n++; for (const [ox, oz] of [[n % 2 ? 17 : -17, 15], [-14, n % 2 ? -18 : 18]]) { const p = spot(J.x + ox, J.z + oz, .8, .3, 0); if (p) share(frame(p.x, p.y, p.z, p.yaw), p, 0, 3 + (n + (ox > 0)) % 4, n * 3 + 1); } }
      for (const [x, z, k] of [[252, 139.7, 0], [25, 140.1, 1], [249, -53.6, 1], [7.4, -33, 0], [293, -262.7, 0], [-261, 119, 1], [-9.6, 163, 0]]) { const g = kerbAt(x, z, 0); if (!g || g.d > 2) continue; const yaw = Math.atan2(g.nx, g.nz), F = frame(g.x, 0, g.z, yaw), at = (a, o, u = 0) => { const q = F(a, 0, o); return [q[0], h(q[0], q[2]) + u, q[2]]; }, L = 2.7, D = 2.0, B = buf('plain', g.x, g.z), W = H('#dcdcd4');
        for (const [a0, a1, o0, o1] of [[-L, L, D - .1, D], [-L, -L + .1, .12, D - .1], [L - .1, L, .12, D - .1]]) { const m = Math.max(1, Math.round((a1 - a0) / 1.4)); for (let i = 0; i < m; i++) { const p = a0 + (a1 - a0) * i / m, q = a0 + (a1 - a0) * (i + 1) / m; B.quad(at(p, o1, .014), at(q, o1, .014), at(q, o0, .014), at(p, o0, .014), W); } }
        for (const [a, o] of [[-L + .05, D - .05], [L - .05, D - .05], [-L + .05, .7], [L - .05, .7]]) { const e = at(a, o); cyl(B, e, [e[0], e[1] + .05, e[2]], .10, .09, 8, DARK); cyl(B, [e[0], e[1] + .05, e[2]], [e[0], e[1] + .92, e[2]], .042, .036, 7, H('#e9e9e4')); for (const u of [.62, .76]) cyl(B, [e[0], e[1] + u, e[2]], [e[0], e[1] + u + .07, e[2]], .044, .043, 7, H('#c9ccce'), false); addPost(e[0], e[2], .08); }
        for (const a of [-1.75, 0, 1.75]) pipe(B, [at(a, .62), at(a, .62, .70), at(a, .76, .84), at(a, 1.24, .84), at(a, 1.38, .70), at(a, 1.38)], .026, .026, 5, GALV);
        for (const [i, a] of [-2.2, -1.42, -1.0, -.36, .34, .78, 1.38, 2.1].entries()) { if ((i * 5 + k * 3) % 7 === 2) continue; const c = at(a, 1.02); leave(c, c[1], yaw + (i % 2 ? 0 : Math.PI), 'scooter', k); addPost(c[0], c[2], .3); } } }
    // shared-bike stations: dock counts as mapped in OpenStreetMap
    const DOCK = [[-331, 154, 23], [626, 95, 26], [298, -249, 24], [559, -98, 27], [246, -166, 29], [4, 290, 21], [-290, 217, 12], [328, -57, 30]];
    yield; for (const [X, Z] of DOCKS) { const x = C(X), z = C(Z), rec = DOCK.find(q => Math.hypot(q[0] - x, q[1] - z) < 6), n = rec ? rec[2] : 15, g = kerbAt(x, z); if (!g) continue; const set = 2.25; let done = 0; for (let i = 0; i < n * 2 && done < n; i++) { const s = g.s + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .77, a = along(g.k.P, s); if (!a) continue; const px = a.x - a.nx * set, pz = a.z - a.nz * set, qx = a.x - a.nx * .7, qz = a.z - a.nz * .7; if (!surf(px, pz) || inBld(px, pz) || wall(px, pz) < .5 || !free(px, pz, .36) || !free(qx, qz, .3)) continue; const y = gy(px, pz), yaw = Math.atan2(a.nx, a.nz), B = buf('plain', px, pz), P = frame(px, y, pz, yaw); done++; taken(px, pz, .36); taken(qx, qz, .3); addPost(px, pz, .2); note('dock', px, y, pz, .2, .8); City.scoot.push([px, y, pz, yaw, done === 1 ? 'kiosk' : 'dock']); if (done > 1 && (i * 7) % 10 < 6) City.scoot.push([...P(0, .03, 1.09), yaw, 'ebike']); } }

    // ---------- Muni stops
    const muni = sg.indexOf('muni'); for (const [X, Z, , sh] of pr.stop || []) {
      const x = C(X), z = C(Z); if (onPlat(x, z, 3) || !within(x, z) || railD(x, z) < 6 || Math.abs(x + 278) < 6) continue; const near0 = PG.at(x, z).filter(q => Math.hypot(q.x - x, q.z - z) < 5 && q.top > 5)[0]; let p = near0; if (!p) { p = spot(x, z, .6, .12); if (!p) continue; cyl(buf('plain', p.x, p.z), [p.x, p.y, p.z], [p.x, p.y + 3.1, p.z], .045, .045, 6, GALV); claim('stop', p, .12, 3.1, .08); } const g = kerbAt(p.x, p.z), yaw = g ? Math.atan2(g.nx, g.nz) : 0, B = buf('plain', p.x, p.z), rr = near0 ? .125 : .05;
      cyl(B, [p.x, p.y + 1.95, p.z], [p.x, p.y + 2.75, p.z], rr, rr, 7, H('#e2b21f'), false); // yellow band painted round the pole
      if (muni >= 0) { const T = [Math.cos(yaw), -Math.sin(yaw)], q = [(muni % 8) / 8 + .001, 1 - ((muni >> 3) + 1) / 4 + .002, (muni % 8 + 1) / 8 - .001, 1 - (muni >> 3) / 4 - .002]; for (const s of [0, Math.PI]) { const F = frame(p.x + g.nx * .3, p.y + 2.8, p.z + g.nz * .3, Math.atan2(T[0], T[1]) + s); plate(buf('sign', p.x, p.z), F, -.23, .23, 0, .46, .012, [255, 255, 255], q); } }
      if (!sh || !g) continue;
      const R = H('#b8242b'), S = [0, 2, -2, 3.5, -3.5, 5, -5, 7, -7, 9, -9, 12, -12, 15, -15].map(o => { const a = along(g.k.P, g.s + o); if (!a) return null; const c = [a.x - a.nx * 2.0, a.z - a.nz * 2.0]; for (const q of [-1.9, 0, 1.9]) for (const v of [-.6, .6]) { const X1 = c[0] + a.nz * q + a.nx * v, Z1 = c[1] - a.nx * q + a.nz * v; if (!surf(X1, Z1) || inBld(X1, Z1) || wall(X1, Z1) < .7 || !free(X1, Z1, .25)) return null; } return { x: c[0], z: c[1], a }; }).find(Boolean); if (!S) continue;
      const y = gy(S.x, S.z), yw = Math.atan2(S.a.nx, S.a.nz), P = frame(S.x, y, S.z, yw), Q = buf('plain', S.x, S.z), T = buf('two', S.x, S.z), wv = a => 2.5 + .13 * Math.sin(a * 2.35 + .6), n = 10, L = 1.95; // roof waves along its length
      for (let i = 0; i < n; i++) { const a = -L + 2 * L * i / n, b = -L + 2 * L * (i + 1) / n, ua = wv(a), ub = wv(b); T.quad(P(a, ua, .85), P(b, ub, .85), P(b, ub, -.65), P(a, ua, -.65), i % 2 ? R : shade(R, 1.12)); plate; T.quad(P(a, ua - .06, .85), P(b, ub - .06, .85), P(b, ub, .85), P(a, ua, .85), H('#8d9396')); }
      for (const a of [-1.8, 0, 1.8]) { cyl(Q, P(a, 0, -.55), P(a, wv(a), -.55), .04, .04, 6, H('#9aa0a3'), false); cyl(Q, P(a, wv(a) - .08, -.6), P(a, wv(a) - .06, .8), .025, .02, 4, H('#9aa0a3'), false); addPost(...[P(a, 0, -.55)].map(v => [v[0], v[2]])[0], .1); }
      for (const [a, b] of [[-1.76, -.04], [.04, 1.76]]) { T.quad(P(a, .16, -.55), P(b, .16, -.55), P(b, .95, -.55), P(a, .95, -.55), H('#cfd9d8')); for (const u of [.12, 1.0, 2.1]) box(Q, ...P((a + b) / 2, u, -.55), b - a, .035, .03, yw, H('#9aa0a3')); }
      box(Q, ...P(-.6, .44, -.3), 1.9, .05, .32, yw, H('#a7352f')); for (const a of [-1.35, .15]) box(Q, ...P(a, 0, -.3), .06, .44, .22, yw, H('#9aa0a3')); box(Q, ...P(1.88, .25, .02), .1, 1.75, 1.05, yw, H('#8d9396')); { const G = frame(...P(1.88, .25, .02), yw + Math.PI / 2), G2 = frame(...P(1.88, .25, .02), yw - Math.PI / 2); for (const q of [G, G2]) plate(Q, q, -.46, .46, .1, 1.65, .054, H('#c7d3d6')); }
      taken(S.x, S.z, 1.9); note('shelter', S.x, y, S.z, .9, 2.6); { const a = P(-1.9, 0, -.55), b = P(1.9, 0, -.55); addSeg(a[0], a[2], b[0], b[2]); }
    }

    // ---------- light-rail platforms
    // keep platform edges 1.40 m from the track centre so the cars clear them (the two sources disagree by up to 0.5 m)
    const clear = (x, z) => { const m = railAt(x, z); if (m >= 1.4 || m < .05) return [x, z]; let b = [x, z]; for (let i = 0; i < 24; i++) { const g = i / 24 * TAU, q = [x + Math.cos(g) * (1.41 - m), z + Math.sin(g) * (1.41 - m)]; if (railAt(...q) > railAt(...b)) b = q; } return b; };
    const inset = V => { const n = V.length / 2 - 1, P = []; for (let i = 0; i < n; i++) P.push(clear(C(V[i * 2]), C(V[i * 2 + 1]))); let ar = 0; P.forEach((p, i) => { const q = P[(i + 1) % n]; ar += p[0] * q[1] - q[0] * p[1]; }); if (ar < 0) P.reverse(); return P; };
    const rail4 = (a, b, y0, y1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .5) return; const B = buf('plain', ...a), n = Math.max(1, Math.round(l / 1.9)); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = y0 + (y1 - y0) * t; cyl(B, [x, y, z], [x, y + 1.05, z], .028, .028, 3, BLUE, false); } for (const u of [.3, .55, .8, 1.06]) cyl(B, [a[0], y0 + u, a[1]], [b[0], y1 + u, b[1]], u > 1 ? .03 : .018, u > 1 ? .03 : .018, 3, BLUE, false); addSeg(...a, ...b); note('railing', (a[0] + b[0]) / 2, (y0 + y1) / 2, (a[1] + b[1]) / 2, .1, 1.1); };
    yield; for (const [ring, t, hgt] of d.plat) {
      const V = t[0], I = t[1], u = hgt / 100, P = inset(ring), n = P.length; let base = -1e9; for (const p of P) base = Math.max(base, h(...p)); const top = base + u, cal = hgt < 50;
      for (let i = 0; i < I.length; i += 3) { const v = [I[i], I[i + 1], I[i + 2]].map(k => clear(C(V[k * 2]), C(V[k * 2 + 1]))), B = buf('walk', ...v[0]), s = (v[1][0] - v[0][0]) * (v[2][1] - v[0][1]) - (v[1][1] - v[0][1]) * (v[2][0] - v[0][0]); if (s > 0) v.reverse(); for (const q of v) B.i.push(B.v(q[0], top, q[1], 0, 1, 0, q[0] / 3.66, q[1] / 3.66, H('#c2beb4'))); }
      const E = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { a, b, l, nx: (b[1] - a[1]) / l, nz: -(b[0] - a[0]) / l }; });
      for (const { a, b, l, nx, nz } of E) {
        const S = buf('two', ...a), y0 = Math.min(h(...a), h(...b)) - .15; S.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], top - .1, b[1]], [a[0], top - .1, a[1]], H('#a29d92'), undefined, undefined, [nx, 0, nz]); S.quad([a[0], top - .1, a[1]], [b[0], top - .1, b[1]], [b[0], top + .004, b[1]], [a[0], top + .004, a[1]], cal ? H('#c9c5ba') : YEL, undefined, undefined, [nx, 0, nz]); if (!cal) addSeg(...a, ...b);
        if (l < 6 || n < 4) continue; const mx = (a[0] + b[0]) / 2 + nx * 2, mz = (a[1] + b[1]) / 2 + nz * 2; if (!cal && railAt(mx, mz) > 2.2) { continue; }
        const cut = .0, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, strip = (o0, o1, c, y) => { const q = (e, s, o) => [e[0] + ux * s * cut - nx * o, y, e[1] + uz * s * cut - nz * o]; const Q = [q(a, 1, o0), q(b, -1, o0), q(b, -1, o1), q(a, 1, o1)]; const k = buf('paint', ...a), s = (Q[1][0] - Q[0][0]) * (Q[2][2] - Q[0][2]) - (Q[1][2] - Q[0][2]) * (Q[2][0] - Q[0][0]); k.quad(...(s > 0 ? Q.reverse() : Q), c, undefined, c, [0, 1, 0]); };
        strip(0, .61, H('#e2ab3c'), top + .008); strip(.61, .9, H('#5d6063'), top + .006);
      }
      if (cal) continue; const xs = P.map(p => p[0]), zs = P.map(p => p[1]), cx = xs.reduce((a, b) => a + b) / n, cz = zs.reduce((a, b) => a + b) / n, E2 = [...E].sort((a, b) => b.l - a.l), M = E2[0], ax = (M.b[0] - M.a[0]) / M.l, az = (M.b[1] - M.a[1]) / M.l; let lo = 1e9, hi = -1e9, w0 = 1e9, w1 = -1e9; for (const p of P) { const s = (p[0] - cx) * ax + (p[1] - cz) * az, w = -(p[0] - cx) * az + (p[1] - cz) * ax; lo = Math.min(lo, s); hi = Math.max(hi, s); w0 = Math.min(w0, w); w1 = Math.max(w1, w); } const at = (s, w) => [cx + ax * s - az * w, cz + az * s + ax * w], len = hi - lo, W = w1 - w0;
      // ramps down at both ends where the median continues, with blue pipe railings
      if (len > 5) for (const s of [1, -1]) { const e = s > 0 ? hi : lo, edge = E.filter(q => { const m = [(q.a[0] + q.b[0]) / 2 - cx, (q.a[1] + q.b[1]) / 2 - cz], v = m[0] * ax + m[1] * az; return Math.abs(v - e) < 1.6; }); if (!edge.length) continue; const ew = edge.flatMap(q => [q.a, q.b]).map(p => -(p[0] - cx) * az + (p[1] - cz) * ax), mid = (Math.min(...ew) + Math.max(...ew)) / 2, wd = Math.min(1.8, Math.max(...ew) - Math.min(...ew) - .3) / 2; if (wd < .6) continue; const R = 9.5, a = at(e - s * .05, mid - wd), b = at(e - s * .05, mid + wd), c = at(e + s * R, mid + wd), f = at(e + s * R, mid - wd); let ok = true; for (let q = 1; q <= R && ok; q += 1.5) for (const w of [-wd - .2, wd + .2]) { const p = at(e + s * q, mid + w); if (railAt(...p) < 1.5 || lanes.some(l => near(l, ...p)[0] < 1.9) || onPlat(...p) || !free(...p, .1)) ok = false; }
        if (!ok) { rail4(a, b, top, top); continue; }
        const yl = h(...at(e + s * R, mid)) + lift(...at(e + s * R, mid)) + .02, S = buf('two', ...a), q = (p, y) => [p[0], y, p[1]]; S.quad(q(a, top), q(b, top), q(c, yl), q(f, yl), H('#bdb9af')); for (const [m, k] of [[a, f], [b, c]]) { S.quad(q(m, base - .15), q(k, yl - .2), q(k, yl), q(m, top), H('#a29d92')); rail4(m, k, top, yl); } for (const z of [Math.min(...ew), Math.max(...ew)]) { const g = at(e - s * .05, z), k = z < mid ? a : b; rail4(g, k, top, top); } }
      const yaw = Math.atan2(-az, ax), G = (s, u, w) => { const p = at(s, w); return [p[0], top + u, p[1]]; };
      if (len < 40) { if (len > 12) { const p = G(0, 0, 0); cyl(buf('plain', p[0], p[2]), p, [p[0], p[1] + 2.6, p[2]], .05, .05, 6, BLUE, false); } continue; }
      // glass butterfly canopies on branching steel arms, wind screens, benches, bins and next-train signs
      const cnt = Math.max(2, Math.min(4, Math.floor(len / 24))), GL = [204, 220, 178], ST = H('#5f676b'), hw2 = Math.min(1.75, W / 2 - .1), wm = (w0 + w1) / 2; for (let i = 0; i < cnt; i++) { const s0 = lo + len * (i + 1) / (cnt + 1), p = G(s0, 0, wm), T = buf('two', p[0], p[2]), B = buf('plain', p[0], p[2]), K = 3.4;
        for (const w of [-1, 1]) { T.quad(G(s0 - K, 2.75, wm), G(s0 + K, 2.75, wm), G(s0 + K, 3.45, wm + w * hw2), G(s0 - K, 3.45, wm + w * hw2), GL); for (const q of [-K, -K / 2, 0, K / 2, K]) pipe(B, [G(s0 + q * .3, 2.2, wm), G(s0 + q * .85, 2.62, wm + w * hw2 * .3), G(s0 + q, 3.38, wm + w * hw2)], .045, .03, 4, ST); }
        for (const q of [-1.1, 1.1]) { cyl(B, G(s0 + q, 0, wm), G(s0 + q * .4, 2.35, wm), .07, .06, 6, ST, false); addPost(...[G(s0 + q, 0, wm)].map(v => [v[0], v[2]])[0], .1); } T.quad(G(s0 - 1.05, .15, wm), G(s0 + 1.05, .15, wm), G(s0 + 1.05, 2.05, wm), G(s0 - 1.05, 2.05, wm), H('#aebfc0')); box(B, ...G(s0 + 2.2, .42, wm), 1.6, .06, .4, yaw, H('#8d9396')); for (const q of [1.6, 2.8]) box(B, ...G(s0 + q, 0, wm), .06, .42, .3, yaw, ST); lathe(B, ...G(s0 - 2.4, 0, wm), [[.2, 0], [.2, .05], [.27, .08], [.27, .8], [.29, .84], [.2, .95], [0, .96]], 9, H('#8a8478')); addPost(...[G(s0 - 2.4, 0, wm)].map(v => [v[0], v[2]])[0], .28); note('canopy', ...p, 1, 3.4); }
    }

    Street.ramps = ramps;
    // young street trees tied between two lodgepole stakes
    yield; for (const [X, Z, k, H0, r] of d.trees) if (H0 < 5.2 && k !== 6 && surf(C(X), C(Z)) === 1 && !inPark(C(X), C(Z))) { const x = C(X), z = C(Z), y = h(x, z) + .15, g = kerbAt(x, z); if (!g || g.d > 4 || !within(x, z)) continue; const B = buf('plain', x, z), tx = g.nz, tz = -g.nx; for (const s of [-.42, .42]) cyl(B, [x + tx * s, y, z + tz * s], [x + tx * s, y + 1.9, z + tz * s], .035, .03, 4, H('#8d7655'), false); cyl(B, [x - tx * .42, y + 1.62, z - tz * .42], [x + tx * .42, y + 1.62, z + tz * .42], .015, .015, 3, BLACK, false); }

    // ---------- the remaining traced objects: flagpoles, map and entry signs, loungers, bollards, tables, parasols, shade sails
    yield; { const deck = (x, z) => { let y = -1e9; for (const q of d.site.raised || []) { let w = false; const P = q.p; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) w = !w; if (w) y = Math.max(y, q.y); } return y > -1e8 ? y : null; };
      const cloth = (x, y, z, w, l, yaw, c, dip) => { const T = buf('two', x, z), P = frame(x, y, z, yaw), G = 4, q = (i, j) => { const a = i / G * 2 - 1, b = j / G * 2 - 1; return P(a * w / 2 * (1 - .12 * (1 - b * b)), dip * (a * b) - .12 * (1 - a * a) * (1 - b * b), b * l / 2 * (1 - .12 * (1 - a * a))); }; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) T.quad(q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), q(i, j), c); return P; };
      for (const o of SO) {
        const n = o.note || '', { x, z } = o, [w, u, l] = o.size || [1, 1, 1], yaw = (o.yaw || 0) * Math.PI / 180, up = deck(x, z), y = up ?? (surf(x, z) ? gy(x, z) : h(x, z)), B = buf('plain', x, z), P = frame(x, y, z, yaw); if (!within(x, z) || inBld(x, z)) continue;
        if (o.t === 'flagpole') { lathe(B, x, y, z, [[.16, 0], [.14, .3], [.07, .36], [.04, u], [.07, u + .06], [0, u + .16]], 7, H('#dfe2e2')); const F = buf('two', x, z), cal = /California/.test(n), W = 1.8, Ht = 1.1, wave = a => Math.sin(a * 4.2) * .09 * a, q = (a, v) => [x + a * .82 + .04, y + u - .1 - Ht + v * Ht - a * a * .07, z - a * .57 + wave(a)], S = cal ? [[0, .15, '#b5202b'], [.15, 1, '#f2f0ea']] : Array.from({ length: 13 }, (_, i) => [i / 13, (i + 1) / 13, i % 2 ? '#f2f0ea' : '#b22234']); for (const [v0, v1, c] of S) for (let i = 0; i < 3; i++) F.quad(q(i / 3 * W, v0), q((i + 1) / 3 * W, v0), q((i + 1) / 3 * W, v1), q(i / 3 * W, v1), H(c)); if (!cal) for (const e of [.012, -.012]) { const g = (a, v) => { const p = q(a, v); return [p[0] + e * .5, p[1], p[2] + e]; }; F.quad(g(0, 6 / 13), g(W * .4, 6 / 13), g(W * .4, 1), g(0, 1), H('#3c3b6e')); } addPost(x, z, .15); }
        else if (o.t === 'kiosk' && /sign|map/i.test(n)) { const c = H('#22382f'); for (const a of [-w / 2 + .05, w / 2 - .05]) { cyl(B, P(a, -.05), P(a, u - .1), .045, .045, 6, c, false); lathe(B, ...P(a, u - .1), [[.045, 0], [.09, .07], [0, .16]], 6, /pale/.test(n) ? H('#d9d3c2') : c); } box(B, ...P(0, u * .38), w - .1, u * .5, .07, yaw, c); for (const s of [0, Math.PI]) { const Q = frame(x, y, z, yaw + s); plate(B, Q, -w / 2 + .12, w / 2 - .12, u * .42, u * .84, .04, H('#e4dfce')); if (/map/i.test(n)) { plate(B, Q, -w * .3, w * .12, u * .5, u * .76, .044, H('#a9b99a')); plate(B, Q, w * .15, w * .33, u * .5, u * .76, .044, H('#8fa9b5')); } else plate(B, Q, -w * .3, w * .3, u * .6, u * .68, .044, c); } addPost(x, z, .4); }
        else if (/pay station/i.test(n)) { box(B, x, y, z, .34, 1.55, .28, yaw, H('#3b4348'), H('#565f64')); plate(B, P, -.12, .12, 1.12, 1.34, .144, H('#8ea39a')); addPost(x, z, .24); }
        else if (/lounger/i.test(n)) { const L = Math.max(w, l), g = w > l ? yaw + Math.PI / 2 : yaw, Q = frame(x, y, z, g), T = buf('two', x, z), c = H('#8b9195'), W = .32; T.quad(Q(-W, .32, L * .5), Q(W, .32, L * .5), Q(W, .32, -L * .12), Q(-W, .32, -L * .12), c); T.quad(Q(-W, .32, -L * .12), Q(W, .32, -L * .12), Q(W, .74, -L * .46), Q(-W, .74, -L * .46), c); for (const b of [-L * .3, L * .42]) box(B, ...Q(0, 0, b), .62, .31, .04, g, DARK); }
        else if (/concrete bench/i.test(n)) { box(B, x, y, z, w, u, l, yaw, H('#b3aea3'), H('#c4bfb4')); addPost(x, z, .5); }
        else if (/bollard/i.test(n)) { if (/light/i.test(n)) lathe(B, x, y, z, [[.11, 0], [.11, .74, H('#d9d2bd')], [.095, .88], [.12, .9], [.12, .98], [0, 1]], 8, BLACK); else lathe(B, x, y, z, [[.2, 0], [.18, .74], [.12, .87], [0, .9]], 9, CONC); addPost(x, z, .2); }
        else if (/round steel table/i.test(n)) { lathe(B, x, y, z, [[.22, 0], [.05, .04], [.05, .7], [w / 2, .71], [w / 2, .75], [0, .755]], 10, H('#a5abad')); for (let k = 0; k < 4; k++) { const g = k * TAU / 4 + x, c = H(k % 2 ? '#9cc23c' : '#2f9a97'), Q = frame(x + Math.sin(g) * .82, y, z + Math.cos(g) * .82, g + Math.PI); box(B, ...Q(0, .43), .4, .04, .4, g, c); plate(buf('two', x, z), Q, -.2, .2, .55, .84, -.21, c); cyl(B, Q(0, 0), Q(0, .43), .12, .03, 5, H('#a5abad'), false); } addPost(x, z, .5); }
        else if (/round aluminium cafe table/i.test(n)) { const g = H('#c3c8ca'); lathe(B, x, y, z, [[.17, 0], [.04, .02], [.04, .7], [.42, .71], [.42, .74], [0, .745]], 12, g); for (let k = 0; k < 3; k++) { const e = k * TAU / 3 + x, a = x + Math.sin(e) * .85, b = z + Math.cos(e) * .85; lathe(B, a, y, b, [[.035, 0], [.035, .43], [.18, .435], [.18, .465], [0, .47]], 9, g); } addPost(x, z, .6); }
        else if (/pale timber picnic table/i.test(n)) { const c = H('#cfc3aa'), g = H('#dadddb'), W = 1.8; for (let k = 0; k < 5; k++) box(B, ...P(0, .72, -.3 + k * .15), W, .04, .135, yaw, c); for (const e of [-.72, .72]) { for (const q of [-.09, .09]) box(B, ...P(0, .43, e + q), W * .85, .04, .16, yaw, c); for (const a of [-W * .38, W * .38]) for (const q of [-.13, .13]) box(B, ...P(a, 0, e + q), .04, .43, .04, yaw, g); } for (const a of [-W * .44, W * .44]) for (const e of [-.28, .28]) box(B, ...P(a, 0, e), .05, .72, .05, yaw, g); addPost(x, z, .75); }
        else if (o.t === 'umbrella') { const c = H(/blue/i.test(n) ? '#2f7fd0' : '#e6dfcc'); cyl(B, [x, y, z], [x, y + u, z], .025, .025, 5, H('#a9aeb0'), false); const T = buf('two', x, z), N = 8, e = i => [x + Math.cos(i / N * TAU) * w / 2, y + u - .42, z + Math.sin(i / N * TAU) * w / 2]; for (let i = 0; i < N; i++) T.quad(e(i), e(i + 1), [x, y + u, z], [x, y + u, z], i % 2 ? c : shade(c, .93)); lathe(B, x, y, z, [[.26, 0], [.24, .07], [0, .1]], 8, H('#8f8b82')); }
        else if (o.t === 'tent') { const c = H(/lilac/i.test(n) ? '#a9a5b8' : /white/i.test(n) ? '#eeece4' : /green/i.test(n) ? '#2c4a3c' : '#2b66b0'), two = /two/i.test(n) ? 2 : 1; if (/pop-up/i.test(n)) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cyl(B, P(a * w / 2, 0, b * l / 2), P(a * w / 2, 2.1, b * l / 2), .025, .025, 4, H('#c9cccd'), false); const T = buf('two', x, z), k = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => P(a * w / 2, 2.1, b * l / 2)), t = P(0, u + .2, 0); k.forEach((p, i) => { const q = k[(i + 1) % 4]; T.quad(p, q, t, t, i % 2 ? c : shade(c, .95)); T.quad([p[0], p[1] - .25, p[2]], [q[0], q[1] - .25, q[2]], q, p, c); }); } else for (let k = 0; k < two; k++) { const Q = cloth(x + k * 1.5, y + u + k * .45, z + (two > 1 ? (k - .5) * l * .45 : 0), w, l / (two > 1 ? 1.5 : 1), yaw + k * .35, k ? shade(c, 1.12) : c, .35); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = Q(a * w / 2, .35 * a * b, b * l / (two > 1 ? 1.5 : 1) / 2); cyl(B, [p[0], y, p[2]], [p[0], p[1] + .08, p[2]], .055, .045, 5, H('#c2c6c8')); addPost(p[0], p[2], .08); } } }
        else if (o.t === 'shelter') { for (const b of [-l * .32, l * .32]) box(B, ...P(-w * .3, 0, b), .14, u - .25, .14, yaw, H('#c9cdce')); box(B, ...P(0, u - .25, 0), w, .1, l, yaw, H('#d9dcdc'), H('#1d2a3d')); box(B, ...P(-w * .1, 0, 0), .5, 1.5, .4, yaw, H('#e3e5e4')); addPost(x, z, .6); }
        else if (o.t === 'dumpster') { box(B, x, y + .1, z, w, 1.2, l, yaw, H('#2f6b46'), H('#23493a')); const Q = P(w + .7, 0, 0); box(B, ...Q, 2.2, u, l, yaw, H('#e6e6e1')); addPost(x, z, .9); }
        else continue; note('traced', x, y, z, .2, y + 1, { t: o.t, n, up });
      } }

    // streets that run on past the map have no barricades any more: edge.js puts up a wall of light
  };

  // kerb paint that comes from signs rather than meters: [x, z, half length, colour]. White passenger zones, blue spaces, red bus stops.
  Street.zones = d => { const out = [], c = v => v / 100; for (const [k, X, Z] of d.signs) { const n = d.sgn[k]; if (n === 'load') out.push([c(X), c(Z), 5, [214, 211, 200]]); if (n === 'hc') out.push([c(X), c(Z), 3, [52, 98, 160]]); } for (const [X, Z] of d.pr.stop || []) out.push([c(X), c(Z), 10, [168, 52, 42]]); return out; };
  // pedestrian lamps: groups `<phase><axis>w` walk, `h` hand, `c1`..`c9` countdown digit.
  // light is the colour shown to traffic on that axis, left the seconds of green remaining, t the clock.
  Street.pedLamp = (key, light, left, t) => { const k = key[2]; if (light !== 'g') return k === 'h'; return k === 'w' ? left > 9 : k === 'h' ? left <= 9 && t % 1 < .55 : k === 'c' ? Math.ceil(left) === +key[3] : false; };
}
