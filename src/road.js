// Road: how rough the road is under each wheel, in millimetres that nobody sees but every wheel feels.
//
//   Road.add(part, P)     ground.js hands over the outline of what it lays into the road: patches, iron covers, seams, slabs, setts
//   Road.rails(lines)     the streetcar tracks (sim.js): two grooves of steel each
//   Road.h(x, z, reach)   height above the smooth street in metres. car.js puts the three numbers into Road.p, calls Road.feel() and reads Road.y[0]: that leaves no garbage. reach: how far the wheel rolls in one step, so that a narrow groove is never stepped over
//   Road.on               what lies there, set by Road.h: 0 asphalt, 3 concrete slab, 4 stone setts, 5 steel, 6 a pothole
//   Road.paint            1 if a painted marking (crosswalk, lane line, colour lane, symbol) lies under the wheel, 0 otherwise
//
// The asphalt itself: noise whose waves of 8 m down to half a metre have the strength that ISO 8608 gives between its classes B and C (a worn city street). Each
// halving of the wave takes the height down by the root of two. Heights of patches and covers are assumed: utility cuts sink by some millimetres, covers more.
const Road = {};
{
  const X0 = -360, Z0 = -310, CS = 4, NX = 350, NZ = 160, KIND = { patches: 1, iron: 2, seams: 3, 'track slabs': 4, 'bus pads': 4, 'concrete lanes': 4, 'site setts': 5, 'steel plates': 7, 'rubber bumps': 10, crossings: 11, 'colour lanes': 11, lines: 11, symbols: 11 }, R = [], paved = new Uint8Array(NX * NZ * 2), painted = new Uint8Array(NX * NZ * 2); // paved, painted: one bit per square metre
  let F = null, from, list, n = 0; Road.on = 0; Road.paint = 0; Road.count = () => n || R.length / 8;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const markBit = (B, x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); if (i >= 0 && j >= 0 && i < NX * CS && j < NZ * CS) B[((j >> 2) * NX + (i >> 2)) * 2 + (j >> 1 & 1)] |= 1 << (j & 1) * 4 + (i & 3); };
  const box = (x, z, tx, tz, l, w, h, k) => { if (x > X0 && x < X0 + NX * CS && z > Z0 && z < Z0 + NZ * CS) R.push(x, z, tx, tz, l, w, h, k); }; // middle, direction, half length, half width
  Road.add = (part, P) => {
    const k = KIND[part]; if (!k || F) return; let x = 0, z = 0; for (const p of P) { x += p[0]; z += p[1]; } x /= P.length; z /= P.length; const u = hash(x, z);
    if (k === 5 || k === 11) {
      const B = k === 5 ? paved : painted; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }
      for (let j = Math.floor(c - Z0); j < d - Z0; j++) for (let i = Math.floor(a - X0); i < b - X0; i++) { const px = X0 + i + .5, pz = Z0 + j + .5; let s = 0; for (let q = 0; q < P.length; q++) { const e = P[q], f = P[(q + 1) % P.length]; s += Math.sign((f[0] - e[0]) * (pz - e[1]) - (f[1] - e[1]) * (px - e[0])); } const o = (j >> 2) * NX + (i >> 2); if (Math.abs(s) === P.length && i >= 0 && j >= 0 && i < NX * CS && j < NZ * CS) B[o * 2 + (j >> 1 & 1)] |= 1 << (j & 1) * 4 + (i & 3); }
      if (k === 11) for (let q = 0; q < P.length; q++) { const e = P[q], f = P[(q + 1) % P.length], steps = Math.max(1, Math.ceil(Math.hypot(f[0] - e[0], f[1] - e[1]))); for (let t = 0; t <= steps; t++) markBit(B, e[0] + (f[0] - e[0]) * t / steps, e[1] + (f[1] - e[1]) * t / steps); } // thin lines: sample edges so 12 cm stripes are not missed between metre centres
      return;
    }
    if (P.length > 6) { let r = 0; for (const p of P) r = Math.max(r, Math.hypot(p[0] - x, p[1] - z)); return box(x, z, 1, 0, r, r, r > .2 ? (u < .75 ? -.006 - .014 * u : .004) : -.005, 2); }
    if (P.length !== 4) return; const ax = P[1][0] - P[0][0], az = P[1][1] - P[0][1], l = Math.hypot(ax, az), w = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]); if (l < .02 || w < .02) return;
    box(x, z, ax / l, az / l, l / 2, w / 2, k === 1 ? (u < .7 ? -.002 - .011 * u : .003 + .005 * (u - .7) / .3) : k === 2 ? -.010 : k === 3 ? -.005 : k === 7 ? .016 : k === 10 ? .055 : 0, k);
  };
  // a pothole: middle, direction, half length, half width, how deep in metres; a stretch of cracked, loose skin
  Road.hole = (x, z, t, l, w, deep) => { if (!F) box(x, z, t[0], t[1], l, w, -deep, 8); };
  Road.rough = (x, z, t, l, w) => { if (!F) box(x, z, t[0], t[1], l, w, 0, 9); };
  Road.save = () => ({ R: Float64Array.from(R), paved, painted }); Road.load = o => { R.length = 0; for (const v of o.R) R.push(v); paved.set(o.paved); if (o.painted) painted.set(o.painted); }; // laid on the other processor, see City.save
  const SAG = .021 ** 2 / (2 * .34); // .65 mm: as far as a round wheel of 34 cm sinks between the edges of a groove 42 mm wide (street.js draws it so), however deep that is (data/out_road_contact.md)
  Road.rails = lines => { if (F) return; for (const L of lines || []) for (let i = 1; i < L.p.length; i++) { const a = L.p[i - 1], b = L.p[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < .05) continue; const m = Math.ceil(l / 12); for (let q = 0; q < m; q++) for (const e of [-.72, .72]) box(a[0] + dx * (q + .5) / m - dz / l * e, a[1] + dz * (q + .5) / m + dx / l * e, dx / l, dz / l, l / m / 2, .035, -SAG, 6); } /* short pieces lie in few squares */ };
  function sort() { // which lie in which square of 4 m
    F = new Float32Array(R); n = F.length / 8; R.length = 0; from = new Uint32Array(NX * NZ + 1); const each = f => { for (let k = 0; k < n; k++) { const o = k * 8, ex = Math.abs(F[o + 2]) * F[o + 4] + Math.abs(F[o + 3]) * F[o + 5] + .35, ez = Math.abs(F[o + 3]) * F[o + 4] + Math.abs(F[o + 2]) * F[o + 5] + .35; for (let j = Math.max(0, Math.floor((F[o + 1] - ez - Z0) / CS)); j <= Math.min(NZ - 1, (F[o + 1] + ez - Z0) / CS); j++) for (let i = Math.max(0, Math.floor((F[o] - ex - X0) / CS)); i <= Math.min(NX - 1, (F[o] + ex - X0) / CS); i++) { const x = Math.abs((X0 + (i + .5) * CS - F[o]) * -F[o + 3] + (Z0 + (j + .5) * CS - F[o + 1]) * F[o + 2]); if (x < F[o + 5] + 3.2) f(j * NX + i, k); } } };
    each(c => from[c + 1]++); for (let i = 0; i < NX * NZ; i++) from[i + 1] += from[i]; list = new Uint16Array(from[NX * NZ]); const at = from.slice(); each((c, k) => { list[at[c]++] = k; });
  }
  // smooth noise in octaves: size, height, offset. Whole numbers in, no sine, and the result goes into an array: it runs for every wheel at every step and may leave nothing behind
  const SIZE = new Float64Array([.25, .5, 1, 2, 4, 6.5]), HIGH = new Float64Array([.0080, .0058, .0041, .0028, .0018, .0022]), Y = new Float64Array(1), S4 = new Float64Array(4); // a wave is two cells long
  function wave(q) {
    const x = P3[0] * SIZE[q] + q * 9, z = P3[1] * SIZE[q] + q * 3, i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    for (let k = 0; k < 4; k++) { let h = Math.imul(i + (k & 1), 374761393) + Math.imul(j + (k >> 1), 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); S4[k] = ((h ^ h >>> 16) & 65535) / 32767.5 - 1; } Y[0] += HIGH[q] * ((S4[0] * (1 - u) + S4[1] * u) * (1 - v) + (S4[2] * (1 - u) + S4[3] * u) * v);
  }
  Road.y = Y; const P3 = Road.p = new Float64Array(3), ramp = (d, e) => { const t = d / e + .5; return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); };
  Road.sort = sort; Road.h = (x, z, reach = .1) => { P3[0] = x; P3[1] = z; P3[2] = reach; Road.feel(); return Y[0]; };
  Road.feel = () => {
    const x = P3[0], z = P3[1], reach = P3[2]; if (!F) sort(); Road.on = 0; Road.paint = 0; Y[0] = 0; for (let q = reach < .3 ? 4 : 3; q >= 0; q--) wave(q);
    const i = Math.floor((x - X0) / CS), j = Math.floor((z - Z0) / CS); if (i < 0 || j < 0 || i >= NX || j >= NZ) return; const c = j * NX + i, e = Math.max(.10, reach);
    { const a = Math.floor(x - X0) & 3, b = Math.floor(z - Z0) & 3, bit = 1 << (b & 1) * 4 + a, off = c * 2 + (b >> 1); if (paved[off] & bit) { Road.on = 4; wave(5); } if (painted[off] & bit) Road.paint = 1; }
    for (let q = from[c]; q < from[c + 1]; q++) {
      const o = list[q] * 8, dx = x - F[o], dz = z - F[o + 1], s = Math.abs(dx * F[o + 2] + dz * F[o + 3]), t = Math.abs(dz * F[o + 2] - dx * F[o + 3]), k = F[o + 7], h = F[o + 6];
      if (k === 2 && F[o + 4] === F[o + 5]) { const d = F[o + 4] - Math.sqrt(s * s + t * t); if (d > -e) { Y[0] += h * ramp(d, e); if (d > 0) Road.on = 5; } continue; }
      const a = F[o + 4] - s, b = F[o + 5] - t; if (a < -e || b < -e) continue;
      if (k === 8) { const u = s / F[o + 4], v = t / F[o + 5], d = (1 - Math.sqrt(u * u + v * v)) * F[o + 5]; if (d > -e / 2) { Y[0] += h * ramp(d, e); if (d > 0) Road.on = 6; } continue; } // the tyre is 34 cm high: it rolls over the rim and never falls into a corner
      if (k === 9) { if (a > 0 && b > 0) wave(5); continue; }
      if (k === 6 || k === 3) { const g = t / Math.max(k === 6 ? .06 : .08, reach * .55); if (g < 2.5 && a > 0) { Y[0] += h * Math.exp(-g * g); if (k === 6 && t < .05) Road.on = 5; } }
      else if (k === 4) { if (a > 0 && b > 0) Road.on = 3; const m = (dx * F[o + 2] + dz * F[o + 3] + 914) % 4.57, g = Math.min(m, 4.57 - m, Math.abs(a)) / Math.max(.05, reach * .55); if (b > 0 && g < 2.5) Y[0] -= .006 * Math.exp(-g * g); }
      else { Y[0] += h * ramp(a, e) * ramp(b, e); if (k === 7 && a > 0 && b > 0) Road.on = 5; }
    }
  };
}
if (typeof window !== 'undefined') window.Road = Road; // City.save looks for it there
if (typeof module !== 'undefined' && module.exports) module.exports = Road;
