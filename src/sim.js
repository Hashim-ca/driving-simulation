// Everything that moves besides the player: signals, traffic, buses, trains, pedestrians.
//
// Traffic runs on links: stretches of road lane between junctions, and movements (straight on, left, right) through
// them. A vehicle asks for its movement before it is too late to stop, and gets it only on green, with room beyond the
// junction and with nobody in a movement whose path comes too close. That is what keeps bodies apart; the lights make
// it look natural. Between junctions vehicles follow the one ahead.
const Sim = { wet: typeof window !== 'undefined' && !!window.SOMA_WET };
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
  Sim.blocks = (x, z, yaw, type) => { const fx = -sin(yaw), fz = -cos(yaw), w = halfW(type), l = (TYPES[type] || 4.6) / 2 - .1, R = l + w + 1.4; if (hypot(x + 256.4, z - 141) < 4) return true; /* red kerb: buses swing in from 4th here */ for (const Q of [Sim.lanes, Sim.bikes || []]) for (const L of Q) { if (L.far(x, z, R)) continue; for (const o of [-l, -l / 2, 0, l / 2, l]) if (L.within(x + fx * o, z + fz * o, w + (L.rail ? 1.38 : L.bike ? .42 : 1.07))) return true; } return false; };
  const TYPES = { oldsedan: 4.74, oldhatch: 4.06, oldsuv: 4.43, oldpickup: 4.99, oldvan: 5.41, oldestate: 4.80, sedan: 4.74, hatch: 4.22, suv: 4.67, cross: 4.76, boxy: 4.54, pickup: 5.8, van: 5.75, robotaxi: 4.68, robovan: 4.64, shuttle: 3.63, bus: 12.2, lrv: 22.9, stepvan: 7.05, boxtruck: 7.85, garbage: 9.4, coach: 12.6, foodtruck: 7.05, cart: 2.98, moped: 1.96, moped_r: 1.96, cyclist: 1.72, ebike_r: 1.84, scooter_r: 1.34, scooter_h: 1.34, cargobike: 2.56 };
  const WIDE = { oldsedan: .90, oldhatch: .88, oldsuv: .92, oldpickup: .88, oldvan: 1.02, oldestate: .88, bus: 1.3, lrv: 1.35, stepvan: 1.06, boxtruck: 1.15, garbage: 1.23, coach: 1.28, foodtruck: 1.08, cart: .66, moped: .40, moped_r: .40, cyclist: .33, ebike_r: .36, scooter_r: .30, scooter_h: .30, cargobike: .40 }; // half widths; everything else .97
  Sim.TYPES = TYPES; const halfW = Sim.halfW = t => WIDE[t] || .97, LONG = { bus: 1, boxtruck: 1, garbage: 1, coach: 1 }, LEAN = { moped_r: 1, cyclist: 1, ebike_r: 1, scooter_r: 1, scooter_h: 1, cargobike: .6 }; // LONG: too long for the corners here, they go straight on
  // Traffic of a weekday afternoon in SoMa, per cent (../data/out_traffic.md says where each figure comes from and which are judgement)
  const table = o => { const a = []; for (const k in o) for (let i = 0; i < o[k]; i++) a.push(k); return a; }, MOVING = table({ robotaxi: 6, robovan: 2, shuttle: 1, cross: 16, sedan: 15, suv: 9, hatch: 6, van: 5, boxy: 2, pickup: 4, stepvan: 3, boxtruck: 2, garbage: 1, coach: 1, moped_r: 1, oldsuv: 8, oldsedan: 8, oldhatch: 5, oldpickup: 2, oldvan: 2, oldestate: 1 }), KERB = [...table({ cross: 36, sedan: 28, suv: 12, hatch: 8, boxy: 4, pickup: 4, van: 4 }), 'cross', 'sedan', 'suv', 'hatch'] /* a driverless car is never parked here: it drives, waits for its rider with the hazard lights on, or is at the depot */, RIDERS = table({ cyclist: 38, ebike_r: 28, scooter_r: 16, scooter_h: 12, cargobike: 6 });
  Sim.pickParked = n => KERB[n % KERB.length]; const pickRider = () => RIDERS[floor(rnd() * RIDERS.length)];
  Sim.pick = n => MOVING[n % MOVING.length];
  // Paint: one place in the list of each type (PAINT in main.js) by its share, per cent. New cars here are white, black and grey, four in five; the older ones are silver, beige, green and dark red as well (docs/lived_cars.md)
  const HUES = {
    sedan: [28, 24, 16, 16, 6, 10], cross: [29, 24, 27, 4, 9, 7], suv: [27, 24, 19, 19, 5, 6], hatch: [24, 26, 9, 19, 15, 7], boxy: [32, 25, 23, 14, 6], pickup: [34, 26, 19, 15, 6], van: [46, 20, 16, 12, 6],
    oldsedan: [16, 20, 13, 9, 11, 8, 8, 8, 7], oldhatch: [19, 17, 12, 13, 12, 13, 8, 6], oldsuv: [21, 16, 15, 11, 8, 9, 11, 9], oldpickup: [32, 14, 13, 12, 14, 10, 5], oldvan: [44, 13, 15, 9, 9, 10], oldestate: [19, 14, 14, 13, 16, 14, 10],
  };
  Sim.HUES = HUES; const hue = Sim.hue = (type, u) => { const H = HUES[type]; if (!H) return floor(u * 8); let v = u * 100, i = 0; while (i < H.length - 1 && (v -= H[i]) >= 0) i++; return i; };
  // At the kerb: of what is registered in 94105, 94107 and 94158 one in six is electric and one in six older than 2012, but what stands in the street is older than what stands in garages.
  // So a good half of the shapes are of today, the others from 1985 to 2012, and how many of each depends on the street
  const TODAY = table({ cross: 23, sedan: 23, suv: 22, hatch: 14, boxy: 7, pickup: 5, van: 6 }), PAST = table({ oldsuv: 32, oldsedan: 28, oldhatch: 20, oldpickup: 8, oldvan: 6, oldestate: 6 });
  // How rough a street is, 0 to 1: the ballpark and the waterfront are swept and new, the blocks below the freeway and the alleys are not. By street: [name, value]; whatever has no name here is in between
  const ROUGH = [[/King|Embarcadero|Delancey|Bayside|Federal/, .10], [/South Park/, .25], [/Beale|Main|Rincon|De Boom/, .30], [/2nd|Townsend/, .38], [/Brannan|3rd/, .48], [/Bryant/, .80], [/4th|Sterling/, .60], [/Clyde|Lusk|Stanford|Jack London|Kelly/, .58], [/Zoe|Ritch|Welsh|Freelon|Varney|Taber|Clarence|Bluxome/, .82]];
  let lanesOf = null;
  Sim.rough = (x, z, d) => {
    if (d && d.names) lanesOf = d.names.map(([n, L]) => { const r = ROUGH.find(q => q[0].test(n)); return [r ? r[1] : .45, L.map(l => l.map(C))]; });
    let best = 26, v = .45; for (const [r, L] of lanesOf || []) for (const l of L) for (let i = 0; i + 3 < l.length; i += 2) { const q = near2(x, z, l[i], l[i + 1], l[i + 2], l[i + 3]); if (q < best) { best = q; v = r; } }
    return v === .80 && x > 380 ? .40 : v; // Bryant by the bridge has been rebuilt
  };
  const kind = (u, w, rough) => u < .24 + .42 * rough ? PAST[floor(w * 100)] : TODAY[floor(w * 100)], share = v => v - floor(v);
  // What one knows again keeps its distance from its like, so that a street never shows two of them: metres by type, for those at the kerb. Whatever has no number here is common: rest
  const SELDOM = { boxtruck: 190, stepvan: 125, garbage: 400, coach: 400, foodtruck: 400, shuttle: 100, robotaxi: 80, robovan: 80, van: 60, oldvan: 75, pickup: 45, oldpickup: 60, oldestate: 75, boxy: 45, moped_r: 60, cargobike: 90, cyclist: 30, ebike_r: 30, scooter_r: 30, scooter_h: 30 };
  const like = (type, x, z, all, me, k = 1, rest = 0) => { const m = (SELDOM[type] || rest) * k; if (m) for (let i = 0; i < all.length; i++) { const o = all[i]; if (o.type === type && o !== me && abs(o.x - x) < m && abs(o.z - z) < m && hypot(o.x - x, o.z - z) < m) return true; } return false; };
  // Last of all, when it is settled who stands where: twins at the kerb. Every place and every gap stays, only the model changes, and never to a longer or wider one. The big ones at the yellow and red
  // meters come first: a second lorry in the same view becomes the other sort, or a van as far from the kerb as the lorry was
  function* vary(all) {
    const by = {}, of = t => by[t] || (by[t] = []), near = (t, s) => like(t, s.x, s.z, of(t), s), hand = s => s.type === 'foodtruck' || s.type === 'cart' || s.type === 'moped' || !!s.fix && DOUBLE.some(q => q[0] === s.x && q[1] === s.z); // by: whoever is settled, by type
    // how far the next of its kind in the same colour would be, and the colour: the first from its own that leaves 60 m, or else the best. It asks all, also those whose turn is still to come
    const tint = (t, s) => { const kin = all.filter(o => o !== s && o.type === t), H = HUES[t]; let far = 0, best = s.col % H.length; for (let i = 0; i < H.length && far < 62; i++) { const c = (s.col + i) % H.length; let d = 62; for (const o of kin) if (o.col === c) d = min(d, hypot(o.x - s.x, o.z - s.z)); if (d > far) { far = d; best = c; } } return [far, best]; };
    const fits = (t, s) => t !== s.type && TYPES[t] <= TYPES[s.type] + .03 && halfW(t) <= halfW(s.type) + .011 && !near(t, s) && (!HUES[t] || tint(t, s)[0] > 42);
    const other = s => { if (TYPES[s.type] > 6.5) return ['stepvan', 'boxtruck', 'van', 'oldvan', 'pickup', 'oldpickup'].find(t => fits(t, s)) || 'van'; const u = share(abs(s.x * 3.17 + s.z * 7.31)); for (let i = 0; i < 24; i++) { const t = kind(share(u + i * .618), share(u * 7.7 + i * .271), s.rough); if (fits(t, s)) return t; } return s.type; };
    const settle_ = s => {
      if ((near(s.type, s) || HUES[s.type] && !s.fix && tint(s.type, s)[0] < 42) && !Sim.blocks(s.x, s.z, s.yaw, s.type) /* else it is never shown: main.js leaves it out, and must go on doing so */) { const t = other(s), m = halfW(s.type) - halfW(t); if (TYPES[s.type] > 6.5) { s.x += cos(s.yaw) * m; s.z -= sin(s.yaw) * m; } s.type = t; if (s.box) Object.assign(s.box, { x: s.x, z: s.z, l: TYPES[t] / 2 + (s.fix ? .05 : .5), w: max(.4, halfW(t) + .03) }); }
      const H = HUES[s.type]; if (H) s.col = tint(s.type, s)[1]; of(s.type).push(s); // the first colour from its own that is 60 m from the next of its kind, or else the one that is farthest
    };
    let n = 0; for (const s of all) if (hand(s)) of(s.type).push(s); for (const long of [true, false]) for (const s of all) if (TYPES[s.type] > 6.5 === long && !of(s.type).includes(s)) { settle_(s); if ((++n & 127) === 0) yield; }
  }
  // No car stands within 40 m of another of the same shape and colour. In the list all: whoever has been placed
  function unlike(s, all, u) {
    const near = all.filter(o => o !== s && o.type === s.type && abs(o.x - s.x) < 42 && abs(o.z - s.z) < 42 && hypot(o.x - s.x, o.z - s.z) < 42 /* some are moved a little afterwards */), n = (HUES[s.type] || [1]).length; s.col = hue(s.type, u);
    for (let g = 0; g < 5 && near.some(o => o.col === s.col); g++) s.col = hue(s.type, u = share(u + .37)); for (let g = 0; g < n && near.some(o => o.col === s.col); g++) s.col = (s.col + 1) % n; return !near.some(o => o.col === s.col);
  }
  const LIMIT = { King: 13.4, '4th': 8.9, Townsend: 8.9 /* 20 mph since October 2026 (SFMTA list of 12 November 2026) */ }, POSTED = 11.2, tmp = [0, 0, 0], ta = [0, 0, 0], tb = [0, 0, 0];

  // ---------- road network
  let play, J = [], n0 = 0;
  const inMap = (x, z, m = 0) => x > play[0] - m && x < play[1] + m && z > play[2] - m && z < play[3] + m;
  const kerbed = (x, z) => City.kerbed(x, z);
  const clearRoad = (x, z, yaw, w = 1, bike = false) => { const c = cos(yaw) * w, s = sin(yaw) * w; if (!(bike && raised(x, z)) && (kerbed(x, z) || kerbed(x + c, z - s) || kerbed(x - c, z + s))) return false; let ok = true; City.nearPosts && things(x, z, p => { if (hypot(p[0] - x, p[1] - z) < w + p[2] + .1) ok = false; }); return ok; };

  const zAt = (p, x) => { for (let i = 0; i + 1 < p.length; i++) if ((p[i][0] - x) * (p[i + 1][0] - x) <= 0) return p[i][1] + (p[i + 1][1] - p[i][1]) * (x - p[i][0]) / ((p[i + 1][0] - p[i][0]) || 1); return 0; };
  const atZ = (p, z) => zAt(p.map(q => [q[1], q[0]]), z), ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // the lanes as they are painted, before they are fitted between kerbs and parked cars. The wear in the road follows them too (ground.js)
  Sim.drawn = d => {
    play = d.play; let R = d.lanes.map(l => { const p = []; for (let i = 2; i < l.length; i += 2) p.push([C(l[i]), C(l[i + 1])]); return { st: l[0], sg: l[1], p }; });
    // a lane that ends mid-map right beside another of the same street takes over the other's way ahead
    for (const a of R) { const e = a.p[a.p.length - 1]; if (!inMap(...e, -30)) continue; for (const b of R) { if (b === a || b.st !== a.st || b.sg !== a.sg) continue; const B = new Path(b.p); if (B.far(e[0], e[1], 2.2)) continue; const [q, s] = B.near(...e); if (q > 2.2 || B.len - s < 40) continue; const A = new Path(a.p); let k = s; while (k > 5 && A.near(...B.at(k))[0] < 2.8) k -= 2; a.p = a.p.concat(B.cut(min(B.len, s + 6), B.len).p); b.p = B.cut(0, k).p; break; } }
    // the on-ramp to the bridge at Sterling St takes the lanes that end there
    const ramp = (d.sig || []).some(s => s[2] === 3 && hypot(s[0] - 372, s[1] + 255) < 15) && !R.some(r => r.st === 'Sterling'); if (ramp) { for (const r of R) if (r.st === 'Bryant' && r.sg === '-x') { const e = r.p[r.p.length - 1]; if (e[0] > 392 && e[0] < 470) r.p.push([393, e[1]]); } R.push({ st: 'Sterling', sg: '-z', p: [[376.5, -262], [376, -267], [375, -279], [374.5, -290], [378, -304], [387, -315], [399, -324], [413, -328], [435, -327], [470, -321]] }); }
    // 4th St: the lane east of the tracks stays there and turns off at Townsend; two lanes run beside the tracks again from there. East of the tracks one lane comes up from King to Townsend
    for (const r of R.slice()) if (r.st === '4th' && r.p[0][0] > -273 && r.p[0][0] < -266) { const p = r.p.filter(q => q[1] > 140); if (p.length > 1) R.push({ st: '4th', sg: '+z', p: [[p[0][0], 118], ...p] }); r.p = [[-269.5, r.p[0][1]], [-269.5, 118]]; } else if (r.st === '4th') { const p = r.p.filter(q => q[1] < 262); if (p.length > 1 && p.length < r.p.length) r.p = [...p, [p[p.length - 1][0], 262]]; }
    R.push({ st: '4th', sg: '-z', p: [[-270.6, 262], [-270.6, 118]] });
    // 3rd St, as it is painted: the red lane for buses is the one next to the parked cars up to South Park, then the second from the right, and the two lanes to its left move over with it
    { const T = R.filter(r => r.st === '3rd').sort((a, b) => atZ(b.p, -12) - atZ(a.p, -12)); T.forEach((r, i) => { const p = r.p.filter(q => q[1] > 118 || q[1] < -353), q = []; for (let z = 116; z > -353; z -= 6) q.push([atZ(r.p, z) - (i ? 3.3 : 3.4) * ss(-107, -155, z), z]); const k = p.findIndex(q => q[1] < 0); r.p = [...p.slice(0, k < 0 ? p.length : k), ...q, ...(k < 0 ? [] : p.slice(k))]; if (!i) r.bus = 1; }); }
    for (const r of R) if (r.st === 'Bryant' && r.sg === '+x') { const e = r.p[r.p.length - 1]; if (e[0] > -60 && e[0] < 200 && e[1] > -250.5) { r.p = r.p.filter(q => q[0] < -20); r.p.push([5, -248.6], [274, -249]); } } // the right one goes on to 2nd
    // Bryant: two lanes for the left turn into 3rd, one for the left turn into 2nd
    R.push({ st: 'Bryant', sg: '+x', p: [[-264, -257.6], [5, -257.6]] }, { st: 'Bryant', sg: '+x', p: [[-264, -260.6], [5, -260.6]] }, { st: 'Bryant', sg: '+x', p: [[5, -259.6], [274, -259.6]] });
    // Townsend: past the raised island between Ritch and Clyde the lane keeps to the right of it
    for (const r of R) if (r.st === 'Townsend' && r.sg === '+x' && r.p[0][0] < -200) { const e = r.p.filter(q => q[0] < -112 || q[0] > -68), k = e.findIndex(q => q[0] > -68); if (k > 0) r.p = [...e.slice(0, k), [-106, 135.2], [-100, 135.6], [-83, 135.6], [-70, 135.8], [-57, 136.9], [-13, 136.9], [12, 134.3], ...e.slice(k).filter(q => q[0] > 16)]; } /* before 3rd it leaves the middle lane to the buses */
    // same street, same way, but the lines cross: swap the rest and leave out the part where they are too close
    R.forEach((a, i) => R.forEach((b, j) => { if (j <= i || a.st !== b.st || a.sg !== b.sg) return; const A = new Path(a.p), B = new Path(b.p), side = s => { A.at(s, tmp); if (B.far(tmp[0], tmp[1], 8)) return 0; const [q, t] = B.near(tmp[0], tmp[1]); B.at(t, ta); return q > 8 ? 0 : ((ta[0] - tmp[0]) * cos(tmp[2]) - (ta[1] - tmp[1]) * sin(tmp[2])); }; let was = 0, s0 = 0; for (let s = 0; s < A.len; s += 3) { const v = side(s); if (abs(v) < 2.9) continue; if (was && v && v * was < 0) { const m = A.at(s0).slice(), n = A.at(s).slice(), [, u] = B.near(m[0], m[1]), [, w] = B.near(n[0], n[1]); a.p = [...A.cut(0, s0).p, ...B.cut(w, B.len).p]; b.p = [...B.cut(0, u).p, ...A.cut(s, A.len).p]; return; } if (v) { was = v; s0 = s; } } }));
    // King Street and The Embarcadero: where they bend, no one shift fits, so here is the way itself, between the painted lines and clear of the kerb bulbs and the median islands (KING, below)
    for (const sg in KING) { const K = R.filter(r => r.st === 'King' && r.sg === sg).sort((a, b) => zAt(a.p, 60) - zAt(b.p, 60)); if (K.length === 2) K.forEach((r, i) => { const T = KING[sg][i], q = []; for (let k = 0; k < T.length; k += 2) q.push([T[k], T[k + 1]]); const lo = min(q[0][0], q[q.length - 1][0]) - 9, hi = max(q[0][0], q[q.length - 1][0]) + 9, up = sg === '+x'; r.p = [...r.p.filter(v => up ? v[0] < lo : v[0] > hi), ...q, ...r.p.filter(v => up ? v[0] > hi : v[0] < lo)]; }); }
    // The map's lanes lie up to two metres beside the painted ones, which come off an aerial photo (SURVEY in ground.js): on Townsend everybody drove on the double yellow line. So each lane is moved between its two lines.
    // street, way, a place on it (along, across), then along and how far across, in metres; straight in between, nothing beyond the ends
    for (const [st, sg, s0, o0, ...K] of BESIDE) { const i = sg[1] === 'x' ? 0 : 1, j = 1 - i, n = K.length, D = s => { if (s <= K[0] || s >= K[n - 2]) return 0; let k = 0; while (K[k + 2] < s) k += 2; return K[k + 1] + (K[k + 3] - K[k + 1]) * (s - K[k]) / (K[k + 2] - K[k]); };
      let best = null, bd = 1; for (const r of R) if (r.st === st && r.sg === sg && !r.beside) for (let k = 0; k + 1 < r.p.length; k++) { const a = r.p[k], b = r.p[k + 1], t = (s0 - a[i]) / (b[i] - a[i]); if (t >= 0 && t <= 1 && abs(a[j] + (b[j] - a[j]) * t - o0) < bd) { bd = abs(a[j] + (b[j] - a[j]) * t - o0); best = r; } }
      if (!best) continue; best.beside = 1; const q = []; best.p.forEach((a, k) => { const b = best.p[k + 1], m = b ? Math.ceil(abs(b[i] - a[i]) / 6) || 1 : 1; for (let u = 0; u < m; u++) { const c = b ? [a[0] + (b[0] - a[0]) * u / m, a[1] + (b[1] - a[1]) * u / m] : a.slice(); c[j] += D(c[i]); if (!u || D(c[i])) q.push(c); } }); best.p = q; }
    return R;
  };
  const KING = { // x, z, x, z ...; the lane with the smaller z first
    '-x': [
      [998, -280.4, 988.2, -269.1, 980, -260.3, 971.6, -251.8, 965, -245.7, 931.2, -216.1, 915.7, -201.9, 904.1, -191.9, 873, -164.3, 859.4, -152.6, 850.1, -144.1, 821.4, -118.6, 815.7, -113.8, 805.5, -104.8, 792.4, -92.7, 787.8, -88.9, 778.4, -81.4, 773.8, -77.5, 725.3, -32.8, 637.8, 44.6, 608.2, 70.1, 595, 82.2, 568.2, 106.2, 556.7, 115.7, 552.1, 119.7, 529.4, 140.1, 490, 176.1, 476.6, 188.1, 473.2, 191, 462.5, 199.2, 452.8, 206.1, 447.9, 209.4, 442.9, 212.4, 435.1, 216.7, 429.8, 219.3, 424.4, 221.6, 416.1, 224.7, 410.5, 226.6, 404.9, 228.2, 396.4, 230.2, 379.1, 233.6, 373.2, 234.3, 367.2, 234.9, 340.9, 236, 325.3, 236.4, 316.4, 236.4, 273.6, 235.5, 232.5, 234.9, 226.5, 235, 214.6, 235.7, 211.7, 235.8, 196.8, 235.2, 175.8, 235.3, 163.9, 234.4, 149, 232.6, 143.1, 232, 134.1, 231.4, 122.2, 231.2, 74.2, 231.2, 65.2, 231.3, 59.2, 231.6, 26.3, 233.5, 11.4, 234.1, -6.6, 235.3, -15.5, 235.6, -41.2, 235.4, -144.4, 235.7, -153.3, 235.4, -160.8, 235, -171.3, 234.5, -198.3, 234.6, -207.2, 234.4, -222.2, 233.6, -230.8, 233.3, -256.5, 233.2, -260.7, 233.3],
      [997.9, -274.9, 991.9, -268.2, 983.7, -259.4, 979.5, -255.2, 970.9, -246.9, 943.9, -223.1, 917.2, -199, 903.6, -187.2, 809.2, -103.7, 802.5, -97.7, 793.8, -89.5, 789.2, -85.7, 782.1, -80.2, 777.5, -76.2, 766.6, -66.5, 728.8, -31.7, 642.2, 45, 609.5, 73.4, 585, 94.9, 557.9, 119.1, 547.3, 128.8, 512.8, 158.8, 494.2, 176.5, 477.8, 191.6, 463.5, 202.5, 453.8, 209.4, 448.9, 212.6, 443.8, 215.7, 436, 219.9, 430.7, 222.5, 425.3, 224.8, 417, 228, 411.4, 229.8, 405.7, 231.3, 388.6, 235.2, 379.9, 236.9, 374, 237.7, 371, 237.9, 346.5, 239, 332.1, 239.3, 320.2, 239.3, 277.3, 238.5, 242.2, 238.3, 215.2, 238.7, 197.3, 238.4, 176.3, 238.3, 170.3, 238.1, 164.4, 237.5, 143.5, 235.1, 137.6, 234.7, 128.6, 234.4, 65.6, 234.5, 53.6, 235.1, 26.7, 236.7, -6.3, 238.2, -15.2, 238.4, -36.7, 238.3, -138.2, 238.7, -147.2, 238.5, -171.1, 237.4, -186.2, 237.3, -201.2, 237.8, -204.1, 237.7, -210, 237.4, -219, 236.6, -225, 236.4, -250.8, 236.4, -259.3, 236.5]],
    '+x': [
      [-147.2, 264, -132.3, 264.5, -114.3, 264.4, -96.3, 264.9, -15.5, 265, -9.7, 264.9, 2.1, 263.3, 8, 262.8, 14, 262.6, 103.9, 262.7, 136.9, 263.6, 184.8, 263.4, 193.8, 263, 205.8, 262.9, 211.8, 263, 226.8, 263.6, 235.8, 263.7, 301.7, 263.1, 319.7, 262.1, 340.6, 261.7, 358.6, 260.6, 364.5, 260.1, 376.3, 258.5, 382.1, 257.4, 413.8, 249, 419.4, 247.1, 427.8, 243.9, 447, 236, 455.2, 232.3, 463, 227.9, 473.2, 221.7, 480.7, 216.9, 488.1, 211.8, 492.8, 208.1, 499.6, 202.3, 510.9, 192.4, 518.3, 185.6],
      [-147.1, 267.6, -129.1, 268.2, -114.1, 268.2, -93.1, 268.4, -69.1, 268.2, -45.1, 268.5, -15.2, 268.4, -9.3, 268.3, 2.6, 267.1, 8.6, 266.8, 17.5, 266.7, 224.5, 266.6, 284.5, 266.1, 299.5, 266, 323.5, 265.1, 335.5, 264.9, 341.4, 264.6, 359.3, 263.4, 365.3, 262.9, 377.1, 261.3, 382.9, 260.2, 414.5, 251.7, 420.1, 249.9, 425.7, 247.8, 433.9, 244.4, 450.6, 238, 456.1, 235.5, 463.9, 231.2, 474.1, 225, 479.1, 221.8, 486.5, 216.7, 491.3, 213.1, 498.2, 207.4, 507.2, 199.6, 518.4, 189.6]] };
  const BESIDE = [
    ['Townsend', '-x', 140, 128, -300, 0, -262, -1.75, -146, -1.75, -120, -1.9, -98, -1.9, -74, -1.65, -14, -1.65, 14, -1.4, 262, -1.4, 292, 0], /* left of the green bicycle lane, not between it and the parked cars */ ['Townsend', '+x', -220, 135.6, -500, -3.1, -405, -2.85, -262, -2.45, -150, -2.15, -118, -1.95, -100, -.2, -86, .2, -74, .9, -62, .4, -50, 0, 14, 0, 20, -.4, 262, -.4, 290, 0],
    ['Brannan', '-x', 140, -65, -300, 0, -262, -.85, -122, -.85, -20, -1.15, 44, -1.1, 262, -1.1, 292, -2, 366, -2.1, 391, -.9, 405, -.35, 432, 0], ['Brannan', '+x', 330, -60.6, 270, 0, 292, .45, 317, .7, 341, .6, 372, 0],
    ['Bryant', '+x', -200, -247.7, -500, -.95, -262, -.95, -18, -.9, 5, 0], ['Bryant', '+x', -200, -250.7, -500, -1.05, -262, -1.05, -18, -1, 5, 0, 272, 0, 292, .9, 366, .8, 390, 0], ['Bryant', '+x', -200, -253.8, -500, -1.15, -262, -1.15, -18, -1.05, 5, 0, 272, 0, 292, 1.1, 366, 1, 390, 0], ['Bryant', '+x', -200, -257.6, -264, -.4, 5, -.4], ['Bryant', '+x', -200, -260.6, -264, -.4, 5, -.4],
    ['2nd', '+z', -200, 272.2, -400, 1.5, -244, 1.5, -190, 1.6, -165, 1.4, -142, 0, -60, .5, -44, .9, -16, 1.15, 30, 1.1, 60, .7, 108, .7, 135, 0], ['2nd', '-z', -200, 276.5, -400, 1.3, -244, 1.3, -190, 1.2, -160, .8, -84, .5, -58, .6, -30, .75, 0, .5, 70, .45, 100, .7, 125, .2, 145, 0],
    ['4th', '+z', 180, -286.2, 122, 0, 146, 2, 222, 2, 262, 0], ['4th', '+z', 180, -283, 122, 0, 146, 2.1, 222, 2.1, 262, 0], ['4th', '-z', 180, -270.6, 124, 0, 140, .75, 222, .75, 250, 0]];
  function* lanes(d) {
    const R = Sim.drawn(d), Q = []; for (const r of R) { const P = new Path(r.p); P.bus = r.bus; P.st = r.st; P.sg = r.sg; P.dir = r.sg[0] === '+' ? 1 : -1; P.ax = r.sg[1]; Q.push(P); } yield; yield* relax(Q); yield;
    const out = []; for (const P of Q) { // keep the stretches that are really roadway, and not much beyond the map
      const n = Math.ceil(P.len / 2), ok = i => { P.at(i / n * P.len, tmp); const c = cos(tmp[2]) * .75, s = sin(tmp[2]) * .75; return inMap(tmp[0], tmp[1], 62) && !kerbed(tmp[0], tmp[1]) && !kerbed(tmp[0] + c, tmp[1] - s) && !kerbed(tmp[0] - c, tmp[1] + s); }; let a = -1, bad = 0;
      for (let i = 0; i <= n + 3; i++) { if (i <= n && ok(i)) { if (a < 0) a = i; bad = 0; } else if (a >= 0 && (++bad > 4 || i >= n)) { const e = i - bad; if ((e - a) * P.len / n > 25) { const L = P.cut(a / n * P.len, e / n * P.len); L.bus = P.bus; L.st = P.st; L.sg = P.sg; L.dir = P.dir; L.ax = P.ax; out.push(L); } a = -1; bad = 0; } }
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
    ['2nd', '-z', 276, 'z', 226, 2.9, 150, 2.9, 108, 5.8, 50, 6, 4, 6.2, -38, 6.3, -90, 6.4, -145, 6.5, -230, 6.8, -345, 6.8], ['2nd', '+z', 276, 'z', -345, -7.1, -250, -7.1, -238, -7.8, -170, -7.8, -90, -7.5, 20, -8.1, 66, -8.1, 110, -8.1],
    ['Brannan', '-x', -61, 'x', 745, -6.8, 567, -6.7, 536, -5.5, 482, -5.5, 475, -6.2, 420, -6.2, 385, -9.3, 312, -9.2, 262, -8.9, 143, -9, 60, -8.7, 16, -8.6, -58, -8.5, -73, -8.2, -400, -8.2], ['Brannan', '+x', -61, 'x', -400, 2.85, -195, 2.85, -42, 2.7, 80, 2.5, 155, 2.3, 262, 2.2, 360, 2.2],
    ['Townsend', '-x', 132, 'x', 264, -9.3, 72, -9.2, 14, -9.2, -61, -9.3, -126, -9.2, -160, -8.7, -234, -8.7, -258, -9, -400, -9], ['Townsend', '+x', 132, 'x', -400, 2.7, -115, 2.7, -103, 3.9, -90, 3.9, -74, 6.9, -18, 6.9, 14, 2.6, 40, 2.6, 110, 2.4, 190, 2.2, 262, 2.2],
    ['3rd', '-z', -1, 'z', 340, 7.6, 142, 7.6], ['3rd', '+z', -1, 'z', 143, 6.2, 340, 6.2], // two ways side by side along the east kerb from Townsend southwards, since March 2024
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
    // The law wants the wheels within 18 inches (46 cm) of the kerb. The map's cars stood up to a metre off, on Townsend in the bicycle lane: whoever stands along a kerb and too far out moves up to it
    for (const s of S) { if (gone.has(s) || s.fix) continue; const c = cos(s.yaw), n = sin(s.yaw), w = halfW(s.type), l = TYPES[s.type] / 2 - .3, gap = (side, a) => { const x = s.x - n * a, z = s.z - c * a; for (let u = w; u < w + 1.3; u += .04) if (kerbed(x + c * side * u, z - n * side * u)) return u - w; return 9; };
      for (const side of [1, -1]) { const g = gap(side, 0), f = gap(side, l), b = gap(side, -l); if (max(f, g, b) > 1.25 || max(f, g, b) - min(f, g, b) > .3 || min(f, g, b) < .34) continue; const m = min(f, g, b) - .14 - .18 * abs(sin(s.x * 7.3 + s.z * 3.1)); if (m > .08) { s.x += c * side * m; s.z -= n * side * m; } break; } }
    return lawful(d, S.filter(s => !gone.has(s)));
  }
  // Vans and trucks that stop where they should not, hazard lights on: beside the row, or in the middle turn lane. Places where nothing that drives is in their way: [x, z, heading, type, colour]
  const DOUBLE = [[113, -248.6, -PI / 2, 'van', 0], [-186, -61.9, -PI / 2, 'boxtruck', 2], [204, -61.9, PI / 2, 'van', 2], [-6.2, 80, 0, 'stepvan', 1], [196, 131.1, -PI / 2, 'van', 1], [56, -260.6, -PI / 2, 'stepvan', 0]];
  // Kerbs where stopping is banned, x0, x1, z0, z1: Townsend from Lusk to 3rd, south side (SFMTA board, 17 March 2020: parking taken away for the bus lane; DataSF: its grey meters are off)
  // ... and the hatched ends of the floating row on 3rd between Townsend and King (sfmta.com/media/38522)
  const BARRED = [[-90, -11, 137.5, 143], [1.5, 9.5, 142, 154.5], [1.5, 9.5, 167, 190], [1.5, 9.5, 209, 232], [5.4, 9.5, 142, 232], [1.5, 9.5, 274, 320]], noStop = s => BARRED.some(b => s.x > b[0] && s.x < b[1] && s.z > b[2] && s.z < b[3]);
  // Nobody stands at a hydrant, before a garage door, in a bus stop or on the stripes; in a white zone only with the hazard lights on; one place in five is free
  const beyond = (s, x, z) => { const dx = x - s.x, dz = z - s.z, fx = -sin(s.yaw), fz = -cos(s.yaw); ta[0] = abs(dx * fx + dz * fz) - TYPES[s.type] / 2; ta[1] = abs(dx * fz - dz * fx) - halfW(s.type); return ta; }; // metres past the ends and past the sides
  function lawful(d, S) {
    const HYD = (d.pr && d.pr.fire_hydrant || []).map(h => [C(h[0]), C(h[1])]).concat((City.hw || []).filter(h => h[0] === 'hydrant').map(h => [h[1], h[3]])), ZONE = window.Street && Street.zones ? Street.zones(d) : [], DOOR = [], out = new Set();
    for (const s of [...d.shops || [], ...d.cuts || []]) if (s[5] === 'garage') { let x = C(s[0]), z = C(s[1]); const a = sin(s[2]), b = cos(s[2]); for (let q = 0; q < 24 && kerbed(x, z); q++) { x += a * .4; z += b * .4; } DOOR.push([x + a, z + b, (s[12] || 3.7) / 2]); }
    lawful.HYD = HYD; lawful.DOOR = DOOR; const off = lawful.off = beyond;
    for (const s of S) {
      s.rough = Sim.rough(s.x, s.z); const dice = k => share(abs(s.x * 12.9898 + s.z * 78.233 + s.col * k) * .43758); if (!s.fix && !s.load && s.type !== 'cart') s.type = kind(dice(37.7), dice(61.3), s.rough);
      if (s.load && s.type === 'pickup' && dice(17.9) < .5) s.type = 'oldpickup'; if (s.load && s.type === 'van' && dice(19.3) < .4 * s.rough) s.type = 'oldvan';
      const l = TYPES[s.type] / 2, fx = -sin(s.yaw), fz = -cos(s.yaw), tiny = l < 1.5, K = window.Street && Street.kerbAt && Street.kerbAt(s.x, s.z); s.kerb = !!K && K.d < 4;
      if (noStop(s) || HYD.some(h => { const q = off(s, h[0], h[1]); return q[0] < 4.7 && q[1] < 3.3; }) || DOOR.some(g => { const q = off(s, g[0], g[1]); return q[0] < g[2] && q[1] < 1.6; }) || onZebra(s.x - fx * l, s.z - fz * l, 1.8) || onZebra(s.x, s.z, 1.8) || onZebra(s.x + fx * l, s.z + fz * l, 1.8)) { out.add(s); continue; }
      if (s.kerb) for (const [x, z, r, c] of ZONE) if (hypot(x - s.x, z - s.z) < r + 1.5) { if (c[0] < 100) continue; if (c[0] < 200) out.add(s); else if (!s.fix) s.sig = 3; }
      if (s.fix || s.type === 'cart') { if (TYPES[s.type] > 6.5 && s.type !== 'foodtruck' && s.col % 3 === 1) s.sig = 3; continue; }
      if (s.kerb && s.col % 5 === 2) { out.add(s); continue; } // that Tuesday a fifth fewer meters were paid at 13:20 than on ordinary ones (DataSF imvp-dq3v)
    }
    const R = S.filter(s => !out.has(s)), placed = [];
    for (const s of R) if (HUES[s.type] && !s.fix) { let u = share((s.col * 61 + abs(floor(s.x * 3 + s.z * 7))) / 100); for (let g = 0; g < 6 && !unlike(s, placed, u); g++) { u = share(u + .618); s.type = kind(u, share(u * 7.7 + g * .31), s.rough); } placed.push(s); }
    for (const [x, z, yaw, type, col] of DOUBLE) R.push({ x, z, yaw, type, col, fix: 1, sig: 3, rough: Sim.rough(x, z) });
    return R;
  }

  // Trees and posts as they stand in the town, not as the map has them: does one stand inside this car?
  const staked = s => { if (!City.nearPosts) return false; const c = cos(s.yaw), n = sin(s.yaw), l = TYPES[s.type] / 2, w = halfW(s.type); let in_ = false; City.nearPosts(s.x, s.z, ([x, z, r]) => { const dx = x - s.x, dz = z - s.z; if (abs(n * dx + c * dz) < l + r && abs(c * dx - n * dz) < w + r) in_ = true; }); return in_; }; Sim.staked = staked;
  // Nobody parks across the mouth of an alley: beside the car the road goes on for seven metres where there should be a kerb, and next to that the kerb goes on
  const across = s => {
    let b = 9, h = 0, X = 0, Z = 0; for (const L of Sim.lanes) { if (L.rail || L.far(s.x, s.z, b)) continue; const [q, a] = L.near(s.x, s.z, 0, L.len, b); if (q < b) { b = q; L.at(a, ta); X = ta[0]; Z = ta[1]; h = ta[2]; } } if (b === 9 || abs(cos(h - s.yaw)) < .8) return false;
    const fx = -sin(s.yaw), fz = -cos(s.yaw), k = (X - s.x) * -fz + (Z - s.z) * fx > 0 ? -1 : 1, rx = -fz * k, rz = fx * k, l = TYPES[s.type] / 2, w = halfW(s.type), kerb = (a, c0, c1) => { for (let c = c0; c < c1; c += .2) if (kerbed(s.x + fx * a + rx * c, s.z + fz * a + rz * c)) return true; return false; };
    let open = 0; for (let i = -6; i < 7; i++) if (!kerb(i * l / 6, 0, w + 7)) open++; if (open < 3) return false; for (let a = l + .5; a < l + 9; a += .5) if (kerb(a, w - .3, w + 1.6) || kerb(-a, w - .3, w + 1.6)) return true; return false;
  }; Sim.across = across;

  // Paid places the list of parked cars leaves out: a car at nine in ten of them, where it touches no lane, crossing, door or hydrant. The cars of the list do not stand by the meters, many take
  // half of two places: so whoever comes next looks a little up and down the kerb for a gap that is long enough, as one does
  const EXTRA = 330, ALONG = [0, .7, -.7, 1.4, -1.4, 2.1, -2.1, 2.8, -2.8], pitted = s => (window.Ground && Ground.holes || []).some(h => { const q = beyond(s, h[0], h[1]); return q[0] < h[2] + .4 && q[1] < h[2] + .3; }); // over a pothole
  function* metered(d) {
    if (!(window.Street && Street.kerbAt)) return; Sim.rough(0, 0, d); /* this half runs on the page, the first perhaps in the worker */ const M = (d.pr && d.pr.meter || []).filter(m => (m[2] === 0 || m[2] === 2) && inMap(C(m[0]), C(m[1]), -4)), ZONE = Street.zones ? Street.zones(d) : [], roads = Sim.lanes; let n = 0;
    const free = s => { if (noStop(s)) return false; const fx = -sin(s.yaw), fz = -cos(s.yaw), cx = cos(s.yaw), cz = -sin(s.yaw), l = TYPES[s.type] / 2, w = halfW(s.type);
      for (const a of [-l, 0, l]) { const x = s.x + fx * a, z = s.z + fz * a; for (const b of [-w - .08, 0, w]) if (kerbed(x + cx * b, z + cz * b) || byCar(x + cx * b, z + cz * b, .25)) return false; for (const L of roads) if (L.within(x, z, w + (L.rail ? 1.6 : 1.4))) return false; for (const L of Sim.bikes) if (L.within(x, z, w + .5)) return false; if (onZebra(x, z, a === l ? 8 : 2.2)) return false; }
      if (J.some(j => hypot(j.x - s.x, j.z - s.z) < 17) || ZONE.some(q => hypot(q[0] - s.x, q[1] - s.z) < q[2] + 2.5)) return false;
      if (pitted(s)) return false;
      return !lawful.HYD.some(h => { const q = lawful.off(s, h[0], h[1]); return q[0] < 4.7 && q[1] < 3.3; }) && !lawful.DOOR.some(g => { const q = lawful.off(s, g[0], g[1]); return q[0] < g[2] + .5 && q[1] < 1.8; }); };
    // the same kerb beside the bonnet and the boot: round a corner or at the end of an island a car would lie across others
    const straight = (s, nx, nz, m) => [-.42, .42].every(a => { const u = a * TYPES[s.type], q = Street.kerbAt(s.x - sin(s.yaw) * u, s.z - cos(s.yaw) * u, 0); return q && abs(q.nx * nx + q.nz * nz) > .97 && abs(q.d - m) < .35; });
    const span = (v, x, z) => TYPES[v.type] / 2 * abs(sin(v.yaw) * x + cos(v.yaw) * z) + halfW(v.type) * abs(cos(v.yaw) * x - sin(v.yaw) * z), lies = s => Sim.standing.some(o => abs(o.x - s.x) + abs(o.z - s.z) < 16 && [s, o].every(v => [[sin(v.yaw), cos(v.yaw)], [cos(v.yaw), -sin(v.yaw)]].every(([x, z]) => abs((o.x - s.x) * x + (o.z - s.z) * z) < span(s, x, z) + span(o, x, z) + .3))); // no two within a foot of each other
    for (let i = 0; i < M.length && n < EXTRA; i++) { if (i % 12 === 0) yield; const k = i * 389 % M.length; /* all over the map, not one street full */ if (k % 10 === 9) continue; const [X0, Z0] = M[k], x = C(X0), z = C(Z0), K = Street.kerbAt(x, z, 0); if (!K || K.d > 3.9) continue; let o = 1; if (kerbed(K.x + K.nx * .7, K.z + K.nz * .7)) o = -1; const nx = K.nx * o, nz = K.nz * o; if (kerbed(K.x + nx * .7, K.z + nz * .7)) continue;
      const rough = Sim.rough(K.x, K.z), type = kind(k * 37 % 100 / 100, share(k * .618034), rough), m = halfW(type) + .27, s = { x: K.x + nx * m, z: K.z + nz * m, yaw: atan2(-nz, nx), type, col: 0, kerb: true, rough }; let b = 7, h = null; for (const L of roads) { if (L.rail || L.far(s.x, s.z, b)) continue; const [q, a] = L.near(s.x, s.z, 0, L.len, b); if (q < b) { b = q; h = L.at(a, ta)[2]; } } if (h !== null && cos(h - s.yaw) < 0) s.yaw = wrap(s.yaw + PI); const x0 = s.x, z0 = s.z, fx = -sin(s.yaw), fz = -cos(s.yaw); if (!ALONG.some(o => { if (o) { const q = Street.kerbAt(x0 + fx * o, z0 + fz * o, 0), g = q ? q.nx * nx + q.nz * nz : 0; if (abs(g) < .995) return false; const e = g > 0 ? m : -m; s.x = q.x + q.nx * e; s.z = q.z + q.nz * e; } return straight(s, nx, nz, m) && free(s) && !lies(s); }) || !unlike(s, Sim.standing, k * 61 % 100 / 100)) continue;
      const B = s.box = { x: s.x, z: s.z, fx: -sin(s.yaw), fz: -cos(s.yaw), l: TYPES[type] / 2 + .5, w: halfW(type) + .03 }; for (const c of new Set([-B.l * .6, 0, B.l * .6].map(o => cell(B.x + B.fx * o, B.z + B.fz * o)))) stood.has(c) ? stood.get(c).push(B) : stood.set(c, [B]); block.clear(); Sim.standing.push(s); n++; }
  }

  // the zebra crossings as plain numbers. Is (x, z) nearer than r to one of them?
  let ZEB = new Float64Array(0); const zebras = d => { const L = d.x || []; ZEB = new Float64Array(L.length * 4); L.forEach((q, i) => { for (let k = 0; k < 4; k++) ZEB[i * 4 + k] = C(q[k]); }); };
  Sim.zebra = (x, z, r) => onZebra(x, z, r); Sim.gates = () => lawful.DOOR || [];
  function onZebra(x, z, r) { const Q = ZEB; for (let i = 0; i < Q.length; i += 4) { const a = Q[i], b = Q[i + 1], c = Q[i + 2], d = Q[i + 3]; if (x < (a < c ? a : c) - r || x > (a > c ? a : c) + r || z < (b < d ? b : d) - r || z > (b > d ? b : d) + r) continue; if (near2(x, z, a, b, c, d) < r) return true; } return false; }
  // half on the pavement, or across a narrow island
  const astride = s => { const c = cos(s.yaw), n = sin(s.yaw), l = TYPES[s.type] * .3, w = halfW(s.type) - .16, on = (f, r) => +kerbed(s.x - n * f + c * r, s.z - c * f - n * r), k = on(l, w) + on(l, -w) + on(-l, w) + on(-l, -w); return kerbed(s.x, s.z) ? k < 4 : k > 0; };
  // no tyre on or inside a kerb: whoever stands on the road is moved off it by what is missing
  function offKerb(s) {
    const K = window.Street && Street.kerbAt; if (!K || kerbed(s.x, s.z) && !astride(s)) return; const fx = -sin(s.yaw), fz = -cos(s.yaw), l = TYPES[s.type] * .3, w = halfW(s.type) - .16;
    for (let n = 0; n < 5; n++) { let m = .01, mx = 0, mz = 0; for (const a of [l, 0, -l]) for (const b of [w, -w]) { const x = s.x + fx * a - fz * b, z = s.z + fz * a + fx * b, k = K(x, z); if (!k || k.d > 2.2) continue; const u = (x - k.x) * k.nx + (z - k.z) * k.nz, need = .24 + .14 * abs(k.nx * fx + k.nz * fz) - u; if (abs(u) + .12 > k.d && need > m) { m = need; mx = k.nx * need; mz = k.nz * need; } } if (!mx && !mz) return; s.x += mx; s.z += mz; if (s.box) { s.box.x = s.x; s.box.z = s.z; } }
  }
  // a parked car faces the way its side of the street drives, and leaves the last 20 feet before a crossing free
  function face(s) {
    let b = 6.5, h = 0; for (const L of Sim.lanes) { if (L.rail || L.far(s.x, s.z, b)) continue; const [q, a] = L.near(s.x, s.z, 0, L.len, b); if (q < b) { b = q; h = L.at(a, ta)[2]; } } if (b === 6.5) return false; const c = cos(h - s.yaw); if (abs(c) < .8) return false; if (c < 0) s.yaw = wrap(s.yaw + PI); return true;
  }
  function heed(s) {
    if (!face(s)) return; const fx = -sin(s.yaw), fz = -cos(s.yaw), l = TYPES[s.type] / 2; for (let o = 1; o < 6; o += 2) if (onZebra(s.x + fx * (l + o), s.z + fz * (l + o), 2.6)) { s.out = 1; if (s.box) s.box.l = s.box.w = -9; return; }
  }
  // cars drawn a little far out are moved up to the kerb, so that trucks and bicycles have their width
  function* settle(d) {
    const L = Sim.lanes.map(l => [l, 1.36]).concat(Sim.bikes.map(l => [l, .47])); let n = 0;
    for (const s of Sim.standing) { if (s.fix) { if (s.kerb && s.type !== 'moped') face(s); /* vans at the kerb: on a one-way street those on the left as well */ continue; } if (++n % 40 === 0) yield; if (s.kerb) heed(s); if (s.out) continue; const w = halfW(s.type), fx = -sin(s.yaw), fz = -cos(s.yaw), l = TYPES[s.type] / 2 - .1, gap = (x, z) => { let g = 9, d = 0; for (let i = 0; i < L.length; i++) { const P = L[i][0], m = L[i][1]; if (!P.far(x, z, l + w + m)) for (let o = -l, k = 0; k < 3; o = k++ ? l : 0) { const px = x + fx * o, pz = z + fz * o, [q, at] = P.near(px, pz, 0, P.len, w + m); if (q - w - m < g) { g = q - w - m; P.at(at, ta); d = (ta[0] - x) * -fz + (ta[1] - z) * fx; } } } return [g, d]; };
      let [g, d] = gap(s.x, s.z); if (g >= 0) continue; const a = d > 0 ? -1 : 1, rx = -fz * a, rz = fx * a; let x = s.x, z = s.z; for (let u = 0; u < 12 && g < 0; u++) { const nx = x + rx * .09, nz = z + rz * .09; if ([-l, 0, l].some(o => kerbed(nx + fx * o + rx * (w + .06), nz + fz * o + rz * (w + .06)))) break; x = nx; z = nz; g += .09; } s.x = x; s.z = z; if (s.box) { s.box.x = x; s.box.z = z; } }
  }
  // The first half of the road network: who stands where at the kerb, bicycle lanes, lanes and rails. It needs nothing of the page, so builder.js has it worked out on the
  // other processor, together with the ground that can be reached on foot (City.flood), while the page is busy with the city. Sim.give: [what is sent], Sim.take: puts it in place
  Sim.give = function* (d) { yield* City.flood(); yield* first(d); return { open: City.openMap(), lanes: Sim.lanes, rails: Sim.rails.map(L => Sim.lanes.indexOf(L)), bikes: Sim.bikes, standing: Sim.standing, stood, HYD: lawful.HYD, DOOR: lawful.DOOR }; };
  let given = null; Sim.take = o => { given = o; if (o) City.openMap(o.open); };
  const placed = d => { const path = o => Object.assign(new Path(o.p), o); Sim.lanes = given.lanes.map(path); Sim.rails = given.rails.map(i => Sim.lanes[i]); Sim.bikes = given.bikes.map(path); Sim.standing = given.standing; stood = given.stood; block = new Map(); lawful.HYD = given.HYD; lawful.DOOR = given.DOOR; lawful.off = beyond; };
  function* first(d) {
    play = d.play; J = []; zebras(d); Sim.rough(0, 0, d);
    stood = new Map(); block = new Map(); Sim.bikes = null; Sim.standing = parking(d); for (const q of Sim.standing) { const s = { x: q.x, z: q.z, fx: -sin(q.yaw), fz: -cos(q.yaw), l: TYPES[q.type] / 2 + (q.fix ? .05 : .5), w: max(.4, halfW(q.type) + .03) }; q.box = s; for (const [a, b] of new Set([-s.l * .6, 0, s.l * .6].map(o => cell(s.x + s.fx * o, s.z + s.fz * o))).entries()) stood.has(a) ? stood.get(a).push(s) : stood.set(a, [s]); } block.clear(); yield; let bk = yield* bikes(); yield; const roads = yield* lanes(d); yield; const rl = rails(d); yield; Sim.rails = rl; Sim.lanes = roads.concat(rl);
    Sim.bikes = []; for (const B of bk) { yield; let a = -1; const n = Math.ceil(B.len / 2), ok = i => { B.at(i / n * B.len, tmp); for (const L of Sim.lanes) if (L.within(tmp[0], tmp[1], L.rail ? 1.9 : 1.7) && !(L.at(L.near(tmp[0], tmp[1])[1], ta), abs(sin(ta[2] - tmp[2])) > .5)) return false; return true; }; for (let i = 0; i <= n + 1; i++) { if (i <= n && ok(i)) { if (a < 0) a = i; } else if (a >= 0) { if ((i - 1 - a) * B.len / n > 30) { const L = B.cut(a / n * B.len, (i - 1) / n * B.len); Object.assign(L, { st: B.st, sg: B.sg, dir: B.dir, ax: B.ax, bike: 1 }); Sim.bikes.push(L); } a = -1; } } } // only where it keeps clear of the traffic lanes
    yield* settle(d); n0 = 0; for (const s of Sim.standing) { if (++n0 % 40 === 0) yield; offKerb(s); if (astride(s) && !s.fix) { s.out = 1; if (s.box) s.box.l = s.box.w = -9; } } { const wide = (v, x, z) => TYPES[v.type] / 2 * abs(sin(v.yaw) * x + cos(v.yaw) * z) + halfW(v.type) * abs(cos(v.yaw) * x - sin(v.yaw) * z), L = Sim.standing.filter(s => !s.out).sort((a, b) => (b.fix || 0) - (a.fix || 0)), kept = new Map(), key = (x, z) => Math.floor(x / 12) + ',' + Math.floor(z / 12); // nobody stands inside another
      for (const s of L) { if (++n0 % 40 === 0) yield; let bad = false; for (let i = -1; i < 2 && !bad; i++) for (let k = -1; k < 2 && !bad; k++) for (const o of kept.get(key(s.x + i * 12, s.z + k * 12)) || []) { const dx = o.x - s.x, dz = o.z - s.z; if ([[sin(s.yaw), cos(s.yaw)], [cos(s.yaw), -sin(s.yaw)], [sin(o.yaw), cos(o.yaw)], [cos(o.yaw), -sin(o.yaw)]].every(([x, z]) => abs(dx * x + dz * z) < wide(s, x, z) + wide(o, x, z) + .12)) { bad = true; break; } } if (bad) { s.out = 1; if (s.box) s.box.l = s.box.w = -9; } else { const q = key(s.x, s.z); kept.has(q) ? kept.get(q).push(s) : kept.set(q, [s]); } } }
    Sim.standing = Sim.standing.filter(s => !s.out);
    // keep road lanes clear of tracks that run alongside
    for (const L of roads) { yield; let moved = false; const P = [], O = [], n = Math.ceil(L.len / 3); for (let i = 0; i <= n; i++) { L.at(i / n * L.len, tmp); let o = 0; for (const R of rl) { if (R.far(tmp[0], tmp[1], 2.75)) continue; const [q, s] = R.near(tmp[0], tmp[1], 0, R.len, 2.75); if (q > 2.75) continue; R.at(s, ta); const h = abs(sin(ta[2] - tmp[2])); if (h > .3) continue; const side = sign((tmp[0] - ta[0]) * cos(tmp[2]) - (tmp[1] - ta[1]) * sin(tmp[2])) || 1; o = side * (2.75 - q); moved = true; } P.push(tmp.slice()); O.push(o); }
      if (moved) { const q = P.map((p, i) => { let o = 0, w = 0; for (let k = -4; k <= 4; k++) { const v = O[clamp(i + k, 0, n)]; if (abs(v) > abs(o)) o = v; w++; } return [p[0] + cos(p[2]) * o, p[1] - sin(p[2]) * o, p[2], o]; }), s = q.map((p, i) => { const a = q[max(0, i - 2)], b = q[min(n, i + 2)], o = (a[3] + p[3] * 2 + b[3]) / 4; return [P[i][0] + cos(p[2]) * o, P[i][1] - sin(p[2]) * o]; }); const N = new Path(s); L.p = N.p; L.s = N.s; L.len = N.len; } }
  }
  // 2nd northbound. The street survey in ground.js (2nd, G and T) paints a raised track.
  // Keep the asphalt line for siting the posts, then follow the green strip. [z,x] in
  // metres, allowing for the boxes at -40 and 4 and the poles at -168 and 86. The tapers are estimates.
  // Each row begins and ends at the old road position, so those points give z alone.
  const SECOND = [
    [[-248], [-239, 284.1], [-177, 284.1], [-169, 283.43], [-167, 283.43], [-159, 284.0], [-154, 284.0], [-145, 283.35], [-85, 283.4], [-76]],
    [[-55], [-48, 283.5], [-42, 283.14], [-38, 283.14], [-31, 283.6], [-9, 283.5], [2, 282.85], [6, 282.85], [14, 283.42], [29, 283.45], [50, 283.25], [78, 283.25], [85, 282.7], [87, 282.7], [94, 283.15], [110, 283.4], [115, 283.4], [124]]
  ];
  // A quarter metre between samples. The zeroes outside the painted stretches leave
  // every other bicycle lane on the road. No search through the survey while riding.
  const firstZ = -250, samples = 4 * (126 - firstZ), trackX = new Float32Array(samples), rise = new Float32Array(samples);
  const raised = (x, z) => {
    if (x < 281 || x > 285) return false;
    const i = Math.round((z - firstZ) * 4); return i >= 0 && i < samples && abs(x - trackX[i]) < .82;
  };
  function secondTrack(L) {
    if (L.st !== '2nd' || L.sg !== '-z') return L;
    const p = L.p.map(([x, z]) => {
      for (const row of SECOND) if (z > row[0][0] && z < row[row.length - 1][0]) {
        let i = 1; while (row[i][0] < z) i++;
        const a = row[i - 1], b = row[i], u = i === 1 ? x : a[1], v = i === row.length - 1 ? x : b[1];
        return [u + (v - u) * ease((z - a[0]) / (b[0] - a[0])), z];
      }
      return [x, z];
    });
    const raw = new Float32Array(samples);
    for (let j = 1, i = samples - 1; i >= 0; i--) {
      const z = firstZ + i * .25;
      if (!SECOND.some(row => z >= row[0][0] && z <= row[row.length - 1][0])) continue;
      while (j < p.length - 1 && p[j][1] > z) j++;
      const a = p[j - 1], b = p[j]; if (a[1] < z || b[1] > z) continue;
      const x = trackX[i] = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]);
      // The green mesh spans the whole stripe even where we pass a pole on
      // the road side of its centre. Match ground.js area2 at these detours.
      const s = z - 1.4, paint = s >= -178 && s <= -162 || s >= -47 && s <= -26 || s >= -9 && s <= 29;
      if (paint) raw[i] = .168; // height of the strip between its vertices, above the kerb ramp
      else if (kerbed(x, z)) raw[i] = City.ground(x, z) - road(x, z);
    }
    // Give the wheel a short ramp wherever the sampled kerb ends abruptly.
    for (let i = 5; i < samples - 5; i++) for (let j = -5; j <= 5; j++) rise[i] += raw[i + j] * (6 - abs(j)) / 36;
    return Object.assign(new Path(p), { st: L.st, sg: L.sg, dir: L.dir, ax: L.ax, bike: 1 });
  }
  let riderPaths;
  function* network(d) {
    if (given) { play = d.play; J = []; zebras(d); placed(d); yield; } else yield* first(d); const rl = Sim.rails, roads = Sim.lanes.filter(L => !L.rail);
    // Sim.bikes is the road reservation used for posts, parking and loading.
    // Adjust only the paths used by moving riders. Keep the buffer on the road.
    trackX.fill(0); rise.fill(0);
    const X = (d.x || []).map(x => [C(x[0]), C(x[1]), C(x[2]), C(x[3])]);
    const crossings = (P, a, b, g) => { const o = []; for (const x of X) { if (abs(x[0] - g.x) + abs(x[1] - g.z) > 110) continue; for (let i = 0; i + 1 < P.p.length; i++) { if (P.s[i + 1] < a || P.s[i] > b) continue; const p = P.p[i], q = P.p[i + 1], ex = q[0] - p[0], ez = q[1] - p[1], fx = x[2] - x[0], fz = x[3] - x[1], D = ex * fz - ez * fx; if (abs(D) < 1e-6) continue; const t = ((x[0] - p[0]) * fz - (x[1] - p[1]) * fx) / D, u = ((x[0] - p[0]) * ez - (x[1] - p[1]) * ex) / D; if (t >= 0 && t <= 1 && u >= -.04 && u <= 1.04) { const s = P.s[i] + t * (P.s[i + 1] - P.s[i]); if (s >= a && s <= b) o.push(s); } } } return o.sort((p, q) => p - q); };
    // where each lane passes each signal
    const ALL = Sim.lanes.concat(Sim.bikes.map(secondTrack)), cuts = new Map(ALL.map(L => [L, []]));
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
    for (const k of Sim.links) { k.at(k.len / 2, tmp); k.bus = !!k.L.bus && tmp[1] < 130; } // red: for buses
    for (const j of J) { yield; // phases: grid streets by heading, elsewhere by whether the street runs through
      for (const k of j.ins) { k.L.at(k.stop, tmp); k.h = tmp[2]; k.px = tmp[0]; k.pz = tmp[1]; } for (const k of j.outs) { k.L.at(k.exit, tmp); k.oh = tmp[2]; k.ox = tmp[0]; k.oz = tmp[1]; }
      for (const k of j.ins) k.ax = j.s.t === 3 ? (k.L.rail || k.out || j.ins.some(o => o.out && o.L.st === k.L.st && o.L.sg === k.L.sg) ? 'x' : 'z') : abs(sin(k.h)) > .7 ? 'x' : 'z';
      for (const k of j.ins) { if (k.out) move(j, k, k, 'S'); }
      for (const k of j.ins) { if (k.L.rail || j.s.t === 2) continue; const same = j.ins.filter(o => o.L.st === k.L.st && o.L.sg === k.L.sg && !o.L.rail && !o.L.bike === !k.L.bike), off = o => (o.px - k.px) * cos(k.h) - (o.pz - k.pz) * sin(k.h), rightmost = same.every(o => off(o) < .5), leftmost = same.every(o => off(o) > -.5); // + is to the right
        let got = false; for (const pass of [0, 1]) { if (pass && (got || k.out)) break; for (const side of ['R', 'L']) { if (!pass && !(side === 'R' ? rightmost : leftmost)) continue; if (side === 'L' && k.L.st === 'King') continue; const T = j.outs.filter(o => { if (o.L.rail || !o.L.bike !== !k.L.bike || o.L.st === k.L.st) return false; const t = wrap(o.oh - k.h); return side === 'R' ? t < -.7 && t > -2.4 : t > .7 && t < 2.4; }), red = T.filter(o => o.out && o.out.bus); if (red.length) { T.splice(0, 99, ...T.filter(o => !red.includes(o))); if (side === 'L') { const m = move(j, k, red[0], side); if (m) m.only = 1; } } // near lane first; into the red lane only buses turn
          T.sort((a, b) => (side === 'R' ? -1 : 1) * ((a.ox - b.ox) * cos(k.oh ?? a.oh) * 0 + (hypot(a.ox - k.px, a.oz - k.pz) - hypot(b.ox - k.px, b.oz - k.pz)) * -1)); for (const o of T) if (move(j, k, o, side)) { got = true; break; } } } }
      j.mv.forEach((m, i) => m.i = i); for (const m of j.mv) { m.pts = []; for (let s = 0; s <= m.len + .01; s += .75) m.pts.push(m.at(s).slice(0, 2)); }
      for (const m of j.mv) { m.clr = j.mv.map(n => { if (m === n) return -1; const w = m.bike && n.bike ? 1.15 : m.bike || n.bike ? 1.66 : 1.05 + (m.rail || n.rail ? 1.65 : 1.55); let c = -1; const sib = m.from === n.from; for (let i = 0; i < m.pts.length; i++) { let hit = false; for (let u = 0; u < n.pts.length;) { const q = hypot(n.pts[u][0] - m.pts[i][0], n.pts[u][1] - m.pts[i][1]) - w; if (q < 0) { hit = true; break; } u += max(1, floor(q / .75)); } if (hit) c = i * .75 + .75; else if (sib && !m.meet && c >= 0) break; } if (m.to === n.to) c = 1e3; return c; }); }
    }
    for (const j of J) for (const m of j.mv) if (m.turn === 'R') m.nor = d.signs.some(q => d.sgn[q[0]] === 'nor_red' && hypot(C(q[1]) - j.x, C(q[2]) - j.z) < 27 && abs(wrap(q[3] - m.from.L.at(m.from.b, ta)[2])) < .7); // NO TURN ON RED
    yield* metered(d); yield; Sim.standing = Sim.standing.filter(s => { if (pitted(s)) { if (s.box) s.box.l = s.box.w = -9; return false; } if (s.fix ? !staked(s) : !staked(s) && !across(s)) return true; if (s.box) s.box.l = s.box.w = -9; return false; }); block.clear();
    yield; for (const L of roads) L.right = !roads.some(o => o !== L && o.st === L.st && o.sg === L.sg && (o.at(o.len / 2, ta), L.at(L.near(ta[0], ta[1])[1], tmp), (ta[0] - tmp[0]) * cos(tmp[2]) - (ta[1] - tmp[1]) * sin(tmp[2]) > 1));
    for (let again = true; again;) { again = false; for (const k of Sim.links) if (k.bike && k.j && !k.mv.length) { again = true; Sim.links.splice(Sim.links.indexOf(k), 1); for (const j of J) for (const m of j.mv) if (m.to === k) m.from.mv = m.from.mv.filter(q => q !== m); break; } } // a bike lane that leads nowhere is not ridden
    for (const k of Sim.links) k.wide = !k.bike && !k.rail && !Sim.standing.some(q => k.L.within(q.x, q.z, halfW(q.type) + 1.33, k.a, k.b)); // a bus fits through
    yield* vary(Sim.standing); block.clear();
    for (const k of Sim.links) k.thru = k.wide; for (let again = true; again;) { again = false; for (const k of Sim.links) if (k.thru && k.j) { const S = k.mv.find(m => m.turn === 'S'); if (!S || !S.to.thru) { k.thru = false; again = true; } } } // from here a long vehicle can leave the map without turning a corner
    Sim.links = Sim.links.filter(k => k.len > 3); // speeds allowed by bends, and stations
    // Only routes that survived the cuts, including their turns and crossings.
    riderPaths = Sim.links.filter(k => k.bike).flatMap(k => [k, ...k.mv]);
    yield; for (const k of Sim.links) { const n = Math.ceil(k.len / 4); k.cap = []; for (let i = 0; i <= n; i++) { const s = i / n * k.len; k.at(s - 6, ta); k.at(s + 6, tb); const c = abs(wrap(tb[2] - ta[2])) / 12; k.cap.push(min(k.lim, Math.sqrt((k.rail ? 1.1 : 1.8) / max(c, 1e-3)))); } for (let i = n - 1; i >= 0; i--) k.cap[i] = min(k.cap[i], Math.sqrt(k.cap[i + 1] ** 2 + 2 * 1.4 * k.len / n)); k.entry = !Sim.links.concat(...J.map(j => j.mv)).some(m => m.to === k); }
    for (const h of City.hw || []) if (h[0] === 'stop') for (const k of Sim.links) { if (k.rail || k.bike || !k.wide || !(k.st === '3rd' ? k.L.right : k.st === '4th' ? k.sg !== '-z' && k.L.sg === '+z' : k.st === 'Townsend' && k.L.sg === '+x')) continue; const [q, s] = k.L.near(h[1], h[3], k.a, k.b); if (q < 7 && s - k.a > 14 && k.b - s > 4) (k.halt = k.halt || []).push(s - k.a - 5); } // the pole stands by the front door
    yield; for (const k of Sim.links) { k.side = []; if (k.rail || k.bike || k.len < 60) continue; k.at(k.len * .6, tmp); for (const o of Sim.links) { if (o === k || o.rail || o.bike || o.j !== k.j || o.st !== k.st || o.L.sg !== k.L.sg || o.len < 60) continue; const [q, at] = o.L.near(tmp[0], tmp[1], o.a, o.b); if (q < 2.4 || q > 4.6) continue; o.L.at(at, ta); k.side.push({ k: o, right: (ta[0] - tmp[0]) * cos(tmp[2]) - (ta[1] - tmp[1]) * sin(tmp[2]) > 0, ends: !o.mv.some(m => m.turn === 'S') && k.mv.some(m => m.turn === 'S') }); } } // the lanes beside this one. ends: only for turning off
    yield; for (const L of rl) { L.stn = []; for (const p of d.plat || []) { if (p[2] < 50) continue; let x = 0, z = 0; const n = p[0].length / 2; for (let i = 0; i < n; i++) { x += C(p[0][i * 2]) / n; z += C(p[0][i * 2 + 1]) / n; } const [q, s] = L.near(x, z); if (q > 6.5) continue; const o = L.stn.find(o => abs(o.s - s) < 45); if (o) { o.a.push(s); o.s = o.a.reduce((a, b) => a + b) / o.a.length; } else L.stn.push({ s, a: [s] }); } }
  }
  // Places where a driverless car can pull in for a rider: a clear stretch of kerb on the right of the outer lane. off: how far the car moves over
  const ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t)), IN = 15, OUT = 14, shiftAt = (p, s) => p.off * ease(s < p.s ? 1 - (p.s - s - 2) / (p.I || IN) : 1 - (s - p.s - 2) / OUT);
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
      for (; R > (k.L.bike ? 2.4 : 4.6) && !ok; R -= 1.2) { const T = R * tan, X = [k.px + ax * t, k.pz + az * t], p = [[k.px, k.pz], [X[0] - ax * T, X[1] - az * T]], sg = turn === 'R' ? -1 : 1, cx = p[1][0] - cos(k.h) * R * sg, cz = p[1][1] + sin(k.h) * R * sg; for (let i = 1; i < 10; i++) { const a = k.h + sg * th * i / 10; p.push([cx + cos(a) * R * sg, cz - sin(a) * R * sg]); } p.push([X[0] + bx * T, X[1] + bz * T], [o.ox, o.oz]); P = new Path(p); ok = true; for (let s = 0; s < P.len; s += 1.5) { P.at(s, tmp); if (!clearRoad(tmp[0], tmp[1], tmp[2], k.L.bike ? .45 : 1.05, k.L.bike)) { ok = false; break; } } lim = Math.sqrt(2.2 * R); }
      if (!ok) return null;
    }
    const m = { j, from, to, turn, P, len: P.len, lim, cars: [], rail: k.L.rail, bike: k.L.bike, ax: k.ax, meet: false, st: k.L.st, at: (s, q) => P.at(s, q), cap: null }; { const n = Math.ceil(m.len / 4); if (turn === 'S') { m.cap = []; for (let i = 0; i <= n; i++) { const s = i / n * m.len; P.at(clamp(s - 6, 0, m.len), ta); P.at(clamp(s + 6, 0, m.len), tb); m.cap.push(min(lim, Math.sqrt((m.rail ? 1.1 : 1.8) / max(abs(wrap(tb[2] - ta[2])) / 12, 1e-3)))); } } else m.cap = Array(n + 1).fill(lim); }
    j.mv.push(m); from.mv.push(m); return m;
  }

  // ---------- vehicles
  Sim.init = (d, traffic, crowd) => { for (const _ of Sim.steps(d, traffic, crowd)); };
  Sim.steps = function* (d, traffic, crowd) { // the same in small steps, so the page can breathe while loading
    Sim.t = nextParcel = 0; blind.until = -1; Sim.d = d; Sim.cars = []; if (typeof Builder !== 'undefined' && Builder.late) { let got = Builder.late(); if (got && got.then) yield got.then(v => { got = v; }); Sim.take(got); } yield* network(d); trips(); places(d); yield; Sim.J = J; const R = Sim.links.filter(k => !k.rail && !k.bike && k.len > 30), tot = R.reduce((a, k) => a + k.len, 0);
    for (let i = 0; i < traffic; i++) { let u = ((i * .6180339) % 1) * tot, k = R[0]; for (const r of R) { k = r; if ((u -= r.len) < 0) break; } const c = make((n => i % 9 === 4 ? 'bus' : Sim.pick(n))(floor(rnd() * 100))); let ok = false; for (let t = 0; t < 40 && !ok; t++) { const l = c.type === 'bus' ? busLink() || k : t < 4 ? k : R[floor(rnd() * R.length)]; ok = put(c, l, 8 + rnd() * max(0, l.len - 20)); } if (!ok) hide(c); }
    wanted = Math.round(traffic * .15); { const B = Sim.links.filter(k => k.bike && k.len > 24); if (B.length) for (let i = 0; i < Math.round(traffic * .34); i++) { const c = make(pickRider()); c.bike = 1; c.top = top(c); let ok = false; for (let t = 0; t < 30 && !ok; t++) { const k = B[floor(rnd() * B.length)]; ok = put(c, k, 4 + rnd() * max(0, k.len - 14)); } if (!ok) hide(c); } }
    for (const L of Sim.rails) { const K = Sim.links.filter(k => k.L === L), n = L.len > 900 ? 2 : 1; for (let i = 0; i < n; i++) { const c = make('lrv'), k = K.reduce((a, b) => { const v = q => abs(q.a + q.len / 2 - L.len * (i + (L.dir > 0 ? .32 : .55)) / n) - (q.len > 60 ? 200 : 0); return v(b) < v(a) ? b : a; }); c.home = L; put(c, k, min(k.len - 12, k.len / 2)); } }
    for (const s of Sim.standing) [s.y, s.pitch, s.roll] = City.rest(s.x, s.z, s.yaw, TYPES[s.type], halfW(s.type), kerbed(s.x, s.z) ? City.ground : road); // how what is parked stands: on its own four wheels
    yield; yield* crowdInit(d, crowd); yield* bays(d);
  };
  // Where people here drive to: [weight, street, way]. A trip ends where that street leaves the map. What each way out carries is judged from the size of the streets (data/out_traffic.md)
  const ENDS = [[20, 'Sterling', '-z'] /* the ramp to the Bay Bridge */, [20, 'King', '-x'] /* past the station to I-280 */, [17, 'King', '+x'] /* the Embarcadero */, [19, '3rd', '-z'] /* downtown */, [8, '2nd', '-z'], [6, 'Brannan', '-x'], [5, 'Townsend', '-x'], [5, '4th', '+z'] /* Mission Bay */]; let bound = false;
  function trips() { bound = typeof Route !== 'undefined' && !!Route.fields; if (bound) Route.fields(Sim.links, ENDS.map(([, st, sg]) => Sim.links.filter(k => !k.mv.length && !k.rail && !k.bike && k.st === st && k.L.sg === sg))); }
  function sane(k, g) { // does one get there from this lane without passing a junction twice? Nobody who means to go there would be here otherwise
    const S = k.sane = k.sane || []; if (S[g] !== undefined) return S[g]; let q = k, ok = k.eta[g] < 1e4; const seen = new Set(); for (let n = 0; ok && n < 40 && q.mv.length; n++) { let m = null, l = q; for (const e of [q, ...q.side.map(o => o.k)]) for (const o of e.mv) if (o.eta[g] < (m ? m.eta[g] - 5 : 1e4)) { m = o; l = e; } if (!m || seen.has(l.j)) ok = false; else { seen.add(l.j); q = m.to; } } return S[g] = ok; }
  function errand(c) { // a new goal, by weight, among those that lie ahead
    c.goal = -1; const k = c.link; if (!bound || c.bike || LONG[c.type] || c.type === 'lrv' || !k.eta) return; let t = 0; for (let g = 0; g < ENDS.length; g++) if (sane(k, g)) t += ENDS[g][0]; let u = rnd() * t; for (let g = 0; g < ENDS.length; g++) if (sane(k, g) && (u -= ENDS[g][0]) < 0) { c.goal = g; c.due = k.eta[g]; return; }
  }
  // City buses: up 3rd in the red lane (15, 30, 45, 8); the 30 and 45 come down 4th, turn into Townsend and again into 3rd; the 8 comes along Bryant (data/out_streetlife.md)
  const busLink = () => { const u = rnd(), B = Sim.links.filter(k => !k.rail && !k.bike && k.len > 60 && k.wide && (u < .5 ? k.st === '3rd' && k.L.right && k.mv.some(m => m.turn === 'S') : u < .85 ? k.st === '4th' && k.L.sg === '+z' && k.len > 60 && k.mv.some(m => m.turn === 'S') && lineOf(k) || k.st === 'Townsend' && k.L.sg === '+x' && k.mv.some(m => m.only) : k.st === 'Bryant' && k.L.sg === '+x' && k.mv.some(m => m.only || m.to.st === '3rd'))); return B[floor(rnd() * B.length)]; };
  const lineOf = k => { for (let g = 0; k && g < 6; g++) { if (k.mv.some(m => m.turn === 'L' && m.to.st === 'Townsend')) return true; const S = k.mv.find(m => m.turn === 'S'); k = S && S.to; } return false; }; // does this lane lead to the turn into Townsend?
  const busWay = k => k.mv.find(m => m.only) || k.st === '4th' && k.mv.find(m => m.turn === 'L' && m.to.st === 'Townsend') || k.st === 'Bryant' && k.mv.find(m => m.turn === 'L' && m.to.st === '3rd') || k.mv.find(m => m.turn === 'S') || k.mv[0];
  const top = c => ({ cyclist: 5.4, ebike_r: 6.4, scooter_r: 5.6, scooter_h: 5.4, cargobike: 4.6 }[c.type] || 20) * (.88 + rnd() * .22); // riders keep to a riding pace, m/s
  const make = type => { const c = { L: null, link: null, s: 0, v: 0, a: 0, type, len: TYPES[type], col: hue(type, rnd()), f: .93 + rnd() * .1, x: 1e5, z: 1e5, y: 0, yaw: 0, pitch: 0, wait: 0, dwell: 0, mv: null, go: false, trail: [], held: 0, stn: null, no: false, n: 0, home: null, tr: null, bike: 0, top: 20, roll: 0, pax: 0, sig: 0, blinkTrip: -1, blinkSide: 0, blinkAt: 0, blinkHz: 0, door: 0, steer: 0, pick: null, lc: null, think: 0, born: 1, rest: 0, shy: 0, hold: 0, red: false, vx: 0, vz: 0, live: 0, off: 0, yo: 0, want: 0, lv: 0, ps: 0, lw: 0, sr: 0, srv: 0, sp: 0, spv: 0, bad: 0, badT: 0, haz: 0, stay: 0, hurt: 0, brk: 0, see: 0, rt: 0, told: 0, scare: 0, blind: 0, bide: 0, rev: 0, jam: 0, skd: 0, hush: 0, flash: 0, pass: null, lame: 0, when: 0, seek: null, s0: 2.1, T: 1.25, wits: .5, look: 0, nice: false, nosy: 7, behind: 0, let: 0, lets: 0, shut: 0, beeped: 0, pk: null, goal: -1, due: 0 }; Sim.cars.push(c); return c; };
  const hide = c => { leave(c); c.link = null; c.x = c.z = 1e5; c.v = 0; };
  const leave = c => { c.pk = null; if (c.lc) { c.lc = null; const i = SHIFT.indexOf(c); if (i >= 0) SHIFT.splice(i, 1); } if (c.link) { const a = c.link.cars, i = a.indexOf(c); if (i >= 0) a.splice(i, 1); } if (c.mv) drop(c); };
  const drop = (c, m = c.mv) => { const a = m && m.j.act, i = a ? a.findIndex(q => q.c === c && q.m === m) : -1; if (i >= 0) a.splice(i, 1); };
  function route(c) { const k = c.link, M = k.mv; c.mv = null; c.go = c.red = false; c.held = 0; c.shy = 7; if (AUTO[c.type] && !c.pick && c.rest < 0 && k.bays && rnd() < .85 && !k.cars.some(o => o.pick)) { const L = k.bays.filter(b => b.s > c.s + 48); if (L.length) { const b = L[floor(rnd() * L.length)]; c.pick = { k, s: b.s, off: b.off, t: -1, end: 9 + rnd() * 5, step: 0, w: 0, plan: 0, q: null, out: 0, in: 0, sx: 0, sz: 0, dx: 0, dz: 0, yaw: 0 }; } } if (!M.length) return; if (c.type === 'bus') { c.mv = busWay(k); return; } const own = k.mv.some(m => m.only) ? M.filter(m => !m.only) : M; if (!own.length) return; if (k.bus) { const R = own.find(m => m.turn === 'R'); if (R) { c.mv = R; return; } } if (c.lame && !LONG[c.type]) { const R = own.find(m => m.turn === 'R'); if (R) { c.mv = R; return; } } /* a broken one: off the big street */ if (c.goal >= 0 && !LONG[c.type] && !c.bike) { if (k.eta[c.goal] > c.due + 25) errand(c); /* in the wrong lane at the last junction: rather than round the block, somewhere else that lies ahead */ if (c.goal >= 0) c.due = k.eta[c.goal]; let b = null; for (let again = 0; again < 2 && !b && c.goal >= 0; again++) { for (const m of own) if (m.eta[c.goal] < (b ? b.eta[c.goal] : 1e4)) b = m; if (!b) errand(c); } if (b) { c.mv = b; return; } } const S = own.find(m => m.turn === 'S'); if (S && (LONG[c.type] || c.type === 'lrv' || own.length === 1 || rnd() < .66)) { c.mv = S; return; } const T = own.filter(m => m !== S); c.mv = T[floor(rnd() * T.length)] || S; }
  function put(c, k, s) { // place a vehicle on a road link if there is a proper gap
    if (!k.bike !== !c.bike || (c.type === 'bus' ? !k.wide : LONG[c.type] && !k.thru) || k.bus && c.type !== 'bus') return false; if (s < c.len / 2 && !k.entry) return false; for (const o of k.cars) if (abs(o.s - s) < (o.len + c.len) / 2 + (o.s < s ? 9 + o.v * 1.6 : 14)) return false; for (const q of SHIFT) if (q !== c && q.lc.from === k && abs(q.s + q.lc.back - s) < (q.len + c.len) / 2 + 9) return false; for (const m of J.flatMap(j => j.act)) if (m.m.to === k && s < 30 + c.len) return false; if (k.len - s < c.len / 2 + 6) return false;
    leave(c); c.link = k; c.L = k.L; c.s = s; c.v = k.cap[floor(s / k.len * (k.cap.length - 1))] * .7; if (c.bike) c.v = min(c.v, c.top); if (k.len - s < 40) c.v = min(c.v, 4); c.a = 0; c.trail = [null, null]; c.n = (c.n || 0) + 1; c.stn = null; c.dwell = 0; c.wait = 0; c.pick = c.lc = null; c.think = rnd() * 2; c.sig = c.door = c.steer = c.hold = 0; if (!c.bike) { c.top = 20; c.beam = 0; } calm(c); c.rest = rnd() * 16; nature(c); c.shy = 7; c.pax = AUTO[c.type] ? [0, 1, 1, 2, 3, 0][floor(rnd() * 6)] : 0; k.cars.push(c); k.cars.sort((a, b) => b.s - a.s); errand(c); route(c); pose(c); return true;
  }
  // No two drive alike (figures: data/out_feel_traffic.md, "Heads of their own"). s0: the room left when standing, T: seconds kept to the one ahead, wits: 0 is off at once, 1 is somewhere else with the mind,
  // nice: stops for people who wait at a crossing without a signal, nosy: how fast they still go past a crash, m/s. A driverless car is always the same: longer gaps, never late, always polite
  const bell_ = () => (toss() + toss() + toss() - 1.5) * 2, nature = c => { const au = AUTO[c.type], g = bell_(), t = bell_(), u = toss(), n = toss(); c.wits = u; c.look = c.behind = c.let = c.lets = c.shut = c.beeped = 0; if (c.type === 'lrv') return; if (c.bike) { c.s0 = 1.4 + .8 * n; return; } c.s0 = au ? 3 : clamp(2.6 * Math.exp(.42 * g), 1.25, 5.4) + (LONG[c.type] ? .6 : 0); c.T = au ? 1.7 : clamp(1.3 * Math.exp(.28 * t), .8, 2.3); c.nice = n < .55; c.nosy = au ? 6.7 : 4.6 + 4 * u; };
  const wake = c => AUTO[c.type] ? A.who ? .5 : .9 : c.bike ? .2 + .5 * c.wits : A.who ? .25 + .85 * c.wits : c.wits > .93 ? 4.2 + (c.wits - .93) * 40 : .6 + 1.9 * c.wits * c.wits + .3 * c.wits; // from the moment one could go until one goes
  // a point s metres along the vehicle's own way, which may lie on the link behind or ahead
  function along(c, s, o) { let k = c.link; if (s < 0) { for (const q of c.trail) { if (!q) break; s += q.len; k = q; if (s >= 0) break; } } else for (let g = 0; s > k.len && g < 3; g++) { const n = k.to || (k === c.link || g ? c.mv && k.mv && c.mv.from === k ? c.mv : null : null); if (!n) break; s -= k.len; k = n; } return k.at(s, o); }
  const aside = (c, s, o) => { const f = shiftAt(c.pick, s); o[0] += cos(o[2]) * f; o[1] -= sin(o[2]) * f; };
  // Changing lanes: the indicator goes on, and a good second later, if there is still room, the car belongs to the other lane and comes over in some three seconds
  const slide = (c, s, o) => { const l = c.lc, f = l.off * (1 - ease((s - l.s) / l.d)); o[0] += cos(o[2]) * f; o[1] -= sin(o[2]) * f; }, SHIFT = [];
  const DELIVERY_VIEW = 78; // assumed distance in metres over which a delivery draws attention and backs up traffic
  const SHARE_LANE = .7; // fraction of the manoeuvre spent partly in the original lane
  function roomIn(c, k, n, s) { // may c come into lane n at s?
    for (const o of n.cars) { const d = o.s - s, l = (o.len + c.len) / 2; if (d >= 0 ? d - l < 5 + max(0, c.v - o.v) * 2.4 : -d - l < 5 + o.v * .8 + max(0, o.v - c.v) * 3) return false; if (o.lc && abs(d) < 26) return false; }
    for (const q of SHIFT) if (q !== c && q.lc.from === n && abs(q.s + q.lc.back - s) < 26) return false; // nor while somebody who is leaving that lane still has his body in it
    const i = k.cars.indexOf(c), a = k.cars[i - 1], b = k.cars[i + 1];
    // On changing lanes the driver starts following traffic in the new lane.
    // First check where the old leader would stop under ordinary braking
    // (2 m/s²), or its current braking if harder. Keep a metre to spare.
    if (a && a.s - c.s < (a.len + c.len) / 2 + c.lc.d + 1) {
      const gap = a.s - c.s - (a.len + c.len) / 2;
      if (gap + a.v * a.v / (2 * max(2, -a.a)) < c.lc.d * SHARE_LANE + 1) return false;
      // A delivery queue can stop short. Allow for the entire manoeuvre.
      for (let j = i - 1; j >= 0 && k.cars[j].s - a.s < DELIVERY_VIEW; j--) if (k.cars[j].pick?.delivery) return false;
    }
    if (a && a.s - c.s - (a.len + c.len) / 2 < 4 + max(0, c.v - a.v) * 2 || b && c.s - b.s - (b.len + c.len) / 2 < 3 + b.v * .9 + max(0, b.v - c.v) * 3) return false; if (c.behind > 1) { const al = -(me.x - c.x) * sin(c.yaw) - (me.z - c.z) * cos(c.yaw) - c.len / 2 - 2.28; return al > 3.5 + max(0, c.v - me.v) * 2.5 && !n.L.within(me.x, me.z, 2.3); } return hypot(me.x - c.x, me.z - c.z) > 17 + me.v * 1.2;
  }
  const lane_ = (k, g) => { let t = 1e5; for (const m of k.mv) if (m.eta && m.eta[g] < t) t = m.eta[g]; return t; }; // seconds to a goal by what this lane allows at its end
  // Is it worth it? MOBIL (Kesting, Treiber, Helbing 2007): what he gains in m/s2 by going over, less a part of what the one behind him there loses, more or less of it by how considerate he is
  const pull_ = (c, a) => { const g = a ? a.s - c.s - (a.len + c.len) / 2 : 999, v0 = min(c.top, 11.2 * c.f), w = c.s0 + max(0, c.v * c.T + (a ? c.v * (c.v - a.v) / 3.5 : 0)); return 1.6 * max(-3, 1 - (c.v / v0) ** 4 - (g < 200 ? (w / max(g, .5)) ** 2 : 0)); }; // the acceleration behind a (null: free road)
  function gains(c, k, n) {
    const i = k.cars.indexOf(c); k.at(c.s, ta); const s = n.L.near(ta[0], ta[1], n.a, n.b)[1] - n.a; let a = null, b = null; for (const o of n.cars) if (o.s >= s) a = o; else { b = o; break; }
    const d = c.s - s; c.s -= d; const there = pull_(c, a), hurt = b ? pull_(b, a) - pull_(b, c) : 0; c.s += d; return there - pull_(c, k.cars[i - 1]) - (c.nice ? .5 : .15) * max(0, hurt);
  }
  function changeLane(c, k, dt) {
    const l = c.lc; if (l) { if (l.on) { if (c.s - l.s > l.d + c.len * .5 || c.link !== l.k) { c.lc = null; const i = SHIFT.indexOf(c); if (i >= 0) SHIFT.splice(i, 1); } return; }
      if ((l.t -= dt) > 0) return; k.at(c.s, ta); const n = l.to, [, at] = n.L.near(ta[0], ta[1], n.a, n.b), s = at - n.a; if (c.v < (c.lame ? 1.2 : c.behind > 1 ? 1.5 : 2.5) || c.live || c.dwell > 0 || n.len - s < l.d + c.len || s < c.len || !roomIn(c, k, n, s)) { c.lc = null; c.think = 1.5 + rnd() * 3; return; }
      n.at(s, tb); l.off = (ta[0] - tb[0]) * cos(tb[2]) - (ta[1] - tb[1]) * sin(tb[2]); l.from = k; l.back = c.s - s; k.cars.splice(k.cars.indexOf(c), 1); c.link = l.k = n; c.L = n.L; c.s = l.s = s; l.on = 1; c.trail = [null, null]; let i = 0; while (i < n.cars.length && n.cars[i].s > s) i++; n.cars.splice(i, 0, c); const h = c.rest; route(c); c.rest = h; if (n.bus) c.mv = n.mv.find(m => m.turn === 'R') || c.mv; SHIFT.push(c); return; }
    if ((c.think -= dt) > 0 || !k.side.length || c.go || c.v < (c.lame ? 1.4 : c.behind > 1.5 ? 1.8 : 4) || c.live || c.pick || c.pk || c.bad || c.pass || c.dwell > 0 || LONG[c.type] || c.s < c.len) return; c.think = .8 + rnd() * .8; const left = k.len - c.s, d = max(15, c.v * 3), crept = c.behind > 1.5 + 2 * c.wits; if (left < d + 26) return;
    if (c.lame) { const q = k.side.find(q => q.right && !q.k.bus); if (q) c.lc = { on: 0, t: 1 + toss() * .5, to: q.k, right: true, d, s: 0, off: 0, from: null, back: 0, k: null }; return; } // lane by lane to the right
    // Hazard lamps ahead: go left early, while there is still enough road. A right turn, a bus lane or no gap: queue in the usual way.
    const a = k.cars[k.cars.indexOf(c) - 1], van = a?.pick?.delivery && a.sig === 3 && a.pick.s - c.s < DELIVERY_VIEW && a.pick.end - a.pick.t > 4;
    for (const q of k.side) { const n = q.k; if (!k.mv.some(m => m.turn === 'S') && n.mv.some(m => m.turn === 'S')) continue; // who stands in a turning lane means to turn
      if (van && (q.right || n.bus || q.ends || !c.mv || c.mv.turn !== 'S' || a.s - c.s < d + c.v * 1.2 + (a.len + c.len) / 2 + 1)) continue;
      if (c.goal >= 0) { const g = lane_(k, c.goal) - lane_(n, c.goal); if (g < (left < 130 ? -3 : -12)) continue; /* that lane leads elsewhere */ if (g > 4 && left < (n.bus ? 85 : 95 + 100 * c.wits)) { c.lc = { on: 0, t: 1.1 + rnd() * .6, to: n, right: q.right, d, s: 0, off: 0, from: null, back: 0, k: null }; return; } /* the lane his turn needs, some a block ahead, some late */ if (n.bus) continue; }
      if (!van && (n.bus ? !(n.mv.some(m => m.turn === 'R') && left < 85 && rnd() < .10) : q.ends ? !(c.goal < 0 && left < 170 && rnd() < .16) : !(crept && rnd() < .7 || gains(c, k, n) > .35))) continue;
      c.lc = { on: 0, t: 1.1 + rnd() * .6, to: n, right: q.right, d, s: 0, off: 0, from: null, back: 0, k: null }; return; }
  }
  function axles(c, s, ta, tb) { const w = c.len * (c.type === 'lrv' ? .33 : .30); along(c, s + w, ta); along(c, s - w, tb); if (c.pick) { aside(c, s + w, ta); aside(c, s - w, tb); } if (c.lc && c.lc.on) { slide(c, s + w, ta); slide(c, s - w, tb); } return w; }
  function pose(c) { const w = axles(c, c.s, ta, tb); const dx = ta[0] - tb[0], dz = ta[1] - tb[1]; c.x = (ta[0] + tb[0]) / 2; c.z = (ta[1] + tb[1]) / 2; c.yaw = atan2(-dx, -dz); if (c.live && (c.off || c.yo)) { c.x += cos(c.yaw) * c.off; c.z -= sin(c.yaw) * c.off; c.yaw -= c.yo; ta[0] = c.x - sin(c.yaw) * w; ta[1] = c.z - cos(c.yaw) * w; tb[0] = c.x + sin(c.yaw) * w; tb[1] = c.z + cos(c.yaw) * w; } if (LEAN[c.type] || c.type === 'lrv') { const surface = c.bike ? riderHeight : road, a = surface(ta[0], ta[1]), b = surface(tb[0], tb[1]); c.y = (a + b) / 2; c.pitch = atan2(a - b, hypot(dx, dz) || 1); } else { City.rest(c.x, c.z, c.yaw, c.len, halfW(c.type), road, stand); c.y = stand[0]; c.pitch = stand[1]; c.roll = stand[2]; if (c.live) { c.roll += c.sr; c.pitch += c.sp; } } }
  // A wheel that meets a pothole drops and the body rocks on its springs: a push from each axle that passes over one, then a damped swing. Only for vehicles near the player; PITS keeps the holes by squares of 8 m
  let PITS = null; const pits = (x, z) => { if (!PITS) { PITS = new Map(); for (const h of window.Ground && Ground.holes || []) { const k = floor(h[0] / 8) * 4096 + floor(h[1] / 8); PITS.has(k) ? PITS.get(k).push(h) : PITS.set(k, [h]); } } return PITS.get(floor(x / 8) * 4096 + floor(z / 8)); };
  // And it leans: the nose goes down by some 2.4 degrees for each g of braking and comes up again as it stands still, the body leans out of a bend by 3 degrees for each g; a lorry less
  function bounce(c, dt, turn) {
    const fx = -sin(c.yaw), fz = -cos(c.yaw), w = c.len * .30, half = halfW(c.type) - .14, heavy = c.len > 7 ? .5 : 1;
    for (const e of [w, -w]) { const x = c.x + fx * e, z = c.z + fz * e, near = pits(x, z); if (near) for (const [hx, hz, r] of near) { const a = (hx - x) * fx + (hz - z) * fz, o = (hx - x) * -fz + (hz - z) * fx; if (abs(a) < r && abs(abs(o) - half) < r + .10) { const push = r * heavy * min(1, c.v / 4) * dt; c.rkR -= (o > 0 ? 1 : -1) * push * 5; c.rkP -= (e > 0 ? 1 : -1) * push * 2.4; } } }
    const to = clamp(c.a, -7, 3) * .0042 * (.4 + .6 * heavy), lean = -clamp(c.v * turn, -4, 4) * .0054 * (.4 + .6 * heavy); if (!c.rkR && !c.rkP && !c.rkr && !c.rkp && abs(to) + abs(lean) < 3e-4) return; const k = 95 * heavy, d = 6.5; c.rkR += (k * (lean - c.rkr) - d * c.rkR) * dt; c.rkP += (k * (to - c.rkp) - d * c.rkP) * dt; c.rkr += c.rkR * dt; c.rkp += c.rkP * dt;
    if (abs(c.rkr) + abs(c.rkp) < 2e-4 && abs(c.rkR) + abs(c.rkP) < 2e-3) c.rkr = c.rkp = c.rkR = c.rkP = 0; c.roll += c.rkr; c.pitch += c.rkp;
  }
  const stand = [0, 0, 0], road = (x, z) => window.Ground && Ground.height ? Ground.height(x, z) : City.h(x, z); // the road as it is drawn
  const riderHeight = Sim.riderHeight = (x, z) => {
    const h = road(x, z); if (x < 280 || x > 287 || z < firstZ || z >= 125) return h;
    const u = (z - firstZ) * 4, i = floor(u), t = u - i;
    const lift = rise[i] + (rise[i + 1] - rise[i]) * t;
    if (!lift) return h;
    // A rider steering off the track crosses its edge a wheel at a time. The
    // recovery clearance is a yes/no check and would drop the wheel in one frame.
    const dx = x - trackX[i] - (trackX[i + 1] - trackX[i]) * t;
    return h + lift * ease(clamp((dx + 1.22) / .8, 0, 1));
  };

  const AUTO = Sim.AUTO = { robotaxi: 1, robovan: 1, shuttle: 1 }; // driverless: they hold the limit, never beat a yellow they could stop for
  const firm = c => AUTO[c.type] ? 1.7 : c.type === 'lrv' ? 1.8 : LONG[c.type] ? 2 : 2.7; // braking a driver accepts for a yellow light
  // Right turn on red, as the law here allows after a full stop: where no sign forbids it, when nobody comes from the left and the player is not near
  function onRed(c, m, j) {
    if (m.turn !== 'R' || m.nor || m.bike || LONG[c.type] || c.v !== 0 || c.held < 1.6 || Sim.walkLeft(j.s, m.ax) > 0) return false;
    if (me.groundSpeed > .5 && hypot(me.x - j.x, me.z - j.z) < 16 + me.groundSpeed * 5) return false;
    for (const n of j.mv) { if (n.from === m.from || n.clr[m.i] < 0) continue; for (const o of n.from.cars) if (o.mv === n && n.from.len - o.s < o.v * 6 + 16 && (o.v > .3 || o.go)) return false; }
    return c.red = true;
  }
  function mayGo(c, m, g) { // the light, the others in the junction, and room on the far side
    const j = m.j, l = Sim.light(j.s, m.ax); if (l === 'g') c.no = false; if (l === 'r' && !onRed(c, m, j)) return false; if (l !== 'r' && c.no) return false; if (l === 'y' && c.v * c.v / (2 * max(g, .1)) < firm(c)) return false;
    for (const q of j.act) { if (q.m === m || q.m.from === m.from) continue; const e = q.m.clr[m.i]; if (e < 0) continue; const rear = q.c.link === q.m ? q.c.s - q.c.len / 2 : q.c.link === q.m.to ? q.m.len + q.c.s - q.c.len / 2 : -99; if (rear < e && !(q.c.link === q.m.to && rear > q.m.len)) return false; }
    if (m.turn !== 'S' && !m.solo) { // let oncoming traffic by before turning across it
      const v = m.turn === 'L' ? me.vx * sin(c.yaw) + me.vz * cos(c.yaw) : 0;
      for (const n of j.mv) {
        if (n.turn !== 'S' || n.from === m.from || n.clr[m.i] < 0 || n.ax !== m.ax) continue;
        const k = n.from, o = k.cars[0];
        if (o && o.mv === n && !o.go) {
          const left = k.len - o.s;
          if (o.v > .3 && left < o.v * 4 + 14) return false;
          // Cars update before riders. Give a stopped rider at the line the first
          // second of green to claim the straight crossing ahead of a right turn.
          if (n.bike && m.turn === 'R' && !m.bike && k.L.sg === m.from.L.sg && left - o.len / 2 < 4 &&
              l === 'g' && clock(j.s, m.ax) < LPI + 1 && o.wait <= 0 && o.dwell <= 0 && !o.bad) return false;
        }
        // The player has no junction reservation. Use the longer approach window
        // from onRed and wait for the tail to clear the crossing part of this lane.
        if (v > .3 && !n.bike && !n.rail && k.L.within(me.x, me.z, 1.8, max(k.a, k.b - v * 6 - 16), k.b + n.clr[m.i] + 2.28)) return false;
      }
    }
    let room = 0; for (const q of j.act) if (q.c !== c && q.m.to === m.to && q.c.link !== m.to) room += q.c.len + 3; const b = tail(m.to); if (b && b.s - b.len / 2 + b.v * b.v / 5 < room + c.len + 2.5) return false;
    if (m.xw) for (const w of m.xw) if (w.X.busy(w, 1e9)) return false;
    if (barred(m)) { c.held += dt_; if (c.held > 4 + 5 * c.wits && !LONG[c.type] && c.type !== 'lrv') { const o = c.link.mv.find(o => o !== m && !o.only && !barred(o)); c.held = 0; if (o) c.mv = o; } return false; }
    return true;
  }
  // does the player's car, or a wreck, stand in the way through the crossing? Then one waits at the line and leaves the crossing to the others, and after a while takes another way
  let dt_ = 0; const barred = m => { if (you.still > 1 && abs(you.x - m.j.x) < 34 && abs(you.z - m.j.z) < 34 && m.P.within(you.x, you.z, 2.35, .5)) return true; for (const q of ODD) if (q.bad && q.v < .2 && q.badT > 1 && abs(q.x - m.j.x) < 34 && abs(q.z - m.j.z) < 34 && m.P.within(q.x, q.z, halfW(q.type) + 1.35, .5)) return true; return false; };
  let recycle = 0, recycleTurn = 0;
  // out of sight: beyond the range in which vehicles are drawn, behind the camera, or behind buildings
  const masked = (x, z, rad, top) => !!(City.seen && City.seen.hidden && City.seen.hidden(x, z, rad, City.h(x, z) + top)), unseen = (x, z, P) => { const r = hypot(x - P.x, z - P.z); return r > 272 || r > NEAR && !shown(x, z, P, 9, 4); };
  // in the picture as it is now, wherever the camera looks. Whoever and whatever is, or stands nearer than NEAR, is never taken away or put there: a drift or a turn shows all that lies behind
  const NEAR = 45, shown = (x, z, P, rad = 1.5, top = 2.2) => { const S = City.seen; if (S && S.solid) return S.inView(x, City.h(x, z) + 1, z, rad) && !masked(x, z, rad, top); const a = -sin(P.yaw) * (x - P.x) - cos(P.yaw) * (z - P.z), b = abs((x - P.x) * cos(P.yaw) - (z - P.z) * sin(P.yaw)); return a > -8 && b < 8 + a; };
  function reenter(c, P) { // bring a vehicle back in where the player cannot see it arrive
    const K = Sim.links; for (let t = 0; t < 6; t++) { let k, s; if (c.type === 'lrv') { k = K.find(k => k.L === c.home && k.entry); s = 2; if (t) return; } else { k = c.type === 'bus' ? busLink() : K[floor(rnd() * K.length)]; if (c.bike) for (let g = 0; g < 40 && !k.bike; g++) k = K[floor(rnd() * K.length)]; if (!k || k.rail || !k.bike !== !c.bike || k.len < 26) continue; s = k.entry && rnd() < .5 ? 3 : 10 + rnd() * (k.len - 30); } if (s < 0) continue; k.at(s, tmp); if (!unseen(tmp[0], tmp[1], P) || (c.type !== 'lrv' && hypot(tmp[0] - P.x, tmp[1] - P.z) > 330 && t < 5)) continue; if (c.type !== 'bus' && c.type !== 'lrv') { c.type = c.bike ? pickRider() : Sim.pick(floor(rnd() * 100)); if (c.bike) c.top = top(c); c.roll = 0; c.len = TYPES[c.type]; c.col = hue(c.type, rnd()); } if (put(c, k, s)) return; }
  }

  // A courier trying a full block. One of the ordinary cars arriving up the road can be a van, never an extra vehicle.
  // At a full kerb only: no bus stop, crossing, corner, or need to cross the bike lane. The van stays in its own lane.
  // Times and clearances are estimates (data/out_delivery.md).
  let nextParcel = 0;
  function parcelAt(k, s) {
    if (Sim.t < nextParcel || !k.L.right || k.bus || k.halt || k.rail || k.bike || !k.j || k.len - s < 80 || k.cars.some(c => c.pk || c.pick || c.bad)) return 0;
    for (let at = max(55, s + 40); at < min(s + 77, k.len - 38); at += 3) {
      k.at(at, ta); const x = ta[0], z = ta[1], h = ta[2];
      if (!inMap(x, z, -9) || !byCar(x + 3.35 * cos(h), z - 3.35 * sin(h), .45) || BOX.l < 2 || BOX.who?.sat || BOX.who?.run || BOX.who?.gone || onZebra(x, z, 13)) continue;
      // Check front and rear too. A cycle track can curve in sharply even on a straight road.
      let clear = true;
      for (const B of Sim.bikes) {
        if (B.far(x, z, 6)) continue;
        for (let i = -3; i <= 3; i++) { k.at(at + i, ta); if (B.within(ta[0], ta[1], 2.25)) { clear = false; break; } }
        if (!clear) break;
      }
      if (clear) return at;
    }
    return 0;
  }
  function delivery(c, k, dt) {
    const p = c.pick, g = p.s - c.s;
    if (p.k !== k || c.bad || c.lame || c.dmg || p.t < 0 && Sim.t > p.by) { c.pick = null; return; }
    if (p.t >= 0 || g < 6 && c.v < 2.5) { blind.k = k; blind.x = c.x; blind.z = c.z; blind.until = Sim.t + 2; }
    if (p.t < 0) {
      c.sig = g > 46 ? 0 : g > 32 ? 1 : 3;
      take(max(.3, g + 2.15), 0);
      if (g < 1.2 && c.v < .12) p.t = 0;
      return;
    }
    if (c.call > 0 && p.t > 3) p.end = min(p.end, p.t + 3 + c.wits); // called from behind, finish looking for the address
    if ((p.t += dt) >= p.end) { c.pick = null; return; }
    c.sig = p.end - p.t > 1.5 ? 3 : 2;
    take(.3, 0);
  }
  // A van hides the pavement. Ease off in the next lane, and brake for someone stepping out in front of the van.
  // Keep watching for at least two seconds after departure, including the van's own driver.
  // Someone already in the road has to finish crossing, even if they stop for a moment.
  const blind = { k: null, x: 0, z: 0, until: -1 };
  function besideVan(c, k, half, vmax) {
    if (k.st !== blind.k.st || k.L.sg !== blind.k.L.sg) return vmax;
    const a = -sin(c.yaw), b = -cos(c.yaw), dx = blind.x - c.x, dz = blind.z - c.z, d = dx * a + dz * b, side = dz * a - dx * b;
    if (d < -10 || d > 40 || abs(side) > 5) return vmax;
    if (k !== blind.k && d > -6) vmax = min(vmax, Math.sqrt(c.nosy * c.nosy + 3.2 * max(0, d - 8)));
    for (const q of Sim.peds) if (q.on) emerging(c, q, half, a, b, false);
    for (const q of Sim.cars) if (q.bike && q.link) emerging(c, q, half, a, b, true);
    return vmax;
  }
  function emerging(c, q, half, a, b, bike) {
    if (abs(q.x - blind.x) + abs(q.z - blind.z) > 13) return;
    const x = q.x - c.x, z = q.z - c.z, turn = sin(c.yaw - q.yaw), front = bike ? q.len * .5 : 0;
    const gap = x * a + z * b - half - front * abs(cos(c.yaw - q.yaw)), side = z * a - x * b;
    const w = halfW(c.type) + .48 + front * abs(turn), across = q.v * turn;
    if (gap < -.2 || abs(side) > w + 1.25 * abs(across)) return;
    // The front might clear the crossing just as a rider reaches the side of the car. Wait for a gap for the rear too.
    const clear = min(1.25, (gap + c.len + front * 2) / max(1, c.v));
    if (abs(side) < w || side * across < 0 && abs(side) - abs(across) * clear < w) {
      take(max(.3, gap - .5), 0);
      blind.until = max(blind.until, Sim.t + .5);
    }
  }
  // The street one drives along is never left empty: when few vehicles are on it ahead, one that nobody can see is brought in there, far off, where it dissolves into view a few dots wide
  const AHEAD = [140, 235]; let wanted = 5;
  function company(P, now) { // now: nothing has been shown yet
    let n = 0, c = null, far = 0; const fx = -sin(P.yaw), fz = -cos(P.yaw); for (const q of Sim.cars) { if (q.bike || q.type === 'lrv' || q.type === 'bus') continue; const dx = q.x - P.x, dz = q.z - P.z, a = dx * fx + dz * fz; if (q.link && a > 8 && a < AHEAD[1] && abs(dx * fz - dz * fx) < 14 + a * .06) { n++; continue; } const r = q.link ? hypot(dx, dz) : 1e4; if (r > far && r > 70 && (!q.link || !q.pk && !q.bad && !q.pick && unseen(q.x, q.z, P) && q.link.L && !(q.mv && q.mv.j.act.some(o => o.c === q)))) { far = r; c = q; } } if (n >= wanted || !c) return;
    for (let t = 0; t < 3; t++) { const d = now ? 26 + rnd() * 150 : AHEAD[0] + rnd() * (AHEAD[1] - AHEAD[0]), u = (rnd() - .5) * 22, x = P.x + fx * d + fz * u, z = P.z + fz * d - fx * u; let b = 4, k = null, s = 0; for (const q of Sim.links) { if (q.rail || q.bike || q.len < 26) continue; const B = q.box; if (x < B[0] || x > B[1] || z < B[2] || z > B[3]) continue; const [e, at] = q.L.near(x, z, q.a, q.b, b); if (e < b) { b = e; k = q; s = at - q.a; } } if (!k || s < 9 || k.len - s < 12) continue;
      const type = c.type, len = c.len, at = parcelAt(k, s), usual = Sim.pick(floor(rnd() * 100)); c.type = at ? 'van' : usual; c.len = TYPES[c.type]; if (put(c, k, s)) {
        if (at) { c.pick = { k, s: at, off: 0, t: -1, delivery: true, by: Sim.t + 28, end: (k.side.length ? 13 : 7) + 5 * c.wits }; nextParcel = Sim.t + 65 + 35 * c.wits; }
        c.col = hue(c.type, rnd()); c.roll = 0; c.born = !now && shown(c.x, c.z, P, 3, 3) ? .01 : 1; return; } c.type = type; c.len = len; }
  }

  const A = { gap: .5, lead: .5, hard: .5, who: null }, take = (g, v, who = null) => { if (g < A.gap) { A.gap = g; A.lead = v; A.who = who; } if ((who !== you || you.still > .2) && g < A.hard) A.hard = g; }; // the nearest thing ahead of the vehicle being stepped, and its speed. hard: without the player's car while it moves
  let lampSet = null, lampList = [];
  Sim.step = function (dt, P) { // P: the player {x, z, yaw, speed}
    // In a slide the car can move across a lane even when its nose points straight ahead.
    Sim.t += dt; dt_ = dt; if (SIGHT.t > 0) SIGHT.t -= dt; me.x = P.x; me.z = P.z; me.v = abs(P.speed || 0); const pfx = -sin(P.yaw), pfz = -cos(P.yaw), pvx = P.vx ?? pfx * (P.speed || 0), pvz = P.vz ?? pfz * (P.speed || 0);
    me.vx = pvx; me.vz = pvz; me.groundSpeed = hypot(pvx, pvz); // Include sideways motion when judging turns.
    if ((recycle -= dt) < 0) { recycle = .1; const turn = recycleTurn; recycleTurn = (recycleTurn + 1) % 3; if (turn === 0) company(P); else if (turn === 1) { const c = Sim.cars[floor(rnd() * Sim.cars.length)]; if (!c.link) reenter(c, P); else if (c.type !== 'lrv' && hypot(c.x - P.x, c.z - P.z) > 340 && !c.link.j?.act.some(q => q.c === c) && c.link.L) { hide(c); reenter(c, P); } } else for (const c of Sim.cars) if (!c.link) { reenter(c, P); break; } }
    for (const j of J) for (let i = j.act.length - 1; i >= 0; i--) { const { c, m } = j.act[i]; if (c.link === m.to ? c.s > c.len / 2 : c.link !== m && c.link !== m.from) j.act.splice(i, 1); } // out of the junction
    player2(dt, P); beeps(dt, P); Sim.save = 0; if (tryT > 0) tryT -= dt; ODD.length = CROSS.length = 0; for (const c of Sim.cars) if (c.live && c.link && (c.bad || c.pass || abs(c.off) > .35)) ODD.push(c); else if (c.link && (c.pk && (c.pk.kind === 'out' || c.pk.on) || c.pick && c.pick.limp)) CROSS.push(c); for (let i = GONE.length - 1; i >= 0; i--) { const s = GONE[i], q = s.gone; if (hypot(s.x - P.x, s.z - P.z) > (s.dmg ? 200 : 70) && !shown(s.x, s.z, P, 4, 3) && !shown(q.x, q.z, P, 4, 3) && !ROCK.some(o => o.s === s) && !inUse(s, q)) { s.x = q.x; s.z = q.z; s.yaw = q.yaw; s.y = q.y; s.pitch = q.p; s.roll = q.r; s.gone = null; GONE.splice(i, 1); if (s.dmg) Broken.forget(s.dmg); if (Sim.onGone) Sim.onGone(s); seat(s); if (Sim.onRock) Sim.onRock(s); } else ODD.push(s); }
    for (const c of Sim.cars) if (c.link) vehicle(c, c.link, dt, P, pfx, pfz, pvx, pvz); if (CABS.length) cabs(); guard(dt); going(dt, P); control(dt, P); horn(dt); rocks(dt); if (HURT) Broken.step(dt, P.x, P.z);
    if (lampSet !== City.lamps) { lampSet = City.lamps; lampList = Object.keys(lampSet).map(k => ({ k, e: lampSet[k], s: { ph: +k[0] }, a: k[1], car: 'ryg'.includes(k[2]) })); }
    for (const { k, e, s, a, car } of lampList) { const l = Sim.light(s, a), left = (a === 'x' ? GX : GZ) - clock(s, a); e.enabled = car ? l === k[2] : (window.Street && Street.pedLamp ? Street.pedLamp(k, left > 0 ? 'g' : l, left, Sim.t) : false); }
  };
  // One vehicle per call, in short functions, which a phone's browser keeps compiled.
  function vehicle(c, k, dt, P, pfx, pfz, pvx, pvz) {
    if (c.pk && c.pk.c === c && (c.pk.kind === 'out' || c.pk.on)) { if (!c.bad) { rollOn(c, k, dt, P); return; } c.pk = null; }
    // Follow the destination lane on the very step the car starts moving over.
    if (k.L !== undefined && !c.bike && !k.rail) { changeLane(c, k, dt); k = c.link; }
    A.gap = A.hard = 999; A.yellow = Infinity; A.lead = 0; A.who = null; const au = AUTO[c.type], onRoad = k.L !== undefined, half = c.len / 2, i = k.cars.indexOf(c), m = onRoad ? c.mv : k, base = onRoad ? k.len - c.s : -c.s; // base: distance from the vehicle's middle to the start of m
    ahead(c, k, m, onRoad, base, i);
    let vmax = k.cap[min(k.cap.length - 1, floor(c.s / k.len * (k.cap.length - 1) + .5))] * (AUTO[c.type] ? .99 : c.f); vmax = min(vmax, c.top); const bc = c.type === 'lrv' ? 1.1 : LONG[c.type] || au ? 1.5 : 2;
    if (onRoad && m) { const g = k.len - c.s - half; vmax = min(vmax, Math.sqrt(m.lim * m.lim + 2 * 1.5 * max(0, g))); signal(c, k, m, g, bc, i, dt); if (au && !c.go) vmax = min(vmax, .4 + Math.sqrt(3 * max(0, g - 1.5))); }
    else if (!onRoad) { const n = k.to; vmax = min(vmax, Math.sqrt(n.lim * n.lim + 2 * 1.5 * (k.len - c.s))); }
    // people in a crosswalk on the way
    if (k.xw) for (const w of k.xw) { const g = w.s - c.s - half - 1.9; if (g > -1.2 && g < 40 && (au || c.nice && !w.X.sig && !c.bike && !k.rail ? polite(c, w, g, dt) : w.X.busy(w, g / max(c.v, 1))) && (g > .3 || c.v < 1)) take(au ? max(.3, g + .7) : g + 1.6, 0); }
    if (onRoad && m && m.xw && c.go) for (const w of m.xw) { const g = base + w.s - half - 1.9; if (g < 40 && (au ? polite(c, w, g, dt) : w.X.busy(w, g / max(c.v, 1)))) take(au ? max(.3, g + .7) : g + 1.6, 0); }
    if (!c.bike && !k.rail) c.sig = m && m.turn && m.turn !== 'S' && base < 38 ? m.turn === 'R' ? 1 : 2 : 0; if (onRoad && c.lc) c.sig = c.lc.right ? 1 : 2; if (au) { c.rest -= dt; if (c.pick) { pullIn(c, k, dt, P); if (c.pick && c.pick.t < 0) vmax = min(vmax, .5 + Math.sqrt(2.6 * max(0, c.pick.s - c.s))); } } else if (c.pick) { if (c.pick.delivery) delivery(c, k, dt); else pullOver(c, k); if (c.pick && !c.bad) vmax = min(vmax, .5 + Math.sqrt(2.2 * max(0, c.pick.s - c.s))); } // indicators: 1 right, 2 left, 3 both
    const dx = P.x - c.x, dz = P.z - c.z, reach = 50 + half, near = abs(dx) < reach && abs(dz) < reach && hypot(dx, dz) < reach; if (near) { if (!k.rail) mind(c, k, half, dt); if (!c.blind && !(c.pass && c.pass.who.includes(you) && you.v < .5)) player(c, half, P, pfx, pfz, pvx, pvz); } else if (c.live && !c.bad) { c.brk = c.see = c.scare = 0; if (!c.pass) c.want = 0; }
    if (c.pk) vmax = slows(c, k, vmax); if (FOOT.on) person_(c, half); if (ODD.length || c.live) others(c, half); if (c.bike && CROSS.length) others(c, half, CROSS); if (c.pick && c.pick.limp && !c.bad) lets(c, half); if (c.live) { vmax = min(vmax, trouble(c, k, half, dt, P, onRoad)); if (!c.link) return; } if (near && onRoad) patience(c, k, half, dt); if (c.call > 0) vmax = giveWay(c, k, half, dt, P, vmax); if (near && !k.rail && !c.bike) { if (onRoad && (P.sig === 1 || P.sig === 2) && !c.bad && !c.pass) vmax = letIn(c, k, half, dt, P, vmax); else c.let = c.lets = 0; if (SIGHT.t > 0 && !c.bad) vmax = gape(c, vmax); if (A.who === you && A.gap < 16 && you.v > .8 && you.v < vmax - 2.5) c.behind += dt; else if (c.behind > 0) c.behind = max(0, c.behind - dt * .7); if (!onRoad && A.who === you && you.still > 2 && c.v < .2) beep(c, dt, 2.5); }
    if (HURT && c.dmg && !c.bad) { const t = Broken.top(c.dmg); if (t < 12) { vmax = min(vmax, max(t, .5)); limp(c, k, dt, P, onRoad); if (!c.link) return; } }
    if (Sim.t <= blind.until && onRoad && !k.rail && !c.bike) vmax = besideVan(c, k, half, vmax);
    if (c.type === 'bus' && k.halt) for (const s of k.halt) { const g = s - c.s; if (g > -1 && g < 60 && c.stn !== s) { if (g < .7 && c.v < .5) { c.stn = s; c.dwell = 7 + rnd() * 7; } else take(g + 1.9, 0); } } // a bus serves its stop
    // stations
    if (c.home) { const here = onRoad ? k.a + c.s : k.from.b + c.s; for (const q of c.home.stn) { const g = q.s - here; if (g > -1 && g < 70 && c.stn !== q) { if (g < .7 && c.v < .5) { c.stn = q; c.dwell = 12 + rnd() * 6; } else take(g + 1.9, 0); } } }
    if (c.dwell > 0) { c.dwell -= dt; A.gap = min(A.gap, .5); A.lead = 0; } if (c.wait > 0) { c.wait -= dt; A.gap = min(A.gap, .2); A.lead = 0; c.v = min(c.v, .5); }
    drive(c, vmax, bc, dt); if (c.hush > 0) c.hush -= dt; else if (c.a < -4 && A.who === you && you.v > 2 && !c.bike) { c.hush = 12; if (toss() < .35) say(c, AUTO[c.type] ? 'chirp' : toss() < .6 ? 'two' : 'long', .35 + toss() * .8); } if (c.flash > 0) c.flash -= dt; if (c.skd || near && c.a < -6.3 && c.v > 2.5) { c.skd = near && c.a < -6 && c.v > .6 ? 1 : 0; if (Sim.onSkid) Sim.onSkid(c, c.skd && clamp((-c.a - 5.8) / 2.6, .1, 1)); } if (c.live) { sway(c, k, dt); if (!c.link) return; }
    // on to the next link
    const n = onRoad ? m : k.to; if (c.s > k.len && (onRoad ? c.go : true) && n) { k.cars.splice(k.cars.indexOf(c), 1); c.trail = [k, c.trail[0]]; c.s -= k.len; c.link = n; n.cars.push(c); if (!onRoad) { c.L = n.L; route(c); } }
    else if (!n && c.s > k.len && (unseen(c.x, c.z, P) || c.s > k.len + 45)) { hide(c); return; } if (c.born < 1) c.born = min(1, c.born + dt * .7); c.thin = min(c.born, n ? 1 : clamp((k.len + 44 - c.s) / 22, .001, 1)); // a road that leaves the map: the vehicle dissolves there (main.js)
    const y0 = c.yaw; pose(c); if (near && !LEAN[c.type] && c.type !== 'lrv') { if (c.rkr === undefined) c.rkr = c.rkp = c.rkR = c.rkP = 0; bounce(c, dt, dt > 0 ? wrap(c.yaw - y0) / dt : 0); } if (near) { const y = c.yaw + (c.live ? c.yo : 0); c.vx = -sin(c.yaw) * c.v - sin(y) * c.ps + cos(y) * c.lv; c.vz = -cos(c.yaw) * c.v - cos(y) * c.ps - sin(y) * c.lv; } if (!c.bike && dt > 0 && c.v > .4) c.steer += (clamp(wrap(c.yaw - y0) / dt / c.v * 40, -7.5, 7.5) - c.steer) * min(1, dt * 4); /* the wheel turns by itself: 14 to 1 over a 2.9 m wheelbase */ if (LEAN[c.type] && dt > 0) { const t = clamp(atan2(c.v * wrap(c.yaw - y0) / dt, 9.81) * LEAN[c.type], -.55, .55); c.roll += (t - c.roll) * min(1, dt * 4); } // two wheels lean into a bend
  }
  // A driverless car waits until everybody is well across, for people who only stand at the kerb of a crossing without a signal too (seven seconds at most), and a moment longer
  function polite(c, w, g, dt) {
    const t = g / max(c.v, 1), soft = g > c.v * c.v / 3.4 + .2; if (w.X.busy(w, t) || soft && w.X.busy(w, t + 2.2)) { c.hold = .9; return true; } if (!soft) return false;
    if (!w.X.sig && c.shy > (AUTO[c.type] ? 0 : 2.5) && ready(w.X)) { if (c.v < .6) c.shy -= dt; return true; } if (c.hold > 0 && c.v < .5 && g < 6) { c.hold -= dt; return true; } return false;
  }
  const ready = X => { for (const a of X.wait) for (const q of a) if (q.v < .4 && q.t < 40) return true; return false; }; // somebody stands there, not only on the way
  // A car that can only limp leaves the stream: hazard lights on, lane by lane to the right, and at the first gap in the row to the kerb; if there is none in this block it turns into the side street.
  // There it stays with its lights blinking, and the others drive past it (stands). Where nobody sees it any more it is taken off the road
  const stands = c => c.bad && c.pick && c.pick.limp && c.pick.t >= 0 && c.pick.off > 1.9 || c.pk && c.pk.on && c.pk.kind === 'in' && c.off > 1.9, PULL = 9, hv = [0, 0, 0];
  // Crossing a cycle track after yielding is fine. Standing on it for good strands
  // the riders. Check both ends, including the tail when the car stops a little early.
  const SHORT_STOP = 1.2;
  function blocksRiders(x, z, cx, cz, half, w) {
    const r = w + .40 + .12 + .08; // cargo bike, the space in others(), estimated sampling allowance
    const rear = half + SHORT_STOP, span = rear + half + .30, n = Math.ceil(span * 2); // allow .30 m roll past the mark
    for (const path of riderPaths) {
      const L = path.L || path.P, a = path.a ?? 0, b = path.b ?? L.len;
      if (L.far(x, z, rear + r) || !L.within(x, z, rear + r, a, b)) continue;
      for (let i = 0; i <= n; i++) {
        const t = span * i / n - rear;
        if (L.within(x + cz * t, z - cx * t, r, a, b)) return true;
      }
    }
    return false;
  }
  function haven(c, k) { // the next place at the kerb where it fits
    if (!k.L || !k.L.right || LONG[c.type] || c.type === 'lrv') return null; const half = c.len / 2, w = halfW(c.type), p = { s: 0, off: 0, I: PULL };
    for (let s = c.s + PULL + 4 + c.v * c.v / 2.2; s < k.len - half - 7; s += 1.5) {
      k.at(s, hv); const cx = cos(hv[2]), cz = -sin(hv[2]); let u = .8; while (u < 6 && !kerbed(hv[0] + cx * u, hv[1] + cz * u)) u += .1; if (u > 5.9 || u < w + .4) continue; p.s = s; p.off = max(0, u - w - .30);
      const x = hv[0] + cx * p.off, z = hv[1] + cz * p.off;
      if (onZebra(x, z, half + 1.5) || blocksRiders(x, z, cx, cz, half, w)) continue;
      let ok = true;
      // Two damaged drivers can choose the same gap before either arrives.
      // Leave room to stop behind the first one, or to pull in beyond it.
      for (const q of k.cars) if (q !== c && q.pick?.limp && q.pick.k === k) {
        const d = s - q.pick.s;
        if (abs(d) < half + q.len / 2 + SHORT_STOP + (d > 0 ? PULL : c.s0)) { ok = false; break; }
      }
      for (let t = -PULL - 3; ok && t <= half + .5; t += 1) { k.at(clamp(s + t, 0, k.len), hv); const f = t > 0 ? p.off : shiftAt(p, s + t), a = hv[0] + cos(hv[2]) * f, b = hv[1] - sin(hv[2]) * f; if (f < .05) continue; if (byCar(a, b, w + .16) || kerbed(a + cos(hv[2]) * (w + .08), b - sin(hv[2]) * (w + .08))) ok = false; else { POSTS = false; px_ = a; pz_ = b; pr_ = w + .1; if (City.nearPosts) things(a, b, post_); if (POSTS) ok = false; } for (const q of Sim.cars) if (ok && q !== c && q.link && q.v < .5 && q.link !== k && hypot(q.x - a, q.z - b) < w + halfW(q.type)) ok = false; if (ok) for (const L of Sim.rails) if (L.within(a, b, 2.5)) ok = false; }
      if (ok) return { k, s, off: p.off, I: PULL, t: -1, limp: 1, step: 0, plan: 1 }; }
    return null;
  }
  function limp(c, k, dt, P, onRoad) {
    if (!c.pass) c.sig = 3; if (!c.lame) { c.lame = .01; c.seek = null; if (onRoad && !c.go) { const h = c.rest; route(c); c.rest = h; } } c.lame += dt; if (c.lame > 6 && unseen(c.x, c.z, P)) { hide(c); return; }
    if (onRoad && !c.pick && !c.pass && !c.lc && !c.go && !c.off && (c.seek !== k || c.lame > c.when)) { c.seek = k; c.when = c.lame + 3; const p = haven(c, k); if (p) c.pick = p; }
  }
  function pullOver(c, k) {
    const p = c.pick, g = p.s - c.s; if (k !== p.k) { c.pick = null; return; } if (p.t >= 0 || c.bad) return; c.sig = 3; take(max(.3, g + 2.4), 0); if (g < SHORT_STOP && c.v < .15) { p.t = 0; c.v = 0; c.live = 1; c.bad = c.wreck = 1; c.badT = 1; c.haz = 0; c.stay = 1e5; }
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
  const tail = n => { let i = n.cars.length; while (i > 0 && stands(n.cars[i - 1])) i--; return n.cars[i - 1]; }; // the last one in a lane, but for those at the kerb
  function ahead(c, k, m, onRoad, base, i) { // who is ahead: on this link, then along the way through the junction and beyond
    if (c.pass) while (i > 0 && (k.cars[i - 1].s < c.s || c.pass.who.includes(k.cars[i - 1]))) i--; while (i > 0 && stands(k.cars[i - 1])) i--; if (i > 0) { const a = k.cars[i - 1], g = a.s - c.s - (a.len + c.len) / 2; take(a.bad && a.badT > 1 && a.v < .5 ? max(min(g, 2), g - 3) : a.pk && a.pk.kind === 'in' ? max(min(g, 2), g - 8.5) : g, a.v, a); } /* further back from one that has broken down: so there is room to get round it */
    for (const q of SHIFT) if (q !== c && q.lc && q.lc.from === k && q.s - q.lc.s < q.lc.d * SHARE_LANE) { const g = q.s + q.lc.back - c.s; if (g > 0) take(g - (q.len + c.len) / 2, q.v); } // whoever is just leaving this lane
    if (!m || !(base < 80)) return;
    for (const q of m.j.act) { if (q.c === c || q.c.link !== q.m) continue; const s = q.c.s; if (q.m === m ? onRoad : q.m.from === m.from && s - q.c.len / 2 < q.m.clr[m.i] + .5) { if (base + s > 0) take(base + s - (q.c.len + c.len) / 2, q.c.v); } else if (!onRoad && q.m !== m && q.m.to === m.to && q.m.from !== m.from && m.len - c.s > q.m.len - s) take(m.len - c.s - (q.m.len - s) - (q.c.len + c.len) / 2, q.c.v); }
    const b = tail(m.to); if (b) take(base + m.len + b.s - (b.len + c.len) / 2, b.v);
  }
  function signal(c, k, m, g, bc, i, dt) { // ask for the way through the junction, or give it back
    if (!c.go && g < c.v * c.v / (2 * bc) + c.v * .6 + 4 && (i <= 0 || k.cars[i - 1].go) && !c.pk && c.dwell <= 0 && c.wait <= 0 && !c.bad && !c.pass) { if (mayGo(c, m, g)) { c.go = true; m.j.act.push({ c, m }); } else if (c.v < .3 && m.turn !== 'S') { c.held += dt; if (c.held > (c.bike ? 9 : 55)) { /* a rider who gets no gap for the turn rides on */ const S = k.mv.find(q => q.turn === 'S'); if (S) { c.mv = S; c.held = 0; } } } }
    else if (c.go && !c.red && g > .8 && Sim.light(m.j.s, m.ax) !== 'g' && c.v * c.v / (2 * g) < firm(c)) { c.go = false; c.no = true; drop(c); } // turned yellow with room to stop
    if (!c.go) { const gap = AUTO[c.type] ? g + .7 : g + 1.3; if (c.no && gap < A.gap) A.yellow = gap; take(gap, 0); }
  }
  function player(c, half, P, pfx, pfz, pvx, pvz) { // the player's car, wherever this vehicle is about to be, now and half a second on
    const w = halfW(c.type) + 1.12, look = min(40, c.v * 3 + 7); for (let s = half + .4; s < half + look; s += 1.2) { along(c, c.s + s, tmp); if (c.pick) aside(c, c.s + s, tmp); if (c.lc && c.lc.on) slide(c, c.s + s, tmp); if (c.live) slant(c, c.s + s, tmp); let hit = false; for (let t = 0; t < 1; t += .5) { const ex = tmp[0] - P.x - pvx * t, ez = tmp[1] - P.z - pvz * t, al = clamp(ex * pfx + ez * pfz, -1.46, 1.46); if (hypot(ex - pfx * al, ez - pfz * al) < w) hit = true; } if (hit) { const hx = -sin(c.yaw), hz = -cos(c.yaw); take(s - half - .6, max(0, pvx * hx + pvz * hz), you); break; } }
  }
  // Assumption after rain: allow up to .35 s more behind a vehicle, fading to zero at a crawl.
  // Keep the same standing gaps, braking limits and response to pedestrians, riders and signals.
  const WET_HEADWAY = .35;
  function drive(c, vmax, bc, dt) {
    const au = AUTO[c.type], gap = A.gap, lead = A.lead, own = c.type !== 'lrv';
    const following = Sim.wet && own && !c.bike && c.v > 2 && (A.who === you || A.who?.link && !A.who.bike && !A.who.link.rail);
    const headway = following ? c.T + WET_HEADWAY * min(1, (c.v - 2) / 8) : c.T;
    const amax = c.type === 'lrv' ? 1.0 : LONG[c.type] ? 1.1 : c.bike ? 1.2 : au ? 1.5 : 1.9, s0 = A.who && A.who !== you && own ? c.s0 : au ? 2.6 : 2.1, want = s0 + max(0, c.v * headway + c.v * (c.v - lead) / (2 * Math.sqrt(amax * bc))), free = c.v < vmax ? 1 - Math.pow(c.v / max(vmax, .1), 4) : -min(1.2, (c.v - vmax) * .9), acc = amax * (gap > 900 ? free : min(free, 1 - (want / max(gap, .2)) ** 2));
    if (c.v < .03 && own && !c.live) { if (acc < .3) { c.v = 0; c.a = 0; return; } if ((c.look += dt) < wake(c)) { c.v = 0; c.a = 0; return; } } else if (c.v > 1.5 && c.look) { c.look = 0; if (!c.bike && !au) c.wits = toss(); } // nobody creeps after a hand's breadth, and nobody is off at the very moment there is room
    // ease on and off the pedals; only an emergency is sudden
    let to = max(-8, acc);
    // A surrendered green has a fixed stop line. Keep ordinary braking unless the remaining distance demands more (data/out_yellow.md).
    if (to < -3.2 && gap === A.yellow && !c.bike && own && !au && !LONG[c.type]) to = max(to, min(-3.2, -c.v * c.v / (2 * max(.1, gap - s0))));
    if (to > -3.2 || gap > 25) to = max(to, -3.2); if (A.who === you && !c.brk) { const o = max(0, c.v - lead); to = max(to, -1.8 - 1.05 * o * o / max(.3, gap - 1.2)); } /* somebody has cut in: gently, if that will do */ if (c.brk) to = min(to, -c.brk); const jk = to < c.a ? (to < -3.5 ? 40 : au ? 4 : 7) : to > 0 && c.a < 0 ? 9 /* a foot comes off the brake much quicker than it presses the gas */ : au ? 2.4 : 3.5; c.a += clamp(to - c.a, -jk * dt, jk * dt); if (gap < s0 && c.v < .6 && lead < .3) { c.v = max(0, c.v - 2 * dt); c.a = min(0, c.a); } c.v = max(0, c.v + c.a * dt); if (c.v === 0) c.a = max(0, c.a);
    const mv = min(c.v * dt, max(0, (c.v > 1.5 ? A.hard : gap) - .35)); if (mv < c.v * dt) c.v = mv / dt; c.s += mv;
  }

  // ---------- trouble: what the others do when the player comes too close, and after a knock. Figures and sources: data/out_feel_traffic.md
  // It sleeps (c.live = 0) for whoever is neither near the player nor off their line, and has toss of its own: traffic without the player runs as if none of this were here.
  // off: metres to the right of the lane's line, yo: heading against the lane (to the right is plus), want: where off shall go. A car gets sideways only by rolling.
  // lv, ps, lw: what a push adds (to the right, ahead, turning left; m/s, rad/s), used up by the tyres. sr, sp: how the body stands on its springs, on top of the road (rad)
  let dc = 77; const toss = () => (dc = dc * 48271 % 2147483647) / 2147483647, MASS = { oldsedan: 1420, oldhatch: 1180, oldsuv: 1540, oldpickup: 1450, oldvan: 2150, oldestate: 1380, sedan: 1850, hatch: 1500, suv: 2150, cross: 2100, boxy: 1950, pickup: 2300, van: 2500, robotaxi: 2250, robovan: 2500, shuttle: 2450, bus: 13500, lrv: 36000, stepvan: 5200, boxtruck: 7000, garbage: 15000, coach: 15500, foodtruck: 6200, cart: 480, moped: 105, moped_r: 180, cyclist: 90, ebike_r: 105, scooter_r: 95, scooter_h: 95, cargobike: 130 }; Sim.mass = t => MASS[t] || 1900;
  const you = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, v: 0, w: 0, h: 0, still: 0, t: 9, len: 4.56, set: false, up: 0, dx: 0, dz: 0, hold: 0, can: 9 /* m/s2 it brakes with: a wreck less */ }, NT = 14, TS = .25, YX = new Float64Array(NT), YZ = new Float64Array(NT), YA = new Float64Array(NT), YB = new Float64Array(NT), ODD = [], HORN = { c: null, kind: '', t: 0, rest: 0 };
  function player2(dt, P) { // where the player's car is, how it really moves (in a slide not where its nose points), and where it will be in the next three and a half seconds
    const Y = you; let vx = dt > 0 ? (P.x - Y.x) / dt : 0, vz = dt > 0 ? (P.z - Y.z) / dt : 0; if (!Y.set || vx * vx + vz * vz > 8000) { vx = -sin(P.yaw) * (P.speed || 0); vz = -cos(P.yaw) * (P.speed || 0); Y.vx = vx; Y.vz = vz; Y.w = 0; Y.yaw = P.yaw; Y.still = 0; Y.set = true; Y.v = abs(P.speed || 0); Y.up = Y.hold = Y.dx = Y.dz = 0; } const was = Y.v;
    const e = min(1, dt * 14); Y.vx += (vx - Y.vx) * e; Y.vz += (vz - Y.vz) * e; Y.v = hypot(Y.vx, Y.vz); const h = Y.v > .4 ? atan2(-Y.vx, -Y.vz) : P.yaw, w = dt > 0 && Y.v > 2 ? clamp(wrap(h - Y.h) / dt, -2, 2) : 0; Y.w += (w - Y.w) * min(1, dt * 7); Y.h = h; Y.x = P.x; Y.z = P.z; Y.yaw = P.yaw; Y.still = Y.v < .35 ? Y.still + dt : 0; Y.t += dt;
    let x = P.x, z = P.z, a = h, q = P.yaw; for (let i = 0; i < NT; i++) { const t = i * TS; YX[i] = x; YZ[i] = z; YA[i] = -sin(q); YB[i] = -cos(q); const k = Y.w * Math.exp(-t / 1.1) * TS; a += k; q += k; x -= sin(a) * Y.v * TS; z -= cos(a) * Y.v * TS; } // a bend is not held for ever
    Y.up += ((dt > 0 ? clamp((Y.v - was) / dt, 0, 7) : 0) - Y.up) * min(1, dt * 6); if (Y.hold > 0 && Y.v > 1.5 && dt > 0) { Y.can += (clamp((was - Y.v) / dt, 2.5, 9) - Y.can) * min(1, dt * 5); } if (Y.v > .15) { Y.dx = Y.vx / Y.v; Y.dz = Y.vz / Y.v; } x = P.x; z = P.z; a = h; q = P.yaw; for (let i = 0; i < NR; i++) { const t = i * TR, v = Y.v + Y.up * min(t, 1); RX[i] = x; RZ[i] = z; RA[i] = -sin(q); RB[i] = -cos(q); const k = Y.w * Math.exp(-t / 1.1) * TR; a += k; q += k; x -= sin(a) * v * TR; z -= cos(a) * v * TR; } // the same for riders: finer, and with the speed it is gaining
    x = P.x; z = P.z; a = h; q = P.yaw; for (let i = 0; i < NR; i++) { const t = i * TR, v = max(0, Y.v - .6 * Y.can * t); STOPS_[0][i] = x; STOPS_[1][i] = z; STOPS_[2][i] = -sin(q); STOPS_[3][i] = -cos(q); const k = v > 0 ? Y.w * Math.exp(-t / 1.1) * TR : 0; a += k; q += k; x -= sin(a) * v * TR; z -= cos(a) * v * TR; }
  }
  const NR = 21, TR = .125, RX = new Float64Array(NR), RZ = new Float64Array(NR), RA = new Float64Array(NR), RB = new Float64Array(NR), GOES = [RX, RZ, RA, RB], STOPS_ = [0, 0, 0, 0].map(() => new Float64Array(NR)) /* the same if it brakes from now on */, RIDE_ = { off: 0, yo: 0, want: 0, bike: 1, len: 1.8 } /* somebody in thought */; let soon_ = 0;
  // metres between a rider and the player's car, if it stands at X, Z and looks along A, B
  function between(x, z, yaw, l, w, X, Z, A, B) { let m = 99; const a = -sin(yaw), b = -cos(yaw); for (let u = -1; u < 2; u++) { const dx = x + a * l * u - X, dz = z + b * l * u - Z, p = abs(dx * A + dz * B) - 2.28, q = abs(dx * B - dz * A) - .95, g = p > 0 && q > 0 ? hypot(p, q) : max(p, q); if (g < m) m = g; } return m - w; }
  const toCar = c => { const w = halfW(c.type); return between(c.x, c.z, c.yaw, max(.2, c.len / 2 - w), w, you.x, you.z, -sin(you.yaw), -cos(you.yaw)); }; // now
  // how near the player's car will come to a rider who steers for `want`, brakes with `brk` and hops aside with `hop` m/s, in the next two and a half seconds; soon_: when
  function nearest(c, want, brk, hop, F = GOES) {
    const G = RIDE_, w = halfW(c.type), l = max(.2, c.len / 2 - w); G.off = c.off; G.yo = c.yo; G.want = want; G.len = c.len; G.bike = 1; let s = c.s, v = c.v, lv = hop || c.lv, ps = c.ps, m = 99; soon_ = 0;
    for (let i = 0; i < NR; i++) { along(c, s, ta); const g = between(ta[0] + cos(ta[2]) * G.off, ta[1] - sin(ta[2]) * G.off, ta[2] - G.yo, l, w, F[0][i], F[1][i], F[2][i], F[3][i]); if (g < m) { m = g; soon_ = i * TR; } if (g < 0) return g; v = max(0, v - brk * TR); const d = v * TR; if (d > 0) turn(G, d, v, true); G.off += lv * TR; s += d + ps * TR; lv = sign(lv) * max(0, abs(lv) - SLIP_ * TR); ps = sign(ps) * max(0, abs(ps) - SLIP_ * TR); } return m;
  }
  // The player's car brakes by itself for a rider it would touch, as soon as it needs the time to stop; and when it only creeps, it stops half a metre before and does not creep on
  function guard(dt) {
    const Y = you; if (Y.hold > 0) { Y.hold -= dt; Sim.save = 1; } const R = Y.v * 2.6 + 9; for (const c of Sim.cars) { if (!c.bike || !c.link || abs(c.x - Y.x) > R + c.v * 2.5 || abs(c.z - Y.z) > R + c.v * 2.5) continue;
      if (Y.v > .3 && nearest(c, c.want, c.brk, 0) < .2 + .03 * Y.v && soon_ < Y.v / (Y.can * .78) + .5) { Sim.save = 1; Y.hold = .2; Y.t = 0; }
      if (Y.v < 1.8 && (Y.dx || Y.dz)) { const w = halfW(c.type), l = max(.2, c.len / 2 - w), a = -sin(Y.yaw), b = -cos(Y.yaw), g = between(c.x, c.z, c.yaw, l, w, Y.x, Y.z, a, b); if (g < .5 && between(c.x, c.z, c.yaw, l, w, Y.x + Y.dx * .35, Y.z + Y.dz * .35, a, b) < g - .02) { Sim.save = 1; Y.t = 0; } } }
  }
  const HURT = typeof Broken !== 'undefined'; // what a blow does to the body
  const say = (c, kind, wait) => { if (HORN.c || HORN.rest > 0) return; HORN.c = c; HORN.kind = kind; HORN.t = wait; c.hush = 8; }; // one at a time, and then a pause: a street, not a circus
  function horn(dt) { if (HORN.rest > 0) HORN.rest -= dt; if (HORN.c && (HORN.t -= dt) <= 0) { const c = HORN.c; HORN.c = null; HORN.rest = 5 + toss() * 5; if (c.link && Sim.onHorn) Sim.onHorn(c, HORN.kind); } }
  // does a body (length and width halved) at x, z, heading yaw reach into this vehicle?
  function meets(x, z, yaw, l, w, q, ql, qw) { const dx = q.x - x, dz = q.z - z; if (abs(dx) + abs(dz) > (l + ql) * 1.5 + 2) return false; const a = -sin(yaw), b = -cos(yaw), e = -sin(q.yaw), f = -cos(q.yaw), c = abs(a * e + b * f), s = abs(a * f - b * e); return abs(dx * a + dz * b) < l + ql * c + qw * s && abs(dx * b - dz * a) < w + ql * s + qw * c && abs(dx * e + dz * f) < ql + l * c + w * s && abs(dx * f - dz * e) < qw + l * s + w * c; }
  let POSTS = false, px_ = 0, pz_ = 0, pr_ = 0; const post_ = p => { if (!POSTS && hypot(p[0] - px_, p[1] - pz_) < p[2] + pr_) POSTS = true; };
  let STOP = 0, WHO = null; // what the last free() or fits() met: 1 a kerb, 2 a wall or post, 3 a parked car (BOX), 4 a car in traffic (WHO)
  function free(x, z, yaw, l, w, bike) { // neither kerb nor post nor parked car
    STOP = 0; const a = -sin(yaw), b = -cos(yaw), lk = l * .72, wk = max(.2, w - .14); for (let i = -1; i < 2; i++) { const u = x + a * lk * i, v = z + b * lk * i; if ((kerbed(u - b * wk, v + a * wk) || kerbed(u + b * wk, v - a * wk)) && !(bike && raised(u, v))) { STOP = 1; return false; } STOP = 3; if (i && (byCar(x + a * l * i - b * w, z + b * l * i + a * w, .02) || byCar(x + a * l * i + b * w, z + b * l * i - a * w, .02))) return false; if (byCar(x + a * (l - w) * i, z + b * (l - w) * i, w + .04)) return false; px_ = x + a * (l - w) * i; pz_ = z + b * (l - w) * i; pr_ = w + .02; POSTS = false; if (City.nearPosts) things(px_, pz_, post_); if (POSTS) { STOP = 2; return false; } STOP = 0; } return true;
  }
  // On a bend the body spans the axles. A tangent at the lane centre can put a wheel across the kerb when pose draws it.
  const spot = [0, 0, 0], front = [0, 0, 0], rear = [0, 0, 0];
  function spotOf(c, s, off, yo) {
    axles(c, s, front, rear);
    spot[0] = (front[0] + rear[0]) / 2; spot[1] = (front[1] + rear[1]) / 2; spot[2] = atan2(rear[0] - front[0], rear[1] - front[1]);
    spot[0] += cos(spot[2]) * off; spot[1] -= sin(spot[2]) * off; spot[2] -= yo; return spot;
  }
  function fits(c) { // may it stand where it stands now?
    const p = spotOf(c, c.s, c.off, c.yo), x = p[0], z = p[1], y = p[2], l = c.len / 2, w = halfW(c.type); if (c.s < .05 || !free(x, z, y, l, w, c.bike) || (c.bike || !(c.lv || c.ps || c.lw)) && meets(x, z, y, l + .15, w + .15, you, 2.28, .95)) return false; for (const q of Sim.cars) if (q !== c && q.link && meets(x, z, y, l + .04, w + .04, q, q.len / 2, halfW(q.type))) { STOP = 4; WHO = q; return false; } return true;
  }
  function scrapes(c) { if (abs(c.x - you.x) + abs(c.z - you.z) > c.len + 6) return false; const p = spotOf(c, c.s, c.off, c.yo); return meets(p[0], p[1], p[2], c.len / 2 + .03, halfW(c.type) + .03, you, 2.28, .95); }
  function turn(c, ds, v, hard) { // the front wheels: towards the wanted line, no tighter than a car can and its tyres like
    if (ds < 0) { c.off += sin(c.yo) * ds; return; } const L = hard ? max(2.4, v * .5) : max(3.0, v * .95), k = min(c.bike ? .4 : c.len > 6.5 ? .10 : .188, (hard ? c.bike ? 3.8 : 6.2 : 2.6) / max(v * v, .1)), to = clamp((c.want - c.off) / L, -.56, .56); c.yo += clamp((to - c.yo) * min(1, ds / (hard ? .8 : 1.3)), -k * ds, k * ds); c.off += sin(c.yo) * ds;
  }
  const slant = (c, s, o) => { const d = s - c.s, g = c.want - c.off; let f = c.off + g * ease(d / max(5, abs(g) * 3)); if (c.pass && s > c.pass.end) f *= 1 - ease((s - c.pass.end) / 9); o[0] += cos(o[2]) * f; o[1] -= sin(o[2]) * f; }; // where it will be s metres along its lane
  function calm(c) { if ((c.skd || c.scrub) && Sim.onSkid) Sim.onSkid(c, 0); c.scrub = false; c.skd = 0; c.live = 0; c.off = c.yo = c.want = c.lv = c.ps = c.lw = c.sr = c.srv = c.sp = c.spv = 0; c.call = c.aside = c.bad = c.wreck = c.badT = c.hurt = c.brk = c.see = c.rt = c.scare = c.blind = c.bide = c.rev = c.jam = 0; c.pass = null; c.lame = c.when = 0; c.seek = null; if (c.dmg) HURT ? Broken.forget(c.dmg) : c.dmg = null; }
  // A pushed car slides on its tyres: G_[0] ahead, G_[1] to its right (m/s), G_[2] turning left (rad/s). The grip is shared between sliding and turning, so whoever is struck at a corner spins as long as he slides.
  // go(a, r, w) moves it and tells whether there is room; hold: how hard the wheels hold lengthways. Along a kerb it slides on, tilting; into another car it hands the push over, as billiard balls do
  const SLIP_ = 7.2, REACH = 1.35, REST_ = v => .08 + .26 * Math.exp(-v / 3.5), /* how much of the speed comes back, as in car.js: a third at a walk, a tenth from 20 mph */ G_ = [0, 0, 0], K2 = l => l * l * .083 + .3; let tilt_ = 0;
  // Two pushed ones that meet: the same push on both, as half a sine over a tenth of a second (as in car.js, meetings)
  const G0 = [0, 0], PAIRS = Array.from({ length: 6 }, () => ({ a: null, b: null, x: 0, z: 0, w: 0, t: 1, T: 0, ma: 1, mb: 1 }));
  function pairs(dt) {
    for (const p of PAIRS) { if (p.t >= p.T) continue; const c0 = cos(PI * p.t / p.T); p.t += dt; const k = (c0 - cos(PI * min(1, p.t / p.T))) / 2; Sim.shoved(p.a, -p.x * k / p.ma, -p.z * k / p.ma, 0); Sim.shoved(p.b, p.x * k / p.mb, p.z * k / p.mb, p.w * k); if (p.t >= p.T) p.a = p.b = null; }
  }
  function glide(c, a, r, w, dt, hold, mass, yaw, go) {
    const u = hypot(a, r, w * REACH) || 1, less = (v, d) => sign(v) * max(0, abs(v) - d * dt * abs(v) / u); let na = less(a, hold), nr = less(r, SLIP_), nw = sign(w) * max(0, abs(w) - SLIP_ * REACH / K2(c.len || TYPES[c.type] || 4.6) * dt * min(1, abs(w) * REACH / u + .12)); tilt_ = 0;
    TRUE_ = true; if (!go(na * dt, nr * dt, nw * dt)) {
      G0[0] = na; G0[1] = nr; const why = STOP, who = why === 3 ? BOX && BOX.who : why === 4 ? WHO : null, along_ = abs(na) >= abs(nr); let la = na, lr = nr, lw = nw;
      if (along_ ? go(na * dt, 0, nw * dt) || go(na * dt, 0, 0) && (lw = -nw * .25, true) : go(0, nr * dt, nw * dt) || go(0, nr * dt, 0) && (lw = -nw * .25, true)) { if (along_) la = 0; else lr = 0; }
      else if (along_ ? go(0, nr * dt, 0) : go(na * dt, 0, 0)) { if (along_) lr = 0; else la = 0; lw = 0; } else lw = 0;
      const e0 = hypot(la, lr); if (e0 > .02 && !(who && PAIRS.some(p => p.t < p.T && (p.a === c && p.b === who || p.a === who && p.b === c)))) { // la, lr: what cannot go on
        const f = -sin(yaw), g = -cos(yaw), hx = (f * la - g * lr) / e0, hz = (g * la + f * lr) / e0, M = who ? MASS[who.type] || 1900 : 0, e = max(0, e0 - (who ? (who.vx || 0) * hx + (who.vz || 0) * hz : 0)) /* it may be moving away already */, re = REST_(e), back = who ? 1 - (1 + re) * M / (mass + M) * e / e0 : -re; if (la === na) na *= back; else if (la) na = 0; if (lr === nr) nr *= back; else if (lr) nr = 0;
        const L = (c.len || TYPES[c.type]) / 2 * abs(hx * f + hz * g) + halfW(c.type) * abs(hx * g - hz * f), x = c.x + hx * L, z = c.z + hz * L; if (why === 1) tilt_ = lr; if (HURT && !c.bike && e > .3 && why !== 1 && who !== c) Broken.clash(c, who, e, hx, hz, x, z, why === 2 ? 'pole' : 'wall'); const dv = (1 + re) * e * mass / (mass + M); if (who && e > 1.2 && who !== c && !who.bike && !c.bike && who.type !== 'lrv' && PAIRS.some(p => p.t >= p.T)) { const p = PAIRS.find(p => p.t >= p.T); p.a = c; p.b = who; p.t = 0; p.T = .10; p.x = hx * dv * M; p.z = hz * dv * M; p.w = clamp(((z - who.z) * hx - (x - who.x) * hz) * dv / K2(who.len || TYPES[who.type]), -3.6, 3.6); p.ma = mass; p.mb = M; na = G0[0]; nr = G0[1]; Sim.struck(who, dv, -hx, -hz, x, z, true); } /* a real blow: over a tenth of a second, below */ else if (who && e > .15 && who !== c) Sim.struck(who, dv, -hx, -hz, x, z); if (e > .5 && Sim.onBump) Sim.onBump(x, z, e, why === 1 ? 'kerb' : why === 2 ? 'pole' : 'car');
      }
      nw = lw;
    } TRUE_ = false;
    G_[0] = na; G_[1] = nr; G_[2] = nw; { const v = hypot(na, nr * 1.3, nw * REACH), k = v > 1.3 ? min(1, v / 7) : 0; if (Sim.onSkid && (k || c.scrub)) Sim.onSkid(c, k); c.scrub = k > 0; } // its tyres are heard while it slides
  }
  // The body rocks on its springs, about 1.2 swings a second, quiet after three; the tyres hold what a push moves; whoever rolls steers back to the line
  function sway(c, k, dt) {
    if (c.lv || c.ps || c.lw) { // kept along the lane; the car itself stands across it by yo
      const C = cos(c.yo), S = sin(c.yo); glide(c, c.ps * C + c.lv * S, c.lv * C - c.ps * S, c.lw, dt, c.v > .5 ? 1.5 : SLIP_, MASS[c.type] || 1900, c.yaw, (a, r, w) => { const s = c.s, o = c.off, y = c.yo; c.s += a * C - r * S; c.off += a * S + r * C; c.yo -= w; if (c.s > k.len && !(k.L ? c.mv : k.to) || abs(c.yo) > 1.45 && abs(c.yo) > abs(y) || !fits(c)) { c.s = s; c.off = o; c.yo = y; return false; } return true; });
      c.ps = G_[0] * C - G_[1] * S; c.lv = G_[0] * S + G_[1] * C; c.lw = G_[2]; if (tilt_) c.srv += clamp(tilt_ * .5, -1.1, 1.1); if (abs(c.ps) + abs(c.lv) + abs(c.lw) < .012) c.ps = c.lv = c.lw = 0;
      if (c.s > k.len && k.L && c.mv && !c.go) { c.go = true; c.red = false; c.mv.j.act.push({ c, m: c.mv }); } // pushed over the line, into the crossing
    }
    if (c.bike && c.off && c.v < .1 && !(c.scare > 0) && !c.lv && abs(c.off - c.want) > .1 && toCar(c) > .8) c.lv = sign(c.want - c.off) * .7; // whoever stands beside his lane pushes the bicycle back into it
    if (c.rev > 0) { const s = c.s, d = min(c.rev, .85 * dt); c.s -= d; c.off -= sin(c.yo) * d; c.rev -= d; c.v = 0; if (c.s < .3 || !fits(c)) { c.s = s; c.rev = 0; } }
    const o_ = c.off, y_ = c.yo; if (c.off !== c.want || c.yo) { if (abs(c.off - c.want) < .004 && abs(c.yo) < .003) { c.off = c.want; c.yo = 0; } else if (c.v > 0 && !(c.bad && c.badT < .8)) /* nobody steers in the moment of a blow */ { const o = c.off, y = c.yo, far = abs(o) > .3 || !c.bike && abs(y) > .07; turn(c, c.v * dt, c.v, c.scare > 0); if (far && c.jam < 40 && !fits(c) && (c.off = o, c.yo = y - clamp(y, -c.v * dt * .18, c.v * dt * .18), !fits(c))) { /* no room there yet: straight on beside it, or wait */ c.off = o; c.yo = y; c.s -= c.v * dt; if (fits(c)) { c.v = 0; const j = floor(c.jam / 5); c.jam += dt; if (floor(c.jam / 5) > j) { c.rev = 1.8; c.wait = 4; } /* two that block each other: this one backs off and lets the other go */ if (c.jam > 8 && hypot(c.x - you.x, c.z - you.z) > NEAR && !shown(c.x, c.z, you, 9, 4)) { hide(c); return; } } else { c.s += c.v * dt; turn(c, c.v * dt, c.v, c.scare > 0); } } } } else c.jam = 0;
    if (!c.bike && c.v > 0 && (o_ || y_) && scrapes(c)) { const o = c.off, y = c.yo; c.off = o_; c.yo = y_; c.s -= c.v * dt; if (scrapes(c)) { c.s += c.v * dt; c.off = o; c.yo = y; } else { c.v = 0; c.jam += dt; } } // its flank would push the player's car that stands beside it: it waits
    if (!c.bike) { const h = .034, to = 0; for (let t = dt; t > 1e-4; t -= h) { const e = min(h, t); c.srv += (-57 * c.sr - 3.5 * c.srv) * e; c.sr = clamp(c.sr + c.srv * e, -.085, .085); c.spv += (62 * (to - c.sp) - 4 * c.spv) * e; c.sp = clamp(c.sp + c.spv * e, -.030, .026); } }
    if (!c.bad && !c.pass && !c.brk && !(c.see > 0) && !c.lv && !c.ps && !c.lw && c.off === 0 && c.want === 0 && c.yo === 0 && abs(c.sr) + abs(c.sp) < 4e-4 && abs(c.srv) + abs(c.spv) < 3e-3) { c.sr = c.sp = c.srv = c.spv = 0; c.live = 0; }
  }
  // crash calls this for every new contact. dv: change of speed of the struck one; the normal points from it to the player's car; x, z: where (left out: guessed)
  // told: the push itself comes by shoved, step by step
  Sim.struck = (s, dv, nx, nz, x, z, told) => { // what it does to the body: damage.js, called by car.js, or by glide() for one car against another
    if (!s || s.type === 'lrv' || !(dv > .04) || !(nx * nx + nz * nz > .1)) return; dv = min(dv, 34); const a = -sin(s.yaw), b = -cos(s.yaw), px = -nx * dv, pz = -nz * dv, al = px * a + pz * b, la = pz * a - px * b, len = s.len || TYPES[s.type] || 4.6, hw = halfW(s.type); // la: to its right
    if (x === undefined) { const dx = you.x - s.x, dz = you.z - s.z, u = clamp(dx * a + dz * b, -len / 2, len / 2), w = clamp(dz * a - dx * b, -hw, hw); x = s.x + a * u - b * w; z = s.z + b * u + a * w; } if (HURT && s.dmg) Broken.watch(s); const tw = told ? 0 : clamp(((z - s.z) * px - (x - s.x) * pz) / K2(len), -3.6, 3.6);
    if (!s.bike && !told) { s.vx = (s.vx || 0) + px; s.vz = (s.vz || 0) + pz; } /* it gives way at once: the player's car keeps its share of the speed */ if (s.link === undefined) { knockParked(s, dv, al, la, tw, told); return; } if (!s.link || s.bike) return; s.live = 1;
    const soft = LONG[s.type] ? .5 : 1; s.srv += la * .34 * soft / (1 + abs(la) * .22); s.spv += al * .14 * soft / (1 + abs(al) * .2); if (!told) push_(s, al, la, tw); s.a = min(s.a, 0); if (dv < .15 && !s.bad) return;
    const au = AUTO[s.type], fresh = !s.bad, u = toss(); s.hurt = max(s.hurt, dv); s.pass = null; s.want = s.off; s.rev = 0; s.bad = 1; const H = s.hurt; if (!fresh && s.badT < 1) return; if (fresh) s.badT = 0;
    // a tap: a moment, on. A knock: hazard lights, the driver collects himself. A hard one: stands with the lights blinking until the player has gone. A driverless car stops at once and stands for long
    s.haz = au ? .25 : H < .5 ? 99 : .8 + u * 1.1; let stay = au ? 34 + u * 20 : H < .5 ? 2.2 + u * 2.4 : H < 1.6 ? 7 + u * 7 : 26 + u * 22; if (s.link.L === undefined) stay = min(stay, au ? 16 : 5 + u * 4); s.stay = s.badT + stay; // nobody blocks a crossing longer than he must
    if (!fresh) return; const t = toss(); if (au) { if (t < .35) say(s, 'chirp', .5); } else if (H < .5) { if (t < .12) say(s, 'tap', .7 + u * .8); } else if (t < .12) /* one honks before a crash, seldom after it */ say(s, H > 1.6 || u < .5 ? 'long' : 'two', .7 + u * 1.3);
  };
  // al ahead, la to its right, tw turning left: what that does to one in traffic
  function push_(s, al, la, tw) { const C = cos(s.yo), S = sin(s.yo); s.lv += la * C; s.ps -= la * S; s.lw = clamp(s.lw + tw, -3.6, 3.6); if (s.v > .5) { const v = s.v + al; s.v = max(0, v); if (v < 0) s.ps += v; } else { s.ps += al * C; s.lv += al * S; } }
  // one step of a push by the player's car (car.js: shoved), px pz m/s, tw rad/s
  Sim.shoved = (s, px, pz, tw) => {
    if (!s || s.type === 'lrv' || s.bike) return; const a = -sin(s.yaw), b = -cos(s.yaw); s.vx = (s.vx || 0) + px; s.vz = (s.vz || 0) + pz;
    if (s.link === undefined) { let q = null; for (const o of ROCK) if (o.s === s) q = o; if (!q) return; q.t = 0; q.vx += px; q.vz += pz; q.w = clamp(q.w + tw, -3.6, 3.6); } else if (s.link) { s.live = 1; push_(s, px * a + pz * b, pz * a - px * b, tw); }
  };
  // ---------- the player's horn. P.horn: 1 while it sounds. Each press, and every second and a half of a long one, is one call to those in front; whoever hears it needs a moment, looks, and does what can be done
  const BEEP = Sim.beep = { n: 0, on: 0, t: 0, far: 0, much: 0 }, CALL = 7;
  function beeps(dt, P) {
    const B = BEEP; B.much = max(0, B.much - dt * .12); B.call = false; if (!P.horn) { B.on = 0; return; } const first = !B.on; B.on = 1; B.t = first ? 0 : B.t + dt; if (!first && B.t < 1.5) return; B.t = 0; B.n++; B.call = true; B.much += 1;
    const a = -sin(P.yaw), b = -cos(P.yaw); for (const c of Sim.cars) { if (!c.link || c.link.rail || c.wreck) continue; const dx = c.x - P.x, dz = c.z - P.z, al = dx * a + dz * b, la = abs(dx * b - dz * a), same = -sin(c.yaw) * a - cos(c.yaw) * b; if (al < 1 || al > 34 + you.v * 1.2 || la > 2.7 + al * .03 || same < .6) continue; if (!(c.call > 0)) { c.rt2 = AUTO[c.type] ? .55 : .5 + .8 * toss(); c.aside = 0; } c.call = CALL + (c.call > 0 ? -c.rt2 : 0); }
  }
  // Called from behind: to the side as far as there is room, slower, until the player is past; without room, on, and a little quicker. Who still stands after a tap drives on; at a red light nobody can do anything, and one in five says so
  function giveWay(c, k, half, dt, P, vmax) {
    c.call -= dt; if (c.call > CALL - c.rt2) return vmax; const dx = P.x - c.x, dz = P.z - c.z, al = -dx * sin(c.yaw) - dz * cos(c.yaw); if (al > half + 2.6 || al < -48 || c.pass || c.pick) { if (c.aside > 0 && !c.pass && !c.bad) c.want = 0; c.call = c.aside = 0; return vmax; }
    if (c.bad) { if (c.hurt < 4 && !c.wreck) c.stay = min(c.stay, c.badT + 1.2); return vmax; } c.wait = min(c.wait, .1); c.held += dt;
    if (!c.aside && k.L) { c.aside = -1; if (c.v > 1.2) { c.live = 1; const o = c.off, y = c.yo; for (const g of [1, -1]) { for (const d of c.bike ? [1.2, .8, .5] : g > 0 ? [2.3, 1.8, 1.3, .95, .65] : [.6, .4]) { let ok = true; for (const e of [5, 9, 14, 20]) { if (c.s + e > k.len - half) break; const p = spotOf(c, c.s + e, g * d, 0); if (!free(p[0], p[1], p[2], half, halfW(c.type) + .06)) { ok = false; break; } for (const q of Sim.cars) if (q !== c && q.link && q.link !== k && hypot(q.x - p[0], q.z - p[1]) < half + q.len / 2 + 1 && meets(p[0], p[1], p[2], half + .5, halfW(c.type) + .25, q, q.len / 2, halfW(q.type))) { ok = false; break; } if (!ok) break; } if (ok) { c.aside = d; c.want = g * d; break; } } if (c.aside > 0) break; } c.off = o; c.yo = y; } }
    if (c.aside < 0 && c.v > 1.2 === false && c.call < CALL - 2.5 && !c.hush && toss() < .2 * dt) say(c, 'two', .1);
    if (c.aside > 0) { if (k.L) c.sig = c.want > 0 ? 1 : 2; if (c.call < .3) c.want = 0; return al > -26 ? min(vmax, max(3.2, min(vmax * .55, you.v * .6))) : vmax; } return vmax * 1.22;
  }
  // The player's car leans on one with its engine: force per kilo of the pushed one, for dt seconds. The tyres hold until it is more than they can
  Sim.leant = (s, f, nx, nz, x, z, dt) => {
    if (!s || s.type === 'lrv' || s.bike || s.s === undefined && halfW(s.type) < .5 || !(f > 3)) return; const px = -nx * f * dt, pz = -nz * f * dt, tw = clamp(((z - s.z) * px - (x - s.x) * pz) / K2(s.len || TYPES[s.type]) * .5, -.05, .05);
    if (s.link === undefined) { let q = null; for (const o of ROCK) if (o.s === s) q = o; if (!q) { knockParked(s, .05, 0, 0, 0); for (const o of ROCK) if (o.s === s) q = o; } if (q && hypot(q.vx, q.vz) < 1.5) { q.t = 0; q.vx += px; q.vz += pz; q.w += tw; } return; }
    if (!s.link || hypot(s.ps, s.lv) > 1.5) return; s.live = 1; const y = s.yaw + s.yo, a = -sin(y), b = -cos(y); s.ps += px * a + pz * b; s.lv += pz * a - px * b; s.lw += tw;
  };
  // Does the player's car come at this one, when, and what does its driver make of it? Nobody can do anything before he has seen it: .75 to 1.5 s, a rider half of it, a computer a quarter of a second
  function mind(c, k, half, dt) {
    const r = hypot(you.x - c.x, you.z - c.z), n = c.bike ? NT : 11, w = halfW(c.type) + .97 + (c.bike ? .55 : .06), au = AUTO[c.type]; c.blind = 0; let core = -1, hit = -1, la = 0, ha = 0, hb = 0, al = 0;
    if (r < (c.v + you.v) * TS * n + half + 4 && c.v + you.v > (c.bike ? .2 : 1)) for (let i = 0; i < n; i++) { const go = c.v * i * TS; along(c, c.s + go, tb); if (c.pick) aside(c, c.s + go, tb); if (c.live) slant(c, c.s + go, tb); const a = -sin(tb[2]), b = -cos(tb[2]), dx = YX[i] - tb[0], dz = YZ[i] - tb[1]; if (abs(dx) + abs(dz) > half * 1.5 + 6) continue; let on = false; for (let u = -1.33; u < 1.4; u += 1.33) { const x = dx + YA[i] * u, z = dz + YB[i] * u; if (abs(x * a + z * b) < half + .95 && abs(z * a - x * b) < w) { on = true; if (abs(z * a - x * b) < w - .5) core = i * TS; } } if (!on) continue; if (hit >= 0) { if (core >= 0) break; continue; } hit = i * TS; la = dz * a - dx * b; al = dx * a + dz * b; ha = a; hb = b; if (!c.bike || core >= 0) break; } // la: the player's car then is to the right of this one
    if (c.bike && (you.v <= .3 || you.hold > 0) && c.v > .2 && r < (c.v + you.v) * 2 + 5) { const m = nearest(c, c.want, 0, 0, STOPS_); if (m < .3) { take(max(.1, c.v * soon_ - .5), 0, you); if (you.v > .3 && c.v * soon_ < c.v * c.v / 6 + 1) c.brk = max(c.brk, 5.2); } } /* it stands there, or will in a moment: the rider stops before it */
    if (c.bike && you.v > .3 && r < (c.v + you.v + you.up) * 2.5 + 5) { const m = nearest(c, c.want, c.brk, 0); if (m < .45 && (hit < 0 || soon_ < hit)) { const i = Math.round(soon_ / TR); along(c, c.s + c.v * soon_, tb); ha = -sin(tb[2]); hb = -cos(tb[2]); const dx = RX[i] - tb[0], dz = RZ[i] - tb[1]; la = dz * ha - dx * hb; al = dx * ha + dz * hb; hit = soon_; } if (m < .08 && (core < 0 || soon_ < core)) core = soon_; }
    if (you.still > .3 && c.want && !c.bike && !c.pass && !c.bad) c.want = 0; if (hit < 0) { if (c.see > 0) { c.see -= dt * .8; if (c.see < c.rt * .4) { c.see = 0; if (c.bike) c.brk = 0; else if (c.brk && !c.bad) { c.brk = 0; c.scare = 0; if (!c.pass) c.want = 0; if (c.v < 3) { c.wait = max(c.wait, .4 + toss() * .9); if (toss() < .4) say(c, 'long', .15 + toss() * .6); } } } } if (c.bike && c.scare > 0 && r < 32 && (c.x - you.x) * you.vx + (c.z - you.z) * you.vz > 0) return; /* a rider stays aside until it is past */ if (c.scare > 0 && (c.scare -= dt) <= 0) { c.scare = 0; if (!c.pass && !c.bad) c.want = 0; } return; }
    const lead = you.vx * ha + you.vz * hb, over = c.v - max(0, lead), need = over > 0 ? over / (2 * max(.12, hit)) : 0, head = lead < -2, side = abs(you.vx * hb - you.vz * ha) > 2.5; // need: the braking that would just do
    if (c.bike) { rider(c, hit, core, la, al, max(0, -(c.v * (ha * you.vx + hb * you.vz)) / max(you.v, 1)), dt); return; } if (c.bad) return; const hot = need > 2.1 || (head || side) && hit < 1.6; if (!hot && !(head && hit < 2.6)) { c.see = max(0, c.see - dt); if (!c.see && c.brk) c.brk = 0; return; }
    if (c.see <= 0) { c.see = 0; const u = toss(); c.rt = au ? .25 : lead > 2 && al > 0 ? .45 + .35 * u : .75 + .75 * u * u; c.live = 1; } c.see += dt; const seen = c.see > c.rt; if (hot && !seen && over * (hit - c.rt + c.see) > over * over / 14 + 1.2) c.blind = 1; /* late, but never too late as long as it can be helped */
    if (c.see > c.rt - .2) { if (!c.scare && c.v > 2 && !c.pass && !c.pick) { const g = la > .1 ? -1 : la < -.1 ? 1 : head ? 1 : 0; c.want = 0; for (const d of [.55, .35]) { const o = c.off, y = c.yo; const s = c.s; c.off = g * d; c.yo = 0; let ok = fits(c); if (ok) { const G = RIDE_; G.off = o; G.yo = y; G.want = g * d; G.len = c.len; G.bike = 0; for (let e = .8; ok && e < c.v * 1.8 && s + e < k.len; e += .8) { turn(G, .8, c.v, true); const p = spotOf(c, s + e, G.off, G.yo); ok = free(p[0], p[1], p[2], half, halfW(c.type) + .06); } } if (ok && c.v > 2) for (const q of [.5, 1, 1.7]) { if (c.s + c.v * q >= k.len) { ok = ok && half < 4; break; } /* it is back in its lane after about that long; a long one does not swerve into what it has not looked at */ const p = spotOf(c, s + c.v * q, c.off, 0); ok = ok && free(p[0], p[1], p[2], half, halfW(c.type)) && !meets(p[0], p[1], p[2], half + .15, halfW(c.type) + .15, you, 2.28, .95); } c.off = o; c.yo = y; if (ok) { c.want = g * d; break; } } } c.scare = .7; }
    if (!seen) return; if (al < -half * .35 && c.v > 3.5 && !head && lead < c.v) { c.brk = 0; return; } /* it would only strike the tail: on, and away */ c.brk = hot ? clamp(need * 1.2, 4.2, 8.4) : 2.4;
    if (c.told !== c.rt) { c.told = c.rt; const u = toss(); if (head && !au && u > .45) c.flash = .62; else if (u < (au ? .3 : .42)) say(c, au ? 'chirp' : 'panic', .12 + u * .9); }
  }
  // Riders look round, and they do it early: aside as far as there is room, a hand on the brake when it comes across; at the last moment a hop
  function rider(c, hit, core, la, al, at, dt) { // core: when it would really touch; at: how fast the two come at each other through the rider's own way
    if (c.see <= 0) { c.rt = .3 + .3 * toss(); c.see = 0; c.live = 1; } c.see += dt; if (c.see < c.rt && hit > .8) return; if (!(c.scare > 0) || (c.again -= dt) < 0 && (nearest(c, c.want, c.bk, 0) < .3 || you.hold > 0 && nearest(c, c.want, c.bk, 0, STOPS_) < .3)) { /* every way out is ridden in thought: aside, braking, both or on; the one that ends farthest from the car is taken */
      const o = c.off, y = c.yo; let best = -99, to = o, bk = 0; for (const e of [0, .3, -.3, .6, -.6, .9, -.9, 1.2, -1.2, 1.5, -1.5]) { if (e) { c.off = o + e; c.yo = 0; const ok = abs(c.off) < 1.7 && fits(c); c.off = o; c.yo = y; if (!ok) continue; } for (const f of [3.6, 0, 5.2]) { const j = e && hit < .7 && !c.lv ? sign(e) * min(3.6, 1.5 + abs(e) * 2) : 0; let m = min(.9, nearest(c, o + e, f, j)); if (m < 0) m += soon_ * .4 - 1; if (you.hold > 0) { let u = min(.9, nearest(c, o + e, f, j, STOPS_)); if (u < 0) u += soon_ * .4 - 1; m = min(m, u); } const v = m - abs(e) * .05 - (f === 3.6 ? 0 : .03); if (v > best) { best = v; to = o + e; bk = f; } } } c.want = to; c.bk = bk; c.again = .25; } c.scare = 1.1;
    const way = abs(c.want - c.off) > .15; c.brk = c.bk; if (way && hypot(you.x - c.x, you.z - c.z) > 6) c.blind = 1; /* one has to roll to get aside */ if (hit < .7 && way && !c.lv) c.lv = sign(c.want - c.off) * min(3.6, 1.5 + abs(c.want - c.off) * 2); if (core >= 0 && core < .8 && you.v < 2.5 && c.v < .5 && !c.ps) c.ps = al > 0 ? -1.1 : 1.3; /* a foot down, and out of the way */
    const d = hypot(you.x - c.x, you.z - c.z) - 2.28 - c.len / 2; if (core >= 0 && (core < .6 || d < you.v * you.v / 17 + you.v * .16 + at * (you.v / 9 + .2) + (you.t < .3 ? 2.2 : .8))) { Sim.save = 1; you.t = 0; } // what a new car does by itself: it brakes for people and riders
  }
  // Whoever limps to the kerb lets riders by before he goes across their lane: both ways in thought for two and a half seconds. Who stands in their lane already goes on, out of it
  function lets(c, half) {
    const p = c.pick; if (p.t >= 0 || p.s - c.s > PULL + 6 + c.v * c.v / 5) return; const w = halfW(c.type), v = max(c.v, 1.5); let g = 99;
    for (const q of Sim.cars) { if (!q.bike || !q.link || abs(q.x - c.x) > 26 || abs(q.z - c.z) > 26 || meets(c.x, c.z, c.yaw, half, w, q, q.len / 2 + q.v * 1.5, halfW(q.type) + .1)) continue;
      // When accelerating the nose swings out faster than the constant-speed
      // forecast. Wait for a rider passing on the right (estimated .8 s and .5 m).
      const closing = q.v - c.v;
      if (closing > .5 && cos(c.yaw - q.yaw) > .8) {
        const a = -sin(c.yaw), b = -cos(c.yaw), x = q.x - c.x, z = q.z - c.z;
        const side = z * a - x * b, forward = x * a + z * b, span = half + q.len / 2;
        if (side > 0 && side < p.off + w + halfW(q.type) && forward > -span - .8 * closing && forward < span + .5) g = min(g, p.s - c.s - PULL - .5);
      }
      for (let t = .3; t < 2.6; t += .3) { const d = min(v * t, p.s - c.s); if (d >= g) break; along(q, q.s + q.v * t, tb); far_.x = tb[0]; far_.z = tb[1]; far_.yaw = tb[2]; const o = spotOf(c, c.s + d, 0, 0); if (meets(o[0], o[1], o[2], half + .3, w + .2, far_, q.len / 2 + .3, halfW(q.type))) { g = d; break; } } }
    if (g < 99) take(max(.4, g - .6), 0);
  }
  const CROSS = []; // cars on their way over to the kerb or away from it: they may stand across the bicycle lane long before they are far off their own line, and riders look out for them
  function others(c, half, L) { // vehicles off their line, wherever this one is about to be
    const w = halfW(c.type), a = -sin(c.yaw), b = -cos(c.yaw); for (const q of L || (c.live && (c.pass || abs(c.off) > .35 || abs(c.want) > .35) ? Sim.cars : ODD)) { if (q === c || !q.link && !q.gone || c.pass && c.pass.who.includes(q)) continue; const dx = q.x - c.x, dz = q.z - c.z; if (abs(dx) > 45 || abs(dz) > 45) continue; const al = dx * a + dz * b; if (al < -half || q.link && q.link === c.link && !c.pass && abs(q.off) < .5 && !q.pick) continue; const look = min(min(40, c.v * 3 + 7) + half, al + q.len / 2 + 5), e = -sin(q.yaw), f = -cos(q.yaw); for (let s = half + .4; s < look; s += 1.2) { along(c, c.s + s, tmp); if (c.pick) aside(c, c.s + s, tmp); if (c.live) slant(c, c.s + s, tmp); if (inBox(tmp[0], tmp[1], q.x, q.z, e, f, q.len / 2 + (q.gone ? .4 : 0), halfW(q.type) + w + (q.gone ? .32 : .12))) { take(s - half - .4, max(0, q.v * (a * e + b * f)), q); break; } } }
  }
  // Round somebody who stands: the whole way is driven in thought first, with the steering a car has, against kerbs, parked cars and everybody who could come. Otherwise one waits
  const RN = 150, RS = new Float64Array(RN), RO = new Float64Array(RN), RH = new Float64Array(RN), RT = new Float64Array(RN), ghost = { off: 0, yo: 0, want: 0, bike: 0, len: 4 }, lane = [0, 0, 0, 0], far_ = { x: 0, z: 0, yaw: 0 }; let tryT = 0;
  function spans(k, q, l, w, s) { const a = -sin(q.yaw), b = -cos(q.yaw); let s0 = 1e9, s1 = -1e9, l0 = 1e9, l1 = -1e9; for (let i = 0; i < 4; i++) { const u = i & 1 ? l : -l, v = i & 2 ? w : -w, x = q.x + a * u - b * v, z = q.z + b * u + a * v, at = k.L.near(x, z, k.a + max(0, s - 12), min(k.b, k.a + s + 55))[1]; k.L.at(at, ta); const o = (x - ta[0]) * cos(ta[2]) - (z - ta[1]) * sin(ta[2]), p = at - k.a - ((x - ta[0]) * sin(ta[2]) + (z - ta[1]) * cos(ta[2])); s0 = min(s0, p); s1 = max(s1, p); l0 = min(l0, o); l1 = max(l1, o); } lane[0] = s0; lane[1] = s1; lane[2] = l0; lane[3] = l1; return lane; }
  function goRound(c, k, half, who) {
    const cw = halfW(c.type), W = [who], B = [1e9, -1e9, 1e9, -1e9], add = q => { const L = spans(k, q, q === you ? 2.28 : q.len / 2, q === you ? .96 : halfW(q.type), c.s); B[0] = min(B[0], L[0]); B[1] = max(B[1], L[1]); B[2] = min(B[2], L[2]); B[3] = max(B[3], L[3]); }; add(who);
    for (let g = 0; g < 2; g++) for (const q of [you, ...GONE, ...Sim.cars]) { if (q === c || W.includes(q) || (q === you ? q.still < 1.5 : !q.link && !q.gone || !q.bad || q.v > .2) || hypot(q.x - c.x, q.z - c.z) > 30) continue; const L = spans(k, q, q === you ? 2.28 : q.len / 2, q === you ? .96 : halfW(q.type), c.s); if (L[0] < B[1] + 7 && L[1] > B[0] - 1 && L[2] < B[3] + 1.2 && L[3] > B[2] - 1.2) { W.push(q); add(q); } }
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
    if (c.bad) { c.badT += dt; c.brk = AUTO[c.type] ? 7 : 5.4; if (c.badT > c.haz) c.sig = 3; if (onRoad && c.go && k.len - c.s - half > -.5 && c.v < .5) { c.go = c.red = false; drop(c); } if (c.v < .1) take(.3, 0); if (!c.wreck && c.badT > .6 && c.v < .1 && ((HURT && c.dmg ? !Broken.top(c.dmg) : c.hurt > 4.5) || abs(c.yo) > .9)) c.wreck = 1; /* it does not drive on: it stands there with the hazard lights on until nobody looks */ if (c.wreck && c.badT > 4 && hypot(c.x - P.x, c.z - P.z) > NEAR && !shown(c.x, c.z, P, 3, 2)) { hide(c); return 0; } if (c.badT > (c.wreck ? c.dmg ? 1e4 : 75 : c.stay) || c.badT > 5 && hypot(c.x - P.x, c.z - P.z) > 80 && !shown(c.x, c.z, P, 3, 2)) { c.wreck = 0; c.bad = 0; c.hurt = 0; c.brk = 0; c.want = 0; c.see = 0; c.hush = 5; } return top; }
    if (c.pass) { const p = c.pass, w = p.who[0]; p.t += dt; const out = c.s < p.end; c.sig = out === p.o < 0 ? 2 : 1; if (p.wait > 0) { p.wait -= dt; take(.3, 0); return top; } if (c.rev > 0) { take(.3, 0); return top; } c.want = out ? p.o : 0; top = out ? 4.2 : 6; const i = k.cars.indexOf(c); if (i > 0 && k.cars[i - 1].s < c.s) { k.cars[i] = k.cars[i - 1]; k.cars[i - 1] = c; }
      if (!out && abs(c.off) < .15 || !onRoad) { c.pass = null; c.want = 0; } else if (abs(c.off) < .3 && (w === you ? you.v > 1 : !w.bad && w.v > .5) && c.s < p.end - half * 2 - 4) { c.pass = null; c.want = 0; } else if (p.t > 25 && c.v < .1 && !shown(c.x, c.z, P, 9, 4)) { hide(c); return 0; } }
    return top;
  }
  const waits = w => w === you ? you.still > 2.5 : w && w.bad && w.badT > 2 && w.v < .2;
  // Behind the player's car that stands there for no reason: a short tap of the horn first, a longer one if it does not help, then round it. Who stands in a line or at a red light has a reason
  function beep(c, dt, after) { c.beeped += dt; if (c.beeped < after + 3 * c.wits || HORN.c || HORN.rest > 0) return; const n = c.beeped < 9; c.beeped = n ? 9 : -6 - 14 * toss(); if (toss() < (AUTO[c.type] ? .25 : n ? .75 : .45)) say(c, AUTO[c.type] ? 'chirp' : n ? 'tap' : toss() < .5 ? 'two' : 'long', .1 + toss() * .3); }
  function excused(c, k, half) { const s = c.s + half + A.gap + 2.28; for (const q of k.cars) if (q.s > s && q.s - q.len / 2 - s < 11 && q.v < 1.5) return true; const m = k.mv[0]; return !!m && k.len - s < 13 && Sim.light(k.j.s, m.ax) !== 'g'; }
  function patience(c, k, half, dt) {
    const w = A.who; if (w && w !== you && w.look > 2.8 + c.wits && w.link === k && !w.bad && w.wits > .93 && c.v < .1 && !AUTO[c.type]) { say(c, 'tap', .05); w.wits = .5; } /* the one in front has not seen the green */
    if (c.v > .3 || !waits(w) || c.bad || c.pass || c.bike || c.type === 'lrv' || c.pick || c.go || w === you && excused(c, k, half)) { c.bide = 0; if (c.v > .3 || w !== you) c.beeped = 0; return; } if (w === you) beep(c, dt, k.j && k.len - c.s < 26 ? 3 : 1); if (!c.bide) c.bide = -2 - toss() * 2.5; c.bide += dt; if (c.bide > 0 && tryT <= 0) { tryT = .25; c.bide = -.6; goRound(c, k, half, w); }
  }
  // The player's car signals and wants to come over: two in three let it in, a driverless car always; the first one behind the gap falls back until there is room. If nothing comes of it, on
  function letIn(c, k, half, dt, P, vmax) {
    const dx = P.x - c.x, dz = P.z - c.z, a = -sin(c.yaw), b = -cos(c.yaw), al = dx * a + dz * b, la = (dz * a - dx * b) * (P.sig === 1 ? -1 : 1), gap = al - 2.28 - half; if (la < 1.7 || la > 4.7 || gap < -half - 1 || gap > 16 || a * -sin(P.yaw) + b * -cos(P.yaw) < .7) { c.let = c.lets = 0; return vmax; }
    const i = k.cars.indexOf(c), f = k.cars[i - 1]; if (f && f.s - f.len / 2 < c.s + al + 1) { return vmax; } /* the gap is behind somebody else */ if (!c.let) { c.let = AUTO[c.type] || toss() < (LONG[c.type] ? .3 : .67) ? 1 : -1; c.lets = 0; } c.lets += dt; if (c.let < 0 || c.lets < .3 + .5 * c.wits || c.lets > 9) return vmax;
    return min(vmax, you.v > 1 ? max(1.2, gap < 6.5 ? you.v - 1.9 : you.v + (gap - 6.5) * .3) : Math.sqrt(3.2 * max(0, gap - 2.5)));
  }
  // Past a crash everybody goes slowly and has a look
  const SIGHT = { x: 0, z: 0, t: 0 }; function gape(c, vmax) { const dx = SIGHT.x - c.x, dz = SIGHT.z - c.z, al = -dx * sin(c.yaw) - dz * cos(c.yaw), r = hypot(dx, dz); if (r > 34 || al < -5) return vmax; return min(vmax, max(c.nosy, Math.sqrt(c.nosy * c.nosy + 2.4 * max(0, r - 14)))); }

  // What is parked rocks and settles, moves a hand's breadth or two at most, and now and then an alarm goes off: one at a time, never twice in a row
  const ROCK = Sim.rocks = Array.from({ length: 10 }, () => 0).map(() => ({ s: null, r: 0, rv: 0, p: 0, pv: 0, br: 0, bp: 0, vx: 0, vz: 0, w: 0, t: 0 })), ALARM = { s: null, t: 0, rest: 0, last: true };
  function knockParked(s, dv, al, la, tw, told) {
    let q = null; for (const o of ROCK) if (o.s === s) q = o; if (!q) { for (const o of ROCK) if (!o.s && !q) q = o; if (!q) { q = ROCK[0]; for (const o of ROCK) if (o.t > q.t) q = o; still(q); } q.s = s; q.x = s.x; q.z = s.z; q.y = s.y; q.p0 = s.pitch || 0; q.r0 = s.roll || 0; q.yaw = s.yaw; q.r = q.rv = q.p = q.pv = q.vx = q.vz = q.w = 0; q.br = s.roll || 0; q.bp = s.pitch || 0; } q.t = 0; const two = halfW(s.type) < .5, a = -sin(s.yaw), b = -cos(s.yaw), m = two ? .3 : 1; q.rv += la * (two ? .1 : .34) / (1 + abs(la) * .22); q.pv += al * .14 / (1 + abs(al) * .2); if (!told) { q.vx += (a * al - b * la) * m; q.vz += (b * al + a * la) * m; q.w += tw * m; }
    if (dv < .6 || two || TYPES[s.type] > 6 || ALARM.s === s) return; const last = ALARM.last; ALARM.last = false; if (!last && !ALARM.s && ALARM.rest <= 0 && toss() < .3) { ALARM.s = s; ALARM.t = 8 + toss() * 10; ALARM.last = true; s.alarm = 1; s.since = Sim.t + .35; s.sig = 3; if (Sim.onAlarm) Sim.onAlarm(s, 1); }
  }
  // GONE: parked cars that no longer stand where they were parked. Traffic goes round them; when nobody looks they are put back
  const GONE = Sim.gone = [], seat = s => { const B = s.box; if (B) { B.x = s.x; B.z = s.z; B.fx = -sin(s.yaw); B.fz = -cos(s.yaw); } }, inUse = (s, q) => { for (const c of Sim.cars) if (c.link && meets(q.x, q.z, q.yaw, TYPES[s.type] / 2 + 1, halfW(s.type) + .3, c, c.len / 2, halfW(c.type))) return true; return false; };
  const still = o => { const s = o.s; if (s) { s.roll = o.br; s.pitch = o.bp; s.vx = s.vz = 0; if (Sim.onRock) Sim.onRock(s); o.s = null; } };
  function rocks(dt) {
    pairs(dt);
    if (ALARM.rest > 0) ALARM.rest -= dt; if (ALARM.s && (ALARM.t -= dt) <= 0) { const s = ALARM.s; ALARM.s = null; ALARM.rest = 45; s.alarm = 0; s.sig = 0; if (Sim.onAlarm) Sim.onAlarm(s, 0); }
    for (const o of ROCK) { const s = o.s; if (!s) continue; o.t += dt; for (let t = dt; t > 1e-4; t -= .034) { const e = min(.034, t); o.rv += (-57 * o.r - 3.5 * o.rv) * e; o.r = clamp(o.r + o.rv * e, -.085, .085); o.pv += (-62 * o.p - 4 * o.pv) * e; o.p = clamp(o.p + o.pv * e, -.03, .03); }
      if (o.vx || o.vz || o.w) { // in park only the driven wheels hold: along it goes twice as far as across
        const l = TYPES[s.type] / 2, w = halfW(s.type), B = s.box, f = -sin(s.yaw), g = -cos(s.yaw); glide(s, o.vx * f + o.vz * g, o.vz * f - o.vx * g, o.w, dt, 4.2, MASS[s.type] || 1900, s.yaw, (a, r, t) => { const x = s.x, z = s.z, y = s.yaw; s.x += f * a - g * r; s.z += g * a + f * r; s.yaw += t; const hold = B ? B.l : 0; if (B) B.l = -9; let ok = free(s.x, s.z, s.yaw, l, w); if (B) B.l = hold; if (ok) for (const q of Sim.cars) if (q.link && meets(s.x, s.z, s.yaw, l + .04, w + .04, q, q.len / 2, halfW(q.type))) { ok = false; STOP = 4; WHO = q; break; } if (!ok) { s.x = x; s.z = z; s.yaw = y; } return ok; });
        const F = -sin(s.yaw), H = -cos(s.yaw); o.vx = F * G_[0] - H * G_[1]; o.vz = H * G_[0] + F * G_[1]; o.w = G_[2]; if (tilt_) o.rv += clamp(tilt_ * .5, -1.1, 1.1); if (abs(o.vx) + abs(o.vz) + abs(o.w) < .012) o.vx = o.vz = o.w = 0; seat(s); City.rest(s.x, s.z, s.yaw, s.len || TYPES[s.type], w, road, stand); s.y = stand[0]; o.bp = stand[1]; o.br = stand[2]; /* on the road as it lies there */ if (!s.gone && hypot(s.x - o.x, s.z - o.z) + abs(s.yaw - o.yaw) > .06) { s.gone = { x: o.x, z: o.z, yaw: o.yaw, y: o.y, p: o.p0, r: o.r0 }; s.len = TYPES[s.type]; s.v = s.off = 0; /* no driver in it: main.js looks for a link */ s.bad = 1; s.badT = 99; GONE.push(s); if (Sim.onGone) Sim.onGone(s); }
      }
      s.vx = o.vx; s.vz = o.vz; s.roll = o.br + o.r; s.pitch = o.bp + o.p; if (o.t > 1 && !o.vx && !o.vz && abs(o.r) + abs(o.p) < 4e-4 && abs(o.rv) + abs(o.pv) < 3e-3) still(o); else if (Sim.onRock) Sim.onRock(s); }
  }

  // ---------- coming and going. Now and then somebody walks up to a parked car near the player, the lamps blink, they go round it through the gap in the row, wait until the street is free, get in, start, signal
  // and pull out into a gap in the traffic; the place stays empty. And the other way round: a car stops beside a free place, backs in, the driver gets out when nobody comes, locks and walks off.
  // The way between place and lane is the same for both: two bends of radius R, one after the other, perhaps a little back first (rv). It is tried against kerbs, posts and the row before anybody is chosen.
  // One at a time (GO). AWAY: places whose own car is not there. A parked car is an object of main.js (box.who); while it is away it stands a thousand kilometres off
  const GO = { kind: '', n: 0, next: 14, t: 0, s: null, c: null, q: null, k: null, at: 0, off: 0, y0: 0, R: 0, rv: 0, i: 0, l: 0, wp: [], w: 0, step: 0, ask: 0, last: 'in', x: 0, z: 0, thin: 2 }, AWAY = [], FOOT = { on: false, x: 0, z: 0 }, wp_ = [0, 0, 0];
  Sim.going = { GO, AWAY, FOOT, way: g => [kerbLane(g.s.x, g.s.z, g.s.yaw, g), footway(g.s, g), (g.i = 0, () => { for (;;) { const v = tryWay(g, halfW(g.s.type)); if (v >= 0) return v; } })()], out: 0, in: 0, given: {}, every: 1 }; // every: how long the pauses are, for tests
  const RADII = [8, 6.6, 5.6, 4.9], BACK = [0, .35, .7, 1.05], PLAIN = t => !AUTO[t] && HUES[t] && TYPES[t] > 3 && TYPES[t] < 6.1, EASY = 2.3, swing = (D, R) => Math.acos(clamp(1 - D / ((1 + EASY) * R), -1, 1)); // the bend at the lane's side is wider, or the nose would swing into the lane beyond
  // the way: u metres of rolling from the place towards the lane; a bend, straight on across a bicycle lane if there is one between, and a bend back. o: along the lane, metres to its right, heading against it
  const STEEP = .72, bends = g => min(STEEP, swing(g.off, g.R)), across_ = g => { const t = bends(g); return max(0, (g.off - (1 + EASY) * g.R * (1 - cos(t))) / sin(t)); };
  function way(g, u, o) {
    const D = g.off, R = g.R, Q = EASY * R, th = bends(g), M = across_(g), A = R * th, U = A + M + Q * th, b = g.l * .6; let lon, lat, h; if (u <= 0) { lon = u; lat = D; h = 0; } else if (u < A) { h = u / R; lon = R * sin(h); lat = D - R * (1 - cos(h)); } else if (u < A + M) { h = th; lon = R * sin(h) + (u - A) * cos(h); lat = D - R * (1 - cos(h)) - (u - A) * sin(h); } else { const X = (R + Q) * sin(th) + M * cos(th); if (u >= U) { lon = X + u - U; lat = 0; h = 0; } else { h = (U - u) / Q; lon = X - Q * sin(h); lat = Q * (1 - cos(h)); } }
    o[0] = g.at + lon + b * (cos(h) - 1) + (g.ds ? g.ds * clamp(u / U, 0, 1) : 0); o[1] = lat - b * sin(h); o[2] = -h + g.y0 * (1 - clamp(u / U, 0, 1)); return o; }
  const rolls = g => (1 + EASY) * g.R * bends(g) + across_(g), spotAt_ = (g, u, o) => { way(g, u, wp_); g.k.at(clamp(wp_[0], 0, g.k.len), o); o[0] += cos(o[2]) * wp_[1]; o[1] -= sin(o[2]) * wp_[1]; o[2] -= wp_[2]; return o; };
  function kerbLane(x, z, yaw, g) { // the lane beside a place at the kerb: into g. It must leave room to pull out
    g.k = null; let b = 6.8; for (const k of Sim.links) { if (k.rail || k.bike || k.bus || !k.box || x < k.box[0] || x > k.box[1] || z < k.box[2] || z > k.box[3]) continue; const [q, a] = k.L.near(x, z, k.a, k.b, b); if (q >= b || q < 1.75) continue; k.L.at(a, ta); if (cos(ta[2] - yaw) < .985) continue; const o = (x - ta[0]) * cos(ta[2]) - (z - ta[1]) * sin(ta[2]); if (o < 1.75) continue; b = q; g.k = k; g.at = a - k.a; g.off = o; g.y0 = wrap(ta[2] - yaw); }
    return !!g.k && g.at > 9 && g.at + 20 < g.k.len;
  }
  function sweep(g, w, box) { // is the whole way free of kerbs, posts and the row?
    const U = rolls(g), hold = box.l; box.l = -9; TRUE_ = true; let ok = true; for (let u = -g.rv; ok && u < U + 1; u += .45) { spotAt_(g, u, spot); if (g.at + 1 > g.k.len || !free(spot[0], spot[1], spot[2], g.l / 2 + .03, w + (u > .3 ? .05 : 0))) ok = u < 1 && STOP === 1; if (ok) for (const B of close(cell(spot[0], spot[1]))) if (B !== box && B.l > 0 && B.who && meets(spot[0], spot[1], spot[2], g.l / 2 + .04, w + .06, B.who, TYPES[B.who.type] / 2, halfW(B.who.type))) { ok = false; break; } } TRUE_ = false; box.l = hold; return ok; // where it stands now it may touch the kerb
  }
  const plain = s => s && !s.gone && !s.away && !s.slip && !s.dmg && !s.alarm && !s.sig && !s.sat && !s.fix && PLAIN(s.type) && s.box && s.box.l > 0 && !ROCK.some(o => o.s === s);
  function oneOf(P, r0, r1, fit) { // some parked car between r0 and r1 metres from the player
    const n = Math.ceil(r1 / 12), a = floor(P.x / 12), b = floor(P.z / 12); let m = null, best = 0; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const l = stood.get((a + i) * 1000 + b + j); if (l) for (const B of l) { const s = B.who; if (!plain(s)) continue; const d = hypot(s.x - P.x, s.z - P.z); if (d < r0 || d > r1) continue; const v = toss(); if (v > best && fit(s, d)) { best = v; m = s; } } } return m;
  }
  const lift = s => { s.place = { x: s.x, z: s.z, yaw: s.yaw, y: s.y, pitch: s.pitch, roll: s.roll, type: s.type, col: s.col }; s.away = 1; s.x = s.z = 1e6; s.box.l = -9; AWAY.push(s); if (Sim.onGone) Sim.onGone(s); if (Sim.onParked) Sim.onParked(s); };
  const drop_ = s => { const i = AWAY.indexOf(s); if (i >= 0) AWAY.splice(i, 1); s.away = 0; s.sig = 0; s.no = s.fit = undefined; s.box.l = TYPES[s.type] / 2 + .5; s.box.w = halfW(s.type) + .03; seat(s); if (Sim.onGone) Sim.onGone(s); if (Sim.onParked) Sim.onParked(s); };
  // Some three dozen places more than parking() leaves free are empty from the start, all over the map (in truth it is more: data/out_real_truth.md). The number is kept where nobody looks
  const FREE = 36; let first_ = false;
  const LEFT = []; function thinOut(P) {
    for (let i = LEFT.length - 1; i >= 0; i--) if (LEFT[i] !== GO.s && unseen(LEFT[i].x, LEFT[i].z, P)) { LEFT[i].sat = 0; LEFT.splice(i, 1); }
    for (let i = LEAVE.length - 1; i >= 0; i--) { const s = LEAVE[i]; if (s.away || s === COP.s || !unseen(s.x, s.z, P)) continue; LEAVE.splice(i, 1); lift(s); s.beam = s.sat = 0; s.place.type = 'sedan'; }
    if (!first_) { const L = []; for (const l of stood.values()) for (const B of l) if (plain(B.who) && !L.includes(B.who)) L.push(B.who); if (!L.length) return; first_ = true; envelopes(L); let n = 0; for (let i = 0; i < L.length && n < FREE; i++) { const s = L[floor(toss() * L.length)]; if (!s.away && hypot(s.x - P.x, s.z - P.z) > 12 && apart_(s) && kerbLane(s.x, s.z, s.yaw, TRY)) { lift(s); n++; } } return; }
    if (AWAY.length > FREE + 4) for (const s of AWAY) { const p = s.place; if (s !== GO.s && s !== COP.s && unseen(p.x, p.z, P) && hypot(p.x - P.x, p.z - P.z) > 80 && !inUse(s, p)) { Object.assign(s, p); s.place = null; s.wearT = undefined; drop_(s); return; } }
    if (AWAY.length < FREE) { const s = oneOf(P, 78, 170, s => unseen(s.x, s.z, P) && apart_(s) && kerbLane(s.x, s.z, s.yaw, TRY)); if (s) lift(s); }
  }
  const apart_ = s => { for (const o of AWAY) if (hypot(o.place.x - s.x, o.place.z - s.z) < 13) return false; return true; };
  const TRY = { k: null, at: 0, off: 0, y0: 0, R: 8, rv: 0, l: 4.6 };
  const clearTrue = (x, z, r) => { TRUE_ = true; let ok = !byCar(x, z, r); TRUE_ = false; if (ok) { px_ = x; pz_ = z; pr_ = r; POSTS = false; if (City.nearPosts) things(x, z, post_); ok = !POSTS; } return ok; };
  function footway(s, g) { // from the pavement through the gap before or behind the car to the driver's door, on the street side: four points, or none
    const f = -sin(s.yaw), h = -cos(s.yaw), l = TYPES[s.type] / 2, w = halfW(s.type), X = (a, b) => s.x + f * a - h * b, Z = (a, b) => s.z + h * a + f * b; let K = 0; for (let u = w - .1; u < w + 2; u += .1) if (kerbed(X(0, u), Z(0, u))) { K = u; break; } if (!K) return false;
    for (const end of toss() < .5 ? [1, -1] : [-1, 1]) for (const e of [.42, .55, .7]) { const a = end * (l + e); let ok = true; for (let b = K + .3; ok && b > -w - .7; b -= .24) ok = clearTrue(X(a, b), Z(a, b), .27); if (!ok) continue; for (const o of [.65, 1, 1.4]) if (open(X(a, K + o), Z(a, K + o))) { g.wp = [[X(a, K + o), Z(a, K + o)], [X(a, -w + .1), Z(a, -w + .1)], [X(a, -w - .44), Z(a, -w - .44)], [X(.12, -w - .44), Z(.12, -w - .44)]]; return true; } } return false;
  }
  // does nobody come by at this spot in the street within T seconds?
  function quiet(x, z, T) {
    for (const c of Sim.cars) { if (!c.link || abs(c.x - x) > 90 || abs(c.z - z) > 90) continue; const v = c.v > .4 ? max(c.v, c.bike ? 4 : 7) : 0, L = c.len / 2 + v * .2 + .4, W = halfW(c.type) + .55; if (hypot(c.x - x, c.z - z) > v * T + L + 2) continue; for (let t = 0; t <= (v ? T : 0); t += .4) { along(c, c.s + v * t, tb); if (c.off) { tb[0] += cos(tb[2]) * c.off; tb[1] -= sin(tb[2]) * c.off; } if (inBox(x, z, tb[0], tb[1], -sin(tb[2]), -cos(tb[2]), L, W)) return false; } }
    for (let t = 0; t <= T; t += .25) { const i = min(NT - 1, floor(t / TS)), o = t - i * TS, X = YX[i] + you.vx * o, Z = YZ[i] + you.vz * o; if (inBox(x, z, X, Z, YA[i], YB[i], 2.28 + .9, 1.6)) return false; } return true;
  }
  const footIn = (x, z, yaw, l, w, me_) => { const a = -sin(yaw), b = -cos(yaw); for (const q of Sim.peds) if (q.on && q !== me_ && abs(q.x - x) < 6 && abs(q.z - z) < 6 && inBox(q.x, q.z, x, z, a, b, l + .5, w + .42)) return true; return false; };
  function gapFree(g, w) { // may it pull out now? Its whole way in thought against everybody, now and a good second later
    const U = rolls(g), T = 1 + U / 1.9 + 2.4, l = g.l / 2; for (let t = 0; t <= T; t += .4) { const u = -g.rv + max(0, min(t - .4, 1.4) ** 2 * .7 + max(0, t - 1.8) * 2.1), p = spotAt_(g, min(u, g.k.len - g.at - 1), spot), x = p[0], z = p[1], y = p[2]; if (footIn(x, z, y, l, w, null)) return false;
      const i = min(NT - 1, floor(t / TS)), o = t - i * TS; for (const e of [0, 1.4]) { far_.x = YX[i] + you.vx * (o + e); far_.z = YZ[i] + you.vz * (o + e); far_.yaw = you.v > .5 ? you.h : you.yaw; if (meets(x, z, y, l + .8, w + .4, far_, 2.28, .95)) return false; }
      for (const c of Sim.cars) { if (!c.link || abs(c.x - x) > 75 || abs(c.z - z) > 75) continue; const v = c.v < .2 ? 0 : max(c.v, c.bike ? 5 : 8), waits_ = !v && c.dwell <= 0 && !c.bad && (c.link === g.k ? c.s < g.at : c.go || !c.link.L || c.mv && Sim.light(c.mv.j.s, c.mv.ax) === 'g'); for (const e of [0, 1.3]) { const n = t + e; along(c, c.s + (waits_ ? min(10 * n, .9 * n * n) : v * n), tb); /* who stands may be off at any moment */ far_.x = tb[0]; far_.z = tb[1]; far_.yaw = tb[2]; if (meets(x, z, y, l + .5, w + .3, far_, c.len / 2, halfW(c.type))) return false; } } } return true;
  }
  const grab = q => { quit(q); part(q); leaveScene(q); q.on = true; q.held = true; q.leave = false; q.mode = 'home'; q.cab = null; q.clip = null; q.talk = 0; q.idle = 0; q.jam = 0; q.stuck = 0; q.lost = 0; q.seg = null; q.phone = false; q.thru = false; };
  const letGo = q => { if (!q) return; q.thru = false; q.home = null; q.held = false; if (q.on) join(q); };
  function heads(q, p, face) { q.home = q.home || [0, 0, 0]; q.home[0] = p[0]; q.home[1] = p[1]; q.home[2] = face === undefined ? atan2(q.x - p[0], q.z - p[1]) : face; return hypot(q.x - p[0], q.z - p[1]) < .3; }
  const winks = (s, two) => { s.alarm = 1; s.since = Sim.t; s.sig = 3; GO.wink = two ? 1.35 : .45; GO.ws = s; };
  function endGo(why) { const g = GO, s = g.s, was = g.kind; Sim.going.given[why] = (Sim.going.given[why] || 0) + 1; if (g.q) { letGo(g.q); g.q = null; } if (g.c && g.c.pk) { g.c.pk = null; if (g.c.off) { g.c.live = 1; g.c.want = 0; } } if (s && s.sat && !s.away) LEFT.push(s); /* knocked while he sat in it: he stays where he is, and is gone when nobody looks */ if (s && !s.away) { s.run = 0; if (!(g.wink > 0 && g.ws === s)) s.sig = 0; } g.kind = ''; g.cop = false; g.s = g.c = null; FOOT.on = false; if (why === 'tight' && was === 'in' && s) s.no = g.l; g.next = (why === 'out' || why === 'in' ? 12 + 26 * toss() : .5 + .6 * toss()) * Sim.going.every; }
  function going(dt, P) {
    const g = GO; g.t += dt; if (g.wink > 0 && (g.wink -= dt) <= 0) { g.ws.alarm = 0; g.ws.sig = 0; } if ((g.thin -= dt) < 0) { g.thin = 2.5; thinOut(P); } survey(dt, P); if (!g.kind) { if ((g.next -= dt) < 0) choose(P); return; }
    const s = g.s; if (g.kind === 'out') leaves(g, s, dt, P); else comes(g, s, dt, P);
  }
  function choose(P) {
    const g = GO; g.next = .5; g.t = 0; g.i = 0; g.step = 0; g.w = 0; g.q = g.c = null; g.n++; if (you.v > 14) return;
    if (g.last === 'out' || g.n > 12) { /* somebody who could park just now is rare: taken first */ for (const s of AWAY) { const p = s.place, d = hypot(p.x - P.x, p.z - P.z); if (d < 13 || d > 80 || !shown(p.x, p.z, P)) continue; if (!kerbLane(p.x, p.z, p.yaw, g)) continue; for (const c of Sim.cars) { if (!c.link || c.bike) continue; const b = c.link === g.k ? g.at - c.s : c.link.to === g.k ? c.link.len - c.s + g.at : c.go && c.mv && c.mv.to === g.k ? c.link.len - c.s + c.mv.len + g.at : 0; if (b < 26 || b > 125 || c.v < 3 || !PLAIN(c.type) || c.live || c.lc || c.pick || c.pk || c.bad || c.go && c.link === g.k || c.dmg || c.born < 1) continue; if (TYPES[c.type] > TYPES[p.type] + .25 || s.no <= TYPES[c.type]) continue; g.kind = 'in'; g.s = s; g.c = c; g.l = c.len; g.off += halfW(p.type) - halfW(c.type); g.n = 0; return; } } if (g.last === 'out' && g.n < 14) return; }
    const s = oneOf(P, 14, 72, s => !!s.fit && s.fit > 0 && shown(s.x, s.z, P) && (nigh(s) || doorBy(s.x, s.z, P))); if (!s || !kerbLane(s.x, s.z, s.yaw, g)) return; g.kind = 'out'; g.s = s; g.l = TYPES[s.type]; g.x = s.x; g.z = s.z; g.ask = 0; g.n = 0; if (!footway(s, g)) { s.fit = undefined; endGo('no way in'); }
  }
  // or somebody comes out of a house: a door from which the way is free, and which nobody sees too well
  const doorBy = (x, z, P, a) => { for (const o of DOORS) { const e = hypot(o.x - x, o.z - z); if (e > 26 || e < 2 || hypot(o.x - P.x, o.z - P.z) < 38 && shown(o.x, o.z, P)) continue; if (!a || clearWay(o.x, o.z, a)) return o; } return null; };
  const clearWay = (x0, z0, a) => { const e = hypot(x0 - a[0], z0 - a[1]); for (let u = .5; u < e; u += .4) { const x = x0 + (a[0] - x0) * u / e, z = z0 + (a[1] - z0) * u / e; if (!kerbed(x, z) || !City.open(x, z) || !clearOf(x, z, .2)) return false; } return true; };
  const nigh = s => { for (const q of Sim.peds) if (stroller(q) && abs(q.x - s.x) < 20 && abs(q.z - s.z) < 20) return true; return false; };
  // Which of the cars near by could leave at all? Looked at one after the other, a little in each picture, and remembered: fit, 1 or -1
  const LOOK = { L: [], t: 0, beat: false, s: null, g: { k: null, at: 0, off: 0, y0: 0, R: 8, rv: 0, i: 0, l: 4.6, s: null, wp: [] } };
  function survey(dt, P) {
    const K = LOOK, g = K.g; if (K.beat = !K.beat) return; /* there is time: every second picture */ if ((K.t -= dt * 2) < 0) { K.t = 3; K.L.length = 0; const a = floor(P.x / 12), b = floor(P.z / 12); for (let i = -7; i < 8; i++) for (let j = -7; j < 8; j++) { const l = stood.get((a + i) * 1000 + b + j); if (l) for (const B of l) if (B.who && !B.who.fit && plain(B.who) && !K.L.includes(B.who)) K.L.push(B.who); } }
    if (!K.s) { const s = K.L.pop(); if (!s || !plain(s)) return; if (!kerbLane(s.x, s.z, s.yaw, g) || !footway(s, g)) { s.fit = -1; return; } K.s = g.s = s; g.i = 0; g.l = TYPES[s.type]; return; }
    const s = K.s; if (!plain(s)) { K.s = null; return; } const v = tryWay(g, halfW(s.type)); if (v >= 0) { s.fit = v || -1; K.s = null; }
  }
  const tryWay = (g, w) => { const i = g.i++; g.ds = 0; g.sure = false; if (i > 15) return 0; g.R = RADII[i & 3] * (g.l < 3.2 ? .62 : 1); /* the patrol car turns on the spot, nearly */ g.rv = BACK[i >> 2]; return sweep(g, w, g.s.box) ? 1 : -1; }; // one of sixteen ways for each picture
  const stroller = q => q.on && !q.held && q.mode === 'loop' && !q.mate && !q.lead && !q.pram && !(q.fear > 0) && !q.act && !q.sign && q.who % 18 !== 7 && q.who % 18 !== 6 && !hound(q);
  function strolls(a) { // somebody who comes by, with a free way to the spot
    let b = 26, m = null; for (const q of Sim.peds) { if (!stroller(q)) continue; const e = hypot(q.x - a[0], q.z - a[1]); if (e > b || e < 2 || !clearWay(q.x, q.z, a)) continue; b = e; m = q; } return m;
  }
  function leaves(g, s, dt, P) {
    const w = halfW(s.type), q = g.q; if (g.step < 7 && (s.gone || s.dmg || ROCK.some(o => o.s === s) || s.away)) { endGo('knocked'); return; } if (g.step < 5 && hypot(g.x - P.x, g.z - P.z) > 105) { endGo('far'); return; }
    if (g.step === 0) { const v = tryWay(g, w); if (v === 0) endGo('tight'); else if (v > 0) g.step = 1; return; }
    if (g.step === 1) { if ((g.ask -= dt) > 0) return; g.ask = .4; let o = strolls(g.wp[0]); if (!o && g.t > 2.5) { const D = doorBy(s.x, s.z, P, g.wp[0]), n = D && !Sim.peds.some(p => p.on && hypot(p.x - D.x, p.z - D.z) < 1.2) && Sim.peds.find(q => spare(q) && q.who % 18 !== 6 && !twin(q, D.x, D.z)); if (n) { o = n; o.x = D.x; o.z = D.z; o.yaw = D.yaw; o.v = 0; o.act = 0; o.st = 'idle'; } } if (!o) { if (g.t > 8) endGo('nobody'); return; } g.q = o; grab(o); g.step = 2; g.w = 0; g.t = 0; return; }
    if (q && (!q.on || g.t > 60)) { endGo('lost'); return; }
    if (g.step === 2) { if (heads(q, g.wp[0]) && !q.act) { g.step = 3; g.w = .2 + toss() * .5; } else if (!g.w && hypot(q.x - s.x, q.z - s.z) < 9) { g.w = 1; winks(s, true); } return; }
    if (g.step === 3) { heads(q, g.wp[0]); if ((g.w -= dt) > 0) return; q.thru = true; if (heads(q, g.wp[1]) && !q.act) { g.step = 4; g.w = .2; } return; } // between the cars, up to the edge of the lane
    if (g.step === 4) { heads(q, g.wp[1], s.yaw + PI / 2); watch(q, .3); q.follow = false; q.gx = s.x + sin(s.yaw) * 14; q.gz = s.z + cos(s.yaw) * 14; if ((g.w -= dt) > 0) return; g.w = .25; if (quiet(g.wp[2][0], g.wp[2][1], 6.5) && quiet(g.wp[3][0], g.wp[3][1], 6.5)) { g.step = 5; g.i = 2; g.w = 0; FOOT.on = true; } return; }
    if (g.step === 5) { FOOT.x = q.x; FOOT.z = q.z; if (g.i < 4) { if (heads(q, g.wp[g.i], g.i === 3 ? s.yaw - PI / 2 : undefined) && !q.act) g.i++; return; } if ((g.w += dt) < .7) { heads(q, g.wp[3], s.yaw - PI / 2); q.clip = null; return; } q.on = false; q.leave = true; q.thru = false; q.home = null; g.q = null; s.sat = 1; FOOT.on = false; g.step = 6; g.w = 2 + toss() * 2.5; g.t = 0; g.ask = .3; return; }
    if (g.step === 6) { if ((g.w -= dt) > 0) { if (g.w < 1.2) s.run = 1; return; } s.run = 1; s.sig = 2; const to = -Math.atan(g.l * .6 / g.R) * 14 * (g.rv ? .1 : 1); s.steer = (s.steer || 0) + clamp(-to - (s.steer || 0), -9 * dt, 9 * dt); if (g.w > -1.7 || (g.ask -= dt) > 0) return; g.ask = .3; if (g.t > 100) { s.sig = 0; s.run = 0; endGo('no gap'); return; } if (quiet(s.x, s.z, 0) && gapFree(g, w)) { const c = takeCar(P); if (c) pullOut(g, s, c); } return; }
    if (g.c.pk !== g) { g.kind = ''; endGo('broke off'); }
  }
  function takeCar(P) { let b = null, far = 0; for (const q of Sim.cars) { if (q.bike || q.type === 'lrv' || q.type === 'bus' || q.link && q.pick || q.pk || q.bad) continue; const r = q.link ? hypot(q.x - P.x, q.z - P.z) : 1e4; if (r > far && r > 70 && (!q.link || unseen(q.x, q.z, P) && q.link.L && !(q.mv && q.mv.j.act.some(o => o.c === q)))) { far = r; b = q; } } return b; }
  const LOOKS = ['wear', 'wearT', 'wearN', 'tint', 'lod', 'lf', 'lo', 'fr', 'spin', 'steer', 'blinkSide', 'blinkAt', 'blinkHz'];
  const same = (to, from) => { // the same car at the kerb or in traffic: its signal keeps flashing through the transfer
    for (const k of LOOKS) to[k] = from[k];
    to.blinkTrip = from.blinkHz ? to.n || 0 : -1;
  };
  function pullOut(g, s, c) { // the parked one becomes one of the traffic
    leave(c); calm(c); Object.assign(c, { type: s.type, col: s.col, len: TYPES[s.type], link: g.k, L: g.k.L, s: g.at, v: 0, a: 0, n: (c.n || 0) + 1, stn: null, dwell: 0, wait: 0, pick: null, lc: null, think: 6, sig: 2, door: 0, hold: 0, shy: 7, rest: 9, born: 1, thin: 1, trail: [null, null], pax: 0, live: 1, off: g.off, yo: g.y0, want: 0, pk: g, y: s.y, rkr: 0, rkp: 0, rkR: 0, rkP: 0, v0: 0, br: .3 }); nature(c); errand(c); same(c, s); let i = 0; while (i < g.k.cars.length && g.k.cars[i].s > c.s) i++; g.k.cars.splice(i, 0, c); route(c); g.c = c; g.u = 0; g.v = 0; g.back = g.rv > 0; g.step = 7; g.w = 0; s.sat = s.run = s.sig = 0; lift(s); s.steer = undefined; Sim.going.out++; pose(c);
  }
  // rolls along the way, forward or back, and stands still as long as somebody is in it. Called instead of everything else a vehicle does
  function rollOn(c, k, dt, P) {
    const g = c.pk, U = rolls(g), w = halfW(c.type), l = c.len / 2, out = g.kind === 'out', dir = out ? g.back ? -1 : 1 : g.back ? -1 : 1, goal = out ? g.back ? -g.rv : U : g.back ? -g.rv : 0, left = (goal - g.u) * dir; g.ask = (g.ask || 0) - dt;
    if (g.ask <= 0) { g.ask = .08; g.stop = false; const d1 = min(left, .45), d2 = min(left, .5 + g.v * .7); for (let step = 0; step < 2 && !g.stop; step++) { if (step && d2 <= d1 + .05) break; const p = spotAt_(g, g.u + dir * (step ? d2 : d1), spot), X = p[0], Z = p[1], Y = p[2]; if (footIn(X, Z, Y, l + .15, w, null) || meets(X, Z, Y, l + .5, w + .18, you, 2.28, .95)) { g.stop = true; break; } for (const q of Sim.cars) { if (q === c || !q.link || abs(q.x - X) > 24 || abs(q.z - Z) > 24) continue; if (meets(X, Z, Y, l + .4, w + .08, q, q.len / 2, halfW(q.type)) && (X - c.x) * (q.x - c.x) + (Z - c.z) * (q.z - c.z) > 0) { g.stop = true; break; } if (q.bike && q.v > .5) { /* a rider is looked for along his own lane, which may bend */ if (!meets(c.x, c.z, c.yaw, l, w, q, q.len / 2 + q.v, halfW(q.type))) for (let t = .4; t < 2.5; t += .4) { along(q, q.s + q.v * t, tb); far_.x = tb[0]; far_.z = tb[1]; far_.yaw = tb[2]; if (meets(X, Z, Y, l + .4, w + .12, far_, q.len / 2 + q.v * .2, halfW(q.type))) { g.stop = true; break; } } if (g.stop) break; continue; } const e = q.v > 1 ? q.v * (q.bike ? 1 : .7) : 0; /* where it is and where it will be in a moment: whoever is not in its way yet does not get into it now */ if (e) { far_.x = q.x - sin(q.yaw) * e; far_.z = q.z - cos(q.yaw) * e; far_.yaw = q.yaw; if (meets(X, Z, Y, l + .4, w + .08, far_, q.len / 2 + e, halfW(q.type)) && !meets(c.x, c.z, c.yaw, l, w, far_, q.len / 2 + e, halfW(q.type))) { g.stop = true; break; } } } } }
    const most = g.stop ? 0 : min(out && !g.back ? 2.9 : 1.25, Math.sqrt(2 * 1.1 * max(0, left)) + (out && !g.back ? 2 : .12)); g.v += clamp(most - g.v, -7 * dt, 1.3 * dt); g.v = max(0, g.v); g.u += dir * min(g.v * dt, max(0, left)); c.v = dir * g.v; c.a = 0; g.w = g.stop ? g.w + dt : 0; way(g, g.u, wp_); c.s = wp_[0]; c.off = wp_[1]; c.yo = wp_[2]; c.want = 0; c.live = 1; c.sig = out ? 2 : 1;
    const th = Math.atan(g.l * .6 / g.R) * 14, A = g.R * bends(g), B = U - EASY * A, to = g.u < 0 || g.u > U ? 0 : g.u < A ? th : g.u > B ? -th / EASY : 0, near_u = min(abs(g.u - A), abs(g.u - B)) + .3; c.steer += clamp(to * min(1, near_u / .7) - c.steer, -13 * dt, 13 * dt); c.srv = c.sr = 0; pose(c); c.vx = -sin(c.yaw) * c.v; c.vz = -cos(c.yaw) * c.v; if (g.w > 14) { endGo('blocked'); return; } if (left > .02) return;
    if (out) { if (g.back) { g.back = false; g.v = 0; return; } c.pk = null; c.v = g.v; c.off = c.yo = 0; c.think = 5; g.c = null; g.last = 'out'; g.kind = ''; g.s = null; endGo('out'); return; }
    if (g.back && g.rv > 0) { g.back = false; g.v = 0; return; } settled(g, c);
  }
  // a car that means to park: slows, signals, stops beyond the place, and backs in
  function comes(g, s, dt, P) {
    const c = g.c; if (g.step < 4) { const here = c.link === g.k; if (!c.link || !here && c.link.to !== g.k && !(c.go && c.mv && c.mv.to === g.k) || c.bad || c.dmg || c.pass || here && c.go) { endGo('went on'); return; }
      if (g.step === 0) { const v = tryWay(g, halfW(c.type)); if (v === 0) { endGo('tight'); return; } if (v > 0) { const U = rolls(g); way(g, U, wp_); g.end = wp_[0]; if (g.end + c.len / 2 + 4 > g.k.len || here && g.end - c.s < c.v * c.v / 3.2 + 4) { endGo('too late'); return; } g.step = 1; c.pk = g; g.on = false; g.t = 0; g.w = 0; } return; }
      if (g.t > 55 && !g.on) { endGo('too long'); return; } if (g.step === 1 && here && c.v < .12 && abs(g.end - c.s) < 1.3) { g.w += dt; const U = rolls(g); if (g.w < .7) return; if (!g.sure) { g.sure = true; g.ds = c.s - g.end; if (!sweep(g, halfW(c.type), s.box)) { endGo('askew'); return; } } /* it never stops exactly where it should: the way from here */ for (let u = U; u > -.1; u -= 1) { spotAt_(g, u, spot); if (footIn(spot[0], spot[1], spot[2], c.len / 2, halfW(c.type), null) || meets(spot[0], spot[1], spot[2], c.len / 2 + .4, halfW(c.type) + .2, you, 2.28, .95) || Sim.cars.some(q => q !== c && q.link && abs(q.x - spot[0]) + abs(q.z - spot[1]) < 30 && meets(spot[0], spot[1], spot[2], c.len / 2 + .4, halfW(c.type) + .1, q, q.len / 2 + (q.bike ? q.v * 3 : 0), halfW(q.type)))) { if (g.w > 11) endGo('taken'); return; } } g.step = 2; g.on = true; g.back = true; g.u = U; g.v = 0; g.ask = 0; g.w = 0; } return; }
    const q = g.q; if (s.gone || s.dmg) { s.sat = 0; endGo('knocked'); return; } if (g.step === 4) { if (g.t < 3 + 2 * g.R / 8) return; g.t = 0; if (!footway(s, g)) { g.i = 99; } g.step = 5; g.ask = 0; return; }
    if (g.step === 5) { if (g.i === 99 || g.t > 60) { g.last = 'in'; endGo('in'); return; } if ((g.ask -= dt) > 0) return; g.ask = .3; if (!quiet(g.wp[3][0], g.wp[3][1], 7.5) || !quiet(g.wp[2][0], g.wp[2][1], 7.5) || footIn(g.wp[3][0], g.wp[3][1], 0, 0, 0, null)) return; const o = Sim.peds.find(q => spare(q) && q.who % 18 !== 6 && !twin(q, s.x, s.z)); if (!o) return; o.x = g.wp[3][0]; o.z = g.wp[3][1]; o.v = 0; o.yaw = s.yaw - PI / 2 + PI; o.act = 0; o.st = 'idle'; grab(o); o.home = [o.x, o.z, o.yaw]; o.thru = true; g.q = o; s.sat = s.run = 0; FOOT.on = true; g.step = 6; g.i = 3; g.w = .7; g.t = 0; return; }
    if (g.step === 6) { if (!q.on || g.t > 45) { g.last = 'in'; endGo('in'); return; } if (g.i > 0) { FOOT.x = q.x; FOOT.z = q.z; } if ((g.w -= dt) > 0) return; if (heads(q, g.wp[g.i]) && !q.act) { if (g.i === 1) FOOT.on = false; if (g.i-- === 0) { winks(s, false); g.last = 'in'; endGo('in'); } } }
  }
  function settled(g, c) { // one of the traffic becomes a parked one
    const s = g.s; c.pk = null; Object.assign(s, { type: c.type, col: c.col, x: c.x, z: c.z, yaw: c.yaw, y: c.y, pitch: c.pitch, roll: c.roll, rough: s.rough, vx: 0, vz: 0, sat: 1, run: 1, slip: 0 }); same(s, c); drop_(s); if (g.cop) { g.c = null; g.s = null; g.kind = ''; g.cop = false; g.next = 6; hide(c); return; } g.c = null; g.step = 4; g.t = 0; hide(c); Sim.going.in++;
  }
  const slows = (c, k, vmax) => { const g = c.pk, d = g.end - c.s; if (c.link !== g.k) return vmax; if (d < 50) c.sig = 1; take(max(.3, d + 2.15), 0); return min(vmax, .35 + Math.sqrt(2.6 * max(0, d))); }; // on the way to its place
  function person_(c, half) { // somebody stands in the street by a car's door: whoever would come by waits
    const w = halfW(c.type) + .5, look = min(34, c.v * c.v / 4 + 9); if (hypot(FOOT.x - c.x, FOOT.z - c.z) > look + half + 3) return; for (let s = half + .3; s < half + look; s += 1.1) { along(c, c.s + s, tmp); if (inBox(FOOT.x, FOOT.z, tmp[0], tmp[1], -sin(tmp[2]), -cos(tmp[2]), .7, w)) { take(s - half - .4, 0); return; } }
  }

  // ---------- parking control. One officer in a small three-wheeled car, both made up, on the blocks and at the hour where the city's own sums say that tickets are written (beats.js, data/out_tickets.md).
  // The car stands in a free place of the row, its amber lamps go; the officer walks along the pavement from one parked car to the next, looks at the meter and at the windscreen, writes, and now and then
  // puts an envelope under the wiper. Then back into the car, out into the traffic, slowly on, and into the next free place. If the player's car stands where it should not and is still there when
  // the officer comes to it, it gets one too; whoever drives off in time gets none. COP: step 0 none, 1 on foot, 2 back at the car, 3 the car is getting ready, 4 it pulls out, 5 on the road, 6 it parks, 7 getting out
  const COP = { step: 0, s: null, c: null, q: null, home: null, next: 9, t: 0, w: 0, i: 0, do: 0, L: [], way: [], stops: 0, ask: 0, told: false, tx: 0, tz: 0, g: { k: null, at: 0, off: 0, y0: 0, R: 0, rv: 0, i: 0, l: 2.98, s: null } };
  Sim.cop = COP; Sim.cops = { rounds: 0, looked: 0, wrote: 0, drove: 0, parked: 0, yours: 0, left: 0, often: 1, ends: {} };
  const BEATS = typeof Beats === 'undefined' ? null : Beats;
  const beatAt = (x, z) => { let b = 15, m = null; if (BEATS) for (const l of BEATS.L) { const q = near2(x, z, l[1], l[2], l[3], l[4]); if (q < b) { b = q; m = l; } } return m; }, noon = l => l ? (l[5][12] + l[5][13]) / 2 / BEATS.days : 0; // tickets in an hour at that time of a working day
  // the envelopes that lie there already: as many as were written since nine on such a day, car by car over the whole map
  function envelopes(L) { if (!BEATS) return; const by = new Map(); for (const s of L) { if (!s.box || s.away) continue; const b = beatAt(s.x, s.z); if (b) (by.get(b) || by.set(b, []).get(b)).push(s); } for (const [b, C] of by) { const n = b[5]; let k = (n[9] + n[10] + n[11] + n[12] + n[13] / 3) / BEATS.days; for (k = floor(k + toss()); k > 0; k--) C[floor(toss() * C.length)].slip = 1; } }
  const edge = (s, w, X, Z) => { for (let u = w - .1; u < w + 2.2; u += .1) if (kerbed(X(0, u), Z(0, u))) return u; return 0; }; // how far to the right of its middle the kerb begins
  // the cars of the row that can be reached along the pavement, nearest first. For each: where one stands beside its windscreen, and the line that leads there
  function roundOf(x0, z0, yaw, from, most) {
    const L = [], f = -sin(yaw), h = -cos(yaw); for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) for (const B of stood.get((floor(x0 / 12) + i) * 1000 + floor(z0 / 12) + j) || []) { const s = B.who; if (!s || s.away || s.gone || s.dmg || s.sat || s.slip || !PLAIN(s.type) || L.some(o => o.s === s)) continue; const dx = s.x - x0, dz = s.z - z0, a = dx * f + dz * h, b = -dx * h + dz * f; if (abs(a) < 3 || abs(a) > 30 || abs(b) > 1.4 || cos(s.yaw - yaw) < .97) continue; L.push({ s, a }); }
    const dir = L.filter(o => o.a > 0).length >= L.length / 2 ? 1 : -1; const T = L.filter(o => o.a * dir > 0).sort((p, q) => abs(p.a) - abs(q.a)), R = []; let at = from; for (const o of T) { if (R.length >= most) break; const e = beside_(o.s, at, .42); if (!e) continue; o.p = e; R.push(o); at = e.stand; } return R;
  }
  function beside_(s, from, ahead) { // a spot on the pavement beside a car, and how to get there from the last one: along the kerb, or a little farther in
    const f = -sin(s.yaw), h = -cos(s.yaw), l = (s.len || TYPES[s.type] || 4.56) / 2, w = halfW(s.type), X = (a, b) => s.x + f * a - h * b, Z = (a, b) => s.z + h * a + f * b, K = edge(s, w, X, Z); if (!K) return null;
    for (const a of [ahead * l, ahead * l + .5, ahead * l - .5, 0]) for (const u of [.42, .62, .85]) { const p = [X(a, K + u), Z(a, K + u)]; if (!open(p[0], p[1])) continue; if (clearWay(from[0], from[1], p)) return { stand: p, way: [p] }; for (const o of [1.1, 1.6, 2.2, .7]) { const g = [X(a, K + o), Z(a, K + o)], df = (from[0] - s.x) * f + (from[1] - s.z) * h, e = [X(df, K + o), Z(df, K + o)]; if (open(g[0], g[1]) && open(e[0], e[1]) && clearWay(from[0], from[1], e) && clearWay(e[0], e[1], g) && clearWay(g[0], g[1], p)) return { stand: p, way: [e, g, p] }; } } return null;
  }
  const METERS = [], STOPS = [], places = d => { METERS.length = STOPS.length = 0; for (const m of d.pr && d.pr.meter || []) METERS.push([C(m[0]), C(m[1]), m[2]]); for (const h of City.hw || []) if (h[0] === 'stop') STOPS.push([h[1], h[3]]); }; /* taken down while the city loads: the lists it reads are thrown away before the first picture */ function meterBy(x, z, r) { let b = r, k = null; for (const m of METERS) { const q = hypot(m[0] - x, m[1] - z); if (q < b) { b = q; k = m; } } return k; }
  // may one stand here at this hour, and if not, why? The kinds are those of beats.js
  function wrong(x, z, yaw) {
    for (const h of STOPS) if (hypot(h[0] - x, h[1] - z) < 8) return 'bus'; for (const L of Sim.bikes) if (L.within(x, z, 1.05)) return 'bike'; if (noStop({ x, z })) return 'barred';
    const m = meterBy(x + cos(yaw) * 1.6, z - sin(yaw) * 1.6, 3.4) || meterBy(x - cos(yaw) * 1.6, z + sin(yaw) * 1.6, 3.4); return !m || m[2] === 5 ? null : m[2] === 1 || m[2] === 3 ? 'loading' : 'meter';
  }
  Sim.wrong = wrong;
  const cart = s => { const p = s.place, d = halfW(p.type) - halfW('cart') - .04; COP.home = { ...p }; Object.assign(s, { type: 'cart', col: 0, x: p.x + cos(p.yaw) * d, z: p.z - sin(p.yaw) * d, yaw: p.yaw, slip: 0, sat: 0, run: 0, wearT: undefined, lod: undefined, steer: 0, vx: 0, vz: 0 }); [s.y, s.pitch, s.roll] = City.rest(s.x, s.z, s.yaw, TYPES.cart, halfW('cart'), road); drop_(s); s.beam = 1; };
  function begins(P) { // near the player, where nobody looks: the car in a free place, the officer already at work
    const m = oneOf(P, 40, 170, s => { const n = noon(beatAt(s.x, s.z)); return n > 0 && toss() < n * .6 * Sim.cops.often && unseen(s.x, s.z, P) && s !== GO.s && !footIn(s.x, s.z, s.yaw, 2.4, .9, null) && kerbLane(s.x, s.z, s.yaw, COP.g); }); if (!m) return; // instead of one of those that stand there
    const q = officer(P); if (!q) return; const p = m, X = (a, b) => p.x - sin(p.yaw) * a + cos(p.yaw) * b, Z = (a, b) => p.z - cos(p.yaw) * a - sin(p.yaw) * b, K = edge(m, halfW(p.type), X, Z), out = K && [.7, 1, 1.4].map(o => [X(.1, K + o), Z(.1, K + o)]).find(o => open(o[0], o[1])); if (!out || !unseen(out[0], out[1], P)) return;
    const R = roundOf(p.x, p.z, p.yaw, out, 4); if (R.length < 2 || !unseen(R[0].p.stand[0], R[0].p.stand[1], P)) return; lift(m); cart(m); COP.s = m; COP.stops = 0; appear(q, out, m.yaw - PI / 2); q.x = R[0].p.stand[0]; q.z = R[0].p.stand[1]; COP.out = out; walk(R);
  }
  const officer = P => Sim.peds.find(q => q.who % 18 === 3 && spare(q)) || Sim.peds.find(q => q.who % 18 === 3 && q.on && !q.held && !q.scene && !q.line && !q.act && unseen(q.x, q.z, P)); // always the same figure, in dark blue
  const appear = (q, p, yaw) => { q.x = p[0]; q.z = p[1]; q.yaw = yaw; q.v = 0; q.act = 0; q.st = 'idle'; grab(q); q.home = [p[0], p[1], yaw]; q.uniform = 1; COP.q = q; };
  const walk = R => { COP.L = R; COP.i = 0; COP.step = 1; COP.do = 0; COP.way = R[0] ? R[0].p.way.slice() : []; COP.t = 0; COP.w = 0; COP.hit = R.length ? floor(toss() * min(R.length, 2)) : 0; Sim.cops.rounds++; };
  function copDone(why) { const c = COP; W_NEAR = null; Sim.cops.ends[why] = (Sim.cops.ends[why] || 0) + 1; if (c.q) { c.q.clip = null; letGo(c.q); c.q = null; } c.s = c.c = null; c.step = 0; c.L.length = c.way.length = 0; c.next = 12 + 20 * toss(); }
  const clearCart = s => { lift(s); s.beam = 0; s.sat = s.run = 0; if (COP.home) s.place = COP.home; }; // off the road, and the place gets back who stood there before
  // one step of the way. true: there
  function goes(dt) { const c = COP, q = c.q, w = c.way; if (!w.length) return true; c.t += dt; if (heads(q, w[0]) && !q.act) { w.shift(); c.t = 0; } else if (c.t > 26) { w.length = 0; c.t = 0; } return !w.length; }
  const look = (q, x, z) => { watch(q, .4); q.follow = false; q.gx = x; q.gz = z; };
  function control(dt, P) {
    const c = COP, q = c.q, s = c.s; if (!BEATS) return; if (!c.step) { if ((c.next -= dt) < 0 && first_) { c.next = 2.5; begins(P); } return; }
    if (q && !q.on) { copDone('gone'); if (s && !s.away) LEAVE.push(s); return; } const X = s && !s.away ? s.x : c.c ? c.c.x : 0, Z = s && !s.away ? s.z : c.c ? c.c.z : 0, r = hypot(X - P.x, Z - P.z);
    if (c.step < 4 && r > 200 && unseen(X, Z, P) && (!q || unseen(q.x, q.z, P))) { clearCart(s); if (q) { q.on = false; q.held = false; q.home = null; q.clip = null; } c.q = null; copDone('far'); return; } if (s && c.step < 4 && (s.gone || s.dmg || s.away)) { s.beam = 0; copDone('knocked'); return; }
    if (c.step === 1) { rounds(c, q, dt, P); return; }
    if (c.step === 2) { if (!c.do && (c.ask -= dt) < 0) { c.ask = .7; const n = c.L.length; yours(c, q); if (c.L.length > n) { c.step = 1; return; } } if (!goes(dt)) return; const f = s.yaw + PI / 2; if (!c.do) { heads(q, c.out, f); c.do = 1; c.w = .8; return; } if ((c.w -= dt) > 0) return; q.on = false; q.leave = true; q.home = null; q.clip = null; q.phone = false; c.q = null; s.sat = 1; c.step = 3; c.t = 0; c.g.i = 0; c.g.s = s; kerbLane(s.x, s.z, s.yaw, c.g); return; }
    if (c.step === 3) { c.t += dt; const g = c.g; if (g.i < 99) { const v = g.k ? tryWay(g, halfW('cart')) : 0; if (v > 0) g.i = 99; else if (v === 0) g.i = 100; } if (g.i === 100 || c.t > 150) { if (unseen(s.x, s.z, P)) { clearCart(s); copDone('stuck'); } return; } if (g.i !== 99 || GO.kind || c.t < 2) return;
      const G = GO; Object.assign(G, { kind: 'out', s, c: null, q: null, k: g.k, at: g.at, off: g.off, y0: g.y0, R: g.R, rv: g.rv, l: g.l, step: 6, w: 1.4, t: 0, ask: .3, x: s.x, z: s.z, cop: true }); c.step = 4; return; }
    if (c.step === 4) { if (GO.kind === 'out' && GO.s === s && !s.away) return; const k = Sim.cars.find(o => o.link && o.type === 'cart'); if (s.away) { if (c.home) s.place = c.home; s.beam = 0; } if (!k) { if (!s.away) LEAVE.push(s); copDone('did not leave'); return; } c.c = k; k.beam = 1; k.top = 5.4; c.s = null; c.step = 5; c.ask = 3; Sim.cops.drove++; return; }
    const k = c.c; if (c.step < 7 && (!k || !k.link && c.step === 5 || k.type !== 'cart')) { copDone('drove away'); return; }
    if (c.step === 5 && r > 210 && unseen(X, Z, P) && !k.mv?.j.act.some(o => o.c === k)) { hide(k); copDone('drove away'); return; }
    if (c.step === 5) { k.top = 5.4; if (GO.kind === 'out' && GO.c === k || (c.ask -= dt) > 0 || GO.kind || c.stops > 2) return; c.ask = .4; for (const o of AWAY) { const p = o.place; if (o === GO.s || o.no <= 2.98 || !noon(beatAt(p.x, p.z)) || !kerbLane(p.x, p.z, p.yaw, GO) || GO.k !== k.link) continue; const b = GO.at - k.s; if (b < 14 || b > 90 || k.live || k.lc || k.go || k.bad || k.dmg) continue; Object.assign(GO, { kind: 'in', s: o, c: k, l: 2.98, off: GO.off + halfW(p.type) - halfW('cart'), n: 0, t: 0, i: 0, step: 0, w: 0, q: null, cop: true }); c.home = { ...p }; c.s = o; c.step = 6; return; } return; }
    if (c.step === 6) { if (s && !s.away && s.sat) { c.step = 7; c.c = null; c.w = 1.6; s.beam = 1; Sim.cops.parked++; c.stops++; } else if (GO.s !== s || !GO.kind) { c.step = 5; c.s = null; c.ask = 2; } return; }
    if (c.step === 7) { if ((c.w -= dt) > 0) return; c.w = .4; s.run = 0; const w = halfW('cart'), Xs = (a, b) => s.x - sin(s.yaw) * a + cos(s.yaw) * b, Zs = (a, b) => s.z - cos(s.yaw) * a - sin(s.yaw) * b, K = edge(s, w, Xs, Zs), out = K && [.5, .7, 1, 1.4].map(o => [Xs(.1, K + o), Zs(.1, K + o)]).find(o => open(o[0], o[1])), n = out && !footIn(out[0], out[1], 0, 0, 0, null) && officer(P); if (!n) { if ((c.t += .4) > 60 && unseen(s.x, s.z, P)) { clearCart(s); copDone('stuck'); } return; } s.sat = 0; appear(n, out, s.yaw - PI / 2); c.out = out; const R = roundOf(s.x, s.z, s.yaw, out, 4); walk(R); }
  }
  let W_NEAR = null; // the one who steps right up to a thing: to a hand's breadth, not to a quarter of a metre
  const LEAVE = []; // carts that stay behind: taken away when nobody looks
  function rounds(c, q, dt, P) { // 0 to the car, 1 the meter, 2 the windscreen, 3 writes, 4 the envelope
    q.phone = true; const e = c.L[c.i]; if (!c.do || c.do === 5) { c.ask -= dt; if (c.ask < 0 && !(e && e.you)) { c.ask = .7; yours(c, q); } }
    if (!c.L[c.i]) { yours(c, q); if (c.L[c.i]) return; q.clip = null; const p = clearWay(q.x, q.z, c.out) ? [c.out] : back(c, q); c.way = p; c.step = 2; c.do = 0; c.t = 0; return; }
    const o = c.L[c.i], v = o.s; if (o.you ? you.v > .35 || hypot(you.x - o.x, you.z - o.z) > .8 : v.away || v.sat || v.gone) { q.clip = null; q.thru = false; W_NEAR = null; if (o.you && c.do) Sim.cops.left++; c.L.splice(c.i, 1); c.do = 0; c.way = c.L[c.i] ? again(c, q) : []; return; }
    const f = -sin(v.yaw), h = -cos(v.yaw), l = (v.len || TYPES[v.type] || 4.56) / 2, gx = v.x + f * l * .42, gz = v.z + h * l * .42, face = atan2(q.x - gx, q.z - gz);
    if (c.do === 0) { q.clip = null; if (!goes(dt)) return; const m = meterBy(q.x, q.z, 4); c.tx = m ? m[0] : gx; c.tz = m ? m[1] : gz; c.do = 1; c.w = m ? 1.5 + toss() : .3; return; }
    if (c.do === 1) { heads(q, c.L[c.i].p.stand, atan2(q.x - c.tx, q.z - c.tz)); look(q, c.tx, c.tz); if ((c.w -= dt) > 0) return; c.do = 2; c.w = 1.6 + toss() * 1.4; Sim.cops.looked++; return; }
    if (c.do === 2) { heads(q, o.p.stand, face); look(q, gx, gz); if ((c.w -= dt) > 0) return; const now = o.you || c.i === c.hit || toss() < .18; c.do = now ? 3 : 5; c.w = now ? 6 + toss() * 3 : 0; return; }
    if (c.do === 3) { heads(q, o.p.stand, face); q.clip = 'phone'; if ((c.w -= dt) > 0) return; c.do = 4; c.w = 4; q.clip = null; { const K = edge(v, halfW(v.type), (a, b) => v.x + f * a - h * b, (a, b) => v.z + h * a + f * b), b = max(halfW(v.type) + .34, K + .05), a = l * .40; c.tx = v.x + f * a - h * b; c.tz = v.z + h * a + f * b; } q.thru = true; q.sign = 0; return; } // one step up to the car
    if (c.do === 4) { const at_car = hypot(q.x - c.tx, q.z - c.tz) < .16; look(q, gx, gz); if (!q.sign && !at_car && c.w > 1.9) { q.home[0] = c.tx; q.home[1] = c.tz; q.home[2] = face; W_NEAR = q; c.w -= dt; return; } W_NEAR = null; if (c.w > 1.9) c.w = 1.9; q.home[0] = q.x; q.home[1] = q.z; q.home[2] = face; if (!q.sign && c.w > 1.6) { q.sign = 9; q.since = 0; q.lasts = 1.6; }
      if (c.w > .7 && c.w - dt <= .7) { Sim.cops.wrote++; if (o.you) { Sim.cops.yours++; c.told = true; you.mark = [you.x, you.z]; if (Sim.onTicket) Sim.onTicket(o.kind, BEATS.fine[o.kind] || BEATS.fine.meter); } else v.slip = 1; } if ((c.w -= dt) > 0) return; q.thru = false; c.do = 5; return; }
    q.clip = null; c.i++; c.do = 0; c.t = 0; if (c.L[c.i]) c.way = again(c, q);
  }
  const again = (c, q) => { const o = c.L[c.i], e = beside_(o.s, [q.x, q.z], .42); if (e) { o.p = e; return e.way.slice(); } c.L.length = c.i; return []; };
  const back = (c, q) => { const e = beside_(c.s, [q.x, q.z], 0); return e ? [...e.way, c.out] : [c.out]; };
  // the player's car stands where it should not, near by, and has for a while
  const YOURS = { x: 0, z: 0, yaw: 0, type: 'sedan', len: 4.56 };
  function yours(c, q) {
    if (you.still < 9 || c.L.length > 6 || hypot(you.x - q.x, you.z - q.z) > 42) return; if (you.mark && hypot(you.mark[0] - you.x, you.mark[1] - you.z) < 14) return; const kind = wrong(you.x, you.z, you.yaw); if (!kind) return; Object.assign(YOURS, { x: you.x, z: you.z, yaw: you.yaw });
    let e = beside_(YOURS, [q.x, q.z], .42); if (!e) { YOURS.yaw = wrap(you.yaw + PI); e = beside_(YOURS, [q.x, q.z], -.42); } if (!e) return; c.L.splice(c.i, 0, { s: YOURS, you: true, kind, x: you.x, z: you.z, p: e }); c.do = 0; c.way = e.way.slice(); c.t = 0; c.hit++;
  }

  // ---------- pedestrians
  // Each person has a point a step or two ahead to walk to, turns towards it at a human rate and moves only the way they
  // face, at the speed their legs show (q.k is the pace the animation plays at). Loops run round the blocks along the
  // pavement; the free width beside walls, posts and trees is worked out metre by metre the first time someone comes by.
  const BODY = .28, near2 = (x, z, a, b, c, d) => { const ex = c - a, ez = d - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1), 0, 1); return hypot(x - a - ex * t, z - b - ez * t); };
  // What stands in a walker's way: the posts everybody knows, and whatever else is drawn on a pavement at the height of a body (piers of arcades, corners that jut out...). Found by tests/walk.js --write, kept in city.json: ways
  const more_ = new Map(), WAY = .1, things = (x, z, f) => { City.nearPosts(x, z, f); const a = floor(x / 4), b = floor(z / 4); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = more_.get((a + i) * 4096 + b + j); if (l) for (const p of l) f(p); } }, learn = W => { for (let i = 0; W && i < W.length; i += 2) { const x = W[i] / 20, z = W[i + 1] / 20, k = floor(x / 4) * 4096 + floor(z / 4); (more_.get(k) || more_.set(k, []).get(k)).push([x, z, WAY]); } };
  let X = [], HEAT = new Map(), DOORS = [], roll = 0, stood = new Map(); const cell = (x, z) => floor(x / 12) * 1000 + floor(z / 12);
  function clearOf(x, z, r) { // no wall, post or parked car within r
    let ok = true; City.near(x, z, s => { if (ok && min(s[0], s[2]) < x + r && max(s[0], s[2]) > x - r && min(s[1], s[3]) < z + r && max(s[1], s[3]) > z - r && near2(x, z, s[0], s[1], s[2], s[3]) < r) ok = false; }); if (!ok) return false;
    things(x, z, p => { if (ok && hypot(p[0] - x, p[1] - z) < p[2] + r) ok = false; }); return ok && !byCar(x, z, r);
  }
  let BOX = null, TRUE_ = false; function byCar(x, z, r) { const l = close(cell(x, z)); for (let i = 0; i < l.length; i++) { const s = l[i]; if (s.l > 0 && inBox(x, z, s.x, s.z, s.fx, s.fz, (TRUE_ && s.who ? TYPES[s.who.type] / 2 + .02 : s.l) + r, s.w + r)) { BOX = s; return true; } } return false; } // BOX: the parked one that is in the way. For everybody else its ends reach half a metre further than they do; TRUE_: as long as it really is, for cars that are pushed into each other
  // Motorway land by Bryant and Beale: the exit to Harrison Street, its banks and the strip between it and Bryant. The pavement round the block is drawn across all of it, but the real one ends at the wall by the ramp; whoever comes there turns back. x0, x1, z0, z1
  const NOBODY = [[460, 545, -310, -255], [460, 752, -310, -290]];
  let block = new Map(); const close = k => { let l = block.get(k); if (l) return l; l = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = stood.get(k + i * 1000 + j); if (q) for (const s of q) if (!l.includes(s)) l.push(s); } block.set(k, l); return l; }; // what stands in a cell and the eight round it. To be emptied when something is added to stood
  const inBox = (x, z, bx, bz, fx, fz, l, w) => { const dx = x - bx, dz = z - bz; return abs(dx * fx + dz * fz) < l && abs(dx * fz - dz * fx) < w; };
  function band(L, i) { // free sideways range (+ is right of the loop's direction) at metre i, or null
    const n = L.free.length; i = ((i % n) + n) % n; let f = L.free[i]; if (f !== undefined) return f; const o = L.at(i / n * L.len).slice(), c = cos(o[2]), s = sin(o[2]), W = [], Q = []; if (NOBODY.some(b => o[0] > b[0] && o[0] < b[1] && o[1] > b[2] && o[1] < b[3])) return L.free[i] = null; City.near(o[0], o[1], q => { if (near2(o[0], o[1], q[0], q[1], q[2], q[3]) < 3.2) W.push(q); }); things(o[0], o[1], q => { if (hypot(q[0] - o[0], q[1] - o[1]) < 3.6 + q[2]) Q.push(q); });
    const T = Sim.rails.filter(R => R.within(o[0], o[1], 4.6)), K = Sim.lines.filter(q => q.P.near(o[0], o[1])[0] < 3.4); // walkers keep clear of a standing line
    const ok = (u, thin) => { const x = o[0] + c * u, z = o[1] - s * u; for (const R of T) if (R.within(x, z, 1.95)) return false; if (!kerbed(x, z) || !City.open(x, z) || !kerbed(x + c * .3, z - s * .3) || !kerbed(x - c * .3, z + s * .3)) return false; for (const q of W) if (near2(x, z, q[0], q[1], q[2], q[3]) < BODY + (thin ? -.03 : .12)) return false; for (const q of Q) { const e = clamp(-(q[0] - x) * s - (q[1] - z) * c, -.55, .55); /* half the way to the metre before and after */ if (hypot(q[0] - x + s * e, q[1] - z + c * e) < q[2] + BODY + (thin ? -.03 : .08)) return false; } for (const q of K) if (q.P.near(x, z)[0] < .5) return false; return !byCar(x, z, BODY); };
    let best = null; for (const thin of [false, true]) { /* where it is too narrow for a comfortable step one squeezes through */ let a = null; if (best && best[1] >= best[0]) break; for (let u = -2.4; u <= 2.61; u += .2) { const y = u < 2.5 && ok(u, thin); if (y && a === null) a = u; if (!y && a !== null) { const b = u - .2, w = b - a - (a > 0 ? a : b < 0 ? -b : 0) * .8; if (!best || w > best[2]) best = [a, b, w]; a = null; } } } return L.free[i] = best && best[1] - best[0] >= 0 ? best : null;
  }
  Sim.learn = learn; Sim.band = band; Sim.walked = Sim.rubbed = 0; // seconds, and how many of them along something (tests/walk.js)
  // walls and posts near one person, looked up again only every couple of steps
  function gapFor(q, x, z) { if (q.line && q.line.room(x, z)) return 9; if (!q.seg || hypot(x - q.nx, z - q.nz) > 1.2) { q.nx = x; q.nz = z; q.seg = []; q.post = []; City.near(x, z, s => { if (near2(x, z, s[0], s[1], s[2], s[3]) < 2) q.seg.push(s); }); things(x, z, p => { if (hypot(p[0] - x, p[1] - z) < 2 + p[2]) q.post.push(p); }); q.veh = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of stood.get(cell(x + i * 12, z + j * 12)) || []) if (hypot(s.x - x, s.z - z) < s.l + 2.6) q.veh.push(s); } let g = 9; for (const s of q.veh) if (inBox(x, z, s.x, s.z, s.fx, s.fz, s.l + BODY, s.w + BODY)) return -1; for (const s of q.seg) g = min(g, near2(x, z, s[0], s[1], s[2], s[3])); for (const p of q.post) g = min(g, hypot(p[0] - x, p[1] - z) - p[2]); return g; }
  const apart7 = (p, q) => { for (let i = 0; i < 4; i += 2) for (let j = 0; j < 4; j += 2) { const x = q[j] - p[i], z = q[j + 1] - p[i + 1]; if (x * x + z * z < 49.1) return false; } return true; };
  function* crowdInit(d, n) {
    if (City.flood && !given) yield* City.flood(); given = null; yield;
    for (const L of Sim.lines = (window.Life && Life.lines) || []) L.P = new Path(L.path);
    const strip = l => { let a = 0, n = 0; for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length; a += l[i] * l[j + 1] - l[j] * l[i + 1]; n += hypot(l[j] - l[i], l[j + 1] - l[i + 1]); } return abs(a) / n < 500 && !park(C(l[0]), C(l[1])); }; // a median: nobody strolls along the middle of King Street or the Embarcadero
    learn(d.ways); Sim.loops = d.loops.filter(l => !strip(l)).map(l => { const p = []; for (let i = 0; i < l.length; i += 2) p.push([C(l[i]), C(l[i + 1])]); const L = new Path(p); L.free = new Array(max(1, Math.round(L.len))); L.doors = []; let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const q of p) { a = min(a, q[0]); b = max(b, q[0]); c = min(c, q[1]); e = max(e, q[1]); } L.box = [a, b, c, e]; return L; });
    // crosswalks: join pieces that carry on across an island, then find the kerb at both ends
    let P = (d.x || []).map(x => [C(x[0]), C(x[1]), C(x[2]), C(x[3])]); for (let again = true; again;) { again = false; out: for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) { if (i === j || apart7(P[i], P[j])) continue; for (const a of [P[i], [P[i][2], P[i][3], P[i][0], P[i][1]]]) for (const b of [P[j], [P[j][2], P[j][3], P[j][0], P[j][1]]]) { const l = hypot(b[0] - a[2], b[1] - a[3]); if (!(l < 7)) continue; const h = atan2(a[2] - a[0], a[3] - a[1]), g = atan2(b[2] - b[0], b[3] - b[1]); if (abs(wrap(h - g)) < .22 && (l < 1 || abs(wrap(atan2(b[0] - a[2], b[1] - a[3]) - h)) < .3)) { P = P.filter((q, k) => k !== i && k !== j); P.push([a[0], a[1], b[2], b[3]]); again = true; break out; } } } }
    yield; X = Sim.walks = []; for (const [x1, z1, x2, z2] of P) { yield; const l = hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / l, uz = (z2 - z1) / l, road = u => !kerbed(x1 + ux * u, z1 + uz * u); let a = 0, b = l; if (road(0)) { while (a > -7 && road(a)) a -= .25; if (road(a)) continue; } else { while (a < l && !road(a)) a += .25; a -= .25; } if (road(l)) { while (b < l + 7 && road(b)) b += .25; if (road(b)) continue; } else { while (b > 0 && !road(b)) b -= .25; b += .25; } a -= .75; b += .75; if (b - a < 5) continue;
      const wallAt = (x, z) => { let w = !City.open(x, z); if (!w) City.near(x, z, s => { if (near2(x, z, s[0], s[1], s[2], s[3]) < BODY + .02) w = true; }); return w; };
      let m = null, free = .95; for (const wide of [.95, .45, .05]) { if (m !== null) break; for (const o of [0, .7, -.7, 1.3, -1.3, 2, -2]) { let ok = true; for (let u = a; u <= b && ok; u += .4) for (const v of [-.95, 0, .95]) { const x = x1 + ux * u - uz * (o + v), z = z1 + uz * u + ux * (o + v); if (byCar(x, z, BODY + .1)) ok = false; else things(x, z, p => { if (hypot(p[0] - x, p[1] - z) < p[2] + BODY) ok = false; }); if (!ok) break; } for (let u = a; u <= b && ok; u += .2) for (const v of [-.95, -.45, 0, .45, .95]) if (abs(v) <= wide && wallAt(x1 + ux * u - uz * (o + v), z1 + uz * u + ux * (o + v))) { ok = false; break; } if (ok) { m = o; free = wide; break; } } } if (m === null) continue; // step aside from a car parked on the stripes, a fence or a wall; free: how far from the middle one can walk. Where a fence stands right across nobody can cross, and nobody tries
      const w = { x: x1 + ux * a - uz * m, z: z1 + uz * a + ux * m, ux, uz, len: b - a, on: [], wait: [[], []], sig: null, ax: null, cars: [], free }; w.busy = busy; X.push(w); }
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
    Sim.peds = []; for (let i = 0; i < n; i++) Sim.peds.push({ i, who: i, talk: 0, pram: false, on: false, held: false, st: 'idle', x: 0, z: 0, yaw: 0, k: 1, dodge: 0, phone: false, cab: null, off_: 0, rode: 0, leave: false, L: null, d: 0, dir: 1, off: 0, v: 0, pace: 1, mode: 'loop', idle: 0, fear: 0, stuck: 0, home: null, w: null, e: 0, slot: 0, lat: 0, t: 0, u: 0, way: 0, hurry: 0, last: 0, side: 0, lost: 0, jam: 0, fs: 0, leap: 0, kx: 1e9, kz: 0, bar: 0, act: 0, at: 0, an: 0, nth: 0, ux: 0, uz: 0, far: 0, ox: 0, oz: 0, px: 0, pz: 0, wx: 0, wz: 0, cx: 0, cz: 0, from: 0, to: 0, rate: 1, alarm: 0, jolt: 0, much: 0, gaze: 0, gx: 0, gz: 0, follow: false, sign: 0, since: 0, lasts: 0, say: 0, when: 0, calm: 0, lag: 0, fan: 0, turnTo: false, nearer: false, jumped: 0, tug: 0, tugs: 0, pulled: -9, hush: 0, hx: 0, hz: 0, hk: 0, haz: 0, ease: 0, clip: null, scene: null, role: null, lead: null, mate: null, third: null, back: 0, flank: 0, door: null, line: null, habit: null, spot: null, near: 0, turn: 0, seg: null, post: null, veh: null, nx: 0, nz: 0, stepT: undefined });
  }
  // is anyone on this crosswalk in the way of a vehicle that arrives at spot e after t seconds?
  function busy(e, t) { for (const q of this.on) { const r = (e.u - q.u) * q.way; if (r > -2.1 && r < 2.6 + 1.5 * min(t, 60)) return true; } return false; }
  function safe(w, q, P, need) { // before stepping off the kerb
    for (const [k, s] of w.cars) for (const c of k.cars) { const g = s - c.s - c.len / 2; if (g < c.v * c.v / 4.4 + 2.2 && g > -c.len - 1.2 && (c.v > .25 || g < .4)) return false; }
    for (const [k, s] of w.cars) if (k.turn) for (const c of k.from.cars) if (c.go && c.mv === k) { const g = k.from.len - c.s + s - c.len / 2; if (g < c.v * c.v / 4.4 + 2.2) return false; }
    // A fast car can cross the whole strip in half a second. Find the part of
    // its next four seconds between the ends of the crossing, then check both
    // sides of the strip. In a slide the motion can differ from the heading.
    const vx = P.vx ?? -sin(P.yaw) * P.speed, vz = P.vz ?? -cos(P.yaw) * P.speed, dx = P.x - w.x, dz = P.z - w.z;
    const u = dx * w.ux + dz * w.uz, du = vx * w.ux + vz * w.uz, v = dx * w.uz - dz * w.ux, dv = vx * w.uz - vz * w.ux;
    let start = 0, end = 4;
    if (du) {
      const a = (-2 - u) / du, b = (w.len + 2 - u) / du;
      start = max(start, min(a, b)); end = min(end, max(a, b));
      if (start >= end) return true;
    } else if (u <= -2 || u >= w.len + 2) return true;
    const a = v + dv * start, b = v + dv * end;
    return vx * vx + vz * vz < .09 ? min(a, b) > 2.8 || max(a, b) < -2.8 : min(a, b) >= 3.4 || max(a, b) <= -3.4;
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
    if (far && takeOver(q, P)) return true;
    if (far && rnd() < .5 && DOORS.length && !q.pram && q.who % 18 !== 7) { const o = DOORS[floor(rnd() * DOORS.length)], r = hypot(o.x - P.x, o.z - P.z); if (r > 20 && r < 75 && (!go || street(o.x - P.x, o.z - P.z, P)) && !shown(o.x, o.z, P) && !Sim.peds.some(p => p !== q && p.on && hypot(p.x - o.x, p.z - o.z) < 1.2)) { quit(q); Object.assign(q, { L: o.L, d: o.d, dir: rnd() < .5 ? 1 : -1, off: (rnd() - .3) * 1.4, x: o.x, z: o.z, on: true, mode: 'out', st: 'walk', talk: 0, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: rnd() < .3, yaw: o.yaw, home: null, w: null, idle: 0, last: 4, t: 0 }); return true; } }
    for (let t = 0; t < (go ? 24 : far ? 12 : 60); t++) { let u = rnd() * T, j = 0; while (j < N.length - 1 && (u -= min(N[j].len, 2 * R)) >= 0) j++; const L = N[j]; let d = near[j] < 0 ? rnd() * L.len : ((near[j] + (rnd() * 2 - 1) * R * 1.1) % L.len + L.len) % L.len; /* of a long way round, the part that is near */ if (rnd() < .45 && L.doors.length) d = ((L.doors[floor(rnd() * L.doors.length)].d + (rnd() < .5 ? 5 : -5)) % L.len + L.len) % L.len; L.at(d, tmp); const dx = tmp[0] - P.x, dz = tmp[1] - P.z, r = hypot(dx, dz); if (r > R + 2 || r < (far ? 30 : 7)) continue; if (!heavy && !street(dx, dz, P) && rnd() < (go ? .95 : .78)) continue; /* rather along the street one looks down */ if (far && r < 82 && shown(tmp[0], tmp[1], P, 3, 2.5)) continue; if (rnd() > .3 + .3 * (HEAT.get(cell(tmp[0], tmp[1])) || 0)) continue; /* busier by the shops */ const fits = SUITS[q.who % 18]; if (fits && rnd() > fits(tmp[0], tmp[1])) continue; const b = band(L, Math.round(d)); if (!b) continue;
      const off = clamp((rnd() - .3) * 1.6, b[0], b[1]), dir = rnd() < .67 && homeward(L, d, tmp[0], tmp[1]) || (rnd() < .5 ? 1 : -1), f = clamp(off * dir, b[0], b[1]), x = tmp[0] + cos(tmp[2]) * f, z = tmp[1] - sin(tmp[2]) * f; if (!inMap(x, z, 3)) continue; /* a little further out nobody knows how high the pavement lies */ if (Sim.peds.some(o => o !== q && o.on && (o.i - q.i) % 18 === 0 && hypot(o.x - x, o.z - z) < (q.who % 18 === 16 ? 95 : 26) /* a headscarf is known again from afar */ || o !== q && o.on && hypot(o.x - x, o.z - z) < 1.1)) continue; /* the same figure is never seen twice in one place */
      quit(q); Object.assign(q, { L, d, dir, off, x, z, on: true, mode: 'loop', st: rnd() < .15 ? 'idle' : 'walk', talk: 0, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: rnd() < .4, yaw: tmp[2] + (dir < 0 ? PI : 0), home: null, w: null }); q.idle = q.st === 'idle' ? 6 + rnd() * 20 : 0; if (q.idle) q.yaw += (rnd() - .5) * 2.6; if (q.phone) q.pace *= .92; if (q.idle && rnd() < .45) pair(q); else if (!q.idle && !q.pram && q.who % 18 !== 7 && rnd() < .42) couple(q); return true; } return false;
  }
  // ---------- people far away: beyond the reach of the crowd (81 m) the pavements would be empty. These are a place on the way round a block and a walking pace, nothing more; main.js draws them as a few points each.
  // They take over from one of the crowd who gets that far (q), and one of the crowd takes over from them when the player comes near, on the same spot, so nobody appears or vanishes in the street ahead
  const FAR = Sim.far = [], NIGH = 70, LAST = 235; Sim.farther = n => { FAR.length = 0; for (let i = 0; i < n; i++) FAR.push({ on: false, q: null, L: null, d: 0, dir: 1, off: 0, x: 0, z: 0, y: 0, yaw: 0, v: 1.3, a: 0, col: i, t: rnd() * 9, ty: 0, to: undefined, still: false }); };
  const farAt = f => { f.L.at(f.d, tmp); const u = f.off * f.dir; f.x = tmp[0] + cos(tmp[2]) * u; f.z = tmp[1] - sin(tmp[2]) * u; f.yaw = tmp[2] + (f.dir < 0 ? PI : 0); };
  function settleFar(f, P, now) { // one try to put somebody somewhere along the street one looks down, where nobody sees it happen
    const L = Sim.loops[floor(rnd() * Sim.loops.length)], B = L.box; if (P.x < B[0] - LAST || P.x > B[1] + LAST || P.z < B[2] - LAST || P.z > B[3] + LAST) return; const d = rnd() * L.len; L.at(d, tmp); const dx = tmp[0] - P.x, dz = tmp[1] - P.z, r = hypot(dx, dz);
    if (r < 88 || r > LAST || !street(dx, dz, P) || rnd() > foot(tmp[0], tmp[1]) || !now && r < LAST - 12 && !unseenFar(tmp[0], tmp[1])) return; const b = band(L, Math.round(d)); if (!b) return;
    f.L = L; f.d = d; f.dir = rnd() < .5 ? 1 : -1; f.off = clamp((rnd() - .3) * 1.6, b[0], b[1]) * f.dir; f.v = 1.1 + rnd() * .4; f.q = null; f.to = undefined; f.on = true; f.a = now ? 1 : 0; f.ty = 0; farAt(f); for (const o of FAR) if (o !== f && o.on && hypot(o.x - f.x, o.z - f.z) < 1.5) { f.on = false; return; }
  }
  const unseenFar = (x, z) => { const S = City.seen; return !!(S && S.solid) && (!S.inView(x, City.h(x, z) + 1, z, 2) || masked(x, z, 1, 2.2)); };
  let turnOf = 0; function farStep(dt, P) {
    if (!FAR.length || !Sim.loops) return; turnOf = (turnOf + 1) % FAR.length;
    for (let i = 0; i < FAR.length; i++) { const f = FAR[i]; f.t += dt;
      if (!f.on) { if ((i - turnOf + FAR.length) % FAR.length < 3) settleFar(f, P, false); continue; }
      const q = f.q; if (q) { if (!q.on || q.far_ !== f || hypot(q.x - f.x, q.z - f.z) > 3) { if (q.far_ === f) q.far_ = null; f.q = null; } else { f.x = q.x; f.z = q.z; f.yaw = q.yaw; f.still = q.v < .1; if (q.mode === 'loop' && q.L) { const L = q.L; L.at(q.d, tmp); const x = q.x - tmp[0], z = q.z - tmp[1], c = cos(tmp[2]), e = sin(tmp[2]); f.L = L; f.d = clamp(q.d - x * e - z * c, 0, L.len); f.dir = q.dir; f.off = f.to = (x * c - z * e) * q.dir; f.v = max(1, q.v); } /* so that they go on from this very spot */ else f.L = null; } }
      const r = hypot(f.x - P.x, f.z - P.z); if (!f.q) { if (!f.L) { f.still = true; if ((f.a -= dt * 2.5) <= 0) f.on = false; continue; } /* stood there and is not going anywhere: fades */ const x0 = f.x, z0 = f.z; f.still = false; f.d += f.dir * f.v * dt; if (f.d >= f.L.len) f.d -= f.L.len; else if (f.d < 0) f.d += f.L.len; if (((i + turnOf) & 7) === 0) { const b = band(f.L, Math.round(f.d + f.dir * 2)); if (!b) { f.dir *= -1; f.off *= -1; f.to = undefined; } else f.to = clamp(f.off * f.dir, b[0], b[1]) * f.dir; } if (f.to !== undefined) f.off += clamp(f.to - f.off, -.5 * dt, .5 * dt); farAt(f); const l = hypot(f.x - x0, f.z - z0), m = 2.6 * dt; if (l > m) { f.x = x0 + (f.x - x0) * m / l; f.z = z0 + (f.z - z0) * m / l; } /* round a corner on foot, not in one step */ }
      f.a = min(1, f.a + dt); if (r > LAST + 15 || r < NIGH - 4 && !f.q || r > 95 && !f.q && !street(f.x - P.x, f.z - P.z, P) && unseenFar(f.x, f.z)) { f.on = false; if (q && q.far_ === f) q.far_ = null; continue; }
      if ((f.ty -= dt) < 0) { f.ty = .5; f.y = City.ground(f.x, f.z); } }
    const p = Sim.peds[turnOf % Sim.peds.length]; if (p && p.on && !p.far_) { const r = hypot(p.x - P.x, p.z - P.z); if (r > NIGH - 3 && r < 118) { const f = FAR.find(f => !f.on); if (f) { f.on = true; f.q = p; p.far_ = f; f.x = p.x; f.z = p.z; f.L = null; f.a = 1; f.ty = 0; } } }
  }
  function takeOver(q, P) { // one of the crowd who is free becomes the one who is seen walking there
    if (q.pram || [6, 7, 12, 16, 17].includes(q.who % 18)) return false; for (const f of FAR) { if (!f.on || f.q || !f.L) continue; const r = hypot(f.x - P.x, f.z - P.z); if (r > 96 || r < 82 || twin(q, f.x, f.z)) continue;
      quit(q); Object.assign(q, { L: f.L, d: f.d, dir: f.dir, off: f.off, x: f.x, z: f.z, on: true, mode: 'loop', st: 'walk', talk: 0, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: f.v, phone: false, yaw: f.yaw, home: null, w: null, idle: 0, side: 0, far_: f }); f.q = q; return true; } return false;
  }
  function pair(q) { // two people who have stopped to talk
    const o = cast(q.x, q.z, o => !o.on && !o.held && (o.i - q.i) % 18 && !o.pram && o.who % 18 !== 7 && apt(o)); if (!o || q.pram) return; const a0 = q.yaw;
    for (const t of [0, .9, -.9, 1.8, -1.8, 2.7]) { const a = a0 + t, x = q.x - sin(a) * .98, z = q.z - cos(a) * .98; if (!open(x, z) || Sim.peds.some(e => e !== q && e !== o && e.on && hypot(e.x - x, e.z - z) < .8)) continue;
      quit(o); q.yaw = wrap(a); q.idle = 14 + rnd() * 24; q.talk = 1; q.phone = false; Object.assign(o, { L: q.L, d: q.d, dir: -q.dir, off: q.off, x, z, on: true, mode: 'loop', st: 'idle', talk: 1, pace: .9 + rnd() * .24, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: false, yaw: wrap(a + PI), home: null, w: null, idle: q.idle + rnd() * 1.5 }); return; }
  }
  // Two of one figure are not put within 15 m of each other as long as somebody else would do
  const twin = (o, x, z) => Sim.peds.some(p => p !== o && p.on && (p.i - o.i) % 18 === 0 && hypot(p.x - x, p.z - z) < 15);
  const cast = (x, z, fit) => Sim.peds.find(o => fit(o) && !twin(o, x, z)) || Sim.peds.find(fit);
  function couple(q) { // two who walk side by side, at one pace, and wait and cross together
    const o = cast(q.x, q.z, o => !o.on && !o.held && !o.scene && !o.line && (o.i - q.i) % 18 && !o.pram && o.who % 18 !== 7 && apt(o)); if (!o) return; const s = rnd() < .5 ? 1 : -1, x = q.x + cos(q.yaw) * .72 * s, z = q.z - sin(q.yaw) * .72 * s; if (!open(x, z) && !open(q.x + sin(q.yaw), q.z + cos(q.yaw))) return; quit(o); part(o); q.phone = false; q.pace = .9; q.mate = o;
    Object.assign(o, { L: q.L, d: q.d, dir: q.dir, off: q.off, x: open(x, z) ? x : q.x + sin(q.yaw), z: open(x, z) ? z : q.z + cos(q.yaw), on: true, mode: 'with', st: 'walk', talk: 0, pace: .9, k: 1, dodge: 0, fear: 0, stuck: 0, v: 0, phone: false, yaw: q.yaw, home: null, w: null, idle: 0, lead: q, flank: s, back: 0 });
    if (rnd() < .34) { // three from one office: the third a step behind, between the two
      const t = cast(q.x, q.z, p => !p.on && !p.held && !p.scene && !p.line && !p.pram && p !== q && p !== o && (p.i - q.i) % 18 && (p.i - o.i) % 18 && ![5, 6, 7, 9, 12, 13].includes(p.who % 18)); const X = q.x + cos(q.yaw) * .36 * s + sin(q.yaw) * 1.05, Z = q.z - sin(q.yaw) * .36 * s + cos(q.yaw) * 1.05; if (!t || !open(X, Z) || Sim.peds.some(e => e.on && e !== q && e !== o && hypot(e.x - X, e.z - Z) < .8)) return;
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
      for (const a of S.parts) { if (used + got.length >= n * .7) break; const q = cast(a.x, a.z, q => !q.held && !q.scene && !q.line && !got.some(g => (g[0].i - q.i) % 18 === 0) && (!a.who || a.who.includes(q.who % 18)) && (!q.on || now || hypot(q.x - P.x, q.z - P.z) > 84 || unseen(q.x, q.z, P))); if (q) got.push([q, a]); else if (got.length < S.need) break; } if (got.length < S.need) continue;
      S.on = true; for (const [q, a] of got) { quit(q); part(q); Object.assign(q, { x: a.x, z: a.z, yaw: a.yaw, on: true, mode: 'scene', scene: S, role: a, clip: a.clip || null, st: 'idle', talk: 0, idle: 0, phone: false, k: 1, v: 0, dodge: 0, fear: 0, stuck: 0, lost: 0, home: null, w: null, seg: null }); S.cast.push(q); used++; }
    }
  }
  // ---------- a line at a counter (life.js: Life.lines). Its path runs from the counter outwards; everybody has a place on it and closes up when the first one has ordered.
  // Whoever has ordered steps aside, waits, takes the cup and goes. The line fills up again with people who come walking by.
  // nobody stands in a queue as if on marks: a little forward or back, a little out of line, each in their own way
  const own = (q, k) => { const a = Math.sin(q.i * 91.7 + k * 47.3) * 43758.5; return a - floor(a) - .5; };
  const inLine = (L, k, q) => { L.P.at(spotAt(L, k) + (k ? own(q, 1) * .26 : 0), tmp); const a = k ? own(q, 2) * .42 : 0; tmp[0] += cos(tmp[2]) * a; tmp[1] -= sin(tmp[2]) * a; };
  const STEP = .84, spotAt = (L, k) => min(L.P.len, k ? L.gap + (k - 1) * STEP : 0), FREEHAND = [0, 4, 5, 8, 9, 10, 13, 14, 15];
  const ticket = (q, k) => { q.habit = q.phone ? 'phone' : k % 3 === 1 ? 'wait' : null; q.turn = ((q.i * 7 + k * 5) % 9 / 8 - .5) * 1.0; };
  function fill(L, P) {
    const want = min(L.want, floor(Sim.peds.length * .48)); let k = 0; for (const w of L.who) { if (k >= want) break; const q = Sim.peds.find(q => !q.held && !q.scene && !q.line && q.who % 18 === w && (!q.on || unseen(q.x, q.z, P))); if (!q) continue; quit(q); part(q); inLine(L, k, q); Object.assign(q, { x: tmp[0], z: tmp[1], yaw: tmp[2] + PI, on: true, mode: 'line', line: L, scene: null, role: null, clip: null, st: 'idle', talk: 0, idle: 0, phone: [2, 3, 12, 16].includes(w), k: 1, v: 0, dodge: 0, fear: 0, stuck: 0, lost: 0, home: null, w: null, seg: null, t: 0, near: k }); ticket(q, k); L.q.push(q); k++; }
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
    const L = q.line, k = L.q.indexOf(q); if (k !== q.near) { q.near = k; q.t = .35 + k * .22 + rnd() * .5; } inLine(L, k, q); const x = tmp[0], z = tmp[1], on = tmp[2] + PI, e = hypot(x - q.x, z - q.z); if ((q.t -= dt) > 0 && e < 1.6) { W.face = on + q.turn * .5; return; }
    if (e > (q.v > 0 ? .06 : .16)) { W.tx = x; W.tz = z; W.go = clamp(e * 1.4, .32, base * (e > 2 ? .95 : .62)); q.clip = null; return; }
    // two who came together turn to each other; the others look ahead, at a phone or up the street
    const p = k % 5 === 2 ? L.q[k + 1] : k % 5 === 3 ? L.q[k - 1] : null; W.turn = 2.4; if (p && p.v < .1 && hypot(p.x - q.x, p.z - q.z) < 1.3) { W.face = atan2(q.x - p.x, q.z - p.z); if (q.v === 0) q.clip = floor(Sim.t / 7 + k) % 2 === (k % 5 === 2 ? 0 : 1) ? 'talk' : null; return; }
    W.face = on + (k ? q.turn : 0); if (q.v === 0) q.clip = k ? q.habit : floor(Sim.t / 5) % 2 ? 'talk' : null;
  }
  function pickup(q, dt, base) { // step aside, wait, take the cup from the counter, leave the way one came in
    const a = q.spot, L = q.line; if (q.t < 0) { q.t -= dt; const g = L.out[q.near]; W.tx = g[0]; W.tz = g[1]; W.go = base * .8; if (hypot(g[0] - q.x, g[1] - q.z) < .4 && ++q.near >= L.out.length || q.t < -14) { leaveScene(q); join(q); q.last = 6; q.phone = false; const far = s => { q.L.at((q.d + s + q.L.len) % q.L.len, tmp); return hypot(tmp[0] - L.x, tmp[1] - L.z); }; q.dir = far(4) > far(-4) ? 1 : -1; } return; }
    if (hypot(a.x - q.x, a.z - q.z) > .22) { W.tx = a.x; W.tz = a.z; W.go = base * .55; q.clip = null; return; } W.face = a.yaw; q.t -= dt; q.clip = q.t > 2.2 ? q.habit : q.t > .5 ? 'reach' : null; if (q.t < 0) { q.near = 0; q.t = -.01; }
  }
  function quit(q) { if (q.w) { let i = q.w.on.indexOf(q); if (i >= 0) q.w.on.splice(i, 1); for (const a of q.w.wait) { i = a.indexOf(q); if (i >= 0) a.splice(i, 1); } } q.w = null; }
  const open = (x, z, anyGround) => (anyGround || kerbed(x, z)) && City.open(x, z) && clearOf(x, z, BODY);

  // ---------- people and the player's car. They hear it and look; who stands in its way steps back, hurries on, or at the last moment jumps clear (how that looks: folk.js); then they have a word to say about it.
  // Nobody is ever touched: each person's way is tried against where the car will be, picture by picture. Only where a human being cannot make it any more the car brakes by itself (Sim.care, read by car.js), as such cars do.
  // Human measures: a start after .22 to .34 s, a decision after .35 to 1.2 s, later with a phone in hand; up to 14 m/s2 in a jump (data/out_feel_folk.md).
  const SEE = 24, EACH = .11, ROAD = new Float64Array(SEE * 4), HALF = [2.28, .95], car = { v: 0, dir: .5, bend: 0, yaw: .5, w: 0, x: 1e9, z: 0, a: 0, loud: 0, thrill: 0, sore: 0, knock: -1, wish: 0, plans: 0, quiet: 0 }, C_ = { act: 1, an: .5, far: .5, ux: .5, uz: .5, ox: .5, oz: .5, cx: .5, cz: .5 }, at_ = { x: .5, z: .5 }, HIT = { t: 9.5, b: .5, i: 0 };
  const near_ = { n: 0, seg: [], m: 0, post: [], x: 0, z: 0 }, putSeg = s => { if (near2(near_.x, near_.z, s[0], s[1], s[2], s[3]) < 3.6) near_.seg[near_.n++] = s; }, putPost = p => { if (hypot(p[0] - near_.x, p[1] - near_.z) < 3.6 + p[2]) near_.post[near_.m++] = p; }; // walls and posts round one person
  Sim.care = 0; Sim.cry = 0; Sim.cries = Array.from({ length: 4 }, () => ({ t: 0, x: 0, z: 0, who: 0, kind: 'land', g: 0 })); const cries = (q, kind, g) => { const c = Sim.cries[Sim.cry++ % 4]; c.t = Sim.t; c.x = q.x; c.z = q.z; c.who = q.who; c.kind = kind; c.g = g; };
  // where the car will be: 2.6 s ahead, along the bend it is in, turning as it turns, braking as it brakes
  function forecast(dt, P) {
    const c = car, vx = P.vx === undefined ? -sin(P.yaw) * P.speed : P.vx, vz = P.vz === undefined ? -cos(P.yaw) * P.speed : P.vz, v = hypot(vx, vz), dir = v > .3 ? atan2(vx, vz) : c.dir, new_ = hypot(P.x - c.x, P.z - c.z) > v * dt + 1.5, k = min(1, dt * 11);
    if (new_ || !(dt > 0)) { c.bend = c.w = c.a = 0; } else { c.w += (clamp(wrap(P.yaw - c.yaw) / dt, -4, 4) - c.w) * k; c.bend += ((v > 1.5 ? clamp(wrap(dir - c.dir) / dt, -3, 3) : c.w) - c.bend) * k; c.a += (clamp((c.v - v) / dt, 0, 11) - c.a) * min(1, dt * 7); } c.x = P.x; c.z = P.z; c.yaw = P.yaw; c.dir = dir; c.v = v; c.loud += (clamp(P.noise || 0, 0, 1) - c.loud) * min(1, dt * 6);
    let x = P.x, z = P.z, d = dir, y = P.yaw, u = v; for (let i = 0; i < SEE; i++) { const o = i * 4; ROAD[o] = x; ROAD[o + 1] = z; ROAD[o + 2] = -sin(y); ROAD[o + 3] = -cos(y); const t = i * EACH, f = t < .8 ? 1 : max(0, 1 - (t - .8) / .9); d += c.bend * f * EACH * .5; x += sin(d) * u * EACH; z += cos(d) * u * EACH; d += c.bend * f * EACH * .5; y += c.w * f * EACH; if (c.a > 1.5) u = max(0, u - c.a * .85 * EACH); }
    c.wish = 0; c.plans = 2; c.quiet = max(0, c.quiet - dt); c.sore = max(0, c.sore - dt); { const e = c.sore > 0 ? 0 : clamp(max(P.show || 0, (c.loud - .55) * 2.4), 0, 1); c.thrill += (e - c.thrill) * min(1, dt * (e > c.thrill ? 2.6 : .45)); } // thrill: how much of a show it is just now, a pull through the gears, a long slide. Nobody claps for a crash or for somebody who had to jump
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
  function around(q) { near_.n = near_.m = 0; near_.x = q.x; near_.z = q.z; near_.y = City.ground(q.x, q.z); City.near(q.x, q.z, putSeg); things(q.x, q.z, putPost); }
  // the best way out: sixteen directions, a few steps or a jump, near or far. Tried against the car's way, walls, posts, vehicles and other people. rate: how hurried
  const STRIDE = [.5, .85, 1.25, 1.7], LEAP = [1.15, 1.5, 1.9, 2.3], BEST = { c: .5, kind: 0, ux: .5, uz: .5, far: .5, rate: .5, hit: false };
  function escape(q, tc, wx, wz) {
    around(q); const vx = -sin(q.yaw) * q.v, vz = -cos(q.yaw) * q.v, onRoad = !kerbed(q.x, q.z), B = BEST, c = C_; B.c = 1e9; B.kind = 0; c.ox = q.x; c.oz = q.z; c.cx = vx; c.cz = vz;
    for (let rate = 1; rate < 1.7; rate += .3) { // more hurried only if nothing else helps
      for (let k = 0; k < 16; k++) { /* a pram goes ahead or back, not across */ const g = k * PI / 8 + car.dir, ux = sin(g), uz = cos(g); c.ux = ux; c.uz = uz; let open_ = 0; const turn = ux * -sin(q.yaw) + uz * -cos(q.yaw);
        for (let n = 0; n < 8; n++) { const jump = n > 3; if (q.pram && (jump || abs(turn) < .5)) continue; const D = jump ? LEAP[n - 4] : STRIDE[n] * (q.pram ? 1.35 : 1); if (!jump && !q.pram && (rate > 1 || tc < .5 || n === 3 && tc < 1.5) || jump && tc > 1.45) continue; let cost = D * .7 + (jump ? tc > .95 ? 1.7 : .9 : 0) - turn * .12 + (rate - 1) * 3 - (ux * wx + uz * wz) * .7; if (cost >= B.c) continue;
          c.act = jump ? 2 : 1; c.far = D; c.an = jump ? Folk.air(D) : Folk.steps(D, 0); if (D > open_) { let ok = true; for (let e = open_ + .3; e < D + .29; e += .3) { const l = min(e, D); if (!foothold(q, q.x + ux * l + vx * .13 * min(1, l * 2), q.z + uz * l + vz * .13 * min(1, l * 2))) { ok = false; break; } } if (!ok) break; open_ = D; }
          const T = Folk.span(c.act, c.an) / rate; let hit = 0, least = 9; for (let i = 0; i < FINE.length; i++) { const t = FINE[i]; Folk.at(c, min(t, T) * rate, at_); const e = gapAt(t, at_.x, at_.z) - BODY; if (e < .08) hit += .5 + min(1, .08 - e); if (e < least) least = e; if (t > T + 1.1) break; }
          cost += hit * 14 - clamp(least, 0, .55) * 1.6; if (cost >= B.c) continue; Folk.at(c, 99, at_); cost += crowded(q, at_.x, at_.z); if (!onRoad && !kerbed(at_.x, at_.z)) cost += 1.1; if (cost < B.c) { B.c = cost; B.kind = c.act; B.ux = ux; B.uz = uz; B.far = D; B.rate = rate; B.hit = hit > 0; } } }
      if (B.kind && !B.hit) break; }
    return B.kind > 0;
  }
  // somebody begins to move out of the clip they were in
  function begin(q, kind, ux, uz, D, to, rate, alarm) {
    const replan = q.act; q.cx = -sin(q.yaw) * q.v; q.cz = -cos(q.yaw) * q.v; if (replan) { Folk.at(q, q.at, at_); const x = at_.x, z = at_.z; Folk.at(q, q.at + .02, at_); q.cx = (at_.x - x) * 50 * q.rate; q.cz = (at_.z - z) * 50 * q.rate; }
    q.act = kind; q.at = 0; q.nth++; q.ox = q.x; q.oz = q.z; q.ux = ux; q.uz = uz; q.far = D; q.from = q.yaw; q.to = to; q.rate = rate; q.alarm = alarm; q.an = kind === 2 ? Folk.air(D) : Folk.steps(D, wrap(to - q.yaw)); Folk.at(q, 99, at_);
    // Mid-stride, escape() planned from rest. If the old pace leaves no room
    // to land, plant the foot and use the path it actually cleared.
    if (replan && !foothold(q, at_.x, at_.z)) { q.cx = q.cz = 0; Folk.at(q, 99, at_); }
    q.px = at_.x; q.pz = at_.z; q.wx = q.x; q.wz = q.z; q.v = 0; q.st = 'idle'; q.k = 1; q.dodge = 0; q.jam = 0; q.idle = 0; q.talk = 0; if (kind === 2) q.jumped++;
    if (q.mode === 'scene' || q.mode === 'line' || q.mode === 'pick' || q.mode === 'in' || q.mode === 'out') { leaveScene(q); part(q); join(q); } q.clip = null;
  }
  const jolt = (q, much, x, z) => { if (q.jolt > .55) return; q.jolt = 1; q.much = much; if (!(q.gaze > 0)) { q.gx = x; q.gz = z; } };
  const watch = (q, s) => { q.gaze = max(q.gaze, s); q.follow = true; }; // the car, wherever it goes
  // Momentum or a late sidestep can carry a clear landing through a corner.
  // Keep the part of this step along the wall. If already pressed against
  // it, don't force the person back out into the car.
  function alongWall(s) {
    const ex = s[2] - s[0], ez = s[3] - s[1], x = near_.x - s[0], z = near_.z - s[1], t = clamp((x * ex + z * ez) / (ex * ex + ez * ez || 1), 0, 1), nx = x - ex * t, nz = z - ez * t, d = hypot(nx, nz);
    const toward = (near_.x - at_.x) * nx + (near_.z - at_.z) * nz, left = d * max(0, d - BODY);
    if (toward <= left + d * 1e-10) return;
    if (near_.trim) {
      const f = left / toward;
      at_.x = near_.x + (at_.x - near_.x) * f; at_.z = near_.z + (at_.z - near_.z) * f;
      return;
    }
    at_.x += nx * (toward - left) / (d * d); at_.z += nz * (toward - left) / (d * d);
  }
  // on the way: along the line that folk.js knows, picture by picture. Returns true while it lasts
  function moving(q, dt, P) {
    if (hypot(q.x - q.wx, q.z - q.wz) > .7) { q.act = 0; return false; } /* was put somewhere else */ if (q.bar > .12) { q.act = 0; q.bar = .05; q.calm = max(q.calm, .8); q.v = 0; watch(q, 1.5); return false; } /* the way out is shut, the car stands in it: they stop where they are */ const was = q.at; q.at += dt * q.rate; Folk.at(q, q.at, at_); near_.x = q.x; near_.z = q.z;
    q.x = at_.x; q.z = at_.z; near_.trim = false; City.near(near_.x, near_.z, alongWall);
    // A second face can undo the first slide. Shortening toward the start
    // keeps every previously satisfied wall constraint intact.
    if (q.x !== at_.x || q.z !== at_.z) { near_.trim = true; City.near(near_.x, near_.z, alongWall); }
    setAt(q, at_.x, at_.z);
    const T = Folk.span(q.act, q.an); if (q.to !== q.from) { const u = min(1, q.at / T); q.yaw = wrap(q.from + wrap(q.to - q.from) * u * u * u * (10 - 15 * u + 6 * u * u)); } if (q.w && q.mode === 'cross') q.u = clamp((q.x - q.w.x) * q.w.ux + (q.z - q.w.z) * q.w.uz, 0, q.w.len);
    if (q.act === 2 && was < .28 + q.an && q.at >= .28 + q.an) cries(q, 'land', min(1, q.far / 2)); q.fear = .3;
    // will it do? else once more, from where the feet are, and the car brakes
    const T1 = T / q.rate; let hit = -1; if (car.v > .12) for (let i = 0; i < FINE.length; i++) { const t = q.at / q.rate + FINE[i]; Folk.at(q, min(t, T1) * q.rate, at_); if (gapAt(FINE[i], at_.x, at_.z) - BODY < .03) { hit = FINE[i]; break; } }
    if (hit < 0 && car.v > 2 && (q.alarm > .6 || odd(q, -1))) for (let i = 0; i < FINE.length; i++) { const t = FINE[i]; if (t > soon(.5)) break; Folk.at(q, min(q.at / q.rate + t, T1) * q.rate, at_); if (gapAt(t, at_.x, at_.z) - BODY < .45) { car.wish = max(car.wish, .9); break; } } // it will do, but only just: the brake, once on, stays on until the car is past somebody it has frightened
    if (hit >= 0) { const t = hit; if (t < soon(1.1)) wish(t, q); if (car.plans > 0 && (q.act === 1 ? q.at > (q.pram ? .55 : .16) && t < 1.2 : q.at > .28 + q.an + (t < .7 ? .03 : .16) && t < 1.4)) { car.plans--; if (escape(q, t, q.ux * 1.2, q.uz * 1.2) && (!BEST.hit || t < .5 && q.act === 2)) begin(q, BEST.kind, BEST.ux, BEST.uz, BEST.far, q.yaw, BEST.rate, 1); } }
    if (hit >= 0 && hit < .4) slip(q, dt); if (q.act && q.at > T + .02) { const jumped = q.act === 2, urgent = q.alarm > .3; q.act = 0; if (urgent) after(q, jumped); } return true;
  }
  // the last tenths of a second: what is missing to the side is added to the stride or the flight, a little each picture, as long as there is ground
  const SPRINT = 8; // m/s, a hard run of a few steps
  function slip(q, dt) {
    if (car.v < .12) return; for (let i = 0; i < 10; i++) { const t = max(FINE[i], dt), u = min(SEE - 2, t / EACH), k = u | 0, o = k * 4, f = u - k, g = 1 - f; if (q.act) Folk.at(q, q.at + t * q.rate, at_); else { at_.x = q.x - sin(q.yaw) * q.v * t; at_.z = q.z - cos(q.yaw) * q.v * t; } if (gapAt(t, at_.x, at_.z) >= BODY + .05) continue;
      const fx = ROAD[o + 2] * g + ROAD[o + 6] * f, fz = ROAD[o + 3] * g + ROAD[o + 7] * f, dx = at_.x - ROAD[o] * g - ROAD[o + 4] * f, dz = at_.z - ROAD[o + 1] * g - ROAD[o + 5] * f, a = dx * fx + dz * fz, b = dx * fz - dz * fx, A = HALF[0] + BODY + .06 - abs(a), B = HALF[1] + BODY + .06 - abs(b), left = max(1.5, SPRINT - hypot(q.x - q.kx, q.z - q.kz) / dt) * dt; around(q); const sa = a >= 0 ? 1 : -1, sb = b >= 0 ? 1 : -1, ahead = (sin(car.dir) * fx + cos(car.dir) * fz) * sa * car.v, first = A < B * .6 && ahead < 2.5 ? 0 : 1; // off the end only if the car is not coming after them
      for (let n = 0; n < 4; n++) { const side = (n + first) & 1, back = n > 1 ? -1 : 1, d = side ? (back > 0 ? B : 2 * HALF[1] + 2 * BODY + .12 - B) : back > 0 ? A : 2 * HALF[0] + 2 * BODY + .12 - A, l = min(d, min(5.5, d / t) * dt, left), ux = side ? fz * sb * back : fx * sa * back, uz = side ? -fx * sb * back : fz * sa * back; if (n && d / t > 9 || !side && ahead * back > 4 || !foothold(q, q.x + ux * (l + .03), q.z + uz * (l + .03), .15) || !foothold(q, q.x + ux * d * .7, q.z + uz * d * .7, .15)) continue; q.x += ux * l; q.z += uz * l; q.wx = q.x; q.wz = q.z; q.ox += ux * l; q.oz += uz * l; q.px += ux * l; q.pz += uz * l; return; } return; }
  }
  const wish = (t, q) => { const v = car.v, d = max(.3, v * t - .2); car.wish = max(car.wish, clamp(v * v / (2 * d) / 6.5, .4, 1)); };
  const soon = t => max(t, car.v / 20 + .2); // seconds ahead at which braking has to begin: what the car needs to stop at 10 m/s2, and never less than t
  const odd = (q, i) => car.v > 1.5 && (abs(car.bend) > .3 || abs(sin(car.dir - car.yaw)) > .25 || i >= 0 && kerbed(q.x, q.z) && gapTo(i, q.x, q.z) < BODY); // not the way a car drives down its lane: turning hard, sliding, or coming on to the pavement at somebody who stands there. Then it brakes as soon as it has to, and does not wait for them
  // what follows: a breath, a look after the car, and what one thinks of it. This is San Francisco: many just look
  function after(q, jumped) { const m = rnd(); car.sore = 14; q.calm = (jumped ? 1.6 : .7) + rnd() * 1.9; watch(q, q.calm + 1 + rnd() * 1.5); q.last = max(q.last, 3); q.turnTo = rnd() < (jumped ? .8 : .35); q.say = jumped ? (m < .26 ? 1 : m < .38 ? 2 : m < .56 ? 3 : m < .72 ? 4 : HOLDS[q.who % 18] && m < .9 ? 5 : 0) : m < .10 ? 1 : m < .24 ? 3 : m < .30 ? 6 : 0; q.when = .25 + rnd() * .6; }
  const HOLDS = { 2: 1, 3: 1, 12: 1, 16: 1 }, LASTS = [0, 1.7, 1.5, 1.9, 2.1, 5.5, 1.6, 2.4, 1.9]; // who has a phone in hand; how long each gesture takes
  // a loud crash: heads turn to the place, some stop, some take a step nearer, some film
  function crashes(P) {
    const K = P.knocks; if (!K) return; if (car.knock < 0 || P.knock < car.knock) car.knock = P.knock; for (; car.knock < P.knock; car.knock++) { const k = K[car.knock % K.length], loud = max(abs(k.dv), abs(k.v) * .7); if (!(loud > 1.8) || k.what === 'kerb') continue; car.sore = 14; car.thrill = 0; SIGHT.x = k.x; SIGHT.z = k.z; SIGHT.t = min(40, 12 + loud * 2.5); for (const q of Sim.peds) if (q.say > 6) q.say = 0; const R = min(48, 7 + loud * 6); for (const q of Sim.peds) { if (!q.on || q.act) continue; const d = hypot(q.x - k.x, q.z - k.z); if (d > R || q.hush > 0 || q.gaze > 2 && !q.follow) continue; q.hush = .13 + d / 340 + rnd() * .22 + (q.phone ? .15 : 0); q.hx = k.x; q.hz = k.z; q.hk = loud * (1 - .6 * d / R); } }
  }
  function hushed(q, dt) { if ((q.hush -= dt) > 0) return; q.hush = 0; const d = hypot(q.hx - q.x, q.hz - q.z), near = 1 - min(1, d / 40), still = q.v < .1; q.follow = false; q.gx = q.hx; q.gz = q.hz; q.gaze = 1.8 + rnd() * 2 + q.hk * .45; if (q.hk > 2 && d < 4 + q.hk * 2.2) jolt(q, clamp(q.hk / 6, .35, 1), q.hx, q.hz); if (q.scene || q.line || q.pram || q.mode === 'cross' || q.mode === 'home') return; if (rnd() < (still ? .7 : .15 + .45 * near)) { q.calm = max(q.calm, q.gaze * (.6 + rnd() * .5)); q.turnTo = rnd() < .75; q.when = .4 + rnd() * 1.3; q.nearer = q.hk > 3 && d > 7 && rnd() < .3; q.say = HOLDS[q.who % 18] && q.hk > 2.5 && rnd() < .75 ? 5 : q.hk > 4 && d < 16 && rnd() < .18 ? 3 : 0; } }
  // two who are together: whoever goes first takes the other along by the arm
  function pull(q) { const o = q.lead || q.mate; if (!o || !o.on || o.act) return; const dx = o.x - q.x, dz = o.z - q.z; if (dx * dx + dz * dz > 1.7) return; q.tug = .6; q.tugs = -dx * cos(q.yaw) + dz * sin(q.yaw) > 0 ? 0 : 1; o.haz = max(o.haz, .001); o.pulled = Sim.t; }
  // standing there after a fright, or because something happened: turn round in small steps, then the gesture
  function standing(q, dt) { q.calm -= dt; q.when -= dt; W.go = 0; W.face = NaN; if (q.v > .05) return; const dx = q.gx - q.x, dz = q.gz - q.z, h = atan2(-dx, -dz), off = wrap(h - q.yaw); if (q.turnTo && q.gaze > .4 && q.when < .1) { q.turnTo = false; if (abs(off) > (q.sign === 5 ? .5 : .75)) { const l = hypot(dx, dz) || 1, D = q.nearer ? .55 : 0, ok = D && open(q.x + dx / l * D, q.z + dz / l * D) && crowded(q, q.x + dx / l * D, q.z + dz / l * D) < 1; const s = q.say, w = q.calm; begin(q, 1, dx / l, dz / l, ok ? D : 0, wrap(q.yaw + clamp(off, -2.6, 2.6) * .85), .86, .12); q.say = s; q.calm = w; q.when = .2; q.nearer = false; return; } }
    if (q.follow && q.fan > 0 && (q.sign === 5 || q.sign === 7) && !q.turnTo && q.when < -.25 && abs(off) > (q.sign === 5 ? .5 : 1.1)) { q.turnTo = true; q.when = 0; } /* the camera goes with the car, and the feet follow */
    if (q.say && q.when < 0 && !q.turnTo && abs(off) < 1.7) { q.sign = q.say; q.say = 0; q.since = 0; q.lasts = LASTS[q.sign] * (.9 + rnd() * .3); q.calm = max(q.calm, q.lasts * .85); if (q.sign === 1 && car.quiet <= 0) { car.quiet = 3; cries(q, 'hey', .8); } } }
  // the whole of it for one person: false if they may go on as they were. W is what they were about to do
  function wary(q, dt, P, r, base) {
    if (q.jolt > 0) q.jolt = max(0, q.jolt - dt / .95); if (q.tug > 0) q.tug -= dt; if (q.gaze > 0) { q.gaze -= dt; if (q.follow) { q.gx = P.x; q.gz = P.z; } } if (q.sign > 0 && (q.since += dt) > q.lasts) q.sign = 0; if (q.hush > 0) hushed(q, dt); if (q.act && moving(q, dt, P)) return true;
    if (q.bar > 0) { q.bar = max(0, q.bar - dt * .5); if (car.v > .05 && gapTo(3, q.x, q.z) < min(BODY + .04, gapTo(0, q.x, q.z) - .004)) car.wish = 1; } // bar: hemmed in, with the car right there. While it still comes nearer it brakes as hard as it can; standing, or going any other way, it is free
    const v = car.v, own = max(q.v, W.go > 0 ? min(W.go, base) * .8 : 0), h = W.go > 0 ? atan2(W.tx - q.x, W.tz - q.z) : 0, ux = W.go > 0 ? sin(h) : -sin(q.yaw), uz = W.go > 0 ? cos(h) : -cos(q.yaw), R = v * 2.6 + 6; q.ease = max(0, q.ease - dt);
    if (v < .12 || r > R) { q.haz = max(0, q.haz - dt * 2); if (r < 42) { hear(q, dt, P, r); admire(q, dt, P, r); } if (q.calm > 0) standing(q, dt); return false; }
    const m = BODY + .14, pram = q.pram, tm = reach(q.x, q.z, ux * own, uz * own, m), t2 = pram ? min(tm, reach(q.x - sin(q.yaw) * .8, q.z - cos(q.yaw) * .8, ux * own, uz * own, m + .3)) : tm, tc = t2;
    if (tc > 8) { q.haz = max(0, q.haz - dt * 2); if (q.mode === 'kerb' && v > 9 && q.ease <= 0 && !pram && q.v < .2 && r < v * 1.7 && shy(q, P)) return true; hear(q, dt, P, r); if (r > 5) admire(q, dt, P, r); // it goes by: how near?
      if (q.calm > 0) standing(q, dt); if (v > 4 && q.ease <= 0 && r < v * .8 + 4 && !pram) { const t = reach(q.x, q.z, ux * own, uz * own, m + .75); if (t < .75) { q.ease = 3.5 + rnd() * 3; const e = hypot(P.x - q.x, P.z - q.z) || 1; watch(q, 1.2 + rnd() * 1.6); jolt(q, clamp(.25 + v / 26 + car.loud * .3, .3, .9), P.x, P.z); if (!q.scene && !q.line && !q.held && q.mode !== 'cross' && rnd() < .55 && car.plans > 0) { car.plans--; if (escape(q, 9, 0, 0) && BEST.kind === 1 && BEST.far < .9) begin(q, 1, BEST.ux, BEST.uz, BEST.far, q.yaw, 1, .55); } } } return q.act > 0; }
    // it comes this way. Whoever pushes a pram is watchful and is given time: the car brakes early for them
    if (pram && tc < 1.9) wish(tc * .8, q); const slow = pram ? .25 : .32 + (q.i * 29 % 17) / 17 * .5 + (q.phone ? .38 : 0) + (q.scene || q.line ? .12 : 0), wake = q.fear > 0 ? .04 /* on their toes already */ : tc < .95 ? min(slow, .20 + (q.i * 13 % 7) / 60 + (q.phone ? .07 : 0)) : slow * (q.gaze > 0 && q.follow ? .4 : 1) * (1 - .35 * car.loud); if (!q.haz && tc < 9) q.haz = .001; if (Sim.t - q.pulled < .5) q.haz = max(q.haz, wake - .1); q.haz += dt; if (pram && tc > 2.6) return false; if (q.haz > wake * .45) watch(q, 1.4);
    const b = gapTo(HIT.i < 0 ? 0 : HIT.i, q.x + ux * own * tc, q.z + uz * own * tc), left = max(0, wake - q.haz), need = .22 + max(0, m - b) / 2.7; if (tc < soon(1.2) && (tc < left + need || tc < soon(0) && odd(q, HIT.i))) wish(tc, q); if (tc < .35) slip(q, dt); if (left > 0) return false;
    // standing still may be enough, or a quicker step
    if (own > .15) { if (reach(q.x, q.z, 0, 0, m + .12) > 8 && (!pram || reach(q.x - sin(q.yaw) * .8, q.z - cos(q.yaw) * .8, 0, 0, m + .3) > 8)) { W.go = 0; W.face = NaN; q.v = max(0, q.v - 6.5 * dt); if (tc < .9) { jolt(q, .7, P.x, P.z); q.calm = max(q.calm, .8); } return false; } if (tc > .9 && q.v > .5 && reach(q.x, q.z, ux * base * 1.55, uz * base * 1.55, m + .1) > 8) { W.go = base * 1.7; q.v = min(base * 1.65, q.v + 3.5 * dt); return false; } }
    if (v < 1.6 && gapTo(0, q.x, q.z) < BODY + .4 && q.bar > 0) { q.v = 0; W.go = 0; W.face = NaN; car.wish = 1; q.bar = max(q.bar, .05); return false; } // it crawls at them and there is no room: stand still, it stops
    if (car.plans <= 0) return false; car.plans--; const o = q.lead || q.mate, w = o && o.act && hypot(o.x - q.x, o.z - q.z) < 2.2 ? 1 : 0; if (escape(q, tc, w ? o.ux : 0, w ? o.uz : 0)) { if (BEST.hit) wish(tc, q); if (tc < 1.3 && !pram) jolt(q, BEST.kind === 2 ? .8 : .5, P.x, P.z); if (!pram && tc < 1.6) pull(q); begin(q, BEST.kind, BEST.ux, BEST.uz, BEST.far, q.yaw, BEST.rate, pram ? 0 : BEST.kind === 2 ? 1 : clamp(1.5 - tc * .5, .35, 1)); if (BEST.kind === 2 && car.quiet <= 0 && rnd() < .4) { car.quiet = 3; cries(q, 'hey', 1); } return true; } wish(tc, q); return false;
  }
  // somebody waits at the edge of the kerb and the car comes past fast and close: a look, and a step back from it. Then forward again
  function shy(q, P) {
    if (reach(q.x, q.z, 0, 0, BODY + 1.7) > 1.5) return false; q.ease = 5 + rnd() * 4; watch(q, 1.6 + rnd()); const w = q.w, s = q.e ? 1 : -1, ux = w.ux * s, uz = w.uz * s, D = .45 + rnd() * .25; if (rnd() < .2 || !open(q.x + ux * D, q.z + uz * D) || crowded(q, q.x + ux * D, q.z + uz * D) > .6) return false; jolt(q, .35, P.x, P.z); begin(q, 1, ux, uz, D, q.yaw, 1, .3); return true;
  }
  // The horn. Whoever is in front of the car hurries on or steps out of its way, whoever was about to walk into it waits, those at the kerb stay there, and the pavement looks round
  function called(P) {
    const fx = -sin(P.yaw), fz = -cos(P.yaw); for (const q of Sim.peds) { if (!q.on) continue; const r = hypot(q.x - P.x, q.z - P.z); if (r > 48) continue; if (rnd() > (r < 14 ? 1 : 1.3 - r / 44) * (q.phone && r > 7 ? .7 : 1) && !(q.mode === 'cross' && r < 30)) continue; q.ear = .16 + r / 340 + rnd() * .28 + (q.phone ? .15 : 0); }
  }
  function answer(q, P, base) {
    q.ear = 0; if (q.act || q.pram && q.mode !== 'cross') { watch(q, 1.2); return; } const fx = -sin(P.yaw), fz = -cos(P.yaw), dx = q.x - P.x, dz = q.z - P.z, r = hypot(dx, dz), al = dx * fx + dz * fz, la = dx * fz - dz * fx, vx = -sin(q.yaw) * q.v, vz = -cos(q.yaw) * q.v, out = (vx * fz - vz * fx) * (la >= 0 ? 1 : -1), way = 1.0 + BODY + .5, front = al > 1.5 && al < 26 + car.v * 2.2; // out: how fast they leave the car's path sideways
    watch(q, .9 + rnd() * 1.4); if (r < 8 && !q.pram) jolt(q, clamp(.62 - r * .05, .2, .55), P.x, P.z); if (q.mode === 'kerb') { q.nope = 2.2 + rnd() * 1.5; return; }
    if (front && abs(la) < way && !q.held) { if (q.v > .3 && (q.mode === 'cross' || abs(out) > .5)) { q.rush = 3.2; q.haste = 1.7; return; } // in its path and walking: quicker
      around(q); const s0 = la >= 0 ? 1 : -1; for (const s of [s0, -s0]) { const D = way + .12 - s * la; if (D > 1.9 || q.pram) continue; const ux = fz * s, uz = -fx * s; let ok = true; for (let e = .3; e <= D + .01; e += .25) if (!foothold(q, q.x + ux * e, q.z + uz * e)) { ok = false; break; } if (!ok || crowded(q, q.x + ux * D, q.z + uz * D) > 1) continue; begin(q, 1, ux, uz, D, q.yaw, 1.05, .3); q.calm = 1 + rnd(); return; } q.rush = 2.5; q.haste = 1.6; return; }
    if (front && q.mode === 'cross') { if (out < -.3 && abs(la) < 5.5 && abs(la) > way + .5 && !q.lead) { q.halt = min(2.4, .8 + al / max(3, car.v)); return; } q.rush = 2.5; q.haste = 1.5; return; }
    if (BEEP.much > 3 && r < 16 && rnd() < .16 && !q.scene && !q.line && !q.pram && !q.held && !q.fan) { q.calm = max(q.calm, 2.2); q.turnTo = true; q.when = .3 + rnd() * .4; q.say = rnd() < .6 ? 3 : 1; } // enough is enough
  }
  // a car that revs, slides or comes near is heard before it is seen. Phones make deaf, somebody at the kerb looks anyway
  function hear(q, dt, P, r) { if (q.act || q.gaze > 0) return; const L = car.loud, v = car.v, far = 7 + 27 * L + (q.mode === 'kerb' ? 14 : 0); if (r > far || v < .6 && L < .25) return; const p = ((.05 + 1.5 * L * L + (q.mode === 'kerb' && v > 2 ? .7 : 0)) * (1 - .6 * r / far) + (r < 5 && v > 3 ? .35 : 0)) * (q.phone ? .3 : 1) * (q.scene ? .5 : 1); if (rnd() < p * dt) watch(q, .7 + rnd() * 1.5 + L); }
  // A fine car that makes a show of itself: here and there somebody stops, turns after it and films, points it out to whoever is beside them, or throws an arm up. A few, never a crowd, and each only once in a while
  function admire(q, dt, P, r) {
    if (q.fan > 0) { q.fan -= dt; return; } const k = car.thrill; if (k < .35 || r > 42 || r < 3 || q.act || q.sign || q.say || q.pram || q.scene || q.line || q.held || q.hush > 0 || q.fear > 0 || q.mode === 'cross' || q.mode === 'in' || q.mode === 'out' || q.mode === 'pick' || Sim.fans > 2 || !kerbed(q.x, q.z)) return;
    const phone = HOLDS[q.who % 18]; if (rnd() > (phone ? .42 : .30) * k * (1 - .6 * r / 42) * dt) return; const m = rnd(), o = q.lead || q.mate || q.third; q.fan = 25 + rnd() * 30; Sim.fans += 1; q.calm = 2.6 + rnd() * 2.2; q.when = .15 + rnd() * .45; q.turnTo = true; q.nearer = false; q.say = phone ? 5 : m < .42 ? 7 : m < .62 ? 8 : 0; if (phone) q.calm = 6.2 + rnd() * 1.6; watch(q, q.calm + .8);
    if (o && o.on && !o.act && !o.sign && hypot(o.x - q.x, o.z - q.z) < 2.6) { o.fan = 20 + rnd() * 20; o.calm = max(o.calm, q.calm - .3); o.when = q.when + .5 + rnd() * .4; o.turnTo = true; watch(o, q.calm + rnd()); } // the other one looks where the arm points
  }

  // One person per call, in short functions: a phone's browser keeps short ones compiled, and numbers handed over in W make no garbage.
  const W = { far: false, tx: .5, tz: .5, go: .5, face: .5, turn: .5 }, V = [], me = { x: .5, z: .5, yaw: .5, len: 4.8, v: .5 }, SLIP = [0, .5, -.5, 1, -1, 1.5, -1.5], STEPS = [.35, .8, 1.3], CUT = [.3, .6, .9], ROUND = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; // W: where to, how fast, which way to face (NaN: no matter), how fast to turn
  Sim.fans = 0; Sim.pedStep = function (dt, P, speeds) { forecast(dt, P); { let n = 0; for (const q of Sim.peds) if (q.on && q.fan > 0 && q.calm > 0) n++; Sim.fans = n; } crashes(P); if (BEEP.call) called(P); farStep(dt, P); if ((roll -= dt) < 0) { roll = .6; scenes(P, false); } if (Sim.lines.length) counters(dt, P); const fx = -sin(P.yaw), fz = -cos(P.yaw); for (const q of Sim.peds) person(q, dt, P, speeds, fx, fz); Sim.care = car.wish > Sim.care ? min(car.wish, Sim.care + dt * 14) : max(car.wish, Sim.care - dt * 5); if (Sim.care < .01) Sim.care = 0; Sim.save = max(Sim.save || 0, Sim.care); if (window.Life && Life.show) Life.show(Sim.peds, P.x, P.z); };
  function person(q, dt, P, speeds, fx, fz) {
    if (!q.on) { if (q.leave && !q.cab && (q.out5 = (q.out5 || 0) + dt) > 1.3) { q.held = q.leave = false; q.out5 = 0; } /* has got into a car: free again once it has faded */ if (q.uniform && q !== COP.q && (q.off5 = (q.off5 || 0) + dt) > 1) { q.uniform = 0; q.off5 = 0; } q.home = null; if (!q.held && rnd() < .08) place(q, P, true); return; }
    const base = speeds[q.who % speeds.length] || 1.35, dx = q.x - P.x, dz = q.z - P.z, r = hypot(dx, dz), av = abs(P.speed), dirP = P.speed < 0 ? -1 : 1; const back = av > 3 ? dx * fx + dz * fz : 0; if ((r > (av > 3 ? 118 : 99) || back < -16 && r > NEAR && !q.lead && !shown(q.x, q.z, P) || av > 3 && r > NEAR && rnd() < dt * .7 && !street(dx, dz, P) && !shown(q.x, q.z, P)) && !q.held && !q.scene && !q.line) { place(q, P, true); return; } if (q.held && (q.scene || q.line || q.lead || q.mate)) { leaveScene(q); part(q); q.clip = null; }
    if (q.held && !q.home) { quit(q); q.home = [q.x, q.z, q.yaw]; q.mode = 'home'; q.v = 0; } if (!q.held && q.home) { q.home = null; place(q, P, true); return; }
    W.tx = q.x; W.tz = q.z; W.go = 0; W.far = r > 58; W.face = NaN; W.turn = 3.4; const cx = -sin(q.yaw), cz = -cos(q.yaw);

    // ---- where to, and how fast
    if (q.mode === 'home') { W.tx = q.home[0]; W.tz = q.home[1]; { const e = hypot(W.tx - q.x, W.tz - q.z), near = q === W_NEAR; if (e > (near ? .10 : .25)) W.go = near ? min(base * .55, .25 + e) : base; else W.face = q.home[2]; } }
    else if (q.mode === 'loop') round(q, dt, base);
    else if (q.mode === 'kerb') kerb(q, dt, base, P);
    else if (q.mode === 'cross') cross(q, base);
    else if (q.mode === 'scene') { const a = q.role; if (a.ring) { const g = atan2(q.x - a.cx, q.z - a.cz) + .5; W.tx = a.cx + sin(g) * a.ring; W.tz = a.cz + cos(g) * a.ring; W.go = base * .55; W.turn = 2.6; } else W.face = a.yaw; } // ring: on a call, round and round
    else if (q.mode === 'line') queue(q, dt, base);
    else if (q.mode === 'pick') pickup(q, dt, base);
    else if (q.mode === 'with') beside(q, base);
    else if (q.mode === 'in' || q.mode === 'out') { const o = q.door || q.L; if (q.mode === 'in') { W.tx = o.x; W.tz = o.z; } else { q.L.at(q.d, tmp); W.tx = tmp[0]; W.tz = tmp[1]; } W.go = base * .85; q.t += dt; if (hypot(W.tx - q.x, W.tz - q.z) < .4 || q.t > 9) { if (q.mode === 'in' && r > NEAR && (r > 82 || unseen(q.x, q.z, P))) { q.on = false; q.door = null; return; } q.door = null; q.mode = 'loop'; } }

    if (q.mode !== 'cross' && !q.held && q.mode !== 'scene' && !q.line && !(q.lead && q.lead.mode === 'cross') && q.fear <= 0 && !kerbed(q.x, q.z)) { if ((q.lost = (q.lost || 0) + dt) > 9 && unseen(q.x, q.z, P)) { q.lost = 0; place(q, P, true); return; } } else q.lost = 0; // could not find the way back to the pavement
    if (q.ear > 0 && (q.ear -= dt) <= 0) answer(q, P, base); if (q.rush > 0) { q.rush -= dt; if (W.go > 0) W.go = min(base * 1.8, max(W.go, base * q.haste)); } if (q.halt > 0) { q.halt -= dt; W.go = 0; } if (q.nope > 0) q.nope -= dt;
    meet(q, dt, cx, cz);
    if (W.go > 0) roundCars(q, dt, P, r);
    q.stuck = max(0, q.stuck - dt);
    // Nobody dithers: who has stopped stands for a moment, who is held up waits, looks for a free side and only then goes on. In danger none of this holds
    const calm = !(q.haz > 0) && !(q.rush > 0) && q.mode !== 'cross'; let waits = false; q.same = (q.same ?? 9) + dt; q.hold = max(0, (q.hold || 0) - dt);
    if (calm && W.go > 0) {
      if (W.go < .22 && q.hold === 0) q.hold = .8 + (q.i * 7 % 10) * .05;
      if (q.hold === 0 && q.v === 0 && !(q.st !== 'walk' && q.same < 1.2)) { const h = freeSide(q, atan2(q.x - W.tx, q.z - W.tz)); if (h === null) q.hold = .7 + (q.i * 3 % 10) * .05; else if (h !== 0) { q.bend = h; q.bent = .9; } }
      if (q.bent > 0) { q.bent -= dt; const y = atan2(q.x - W.tx, q.z - W.tz) + q.bend; W.tx = q.x - sin(y) * .8; W.tz = q.z - cos(y) * .8; } // round whoever stands there, for as long as a step or two takes
      if (q.hold > 0 || q.st !== 'walk' && q.same < 1.2) { waits = true; q.jam += dt; W.go = 0; W.face = NaN; }
    }

    // ---- the player's car
    if (wary(q, dt, P, r, base)) { if (r < 6) shove(q, P, fx, fz, dirP); return; } if (q.fear > 0) q.fear -= dt;

    // ---- turn, then move the way the body faces
    const go = W.go, turn = W.turn, ex = W.tx - q.x, ez = W.tz - q.z, el = hypot(ex, ez), h = go > 0 && el > .05 ? atan2(-ex, -ez) : W.face; let off = 0, spin = 0; q.quick = !calm || !!q.act; if (h === h) { off = wrap(h - q.yaw); if (q.quick) { q.yaw = wrap(q.yaw + clamp(off, -turn * dt, turn * dt) * min(1, .35 + abs(off))); q.spin = 0; } /* out of a car's way as fast as a body can */ else { const most = min(turn, 2); if (go > 0 || abs(off) > .1) spin = clamp(off * 4.2, -most, most); } }
    if (!q.quick) { q.spin = (q.spin || 0) + (spin - (q.spin || 0)) * min(1, dt * 9); q.yaw = wrap(q.yaw + q.spin * dt); } // a body turns at up to 115 degrees a second, and not at once
    const v = go * (abs(off) > 1.2 ? .0 : max(.25, cos(off))); q.v += clamp(v - q.v, -4 * dt, 2.2 * dt); if (go === 0 && q.v < .2) q.v = 0;
    if (go > 0 && q.v < .12) q.jam += dt; if (q.jam > 2.4 && q.mode === 'loop') { q.dir *= -1; q.side = 0; q.jam = -3; if (q.mate) q.mate.jam = 0; } else if (!waits && (q.v > .3 || go === 0)) q.jam = q.jam > 0 ? max(0, q.jam - dt) : min(0, q.jam + dt);
    if (q.v > .3) Sim.walked += dt; if (q.v > 0 && !advance(q, dt)) { if (q.v > .3) { Sim.rubbed += dt; if (Sim.onrub) Sim.onrub(q, 9, dt); } q.v = 0; q.stuck += dt * 2; if (calm) q.hold = max(q.hold, .7 + (q.i * 3 % 10) * .05); }
    if (r < 6) shove(q, P, fx, fz, dirP);
    let walking = q.v > (q.st === 'walk' ? .06 : .12); if (walking !== (q.st === 'walk') && q.same < .6 && q.v < .7) walking = !walking; /* pressed against others one treads on the spot rather than start and stop */ const st = walking ? 'walk' : 'idle'; if (st !== q.st) q.same = 0; q.st = st;
    if (CHAT[q.mode]) { // nor does anybody begin to talk and leave off again in the same breath
      q.said = (q.said ?? 9) + dt; if (walking) q.clip = null; if (q.clip !== q.worn) { if (!walking && q.same > .3 && q.said < 1.5) q.clip = q.worn; else { q.worn = q.clip; q.said = 0; } } } else { q.worn = q.clip; q.said = 9; }
    q.k = walking ? clamp(q.v / base, .2, 2.2) : 1; q.dodge = 0;
  }
  function round(q, dt, base) { // along the pavement round the block
    let lo = -9, hi = 9, l2 = -9, h2 = 9, blocked = false; for (let i = 0; i <= 6; i++) { if (i === 3) { l2 = lo; h2 = hi; } const b = band(q.L, Math.round(q.d + q.dir * i)); if (!b) { blocked = i > 0 && i < 4; if (blocked || i > 3) break; continue; } if (max(lo, b[0]) > min(hi, b[1])) { if (i < 2) { lo = b[0]; hi = b[1]; } else { if (i < 4) blocked = b[0] - hi > 1 || lo - b[1] > 1; /* over to that side in good time */ if (!blocked) { if (b[0] > hi) lo = hi; else hi = lo; } break; } } else { lo = max(lo, b[0]); hi = min(hi, b[1]); } }
    if (blocked && q.stuck <= 0) { q.dir *= -1; q.stuck = 2; if (!(q.idle > 0) && !(q.rush > 0)) q.idle = 1.5 + rnd() * 4.5; } /* the pavement ends: a look round before one turns back, not on the heel */ let want = clamp(q.off * q.dir + (q.side || 0), lo, hi); if (q.lane === undefined || abs(q.lane - want) > 2.2 || q.laneL !== q.L || q.laneD !== q.dir) q.lane = want; q.laneL = q.L; q.laneD = q.dir; q.lane += clamp((want - q.lane) * 3.5, -1.1, 1.1) * dt; want = q.lane = clamp(q.lane, l2, h2); /* sideways no faster than one drifts over while walking */ q.L.at((q.d + q.dir * 1.3 + q.L.len) % q.L.len, tmp); W.tx = tmp[0] + cos(tmp[2]) * want; W.tz = tmp[1] - sin(tmp[2]) * want;
    if (q.idle > 0) { q.idle -= dt; if (q.idle <= 0) q.talk = 0; if (q.mate) { W.face = atan2(q.x - q.mate.x, q.z - q.mate.z); q.clip = q.st !== 'walk' && q.same > .7 && (q.idle * .25 & 1) ? 'talk' : null; if (q.idle <= 0) q.clip = null; } return; } W.go = base * q.pace; if (hypot(W.tx - q.x, W.tz - q.z) < 1.75) { q.d += q.dir * dt * max(q.v, .3) * 1.02; if (q.d >= q.L.len) q.d -= q.L.len; if (q.d < 0) q.d += q.L.len; } if (rnd() < dt * .011) q.idle = 4 + rnd() * 13;
    if (!q.last && !q.mate && !q.pram) for (const o of q.L.shops) if (abs(o.d - q.d) < .4) { q.last = 5; if (rnd() < .2 && W.far) { q.mode = 'in'; q.door = o; q.t = 0; return; } break; }
    if (q.last) { q.last -= dt; if (q.last < 0) q.last = 0; } else for (const o of q.L.doors) if (abs(o.d - q.d) < .5) { q.last = 4; if (rnd() < .74) { q.lag = 0; q.mode = 'kerb'; q.w = o.w; q.e = o.e; q.slot = o.w.wait[o.e].length; o.w.wait[o.e].push(q); q.lat = .35 + rnd() * .6; q.t = 0; } break; }
  }
  function abreast(q, o, fx, fz, s) { // is there space beside the other one, here and for the next few steps? Asked four times a second; back beside only once it has been free for a while
    if ((q.ask = (q.ask || 0) - 1) > 0) return q.wide; q.ask = 14 + q.i % 5; let ok = true; for (const e of [.3, 1.1, 1.9, 2.7]) if (!open(o.x - fz * .72 * s + fx * e, o.z + fx * .72 * s + fz * e)) { ok = false; break; }
    if (ok) for (const p of Sim.peds) { if (p === q || p === o || !p.on || p.lead === o || p.mate === o || p === q.third) continue; const x = p.x - o.x + fz * .72 * s, z = p.z - o.z - fx * .72 * s, a = x * fx + z * fz; if (a > -.4 && a < 4.5 && abs(z * fx - x * fz) < .8 && o.v - (p.v || 0) * cos(p.yaw - o.yaw) > .3) { ok = false; break; } } // somebody comes towards this place, or stands in it: one lets them by behind the other
    q.free = ok ? (q.free || 0) + 1 : 0; return q.wide = ok && (q.wide || q.free > 3);
  }
  function beside(q, base) { // next to the other one, or a step behind where it is narrow
    const o = q.lead; if (!o || !o.on || o.held) { part(q); join(q); return; } const fx = -sin(o.yaw), fz = -cos(o.yaw), s = q.flank, wide = o.mode === 'cross' || abreast(q, o, fx, fz, s), a = wide ? (q.back ? .36 : .69 + own(q, 3) * .10) * s : 0, /* side by side, but never level */ late = (own(q, 4) + .25 * Math.sin(Sim.t * .23 + q.i)) * .5, b = q.back ? wide ? o.v * .5 - 1.0 : -1.8 : wide ? o.v * .5 + late : -.95; W.tx = o.x - fz * a + fx * b; W.tz = o.z + fx * a + fz * b;
    const e = hypot(W.tx - q.x, W.tz - q.z), al = (W.tx - o.v * .5 * fx - q.x) * fx + (W.tz - o.v * .5 * fz - q.z) * fz; if (o.v > .15) { W.go = clamp(o.v + al * .9, 0, base * 1.6); if (e < .12) W.go = o.v; W.tx += fx * .8; W.tz += fz * .8; /* one looks where the two are going, not at the spot beside the other */ q.clip = null; } else if (e > (q.v > 0 ? .2 : .6)) { W.go = min(base * .7, max(e, .3)); q.clip = null; } else { W.face = o.mode === 'loop' ? atan2(q.x - o.x, q.z - o.z) : o.yaw; q.clip = q.st !== 'walk' && q.same > .7 && o.mode === 'loop' && !(o.idle * .25 & 1) ? 'talk' : q.st !== 'walk' && q.same > .7 && o.mode === 'kerb' ? 'wait' : null; }
  }
  // Three in ten do not wait for the sign where the street is empty: a look both ways, and across. Only if nothing that drives gets there before they are over, with two seconds to spare, and never before the player's car, wherever it
  // could be by then: what it does next nobody knows
  const bold = q => !q.pram && !q.mate && !q.lead && own(q, 9) > .2;
  function dares(q, w, T, dt, P) {
    if (!bold(q) || w.len > 25) return false; q.look = (q.look ?? 1.2) - dt; if (q.look > 0) return false; q.look = .5 + rnd(); const L = T + 2, x = w.x + w.ux * w.len / 2, z = w.z + w.uz * w.len / 2;
    // Beyond the four seconds checked by safe(), use the direction of travel from forecast() even in a slide.
    { const dx = x - P.x, dz = z - P.z, r = hypot(dx, dz); if (r < 30 || car.v > .3 && r < max(9, car.v) * L * 1.2 && dx * sin(car.dir) + dz * cos(car.dir) > r * .5) return false; }
    for (const [k, s] of w.cars) { for (const c of k.cars) { const g = s - c.s; if (g > -c.len && g - c.len / 2 < max(c.v, 7) * L) return false; } for (const m of k.turn ? [k.from] : J.flatMap(j => j.mv.filter(m => m.to === k))) for (const c of m.cars) { const g = m.len - c.s + s; if ((m !== k.from || c.mv === k) && g < max(c.v, 7) * L) return false; } }
    watch(q, .8); return true;
  }
  function kerb(q, dt, base, P) { // waiting to cross
    const w = q.w, s = q.e ? -1 : 1, rx = -w.uz * s, rz = w.ux * s; // to the walker's right
    const i = w.wait[q.e].indexOf(q), a = (q.e ? w.len : 0) - s * (.2 + .85 * floor(i / 3) + (q.pram ? 1.2 : 0)), b = i % 3 === 0 ? .1 : i % 3 === 1 ? .85 : i % 3 === 2 ? -.65 : undefined; W.tx = w.x + w.ux * a + rx * b; W.tz = w.z + w.uz * a + rz * b; if (hypot(W.tx - q.x, W.tz - q.z) > .3 && (q.t < 6 || !kerbed(q.x, q.z)) && q.t < 25) { W.go = base * q.pace; q.t += dt; return; }
    W.face = atan2(-w.ux * s, -w.uz * s); const pace = base * clamp(w.len / 24, 1, 1.32), may = !w.sig || Sim.walkLeft(w.sig, w.ax) > w.len / pace + 1.5; if (!may) q.lag = .6 + 2.4 * (own(q, 6 + q.nth % 5) + .5) ** 1.5 + (q.phone ? .7 : 0); /* nobody steps off with the sign: a look, a breath, the phone put away */ else if (q.lag > 0) q.lag -= dt; if (!(q.nope > 0) && (may && !(q.lag > 0) || !may && dares(q, w, w.len / (base * 1.4) /* cross() hurries them */, dt, P)) && hypot(q.x - w.x - w.ux * (q.e ? w.len : 0), q.z - w.z - w.uz * (q.e ? w.len : 0)) < 2.2 && safe(w, q, P)) { q.mode = 'cross'; q.hurry = may ? pace / base : 1.5; /* keep the pace counted on in dares even if the sign changes */ const a = w.wait[q.e]; a.splice(a.indexOf(q), 1); w.on.push(q); q.u = q.e ? w.len : 0; q.way = s; } else if ((q.t += dt) > 110) { quit(q); q.mode = 'loop'; }
  }
  // somebody passes in front of the player's car that has stopped for them: now and then a hand goes up, seldom where a signal has stopped it
  function thank(q, w) { const dx = q.x - car.x, dz = q.z - car.z, a = -sin(car.yaw), b = -cos(car.yaw), al = dx * a + dz * b; if (al < 2.6 || al > 10 || abs(dx * b - dz * a) > 1.9) return; q.thx = w; if (q.sign || q.say || q.pram || q.act || rnd() > (w.sig ? .06 : .4)) return; q.sign = 6; q.since = 0; q.lasts = 1.35; watch(q, 1.5); }
  function cross(q, base) {
    const w = q.w, s = q.e ? -1 : 1, rx = -w.uz * s, rz = w.ux * s; if (car.v < .4 && q.thx !== w) thank(q, w);
    q.u = clamp((q.x - w.x) * w.ux + (q.z - w.z) * w.uz, 0, w.len); const left = q.e ? q.u : w.len - q.u, u = q.u + s * min(1.4, left + .3); const lat = min(q.lat, w.free); W.tx = w.x + w.ux * u + rx * lat; W.tz = w.z + w.uz * u + rz * lat; W.go = base * q.hurry; if (w.sig && left > 4 && Sim.walkLeft(w.sig, w.ax) < left / W.go) W.go = base * 1.5; if (left < .35) { const o = w['end' + (1 - q.e)]; quit(q); q.mode = 'loop'; q.L = o.L; q.d = o.d; q.dir = rnd() < .5 ? 1 : -1; q.last = 6; }
  }
  function meet(q, dt, cx, cz) { // other people: keep to the right, step round, or wait a moment
    let side = 0, room = 9, still = null; const jam = q.jam > .25, wide = jam ? .3 : .5, own = max(q.v, .35), walk = W.go > 0; if (W.go > 0) for (const o of Sim.peds) { if (o === q || !o.on || o === q.lead || o === q.mate || o === q.third || q.lead && o.lead === q.lead || q.line && o.line === q.line) continue; const ex = o.x - q.x, ez = o.z - q.z; if (ex > 5 || ex < -5 || ez > 5 || ez < -5) continue; const l = hypot(ex, ez); if (l > 5) continue; const a = ex * cx + ez * cz, b = -ex * cz + ez * cx, rel = own - (o.v || 0) * cos(o.yaw - q.yaw); if (a < -.1) continue; if (abs(b) < .95 && rel > .05) { const w = (1 - abs(b)) * (b > .08 || (b > -.08 && q.i > o.i && (o.v || 0) < .2) ? -1 : 1) * clamp((5 - l) / 2.2, 0, 1); if (abs(w) > abs(side)) { side = w; still = (o.v || 0) < .1 && (o.scene || o.line || o.idle > 0) ? o : null; } } if (abs(b) < wide) room = min(room, a - (q.pram || (o.pram && ex * sin(o.yaw) + ez * cos(o.yaw) > 0) ? 1.7 : .62)); }
    if (still && q.mode === 'loop') { // round somebody who stands there, on the side with more pavement
      const a = (still.x - q.x) * cx + (still.z - q.z) * cz, i = (q.d + q.dir * a + q.L.len) % q.L.len, b = band(q.L, Math.round(i)); q.L.at(i, tmp); if (b) { const u = (still.x - tmp[0]) * cos(tmp[2]) - (still.z - tmp[1]) * sin(tmp[2]), r = b[1] - u, l = u - b[0], to = r > l ? min(b[1], u + .78) : max(b[0], u - .78); q.side = (q.side || 0) + (to - q.off * q.dir - (q.side || 0)) * min(1, dt * 4); if (room < .5) W.go = min(W.go, max(.18, room * 2)); return; } }
    q.side = (q.side || 0) + (side * (q.mode === 'loop' ? q.dir : 1) * 2.1 - (q.side || 0)) * min(1, dt * 3); if (q.mode !== 'loop' && side) { W.tx += -cz * side * 1.4; W.tz += cx * side * 1.4; } if (room < .5) W.go = min(W.go, max(0, room * 2)); if (W.go === 0 && walk && q.v < .1) q.jam += dt * 2; if (jam && walk) W.go = max(W.go, .4);
  }
  function roundCars(q, dt, P, r) { // vehicles standing in the way: walk round the corner, or turn back
    V.length = 0; if (r < 9) { me.x = P.x; me.z = P.z; me.yaw = P.yaw; me.v = P.speed; V.push(me); } if (q.mode === 'cross') for (const c of Sim.cars) if (c.link && abs(c.x - q.x) + abs(c.z - q.z) < 18) V.push(c);
    for (const c of V) {
      const a = -sin(c.yaw), b = -cos(c.yaw), l = c.len / 2 + .42, w = halfW(c.type) + .42, tx = W.tx, tz = W.tz; let hit = false; for (const t of STEPS) { const g = hypot(tx - q.x, tz - q.z) || 1; if (inBox(q.x + (tx - q.x) / g * t, q.z + (tz - q.z) / g * t, c.x, c.z, a, b, l, w)) hit = true; } if (!hit) continue;
      let best = null; if (abs(c.v) < .6) for (const [m, n] of ROUND) { const x = c.x + a * (l + .25) * m + b * (w + .25) * n, z = c.z + b * (l + .25) * m - a * (w + .25) * n, y = hypot(x - q.x, z - q.z) + hypot(x - tx, z - tz); if ((!best || y < best[0]) && hypot(x - q.x, z - q.z) > .3 && open(x, z, q.mode === 'cross')) { let cut = false; for (const t of CUT) if (inBox(q.x + (x - q.x) * t, q.z + (z - q.z) * t, c.x, c.z, a, b, l - .1, w - .1)) cut = true; if (!cut) best = [y, x, z]; } }
      if (best) { W.tx = best[1]; W.tz = best[2]; } else { W.go = 0; if (q.mode === 'loop' && (q.stuck += dt * 2) > 2.5) { q.dir *= -1; q.stuck = 1.5; } }
    }
  }
  const CHAT = { loop: 1, with: 1, line: 1, pick: 1, kerb: 1 };
  function freeSide(q, y) { // from a stand: is there room for a step towards y, or else a little to one side? The turn away from y, or null
    const need = q.jam > .6 ? .40 : .52, w = q.i & 1 ? 1 : -1;
    for (const t of SLIP) { const x = q.x - sin(y + t * w) * .3, z = q.z - cos(y + t * w) * .3; if (!q.thru && gapFor(q, x, z) < BODY - .05 || !City.open(x, z) && City.open(q.x, q.z)) continue; let ok = true; for (const o of Sim.peds) if (o !== q && o.on && abs(o.x - x) < need && abs(o.z - z) < need) { const a = hypot(o.x - x, o.z - z); if (a < (o === q.mate || o === q.lead || o === q.third || q.lead && o.lead === q.lead ? .34 : need) && a < hypot(o.x - q.x, o.z - q.z)) { ok = false; break; } } if (ok) return t * w; }
    return null;
  }
  function advance(q, dt) { // one step; when a wall is in the way, slip along it. thru: between two parked cars
    const tight = q.thru ? -9 : min(BODY - .05, gapFor(q, q.x, q.z) + 1e-4), w = q.i & 1 ? 1 : -1, need = q.jam > .6 ? .40 : .52, keeps = q.lost === 0 && q.fear <= 0 && (q.mode === 'loop' || q.mode === 'with' && !(q.lead && q.lead.mode === 'cross')); // where it is narrow one squeezes past
    for (const t of SLIP) { const y = q.yaw + t * w, nx = q.x - sin(y) * q.v * dt * (t ? .8 : 1), nz = q.z - cos(y) * q.v * dt * (t ? .8 : 1); if (gapFor(q, nx, nz) < tight || keeps && !kerbed(nx, nz) || q.mode !== 'in' && q.mode !== 'out' && !City.open(nx, nz) && City.open(q.x, q.z)) continue; let ok = true; for (const o of Sim.peds) if (o !== q && o.on && abs(o.x - nx) < need && abs(o.z - nz) < need) { const a = hypot(o.x - nx, o.z - nz); if (a < (o === q.mate || o === q.lead || o === q.third || q.lead && o.lead === q.lead ? .34 : need) && a < hypot(o.x - q.x, o.z - q.z)) { ok = false; break; } } if (!ok) continue; q.x = nx; q.z = nz; if (t && q.v > .3) { Sim.rubbed += dt; if (Sim.onrub) Sim.onrub(q, t, dt); } if (t) { const left = q.quick ? 9 * dt : max(0, 2.1 - abs(q.spin || 0)) * dt; q.yaw = wrap(q.yaw + clamp(t * w, -left, left)); if (abs(t) > .5 && !q.quick) q.v = max(.25, q.v - 9 * dt); } /* along a wall the body follows, but not on top of the turn it is making; and nobody brushes along it at full pace */ return true; }
    return false;
  }
  const inCar = (x, z, P, fx, fz, g) => { const a = abs((x - P.x) * fx + (z - P.z) * fz) - HALF[0], b = abs((x - P.x) * fz - (z - P.z) * fx) - HALF[1]; return (a > 0 && b > 0 ? hypot(a, b) : max(a, b)) < g; };
  const setAt = (q, X, Z) => { const x = X - q.x, z = Z - q.z; q.ox += x; q.oz += z; q.px += x; q.pz += z; q.x = q.wx = X; q.z = q.wz = Z; };
  // Never inside the player's car. Nobody walks or jumps into it either: whose own step leads there stops short of it, along its side if that is free, and pressed to what is behind them if not. Only what is still missing then is a push
  function shove(q, P, fx, fz, dirP) {
    if (inCar(q.x, q.z, P, fx, fz, BODY)) { const m = hypot(q.x - q.kx, q.z - q.kz);
      if (m < .4 && !inCar(q.kx, q.kz, P, fx, fz, BODY)) { let X = q.kx, Z = q.kz; const ex = q.x - X, ez = q.z - Z, l = ex * fx + ez * fz, w = ex * fz - ez * fx; around(q); if (!inCar(X + fx * l, Z + fz * l, P, fx, fz, BODY) && foothold(q, X + fx * l, Z + fz * l, .13)) { X += fx * l; Z += fz * l; } else if (!inCar(X + fz * w, Z - fx * w, P, fx, fz, BODY) && foothold(q, X + fz * w, Z - fx * w, .13)) { X += fz * w; Z -= fx * w; } setAt(q, X, Z); q.bar += .05; }
      else push(q, P, fx, fz); }
    q.kx = q.x; q.kz = q.z;
  }
  const NUDGE = [.012, .025, .05, .08], FLAT = [.13, .06]; // flat: how thick somebody is who presses sideways to a wall, and flat against it
  const slack = (x, z) => { let g = 1; for (let i = 0; i < near_.n; i++) { const s = near_.seg[i]; g = min(g, near2(x, z, s[0], s[1], s[2], s[3])); } for (let i = 0; i < near_.m; i++) { const p = near_.post[i]; g = min(g, hypot(p[0] - x, p[1] - z) - p[2]); } return g; }; // from a point to the next wall or post
  const press = (q, x, z, g) => slack(x, z) >= g - .003 && !byCar(x, z, .1) && City.open(x, z) && abs(City.ground(x, z) - near_.y) < .42; // pressed against something, but no deeper than g, where they are leaning already
  function push(q, P, fx, fz) { // the car itself has come up to them: first a shuffle of a few centimetres, whichever way there is room, sideways between the car and what stands behind
    around(q); const g = slack(q.x, q.z), a = (q.x - P.x) * fx + (q.z - P.z) * fz, b = (q.x - P.x) * fz - (q.z - P.z) * fx, s = b >= 0 ? 1 : -1, u = a >= 0 ? 1 : -1, ca = abs(a) - HALF[0], cb = abs(b) - HALF[1], h0 = ca > 0 && cb > 0 ? atan2(fx * ca * u + fz * cb * s, fz * ca * u - fx * cb * s) : ca > cb ? atan2(fx * u, fz * u) : atan2(fz * s, -fx * s); // h0: straight away from its side
    for (const flat of FLAT) for (const d of NUDGE) for (let k = 0; k < 10; k++) { const h = h0 + (k + 1 >> 1) * (k & 1 ? 1 : -1) * PI / 8, X = q.x + sin(h) * d, Z = q.z + cos(h) * d; if (inCar(X, Z, P, fx, fz, BODY) || !press(q, X, Z, min(flat, g))) continue; q.leap = max(q.leap || 0, d); setAt(q, X, Z); q.bar += .02; return; }
    let D = 1e9, X = q.x, Z = q.z; const m = HALF[1] + BODY + .02, n = HALF[0] + BODY + .02; for (let i = 0; i < 6; i++) { /* the near side, pressed there, off either end; through to the other side never */ const A = i < 2 ? a : i < 4 ? u * n : -u * n, B = i < 2 ? s * m : i & 1 ? s * m : b, x = P.x + fx * A + fz * B, z = P.z + fz * A - fx * B, e = hypot(x - q.x, z - q.z); if (e < D && press(q, x, z, min(i ? .06 : .25, g))) { D = e; X = x; Z = z; } }
    if (D > .5) {
      X = P.x + fx * a + fz * s * m; Z = P.z + fz * a - fx * s * m;
      // Already beyond the bumper, but the sideways exit is shut. Keep its full corner
      // clearance and search along the end, nearest first, without crossing a wall.
      if (ca > 0 && cb < 0 && !City.open(X, Z)) {
        const out = hypot(ca, m - HALF[1]) - ca, limit = min(.5, m - abs(b)), room = min(.06, g);
        search: for (let i = 0; i <= 100; i++) {
          const across = (i + 1 >> 1) * (i & 1 ? -1 : 1) * .01, d = hypot(out, across);
          if (d >= limit) break;
          const dx = fx * u * out + fz * across, dz = fz * u * out - fx * across, x = q.x + dx, z = q.z + dz;
          if (!press(q, x, z, room) || crowded(q, x, z) >= 1) continue;
          for (let t = .01 / d; t < 1; t += .01 / d) if (!press(q, q.x + dx * t, q.z + dz * t, room)) continue search;
          X = x; Z = z; break;
        }
      }
    }
    q.leap = max(q.leap || 0, hypot(X - q.x, Z - q.z)); setAt(q, X, Z);
  }
  Sim.placeAll = P => { if (Sim.links) for (let i = 0; i < wanted + 2; i++) company(P, true); for (const q of Sim.peds) if (!q.held) { leaveScene(q); part(q); q.clip = null; q.on = false; } for (const L of Sim.lines) { L.on = false; L.q = []; L.at = []; if (hypot(L.x - P.x, L.z - P.z) < 90) fill(L, P); } scenes(P, true); for (const f of FAR) { f.on = false; f.q = null; for (let t = 0; t < 40 && !f.on; t++) settleFar(f, P, true); } for (const q of Sim.peds) q.far_ = null; for (const q of Sim.peds) if (!q.held && !q.on) place(q, P, false); };
}
if (typeof module !== 'undefined') module.exports = Sim;
