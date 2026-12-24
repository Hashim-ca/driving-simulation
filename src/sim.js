// Everything that moves besides the player: signals, traffic, buses, trains, pedestrians.
//
// Traffic runs on links: stretches of road lane between junctions, and movements (straight on, left, right) through
// them. A vehicle asks for its movement before it is too late to stop, and gets it only on green, with room beyond the
// junction and with nobody in a movement whose path comes too close. That is what keeps bodies apart; the lights make
// it look natural. Between junctions vehicles follow the one ahead.
const Sim = {};
{
  const C = v => v / 100, { min, max, abs, hypot, sign, floor, atan2, sin, cos, PI } = Math, wrap = a => atan2(sin(a), cos(a)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

  // ---------- signals. x streets first (at junctions off the grid 'x' is the through road), then z streets, with yellow and all-red after each.
  const CYC = 70, GX = 27, GZ = 33, YE = 3.5, AR = 1.5, OFF = 19, LPI = 3; // LPI: the walk sign comes on three seconds before the green for cars (data/out_real_truth.md)
  const clock = (s, ax) => { const t = (Sim.t + s.ph * OFF) % CYC; return ax === 'x' ? t : (t - GX - YE - AR + CYC) % CYC; };
  Sim.light = (s, ax) => { const t = clock(s, ax), g = ax === 'x' ? GX : GZ; return t < LPI ? 'r' : t < g ? 'g' : t < g + YE ? 'y' : 'r'; };
  Sim.walkLeft = (s, ax) => { const t = clock(s, ax), g = ax === 'x' ? GX : GZ; return t < g ? g + YE - t : 0; }; // seconds a person starting now has to get across

  class Path {
    #of; #bx; // the points for which the boxes were made, and the boxes: see area()
    constructor(p) { p = p.filter((q, i) => !i || hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > .05); this.p = p; this.s = [0]; for (let i = 1; i < p.length; i++) this.s.push(this.s[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.len = this.s[this.s.length - 1]; }
    at(d, o = [0, 0, 0]) { const s = this.s; let a = 0, b = s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; s[m] <= d ? a = m : b = m; } const l = s[b] - s[a] || 1, t = (d - s[a]) / l, p = this.p[a], q = this.p[b]; o[0] = p[0] + (q[0] - p[0]) * t; o[1] = p[1] + (q[1] - p[1]) * t; o[2] = atan2(-(q[0] - p[0]), -(q[1] - p[1])); return o; }
    near(x, z, d0 = 0, d1 = this.len, lim = 1e9) { // closest approach: [distance, where]. lim: whoever only cares about what is nearer than this gets the answer sooner; beyond it the distance is only 'more'
      let b = 1e9, bb = 1e18, w = 0; const p = this.p, s = this.s, B = this.area();
      for (let i = 0, n = p.length - 1, c = 4; i < n; c += 4) { const e = min(n, i + 8), kx = x < B[c] ? B[c] - x : x > B[c + 1] ? x - B[c + 1] : 0, kz = z < B[c + 2] ? B[c + 2] - z : z > B[c + 3] ? z - B[c + 3] : 0; if (kx * kx + kz * kz > (min(b, lim) + 1e-6) ** 2 || s[e] < d0 || s[i] > d1) { i = e; continue; } // eight pieces at a time: none of them can be nearer than their box
        for (; i < e; i++) { if (s[i + 1] < d0 || s[i] > d1) continue; const q = p[i], r = p[i + 1], dx = x - q[0], dz = z - q[1], l = s[i + 1] - s[i], far = b + l; if (dx * dx + dz * dz > far * far) continue; const ex = r[0] - q[0], ez = r[1] - q[1]; let t = (dx * ex + dz * ez) / (l * l); t = max(max(0, (d0 - s[i]) / l), min(min(1, (d1 - s[i]) / l), t)); const u = dx - ex * t, v = dz - ez * t, g = u * u + v * v; if (g < bb) { bb = g; b = Math.sqrt(g); w = s[i] + l * t; } } }
      return [b, w];
    }
    within(x, z, r, d0 = 0, d1 = this.len) { // near(...)[0] < r
      const B = this.#of === this.p ? this.#bx : this.area(); if (x < B[0] - r || x > B[1] + r || z < B[2] - r || z > B[3] + r) return false; const p = this.p, s = this.s, n = p.length - 1, R = (r + 1e-6) * (r + 1e-6);
      for (let c = 4, i = 0; i < n; i += 8, c += 4) { if (x < B[c] - r || x > B[c + 1] + r || z < B[c + 2] - r || z > B[c + 3] + r) continue;
        for (let k = i, e = min(n, i + 8); k < e; k++) { if (s[k + 1] < d0 || s[k] > d1) continue; const q = p[k], v = p[k + 1], dx = x - q[0], dz = z - q[1], l = s[k + 1] - s[k], ex = v[0] - q[0], ez = v[1] - q[1]; let t = (dx * ex + dz * ez) / (l * l); t = max(max(0, (d0 - s[k]) / l), min(min(1, (d1 - s[k]) / l), t)); const a = dx - ex * t, b = dz - ez * t, g = a * a + b * b; if (g < R && Math.sqrt(g) < r) return true; } }
      return false;
    }
    area() { // left, right, top, bottom of the whole path, then of every eight pieces of it
      if (this.#of === this.p) return this.#bx; const p = this.#of = this.p, n = p.length - 1, B = this.#bx = new Float64Array(4 + 4 * Math.ceil(n / 8)); B[0] = B[2] = 1e9; B[1] = B[3] = -1e9;
      for (let i = 0, c = 4; i < n; i += 8, c += 4) { let a = 1e9, b = -1e9, u = 1e9, v = -1e9; for (let k = i, e = min(n, i + 8); k <= e; k++) { const x = p[k][0], z = p[k][1]; if (x < a) a = x; if (x > b) b = x; if (z < u) u = z; if (z > v) v = z; } B[c] = a; B[c + 1] = b; B[c + 2] = u; B[c + 3] = v; B[0] = min(B[0], a); B[1] = max(B[1], b); B[2] = min(B[2], u); B[3] = max(B[3], v); }
      return B;
    }
    far(x, z, r) { const B = this.#of === this.p ? this.#bx : this.area(); return x < B[0] - r || x > B[1] + r || z < B[2] - r || z > B[3] + r; } // certainly further away than r. A cheap question before near()
    cut(a, b) { const o = [this.at(a).slice(0, 2)]; for (let i = 0; i < this.p.length; i++) if (this.s[i] > a + .05 && this.s[i] < b - .05) o.push(this.p[i]); o.push(this.at(b).slice(0, 2)); return new Path(o); }
  }
  Sim.Path = Path; // Sim.blocks(x, z, yaw): would a car parked here stand in a traffic lane?
  Sim.blocks = (x, z, yaw, type) => { const fx = -sin(yaw), fz = -cos(yaw), w = halfW(type), l = (TYPES[type] || 4.6) / 2 - .1, R = l + w + 1.4; for (const Q of [Sim.lanes, Sim.bikes || []]) for (const L of Q) { if (L.far(x, z, R)) continue; for (const o of [-l, -l / 2, 0, l / 2, l]) if (L.within(x + fx * o, z + fz * o, w + (L.rail ? 1.38 : L.bike ? .42 : 1.07))) return true; } return false; };
  const TYPES = { sedan: 4.74, hatch: 4.22, suv: 4.67, cross: 4.76, boxy: 4.54, pickup: 5.8, van: 5.75, robotaxi: 4.68, robovan: 4.64, shuttle: 3.63, bus: 12.2, lrv: 22.9, stepvan: 7.05, boxtruck: 7.85, garbage: 9.4, coach: 12.6, foodtruck: 7.05, cart: 2.98, moped: 1.96, moped_r: 1.96, cyclist: 1.72, ebike_r: 1.84, scooter_r: 1.34, scooter_h: 1.34, cargobike: 2.56 };
  const WIDE = { bus: 1.3, lrv: 1.35, stepvan: 1.06, boxtruck: 1.15, garbage: 1.23, coach: 1.28, foodtruck: 1.08, cart: .66, moped: .40, moped_r: .40, cyclist: .33, ebike_r: .36, scooter_r: .30, scooter_h: .30, cargobike: .40 }; // half widths; everything else .97
  Sim.TYPES = TYPES; const halfW = Sim.halfW = t => WIDE[t] || .97, LONG = { bus: 1, boxtruck: 1, garbage: 1, coach: 1 }, LEAN = { moped_r: 1, cyclist: 1, ebike_r: 1, scooter_r: 1, scooter_h: 1, cargobike: .6 }; // LONG: too long for the corners here, they go straight on
  // Traffic of a weekday afternoon in SoMa, per cent (../data/out_traffic.md says where each figure comes from and which are judgement)
  const table = o => { const a = []; for (const k in o) for (let i = 0; i < o[k]; i++) a.push(k); return a; }, MOVING = table({ robotaxi: 22, robovan: 13, shuttle: 5, cross: 22, sedan: 16, suv: 5, hatch: 3, van: 3, boxy: 2, pickup: 2, stepvan: 2, boxtruck: 1, garbage: 1, coach: 1, moped_r: 2 }), KERB = [...table({ cross: 36, sedan: 28, suv: 12, hatch: 8, boxy: 4, pickup: 4, van: 4 }), 'cross', 'sedan', 'suv', 'hatch'] /* a driverless car is never parked here: it drives, waits for its rider with the hazard lights on, or is at the depot */, RIDERS = table({ cyclist: 38, ebike_r: 28, scooter_r: 16, scooter_h: 12, cargobike: 6 });
  Sim.pickParked = n => KERB[n % KERB.length]; const pickRider = () => RIDERS[floor(rnd() * RIDERS.length)];
  Sim.pick = n => MOVING[n % MOVING.length];
  // Paint: one place in the list of each type (PAINT in main.js) by its share, per cent. White, black and greys are four in five here; red is rare
  const HUES = { sedan: [28, 24, 16, 16, 6, 10], cross: [31, 25, 29, 4, 11], suv: [29, 25, 20, 20, 6], hatch: [26, 28, 9, 20, 17], boxy: [34, 26, 24, 16], pickup: [36, 26, 20, 18] };
  const hue = Sim.hue = (type, u) => { const H = HUES[type]; if (!H) return floor(u * 8); let v = u * 100, i = 0; while (i < H.length - 1 && (v -= H[i]) >= 0) i++; return i; };
  // At the kerb, per cent: what is registered in 94105, 94107 and 94158 (one in six electric, one in ten hybrid), leaning towards electric as the owner of the game sees it
  const ROW = table({ cross: 23, sedan: 25, suv: 24, hatch: 13, boxy: 5, pickup: 5, van: 5 });
  const LIMIT = { King: 13.4, '4th': 8.9 }, POSTED = 11.2, tmp = [0, 0, 0], ta = [0, 0, 0], tb = [0, 0, 0];

  // ---------- road network
  let play, J = [], n0 = 0;
  const inMap = (x, z, m = 0) => x > play[0] - m && x < play[1] + m && z > play[2] - m && z < play[3] + m;
  const kerbed = (x, z) => City.kerbed(x, z);
  const clearRoad = (x, z, yaw, w = 1) => { const c = cos(yaw) * w, s = sin(yaw) * w; if (kerbed(x, z) || kerbed(x + c, z - s) || kerbed(x - c, z + s)) return false; let ok = true; City.nearPosts && City.nearPosts(x, z, p => { if (hypot(p[0] - x, p[1] - z) < w + p[2] + .1) ok = false; }); return ok; };

  const zAt = (p, x) => { for (let i = 0; i + 1 < p.length; i++) if ((p[i][0] - x) * (p[i + 1][0] - x) <= 0) return p[i][1] + (p[i + 1][1] - p[i][1]) * (x - p[i][0]) / ((p[i + 1][0] - p[i][0]) || 1); return 0; };
  function* lanes(d) {
    let R = d.lanes.map(l => { const p = []; for (let i = 2; i < l.length; i += 2) p.push([C(l[i]), C(l[i + 1])]); return { st: l[0], sg: l[1], p }; });
    // a lane that ends mid-map right beside another of the same street takes over the other's way ahead
    for (const a of R) { const e = a.p[a.p.length - 1]; if (!inMap(...e, -30)) continue; for (const b of R) { if (b === a || b.st !== a.st || b.sg !== a.sg) continue; const B = new Path(b.p); if (B.far(e[0], e[1], 2.2)) continue; const [q, s] = B.near(...e); if (q > 2.2 || B.len - s < 40) continue; const A = new Path(a.p); let k = s; while (k > 5 && A.near(...B.at(k))[0] < 2.8) k -= 2; a.p = a.p.concat(B.cut(min(B.len, s + 6), B.len).p); b.p = B.cut(0, k).p; break; } }
    // the on-ramp to the bridge at Sterling St takes the lanes that end there
    const ramp = (d.sig || []).some(s => s[2] === 3 && hypot(s[0] - 372, s[1] + 255) < 15) && !R.some(r => r.st === 'Sterling'); if (ramp) { for (const r of R) if (r.st === 'Bryant' && r.sg === '-x') { const e = r.p[r.p.length - 1]; if (e[0] > 392 && e[0] < 470) r.p.push([393, e[1]]); } R.push({ st: 'Sterling', sg: '-z', p: [[376.5, -262], [376, -267], [375, -279], [374.5, -290], [378, -304], [387, -315], [399, -324], [413, -328], [435, -327], [470, -321]] }); }
    // 4th St: the lane east of the tracks stays there and turns off at Brannan; two lanes run beside the tracks again from Townsend
    for (const r of R.slice()) if (r.st === '4th' && r.p[0][0] > -273 && r.p[0][0] < -266) { const p = r.p.filter(q => q[1] > 140); if (p.length > 1) R.push({ st: '4th', sg: '+z', p: [[p[0][0], 118], ...p] }); r.p = [[-269.5, r.p[0][1]], [-269.5, -52]]; } else if (r.st === '4th') { const p = r.p.filter(q => q[1] < 262); if (p.length > 1 && p.length < r.p.length) r.p = [...p, [p[p.length - 1][0], 262]]; }
    // same street, same way, but the lines cross: swap the rest and leave out the part where they are too close
    R.forEach((a, i) => R.forEach((b, j) => { if (j <= i || a.st !== b.st || a.sg !== b.sg) return; const A = new Path(a.p), B = new Path(b.p), side = s => { A.at(s, tmp); if (B.far(tmp[0], tmp[1], 8)) return 0; const [q, t] = B.near(tmp[0], tmp[1]); B.at(t, ta); return q > 8 ? 0 : ((ta[0] - tmp[0]) * cos(tmp[2]) - (ta[1] - tmp[1]) * sin(tmp[2])); }; let was = 0, s0 = 0; for (let s = 0; s < A.len; s += 3) { const v = side(s); if (abs(v) < 2.9) continue; if (was && v && v * was < 0) { const m = A.at(s0).slice(), n = A.at(s).slice(), [, u] = B.near(m[0], m[1]), [, w] = B.near(n[0], n[1]); a.p = [...A.cut(0, s0).p, ...B.cut(w, B.len).p]; b.p = [...B.cut(0, u).p, ...A.cut(s, A.len).p]; return; } if (v) { was = v; s0 = s; } } }));
    // King St westbound between 2nd and 4th, threaded between the kerb bulbs and the median islands
    { const K = R.filter(r => r.st === 'King' && r.sg === '-x').sort((a, b) => zAt(a.p, 60) - zAt(b.p, 60)), T = [[[200, 235.8], [172, 235.4], [141, 231.2], [64, 231.2], [26, 233.6], [10, 234], [-9, 235.6], [-125, 236.2], [-160, 236.3], [-175, 235.2]], [[200, 239.2], [172, 238.8], [141, 234.4], [64, 234.4], [26, 236.8], [10, 237.3], [-9, 238.9], [-125, 239.4], [-155, 239.4], [-175, 238.2]]]; if (K.length === 2) K.forEach((r, i) => { r.p = [...r.p.filter(q => q[0] > 206), ...T[i], ...r.p.filter(q => q[0] < -190)]; }); }
    const Q = []; for (const r of R) { const P = new Path(r.p); P.st = r.st; P.sg = r.sg; P.dir = r.sg[0] === '+' ? 1 : -1; P.ax = r.sg[1]; Q.push(P); } yield; yield* relax(Q); yield;
    const out = []; for (const P of Q) { // keep the stretches that are really roadway, and not much beyond the map
      const n = Math.ceil(P.len / 2), ok = i => { P.at(i / n * P.len, tmp); const c = cos(tmp[2]) * .75, s = sin(tmp[2]) * .75; return inMap(tmp[0], tmp[1], 62) && !kerbed(tmp[0], tmp[1]) && !kerbed(tmp[0] + c, tmp[1] - s) && !kerbed(tmp[0] - c, tmp[1] + s); }; let a = -1, bad = 0;
      for (let i = 0; i <= n + 3; i++) { if (i <= n && ok(i)) { if (a < 0) a = i; bad = 0; } else if (a >= 0 && (++bad > 4 || i >= n)) { const e = i - bad; if ((e - a) * P.len / n > 25) { const L = P.cut(a / n * P.len, e / n * P.len); L.st = P.st; L.sg = P.sg; L.dir = P.dir; L.ax = P.ax; out.push(L); } a = -1; bad = 0; } }
    } return out;
  }
  // nudge lanes sideways where the drawn line comes too close to a kerb, a parked car or the lane beside it
  function room(P) { // every 3 m along a lane: the point and how far it can move to the left (lo) and right (hi)
    const n = max(2, Math.ceil(P.len / 3)), p = [], o = new Float64Array(n + 1), lo = new Float64Array(n + 1), hi = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) { P.at(i / n * P.len, tmp); if (i && i < n) { P.at((i - 1) / n * P.len, ta); P.at((i + 1) / n * P.len, tb); tmp[2] = atan2(-(tb[0] - ta[0]), -(tb[1] - ta[1])); } const q = tmp.slice(), x = q[0], z = q[1], c = cos(q[2]), s = sin(q[2]); p.push(q);
      let m = 0; if (taken(x, z, c, s, 0)) for (let u = .25; u < 2.6; u += .25) { if (!taken(x, z, c, s, u) && !taken(x, z, c, s, u + .75)) { m = u; break; } if (!taken(x, z, c, s, -u) && !taken(x, z, c, s, -u - .75)) { m = -u; break; } }
      let l = m, r = m; while (l > m - 3.4 && !taken(x, z, c, s, l - .25)) l -= .25; while (r < m + 3.4 && !taken(x, z, c, s, r + .25)) r += .25; l += 1.1; r -= 1.1; if (l > r) l = r = (l + r) / 2; lo[i] = abs(l) < 5 ? l : 0; hi[i] = abs(r) < 5 ? r : 0; }
    return { P, n, p, o, lo, hi, nb: [] };
  }
  const taken = (x, z, c, s, u) => { const a = x + c * u, b = z - s * u; return kerbed(a, b) || byCar(a, b, .1) || byBike(a, b, .85); };
  function besides(a, b, w) { // for every point of lane a the point of b next to it (K, -1: none) and how far to the right that lies (V)
    const K = new Int32Array(a.n + 1).fill(-1), V = new Float64Array(a.n + 1), P = b.P; let any = false;
    for (let i = 0; i <= a.n; i++) { const q = a.p[i]; if (P.far(q[0], q[1], 5.5)) continue; const [d, s] = P.near(q[0], q[1], 0, P.len, 5.5); if (d > 5.5 || s <= 0 || s >= P.len) continue; P.at(s, ta); const v = (ta[0] - q[0]) * cos(q[2]) - (ta[1] - q[1]) * sin(q[2]); if (v > 0 || w < 0) { K[i] = Math.round(s / P.len * b.n); V[i] = v; any = true; } }
    if (any) a.nb.push([b, K, V, w]);
  }
  function part2(A, B, K, V, w) { const n = A.length, need = w < 0 ? 2.8 : 2.95; for (let i = 0; i < n; i++) { const k = K[i]; if (k < 0) continue; const v = V[i], g = v < 0 ? -1 : 1, e = need - g * (v + w * B[k] - A[i]); if (e > 0) { A[i] -= g * e * .5; B[k] += w * g * e * .5; } } } // two lanes side by side move apart, each by half
  function ease3(A, lo, hi) { const n = A.length - 1; for (let i = 0; i <= n; i++) A[i] = clamp(A[i], lo[i], hi[i]); for (let i = 1; i <= n; i++) A[i] = clamp(A[i], A[i - 1] - .3, A[i - 1] + .3); for (let i = n - 1; i >= 0; i--) { const v = A[i + 1]; if (abs(v) > abs(A[i]) + .3 || v * A[i] < 0) A[i] = clamp(A[i], v - .3, v + .3); } } // within the room there is, and never a sudden step
  function* relax(Q) {
    const W = []; for (const P of Q) { yield; W.push(room(P)); }
    for (const [ia, a] of W.entries()) { yield; W.forEach((b, ib) => { const w = a.P.sg === b.P.sg ? 1 : -1; if (a === b || a.P.st !== b.P.st || (w < 0 && ib < ia)) return; besides(a, b, w); }); }
    yield; for (let g = 0; g < 60; g++) for (const a of W) { for (const [b, K, V, w] of a.nb) part2(a.o, b.o, K, V, w); ease3(a.o, a.lo, a.hi); }
    // where a kerb on one side and bicycles on the other leave too little, the two lanes still keep their width: the bicycles give way
    for (let g = 0; g < 30; g++) for (const a of W) for (const [b, K, V, w] of a.nb) if (w > 0) for (let i = 0; i <= a.n; i++) if (K[i] >= 0) { const k = K[i], v = V[i], e = 2.68 - (v + b.o[k] - a.o[i]); if (e < .01 || v < 2) continue; const free = (q, j, u) => { const [x, z, h] = q.p[j]; return ![-1.05, 0, 1.05].some(m => kerbed(x + cos(h) * (u + m), z - sin(h) * (u + m))); }, m = a.o[i] - e * .5, n = b.o[k] + e * .5; if (free(a, i, m)) for (let j = -2; j < 3; j++) if (a.o[i + j] > m + abs(j) * .1) a.o[i + j] = m + abs(j) * .1; if (free(b, k, n)) for (let j = -2; j < 3; j++) if (b.o[k + j] < n - abs(j) * .1) b.o[k + j] = n - abs(j) * .1; }
    for (const a of W) { yield; // round off the corners of the drawn line: nobody drives a zigzag
      let q = a.p.map((q, i) => [q[0] + cos(q[2]) * a.o[i], q[1] - sin(q[2]) * a.o[i]]); for (let g = 0; g < 8; g++) for (let i = 1, m = q.length - 1, a0 = q[0][0], a1 = q[0][1]; i < m; i++) { const v = q[i], b0 = v[0], b1 = v[1], c = q[i + 1]; v[0] = (a0 + 2 * b0 + c[0]) / 4; v[1] = (a1 + 2 * b1 + c[1]) / 4; a0 = b0; a1 = b1; }
      { const side = q.map((v, i) => { const h = a.p[i][2], c = cos(h), n = sin(h), on = u => kerbed(v[0] + c * u, v[1] - n * u); for (let u = 0; u < 1.9; u += .08) for (const g of u ? [u, -u] : [0]) if (!on(g - 1) && !on(g - .5) && !on(g + .5) && !on(g + 1)) return !g || W.every(b => b === a || b.P.st !== a.P.st || !b.P.within(v[0] + c * g, v[1] - n * g, 2.75)) ? g : 0; return 0; }); for (let i = 1; i < side.length; i++) if (abs(side[i - 1]) - .35 > abs(side[i])) side[i] = side[i - 1] - sign(side[i - 1]) * .35; for (let i = side.length - 2; i >= 0; i--) if (abs(side[i + 1]) - .35 > abs(side[i])) side[i] = side[i + 1] - sign(side[i + 1]) * .35; q.forEach((v, i) => { const h = a.p[i][2], c = cos(h), n = sin(h); for (let g = 0; g < 12 && side[i] && W.some(b => b !== a && b.P.st === a.P.st && b.P.within(v[0] + c * side[i], v[1] - n * side[i], 2.65)); g++) side[i] = g < 11 ? side[i] * .8 : 0; }); q = q.map((v, i) => [v[0] + cos(a.p[i][2]) * side[i], v[1] - sin(a.p[i][2]) * side[i]]); } // and no wheel over a kerb
      const r = [q[0]]; for (let i = 1; i < q.length - 1; i++) { const u = r[r.length - 1], v = q[i + 1], l = hypot(v[0] - u[0], v[1] - u[1]), d = abs((q[i][0] - u[0]) * (v[1] - u[1]) - (q[i][1] - u[1]) * (v[0] - u[0])) / l; if (d > .012 || l > 60) r.push(q[i]); } r.push(q[q.length - 1]); const N = new Path(r); a.P.p = N.p; a.P.s = N.s; a.P.len = N.len; }
  }
  function rails(d) {
    const out = [], mk = (st, p) => { const L = new Path(p); L.st = st; L.rail = 1; const e = p[p.length - 1]; L.dir = sign(e[0] - p[0][0]) || 1; L.ax = 'x'; L.sg = 'r' + out.length; out.push(L); return L; }, far = (a, b, l) => { const q = hypot(b[0] - a[0], b[1] - a[1]); return [b[0] + (b[0] - a[0]) / q * l, b[1] + (b[1] - a[1]) / q * l]; };
    if (d.railN && d.railN.length > 1) { const P = d.railN.map(l => { const p = []; for (let i = 0; i < l.length; i += 2) p.push([C(l[i]), C(l[i + 1])]); return p; }), [a, b] = P; const w = a[a.length - 1], e = b[0]; mk('N', [far(a[1], a[0], 75), ...a, [w[0] - 9, w[1] + .5], [w[0] - 55, w[1] + .2], [w[0] - 175, w[1] + .2]]); mk('N', [[e[0] - 175, e[1] + .7], [e[0] - 60, e[1] + .7], [e[0] - 9, e[1] + .6], ...b, far(b[b.length - 2], b[b.length - 1], 75)]); }
    // the T line on 4th St is stored in pieces: join them end to end, always taking the straightest way on
    const S = (d.rail || []).filter(r => !r[0]).map(r => { const p = []; for (let i = 1; i < r.length; i += 2) p.push([C(r[i]), C(r[i + 1])]); return p; });
    for (const [x, dz] of [[-279.3, 1], [-274, -1]]) { let p = [[x, dz > 0 ? -1e3 : 1e3], [x, dz > 0 ? -999 : 999]], k = null, b = 1e9; for (const s of S) for (const q of [s, s.slice().reverse()]) if (q[0][0] > -290 && q[0][0] < -268 && (q[q.length - 1][1] - q[0][1]) * dz > 2) { const v = q[0][1] * dz + abs(q[0][0] - x) * 5; if (v < b) { b = v; k = q; } } if (!k) continue; const used = new Set(); let line = k.slice();
      for (let g = 0; g < 40; g++) { const e = line[line.length - 1], f = line[line.length - 2], h = atan2(e[0] - f[0], e[1] - f[1]); let n = null, w = .6; for (const s of S) for (const q of [s, s.slice().reverse()]) if (!used.has(s) && hypot(q[0][0] - e[0], q[0][1] - e[1]) < .4 && q !== k) { const t = abs(wrap(atan2(q[1][0] - q[0][0], q[1][1] - q[0][1]) - h)) + abs(wrap(atan2(q[q.length - 1][0] - q[0][0], q[q.length - 1][1] - q[0][1]) - h)); if (t < w) { w = t; n = [q, s]; } } if (!n) break; used.add(n[1]); line = line.concat(n[0].slice(1)); }
      if (abs(line[line.length - 1][1] - line[0][1]) < 200) continue; line = [far(line[1], line[0], 60), ...line]; if (inMap(...line[line.length - 1], 40)) line.push(far(line[line.length - 2], line[line.length - 1], 60)); mk('T', line).ax = 'z'; }
    return out;
  }

  // ---------- bike lanes, read off the same street survey as the paint (ground.js): [street, way, centre, along x or z, s, o, s, o, ...]
  const EMB = [[285, 247], [330, 246.5], [372, 243], [410, 233], [446, 218], [480, 197], [515.9, 165.7], [643.2, 52.6], [760, -51.2], [937.9, -208.6], [985.4, -251.9], [1022.6, -294.8], [1060, -342]], BIKES = [
    ['2nd', '-z', 276, 'z', 226, 2.9, 150, 2.9, 108, 5.8, 50, 6, 4, 6.2, -38, 6.3, -90, 6.4, -145, 6.5, -230, 6.8, -345, 6.8], ['2nd', '+z', 276, 'z', -345, -7.1, -204, -7.1, -90, -7.5, 20, -8.1, 66, -7, 110, -5.6],
    ['Brannan', '-x', -61, 'x', 745, -6.8, 567, -6.7, 536, -5.5, 482, -5.5, 475, -6.2, 420, -6.2, 385, -9.3, 312, -9.2, 262, -8.9, 143, -9, 60, -8.7, 16, -8.6, -58, -8.5, -73, -8.2, -400, -8.2], ['Brannan', '+x', -61, 'x', -400, 2.85, -195, 2.85, -42, 2.7, 80, 2.5, 155, 2.3, 262, 2.2, 360, 2.2],
    ['Townsend', '-x', 132, 'x', 264, -9.3, 72, -9.2, 14, -9.2, -61, -9.3, -126, -9.2, -160, -8.7, -234, -8.7, -258, -9, -400, -9], ['Townsend', '+x', 132, 'x', -400, 2.7, -115, 2.7, 40, 2.6, 110, 2.4, 190, 2.2, 262, 2.2],
    ['King', '+x', 0, EMB, 20, 18.9, 80, 20, 130, 21.3, 208, 20.7, 262, 19, 300, 18.1, 380, 17.9, 418, 19.7, 480, 20.2, 780, 20.3, 985, 20.1], ['King', '-x', 0, EMB, 985, -13.4, 780, -13.9, 480, -13.7, 330, -13.6]];
  let lines = new Map(), laneBy = new Map(); const byBike = (x, z, r) => { const k = floor(x / 4) * 4096 + floor(z / 4); let l = laneBy.get(k); if (l === undefined) { l = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) l.push(...lines.get(k + i * 4096 + j) || []); laneBy.set(k, l); } for (let i = 0; i < l.length; i++) { const p = l[i]; if (hypot(p[0] - x, p[1] - z) < r) return true; } return false; };
  const U = 41, SLIDE = Float64Array.from({ length: U + 8 }, (_, i) => (i - 24) * .15), HOP = Float64Array.from({ length: 6 }, (_, i) => (i * .15) ** 2 * 6), OWN = Float64Array.from({ length: U }, (_, u) => ((u - 20) * .15) ** 2 * .05), shut = new Uint8Array(U + 8);
  function chain(x, z, h, C0, C1, F) { // one step of the way: for each offset the cheapest way here (C1) and the offset it comes from (F). C0: the step before
    const c = cos(h), e = sin(h); for (let u = 0; u < U + 8; u++) { const a = x + c * SLIDE[u], b = z - e * SLIDE[u]; shut[u] = kerbed(a, b) || byCar(a, b, .05) ? 1 : 0; }
    let open = false; if (C0) for (let u = 0; u < U; u++) if (C0[u] < 1e9) open = true;
    let n = 0; for (let w = 0; w < 8; w++) n += shut[w]; // how many of the nine places a bicycle takes up are shut
    for (let u = 0; u < U; u++) { n += shut[u + 8]; const bad = n > 0, core = bad ? shut[u + 2] + shut[u + 3] + shut[u + 4] + shut[u + 5] + shut[u + 6] : 0; n -= shut[u]; C1[u] = 1e9; F[u] = -1; if (core) continue;
      let b = open ? 1e9 : 0; if (open) for (let k = u > 5 ? u - 5 : 0, e = u + 5 < U ? u + 5 : U - 1; b && k <= e; k++) { const v = C0[k] + HOP[u > k ? u - k : k - u]; if (v < b) { b = v; F[u] = k; } } if (b < 1e9) C1[u] = b + (OWN[u] + (bad ? 2 : 0)); }
  }
  function* bikes() { // shifted onto the kerbs like the paint, then nudged off kerbs, islands and parked cars
    const emb = new Path(EMB.map(p => [p[0] + 1.3, p[1] + 1.4])), out = []; lines = new Map(); laneBy = new Map();
    for (const [st, sg, c, ax, ...q] of BIKES) { yield; const p = []; for (let i = 0; i + 3 < q.length; i += 2) { const n = max(1, Math.round(abs(q[i + 2] - q[i]) / 2)); for (let k = i ? 1 : 0; k <= n; k++) { const s = q[i] + (q[i + 2] - q[i]) * k / n, o = q[i + 1] + (q[i + 3] - q[i + 1]) * k / n; if (ax === 'z') p.push([c + 1.3 + o, s + 1.4]); else if (ax === 'x') p.push([s + 1.3, c + 1.4 + o]); else { emb.at(s, tmp); p.push([tmp[0] - cos(tmp[2]) * -o, tmp[1] - sin(tmp[2]) * o]); } } }
      // the smoothest way that keeps every wheel off kerbs, islands and parked cars: at each metre and a half a choice of offsets, joined by the cheapest chain
      const P = new Path(p), n = Math.ceil(P.len / 1.5), H = [], R = [], cost = [], from = [], at = u => (u - 20) * .15; for (let i = 0; i <= n; i++) { P.at(i / n * P.len, tmp); H.push([tmp[0], tmp[1], tmp[2]]); cost[i] = new Float64Array(U); from[i] = new Int8Array(U); chain(tmp[0], tmp[1], tmp[2], i ? cost[i - 1] : null, cost[i], from[i]); }
      for (let i = n, k = -1; i >= 0; i--) { if (k < 0) { let b = 1e9; for (let u = 0; u < U; u++) if (cost[i][u] < b) { b = cost[i][u]; k = u; } } R[i] = k < 0 ? null : at(k); k = k < 0 ? -1 : from[i][k]; }
      for (let g = 0; g < 2; g++) for (let i = 1; i < n; i++) if (R[i] !== null && R[i - 1] !== null && R[i + 1] !== null) { const v = (R[i - 1] + 2 * R[i] + R[i + 1]) / 4, [x, z, h] = H[i]; if (![-.4, 0, .4].some(w => kerbed(x + cos(h) * (v + w), z - sin(h) * (v + w)))) R[i] = v; }
      let run = []; const end = () => { if (run.length > 18) { const L = new Path(run); Object.assign(L, { st, sg, dir: sg[0] === '+' ? 1 : -1, ax: sg[1], bike: 1 }); out.push(L); for (let s = 0; s < L.len; s++) { L.at(s, ta); const k = floor(ta[0] / 4) * 4096 + floor(ta[1] / 4); lines.has(k) ? lines.get(k).push(ta.slice(0, 2)) : lines.set(k, [ta.slice(0, 2)]); } } run = []; };
      for (let i = 0; i <= n; i++) { if (R[i] === null) { end(); continue; } const [x, z, h] = H[i]; run.push([x + cos(h) * R[i], z - sin(h) * R[i]]); } end(); }
    return out;
  }
  // ---------- what stands at the kerb: the mapped slots, trucks at the yellow and red meters, electric mopeds at the black ones, one food truck (spot assumed)
  function parking(d) {
    const S = (d.parked || []).map(([x, z, yaw, k]) => ({ x: C(x), z: C(z), yaw, type: Sim.pickParked(k * 37), col: k })), gone = new Set(), M = (d.pr && d.pr.meter || []).map(m => [C(m[0]), C(m[1]), m[2]]);
    // cars 2.2 to 3.4 m from one another stand side by side: where the list has them nose to tail at that distance, along and across are exchanged
    { const turn = []; const NX = Float64Array.from(S, s => s.x), NZ = Float64Array.from(S, s => s.z), beside = s => { best = 3.4; let m = null; const x = s.x, z = s.z; for (let i = 0; i < NX.length; i++) { const dx = NX[i] - x, dz = NZ[i] - z, q = dx * dx + dz * dz; if (q > 11.57) continue; const o = S[i], l = Math.sqrt(q); if (o !== s && l > 2.2 && l < best && abs(sin(o.yaw - s.yaw)) < .15) { best = l; m = o; } } return m; }; let best = 0;
      for (const s of S) { const fx = -sin(s.yaw), fz = -cos(s.yaw), m = beside(s); if (!m) continue; const ux = (m.x - s.x) / best, uz = (m.z - s.z) / best, a = fx * ux + fz * uz, b = -fx * uz + fz * ux; if (abs(a) > abs(b) + .05) turn.push([s, atan2(-(b * ux - a * uz), -(b * uz + a * ux))]); } for (const [s, yaw] of turn) s.yaw = yaw; }
    const near = (x, z, r) => { let b = null, q = r; for (const s of S) { if (gone.has(s) || s.fix) continue; const e = hypot(s.x - x, s.z - z); if (e < q) { q = e; b = s; } } return b; };
    const hits = (a, b) => { const f = v => [-sin(v.yaw), -cos(v.yaw)], A = f(a), B = f(b), dx = b.x - a.x, dz = b.z - a.z, r = (v, h, n) => TYPES[v.type] / 2 * abs(h[0] * n[0] + h[1] * n[1]) + halfW(v.type) * abs(h[1] * n[0] - h[0] * n[1]); return [A, B, [A[1], -A[0]], [B[1], -B[0]]].every(n => abs(dx * n[0] + dz * n[1]) < r(a, A, n) + r(b, B, n) + .25); };
    const clear = s => { const L = S.filter(o => o !== s && !gone.has(o) && abs(o.x - s.x) + abs(o.z - s.z) < 22 && hits(s, o)); if (L.some(o => o.fix)) return false; L.forEach(o => gone.add(o)); return true; };
    const swap = (s, type, col) => { // put a long vehicle in this slot, kerb on its right, wheels a hand's breadth off it
      const o = { ...s, type, col, fix: 1 }; for (const flip of [0, PI]) { const y = s.yaw + flip, cx = cos(y), cz = -sin(y); let k = 0; for (let u = .5; u < 3.4; u += .1) if (kerbed(s.x + cx * u, s.z + cz * u)) { k = u; break; } if (!k) continue; const m = k - halfW(type) - .22; o.x = s.x + cx * m; o.z = s.z + cz * m; o.yaw = wrap(y); const l = TYPES[type] / 2; if ([-l, -l / 2, l / 2, l].some(a => kerbed(o.x - sin(y) * a, o.z - cos(y) * a))) return null; if (!clear(Object.assign(s, { hold: 1 })) || !S.includes(s)) return null; const i = S.indexOf(s); S[i] = o; if (!clear(o)) { S[i] = s; return null; } return o; } return null; };
    for (const [x, z] of [[-120, 139]]) { const s = near(x, z, 45); /* one, by the station: the city lists no street permit for a food truck in these blocks */ if (s) swap(s, 'foodtruck', S.length % 3 + (x < 0 ? 0 : x > 150 ? 1 : 2)); }
    let n = 0; for (const [x, z, c] of M) { if (c !== 1 && c !== 3) continue; n++; if (n % 5 === 4) continue; const s = near(x, z, 4.6); if (s) { if (c === 3) swap(s, n % 2 ? 'boxtruck' : 'stepvan', n); else { const t = ['stepvan', 'van', 'boxtruck', 'pickup', 'stepvan', 'van', 'stepvan'][n % 7]; if (TYPES[t] < 6) { s.type = t; s.load = 1; clear(s); } else swap(s, t, n); } } }
    n = 0; for (const [x, z, c] of M) { if (c !== 5) continue; n++; if (n * 7 % 10 > 6) continue; let g = null; for (let a = 0; a < 6.28; a += .2618) for (let u = .2; u < 2; u += .1) if (!kerbed(x + cos(a) * u, z + sin(a) * u)) { if (!g || u < g[1]) g = [a, u]; break; } if (!g) continue; const t = 'moped', q = g[1] + TYPES[t] / 2 + .25, m = { x: x + cos(g[0]) * q, z: z + sin(g[0]) * q, yaw: wrap(atan2(-cos(g[0]), -sin(g[0])) + (n % 3 - 1) * .04 + .2 + (n % 7 === 3 ? .24 : 0)), type: t, col: floor((x + z) / 21) & 1 }; S.push(m); m.fix = 1; const F = S.filter(o => o !== m && !gone.has(o) && abs(o.x - m.x) + abs(o.z - m.z) < 12 && hits(m, o)); if (F.some(o => o.fix) || kerbed(m.x, m.z)) S.pop(); else F.forEach(o => gone.add(o)); }
    for (const [x, z] of [[60, -72], [-150, 122]]) { const s = near(x, z, 30); if (s) s.type = 'cart'; }
    return lawful(d, S.filter(s => !gone.has(s)));
  }
  // Vans and trucks that stop where they should not, hazard lights on: beside the row, or in the middle turn lane. Places where nothing that drives is in their way: [x, z, heading, type, colour]
  const DOUBLE = [[113, -248.6, -PI / 2, 'van', 0], [-186, -61.9, -PI / 2, 'boxtruck', 2], [204, -61.9, PI / 2, 'van', 2], [-6.2, 80, 0, 'stepvan', 1], [196, 131.1, -PI / 2, 'van', 1], [56, -260.6, -PI / 2, 'stepvan', 0]];
  // Nobody stands at a hydrant, before a garage door, in a bus stop or on the stripes; in a white zone only with the hazard lights on; one place in ten is free
  const beyond = (s, x, z) => { const dx = x - s.x, dz = z - s.z, fx = -sin(s.yaw), fz = -cos(s.yaw); ta[0] = abs(dx * fx + dz * fz) - TYPES[s.type] / 2; ta[1] = abs(dx * fz - dz * fx) - halfW(s.type); return ta; }; // metres past the ends and past the sides
  function lawful(d, S) {
    const HYD = (d.pr && d.pr.fire_hydrant || []).map(h => [C(h[0]), C(h[1])]).concat((City.hw || []).filter(h => h[0] === 'hydrant').map(h => [h[1], h[3]])), ZONE = window.Street && Street.zones ? Street.zones(d) : [], DOOR = [], out = new Set();
    for (const s of [...d.shops || [], ...d.cuts || []]) if (s[5] === 'garage') { let x = C(s[0]), z = C(s[1]); const a = sin(s[2]), b = cos(s[2]); for (let q = 0; q < 24 && kerbed(x, z); q++) { x += a * .4; z += b * .4; } DOOR.push([x + a, z + b, (s[12] || 3.7) / 2]); }
    lawful.HYD = HYD; lawful.DOOR = DOOR; const off = lawful.off = beyond;
    for (const s of S) {
      if (!s.fix && !s.load && s.type !== 'cart') s.type = ROW[s.col * 37 % 100];
      const l = TYPES[s.type] / 2, fx = -sin(s.yaw), fz = -cos(s.yaw), tiny = l < 1.5, K = window.Street && Street.kerbAt && Street.kerbAt(s.x, s.z); s.kerb = !!K && K.d < 4;
      if (HYD.some(h => { const q = off(s, h[0], h[1]); return q[0] < 4.7 && q[1] < 3.3; }) || DOOR.some(g => { const q = off(s, g[0], g[1]); return q[0] < g[2] && q[1] < 1.6; }) || onZebra(s.x - fx * l, s.z - fz * l, 1.8) || onZebra(s.x, s.z, 1.8) || onZebra(s.x + fx * l, s.z + fz * l, 1.8)) { out.add(s); continue; }
      if (s.kerb) for (const [x, z, r, c] of ZONE) if (hypot(x - s.x, z - s.z) < r + 1.5) { if (c[0] < 100) continue; if (c[0] < 200) out.add(s); else if (!s.fix) s.sig = 3; }
      if (s.fix || s.type === 'cart') { if (TYPES[s.type] > 6.5 && s.type !== 'foodtruck' && s.col % 3 === 1) s.sig = 3; continue; }
      if (s.kerb && s.col % 10 === 7) { out.add(s); continue; }
    }
    const R = S.filter(s => !out.has(s)), last = []; for (const s of R) if (HUES[s.type] && !s.fix) { let u = (s.col * 61 + abs(floor(s.x * 3 + s.z * 7))) % 100 / 100, k = hue(s.type, u); for (let g = 0; g < 3 && last.some(o => o.type === s.type && o.col === k && hypot(o.x - s.x, o.z - s.z) < 14); g++) k = hue(s.type, u = (u + .37) % 1); s.col = k; last.push(s); if (last.length > 6) last.shift(); } // never the same car twice in a row
    for (const [x, z, yaw, type, col] of DOUBLE) R.push({ x, z, yaw, type, col, fix: 1, sig: 3 });
    return R;
  }

  // Paid places the list of parked cars leaves out (whole streets had none): a car at two in three of them, where it touches no lane, crossing, door or hydrant
  const EXTRA = 110;
  function* metered(d) {
    if (!(window.Street && Street.kerbAt)) return; const M = (d.pr && d.pr.meter || []).filter(m => (m[2] === 0 || m[2] === 2) && inMap(C(m[0]), C(m[1]), -4)), ZONE = Street.zones ? Street.zones(d) : [], roads = Sim.lanes; let n = 0;
    const free = s => { const fx = -sin(s.yaw), fz = -cos(s.yaw), cx = cos(s.yaw), cz = -sin(s.yaw), l = TYPES[s.type] / 2, w = halfW(s.type);
      for (const a of [-l, 0, l]) { const x = s.x + fx * a, z = s.z + fz * a; for (const b of [-w - .08, 0, w]) if (kerbed(x + cx * b, z + cz * b) || byCar(x + cx * b, z + cz * b, .25)) return false; for (const L of roads) if (L.within(x, z, w + (L.rail ? 1.6 : 1.4))) return false; for (const L of Sim.bikes) if (L.within(x, z, w + .5)) return false; if (onZebra(x, z, a === l ? 8 : 2.2)) return false; }
      if (J.some(j => hypot(j.x - s.x, j.z - s.z) < 17) || ZONE.some(q => hypot(q[0] - s.x, q[1] - s.z) < q[2] + 2.5)) return false;
      return !lawful.HYD.some(h => { const q = lawful.off(s, h[0], h[1]); return q[0] < 4.7 && q[1] < 3.3; }) && !lawful.DOOR.some(g => { const q = lawful.off(s, g[0], g[1]); return q[0] < g[2] + .5 && q[1] < 1.8; }); };
    for (let i = 0; i < M.length && n < EXTRA; i++) { if (i % 12 === 0) yield; const k = i * 389 % M.length; /* all over the map, not one street full */ if (k % 3 === 2) continue; const [X0, Z0] = M[k], x = C(X0), z = C(Z0), K = Street.kerbAt(x, z, 0); if (!K || K.d > 3.9) continue; let o = 1; if (kerbed(K.x + K.nx * .7, K.z + K.nz * .7)) o = -1; const nx = K.nx * o, nz = K.nz * o; if (kerbed(K.x + nx * .7, K.z + nz * .7)) continue;
      const type = ROW[k * 37 % 100], m = halfW(type) + .27, s = { x: K.x + nx * m, z: K.z + nz * m, yaw: atan2(-nz, nx), type, col: hue(type, k * 61 % 100 / 100), kerb: true }; let b = 7, h = null; for (const L of roads) { if (L.rail || L.far(s.x, s.z, b)) continue; const [q, a] = L.near(s.x, s.z, 0, L.len, b); if (q < b) { b = q; h = L.at(a, ta)[2]; } } if (h !== null && cos(h - s.yaw) < 0) s.yaw = wrap(s.yaw + PI); if (!free(s)) continue;
      const B = s.box = { x: s.x, z: s.z, fx: -sin(s.yaw), fz: -cos(s.yaw), l: TYPES[type] / 2 + .5, w: halfW(type) + .03 }; for (const c of new Set([-B.l * .6, 0, B.l * .6].map(o => cell(B.x + B.fx * o, B.z + B.fz * o)))) stood.has(c) ? stood.get(c).push(B) : stood.set(c, [B]); block.clear(); Sim.standing.push(s); n++; }
  }

  // the zebra crossings as plain numbers. Is (x, z) nearer than r to one of them?
  let ZEB = new Float64Array(0); const zebras = d => { const L = d.x || []; ZEB = new Float64Array(L.length * 4); L.forEach((q, i) => { for (let k = 0; k < 4; k++) ZEB[i * 4 + k] = C(q[k]); }); };
  function onZebra(x, z, r) { const Q = ZEB; for (let i = 0; i < Q.length; i += 4) { const a = Q[i], b = Q[i + 1], c = Q[i + 2], d = Q[i + 3]; if (x < (a < c ? a : c) - r || x > (a > c ? a : c) + r || z < (b < d ? b : d) - r || z > (b > d ? b : d) + r) continue; if (near2(x, z, a, b, c, d) < r) return true; } return false; }
  // half on the pavement, or across a narrow island
  const astride = s => { const c = cos(s.yaw), n = sin(s.yaw), l = TYPES[s.type] * .3, w = halfW(s.type) - .16, on = (f, r) => +kerbed(s.x - n * f + c * r, s.z - c * f - n * r), k = on(l, w) + on(l, -w) + on(-l, w) + on(-l, -w); return kerbed(s.x, s.z) ? k < 4 : k > 0; };
  // no tyre on or inside a kerb: whoever stands on the road is moved off it by what is missing
  function offKerb(s) {
    const K = window.Street && Street.kerbAt; if (!K || kerbed(s.x, s.z) && !astride(s)) return; const fx = -sin(s.yaw), fz = -cos(s.yaw), l = TYPES[s.type] * .3, w = halfW(s.type) - .16;
    for (let n = 0; n < 5; n++) { let m = .01, mx = 0, mz = 0; for (const a of [l, 0, -l]) for (const b of [w, -w]) { const x = s.x + fx * a - fz * b, z = s.z + fz * a + fx * b, k = K(x, z); if (!k || k.d > 2.2) continue; const u = (x - k.x) * k.nx + (z - k.z) * k.nz, need = .24 + .14 * abs(k.nx * fx + k.nz * fz) - u; if (abs(u) + .12 > k.d && need > m) { m = need; mx = k.nx * need; mz = k.nz * need; } } if (!mx && !mz) return; s.x += mx; s.z += mz; if (s.box) { s.box.x = s.x; s.box.z = s.z; } }
  }
  // a parked car faces the way its side of the street drives, and leaves the last 20 feet before a crossing free
  function heed(s) {
    let b = 6.5, h = 0; for (const L of Sim.lanes) { if (L.rail || L.far(s.x, s.z, b)) continue; const [q, a] = L.near(s.x, s.z, 0, L.len, b); if (q < b) { b = q; h = L.at(a, ta)[2]; } } if (b === 6.5) return; const c = cos(h - s.yaw); if (abs(c) < .8) return; if (c < 0) s.yaw = wrap(s.yaw + PI);
    const fx = -sin(s.yaw), fz = -cos(s.yaw), l = TYPES[s.type] / 2; for (let o = 1; o < 6; o += 2) if (onZebra(s.x + fx * (l + o), s.z + fz * (l + o), 2.6)) { s.out = 1; if (s.box) s.box.l = s.box.w = -9; return; }
  }
  // cars drawn a little far out are moved up to the kerb, so that trucks and bicycles have their width
  function* settle(d) {
    const L = Sim.lanes.map(l => [l, 1.36]).concat(Sim.bikes.map(l => [l, .47])); let n = 0;
    for (const s of Sim.standing) { if (s.fix) continue; if (++n % 40 === 0) yield; if (s.kerb) heed(s); if (s.out) continue; const w = halfW(s.type), fx = -sin(s.yaw), fz = -cos(s.yaw), l = TYPES[s.type] / 2 - .1, gap = (x, z) => { let g = 9, d = 0; for (let i = 0; i < L.length; i++) { const P = L[i][0], m = L[i][1]; if (!P.far(x, z, l + w + m)) for (let o = -l, k = 0; k < 3; o = k++ ? l : 0) { const px = x + fx * o, pz = z + fz * o, [q, at] = P.near(px, pz, 0, P.len, w + m); if (q - w - m < g) { g = q - w - m; P.at(at, ta); d = (ta[0] - x) * -fz + (ta[1] - z) * fx; } } } return [g, d]; };
      let [g, d] = gap(s.x, s.z); if (g >= 0) continue; const a = d > 0 ? -1 : 1, rx = -fz * a, rz = fx * a; let x = s.x, z = s.z; for (let u = 0; u < 12 && g < 0; u++) { const nx = x + rx * .09, nz = z + rz * .09; if ([-l, 0, l].some(o => kerbed(nx + fx * o + rx * (w + .06), nz + fz * o + rz * (w + .06)))) break; x = nx; z = nz; g += .09; } s.x = x; s.z = z; if (s.box) { s.box.x = x; s.box.z = z; } }
  }
  // The first half of the road network: who stands where at the kerb, bicycle lanes, lanes and rails. It needs nothing of the page, so builder.js has it worked out on the
  // other processor, together with the ground that can be reached on foot (City.flood), while the page is busy with the city. Sim.give: [what is sent], Sim.take: puts it in place
  Sim.give = function* (d) { yield* City.flood(); yield* first(d); return { open: City.openMap(), lanes: Sim.lanes, rails: Sim.rails.map(L => Sim.lanes.indexOf(L)), bikes: Sim.bikes, standing: Sim.standing, stood, HYD: lawful.HYD, DOOR: lawful.DOOR }; };
  let given = null; Sim.take = o => { given = o; if (o) City.openMap(o.open); };
  const placed = d => { const path = o => Object.assign(new Path(o.p), o); Sim.lanes = given.lanes.map(path); Sim.rails = given.rails.map(i => Sim.lanes[i]); Sim.bikes = given.bikes.map(path); Sim.standing = given.standing; stood = given.stood; block = new Map(); lawful.HYD = given.HYD; lawful.DOOR = given.DOOR; lawful.off = beyond; };
  function* first(d) {
    play = d.play; J = []; zebras(d);
    stood = new Map(); block = new Map(); Sim.bikes = null; Sim.standing = parking(d); for (const q of Sim.standing) { const s = { x: q.x, z: q.z, fx: -sin(q.yaw), fz: -cos(q.yaw), l: TYPES[q.type] / 2 + (q.fix ? .05 : .5), w: max(.4, halfW(q.type) + .03) }; q.box = s; for (const [a, b] of new Set([-s.l * .6, 0, s.l * .6].map(o => cell(s.x + s.fx * o, s.z + s.fz * o))).entries()) stood.has(a) ? stood.get(a).push(s) : stood.set(a, [s]); } block.clear(); yield; let bk = yield* bikes(); yield; const roads = yield* lanes(d); yield; const rl = rails(d); yield; Sim.rails = rl; Sim.lanes = roads.concat(rl);
    Sim.bikes = []; for (const B of bk) { yield; let a = -1; const n = Math.ceil(B.len / 2), ok = i => { B.at(i / n * B.len, tmp); for (const L of Sim.lanes) if (L.within(tmp[0], tmp[1], L.rail ? 1.9 : 1.7) && !(L.at(L.near(tmp[0], tmp[1])[1], ta), abs(sin(ta[2] - tmp[2])) > .5)) return false; return true; }; for (let i = 0; i <= n + 1; i++) { if (i <= n && ok(i)) { if (a < 0) a = i; } else if (a >= 0) { if ((i - 1 - a) * B.len / n > 30) { const L = B.cut(a / n * B.len, (i - 1) / n * B.len); Object.assign(L, { st: B.st, sg: B.sg, dir: B.dir, ax: B.ax, bike: 1 }); Sim.bikes.push(L); } a = -1; } } } // only where it keeps clear of the traffic lanes
    yield* settle(d); n0 = 0; for (const s of Sim.standing) { if (++n0 % 40 === 0) yield; offKerb(s); if (astride(s) && !s.fix) { s.out = 1; if (s.box) s.box.l = s.box.w = -9; } } { const wide = (v, x, z) => TYPES[v.type] / 2 * abs(sin(v.yaw) * x + cos(v.yaw) * z) + halfW(v.type) * abs(cos(v.yaw) * x - sin(v.yaw) * z), L = Sim.standing.filter(s => !s.out).sort((a, b) => (b.fix || 0) - (a.fix || 0)), kept = new Map(), key = (x, z) => Math.floor(x / 12) + ',' + Math.floor(z / 12); // nobody stands inside another
      for (const s of L) { if (++n0 % 40 === 0) yield; let bad = false; for (let i = -1; i < 2 && !bad; i++) for (let k = -1; k < 2 && !bad; k++) for (const o of kept.get(key(s.x + i * 12, s.z + k * 12)) || []) { const dx = o.x - s.x, dz = o.z - s.z; if ([[sin(s.yaw), cos(s.yaw)], [cos(s.yaw), -sin(s.yaw)], [sin(o.yaw), cos(o.yaw)], [cos(o.yaw), -sin(o.yaw)]].every(([x, z]) => abs(dx * x + dz * z) < wide(s, x, z) + wide(o, x, z) + .12)) { bad = true; break; } } if (bad) { s.out = 1; if (s.box) s.box.l = s.box.w = -9; } else { const q = key(s.x, s.z); kept.has(q) ? kept.get(q).push(s) : kept.set(q, [s]); } } }
    Sim.standing = Sim.standing.filter(s => !s.out);
    // keep road lanes clear of tracks that run alongside
    for (const L of roads) { yield; let moved = false; const P = [], O = [], n = Math.ceil(L.len / 3); for (let i = 0; i <= n; i++) { L.at(i / n * L.len, tmp); let o = 0; for (const R of rl) { if (R.far(tmp[0], tmp[1], 2.75)) continue; const [q, s] = R.near(tmp[0], tmp[1], 0, R.len, 2.75); if (q > 2.75) continue; R.at(s, ta); const h = abs(sin(ta[2] - tmp[2])); if (h > .3) continue; const side = sign((tmp[0] - ta[0]) * cos(tmp[2]) - (tmp[1] - ta[1]) * sin(tmp[2])) || 1; o = side * (2.75 - q); moved = true; } P.push(tmp.slice()); O.push(o); }
      if (moved) { const q = P.map((p, i) => { let o = 0, w = 0; for (let k = -4; k <= 4; k++) { const v = O[clamp(i + k, 0, n)]; if (abs(v) > abs(o)) o = v; w++; } return [p[0] + cos(p[2]) * o, p[1] - sin(p[2]) * o, p[2], o]; }), s = q.map((p, i) => { const a = q[max(0, i - 2)], b = q[min(n, i + 2)], o = (a[3] + p[3] * 2 + b[3]) / 4; return [P[i][0] + cos(p[2]) * o, P[i][1] - sin(p[2]) * o]; }); const N = new Path(s); L.p = N.p; L.s = N.s; L.len = N.len; } }
  }
  function* network(d) {
    if (given) { play = d.play; J = []; zebras(d); placed(d); yield; } else yield* first(d); const rl = Sim.rails, roads = Sim.lanes.filter(L => !L.rail);
    const X = (d.x || []).map(x => [C(x[0]), C(x[1]), C(x[2]), C(x[3])]);
    const crossings = (P, a, b, g) => { const o = []; for (const x of X) { if (abs(x[0] - g.x) + abs(x[1] - g.z) > 110) continue; for (let i = 0; i + 1 < P.p.length; i++) { if (P.s[i + 1] < a || P.s[i] > b) continue; const p = P.p[i], q = P.p[i + 1], ex = q[0] - p[0], ez = q[1] - p[1], fx = x[2] - x[0], fz = x[3] - x[1], D = ex * fz - ez * fx; if (abs(D) < 1e-6) continue; const t = ((x[0] - p[0]) * fz - (x[1] - p[1]) * fx) / D, u = ((x[0] - p[0]) * ez - (x[1] - p[1]) * ex) / D; if (t >= 0 && t <= 1 && u >= -.04 && u <= 1.04) { const s = P.s[i] + t * (P.s[i + 1] - P.s[i]); if (s >= a && s <= b) o.push(s); } } } return o.sort((p, q) => p - q); };
    // where each lane passes each signal
    const ALL = Sim.lanes.concat(Sim.bikes), cuts = new Map(ALL.map(L => [L, []]));
    for (const [i, s] of City.signals.entries()) {
      yield;
      const j = { i, s, x: s.x, z: s.z, act: [], mv: [], ins: [], outs: [] }; J.push(j);
      for (const L of ALL) { if (L.far(s.x, s.z, 52)) continue; let [q, at] = L.near(s.x, s.z, 0, L.len, 52); const e0 = L.at(0).slice(), e1 = L.at(L.len).slice(), end = inMap(e1[0], e1[1], 5) && hypot(e1[0] - s.x, e1[1] - s.z) < 52, start = inMap(e0[0], e0[1], 5) && hypot(e0[0] - s.x, e0[1] - s.z) < 52; if (q > (end || start ? 52 : 26)) continue; if (s.t === 2 && L.ax === 'z') continue;
        const X0 = crossings(L, at - 36, at + .5, s), X1 = crossings(L, at - .5, at + 36, s), stop = X0.length ? X0[0] - 2.9 : at - 14, exit = X1.length ? X1[X1.length - 1] + 2.2 : at + 13; cuts.get(L).push({ j, stop: max(1, stop), exit: min(L.len - 1, exit), end: end && L.len - at < 45, start: start && at < 45 }); }
    }
    // links between them
    const road = (L, a, b) => { const k = { L, a, b, len: b - a, cars: [], lim: L.rail ? (L.st === 'T' ? 8.9 : 11.2) : LIMIT[L.st] || POSTED, rail: L.rail, bike: L.bike, st: L.st, mv: [], j: null, at: (s, o) => L.at(a + s, o) }; { const B = k.box = [1e9, -1e9, 1e9, -1e9]; for (let s = a; ; s = min(b, s + 8)) { L.at(s, tmp); B[0] = min(B[0], tmp[0] - 5); B[1] = max(B[1], tmp[0] + 5); B[2] = min(B[2], tmp[1] - 5); B[3] = max(B[3], tmp[1] + 5); if (s >= b) break; } } Sim.links.push(k); return k; }; Sim.links = [];
    for (const L of ALL) {
      const c = cuts.get(L).sort((a, b) => a.stop - b.stop), keep = []; for (const k of c) { const p = keep[keep.length - 1]; if (p && k.stop < p.exit + 9) { p.exit = max(p.exit, k.exit); p.end = p.end || k.end; continue; } keep.push(k); } if (!keep.length) continue;
      L.at(0, tmp); let a = 0, prev = null, last = null; const late = inMap(tmp[0], tmp[1], 5); for (const k of keep) { if (k.stop > a + 3 && !(late && !prev)) { const r = road(L, a, k.stop); r.j = k.j; if (prev) prev.out = r; last = r; k.in = r; k.j.ins.push(k); k.L = L; } prev = k; a = k.exit; k.L = L; L.at(L.len, tmp); if (k.end || (inMap(tmp[0], tmp[1], 5) && k === keep[keep.length - 1]) || L.len - k.exit < 12) { a = -1; break; } }
      L.at(L.len, tmp); const loose = inMap(tmp[0], tmp[1], 5); // a lane that stops mid-block is not driven beyond the last junction
      if (a >= 0 && L.len - a > 12 && !loose) { const r = road(L, a, L.len); if (prev) prev.out = r; last = r; } for (const k of keep) if (k.out) k.j.outs.push(k); L.keep = keep;
    }
    for (const j of J) { yield; // phases: grid streets by heading, elsewhere by whether the street runs through
      for (const k of j.ins) { k.L.at(k.stop, tmp); k.h = tmp[2]; k.px = tmp[0]; k.pz = tmp[1]; } for (const k of j.outs) { k.L.at(k.exit, tmp); k.oh = tmp[2]; k.ox = tmp[0]; k.oz = tmp[1]; }
      for (const k of j.ins) k.ax = j.s.t === 3 ? (k.L.rail || k.out || j.ins.some(o => o.out && o.L.st === k.L.st && o.L.sg === k.L.sg) ? 'x' : 'z') : abs(sin(k.h)) > .7 ? 'x' : 'z';
      for (const k of j.ins) { if (k.out) move(j, k, k, 'S'); }
      for (const k of j.ins) { if (k.L.rail || j.s.t === 2) continue; const same = j.ins.filter(o => o.L.st === k.L.st && o.L.sg === k.L.sg && !o.L.rail && !o.L.bike === !k.L.bike), off = o => (o.px - k.px) * cos(k.h) - (o.pz - k.pz) * sin(k.h), rightmost = same.every(o => off(o) < .5), leftmost = same.every(o => off(o) > -.5); // + is to the right
        let got = false; for (const pass of [0, 1]) { if (pass && (got || k.out)) break; for (const side of ['R', 'L']) { if (!pass && !(side === 'R' ? rightmost : leftmost)) continue; if (side === 'L' && k.L.st === 'King') continue; const T = j.outs.filter(o => { if (o.L.rail || !o.L.bike !== !k.L.bike || o.L.st === k.L.st) return false; const t = wrap(o.oh - k.h); return side === 'R' ? t < -.7 && t > -2.4 : t > .7 && t < 2.4; }); // near lane first
          T.sort((a, b) => (side === 'R' ? -1 : 1) * ((a.ox - b.ox) * cos(k.oh ?? a.oh) * 0 + (hypot(a.ox - k.px, a.oz - k.pz) - hypot(b.ox - k.px, b.oz - k.pz)) * -1)); for (const o of T) if (move(j, k, o, side)) { got = true; break; } } } }
      j.mv.forEach((m, i) => m.i = i); for (const m of j.mv) { m.pts = []; for (let s = 0; s <= m.len + .01; s += .75) m.pts.push(m.at(s).slice(0, 2)); }
      for (const m of j.mv) { m.clr = j.mv.map(n => { if (m === n) return -1; const w = m.bike && n.bike ? 1.15 : m.bike || n.bike ? 1.66 : 1.05 + (m.rail || n.rail ? 1.65 : 1.55); let c = -1; const sib = m.from === n.from; for (let i = 0; i < m.pts.length; i++) { let hit = false; for (let u = 0; u < n.pts.length;) { const q = hypot(n.pts[u][0] - m.pts[i][0], n.pts[u][1] - m.pts[i][1]) - w; if (q < 0) { hit = true; break; } u += max(1, floor(q / .75)); } if (hit) c = i * .75 + .75; else if (sib && !m.meet && c >= 0) break; } if (m.to === n.to) c = 1e3; return c; }); }
    }
    for (const j of J) for (const m of j.mv) if (m.turn === 'R') m.nor = d.signs.some(q => d.sgn[q[0]] === 'nor_red' && hypot(C(q[1]) - j.x, C(q[2]) - j.z) < 27 && abs(wrap(q[3] - m.from.L.at(m.from.b, ta)[2])) < .7); // NO TURN ON RED
    yield* metered(d);
    yield; for (const L of roads) L.right = !roads.some(o => o !== L && o.st === L.st && o.sg === L.sg && (o.at(o.len / 2, ta), L.at(L.near(ta[0], ta[1])[1], tmp), (ta[0] - tmp[0]) * cos(tmp[2]) - (ta[1] - tmp[1]) * sin(tmp[2]) > 1));
    for (let again = true; again;) { again = false; for (const k of Sim.links) if (k.bike && k.j && !k.mv.length) { again = true; Sim.links.splice(Sim.links.indexOf(k), 1); for (const j of J) for (const m of j.mv) if (m.to === k) m.from.mv = m.from.mv.filter(q => q !== m); break; } } // a bike lane that leads nowhere is not ridden
    for (const k of Sim.links) k.thru = !k.bike && !k.rail && !Sim.standing.some(q => k.L.within(q.x, q.z, halfW(q.type) + 1.33, k.a, k.b)); for (let again = true; again;) { again = false; for (const k of Sim.links) if (k.thru && k.j) { const S = k.mv.find(m => m.turn === 'S'); if (!S || !S.to.thru) { k.thru = false; again = true; } } } // from here a long vehicle can leave the map without turning a corner
    Sim.links = Sim.links.filter(k => k.len > 3); // speeds allowed by bends, and stations
    yield; for (const k of Sim.links) { const n = Math.ceil(k.len / 4); k.cap = []; for (let i = 0; i <= n; i++) { const s = i / n * k.len; k.at(s - 6, ta); k.at(s + 6, tb); const c = abs(wrap(tb[2] - ta[2])) / 12; k.cap.push(min(k.lim, Math.sqrt((k.rail ? 1.1 : 1.8) / max(c, 1e-3)))); } for (let i = n - 1; i >= 0; i--) k.cap[i] = min(k.cap[i], Math.sqrt(k.cap[i + 1] ** 2 + 2 * 1.4 * k.len / n)); k.entry = !Sim.links.concat(...J.map(j => j.mv)).some(m => m.to === k); }
    for (const h of City.hw || []) if (h[0] === 'stop') for (const k of Sim.links) { if (k.rail || k.bike || !k.thru || !k.L.right || k.st !== '3rd') continue; const [q, s] = k.L.near(h[1], h[3], k.a, k.b); if (q < 7 && s - k.a > 14 && k.b - s > 4) (k.halt = k.halt || []).push(s - k.a - 5); } // the pole stands by the front door
    yield; for (const L of rl) { L.stn = []; for (const p of d.plat || []) { if (p[2] < 50) continue; let x = 0, z = 0; const n = p[0].length / 2; for (let i = 0; i < n; i++) { x += C(p[0][i * 2]) / n; z += C(p[0][i * 2 + 1]) / n; } const [q, s] = L.near(x, z); if (q > 6.5) continue; const o = L.stn.find(o => abs(o.s - s) < 45); if (o) { o.a.push(s); o.s = o.a.reduce((a, b) => a + b) / o.a.length; } else L.stn.push({ s, a: [s] }); } }
  }
  // Places where a driverless car can pull in for a rider: a clear stretch of kerb on the right of the outer lane. off: how far the car moves over
  const ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t)), IN = 15, OUT = 14, shiftAt = (p, s) => p.off * ease(s < p.s ? 1 - (p.s - s - 2) / IN : 1 - (s - p.s - 2) / OUT);
  function* bays(d) { const o = [0, 0, 0];
    for (const k of Sim.links) { k.bays = []; if (k.rail || k.bike || k.len < 75) continue; yield; for (let s = 50; s < k.len - 26; s += 2.5) { if (k.bays.length && s - k.bays[k.bays.length - 1].s < 12) continue; k.at(s, o); const cx = cos(o[2]), cz = -sin(o[2]), x = o[0], z = o[1]; let u = .8; while (u < 6 && !kerbed(x + cx * u, z + cz * u)) u += .1; if (u > 5.9) continue; const p = { s, off: max(0, u - .97 - .32) }, n = [x + cx * p.off, z + cz * p.off]; if (onZebra(n[0], n[1], 8) || J.some(j => hypot(j.x - x, j.z - z) < 20)) continue;
      let ok = true; for (let t = -IN - 4; ok && t <= OUT + 5; t += 1.2) { k.at(clamp(s + t, 0, k.len), o); const f = shiftAt(p, s + t), a = o[0] + cos(o[2]) * f, b = o[1] - sin(o[2]) * f; if (byCar(a, b, 1.14) || kerbed(a + cos(o[2]) * 1.1, b - sin(o[2]) * 1.1)) { ok = false; break; } if (f > .3) { for (const L of Sim.lanes) if (L !== k.L && L.within(a, b, L.rail ? 2.5 : 2.2)) { ok = false; break; } for (const L of Sim.bikes) if (L.within(a, b, 1.5)) { ok = false; break; } } } if (ok) k.bays.push(p); } }
  }
  function move(j, k, o, turn) { // a way through junction j from lane end k to lane start o
    let P, lim = min(LIMIT[k.L.st] || POSTED, LIMIT[o.L.st] || POSTED); const from = k.in, to = o.out; if (!from || !to) return null;
    if (turn === 'S') { P = k.L.cut(k.stop, k.exit); lim = from.lim; }
    else {
      const ax = -sin(k.h), az = -cos(k.h), bx = -sin(o.oh), bz = -cos(o.oh), D = ax * bz - az * bx; if (abs(D) < .3) return null; const dx = o.ox - k.px, dz = o.oz - k.pz, t = (dx * bz - dz * bx) / D, u = (dx * az - dz * ax) / D; // meet at A + a t = B + b u
      if (t < 2.5 || u > -2.5) return null; const th = abs(wrap(o.oh - k.h)), tan = Math.tan(th / 2); let R = min(min(t, -u) / tan - .01, turn === 'R' ? 10 : 14), ok = false;
      for (; R > (k.L.bike ? 2.4 : 4.6) && !ok; R -= 1.2) { const T = R * tan, X = [k.px + ax * t, k.pz + az * t], p = [[k.px, k.pz], [X[0] - ax * T, X[1] - az * T]], sg = turn === 'R' ? -1 : 1, cx = p[1][0] - cos(k.h) * R * sg, cz = p[1][1] + sin(k.h) * R * sg; for (let i = 1; i < 10; i++) { const a = k.h + sg * th * i / 10; p.push([cx + cos(a) * R * sg, cz - sin(a) * R * sg]); } p.push([X[0] + bx * T, X[1] + bz * T], [o.ox, o.oz]); P = new Path(p); ok = true; for (let s = 0; s < P.len; s += 1.5) { P.at(s, tmp); if (!clearRoad(tmp[0], tmp[1], tmp[2], k.L.bike ? .45 : 1.05)) { ok = false; break; } } lim = Math.sqrt(2.2 * R); }
      if (!ok) return null;
    }
    const m = { j, from, to, turn, P, len: P.len, lim, cars: [], rail: k.L.rail, bike: k.L.bike, ax: k.ax, meet: false, st: k.L.st, at: (s, q) => P.at(s, q), cap: null }; { const n = Math.ceil(m.len / 4); if (turn === 'S') { m.cap = []; for (let i = 0; i <= n; i++) { const s = i / n * m.len; P.at(clamp(s - 6, 0, m.len), ta); P.at(clamp(s + 6, 0, m.len), tb); m.cap.push(min(lim, Math.sqrt((m.rail ? 1.1 : 1.8) / max(abs(wrap(tb[2] - ta[2])) / 12, 1e-3)))); } } else m.cap = Array(n + 1).fill(lim); }
    j.mv.push(m); from.mv.push(m); return m;
  }

  // ---------- vehicles
  Sim.init = (d, traffic, crowd) => { for (const _ of Sim.steps(d, traffic, crowd)); };
  Sim.steps = function* (d, traffic, crowd) { // the same in small steps, so the page can breathe while loading
    Sim.t = 0; Sim.d = d; Sim.cars = []; if (typeof Builder !== 'undefined' && Builder.late) { let got = Builder.late(); if (got && got.then) yield got.then(v => { got = v; }); Sim.take(got); } yield* network(d); yield; Sim.J = J; const R = Sim.links.filter(k => !k.rail && !k.bike && k.len > 30), tot = R.reduce((a, k) => a + k.len, 0);
    for (let i = 0; i < traffic; i++) { let u = ((i * .6180339) % 1) * tot, k = R[0]; for (const r of R) { k = r; if ((u -= r.len) < 0) break; } const c = make((n => i % 13 === 4 ? 'bus' : i % 11 === 2 ? 'robotaxi' : i % 12 === 6 ? 'robovan' : i % 23 === 9 ? 'shuttle' : Sim.pick(n))(floor(rnd() * 100))); let ok = false; for (let t = 0; t < 40 && !ok; t++) { const l = c.type === 'bus' ? busLink() || k : t < 4 ? k : R[floor(rnd() * R.length)]; ok = put(c, l, 8 + rnd() * max(0, l.len - 20)); } if (!ok) hide(c); }
    wanted = Math.round(traffic * .15); { const B = Sim.links.filter(k => k.bike && k.len > 24); if (B.length) for (let i = 0; i < Math.round(traffic * .34); i++) { const c = make(pickRider()); c.bike = 1; c.top = top(c); let ok = false; for (let t = 0; t < 30 && !ok; t++) { const k = B[floor(rnd() * B.length)]; ok = put(c, k, 4 + rnd() * max(0, k.len - 14)); } if (!ok) hide(c); } }
    for (const L of Sim.rails) { const K = Sim.links.filter(k => k.L === L), n = L.len > 900 ? 2 : 1; for (let i = 0; i < n; i++) { const c = make('lrv'), k = K.reduce((a, b) => { const v = q => abs(q.a + q.len / 2 - L.len * (i + (L.dir > 0 ? .32 : .55)) / n) - (q.len > 60 ? 200 : 0); return v(b) < v(a) ? b : a; }); c.home = L; put(c, k, min(k.len - 12, k.len / 2)); } }
    for (const s of Sim.standing) [s.y, s.pitch, s.roll] = City.rest(s.x, s.z, s.yaw, TYPES[s.type], halfW(s.type), kerbed(s.x, s.z) ? City.ground : road); // how what is parked stands: on its own four wheels
    yield; yield* crowdInit(d, crowd); yield* bays(d);
  };
  const busLink = () => { const B = Sim.links.filter(k => !k.rail && k.st === '3rd' && k.len > 60 && k.mv.some(m => m.turn === 'S') && k.L.right); return B[floor(rnd() * B.length)]; };
  const top = c => ({ cyclist: 5.4, ebike_r: 6.4, scooter_r: 5.6, scooter_h: 5.4, cargobike: 4.6 }[c.type] || 20) * (.88 + rnd() * .22); // riders keep to a riding pace, m/s
  const make = type => { const c = { L: null, link: null, s: 0, v: 0, a: 0, type, len: TYPES[type], col: hue(type, rnd()), f: .93 + rnd() * .1, x: 1e5, z: 1e5, y: 0, yaw: 0, pitch: 0, wait: 0, dwell: 0, mv: null, go: false, trail: [], held: 0, stn: null, no: false, n: 0, home: null, tr: null, bike: 0, top: 20, roll: 0, pax: 0, sig: 0, door: 0, steer: 0, pick: null, born: 1, rest: 0, shy: 0, hold: 0, red: false, vx: 0, vz: 0, live: 0, off: 0, yo: 0, want: 0, lv: 0, ps: 0, lw: 0, sr: 0, srv: 0, sp: 0, spv: 0, bad: 0, badT: 0, haz: 0, stay: 0, hurt: 0, brk: 0, see: 0, rt: 0, told: 0, scare: 0, blind: 0, bide: 0, rev: 0, jam: 0, hush: 0, flash: 0, pass: null }; Sim.cars.push(c); return c; };
  const hide = c => { leave(c); c.link = null; c.x = c.z = 1e5; c.v = 0; };
  const leave = c => { if (c.link) { const a = c.link.cars, i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } if (c.mv) drop(c); };
  const drop = (c, m = c.mv) => { const a = m && m.j.act, i = a ? a.findIndex(q => q.c === c && q.m === m) : -1; if (i >= 0) a.splice(i, 1); };
  function route(c) { const k = c.link, M = k.mv; c.mv = null; c.go = c.red = false; c.held = 0; c.shy = 7; if (AUTO[c.type] && !c.pick && c.rest < 0 && k.bays && rnd() < .85 && !k.cars.some(o => o.pick)) { const L = k.bays.filter(b => b.s > c.s + 48); if (L.length) { const b = L[floor(rnd() * L.length)]; c.pick = { k, s: b.s, off: b.off, t: -1, end: 9 + rnd() * 5, step: 0, w: 0, plan: 0, q: null, out: 0, in: 0, sx: 0, sz: 0, dx: 0, dz: 0, yaw: 0 }; } } if (!M.length) return; const S = M.find(m => m.turn === 'S'); if (S && (LONG[c.type] || c.type === 'lrv' || M.length === 1 || rnd() < .66)) { c.mv = S; return; } const T = M.filter(m => m !== S); c.mv = T[floor(rnd() * T.length)] || S; }
  function put(c, k, s) { // place a vehicle on a road link if there is a proper gap
    if (!k.bike !== !c.bike || (LONG[c.type] && !k.thru)) return false; if (s < c.len / 2 && !k.entry) return false; for (const o of k.cars) if (abs(o.s - s) < (o.len + c.len) / 2 + (o.s < s ? 9 + o.v * 1.6 : 14)) return false; for (const m of J.flatMap(j => j.act)) if (m.m.to === k && s < 30 + c.len) return false; if (k.len - s < c.len / 2 + 6) return false;
    leave(c); c.link = k; c.L = k.L; c.s = s; c.v = k.cap[floor(s / k.len * (k.cap.length - 1))] * .7; if (k.len - s < 40) c.v = min(c.v, 4); c.a = 0; c.trail = [null, null]; c.n = (c.n || 0) + 1; c.stn = null; c.dwell = 0; c.wait = 0; c.pick = null; c.sig = c.door = c.steer = c.hold = 0; calm(c); c.rest = rnd() * 16; c.shy = 7; c.pax = AUTO[c.type] ? [0, 1, 1, 2, 3, 0][floor(rnd() * 6)] : 0; k.cars.push(c); k.cars.sort((a, b) => b.s - a.s); route(c); pose(c); return true;
  }
  // a point s metres along the vehicle's own way, which may lie on the link behind or ahead
  function along(c, s, o) { let k = c.link; if (s < 0) { for (const q of c.trail) { if (!q) break; s += q.len; k = q; if (s >= 0) break; } } else for (let g = 0; s > k.len && g < 3; g++) { const n = k.to || (k === c.link || g ? c.mv && k.mv && c.mv.from === k ? c.mv : null : null); if (!n) break; s -= k.len; k = n; } return k.at(s, o); }
  const aside = (c, s, o) => { const f = shiftAt(c.pick, s); o[0] += cos(o[2]) * f; o[1] -= sin(o[2]) * f; };
  function pose(c) { const w = c.len * (c.type === 'lrv' ? .33 : .30); along(c, c.s + w, ta); along(c, c.s - w, tb); if (c.pick) { aside(c, c.s + w, ta); aside(c, c.s - w, tb); } const dx = ta[0] - tb[0], dz = ta[1] - tb[1]; c.x = (ta[0] + tb[0]) / 2; c.z = (ta[1] + tb[1]) / 2; c.yaw = atan2(-dx, -dz); if (c.live && (c.off || c.yo)) { c.x += cos(c.yaw) * c.off; c.z -= sin(c.yaw) * c.off; c.yaw -= c.yo; ta[0] = c.x - sin(c.yaw) * w; ta[1] = c.z - cos(c.yaw) * w; tb[0] = c.x + sin(c.yaw) * w; tb[1] = c.z + cos(c.yaw) * w; } if (LEAN[c.type] || c.type === 'lrv') { const a = road(ta[0], ta[1]), b = road(tb[0], tb[1]); c.y = (a + b) / 2; c.pitch = atan2(a - b, hypot(dx, dz) || 1); } else { City.rest(c.x, c.z, c.yaw, c.len, halfW(c.type), road, stand); c.y = stand[0]; c.pitch = stand[1]; c.roll = stand[2]; if (c.live) { c.roll += c.sr; c.pitch += c.sp; } } }
  const stand = [0, 0, 0], road = (x, z) => window.Ground && Ground.height ? Ground.height(x, z) : City.h(x, z); // the road as it is drawn

  const AUTO = Sim.AUTO = { robotaxi: 1, robovan: 1, shuttle: 1 }; // driverless: they hold the limit, never beat a yellow they could stop for
  const firm = c => AUTO[c.type] ? 1.7 : c.type === 'lrv' ? 1.8 : LONG[c.type] ? 2 : 2.7; // braking a driver accepts for a yellow light
  // Right turn on red, as the law here allows after a full stop: where no sign forbids it, when nobody comes from the left and the player is not near
  function onRed(c, m, j) {
    if (m.turn !== 'R' || m.nor || m.bike || LONG[c.type] || c.v > .3 || c.held < 1.6 || Sim.walkLeft(j.s, m.ax) > 0) return false;
    if (me.v > .5 && hypot(me.x - j.x, me.z - j.z) < 16 + me.v * 5) return false;
    for (const n of j.mv) { if (n.from === m.from || n.clr[m.i] < 0) continue; for (const o of n.from.cars) if (o.mv === n && n.from.len - o.s < o.v * 6 + 16 && (o.v > .3 || o.go)) return false; }
    return c.red = true;
  }
  function mayGo(c, m, g) { // the light, the others in the junction, and room on the far side
    const j = m.j, l = Sim.light(j.s, m.ax); if (l === 'g') c.no = false; if (l === 'r' && !onRed(c, m, j)) return false; if (l !== 'r' && c.no) return false; if (l === 'y' && c.v * c.v / (2 * max(g, .1)) < firm(c)) return false;
    for (const q of j.act) { if (q.m === m || q.m.from === m.from) continue; const e = q.m.clr[m.i]; if (e < 0) continue; const rear = q.c.link === q.m ? q.c.s - q.c.len / 2 : q.c.link === q.m.to ? q.m.len + q.c.s - q.c.len / 2 : -99; if (rear < e && !(q.c.link === q.m.to && rear > q.m.len)) return false; }
    if (m.turn !== 'S' && !m.solo) for (const n of j.mv) { if (n.turn !== 'S' || n.from === m.from || n.clr[m.i] < 0 || n.ax !== m.ax) continue; const o = n.from.cars[0]; if (o && o.mv === n && !o.go && n.from.len - o.s < o.v * 4 + 14 && o.v > .3) return false; } // let oncoming traffic by before turning across it
    let room = 0; for (const q of j.act) if (q.c !== c && q.m.to === m.to && q.c.link !== m.to) room += q.c.len + 3; const b = m.to.cars[m.to.cars.length - 1]; if (b && b.s - b.len / 2 + b.v * b.v / 5 < room + c.len + 2.5) return false;
    if (m.xw) for (const w of m.xw) if (w.X.busy(w, 1e9)) return false;
    return true;
  }
  let recycle = 0;
  // out of sight: beyond the range in which vehicles are drawn, behind the camera, or behind buildings
  const masked = (x, z, rad, top) => !!(City.seen && City.seen.hidden && City.seen.hidden(x, z, rad, City.h(x, z) + top)), unseen = (x, z, P) => { const r = hypot(x - P.x, z - P.z); return r > 272 || r > NEAR && !shown(x, z, P, 9, 4); };
  // in the picture as it is now, wherever the camera looks. Whoever and whatever is, or stands nearer than NEAR, is never taken away or put there: a drift or a turn shows all that lies behind
  const NEAR = 45, shown = (x, z, P, rad = 1.5, top = 2.2) => { const S = City.seen; if (S && S.solid) return S.inView(x, City.h(x, z) + 1, z, rad) && !masked(x, z, rad, top); const a = -sin(P.yaw) * (x - P.x) - cos(P.yaw) * (z - P.z), b = abs((x - P.x) * cos(P.yaw) - (z - P.z) * sin(P.yaw)); return a > -8 && b < 8 + a; };
  function reenter(c, P) { // bring a vehicle back in where the player cannot see it arrive
    const K = Sim.links; for (let t = 0; t < 6; t++) { let k, s; if (c.type === 'lrv') { k = K.find(k => k.L === c.home && k.entry); s = 2; if (t) return; } else { k = c.type === 'bus' ? busLink() : K[floor(rnd() * K.length)]; if (c.bike) for (let g = 0; g < 40 && !k.bike; g++) k = K[floor(rnd() * K.length)]; if (!k || k.rail || !k.bike !== !c.bike || k.len < 26) continue; s = k.entry && rnd() < .5 ? 3 : 10 + rnd() * (k.len - 30); } if (s < 0) continue; k.at(s, tmp); if (!unseen(tmp[0], tmp[1], P) || (c.type !== 'lrv' && hypot(tmp[0] - P.x, tmp[1] - P.z) > 330 && t < 5)) continue; if (c.type !== 'bus' && c.type !== 'lrv') { c.type = c.bike ? pickRider() : Sim.pick(floor(rnd() * 100)); if (c.bike) c.top = top(c); c.roll = 0; c.len = TYPES[c.type]; c.col = hue(c.type, rnd()); } if (put(c, k, s)) return; }
  }

  // The street one drives along is never left empty: when few vehicles are on it ahead, one that nobody can see is brought in there, far off, where it dissolves into view a few dots wide
  const AHEAD = [140, 235]; let wanted = 5;
  function company(P, now) { // now: nothing has been shown yet
    let n = 0, c = null, far = 0; const fx = -sin(P.yaw), fz = -cos(P.yaw); for (const q of Sim.cars) { if (q.bike || q.type === 'lrv' || q.type === 'bus') continue; const dx = q.x - P.x, dz = q.z - P.z, a = dx * fx + dz * fz; if (q.link && a > 8 && a < AHEAD[1] && abs(dx * fz - dz * fx) < 14 + a * .06) { n++; continue; } const r = q.link ? hypot(dx, dz) : 1e4; if (r > far && r > 70 && !(q.pick && q.pick.t > 0) && (!q.link || unseen(q.x, q.z, P) && q.link.L && !(q.mv && q.mv.j.act.some(o => o.c === q)))) { far = r; c = q; } } if (n >= wanted || !c) return;
    for (let t = 0; t < 3; t++) { const d = now ? 26 + rnd() * 150 : AHEAD[0] + rnd() * (AHEAD[1] - AHEAD[0]), u = (rnd() - .5) * 22, x = P.x + fx * d + fz * u, z = P.z + fz * d - fx * u; let b = 4, k = null, s = 0; for (const q of Sim.links) { if (q.rail || q.bike || q.len < 26) continue; const B = q.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const [e, at] = q.L.near(x, z, q.a, q.b); if (e < b) { b = e; k = q; s = at - q.a; } } if (!k || s < 9 || k.len - s < 12) continue;
      const type = c.type, len = c.len; c.type = Sim.pick(floor(rnd() * 100)); c.len = TYPES[c.type]; if (put(c, k, s)) { c.col = hue(c.type, rnd()); c.roll = 0; c.born = !now && shown(c.x, c.z, P, 3, 3) ? .01 : 1; return; } c.type = type; c.len = len; }
  }

  const A = { gap: .5, lead: .5, hard: .5, who: null }, take = (g, v, who = null) => { if (g < A.gap) { A.gap = g; A.lead = v; A.who = who; } if ((who !== you || you.still > .2) && g < A.hard) A.hard = g; }; // the nearest thing ahead of the vehicle being stepped, and its speed. hard: without the player's car while it moves
  let lampSet = null, lampList = [];
  Sim.step = function (dt, P) { // P: the player {x, z, yaw, speed}
    Sim.t += dt; me.x = P.x; me.z = P.z; me.v = abs(P.speed || 0); const pfx = -sin(P.yaw), pfz = -cos(P.yaw), pvx = pfx * (P.speed || 0), pvz = pfz * (P.speed || 0);
    if ((recycle -= dt) < 0) { recycle = .3; company(P); const c = Sim.cars[floor(rnd() * Sim.cars.length)]; if (!c.link) reenter(c, P); else if (c.type !== 'lrv' && hypot(c.x - P.x, c.z - P.z) > 340 && !c.link.j?.act.some(q => q.c === c) && c.link.L) { hide(c); reenter(c, P); } for (const c of Sim.cars) if (!c.link) { reenter(c, P); break; } }
    for (const j of J) for (let i = j.act.length - 1; i >= 0; i--) { const { c, m } = j.act[i]; if (c.link === m.to ? c.s > c.len / 2 : c.link !== m && c.link !== m.from) j.act.splice(i, 1); } // out of the junction
    player2(dt, P); Sim.save = 0; if (tryT > 0) tryT -= dt; ODD.length = 0; for (const c of Sim.cars) if (c.live && c.link && (c.bad || c.pass || abs(c.off) > .35)) ODD.push(c);
    for (const c of Sim.cars) if (c.link) vehicle(c, c.link, dt, P, pfx, pfz, pvx, pvz); if (CABS.length) cabs(); horn(dt); rocks(dt);
    if (lampSet !== City.lamps) { lampSet = City.lamps; lampList = Object.keys(lampSet).map(k => ({ k, e: lampSet[k], s: { ph: +k[0] }, a: k[1], car: 'ryg'.includes(k[2]) })); }
    for (const { k, e, s, a, car } of lampList) { const l = Sim.light(s, a), left = (a === 'x' ? GX : GZ) - clock(s, a); e.enabled = car ? l === k[2] : (window.Street && Street.pedLamp ? Street.pedLamp(k, left > 0 ? 'g' : l, left, Sim.t) : false); }
  };
  // One vehicle per call, in short functions, which a phone's browser keeps compiled.
  function vehicle(c, k, dt, P, pfx, pfz, pvx, pvz) {
    A.gap = A.hard = 999; A.lead = 0; A.who = null; const au = AUTO[c.type], onRoad = k.L !== undefined, half = c.len / 2, i = k.cars.indexOf(c), m = onRoad ? c.mv : k, base = onRoad ? k.len - c.s : -c.s; // base: distance from the vehicle's middle to the start of m
    ahead(c, k, m, onRoad, base, i);
    let vmax = k.cap[min(k.cap.length - 1, floor(c.s / k.len * (k.cap.length - 1) + .5))] * (AUTO[c.type] ? .99 : c.f); vmax = min(vmax, c.top); const bc = c.type === 'lrv' ? 1.1 : LONG[c.type] || au ? 1.5 : 2;
    if (onRoad && m) { const g = k.len - c.s - half; vmax = min(vmax, Math.sqrt(m.lim * m.lim + 2 * 1.5 * max(0, g))); signal(c, k, m, g, bc, i, dt); if (au && !c.go) vmax = min(vmax, .4 + Math.sqrt(3 * max(0, g - 1.5))); }
    else if (!onRoad) { const n = k.to; vmax = min(vmax, Math.sqrt(n.lim * n.lim + 2 * 1.5 * (k.len - c.s))); }
    // people in a crosswalk on the way
    if (k.xw) for (const w of k.xw) { const g = w.s - c.s - half - 1.9; if (g > -1.2 && g < 40 && (au ? polite(c, w, g, dt) : w.X.busy(w, g / max(c.v, 1))) && (g > .3 || c.v < 1)) take(au ? max(.3, g + .7) : g + 1.6, 0); }
    if (onRoad && m && m.xw && c.go) for (const w of m.xw) { const g = base + w.s - half - 1.9; if (g < 40 && (au ? polite(c, w, g, dt) : w.X.busy(w, g / max(c.v, 1)))) take(au ? max(.3, g + .7) : g + 1.6, 0); }
    if (!c.bike && !k.rail) c.sig = m && m.turn && m.turn !== 'S' && base < 38 ? m.turn === 'R' ? 1 : 2 : 0; if (au) { c.rest -= dt; if (c.pick) { pullIn(c, k, dt, P); if (c.pick && c.pick.t < 0) vmax = min(vmax, .5 + Math.sqrt(2.6 * max(0, c.pick.s - c.s))); } } // indicators: 1 right, 2 left, 3 both
    const dx = P.x - c.x, dz = P.z - c.z, reach = 50 + half, near = abs(dx) < reach && abs(dz) < reach && hypot(dx, dz) < reach; if (near) { if (!k.rail) mind(c, k, half, dt); if (!c.blind && !(c.pass && c.pass.who.includes(you) && you.v < .5)) player(c, half, P, pfx, pfz, pvx, pvz); } else if (c.brk && !c.bad) c.brk = c.see = 0;
    if (ODD.length) others(c, half); if (c.live) { vmax = min(vmax, trouble(c, k, half, dt, P, onRoad)); if (!c.link) return; } if (near && onRoad) patience(c, k, half, dt);
    if (c.type === 'bus' && k.halt) for (const s of k.halt) { const g = s - c.s; if (g > -1 && g < 60 && c.stn !== s) { if (g < .7 && c.v < .5) { c.stn = s; c.dwell = 7 + rnd() * 7; } else take(g + 1.9, 0); } } // a bus serves its stop
    // stations
    if (c.home) { const here = onRoad ? k.a + c.s : k.from.b + c.s; for (const q of c.home.stn) { const g = q.s - here; if (g > -1 && g < 70 && c.stn !== q) { if (g < .7 && c.v < .5) { c.stn = q; c.dwell = 12 + rnd() * 6; } else take(g + 1.9, 0); } } }
    if (c.dwell > 0) { c.dwell -= dt; A.gap = min(A.gap, .5); A.lead = 0; } if (c.wait > 0) { c.wait -= dt; A.gap = min(A.gap, .2); A.lead = 0; c.v = min(c.v, .5); }
    drive(c, vmax, bc, dt); if (c.hush > 0) c.hush -= dt; else if (c.a < -4 && A.who === you && you.v > 2 && !c.bike) { c.hush = 12; if (toss() < .35) say(c, AUTO[c.type] ? 'chirp' : toss() < .6 ? 'two' : 'long', .35 + toss() * .8); } if (c.flash > 0) c.flash -= dt; if (c.live) sway(c, k, dt);
    // on to the next link
    const n = onRoad ? m : k.to; if (c.s > k.len && (onRoad ? c.go : true) && n) { k.cars.splice(k.cars.indexOf(c), 1); c.trail = [k, c.trail[0]]; c.s -= k.len; c.link = n; n.cars.push(c); if (!onRoad) { c.L = n.L; route(c); } }
    else if (!n && c.s > k.len && (unseen(c.x, c.z, P) || c.s > k.len + 45)) { hide(c); return; } if (c.born < 1) c.born = min(1, c.born + dt * .7); c.thin = min(c.born, n ? 1 : clamp((k.len + 44 - c.s) / 22, .001, 1)); // a road that leaves the map: the vehicle dissolves there (main.js)
    const y0 = c.yaw; pose(c); if (near) { const a = c.v + c.ps; c.vx = -sin(c.yaw) * a + cos(c.yaw) * c.lv; c.vz = -cos(c.yaw) * a - sin(c.yaw) * c.lv; } if (!c.bike && dt > 0 && c.v > .4) c.steer += (clamp(wrap(c.yaw - y0) / dt / c.v * 40, -7.5, 7.5) - c.steer) * min(1, dt * 4); /* the wheel turns by itself: 14 to 1 over a 2.9 m wheelbase */ if (LEAN[c.type] && dt > 0) { const t = clamp(atan2(c.v * wrap(c.yaw - y0) / dt, 9.81) * LEAN[c.type], -.55, .55); c.roll += (t - c.roll) * min(1, dt * 4); } // two wheels lean into a bend
  }
  // A driverless car waits until everybody is well across, for people who only stand at the kerb of a crossing without a signal too (seven seconds at most), and a moment longer
  function polite(c, w, g, dt) {
    const t = g / max(c.v, 1), soft = g > c.v * c.v / 3.4 + .2; if (w.X.busy(w, t) || soft && w.X.busy(w, t + 2.2)) { c.hold = .9; return true; } if (!soft) return false;
    if (!w.X.sig && c.shy > 0 && w.X.wait[0].length + w.X.wait[1].length) { if (c.v < .6) c.shy -= dt; return true; } if (c.hold > 0 && c.v < .5 && g < 6) { c.hold -= dt; return true; } return false;
  }
  function pullIn(c, k, dt, P) { // to the kerb with the hazard lights on, a rider out or in, and back into the lane
    const p = c.pick, g = p.s - c.s; if (k !== p.k) { c.pick = null; c.door = 0; return; }
    if (p.t < 0 && g > IN + 3 && c.v * c.v > 3.6 * g) { c.pick = null; c.rest = 9; return; } // too late to stop gently: round the block
    if (p.t < 0 && !p.plan && g < 62) { plan(c, k, p, P); if (!c.pick) return; }
    if (p.t < 0) { c.sig = g < 40 ? 3 : g < 62 ? 1 : 0; if (g < 70) take(max(.3, g + 2.6), 0); if (g < 1.2 && c.v < .15) { p.t = 0; p.step = 1; p.w = .9 + rnd() * .7; } return; }
    if (p.step < 9) { p.t += dt; c.sig = 3; A.gap = min(A.gap, .4); A.lead = 0; serve(c, p, dt); return; }
    c.sig = 2; if (c.s > p.s + OUT + 4) { c.pick = null; c.sig = 0; c.rest = 6 + rnd() * 18; }
  }
  // ---------- riders. Near the player one sees somebody wait at the kerb, the doors slide open, the rider get in or out, and the doors close before the car signals and leaves.
  // DOOR: how far behind the car's middle one gets in; OPENS: seconds the doors take
  const DOOR = { robovan: .17, shuttle: 0, robotaxi: 1.08 }, OPENS = { robovan: 2.2, shuttle: 1.7, robotaxi: 1.1 }, CABS = []; Sim.cabs = CABS;
  const by = (c, yaw, x, z, side, back, o) => { o[0] = x + cos(yaw) * side + sin(yaw) * back; o[1] = z - sin(yaw) * side + cos(yaw) * back; return o; };
  function hail(q, c, x, z, face, st) { quit(q); part(q); leaveScene(q); q.on = true; q.held = true; q.leave = false; q.mode = 'home'; q.home = [x, z, face]; q.cab = c; q.clip = null; q.talk = 0; q.idle = 0; q.fear = 0; q.jam = 0; q.stuck = 0; q.lost = 0; q.seg = null; if (st) { q.st = 'idle'; q.v = 0; } CABS.push(q); }
  const spare = q => !q.on && !q.held && !q.scene && !q.line && !q.pram && q.who % 18 !== 7 && !hound(q);
  function plan(c, k, p, P) {
    p.plan = 1; k.at(p.s, ta); const y = ta[2], x = ta[0] + cos(y) * p.off, z = ta[1] - sin(y) * p.off, d = DOOR[c.type]; p.yaw = y; by(c, y, x, z, 1.24, d, tb); p.dx = tb[0]; p.dz = tb[1];
    let ok = false; for (const [a, b] of SPOTS) { by(c, y, x, z, a, d + b, tb); if (open(tb[0], tb[1])) { ok = true; break; } } p.sx = tb[0]; p.sz = tb[1]; const r = hypot(p.sx - P.x, p.sz - P.z);
    p.out = c.pax ? 1 : 0; p.in = !p.out || rnd() < .3 ? 1 : 0; if (r > 88) return; if (!ok) { c.pick = null; c.rest = 7; return; } p.near = 1; if (!p.in) return;
    let q = null; if (r > 62 || r > NEAR && !shown(p.sx, p.sz, P)) { q = Sim.peds.find(spare); if (q) { q.x = p.sx; q.z = p.sz; q.yaw = atan2(cos(y), -sin(y)); } } // comes to stand there where nobody looks
    if (!q) { let b = 20; for (const o of Sim.peds) { if (!o.on || o.held || o.mode !== 'loop' || o.mate || o.lead || o.pram || o.fear > 0 || o.who % 18 === 7 || hound(o)) continue; const e = hypot(o.x - p.sx, o.z - p.sz); if (e < b) { b = e; q = o; } } } // or somebody walking by has called it
    if (q) { hail(q, c, p.sx, p.sz, atan2(cos(y), -sin(y)), !q.on); q.phone = true; p.q = q; } else if (p.out) p.in = 0; else { c.pick = null; c.rest = 7; }
  }
  const SPOTS = [[2.05, 0], [2.4, 0], [2.05, .6], [2.05, -.6], [2.4, .9], [2.4, -.9], [1.8, 0], [2.9, 0]];
  function serve(c, p, dt) { // 1 stands, 2 doors open, 3 out, 4 in, 5 a moment, 6 doors close, 7 signal
    const O = OPENS[c.type]; p.w -= dt;
    if (p.step === 1) { if (p.w < 0) { p.step = 2; if (Sim.onDoor) Sim.onDoor(c, 1); } return; }
    if (p.step === 2) { c.door = min(1, c.door + dt / O); if (c.door === 1) { p.step = p.out ? 3 : 4; p.w = .5; p.o = null; } return; }
    if (p.step === 3) { if (!p.o) { if (p.w > 0) return; const q = p.near && Sim.peds.find(spare); c.pax = 0; if (q) { q.x = p.dx; q.z = p.dz; q.yaw = p.yaw - PI / 2; hail(q, c, p.sx + sin(p.yaw) * .7, p.sz + cos(p.yaw) * .7, p.yaw - PI / 2, true); q.phone = rnd() < .5; q.off_ = 1; p.o = q; p.w = 6; } else { p.o = 1; p.w = 2; } return; } if (p.w > 0 && p.o !== 1 && hypot(p.o.x - p.dx, p.o.z - p.dz) < .75) return; if (p.o === 1 && p.w > 0) return; p.step = p.in ? 4 : 5; p.w = p.in ? 7 : 1 + rnd(); return; }
    if (p.step === 4) { const q = p.q; if (!p.go) { p.go = 1; p.w = q ? 7 : p.near ? .1 : 3; if (q && q.cab === c) { q.home = [p.dx, p.dz, p.yaw + PI / 2]; q.phone = false; } } if (q && q.cab === c && q.on && p.w > 0 && hypot(q.x - p.dx, q.z - p.dz) > .34) return; if (!q && p.w > 0) return; if (q && q.cab === c && q.on) { if (hypot(q.x - p.dx, q.z - p.dz) < .9) { q.on = false; q.leave = true; q.rode = Sim.t; c.pax = 1 + floor(rnd() * 2); } } else if (!q) c.pax = 1 + floor(rnd() * 3); p.q = null; p.step = 5; p.w = 1.1 + rnd(); return; }
    if (p.step === 5) { if (p.w < 0) { p.step = 6; if (Sim.onDoor) Sim.onDoor(c, 0); } return; }
    if (p.step === 6) { c.door = max(0, c.door - dt / O); if (c.door === 0) { p.step = 7; p.w = 1 + rnd() * .8; } return; }
    c.sig = 2; if (p.w < 0) p.step = 9;
  }
  function cabs() { // whoever has got out walks off; whoever's car did not come goes on; whoever has got in is free again
    for (let i = CABS.length - 1; i >= 0; i--) { const q = CABS[i], c = q.cab, p = c && c.pick; if (!q.on) { if (!q.leave || Sim.t - (q.rode || 0) > 1.2) { q.held = q.leave = false; q.cab = null; q.off_ = 0; CABS.splice(i, 1); } continue; }
      if (q.off_ ? hypot(q.x - q.home[0], q.z - q.home[1]) < .5 || !p : !p || p.q !== q) { q.held = false; q.home = null; q.cab = null; q.off_ = 0; join(q); CABS.splice(i, 1); } }
  }
  function ahead(c, k, m, onRoad, base, i) { // who is ahead: on this link, then along the way through the junction and beyond
    if (c.pass) while (i > 0 && (k.cars[i - 1].s < c.s || c.pass.who.includes(k.cars[i - 1]))) i--; if (i > 0) { const a = k.cars[i - 1], g = a.s - c.s - (a.len + c.len) / 2; take(a.bad && a.badT > 1 && a.v < .5 ? max(min(g, 2), g - 3) : g, a.v, a); } /* further back from one that has broken down: so there is room to get round it */ if (!m || !(base < 80)) return;
    for (const q of m.j.act) { if (q.c === c || q.c.link !== q.m) continue; const s = q.c.s; if (q.m === m ? onRoad : q.m.from === m.from && s - q.c.len / 2 < q.m.clr[m.i] + .5) { if (base + s > 0) take(base + s - (q.c.len + c.len) / 2, q.c.v); } else if (!onRoad && q.m !== m && q.m.to === m.to && q.m.from !== m.from && m.len - c.s > q.m.len - s) take(m.len - c.s - (q.m.len - s) - (q.c.len + c.len) / 2, q.c.v); }
    const b = m.to.cars[m.to.cars.length - 1]; if (b) take(base + m.len + b.s - (b.len + c.len) / 2, b.v);
  }
  function signal(c, k, m, g, bc, i, dt) { // ask for the way through the junction, or give it back
    if (!c.go && g < c.v * c.v / (2 * bc) + c.v * .6 + 4 && (i <= 0 || k.cars[i - 1].go) && c.dwell <= 0 && c.wait <= 0 && !c.bad && !c.pass) { if (mayGo(c, m, g)) { c.go = true; m.j.act.push({ c, m }); } else if (c.v < .3 && m.turn !== 'S') { c.held += dt; if (c.held > 55) { const S = k.mv.find(q => q.turn === 'S'); if (S) { c.mv = S; c.held = 0; } } } }
    else if (c.go && !c.red && g > .8 && Sim.light(m.j.s, m.ax) !== 'g' && c.v * c.v / (2 * g) < firm(c)) { c.go = false; c.no = true; drop(c); } // turned yellow with room to stop
    if (!c.go) take(AUTO[c.type] ? g + .7 : g + 1.3, 0);
  }
  function player(c, half, P, pfx, pfz, pvx, pvz) { // the player's car, wherever this vehicle is about to be, now and half a second on
    const w = halfW(c.type) + 1.12, look = min(40, c.v * 3 + 7); for (let s = half + .4; s < half + look; s += 1.2) { along(c, c.s + s, tmp); if (c.pick) aside(c, c.s + s, tmp); if (c.live) slant(c, c.s + s, tmp); let hit = false; for (let t = 0; t < 1; t += .5) { const ex = tmp[0] - P.x - pvx * t, ez = tmp[1] - P.z - pvz * t, al = clamp(ex * pfx + ez * pfz, -1.46, 1.46); if (hypot(ex - pfx * al, ez - pfz * al) < w) hit = true; } if (hit) { const hx = -sin(c.yaw), hz = -cos(c.yaw); take(s - half - .6, max(0, pvx * hx + pvz * hz), you); break; } }
  }
  function drive(c, vmax, bc, dt) {
    const au = AUTO[c.type], gap = A.gap, lead = A.lead, amax = c.type === 'lrv' ? 1.0 : LONG[c.type] ? 1.1 : c.bike ? 1.2 : au ? 1.5 : 1.9, s0 = au ? 2.6 : 2.1, want = s0 + max(0, c.v * (au ? 1.7 : 1.25) + c.v * (c.v - lead) / (2 * Math.sqrt(amax * bc))), free = c.v < vmax ? 1 - Math.pow(c.v / max(vmax, .1), 4) : -min(1.2, (c.v - vmax) * .9), acc = amax * (gap > 900 ? free : min(free, 1 - (want / max(gap, .2)) ** 2));
    // ease on and off the pedals; only an emergency is sudden
    let to = max(-8, acc); if (to > -3.2 || gap > 25) to = max(to, -3.2); if (A.who === you && !c.brk) { const o = max(0, c.v - lead); to = max(to, -1.8 - 1.05 * o * o / max(.3, gap - 1.2)); } /* somebody has cut in: gently, if that will do */ if (c.brk) to = min(to, -c.brk); const jk = to < c.a ? (to < -3.5 ? 40 : au ? 4 : 7) : au ? 2.4 : 3.5; c.a += clamp(to - c.a, -jk * dt, jk * dt); if (gap < s0 && c.v < .6 && lead < .3) { c.v = max(0, c.v - 2 * dt); c.a = min(0, c.a); } c.v = max(0, c.v + c.a * dt); if (c.v === 0) c.a = max(0, c.a);
    const mv = min(c.v * dt, max(0, (c.v > 1.5 ? A.hard : gap) - .35)); if (mv < c.v * dt) c.v = mv / dt; c.s += mv;
  }

  // ---------- trouble: what the others do when the player comes too close, and after a knock. Figures and sources: data/out_feel_traffic.md
  // It sleeps (c.live = 0) for whoever is neither near the player nor off their line, and has toss of its own: traffic without the player runs as if none of this were here.
  // off: metres to the right of the lane's line, yo: heading against the lane (to the right is plus), want: where off shall go. A car gets sideways only by rolling.
  // lv, ps, lw: what a push adds (to the right, ahead, turning left; m/s, rad/s), used up by the tyres. sr, sp: how the body stands on its springs, on top of the road (rad)
  let dc = 77; const toss = () => (dc = dc * 48271 % 2147483647) / 2147483647, MASS = { sedan: 1850, hatch: 1500, suv: 2150, cross: 2100, boxy: 1950, pickup: 2300, van: 2500, robotaxi: 2250, robovan: 2500, shuttle: 2450, bus: 13500, lrv: 36000, stepvan: 5200, boxtruck: 7000, garbage: 15000, coach: 15500, foodtruck: 6200, cart: 480, moped: 105, moped_r: 180, cyclist: 90, ebike_r: 105, scooter_r: 95, scooter_h: 95, cargobike: 130 }; Sim.mass = t => MASS[t] || 1900;
  const you = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, v: 0, w: 0, h: 0, still: 0, t: 9, len: 4.56, set: false }, NT = 14, TS = .25, YX = new Float64Array(NT), YZ = new Float64Array(NT), YA = new Float64Array(NT), YB = new Float64Array(NT), ODD = [], HORN = { c: null, kind: '', t: 0, rest: 0 };
  function player2(dt, P) { // where the player's car is, how it really moves (in a slide not where its nose points), and where it will be in the next three and a half seconds
    const Y = you; let vx = dt > 0 ? (P.x - Y.x) / dt : 0, vz = dt > 0 ? (P.z - Y.z) / dt : 0; if (!Y.set || vx * vx + vz * vz > 8000) { vx = -sin(P.yaw) * (P.speed || 0); vz = -cos(P.yaw) * (P.speed || 0); Y.vx = vx; Y.vz = vz; Y.w = 0; Y.yaw = P.yaw; Y.still = 0; Y.set = true; }
    const e = min(1, dt * 14); Y.vx += (vx - Y.vx) * e; Y.vz += (vz - Y.vz) * e; Y.v = hypot(Y.vx, Y.vz); const h = Y.v > 2 ? atan2(-Y.vx, -Y.vz) : P.yaw, w = dt > 0 && Y.v > 2 ? clamp(wrap(h - Y.h) / dt, -2, 2) : 0; Y.w += (w - Y.w) * min(1, dt * 7); Y.h = h; Y.x = P.x; Y.z = P.z; Y.yaw = P.yaw; Y.still = Y.v < .35 ? Y.still + dt : 0; Y.t += dt;
    let x = P.x, z = P.z, a = h, q = P.yaw; for (let i = 0; i < NT; i++) { const t = i * TS; YX[i] = x; YZ[i] = z; YA[i] = -sin(q); YB[i] = -cos(q); const k = Y.w * Math.exp(-t / 1.1) * TS; a += k; q += k; x -= sin(a) * Y.v * TS; z -= cos(a) * Y.v * TS; } // a bend is not held for ever
  }
  const say = (c, kind, wait) => { if (HORN.c || HORN.rest > 0) return; HORN.c = c; HORN.kind = kind; HORN.t = wait; c.hush = 8; }; // one at a time, and then a pause: a street, not a circus
  function horn(dt) { if (HORN.rest > 0) HORN.rest -= dt; if (HORN.c && (HORN.t -= dt) <= 0) { const c = HORN.c; HORN.c = null; HORN.rest = 5 + toss() * 5; if (c.link && Sim.onHorn) Sim.onHorn(c, HORN.kind); } }
  // does a body (length and width halved) at x, z, heading yaw reach into this vehicle?
  function meets(x, z, yaw, l, w, q, ql, qw) { const dx = q.x - x, dz = q.z - z; if (abs(dx) + abs(dz) > (l + ql) * 1.5 + 2) return false; const a = -sin(yaw), b = -cos(yaw), e = -sin(q.yaw), f = -cos(q.yaw), c = abs(a * e + b * f), s = abs(a * f - b * e); return abs(dx * a + dz * b) < l + ql * c + qw * s && abs(dx * b - dz * a) < w + ql * s + qw * c && abs(dx * e + dz * f) < ql + l * c + w * s && abs(dx * f - dz * e) < qw + l * s + w * c; }
  let POSTS = false, px_ = 0, pz_ = 0, pr_ = 0; const post_ = p => { if (!POSTS && hypot(p[0] - px_, p[1] - pz_) < p[2] + pr_) POSTS = true; };
  function free(x, z, yaw, l, w) { // neither kerb nor post nor parked car
    const a = -sin(yaw), b = -cos(yaw), lk = l * .72, wk = max(.2, w - .14); for (let i = -1; i < 2; i++) { const u = x + a * lk * i, v = z + b * lk * i; if (kerbed(u - b * wk, v + a * wk) || kerbed(u + b * wk, v - a * wk)) return false; if (byCar(x + a * (l - w) * i, z + b * (l - w) * i, w + .04)) return false; px_ = x + a * (l - w) * i; pz_ = z + b * (l - w) * i; pr_ = w + .02; POSTS = false; if (City.nearPosts) City.nearPosts(px_, pz_, post_); if (POSTS) return false; } return true;
  }
  const spot = [0, 0, 0]; function spotOf(c, s, off, yo) { along(c, s, spot); if (c.pick) aside(c, s, spot); spot[0] += cos(spot[2]) * off; spot[1] -= sin(spot[2]) * off; spot[2] -= yo; return spot; }
  function fits(c) { // may it stand where it stands now?
    const p = spotOf(c, c.s, c.off, c.yo), x = p[0], z = p[1], y = p[2], l = c.len / 2, w = halfW(c.type); if (c.s < .05 || !free(x, z, y, l, w)) return false; for (const q of Sim.cars) if (q !== c && q.link && meets(x, z, y, l + .04, w + .04, q, q.len / 2, halfW(q.type))) return false; return true;
  }
  function turn(c, ds, v, hard) { // the front wheels: towards the wanted line, no tighter than a car can and its tyres like
    if (ds < 0) { c.off += sin(c.yo) * ds; return; } const L = hard ? max(2.4, v * .5) : max(3.0, v * .95), k = min(c.bike ? .4 : c.len > 6.5 ? .10 : .188, (hard ? 6.2 : 2.6) / max(v * v, .1)), to = clamp((c.want - c.off) / L, -.56, .56); c.yo += clamp((to - c.yo) * min(1, ds / (hard ? .8 : 1.3)), -k * ds, k * ds); c.off += sin(c.yo) * ds;
  }
  const slant = (c, s, o) => { const d = s - c.s, g = c.want - c.off; let f = c.off + g * ease(d / max(5, abs(g) * 3)); if (c.pass && s > c.pass.end) f *= 1 - ease((s - c.pass.end) / 9); o[0] += cos(o[2]) * f; o[1] -= sin(o[2]) * f; }; // where it will be s metres along its lane
  function calm(c) { c.live = 0; c.off = c.yo = c.want = c.lv = c.ps = c.lw = c.sr = c.srv = c.sp = c.spv = 0; c.bad = c.badT = c.hurt = c.brk = c.see = c.rt = c.scare = c.blind = c.bide = c.rev = c.jam = 0; c.pass = null; }
  // The body rocks on its springs, about 1.2 swings a second, quiet after three; the tyres hold what a push moves; whoever rolls steers back to the line
  function sway(c, k, dt) {
    if (c.lv || c.ps || c.lw) { const s = c.s, o = c.off, y = c.yo, T = 7.2; c.s += c.ps * dt; c.off += c.lv * dt; c.yo -= c.lw * dt; if (c.s > k.len || !fits(c)) { c.s = s; c.off = o; c.yo = y; c.lv = c.ps = c.lw = 0; } const n = hypot(c.lv, c.ps), m = max(0, n - T * dt) / (n || 1); c.lv *= m; c.ps *= m; c.lw = sign(c.lw) * max(0, abs(c.lw) - 6 * dt); }
    if (c.rev > 0) { const s = c.s, d = min(c.rev, .85 * dt); c.s -= d; c.off -= sin(c.yo) * d; c.rev -= d; c.v = 0; if (c.s < .3 || !fits(c)) { c.s = s; c.rev = 0; } }
    if (c.off !== c.want || c.yo) { if (abs(c.off - c.want) < .004 && abs(c.yo) < .003) { c.off = c.want; c.yo = 0; } else if (c.v > 0) { const o = c.off, y = c.yo, far = abs(o) > .3; turn(c, c.v * dt, c.v, c.scare > 0); if (far && c.jam < 5 && !fits(c)) { c.off = o; c.yo = y; c.s -= c.v * dt; if (fits(c)) { c.v = 0; c.jam += dt; } else { c.s += c.v * dt; turn(c, c.v * dt, c.v, c.scare > 0); } } } } else c.jam = 0;
    if (!c.bike) { const h = .034, big = LONG[c.type] ? .5 : 1, to = c.brk || c.bad ? clamp(c.a * .0031 * big, -.026, .012) : 0; for (let t = dt; t > 1e-4; t -= h) { const e = min(h, t); c.srv += (-57 * c.sr - 3.5 * c.srv) * e; c.sr = clamp(c.sr + c.srv * e, -.046, .046); c.spv += (62 * (to - c.sp) - 4 * c.spv) * e; c.sp = clamp(c.sp + c.spv * e, -.030, .026); } }
    if (!c.bad && !c.pass && !c.brk && !(c.see > 0) && !c.lv && !c.ps && !c.lw && c.off === 0 && c.want === 0 && c.yo === 0 && abs(c.sr) + abs(c.sp) < 4e-4 && abs(c.srv) + abs(c.spv) < 3e-3) { c.sr = c.sp = c.srv = c.spv = 0; c.live = 0; }
  }
  // crash calls this for every new contact. dv: change of speed of the struck one; the normal points from it to the player's car; x, z: where (left out: guessed)
  Sim.struck = (s, dv, nx, nz, x, z) => {
    if (!s || s.type === 'lrv' || !(dv > .04) || !(nx * nx + nz * nz > .1)) return; dv = dv > 3.5 ? min(6, 3.5 + (dv - 3.5) * .5) : dv; const a = -sin(s.yaw), b = -cos(s.yaw), px = -nx * dv, pz = -nz * dv, al = px * a + pz * b, la = pz * a - px * b, len = s.len || TYPES[s.type] || 4.6, hw = halfW(s.type); // la: to its right
    if (x === undefined) { const dx = you.x - s.x, dz = you.z - s.z, u = clamp(dx * a + dz * b, -len / 2, len / 2), w = clamp(dz * a - dx * b, -hw, hw); x = s.x + a * u - b * w; z = s.z + b * u + a * w; } const tw = clamp(((z - s.z) * px - (x - s.x) * pz) * 1.7 / (len * len * .083 + .3) * .55, -.9, .9);
    if (s.link === undefined) { knockParked(s, dv, al, la, tw); return; } if (!s.link || s.bike) return; s.live = 1;
    const soft = LONG[s.type] ? .5 : 1; s.srv += la * .30 * soft; s.spv += al * .13 * soft; s.lv += la; s.lw += tw; if (s.v > .5) { const v = s.v + al; s.v = max(0, v); if (v < 0) s.ps += v; } else s.ps += al; s.a = min(s.a, 0); if (dv < .15 && !s.bad) return;
    const au = AUTO[s.type], fresh = !s.bad, u = toss(); s.hurt = max(s.hurt, dv); s.pass = null; s.want = s.off; s.rev = 0; s.bad = 1; const H = s.hurt; if (!fresh && s.badT < 1) return; if (fresh) s.badT = 0;
    // a tap: a moment, on. A knock: hazard lights, the driver collects himself. A hard one: stands with the lights blinking until the player has gone. A driverless car stops at once and stands for long
    s.haz = au ? .25 : H < .5 ? 99 : .8 + u * 1.1; let stay = au ? 34 + u * 20 : H < .5 ? 2.2 + u * 2.4 : H < 1.6 ? 7 + u * 7 : 26 + u * 22; if (s.link.L === undefined) stay = min(stay, au ? 16 : 5 + u * 4); s.stay = s.badT + stay; // nobody blocks a crossing longer than he must
    if (!fresh) return; const t = toss(); if (au) { if (t < .35) say(s, 'chirp', .5); } else if (H < .5) { if (t < .3) say(s, 'tap', .7 + u * .8); } else if (t < .55) say(s, H > 1.6 || u < .5 ? 'long' : 'two', .7 + u * 1.3);
  };
  // Does the player's car come at this one, when, and what does its driver make of it? Nobody can do anything before he has seen it: .75 to 1.5 s, a rider half of it, a computer a quarter of a second
  function mind(c, k, half, dt) {
    const r = hypot(you.x - c.x, you.z - c.z), n = c.bike ? NT : 11, w = halfW(c.type) + .97 + (c.bike ? .55 : .06), au = AUTO[c.type]; c.blind = 0; let core = -1, hit = -1, la = 0, ha = 0, hb = 0, al = 0;
    if (r < (c.v + you.v) * TS * n + half + 4 && c.v + you.v > 1) for (let i = 0; i < n; i++) { const go = c.v * i * TS; along(c, c.s + go, tb); if (c.pick) aside(c, c.s + go, tb); if (c.live) slant(c, c.s + go, tb); const a = -sin(tb[2]), b = -cos(tb[2]), dx = YX[i] - tb[0], dz = YZ[i] - tb[1]; if (abs(dx) + abs(dz) > half * 1.5 + 6) continue; let on = false; for (let u = -1.33; u < 1.4; u += 1.33) { const x = dx + YA[i] * u, z = dz + YB[i] * u; if (abs(x * a + z * b) < half + .95 && abs(z * a - x * b) < w) { on = true; if (abs(z * a - x * b) < w - .4) core = i * TS; } } if (!on) continue; if (hit >= 0) { if (core >= 0) break; continue; } hit = i * TS; la = dz * a - dx * b; al = dx * a + dz * b; ha = a; hb = b; if (!c.bike || core >= 0) break; } // la: the player's car then is to the right of this one
    if (hit < 0) { if (c.see > 0) { c.see -= dt * .8; if (c.see < c.rt * .4) { c.see = 0; if (c.brk && !c.bad) { c.brk = 0; c.scare = 0; if (!c.pass) c.want = 0; if (!c.bike && c.v < 3) { c.wait = max(c.wait, .4 + toss() * .9); if (toss() < .4) say(c, 'long', .15 + toss() * .6); } } } } if (c.scare > 0 && (c.scare -= dt) <= 0) { c.scare = 0; if (!c.pass && !c.bad) c.want = 0; } return; }
    const lead = you.vx * ha + you.vz * hb, over = c.v - max(0, lead), need = over > 0 ? over / (2 * max(.12, hit)) : 0, head = lead < -2, side = abs(you.vx * hb - you.vz * ha) > 2.5; // need: the braking that would just do
    if (c.bike) { rider(c, hit, core, la, al, max(0, -(c.v * (ha * you.vx + hb * you.vz)) / max(you.v, 1)), dt); return; } if (c.bad) return; const hot = need > 2.1 || (head || side) && hit < 1.6; if (!hot && !(head && hit < 2.6)) { c.see = max(0, c.see - dt); if (!c.see && c.brk) c.brk = 0; return; }
    if (c.see <= 0) { c.see = 0; const u = toss(); c.rt = au ? .25 : lead > 2 && al > 0 ? .45 + .35 * u : .75 + .75 * u * u; c.live = 1; } c.see += dt; const seen = c.see > c.rt; if (hot && !seen && over * (hit - c.rt + c.see) > over * over / 14 + 1.2) c.blind = 1; /* late, but never too late as long as it can be helped */
    if (c.see > c.rt - .2) { if (!c.scare && c.v > 2 && !c.pass && !c.pick) { const g = la > .1 ? -1 : la < -.1 ? 1 : head ? 1 : 0; c.want = 0; for (const d of [.55, .35]) { const o = c.off, y = c.yo; const s = c.s; c.off = g * d; c.yo = 0; let ok = fits(c); if (ok && c.v > 4 && c.s + c.v < k.len) { c.s += c.v; const p = spotOf(c, c.s, c.off, 0); ok = free(p[0], p[1], p[2], half, halfW(c.type)); c.s = s; } c.off = o; c.yo = y; if (ok) { c.want = g * d; break; } } } c.scare = .7; }
    if (!seen) return; if (al < -half * .35 && c.v > 3.5 && !head && lead < c.v) { c.brk = 0; return; } /* it would only strike the tail: on, and away */ c.brk = hot ? clamp(need * 1.2, 4.2, 8.4) : 2.4;
    if (c.told !== c.rt) { c.told = c.rt; const u = toss(); if (head && !au && u > .45) c.flash = .62; else if (u < (au ? .3 : .42)) say(c, au ? 'chirp' : 'panic', .12 + u * .9); }
  }
  // Riders look round, and they do it early: aside as far as there is room, a hand on the brake when it comes across; at the last moment a hop
  function rider(c, hit, core, la, al, at, dt) { // core: when it would really touch; at: how fast the two come at each other through the rider's own way
    if (c.see <= 0) { c.rt = .3 + .3 * toss(); c.see = 0; c.live = 1; } c.see += dt; if (c.see < c.rt && hit > .8) return; const g = la > 0 ? -1 : 1; if (!(c.scare > 0)) { const o = c.off, y = c.yo; let to = o, m = 0; for (const e of [g, -g]) { for (const d of [1.5, 1.2, .9, .6, .3]) { c.off = o + e * d; c.yo = 0; if (abs(c.off) < 1.7 && d > m + (e === g ? 0 : .5) && fits(c)) { m = d; to = o + e * d; break; } } } c.off = o; c.yo = y; c.want = to; } c.scare = 1.1;
    const way = abs(c.want - c.off) > .15; c.brk = al > -.4 && (c.v > 2.2 || !way) ? 3.6 : 0; if (way && hypot(you.x - c.x, you.z - c.z) > 6) c.blind = 1; /* one has to roll to get aside */ if (hit < .55 && way && !c.lv) c.lv = sign(c.want - c.off) * min(3.6, 1.5 + abs(c.want - c.off) * 2);
    const d = hypot(you.x - c.x, you.z - c.z) - 2.28 - c.len / 2; if (core >= 0 && d < you.v * you.v / 17 + you.v * .16 + at * (you.v / 9 + .2) + (you.t < .3 ? 2.2 : .8)) { Sim.save = 1; you.t = 0; } // what a new car does by itself: it brakes for people and riders
  }
  function others(c, half) { // vehicles off their line, wherever this one is about to be
    const w = halfW(c.type), a = -sin(c.yaw), b = -cos(c.yaw); for (const q of ODD) { if (q === c || c.pass && c.pass.who.includes(q)) continue; const dx = q.x - c.x, dz = q.z - c.z; if (abs(dx) > 45 || abs(dz) > 45) continue; const al = dx * a + dz * b; if (al < -half || q.link === c.link && !c.pass && abs(q.off) < .5) continue; const look = min(min(40, c.v * 3 + 7) + half, al + q.len / 2 + 5), e = -sin(q.yaw), f = -cos(q.yaw); for (let s = half + .4; s < look; s += 1.2) { along(c, c.s + s, tmp); if (c.pick) aside(c, c.s + s, tmp); if (c.live) slant(c, c.s + s, tmp); if (inBox(tmp[0], tmp[1], q.x, q.z, e, f, q.len / 2, halfW(q.type) + w + .12)) { take(s - half - .4, max(0, q.v * (a * e + b * f)), q); break; } } }
  }
  // Round somebody who stands: the whole way is driven in thought first, with the steering a car has, against kerbs, parked cars and everybody who could come. Otherwise one waits
  const RN = 150, RS = new Float64Array(RN), RO = new Float64Array(RN), RH = new Float64Array(RN), RT = new Float64Array(RN), ghost = { off: 0, yo: 0, want: 0, bike: 0, len: 4 }, lane = [0, 0, 0, 0], far_ = { x: 0, z: 0, yaw: 0 }; let tryT = 0;
  function spans(k, q, l, w, s) { const a = -sin(q.yaw), b = -cos(q.yaw); let s0 = 1e9, s1 = -1e9, l0 = 1e9, l1 = -1e9; for (let i = 0; i < 4; i++) { const u = i & 1 ? l : -l, v = i & 2 ? w : -w, x = q.x + a * u - b * v, z = q.z + b * u + a * v, at = k.L.near(x, z, k.a + max(0, s - 12), min(k.b, k.a + s + 55))[1]; k.L.at(at, ta); const o = (x - ta[0]) * cos(ta[2]) - (z - ta[1]) * sin(ta[2]), p = at - k.a - ((x - ta[0]) * sin(ta[2]) + (z - ta[1]) * cos(ta[2])); s0 = min(s0, p); s1 = max(s1, p); l0 = min(l0, o); l1 = max(l1, o); } lane[0] = s0; lane[1] = s1; lane[2] = l0; lane[3] = l1; return lane; }
  function goRound(c, k, half, who) {
    const cw = halfW(c.type), W = [who], B = [1e9, -1e9, 1e9, -1e9], add = q => { const L = spans(k, q, q === you ? 2.28 : q.len / 2, q === you ? .96 : halfW(q.type), c.s); B[0] = min(B[0], L[0]); B[1] = max(B[1], L[1]); B[2] = min(B[2], L[2]); B[3] = max(B[3], L[3]); }; add(who);
    for (let g = 0; g < 2; g++) for (const q of [you, ...Sim.cars]) { if (q === c || W.includes(q) || (q === you ? q.still < 1.5 : !q.link || !q.bad || q.v > .2) || hypot(q.x - c.x, q.z - c.z) > 30) continue; const L = spans(k, q, q === you ? 2.28 : q.len / 2, q === you ? .96 : halfW(q.type), c.s); if (L[0] < B[1] + 7 && L[1] > B[0] - 1 && L[2] < B[3] + 1.2 && L[3] > B[2] - 1.2) { W.push(q); add(q); } }
    if (B[1] + half + 5 > k.len - half - .5) return false; const cand = [B[3] + cw + .5, B[2] - cw - .5].sort((a, b) => abs(a) - abs(b)); let back = 0; { const i = k.cars.indexOf(c), f = k.cars[i + 1]; back = f ? c.s - f.s - half - f.len / 2 - .9 : c.s - half - .5; back = clamp(back, 0, 4); }
    for (const o of cand) { if (abs(o) > 3.9 || abs(o) < .1) continue; for (let rv = 0; rv <= back; rv += .8) {
      const G = ghost; G.len = c.len; G.off = c.off - sin(c.yo) * rv; G.yo = c.yo; let s = c.s - rv, t = .7 + rv / .85, n = 0, ok = true, home = false; for (; n < RN; n++) { G.want = s - half > B[1] + .3 ? 0 : o; const v = min(4.2, .7 + Math.sqrt(2.4 * n * .4)); turn(G, .4, v, false); s += .4 * cos(G.yo); t += .4 / v; RS[n] = s; RO[n] = G.off; RH[n] = G.yo; RT[n] = t; const C = cos(G.yo), S = sin(G.yo); for (let e = 0; e < 10 && ok; e++) { const u = half * ((e % 5) / 2 - 1), w = e < 5 ? cw : -cw, ps = s + u * C - w * S, po = G.off + u * S + w * C; if (ps > B[0] - .22 && ps < B[1] + .22 && po > B[2] - .22 && po < B[3] + .22) ok = false; } if (!ok) break; if (G.want === 0 && abs(G.off) < .12) { home = true; break; } if (s > k.len - half - .6) break; }
      if (!ok) continue; if (!home || !clearRun(c, k, n, half, cw, W)) break; c.pass = { who: W, end: B[1] + half + .3, o, t: 0, wait: .8 }; c.rev = rv; c.live = 1; return true; } }
    return false;
  }
  function clearRun(c, k, n, half, cw, W) { // the way in thought against the street and against everybody, now and a good second later
    for (let i = 0; i <= n; i += 2) { k.at(RS[i], ta); const x = ta[0] + cos(ta[2]) * RO[i], z = ta[1] - sin(ta[2]) * RO[i], y = ta[2] - RH[i]; if (!free(x, z, y, half, cw + .1)) return false; if (abs(RO[i]) > .5) for (const R of Sim.rails) if (R.within(x, z, cw + 1.5)) return false;
      for (const q of Sim.cars) { if (q === c || !q.link || W.includes(q) || q.link === k && q.s < c.s || q.bike && q.v < .2 && abs(RO[i]) < .3) continue; const r = hypot(q.x - x, q.z - z); if (r > 130) continue; const slow = q.v < .3; for (let u = 0; u < 2; u++) { const t = RT[i] + u * 1.3, g = slow ? q.v * t : max(q.v, q.bike ? 5 : 7) * t; if (r > g + 14) continue; along(q, q.s + (slow ? 0 : u ? g : q.v * t), tb); far_.x = tb[0]; far_.z = tb[1]; far_.yaw = tb[2]; if (meets(x, z, y, half + .5, cw + .3, far_, q.len / 2, halfW(q.type))) return false; } } } return true;
  }
  function trouble(c, k, half, dt, P, onRoad) { // once a step, for whoever is awake. Gives the speed it may drive at most
    let top = 1e9;
    if (c.bad) { c.badT += dt; c.brk = AUTO[c.type] ? 7 : 5.4; if (c.badT > c.haz) c.sig = 3; if (onRoad && c.go && k.len - c.s - half > -.5 && c.v < .5) { c.go = c.red = false; drop(c); } if (c.v < .1) take(.3, 0); if (c.badT > c.stay || c.badT > 5 && hypot(c.x - P.x, c.z - P.z) > 80 && !shown(c.x, c.z, P, 3, 2)) { c.bad = 0; c.hurt = 0; c.brk = 0; c.want = 0; c.see = 0; c.hush = 5; } return top; }
    if (c.pass) { const p = c.pass, w = p.who[0]; p.t += dt; const out = c.s < p.end; c.sig = out === p.o < 0 ? 2 : 1; if (p.wait > 0) { p.wait -= dt; take(.3, 0); return top; } if (c.rev > 0) { take(.3, 0); return top; } c.want = out ? p.o : 0; top = out ? 4.2 : 6; const i = k.cars.indexOf(c); if (i > 0 && k.cars[i - 1].s < c.s) { k.cars[i] = k.cars[i - 1]; k.cars[i - 1] = c; }
      if (!out && abs(c.off) < .15 || !onRoad) { c.pass = null; c.want = 0; } else if (abs(c.off) < .3 && (w === you ? you.v > 1 : !w.bad && w.v > .5) && c.s < p.end - half * 2 - 4) { c.pass = null; c.want = 0; } else if (p.t > 25 && c.v < .1 && !shown(c.x, c.z, P, 9, 4)) { hide(c); return 0; } }
    return top;
  }
  const waits = w => w === you ? you.still > 2.5 : w && w.bad && w.badT > 2 && w.v < .2;
  function patience(c, k, half, dt) { if (c.v > .3 || !waits(A.who) || c.bad || c.pass || c.bike || c.type === 'lrv' || c.pick || c.go) { c.bide = 0; return; } if (!c.bide) c.bide = -2 - toss() * 2.5; c.bide += dt; if (c.bide > 0 && tryT <= 0) { tryT = .25; c.bide = -.6; goRound(c, k, half, A.who); } }

  // What is parked rocks and settles, moves a hand's breadth or two at most, and now and then an alarm goes off: one at a time, never twice in a row
  const ROCK = Sim.rocks = [0, 1, 2, 3, 4].map(() => ({ s: null, r: 0, rv: 0, p: 0, pv: 0, br: 0, bp: 0, vx: 0, vz: 0, w: 0, t: 0 })), ALARM = { s: null, t: 0, rest: 0, last: true };
  function knockParked(s, dv, al, la, tw) {
    let q = null; for (const o of ROCK) if (o.s === s) q = o; if (!q) { for (const o of ROCK) if (!o.s && !q) q = o; if (!q) { q = ROCK[0]; for (const o of ROCK) if (o.t > q.t) q = o; still(q); } q.s = s; q.r = q.rv = q.p = q.pv = q.vx = q.vz = q.w = 0; q.br = s.roll || 0; q.bp = s.pitch || 0; } q.t = 0; const two = halfW(s.type) < .5, a = -sin(s.yaw), b = -cos(s.yaw), m = TYPES[s.type] > 6 ? 0 : two ? .3 : 1; q.rv += la * (two ? .1 : .30); q.pv += al * .13; q.vx += (a * al - b * la) * m; q.vz += (b * al + a * la) * m; q.w += tw * m;
    if (dv < .6 || two || TYPES[s.type] > 6 || ALARM.s === s) return; const last = ALARM.last; ALARM.last = false; if (!last && !ALARM.s && ALARM.rest <= 0 && toss() < .3) { ALARM.s = s; ALARM.t = 8 + toss() * 10; ALARM.last = true; s.alarm = 1; s.since = Sim.t + .35; s.sig = 3; if (Sim.onAlarm) Sim.onAlarm(s, 1); }
  }
  const still = o => { const s = o.s; if (s) { s.roll = o.br; s.pitch = o.bp; s.vx = s.vz = 0; if (Sim.onRock) Sim.onRock(s); o.s = null; } };
  function rocks(dt) {
    if (ALARM.rest > 0) ALARM.rest -= dt; if (ALARM.s && (ALARM.t -= dt) <= 0) { const s = ALARM.s; ALARM.s = null; ALARM.rest = 45; s.alarm = 0; s.sig = 0; if (Sim.onAlarm) Sim.onAlarm(s, 0); }
    for (const o of ROCK) { const s = o.s; if (!s) continue; o.t += dt; for (let t = dt; t > 1e-4; t -= .034) { const e = min(.034, t); o.rv += (-57 * o.r - 3.5 * o.rv) * e; o.r = clamp(o.r + o.rv * e, -.046, .046); o.pv += (-62 * o.p - 4 * o.pv) * e; o.p = clamp(o.p + o.pv * e, -.03, .03); }
      if (o.vx || o.vz || o.w) { const x = s.x, z = s.z, y = s.yaw, l = TYPES[s.type] / 2, w = halfW(s.type), B = s.box; s.x += o.vx * dt; s.z += o.vz * dt; s.yaw += o.w * dt; const hold = B ? B.l : 0; if (B) B.l = -9; let ok = free(s.x, s.z, s.yaw, l, w); if (B) B.l = hold; if (ok) for (const q of Sim.cars) if (q.link && meets(s.x, s.z, s.yaw, l + .04, w + .04, q, q.len / 2, halfW(q.type))) ok = false; if (!ok) { s.x = x; s.z = z; s.yaw = y; o.vx = o.vz = o.w = 0; } const n = hypot(o.vx, o.vz), m = max(0, n - 7 * dt) / (n || 1); o.vx *= m; o.vz *= m; o.w = sign(o.w) * max(0, abs(o.w) - 7 * dt); if (B) { B.x = s.x; B.z = s.z; B.fx = -sin(s.yaw); B.fz = -cos(s.yaw); } }
      s.vx = o.vx; s.vz = o.vz; s.roll = o.br + o.r; s.pitch = o.bp + o.p; if (o.t > 1 && !o.vx && !o.vz && abs(o.r) + abs(o.p) < 4e-4 && abs(o.rv) + abs(o.pv) < 3e-3) still(o); else if (Sim.onRock) Sim.onRock(s); }
  }

  // ---------- pedestrians
  // Each person has a point a step or two ahead to walk to, turns towards it at a human rate and moves only the way they
  // face, at the speed their legs show (q.k is the pace the animation plays at). Loops run round the blocks along the
  // pavement; the free width beside walls, posts and trees is worked out metre by metre the first time someone comes by.
  const BODY = .28, near2 = (x, z, a, b, c, d) => { const ex = c - a, ez = d - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1), 0, 1); return hypot(x - a - ex * t, z - b - ez * t); };
  let X = [], HEAT = new Map(), DOORS = [], roll = 0, stood = new Map(); const cell = (x, z) => floor(x / 12) * 1000 + floor(z / 12);
  function clearOf(x, z, r) { // no wall, post or parked car within r
    let ok = true; City.near(x, z, s => { if (ok && min(s[0], s[2]) < x + r && max(s[0], s[2]) > x - r && min(s[1], s[3]) < z + r && max(s[1], s[3]) > z - r && near2(x, z, s[0], s[1], s[2], s[3]) < r) ok = false; }); if (!ok) return false;
    City.nearPosts(x, z, p => { if (ok && hypot(p[0] - x, p[1] - z) < p[2] + r) ok = false; }); return ok && !byCar(x, z, r);
  }
  function byCar(x, z, r) { const l = close(cell(x, z)); for (let i = 0; i < l.length; i++) { const s = l[i]; if (inBox(x, z, s.x, s.z, s.fx, s.fz, s.l + r, s.w + r)) return true; } return false; }
  let block = new Map(); const close = k => { let l = block.get(k); if (l) return l; l = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = stood.get(k + i * 1000 + j); if (q) for (const s of q) if (!l.includes(s)) l.push(s); } block.set(k, l); return l; }; // what stands in a cell and the eight round it. To be emptied when something is added to stood
  const inBox = (x, z, bx, bz, fx, fz, l, w) => { const dx = x - bx, dz = z - bz; return abs(dx * fx + dz * fz) < l && abs(dx * fz - dz * fx) < w; };
  function band(L, i) { // free sideways range (+ is right of the loop's direction) at metre i, or null
    const n = L.free.length; i = ((i % n) + n) % n; let f = L.free[i]; if (f !== undefined) return f; const o = L.at(i / n * L.len).slice(), c = cos(o[2]), s = sin(o[2]), W = [], Q = []; City.near(o[0], o[1], q => { if (near2(o[0], o[1], q[0], q[1], q[2], q[3]) < 3.2) W.push(q); }); City.nearPosts(o[0], o[1], q => { if (hypot(q[0] - o[0], q[1] - o[1]) < 3.4 + q[2]) Q.push(q); });
    const T = Sim.rails.filter(R => R.within(o[0], o[1], 4.6)), K = Sim.lines.filter(q => q.P.near(o[0], o[1])[0] < 3.4); // walkers keep clear of a standing line
    const ok = u => { const x = o[0] + c * u, z = o[1] - s * u; for (const R of T) if (R.within(x, z, 1.95)) return false; if (!kerbed(x, z) || !City.open(x, z) || !kerbed(x + c * .3, z - s * .3) || !kerbed(x - c * .3, z + s * .3)) return false; for (const q of W) if (near2(x, z, q[0], q[1], q[2], q[3]) < BODY + .12) return false; for (const q of Q) if (hypot(q[0] - x, q[1] - z) < q[2] + BODY + .08) return false; for (const q of K) if (q.P.near(x, z)[0] < .5) return false; return !byCar(x, z, BODY); };
    let best = null, a = null; for (let u = -2.4; u <= 2.61; u += .2) { const y = u < 2.5 && ok(u); if (y && a === null) a = u; if (!y && a !== null) { const b = u - .2, w = b - a - (a > 0 ? a : b < 0 ? -b : 0) * .8; if (!best || w > best[2]) best = [a, b, w]; a = null; } } return L.free[i] = best && best[1] - best[0] >= 0 ? best : null;
  }
  Sim.band = band;
  // walls and posts near one person, looked up again only every couple of steps
  function gapFor(q, x, z) { if (q.line && q.line.room(x, z)) return 9; if (!q.seg || hypot(x - q.nx, z - q.nz) > 1.2) { q.nx = x; q.nz = z; q.seg = []; q.post = []; City.near(x, z, s => { if (near2(x, z, s[0], s[1], s[2], s[3]) < 2) q.seg.push(s); }); City.nearPosts(x, z, p => { if (hypot(p[0] - x, p[1] - z) < 2 + p[2]) q.post.push(p); }); q.veh = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of stood.get(cell(x + i * 12, z + j * 12)) || []) if (hypot(s.x - x, s.z - z) < s.l + 2.6) q.veh.push(s); } let g = 9; for (const s of q.veh) if (inBox(x, z, s.x, s.z, s.fx, s.fz, s.l + BODY, s.w + BODY)) return -1; for (const s of q.seg) g = min(g, near2(x, z, s[0], s[1], s[2], s[3])); for (const p of q.post) g = min(g, hypot(p[0] - x, p[1] - z) - p[2]); return g; }
  const apart7 = (p, q) => { for (let i = 0; i < 4; i += 2) for (let j = 0; j < 4; j += 2) { const x = q[j] - p[i], z = q[j + 1] - p[i + 1]; if (x * x + z * z < 49.1) return false; } return true; };
  function* crowdInit(d, n) {
    if (City.flood && !given) yield* City.flood(); given = null; yield;
    for (const L of Sim.lines = (window.Life && Life.lines) || []) L.P = new Path(L.path);
    const strip = l => { let a = 0, n = 0; for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length; a += l[i] * l[j + 1] - l[j] * l[i + 1]; n += hypot(l[j] - l[i], l[j + 1] - l[i + 1]); } return abs(a) / n < 500 && !park(C(l[0]), C(l[1])); }; // a median: nobody strolls along the middle of King Street or the Embarcadero
    Sim.loops = d.loops.filter(l => !strip(l)).map(l => { const p = []; for (let i = 0; i < l.length; i += 2) p.push([C(l[i]), C(l[i + 1])]); const L = new Path(p); L.free = new Array(max(1, Math.round(L.len))); L.doors = []; let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const q of p) { a = min(a, q[0]); b = max(b, q[0]); c = min(c, q[1]); e = max(e, q[1]); } L.box = [a, b, c, e]; return L; });
    // crosswalks: join pieces that carry on across an island, then find the kerb at both ends
    let P = (d.x || []).map(x => [C(x[0]), C(x[1]), C(x[2]), C(x[3])]); for (let again = true; again;) { again = false; out: for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) { if (i === j || apart7(P[i], P[j])) continue; for (const a of [P[i], [P[i][2], P[i][3], P[i][0], P[i][1]]]) for (const b of [P[j], [P[j][2], P[j][3], P[j][0], P[j][1]]]) { const l = hypot(b[0] - a[2], b[1] - a[3]); if (!(l < 7)) continue; const h = atan2(a[2] - a[0], a[3] - a[1]), g = atan2(b[2] - b[0], b[3] - b[1]); if (abs(wrap(h - g)) < .22 && (l < 1 || abs(wrap(atan2(b[0] - a[2], b[1] - a[3]) - h)) < .3)) { P = P.filter((q, k) => k !== i && k !== j); P.push([a[0], a[1], b[2], b[3]]); again = true; break out; } } } }
    yield; X = []; for (const [x1, z1, x2, z2] of P) { yield; const l = hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / l, uz = (z2 - z1) / l, road = u => !kerbed(x1 + ux * u, z1 + uz * u); let a = 0, b = l; if (road(0)) { while (a > -7 && road(a)) a -= .25; if (road(a)) continue; } else { while (a < l && !road(a)) a += .25; a -= .25; } if (road(l)) { while (b < l + 7 && road(b)) b += .25; if (road(b)) continue; } else { while (b > 0 && !road(b)) b -= .25; b += .25; } a -= .75; b += .75; if (b - a < 5) continue;
      let m = null; for (const o of [0, .7, -.7, 1.3, -1.3, 2, -2]) { let ok = true; for (let u = a; u <= b && ok; u += .4) for (const v of [-.95, 0, .95]) { const x = x1 + ux * u - uz * (o + v), z = z1 + uz * u + ux * (o + v); if (byCar(x, z, BODY + .1)) ok = false; else City.nearPosts(x, z, p => { if (hypot(p[0] - x, p[1] - z) < p[2] + BODY) ok = false; }); if (!ok) break; } if (ok) { m = o; break; } } if (m === null) continue; // step aside from a car parked on the stripes
      const w = { x: x1 + ux * a - uz * m, z: z1 + uz * a + ux * m, ux, uz, len: b - a, on: [], wait: [[], []], sig: null, ax: null, cars: [] }; w.busy = busy; X.push(w); }
    for (const k of [...Sim.links, ...J.flatMap(j => j.mv)]) { yield; k.xw = null; const path = k.L || k.P, off = k.L ? k.a : 0; for (const w of X) { const h = w.len / 2 + 3; if (path.far(w.x + w.ux * w.len / 2, w.z + w.uz * w.len / 2, h)) continue; const [q0, s0] = path.near(w.x + w.ux * w.len / 2, w.z + w.uz * w.len / 2, off, off + k.len, h); if (q0 > h) continue; for (let s = max(0, s0 - off - h); s < min(k.len, s0 - off + h); s += 2) { const p = k.at(s, ta), x = p[0], z = p[1], q = k.at(min(k.len, s + 2), tb), ex = q[0] - x, ez = q[1] - z, D = ex * w.uz - ez * w.ux; if (abs(D) < 1e-6) continue; const t = ((w.x - x) * w.uz - (w.z - z) * w.ux) / D, u = ((w.x - x) * ez - (w.z - z) * ex) / D; if (t < 0 || t >= 1 || u < 0 || u > w.len) continue; const e = { X: w, s: s + t * hypot(ex, ez), u }; (k.xw = k.xw || []).push(e); w.cars.push([k, e.s]); if (k.turn && (k.turn === 'S' || (!w.sig && e.s < 9))) { w.sig = k.j.s; w.ax = k.ax === 'x' ? 'z' : 'x'; } break; } } }
    for (const w of X) if (!w.sig) { const x = w.x + w.ux * w.len / 2, z = w.z + w.uz * w.len / 2, j = J.find(j => j.s.t < 2 && hypot(j.x - x, j.z - z) < 21); if (j) { w.sig = j.s; w.ax = abs(w.ux) > .7 ? 'x' : 'z'; } }
    for (const w of X) for (const e of [0, 1]) { yield; const x = w.x + w.ux * w.len * e, z = w.z + w.uz * w.len * e; let b = [6.5]; for (const L of Sim.loops) { if (x < L.box[0] - 7 || x > L.box[1] + 7 || z < L.box[2] - 7 || z > L.box[3] + 7) continue; const [q, s] = L.near(x, z); if (q < b[0]) b = [q, s, L]; } if (!b[2]) continue; b[2].at(b[1], tmp); let ok = true; for (let t = 0; t <= 1; t += .2) { const px = x + (tmp[0] - x) * t, pz = z + (tmp[1] - z) * t; if (!kerbed(px, pz) || !clearOf(px, pz, .2)) ok = false; } if (ok) b[2].doors.push({ w, e, d: b[1] }), w['end' + e] = { L: b[2], d: b[1] }; }
    for (const L of Sim.loops) L.doors = L.doors.filter(o => o.w.end0 && o.w.end1); Sim.X = X;
    // doors people go in and out of: open shops that a clear step joins to the pavement
    for (const L of Sim.loops) L.shops = []; const OPEN = /^(cafe|restaurant|bar|market|shop|salon|gym|hotel|gallery|bank|tech|office)$/; HEAT = new Map(); DOORS = [];
    for (const s of City.shops || []) { yield; const h = { cafe: 1, restaurant: .9, market: .8, bar: .6, hotel: .5, gym: .5, shop: .4 }[s.kind] || .22; if (!s.status) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) { const k = cell(s.x + i * 12, s.z + j * 12); HEAT.set(k, (HEAT.get(k) || 0) + h / (1 + abs(i) + abs(j))); }
      if (s.status || !OPEN.test(s.kind) || Sim.lines.some(L => hypot(L.x - s.x, L.z - s.z) < 9)) continue; const x = s.x + s.nx * .5, z = s.z + s.nz * .5; let b = [7]; for (const L of Sim.loops) { if (x < L.box[0] - 7 || x > L.box[1] + 7 || z < L.box[2] - 7 || z > L.box[3] + 7) continue; const [q, d] = L.near(x, z); if (q < b[0]) b = [q, d, L]; } if (!b[2] || !kerbed(x, z)) continue; b[2].at(b[1], tmp); let ok = true; for (let t = .15; t <= 1 && ok; t += .17) ok = clearOf(x + (tmp[0] - x) * t, z + (tmp[1] - z) * t, .22); if (ok) { const o = { x, z, d: b[1], L: b[2], yaw: atan2(-s.nx, -s.nz) }; b[2].shops.push(o); DOORS.push(o); } }
    Sim.doors = DOORS; if (window.Life && Life.late) Life.late(Sim.standing); for (const S of Sim.scenes = (window.Life && Life.scenes) || []) { S.on = false; S.cast = []; }
    for (const L of Sim.lines) { L.q = []; L.at = []; L.on = false; L.t = 6; L.more = 0; } roll = 0;
    Sim.peds = []; for (let i = 0; i < n; i++) Sim.peds.push({ i, who: i, talk: 0, pram: false, on: false, held: false, st: 'idle', x: 0, z: 0, yaw: 0, k: 1, dodge: 0, phone: false, cab: null, off_: 0, rode: 0, leave: false, L: null, d: 0, dir: 1, off: 0, v: 0, pace: 1, mode: 'loop', idle: 0, fear: 0, stuck: 0, home: null, w: null, e: 0, slot: 0, lat: 0, t: 0, u: 0, way: 0, hurry: 0, last: 0, side: 0, lost: 0, jam: 0, fs: 0, leap: 0, act: 0, at: 0, an: 0, nth: 0, ux: 0, uz: 0, far: 0, ox: 0, oz: 0, px: 0, pz: 0, wx: 0, wz: 0, cx: 0, cz: 0, from: 0, to: 0, rate: 1, alarm: 0, jolt: 0, much: 0, gaze: 0, gx: 0, gz: 0, follow: false, sign: 0, since: 0, lasts: 0, say: 0, when: 0, calm: 0, turnTo: false, nearer: false, jumped: 0, hush: 0, hx: 0, hz: 0, hk: 0, haz: 0, ease: 0, clip: null, scene: null, role: null, lead: null, mate: null, third: null, back: 0, flank: 0, door: null, line: null, act: null, spot: null, near: 0, turn: 0, seg: null, post: null, veh: null, nx: 0, nz: 0, stepT: undefined });
  }
  // is anyone on this crosswalk in the way of a vehicle that arrives at spot e after t seconds?
  function busy(e, t) { for (const q of this.on) { const r = (e.u - q.u) * q.way; if (r > -2.1 && r < 2.6 + 1.5 * min(t, 60)) return true; } return false; }
  function safe(w, q, P, need) { // before stepping off the kerb
    for (const [k, s] of w.cars) for (const c of k.cars) { const g = s - c.s - c.len / 2; if (g < c.v * c.v / 4.4 + 2.2 && g > -c.len - 1.2 && (c.v > .25 || g < .4)) return false; }
    for (const [k, s] of w.cars) if (k.turn) for (const c of k.from.cars) if (c.go && c.mv === k) { const g = k.from.len - c.s + s - c.len / 2; if (g < c.v * c.v / 4.4 + 2.2) return false; }
    const vx = -sin(P.yaw) * P.speed, vz = -cos(P.yaw) * P.speed; for (let t = 0; t <= 4; t += .5) { const dx = P.x + vx * t - w.x, dz = P.z + vz * t - w.z, u = dx * w.ux + dz * w.uz, v = abs(dx * w.uz - dz * w.ux); if (u > -2 && u < w.len + 2 && v < 3.4) return abs(P.speed) < .3 && v > 2.8; } return true;
  }
  const street = (dx, dz, P) => { const fx = -sin(P.yaw), fz = -cos(P.yaw), a = dx * fx + dz * fz; return a > -6 && abs(dx * fz - dz * fx) < 13 + a * .2; };
  // who is met where (models/cast.py; data/out_techfolk.md): runners along the water and King Street, the pushchair near the ballpark, the water and South Park, the road worker not in the park,
  // the cook by the kitchens. Everybody else works round here and is met everywhere
  const park = (x, z) => x > 10 && x < 232 && z > -196 && z < -124, bay = (x, z) => x > 430 || z > 205, SUITS = { 7: (x, z) => bay(x, z) ? 1 : .004, 17: (x, z) => bay(x, z) || park(x, z) ? 1 : .01, 6: (x, z) => park(x, z) || x > 640 ? .004 : 1, 12: (x, z) => min(1, .1 + (HEAT.get(cell(x, z)) || 0)) };
  // How many are out where: the share of the crowd that walks about, by place. SOURCED: 4th by the ballpark bridge counts about 580 people an hour in the evening, the waterfront 500 (city counts of
  // 2009 and 2010, data/out_real_truth.md); the step from there down to the alleys is assumed. RARE: who is seen only now and then, and more often where people live than between offices
  const homes = (x, z) => x > 300 || park(x, z), foot = (x, z) => { if (park(x, z)) return 1; if (x > 440 && z > 470 - x * .8) return 1; /* the promenade */ if (z > 205 || hypot(x + 285, z - 190) < 130) return 1; const D = min(abs(x - 276), abs(x), abs(x + 277)); if (D < 24 || abs(z - 131) < 20) return .92; if (abs(z + 61) < 20) return .8; if (abs(z + 256) < 20) return .62; return .5; };
  const RARE = { 6: () => .22, 13: () => .4, 5: (x, z) => homes(x, z) ? 1 : .4, 9: (x, z) => homes(x, z) ? 1 : .4, 12: () => .6 }, here = { x: 0, z: 0 }, apt = q => { const f = RARE[q.who % 18]; return !f || dice(q, here) <= f(here.x, here.z); }, dice = (q, P) => { const k = q.i * 73 + floor(P.x / 130) * 37 + floor(P.z / 130) * 91; return (k % 100 + 100) % 100 / 100; }; // the same answer for a person as long as one is about the same blocks
  // in the afternoon the way of two in three leads to the trains at 4th and King
  const homeward = (L, d, x, z) => { const e = hypot(x + 285, z - 200); if (e > 330 || e < 25 || x > 60) return 0; L.at((d + 6) % L.len, tb); return hypot(tb[0] + 285, tb[1] - 200) < e ? 1 : -1; };
  function place(q, P, far) {
    const go = far && abs(P.speed) > 3, R = go ? 113 : 88, N = Sim.loops.filter(L => P.x > L.box[0] - R && P.x < L.box[1] + R && P.z > L.box[2] - R && P.z < L.box[3] + R), near = N.map(L => L.len > 600 ? L.near(P.x, P.z)[1] : -1), T = N.reduce((a, L) => a + min(L.len, 2 * R), 0); q.on = false; leaveScene(q); part(q); const heavy = dense(P); if (!N.length || heavy && q.i > 15) return false;
    here.x = P.x; here.z = P.z; if (!apt(q)) return false; { let k = 0; for (const o of Sim.peds) if (o.on && !o.scene && !o.line) k++; if (k >= Math.round(Sim.peds.length * foot(P.x, P.z))) return false; }
    if (far && rnd() < .5 && DOORS.length && !q.pram && q.who % 18 !== 7) { const o = DOORS[floor(rnd() * DOORS.length)], r = hypot(o.x - P.x, o.z - P.z); if (r > 20 && r < 75 && (!go || street(o.x - P.x, o.z - P.z, P)) && !shown(o.x, o.z, P) && !Sim.peds.some(p => p !== q && p.on && hypot(p.x - o.x, p.z - o.z) < 1.2)) { quit(q); Object.assign(q, { L: o.L, d: o.d, dir: rnd() < .5 ? 1 : -1, off: (rnd() - .3) * 1.4, x: o.x, z: o.z, on: true, mode: 'out', st: 'walk', talk: 0, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: rnd() < .3, yaw: o.yaw, home: null, w: null, idle: 0, last: 4, t: 0 }); return true; } }
    for (let t = 0; t < (go ? 24 : far ? 12 : 60); t++) { let u = rnd() * T, j = 0; while (j < N.length - 1 && (u -= min(N[j].len, 2 * R)) >= 0) j++; const L = N[j]; let d = near[j] < 0 ? rnd() * L.len : ((near[j] + (rnd() * 2 - 1) * R * 1.1) % L.len + L.len) % L.len; /* of a long way round, the part that is near */ if (rnd() < .45 && L.doors.length) d = ((L.doors[floor(rnd() * L.doors.length)].d + (rnd() < .5 ? 5 : -5)) % L.len + L.len) % L.len; L.at(d, tmp); const dx = tmp[0] - P.x, dz = tmp[1] - P.z, r = hypot(dx, dz); if (r > R + 2 || r < (far ? 30 : 7)) continue; if (!heavy && !street(dx, dz, P) && rnd() < (go ? .95 : .78)) continue; /* rather along the street one looks down */ if (far && r < 82 && shown(tmp[0], tmp[1], P, 3, 2.5)) continue; if (rnd() > .3 + .3 * (HEAT.get(cell(tmp[0], tmp[1])) || 0)) continue; /* busier by the shops */ const fits = SUITS[q.who % 18]; if (fits && rnd() > fits(tmp[0], tmp[1])) continue; const b = band(L, Math.round(d)); if (!b) continue;
      const off = clamp((rnd() - .3) * 1.6, b[0], b[1]), dir = rnd() < .67 && homeward(L, d, tmp[0], tmp[1]) || (rnd() < .5 ? 1 : -1), f = clamp(off * dir, b[0], b[1]), x = tmp[0] + cos(tmp[2]) * f, z = tmp[1] - sin(tmp[2]) * f; if (Sim.peds.some(o => o !== q && o.on && (o.i - q.i) % 18 === 0 && hypot(o.x - x, o.z - z) < 26 || o !== q && o.on && hypot(o.x - x, o.z - z) < 1.1)) continue; /* the same figure is never seen twice in one place */
      quit(q); Object.assign(q, { L, d, dir, off, x, z, on: true, mode: 'loop', st: rnd() < .15 ? 'idle' : 'walk', talk: 0, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: rnd() < .4, yaw: tmp[2] + (dir < 0 ? PI : 0), home: null, w: null }); q.idle = q.st === 'idle' ? 6 + rnd() * 20 : 0; if (q.idle) q.yaw += (rnd() - .5) * 2.6; if (q.phone) q.pace *= .92; if (q.idle && rnd() < .45) pair(q); else if (!q.idle && !q.pram && q.who % 18 !== 7 && rnd() < .42) couple(q); return true; } return false;
  }
  function pair(q) { // two people who have stopped to talk
    const o = Sim.peds.find(o => !o.on && !o.held && (o.i - q.i) % 18 && !o.pram && o.who % 18 !== 7 && apt(o)); if (!o || q.pram) return; const a0 = q.yaw;
    for (const t of [0, .9, -.9, 1.8, -1.8, 2.7]) { const a = a0 + t, x = q.x - sin(a) * .98, z = q.z - cos(a) * .98; if (!open(x, z) || Sim.peds.some(e => e !== q && e !== o && e.on && hypot(e.x - x, e.z - z) < .8)) continue;
      quit(o); q.yaw = wrap(a); q.idle = 14 + rnd() * 24; q.talk = 1; q.phone = false; Object.assign(o, { L: q.L, d: q.d, dir: -q.dir, off: q.off, x, z, on: true, mode: 'loop', st: 'idle', talk: 1, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: false, yaw: wrap(a + PI), home: null, w: null, idle: q.idle + rnd() * 1.5 }); return; }
  }
  function couple(q) { // two who walk side by side, at one pace, and wait and cross together
    const o = Sim.peds.find(o => !o.on && !o.held && !o.scene && !o.line && (o.i - q.i) % 18 && !o.pram && o.who % 18 !== 7 && apt(o)); if (!o) return; quit(o); part(o); q.phone = false; q.pace = .9; q.mate = o; const s = rnd() < .5 ? 1 : -1, x = q.x + cos(q.yaw) * .72 * s, z = q.z - sin(q.yaw) * .72 * s;
    Object.assign(o, { L: q.L, d: q.d, dir: q.dir, off: q.off, x: open(x, z) ? x : q.x + sin(q.yaw), z: open(x, z) ? z : q.z + cos(q.yaw), on: true, mode: 'with', st: 'walk', talk: 0, pace: .9, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: false, yaw: q.yaw, home: null, w: null, idle: 0, lead: q, flank: s, back: 0 });
    if (rnd() < .34) { // three from one office: the third a step behind, between the two
      const t = Sim.peds.find(p => !p.on && !p.held && !p.scene && !p.line && !p.pram && p !== q && p !== o && (p.i - q.i) % 18 && (p.i - o.i) % 18 && ![5, 6, 7, 9, 12, 13].includes(p.who % 18)); const X = q.x + cos(q.yaw) * .36 * s + sin(q.yaw) * 1.05, Z = q.z - sin(q.yaw) * .36 * s + cos(q.yaw) * 1.05; if (!t || !open(X, Z) || Sim.peds.some(e => e.on && e !== q && e !== o && hypot(e.x - X, e.z - Z) < .8)) return;
      quit(t); part(t); q.third = t; Object.assign(t, { L: q.L, d: q.d, dir: q.dir, off: q.off, x: X, z: Z, on: true, mode: 'with', st: 'walk', talk: 0, pace: .9, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: false, yaw: q.yaw, home: null, w: null, idle: 0, lead: q, flank: s, back: 1 }); }
  }
  function part(q) { if (q.third) { join(q.third); q.third = null; } if (q.mate) { join(q.mate); q.mate = null; } if (q.lead) { if (q.back) q.lead.third = null; else q.lead.mate = null; q.lead = null; } }
  function join(q) { // off on their own, along the nearest pavement
    q.lead = null; q.clip = null; q.mode = 'loop'; let b = [1e9]; for (const L of Sim.loops) { if (q.x < L.box[0] - 12 || q.x > L.box[1] + 12 || q.z < L.box[2] - 12 || q.z > L.box[3] + 12) continue; const [r, d] = L.near(q.x, q.z); if (r < b[0]) b = [r, d, L]; } if (b[2]) { q.L = b[2]; q.d = b[1]; } else { for (const L of Sim.loops) { const [r, d] = L.near(q.x, q.z); if (r < b[0]) b = [r, d, L]; } q.L = b[2]; q.d = b[1]; } q.idle = 0; q.last = 3;
  }
  // ---------- scenes: life.js sets out places where people are doing something together (a table, a queue, a job) and which of the cast suit each part.
  // Whoever is free and out of sight takes the parts when the player comes near, so the scene is already going on when it comes into view.
  function leaveScene(q) { if (q.line) { for (const a of [q.line.q, q.line.at]) { const i = a.indexOf(q); if (i >= 0) a.splice(i, 1); } q.line = null; q.clip = null; } if (!q.scene) return; const S = q.scene, i = S.cast.indexOf(q); if (i >= 0) S.cast.splice(i, 1); if (!S.cast.length) S.on = false; q.scene = q.role = q.clip = null; }
  const dense = P => !!(window.Life && Life.dense && Life.dense(P.x, P.z)); // where the view is heavy already: fewer people, and not all of them in front
  function scenes(P, now) {
    const far = S => S.r * (street(S.x - P.x, S.z - P.z, P) ? 1 : 1.8);
    const n = Sim.peds.length * (dense(P) ? .62 : 1); let used = 0; for (const q of Sim.peds) if (q.scene || q.line) used++;
    for (const S of Sim.scenes) { S.r = hypot(S.x - P.x, S.z - P.z); if (S.on && S.r > (abs(P.speed) > 4 && !street(S.x - P.x, S.z - P.z, P) && S.parts.every(a => unseen(a.x, a.z, P)) ? 60 : 104)) for (const q of S.cast.slice()) { leaveScene(q); q.on = false; } }
    for (const S of Sim.scenes.filter(S => !S.on && S.r < (now ? 84 : 98)).sort((a, b) => (b.first || 0) - (a.first || 0) || far(a) - far(b))) { /* what lies ahead first */
      if (used + S.need > n * .68) break; if (!now && S.r < 84 && S.parts.some(a => shown(a.x, a.z, P))) continue; const got = [];
      for (const a of S.parts) { if (used + got.length >= n * .7) break; const q = Sim.peds.find(q => !q.held && !q.scene && !q.line && !got.some(g => g[0] === q) && (!a.who || a.who.includes(q.who % 18)) && (!q.on || now || hypot(q.x - P.x, q.z - P.z) > 84 || unseen(q.x, q.z, P))); if (q) got.push([q, a]); else if (got.length < S.need) break; } if (got.length < S.need) continue;
      S.on = true; for (const [q, a] of got) { quit(q); part(q); Object.assign(q, { x: a.x, z: a.z, yaw: a.yaw, on: true, mode: 'scene', scene: S, role: a, clip: a.clip || null, st: 'idle', talk: 0, idle: 0, phone: false, k: 1, v: 0, dodge: 0, fear: 0, stuck: 0, lost: 0, home: null, w: null, seg: null }); S.cast.push(q); used++; }
    }
  }
  // ---------- a line at a counter (life.js: Life.lines). Its path runs from the counter outwards; everybody has a place on it and closes up when the first one has ordered.
  // Whoever has ordered steps aside, waits, takes the cup and goes. The line fills up again with people who come walking by.
  const STEP = .84, spotAt = (L, k) => min(L.P.len, k ? L.gap + (k - 1) * STEP : 0), FREEHAND = [0, 4, 5, 8, 9, 10, 13, 14, 15];
  const ticket = (q, k) => { q.act = q.phone ? 'phone' : k % 3 === 1 ? 'wait' : null; q.turn = ((q.i * 7 + k * 5) % 9 / 8 - .5) * 1.0; };
  function fill(L, P) {
    const want = min(L.want, floor(Sim.peds.length * .48)); let k = 0; for (const w of L.who) { if (k >= want) break; const q = Sim.peds.find(q => !q.held && !q.scene && !q.line && q.who % 18 === w && (!q.on || unseen(q.x, q.z, P))); if (!q) continue; quit(q); part(q); L.P.at(spotAt(L, k), tmp); Object.assign(q, { x: tmp[0], z: tmp[1], yaw: tmp[2] + PI, on: true, mode: 'line', line: L, scene: null, role: null, clip: null, st: 'idle', talk: 0, idle: 0, phone: [2, 3, 12, 16].includes(w), k: 1, v: 0, dodge: 0, fear: 0, stuck: 0, lost: 0, home: null, w: null, seg: null, t: 0, near: k }); ticket(q, k); L.q.push(q); k++; }
    L.on = true; L.t = 7; L.more = 5; const D = window.Animals && Animals.debug && Animals.debug.dogs, o = L.q.find((q, i) => i > 4 && FREEHAND.includes(q.who % 18)), g = L.dog = D && o && (D.find(g => g.name === 'dog_doodle') || D[0]); if (g) { g.ped = o; g.px = 1e6; } // one of them has a dog along
  }
  const hound = q => { const D = window.Animals && Animals.debug && Animals.debug.dogs; return D && D.find(g => g.ped === q); };
  function counters(dt, P) {
    for (const L of Sim.lines) { const r = hypot(L.x - P.x, L.z - P.z); if (L.on && r > 112) { for (const q of [...L.q, ...L.at]) { leaveScene(q); q.on = false; } L.on = false; continue; } if (!L.on) { if (r < 99 && (r > 88 || masked(L.x, L.z, 7, 3) || unseen(L.x, L.z, P))) fill(L, P); continue; }
      if (L.dog) for (const q of L.q) { const g = hound(q); if (g && g !== L.dog) { g.ped = null; g.e.enabled = g.vis = false; } } // one dog in the line is enough
      if ((L.t -= dt) < 0) { const q = L.q[0]; if (q && q.v < .1 && L.at.length < L.pick.length && hypot(q.x - L.path[0][0], q.z - L.path[0][1]) < .4 && (L.q.length > 9 || Sim.peds.length < 18)) { L.q.shift(); q.spot = L.pick.find(a => !L.at.some(o => o.spot === a)); L.at.push(q); q.mode = 'pick'; q.t = 9 + rnd() * 8; q.clip = null; L.t = 9 + rnd() * 9; } else L.t = 2; }
      if ((L.more -= dt) < 0) { L.more = 2.5; if (L.q.length < min(L.want, floor(Sim.peds.length * .48))) { L.P.at(spotAt(L, L.q.length), tmp); let b = null, d = 17; for (const q of Sim.peds) { if (!q.on || q.held || q.mode !== 'loop' || q.mate || q.pram || q.last > 0 || q.fear > 0 || !L.from(q.x, q.z) || hound(q)) continue; const e = hypot(q.x - tmp[0], q.z - tmp[1]); if (e < d) { d = e; b = q; } } if (!b && L.door && (r > 60 || !shown(L.door[0], L.door[1], P)) && !Sim.peds.some(q => q.on && hypot(q.x - L.door[0], q.z - L.door[1]) < 1)) { b = Sim.peds.find(q => !q.held && !q.scene && !q.line && !q.mate && !q.lead && !q.pram && q.who % 18 !== 7 && !hound(q) && (!q.on || unseen(q.x, q.z, P) || hypot(q.x - P.x, q.z - P.z) > 82)); if (b) Object.assign(b, { x: L.door[0], z: L.door[1], yaw: L.door[2], on: true, v: 0, seg: null, fear: 0, stuck: 0, st: 'idle' }); } /* down from the office upstairs */ if (b) { quit(b); b.mode = 'line'; b.line = L; b.idle = b.t = 0; ticket(b, L.q.length); L.q.push(b); b.near = L.q.length - 1; L.more = 6 + rnd() * 6; } } }
    }
  }
  function queue(q, dt, base) { // keep one's place
    const L = q.line, k = L.q.indexOf(q); if (k !== q.near) { q.near = k; q.t = .35 + k * .22 + rnd() * .5; } L.P.at(spotAt(L, k), tmp); const x = tmp[0], z = tmp[1], on = tmp[2] + PI, e = hypot(x - q.x, z - q.z); if ((q.t -= dt) > 0 && e < 1.6) { W.face = on + q.turn * .5; return; }
    if (e > (q.v > 0 ? .06 : .16)) { W.tx = x; W.tz = z; W.go = clamp(e * 1.4, .32, base * (e > 2 ? .95 : .62)); q.clip = null; return; }
    // two who came together turn to each other; the others look ahead, at a phone or up the street
    const p = k % 5 === 2 ? L.q[k + 1] : k % 5 === 3 ? L.q[k - 1] : null; W.turn = 2.4; if (p && p.v < .1 && hypot(p.x - q.x, p.z - q.z) < 1.3) { W.face = atan2(q.x - p.x, q.z - p.z); if (q.v === 0) q.clip = floor(Sim.t / 7 + k) % 2 === (k % 5 === 2 ? 0 : 1) ? 'talk' : null; return; }
    W.face = on + (k ? q.turn : 0); if (q.v === 0) q.clip = k ? q.act : floor(Sim.t / 5) % 2 ? 'talk' : null;
  }
  function pickup(q, dt, base) { // step aside, wait, take the cup from the counter, leave the way one came in
    const a = q.spot, L = q.line; if (q.t < 0) { q.t -= dt; const g = L.out[q.near]; W.tx = g[0]; W.tz = g[1]; W.go = base * .8; if (hypot(g[0] - q.x, g[1] - q.z) < .4 && ++q.near >= L.out.length || q.t < -14) { leaveScene(q); join(q); q.last = 6; q.phone = false; const far = s => { q.L.at((q.d + s + q.L.len) % q.L.len, tmp); return hypot(tmp[0] - L.x, tmp[1] - L.z); }; q.dir = far(4) > far(-4) ? 1 : -1; } return; }
    if (hypot(a.x - q.x, a.z - q.z) > .22) { W.tx = a.x; W.tz = a.z; W.go = base * .55; q.clip = null; return; } W.face = a.yaw; q.t -= dt; q.clip = q.t > 2.2 ? q.act : q.t > .5 ? 'reach' : null; if (q.t < 0) { q.near = 0; q.t = -.01; }
  }
  function quit(q) { if (q.w) { let i = q.w.on.indexOf(q); if (i >= 0) q.w.on.splice(i, 1); for (const a of q.w.wait) { i = a.indexOf(q); if (i >= 0) a.splice(i, 1); } } q.w = null; }
  const open = (x, z, anyGround) => (anyGround || kerbed(x, z)) && City.open(x, z) && clearOf(x, z, BODY);

  // ---------- people and the player's car. They hear it and look; who stands in its way steps back, hurries on, or at the last moment jumps clear (how that looks: folk.js); then they have a word to say about it.
  // Nobody is ever touched: each person's way is tried against where the car will be, picture by picture. Only where a human being cannot make it any more the car brakes by itself (Sim.care, read by car.js), as such cars do.
  // Human measures: a start after .22 to .34 s, a decision after .35 to 1.2 s, later with a phone in hand; up to 14 m/s2 in a jump (data/out_feel_folk.md).
  const SEE = 24, EACH = .11, ROAD = new Float64Array(SEE * 4), HALF = [2.28, .95], car = { v: 0, dir: .5, bend: 0, yaw: .5, w: 0, x: 1e9, z: 0, a: 0, loud: 0, knock: -1, wish: 0, plans: 0, quiet: 0 }, C_ = { act: 1, an: .5, far: .5, ux: .5, uz: .5, ox: .5, oz: .5, cx: .5, cz: .5 }, at_ = { x: .5, z: .5 }, HIT = { t: 9.5, b: .5, i: 0 };
  const near_ = { n: 0, seg: [], m: 0, post: [], x: 0, z: 0 }, putSeg = s => { if (near2(near_.x, near_.z, s[0], s[1], s[2], s[3]) < 3.6) near_.seg[near_.n++] = s; }, putPost = p => { if (hypot(p[0] - near_.x, p[1] - near_.z) < 3.6 + p[2]) near_.post[near_.m++] = p; }; // walls and posts round one person
  Sim.care = 0; Sim.cry = 0; Sim.cries = Array.from({ length: 4 }, () => ({ t: 0, x: 0, z: 0, who: 0, kind: 'land', g: 0 })); const cries = (q, kind, g) => { const c = Sim.cries[Sim.cry++ % 4]; c.t = Sim.t; c.x = q.x; c.z = q.z; c.who = q.who; c.kind = kind; c.g = g; };
  // where the car will be: 2.6 s ahead, along the bend it is in, turning as it turns, braking as it brakes
  function forecast(dt, P) {
    const c = car, vx = P.vx === undefined ? -sin(P.yaw) * P.speed : P.vx, vz = P.vz === undefined ? -cos(P.yaw) * P.speed : P.vz, v = hypot(vx, vz), dir = v > .3 ? atan2(vx, vz) : c.dir, new_ = hypot(P.x - c.x, P.z - c.z) > v * dt + 1.5, k = min(1, dt * 11);
    if (new_ || !(dt > 0)) { c.bend = c.w = c.a = 0; } else { c.w += (clamp(wrap(P.yaw - c.yaw) / dt, -4, 4) - c.w) * k; c.bend += ((v > 1.5 ? clamp(wrap(dir - c.dir) / dt, -3, 3) : c.w) - c.bend) * k; c.a += (clamp((c.v - v) / dt, 0, 11) - c.a) * min(1, dt * 7); } c.x = P.x; c.z = P.z; c.yaw = P.yaw; c.dir = dir; c.v = v; c.loud += (clamp(P.noise || 0, 0, 1) - c.loud) * min(1, dt * 6);
    let x = P.x, z = P.z, d = dir, y = P.yaw, u = v; for (let i = 0; i < SEE; i++) { const o = i * 4; ROAD[o] = x; ROAD[o + 1] = z; ROAD[o + 2] = -sin(y); ROAD[o + 3] = -cos(y); const t = i * EACH, f = t < .8 ? 1 : max(0, 1 - (t - .8) / .9); d += c.bend * f * EACH * .5; x += sin(d) * u * EACH; z += cos(d) * u * EACH; d += c.bend * f * EACH * .5; y += c.w * f * EACH; if (c.a > 1.5) u = max(0, u - c.a * .85 * EACH); }
    c.wish = 0; c.plans = 2; c.quiet = max(0, c.quiet - dt);
  }
  const gapTo = (i, x, z) => { const o = i * 4, dx = x - ROAD[o], dz = z - ROAD[o + 1], a = abs(dx * ROAD[o + 2] + dz * ROAD[o + 3]) - HALF[0], b = abs(dx * ROAD[o + 3] - dz * ROAD[o + 2]) - HALF[1]; return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : max(a, b); }; // from a point to the car's outline at moment i, less than nothing inside
  const gapAt = (t, x, z) => { const u = min(SEE - 1.001, t / EACH), i = u | 0, f = u - i, o = i * 4, g = 1 - f, fx = ROAD[o + 2] * g + ROAD[o + 6] * f, fz = ROAD[o + 3] * g + ROAD[o + 7] * f, dx = x - ROAD[o] * g - ROAD[o + 4] * f, dz = z - ROAD[o + 1] * g - ROAD[o + 5] * f, a = abs(dx * fx + dz * fz) - HALF[0], b = abs(dx * fz - dz * fx) - HALF[1]; return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : max(a, b); }, FINE = [0, .03, .06, .09, .12, .16, .20, .24, .28, .33, .38, .43, .48, .54, .60, .66, .73, .80, .88, .97, 1.07, 1.18, 1.3, 1.45, 1.6, 1.8, 2.0, 2.2, 2.4]; // the same for any moment
  // when does it reach somebody who goes on at (vx, vz)? HIT.t: seconds, 9 for never. m: how near counts
  function reach(x, z, vx, vz, m) { HIT.t = 9; HIT.i = -1; const R = car.v * 2.6 + 6 + hypot(vx, vz) * 2.6; if (hypot(x - car.x, z - car.z) > R) return 9; for (let i = 0; i < SEE; i++) if (gapTo(i, x + vx * i * EACH, z + vz * i * EACH) < m) { HIT.i = i; return HIT.t = i * EACH; } return 9; }
  // is there room to stand at (x, z)?
  function foothold(q, x, z, r = BODY) { // r: less for somebody who presses against a wall
    for (let i = 0; i < near_.n; i++) { const s = near_.seg[i]; if (near2(x, z, s[0], s[1], s[2], s[3]) < r - .02) return false; } for (let i = 0; i < near_.m; i++) { const p = near_.post[i]; if (hypot(p[0] - x, p[1] - z) < p[2] + r - .04) return false; } if (byCar(x, z, r)) return false; if (!(q.line && q.line.room(x, z)) && !City.open(x, z)) return false; return abs(City.ground(x, z) - near_.y) < .42;
  }
  function crowded(q, x, z) { let w = 0; for (const o of Sim.peds) { if (o === q || !o.on) continue; const X = o.act ? o.px : o.x, Z = o.act ? o.pz : o.z, dx = X - x, dz = Z - z; if (dx < .8 && dx > -.8 && dz < .8 && dz > -.8) { const l = hypot(dx, dz); if (l < .46) return 9; if (l < .8) w += (.8 - l) * 2; } } for (const c of Sim.cars) if (c.link && abs(c.x - x) < 14 && abs(c.z - z) < 14 && inBox(x, z, c.x, c.z, -sin(c.yaw), -cos(c.yaw), c.len / 2 + .3 + min(6, c.v * .8), halfW(c.type) + BODY + .1)) return 9; return w; }
  function around(q) { near_.n = near_.m = 0; near_.x = q.x; near_.z = q.z; near_.y = City.ground(q.x, q.z); City.near(q.x, q.z, putSeg); City.nearPosts(q.x, q.z, putPost); }
  // the best way out: sixteen directions, a few steps or a jump, near or far. Tried against the car's way, walls, posts, vehicles and other people. rate: how hurried
  const STRIDE = [.5, .85, 1.25, 1.7], LEAP = [1.15, 1.5, 1.9, 2.3], BEST = { c: .5, kind: 0, ux: .5, uz: .5, far: .5, rate: .5, hit: false };
  function escape(q, tc, wx, wz) {
    around(q); const vx = -sin(q.yaw) * q.v, vz = -cos(q.yaw) * q.v, onRoad = !kerbed(q.x, q.z), B = BEST, c = C_; B.c = 1e9; B.kind = 0; c.ox = q.x; c.oz = q.z; c.cx = vx; c.cz = vz;
    for (let rate = 1; rate < 1.7; rate += .3) { // more hurried only if nothing else helps
      for (let k = 0; k < 16; k++) { /* a pram goes ahead or back, not across */ const g = k * PI / 8 + car.dir, ux = sin(g), uz = cos(g); c.ux = ux; c.uz = uz; let open_ = 0; const turn = ux * -sin(q.yaw) + uz * -cos(q.yaw);
        for (let n = 0; n < 8; n++) { const jump = n > 3; if (q.pram && (jump || abs(turn) < .5)) continue; const D = jump ? LEAP[n - 4] : STRIDE[n] * (q.pram ? 1.35 : 1); if (!jump && !q.pram && (rate > 1 || tc < .5 || n === 3 && tc < 1.5) || jump && tc > 1.45) continue; let cost = D * .7 + (jump ? .9 : 0) - turn * .12 + (rate - 1) * 3 - (ux * wx + uz * wz) * .7; if (cost >= B.c) continue;
          c.act = jump ? 2 : 1; c.far = D; c.an = jump ? Folk.air(D) : Folk.steps(D, 0); if (D > open_) { let ok = true; for (let e = open_ + .3; e < D + .29; e += .3) { const l = min(e, D); if (!foothold(q, q.x + ux * l + vx * .13 * min(1, l * 2), q.z + uz * l + vz * .13 * min(1, l * 2))) { ok = false; break; } } if (!ok) break; open_ = D; }
          const T = Folk.span(c.act, c.an) / rate; let hit = 0, least = 9; for (let i = 0; i < FINE.length; i++) { const t = FINE[i]; Folk.at(c, min(t, T) * rate, at_); const e = gapAt(t, at_.x, at_.z) - BODY; if (e < .08) hit += .5 + min(1, .08 - e); if (e < least) least = e; if (t > T + 1.1) break; }
          cost += hit * 14 - clamp(least, 0, .55) * 1.6; if (cost >= B.c) continue; Folk.at(c, 99, at_); cost += crowded(q, at_.x, at_.z); if (!onRoad && !kerbed(at_.x, at_.z)) cost += 1.1; if (cost < B.c) { B.c = cost; B.kind = c.act; B.ux = ux; B.uz = uz; B.far = D; B.rate = rate; B.hit = hit > 0; } } }
      if (B.kind && !B.hit) break; }
    return B.kind > 0;
  }
  // somebody begins to move out of the clip they were in
  function begin(q, kind, ux, uz, D, to, rate, alarm) {
    q.cx = -sin(q.yaw) * q.v; q.cz = -cos(q.yaw) * q.v; if (q.act) { Folk.at(q, q.at, at_); const x = at_.x, z = at_.z; Folk.at(q, q.at + .02, at_); q.cx = (at_.x - x) * 50 * q.rate; q.cz = (at_.z - z) * 50 * q.rate; } q.act = kind; q.at = 0; q.nth++; q.ox = q.x; q.oz = q.z; q.ux = ux; q.uz = uz; q.far = D; q.from = q.yaw; q.to = to; q.rate = rate; q.alarm = alarm; q.an = kind === 2 ? Folk.air(D) : Folk.steps(D, wrap(to - q.yaw)); Folk.at(q, 99, at_); q.px = at_.x; q.pz = at_.z; q.wx = q.x; q.wz = q.z; q.v = 0; q.st = 'idle'; q.k = 1; q.dodge = 0; q.jam = 0; q.idle = 0; q.talk = 0; if (kind === 2) q.jumped++;
    if (q.mode === 'scene' || q.mode === 'line' || q.mode === 'pick' || q.mode === 'in' || q.mode === 'out') { leaveScene(q); part(q); join(q); } q.clip = null;
  }
  const jolt = (q, much, x, z) => { if (q.jolt > .55) return; q.jolt = 1; q.much = much; if (!(q.gaze > 0)) { q.gx = x; q.gz = z; } };
  const watch = (q, s) => { q.gaze = max(q.gaze, s); q.follow = true; }; // the car, wherever it goes
  // on the way: along the line that folk.js knows, picture by picture. Returns true while it lasts
  function moving(q, dt, P) {
    if (hypot(q.x - q.wx, q.z - q.wz) > .7) { q.act = 0; return false; } /* was put somewhere else */ const was = q.at; q.at += dt * q.rate; Folk.at(q, q.at, at_); q.x = q.wx = at_.x; q.z = q.wz = at_.z; const T = Folk.span(q.act, q.an); if (q.to !== q.from) { const u = min(1, q.at / T); q.yaw = wrap(q.from + wrap(q.to - q.from) * u * u * u * (10 - 15 * u + 6 * u * u)); } if (q.w && q.mode === 'cross') q.u = clamp((q.x - q.w.x) * q.w.ux + (q.z - q.w.z) * q.w.uz, 0, q.w.len);
    if (q.act === 2 && was < .28 + q.an && q.at >= .28 + q.an) cries(q, 'land', min(1, q.far / 2)); q.fear = .3;
    // will it do? else once more, from where the feet are, and the car brakes
    const T1 = T / q.rate; let hit = -1; if (car.v > .7) for (let i = 0; i < FINE.length; i++) { const t = q.at / q.rate + FINE[i]; Folk.at(q, min(t, T1) * q.rate, at_); if (gapAt(FINE[i], at_.x, at_.z) - BODY < .03) { hit = FINE[i]; break; } }
    if (hit >= 0) { const t = hit; if (t < 1.1) wish(t, q); if (car.plans > 0 && (q.act === 1 ? q.at > (q.pram ? .55 : .16) && t < 1.2 : q.at > .28 + q.an + (t < .7 ? .03 : .16) && t < 1.4)) { car.plans--; if (escape(q, t, q.ux * .5, q.uz * .5) && (!BEST.hit || t < .5)) begin(q, BEST.kind, BEST.ux, BEST.uz, BEST.far, q.yaw, BEST.rate, 1); } }
    if (hit >= 0 && hit < .4) slip(q, dt); if (q.act && q.at > T + .02) { const jumped = q.act === 2, urgent = q.alarm > .3; q.act = 0; if (urgent) after(q, jumped); } return true;
  }
  // the last tenths of a second: what is missing to the side is added to the stride or the flight, a little each picture, as long as there is ground
  function slip(q, dt) {
    if (car.v < .7) return; for (let i = 0; i < 10; i++) { const t = max(FINE[i], dt), u = min(SEE - 2, t / EACH), k = u | 0, o = k * 4, f = u - k, g = 1 - f; if (q.act) Folk.at(q, q.at + t * q.rate, at_); else { at_.x = q.x - sin(q.yaw) * q.v * t; at_.z = q.z - cos(q.yaw) * q.v * t; } if (gapAt(t, at_.x, at_.z) >= BODY + .05) continue;
      const fx = ROAD[o + 2] * g + ROAD[o + 6] * f, fz = ROAD[o + 3] * g + ROAD[o + 7] * f, dx = at_.x - ROAD[o] * g - ROAD[o + 4] * f, dz = at_.z - ROAD[o + 1] * g - ROAD[o + 5] * f, a = dx * fx + dz * fz, b = dx * fz - dz * fx, A = HALF[0] + BODY + .06 - abs(a), B = HALF[1] + BODY + .06 - abs(b); around(q); const sa = a >= 0 ? 1 : -1, sb = b >= 0 ? 1 : -1, first = A < B * .6 ? 0 : 1;
      for (let n = 0; n < 4; n++) { const side = (n + first) & 1, back = n > 1 ? -1 : 1, d = side ? (back > 0 ? B : 2 * HALF[1] + 2 * BODY + .12 - B) : back > 0 ? A : 2 * HALF[0] + 2 * BODY + .12 - A, l = min(d, min(5.5, d / t) * dt), ux = side ? fz * sb * back : fx * sa * back, uz = side ? -fx * sb * back : fz * sa * back; if (n && d / t > 9 || !foothold(q, q.x + ux * (l + .03), q.z + uz * (l + .03), .15) || !foothold(q, q.x + ux * d * .7, q.z + uz * d * .7, .15)) continue; q.x += ux * l; q.z += uz * l; q.wx = q.x; q.wz = q.z; q.ox += ux * l; q.oz += uz * l; q.px += ux * l; q.pz += uz * l; return; } return; }
  }
  const wish = (t, q) => { const v = car.v, d = max(.3, v * t - .2); car.wish = max(car.wish, clamp(v * v / (2 * d) / 6.5, .4, 1)); };
  // what follows: a breath, a look after the car, and what one thinks of it. This is San Francisco: many just look
  function after(q, jumped) { const m = rnd(); q.calm = (jumped ? 1.6 : .7) + rnd() * 1.9; watch(q, q.calm + 1 + rnd() * 1.5); q.last = max(q.last, 3); q.turnTo = rnd() < (jumped ? .8 : .35); q.say = jumped ? (m < .26 ? 1 : m < .38 ? 2 : m < .56 ? 3 : m < .72 ? 4 : HOLDS[q.who % 18] && m < .9 ? 5 : 0) : m < .10 ? 1 : m < .24 ? 3 : m < .30 ? 6 : 0; q.when = .25 + rnd() * .6; }
  const HOLDS = { 2: 1, 3: 1, 12: 1, 16: 1 }, LASTS = [0, 1.7, 1.5, 1.9, 2.1, 5.5, 1.6]; // who has a phone in hand; how long each gesture takes
  // a loud crash: heads turn to the place, some stop, some take a step nearer, some film
  function crashes(P) {
    const K = P.knocks; if (!K) return; if (car.knock < 0 || P.knock < car.knock) car.knock = P.knock; for (; car.knock < P.knock; car.knock++) { const k = K[car.knock % K.length], loud = max(abs(k.dv), abs(k.v) * .7); if (!(loud > 1.8) || k.what === 'kerb') continue; const R = min(48, 7 + loud * 6); for (const q of Sim.peds) { if (!q.on || q.act) continue; const d = hypot(q.x - k.x, q.z - k.z); if (d > R || q.hush > 0 || q.gaze > 2 && !q.follow) continue; q.hush = .13 + d / 340 + rnd() * .22 + (q.phone ? .15 : 0); q.hx = k.x; q.hz = k.z; q.hk = loud * (1 - .6 * d / R); } }
  }
  function hushed(q, dt) { if ((q.hush -= dt) > 0) return; q.hush = 0; const d = hypot(q.hx - q.x, q.hz - q.z), near = 1 - min(1, d / 40), still = q.v < .1; q.follow = false; q.gx = q.hx; q.gz = q.hz; q.gaze = 1.8 + rnd() * 2 + q.hk * .45; if (q.hk > 2.2 && d < 26) jolt(q, clamp(q.hk / 6, .35, 1), q.hx, q.hz); if (q.scene || q.line || q.pram || q.mode === 'cross' || q.mode === 'home') return; if (still || rnd() < .25 + .5 * near) { q.calm = max(q.calm, q.gaze * (.6 + rnd() * .5)); q.turnTo = true; q.when = .5 + rnd() * .9; q.nearer = q.hk > 3 && d > 7 && rnd() < .3; q.say = HOLDS[q.who % 18] && q.hk > 2.5 && rnd() < .75 ? 5 : q.hk > 4 && d < 16 && rnd() < .18 ? 3 : 0; } }
  // standing there after a fright, or because something happened: turn round in small steps, then the gesture
  function standing(q, dt) { q.calm -= dt; q.when -= dt; W.go = 0; W.face = NaN; if (q.v > .05) return; const dx = q.gx - q.x, dz = q.gz - q.z, h = atan2(-dx, -dz), off = wrap(h - q.yaw); if (q.turnTo && q.gaze > .4 && q.when < .1) { q.turnTo = false; if (abs(off) > .75) { const l = hypot(dx, dz) || 1, D = q.nearer ? .55 : 0, ok = D && open(q.x + dx / l * D, q.z + dz / l * D) && crowded(q, q.x + dx / l * D, q.z + dz / l * D) < 1; const s = q.say, w = q.calm; begin(q, 1, dx / l, dz / l, ok ? D : 0, wrap(q.yaw + clamp(off, -2.6, 2.6) * .85), .86, .12); q.say = s; q.calm = w; q.when = .2; q.nearer = false; return; } }
    if (q.say && q.when < 0 && !q.turnTo && abs(off) < 1.7) { q.sign = q.say; q.say = 0; q.since = 0; q.lasts = LASTS[q.sign] * (.9 + rnd() * .3); q.calm = max(q.calm, q.lasts * .85); if (q.sign === 1 && car.quiet <= 0) { car.quiet = 3; cries(q, 'hey', .8); } } }
  // the whole of it for one person: false if they may go on as they were. W is what they were about to do
  function wary(q, dt, P, r, base) {
    if (q.jolt > 0) q.jolt = max(0, q.jolt - dt / .95); if (q.gaze > 0) { q.gaze -= dt; if (q.follow) { q.gx = P.x; q.gz = P.z; } } if (q.sign > 0 && (q.since += dt) > q.lasts) q.sign = 0; if (q.hush > 0) hushed(q, dt); if (q.act && moving(q, dt, P)) return true;
    const v = car.v, own = max(q.v, W.go > 0 ? min(W.go, base) * .8 : 0), h = W.go > 0 ? atan2(W.tx - q.x, W.tz - q.z) : 0, ux = W.go > 0 ? sin(h) : -sin(q.yaw), uz = W.go > 0 ? cos(h) : -cos(q.yaw), R = v * 2.6 + 6; q.ease = max(0, q.ease - dt);
    if (v < .6 || r > R) { q.haz = max(0, q.haz - dt * 2); if (r < 34) hear(q, dt, P, r); if (q.calm > 0) standing(q, dt); return false; }
    const m = BODY + .14, pram = q.pram, tm = reach(q.x, q.z, ux * own, uz * own, m), t2 = pram ? min(tm, reach(q.x - sin(q.yaw) * .8, q.z - cos(q.yaw) * .8, ux * own, uz * own, m + .3)) : tm, tc = t2;
    if (tc > 8) { q.haz = max(0, q.haz - dt * 2); hear(q, dt, P, r); // it goes by: how near?
      if (q.calm > 0) standing(q, dt); if (v > 4 && q.ease <= 0 && r < v * .8 + 4 && !pram) { const t = reach(q.x, q.z, ux * own, uz * own, m + .75); if (t < .75) { q.ease = 3.5 + rnd() * 3; const e = hypot(P.x - q.x, P.z - q.z) || 1; watch(q, 1.2 + rnd() * 1.6); jolt(q, clamp(.25 + v / 26 + car.loud * .3, .3, .9), P.x, P.z); if (!q.scene && !q.line && !q.held && q.mode !== 'cross' && rnd() < .55 && car.plans > 0) { car.plans--; if (escape(q, 9, 0, 0) && BEST.kind === 1 && BEST.far < .9) begin(q, 1, BEST.ux, BEST.uz, BEST.far, q.yaw, 1, .55); } } } return q.act > 0; }
    // it comes this way. Whoever pushes a pram is watchful and is given time: the car brakes early for them
    if (pram && tc < 1.9) wish(tc * .8, q); const slow = pram ? .25 : .32 + (q.i * 29 % 17) / 17 * .5 + (q.phone ? .38 : 0) + (q.scene || q.line ? .12 : 0), wake = tc < .95 ? min(slow, .20 + (q.i * 13 % 7) / 60 + (q.phone ? .07 : 0)) : slow * (q.gaze > 0 && q.follow ? .4 : 1) * (1 - .35 * car.loud); if (!q.haz && tc < 9) q.haz = .001; q.haz += dt; if (pram && tc > 2.6) return false; if (q.haz > wake * .45) watch(q, 1.4);
    const b = gapTo(HIT.i < 0 ? 0 : HIT.i, q.x + ux * own * tc, q.z + uz * own * tc), left = max(0, wake - q.haz), need = .22 + max(0, m - b) / 2.7; if (tc < left + need && tc < 1.2) wish(tc, q); if (tc < .35) slip(q, dt); if (left > 0) return false;
    // standing still may be enough, or a quicker step
    if (own > .15) { if (reach(q.x, q.z, 0, 0, m + .12) > 8 && (!pram || reach(q.x - sin(q.yaw) * .8, q.z - cos(q.yaw) * .8, 0, 0, m + .3) > 8)) { W.go = 0; W.face = NaN; q.v = max(0, q.v - 6.5 * dt); if (tc < .9) { jolt(q, .7, P.x, P.z); q.calm = max(q.calm, .8); } return false; } if (tc > .9 && q.v > .5 && reach(q.x, q.z, ux * base * 1.55, uz * base * 1.55, m + .1) > 8) { W.go = base * 1.7; q.v = min(base * 1.65, q.v + 3.5 * dt); return false; } }
    if (car.plans <= 0) return false; car.plans--; const o = q.lead || q.mate, w = o && o.act && hypot(o.x - q.x, o.z - q.z) < 2.2 ? 1 : 0; if (escape(q, tc, w ? o.ux : 0, w ? o.uz : 0)) { if (BEST.hit) wish(tc, q); if (tc < 1.3 && !pram) jolt(q, BEST.kind === 2 ? .8 : .5, P.x, P.z); begin(q, BEST.kind, BEST.ux, BEST.uz, BEST.far, q.yaw, BEST.rate, pram ? 0 : BEST.kind === 2 ? 1 : clamp(1.5 - tc * .5, .35, 1)); if (BEST.kind === 2 && car.quiet <= 0 && rnd() < .4) { car.quiet = 3; cries(q, 'hey', 1); } return true; } wish(tc, q); return false;
  }
  // a car that revs, slides or comes near is heard before it is seen. Phones make deaf, somebody at the kerb looks anyway
  function hear(q, dt, P, r) { if (q.act || q.gaze > 0) return; const L = car.loud, v = car.v, far = 7 + 27 * L + (q.mode === 'kerb' ? 14 : 0); if (r > far || v < .6 && L < .25) return; const p = ((.05 + 1.5 * L * L + (q.mode === 'kerb' && v > 2 ? .7 : 0)) * (1 - .6 * r / far) + (r < 5 && v > 3 ? .35 : 0)) * (q.phone ? .3 : 1) * (q.scene ? .5 : 1); if (rnd() < p * dt) watch(q, .7 + rnd() * 1.5 + L); }

  // One person per call, in short functions: a phone's browser keeps short ones compiled, and numbers handed over in W make no garbage.
  const W = { far: false, tx: .5, tz: .5, go: .5, face: .5, turn: .5 }, V = [], me = { x: .5, z: .5, yaw: .5, len: 4.8, v: .5 }, SLIP = [0, .5, -.5, 1, -1, 1.5, -1.5], STEPS = [.35, .8, 1.3], CUT = [.3, .6, .9], ROUND = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; // W: where to, how fast, which way to face (NaN: no matter), how fast to turn
  Sim.pedStep = function (dt, P, speeds) { forecast(dt, P); crashes(P); if ((roll -= dt) < 0) { roll = .6; scenes(P, false); } if (Sim.lines.length) counters(dt, P); const fx = -sin(P.yaw), fz = -cos(P.yaw); for (const q of Sim.peds) person(q, dt, P, speeds, fx, fz); Sim.care = car.wish > Sim.care ? min(car.wish, Sim.care + dt * 14) : max(car.wish, Sim.care - dt * 5); if (Sim.care < .01) Sim.care = 0; Sim.save = max(Sim.save || 0, Sim.care); if (window.Life && Life.show) Life.show(Sim.peds, P.x, P.z); };
  function person(q, dt, P, speeds, fx, fz) {
    if (!q.on) { q.home = null; if (!q.held && rnd() < .08) place(q, P, true); return; }
    const base = speeds[q.who % speeds.length] || 1.35, dx = q.x - P.x, dz = q.z - P.z, r = hypot(dx, dz), av = abs(P.speed), dirP = P.speed < 0 ? -1 : 1; const back = av > 3 ? dx * fx + dz * fz : 0; if ((r > (av > 3 ? 118 : 99) || back < -16 && r > NEAR && !q.lead && !shown(q.x, q.z, P) || av > 3 && r > NEAR && rnd() < dt * .7 && !street(dx, dz, P) && !shown(q.x, q.z, P)) && !q.held && !q.scene && !q.line) { place(q, P, true); return; } if (q.held && (q.scene || q.line || q.lead || q.mate)) { leaveScene(q); part(q); q.clip = null; }
    if (q.held && !q.home) { quit(q); q.home = [q.x, q.z, q.yaw]; q.mode = 'home'; q.v = 0; } if (!q.held && q.home) { q.home = null; place(q, P, true); return; }
    W.tx = q.x; W.tz = q.z; W.go = 0; W.far = r > 58; W.face = NaN; W.turn = 3.4; const cx = -sin(q.yaw), cz = -cos(q.yaw);

    // ---- where to, and how fast
    if (q.mode === 'home') { W.tx = q.home[0]; W.tz = q.home[1]; if (hypot(W.tx - q.x, W.tz - q.z) > .25) W.go = base; else W.face = q.home[2]; }
    else if (q.mode === 'loop') round(q, dt, base);
    else if (q.mode === 'kerb') kerb(q, dt, base, P);
    else if (q.mode === 'cross') cross(q, base);
    else if (q.mode === 'scene') { const a = q.role; if (a.ring) { const g = atan2(q.x - a.cx, q.z - a.cz) + .5; W.tx = a.cx + sin(g) * a.ring; W.tz = a.cz + cos(g) * a.ring; W.go = base * .55; W.turn = 2.6; } else W.face = a.yaw; } // ring: on a call, round and round
    else if (q.mode === 'line') queue(q, dt, base);
    else if (q.mode === 'pick') pickup(q, dt, base);
    else if (q.mode === 'with') beside(q, base);
    else if (q.mode === 'in' || q.mode === 'out') { const o = q.door || q.L; if (q.mode === 'in') { W.tx = o.x; W.tz = o.z; } else { q.L.at(q.d, tmp); W.tx = tmp[0]; W.tz = tmp[1]; } W.go = base * .85; q.t += dt; if (hypot(W.tx - q.x, W.tz - q.z) < .4 || q.t > 9) { if (q.mode === 'in' && r > NEAR && (r > 82 || unseen(q.x, q.z, P))) { q.on = false; q.door = null; return; } q.door = null; q.mode = 'loop'; } }

    if (q.mode !== 'cross' && !q.held && q.mode !== 'scene' && !q.line && !(q.lead && q.lead.mode === 'cross') && q.fear <= 0 && !kerbed(q.x, q.z)) { if ((q.lost = (q.lost || 0) + dt) > 9 && unseen(q.x, q.z, P)) { q.lost = 0; place(q, P, true); return; } } else q.lost = 0; // could not find the way back to the pavement
    meet(q, dt, cx, cz);
    if (W.go > 0) roundCars(q, dt, P, r);
    q.stuck = max(0, q.stuck - dt);

    // ---- the player's car
    if (wary(q, dt, P, r, base)) { if (r < 6) shove(q, P, fx, fz, dirP); return; } if (q.fear > 0) q.fear -= dt;

    // ---- turn, then move the way the body faces
    const go = W.go, turn = W.turn, ex = W.tx - q.x, ez = W.tz - q.z, el = hypot(ex, ez), h = go > 0 && el > .05 ? atan2(-ex, -ez) : W.face; let off = 0; if (h === h) { off = wrap(h - q.yaw); q.yaw = wrap(q.yaw + clamp(off, -turn * dt, turn * dt) * min(1, .35 + abs(off))); }
    const v = go * (abs(off) > 1.2 ? .0 : max(.25, cos(off))); q.v += clamp(v - q.v, -4 * dt, 2.2 * dt); if (go === 0 && q.v < .2) q.v = 0;
    if (go > 0 && q.v < .12) q.jam += dt; if (q.jam > 2.4 && q.mode === 'loop') { q.dir *= -1; q.side = 0; q.jam = -3; if (q.mate) q.mate.jam = 0; } else if (q.v > .3 || go === 0) q.jam = q.jam > 0 ? max(0, q.jam - dt) : min(0, q.jam + dt);
    if (q.v > 0 && !advance(q, dt)) { q.v = 0; q.stuck += dt * 2; }
    if (r < 6) shove(q, P, fx, fz, dirP);
    const walking = q.v > (q.st === 'walk' ? .06 : .12); q.st = walking ? 'walk' : 'idle'; q.k = walking ? clamp(q.v / base, .2, 2.2) : 1; q.dodge = 0;
  }
  function round(q, dt, base) { // along the pavement round the block
    let lo = -9, hi = 9, blocked = false; for (let i = 0; i <= 3; i++) { const b = band(q.L, Math.round(q.d + q.dir * i)); if (!b) { blocked = i > 0; if (blocked) break; continue; } if (max(lo, b[0]) > min(hi, b[1])) { if (i < 2) { lo = b[0]; hi = b[1]; } else { blocked = b[0] - hi > 1 || lo - b[1] > 1; break; } } else { lo = max(lo, b[0]); hi = min(hi, b[1]); } }
    if (blocked && q.stuck <= 0) { q.dir *= -1; q.stuck = 2; } let want = clamp(q.off * q.dir + (q.side || 0), lo, hi); q.L.at((q.d + q.dir * 1.3 + q.L.len) % q.L.len, tmp); W.tx = tmp[0] + cos(tmp[2]) * want; W.tz = tmp[1] - sin(tmp[2]) * want;
    if (q.idle > 0) { q.idle -= dt; if (q.idle <= 0) q.talk = 0; if (q.mate) { W.face = atan2(q.x - q.mate.x, q.z - q.mate.z); q.clip = q.v === 0 && (q.idle * .25 & 1) ? 'talk' : null; if (q.idle <= 0) q.clip = null; } return; } W.go = base * q.pace; if (hypot(W.tx - q.x, W.tz - q.z) < 1.75) { q.d += q.dir * dt * max(q.v, .3) * 1.02; if (q.d >= q.L.len) q.d -= q.L.len; if (q.d < 0) q.d += q.L.len; } if (rnd() < dt * .011) q.idle = 4 + rnd() * 13;
    if (!q.last && !q.mate && !q.pram) for (const o of q.L.shops) if (abs(o.d - q.d) < .4) { q.last = 5; if (rnd() < .2 && W.far) { q.mode = 'in'; q.door = o; q.t = 0; return; } break; }
    if (q.last) { q.last -= dt; if (q.last < 0) q.last = 0; } else for (const o of q.L.doors) if (abs(o.d - q.d) < .5) { q.last = 4; if (rnd() < .74) { q.mode = 'kerb'; q.w = o.w; q.e = o.e; q.slot = o.w.wait[o.e].length; o.w.wait[o.e].push(q); q.lat = .35 + rnd() * .6; q.t = 0; } break; }
  }
  function beside(q, base) { // next to the other one, or a step behind where it is narrow
    const o = q.lead; if (!o || !o.on || o.held) { part(q); join(q); return; } const fx = -sin(o.yaw), fz = -cos(o.yaw), s = q.flank, wide = o.mode === 'cross' || open(o.x - fz * .72 * s + fx * .4, o.z + fx * .72 * s + fz * .4), a = wide ? (q.back ? .36 : .72) * s : 0, b = q.back ? wide ? o.v * .5 - 1.0 : -1.8 : wide ? o.v * .5 : -.95; W.tx = o.x - fz * a + fx * b; W.tz = o.z + fx * a + fz * b;
    const e = hypot(W.tx - q.x, W.tz - q.z), al = (W.tx - o.v * .5 * fx - q.x) * fx + (W.tz - o.v * .5 * fz - q.z) * fz; if (o.v > .15) { W.go = clamp(o.v + al * .9, 0, base * 1.6); if (e < .12) W.go = o.v; q.clip = null; } else if (e > .45) { W.go = min(base * .7, e); q.clip = null; } else { W.face = o.mode === 'loop' ? atan2(q.x - o.x, q.z - o.z) : o.yaw; q.clip = q.v === 0 && o.mode === 'loop' && !(o.idle * .25 & 1) ? 'talk' : q.v === 0 && o.mode === 'kerb' ? 'wait' : null; }
  }
  function kerb(q, dt, base, P) { // waiting to cross
    const w = q.w, s = q.e ? -1 : 1, rx = -w.uz * s, rz = w.ux * s; // to the walker's right
    const i = w.wait[q.e].indexOf(q), a = (q.e ? w.len : 0) - s * (.2 + .85 * floor(i / 3) + (q.pram ? 1.2 : 0)), b = i % 3 === 0 ? .1 : i % 3 === 1 ? .85 : i % 3 === 2 ? -.65 : undefined; W.tx = w.x + w.ux * a + rx * b; W.tz = w.z + w.uz * a + rz * b; if (hypot(W.tx - q.x, W.tz - q.z) > .3 && (q.t < 6 || !kerbed(q.x, q.z)) && q.t < 25) { W.go = base * q.pace; q.t += dt; return; }
    W.face = atan2(-w.ux * s, -w.uz * s); const pace = base * clamp(w.len / 24, 1, 1.32); if ((!w.sig || Sim.walkLeft(w.sig, w.ax) > w.len / pace + 1.5) && hypot(q.x - w.x - w.ux * (q.e ? w.len : 0), q.z - w.z - w.uz * (q.e ? w.len : 0)) < 2.2 && safe(w, q, P)) { q.mode = 'cross'; q.hurry = pace / base; const a = w.wait[q.e]; a.splice(a.indexOf(q), 1); w.on.push(q); q.u = q.e ? w.len : 0; q.way = s; } else if ((q.t += dt) > 110) { quit(q); q.mode = 'loop'; }
  }
  function cross(q, base) {
    const w = q.w, s = q.e ? -1 : 1, rx = -w.uz * s, rz = w.ux * s;
    q.u = clamp((q.x - w.x) * w.ux + (q.z - w.z) * w.uz, 0, w.len); const left = q.e ? q.u : w.len - q.u, u = q.u + s * min(1.4, left + .3); W.tx = w.x + w.ux * u + rx * q.lat; W.tz = w.z + w.uz * u + rz * q.lat; W.go = base * q.hurry; if (w.sig && left > 4 && Sim.walkLeft(w.sig, w.ax) < left / W.go) W.go = base * 1.5; if (left < .35) { const o = w['end' + (1 - q.e)]; quit(q); q.mode = 'loop'; q.L = o.L; q.d = o.d; q.dir = rnd() < .5 ? 1 : -1; q.last = 6; }
  }
  function meet(q, dt, cx, cz) { // other people: keep to the right, step round, or wait a moment
    let side = 0, room = 9, still = null; const jam = q.jam > .25, wide = jam ? .3 : .5, own = max(q.v, .35), walk = W.go > 0; if (W.go > 0) for (const o of Sim.peds) { if (o === q || !o.on || o === q.lead || o === q.mate || o === q.third || q.lead && o.lead === q.lead || q.line && o.line === q.line) continue; const ex = o.x - q.x, ez = o.z - q.z; if (ex > 3.4 || ex < -3.4 || ez > 3.4 || ez < -3.4) continue; const l = hypot(ex, ez); if (l > 3.4) continue; const a = ex * cx + ez * cz, b = -ex * cz + ez * cx, rel = own - (o.v || 0) * cos(o.yaw - q.yaw); if (a < -.1) continue; if (abs(b) < .8 && rel > .05) { const w = (.85 - abs(b)) * (b > .08 || (b > -.08 && q.i > o.i && (o.v || 0) < .2) ? -1 : 1) * clamp((3.4 - l) / 1.8, 0, 1); if (abs(w) > abs(side)) { side = w; still = (o.v || 0) < .1 && (o.scene || o.line || o.idle > 0) ? o : null; } } if (abs(b) < wide) room = min(room, a - (q.pram || (o.pram && ex * sin(o.yaw) + ez * cos(o.yaw) > 0) ? 1.7 : .62)); }
    if (still && q.mode === 'loop') { // round somebody who stands there, on the side with more pavement
      const a = (still.x - q.x) * cx + (still.z - q.z) * cz, i = (q.d + q.dir * a + q.L.len) % q.L.len, b = band(q.L, Math.round(i)); q.L.at(i, tmp); if (b) { const u = (still.x - tmp[0]) * cos(tmp[2]) - (still.z - tmp[1]) * sin(tmp[2]), r = b[1] - u, l = u - b[0], to = r > l ? min(b[1], u + .78) : max(b[0], u - .78); q.side = (q.side || 0) + (to - q.off * q.dir - (q.side || 0)) * min(1, dt * 4); if (room < .5) W.go = min(W.go, max(.18, room * 2)); return; } }
    q.side = (q.side || 0) + (side * (q.mode === 'loop' ? q.dir : 1) * 1.3 - (q.side || 0)) * min(1, dt * 3); if (q.mode !== 'loop' && side) { W.tx += -cz * side; W.tz += cx * side; } if (room < .5) W.go = min(W.go, max(0, room * 2)); if (W.go === 0 && walk && q.v < .1) q.jam += dt * 2; if (jam && walk) W.go = max(W.go, .4);
  }
  function roundCars(q, dt, P, r) { // vehicles standing in the way: walk round the corner, or turn back
    V.length = 0; if (r < 9) { me.x = P.x; me.z = P.z; me.yaw = P.yaw; me.v = P.speed; V.push(me); } if (q.mode === 'cross') for (const c of Sim.cars) if (c.link && abs(c.x - q.x) + abs(c.z - q.z) < 18) V.push(c);
    for (const c of V) {
      const a = -sin(c.yaw), b = -cos(c.yaw), l = c.len / 2 + .42, w = halfW(c.type) + .42, tx = W.tx, tz = W.tz; let hit = false; for (const t of STEPS) { const g = hypot(tx - q.x, tz - q.z) || 1; if (inBox(q.x + (tx - q.x) / g * t, q.z + (tz - q.z) / g * t, c.x, c.z, a, b, l, w)) hit = true; } if (!hit) continue;
      let best = null; if (abs(c.v) < .6) for (const [m, n] of ROUND) { const x = c.x + a * (l + .25) * m + b * (w + .25) * n, z = c.z + b * (l + .25) * m - a * (w + .25) * n, y = hypot(x - q.x, z - q.z) + hypot(x - tx, z - tz); if ((!best || y < best[0]) && hypot(x - q.x, z - q.z) > .3 && open(x, z, q.mode === 'cross')) { let cut = false; for (const t of CUT) if (inBox(q.x + (x - q.x) * t, q.z + (z - q.z) * t, c.x, c.z, a, b, l - .1, w - .1)) cut = true; if (!cut) best = [y, x, z]; } }
      if (best) { W.tx = best[1]; W.tz = best[2]; } else { W.go = 0; if (q.mode === 'loop' && (q.stuck += dt * 2) > 2.5) { q.dir *= -1; q.stuck = 1.5; } }
    }
  }
  function advance(q, dt) { // one step; when a wall is in the way, slip along it
    const tight = min(BODY - .05, gapFor(q, q.x, q.z) + 1e-4), w = q.i & 1 ? 1 : -1, need = q.jam > .6 ? .40 : .52, keeps = q.lost === 0 && q.fear <= 0 && (q.mode === 'loop' || q.mode === 'with' && !(q.lead && q.lead.mode === 'cross')); // where it is narrow one squeezes past
    for (const t of SLIP) { const y = q.yaw + t * w, nx = q.x - sin(y) * q.v * dt * (t ? .8 : 1), nz = q.z - cos(y) * q.v * dt * (t ? .8 : 1); if (gapFor(q, nx, nz) < tight || keeps && !kerbed(nx, nz)) continue; let ok = true; for (const o of Sim.peds) if (o !== q && o.on && abs(o.x - nx) < need && abs(o.z - nz) < need) { const a = hypot(o.x - nx, o.z - nz); if (a < (o === q.mate || o === q.lead || o === q.third || q.lead && o.lead === q.lead ? min(need, .42) : need) && a < hypot(o.x - q.x, o.z - q.z)) { ok = false; break; } } if (!ok) continue; q.x = nx; q.z = nz; if (t) q.yaw = wrap(q.yaw + clamp(t * w, -9 * dt, 9 * dt)); return true; }
    return false;
  }
  function shove(q, P, fx, fz, dirP) { // never inside the player's car
    const a = (q.x - P.x) * fx + (q.z - P.z) * fz, b = (q.x - P.x) * fz - (q.z - P.z) * fx, l = HALF[0] + BODY, w = HALF[1] + BODY; if (!(abs(a) < l && abs(b) < w)) return;
    around(q); const s = b >= 0 ? 1 : -1, u = a >= 0 ? 1 : -1, n = l + .02, m = w + .02; let X = 0, Z = 0; for (let i = 0; i < 6; i++) { const A = i === 2 ? u * n : a, B = i < 2 || i === 5 ? s * m : i === 2 ? b : -s * m; X = P.x + fx * A + fz * B; Z = P.z + fz * A - fx * B; if (i === 5 || foothold(q, X, Z, i === 1 || i === 4 ? .13 : BODY)) break; } // to the near side, pressed against the wall, off the end, the other side
        q.leap = max(q.leap || 0, hypot(X - q.x, Z - q.z)); q.ox += X - q.x; q.oz += Z - q.z; q.px += X - q.x; q.pz += Z - q.z; q.x = q.wx = X; q.z = q.wz = Z;
  }
  Sim.placeAll = P => { if (Sim.links) for (let i = 0; i < wanted + 2; i++) company(P, true); for (const q of Sim.peds) if (!q.held) { leaveScene(q); part(q); q.clip = null; q.on = false; } for (const L of Sim.lines) { L.on = false; L.q = []; L.at = []; if (hypot(L.x - P.x, L.z - P.z) < 90) fill(L, P); } scenes(P, true); for (const q of Sim.peds) if (!q.held && !q.on) place(q, P, false); };
}
if (typeof module !== 'undefined') module.exports = Sim;
