// Walls: what makes a house front more than a plane. Runs last, when every wall, shop, sign and mural stands, and looks at each wall that can be seen from the street the way a surveyor
// with a laser would: how far does the surface stand out at every hand's breadth (scan). From that it knows by itself, for hand-made and ordinary houses alike, where the openings are, what is bare
// wall, how the ground runs, and what is taken by signs, shops and pictures. Then it hangs up what is missing: sills, lintels, footings, downpipes, meters, vents, lamps, cables, anchor plates.
//
//   Walls.gather(d, kit, bufs)  generator, after Buildings.landmarks: every triangle that stands on, in or before a wall that can be seen from the street, copied out of the city's buffers
//   Walls.dress()               generator, any time later (City.more): scans each wall and hangs things on it. The city is on its way by then, so nobody waits for this half
//
// Everything goes into the material "fine": like "plain", but it dissolves between FAR[0] and FAR[1] metres (city.js), and main.js leaves out the squares beyond. So it costs nothing where a
// phone could not show it, and cannot shimmer there.
//
// All of it is GUESS: which house has its meter where nobody has written down. The kinds and their sizes are those of San Francisco (data/out_deep_walls.md). It never covers an opening, a sign, a
// mural, a shop or an awning, nothing stands out more than 35 cm, and walls, collisions and lettering stay as they are.
const Walls = {}; window.Walls = Walls;
{
  Walls.FAR = [40, 54];
  const CE = .125, HIGH = 13, NONE = -9, G8 = 8; let K, B, F, r, g0, out; // kit, buffer, the wall at hand, its random numbers
  const stream = s => { s = (Math.abs(s * 7919 | 0) % 2147483646) + 1; const f = () => (s = (s * 16807) % 2147483647) / 2147483647; f(); f(); return f; }, sh = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)], pick = a => a[Math.min(a.length - 1, a.length * r() | 0)], mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
  const P = (u, y, o) => [F.x + F.tx * u + F.nx * o, y, F.z + F.tz * u + F.nz * o], quad = (a, b, c, d, col, col2) => { B.quad(a, b, c, d, col, undefined, col2 || col); out += 2; };
  // ---------- pieces. u along the wall, y height, o out from its line, all in metres
  // a block without its back; the sides are darker where they meet the wall. skip: letters of sides nobody sees
  function block(u0, u1, y0, y1, o0, o1, c, skip = '') {
    quad(P(u0, y0, o1), P(u1, y0, o1), P(u1, y1, o1), P(u0, y1, o1), c); if (!skip.includes('t')) quad(P(u0, y1, o1), P(u1, y1, o1), P(u1, y1, o0), P(u0, y1, o0), sh(c, 1.05), sh(c, .84)); if (!skip.includes('b')) quad(P(u0, y0, o0), P(u1, y0, o0), P(u1, y0, o1), P(u0, y0, o1), sh(c, .42), sh(c, .62));
    const side = (u, s) => { const k = B.p.length / 3, n = [F.tx * s, 0, F.tz * s], i = s > 0 ? [[y0, o1], [y0, o0], [y1, o0], [y1, o1]] : [[y0, o0], [y0, o1], [y1, o1], [y1, o0]]; for (const [y, o] of i) B.v(...P(u, y, o), ...n, 0, 0, sh(c, o === o1 ? .92 : .62)); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); out += 2; }; if (!skip.includes('l')) side(u0, -1); if (!skip.includes('r')) side(u1, 1);
  }
  const plate = (u0, u1, y0, y1, o, c, c2) => quad(P(u0, y0, o), P(u1, y0, o), P(u1, y1, o), P(u0, y1, o), c, c2), tube = (a, b, rad, c, n = 5, rad2 = rad, cap = false) => { K.cyl(B, P(...a), P(...b), rad, rad2, n, c, cap); out += n * (cap ? 3 : 2); };
  const run = (L, rad, c, n = 4) => { for (let i = 1; i < L.length; i++) tube(L[i - 1], L[i], rad, c, n); };
  const STEEL = [138, 142, 142], GALV = [160, 164, 163], DARK = [44, 46, 48], BRASS = [150, 118, 62], RED = [150, 36, 30], ZINC = [118, 122, 122];

  // ---------- the scan
  let nu = 0, ny = 0, yb = 0, D = new Float32Array(0), M = new Uint8Array(0), C = new Uint32Array(0), cov = new Uint8Array(0), VU, VY, VN, LU, LY, NU, NY_; // out from the line, what is there (0 nothing, 1 bare wall, 2 wall in a picture, 3 glass, 4 something else), its colour, something hangs before it
  // rounding without Math.floor, which is slow: the first whole number from v on, the last one up to v, both from 0; and a row's ends moved in to v
  const first = v => { if (v <= 0) return 0; const t = v | 0; return t < v ? t + 1 : t; }, last = v => v < 0 ? -1 : v | 0;
  const later = (l, h, v) => v <= l ? l : v > h ? h + 1 : v | 0, sooner = (l, h, v) => v >= h ? h : v < l ? l - 1 : v | 0;
  const outside = (a, b) => a < -1e-4 || b < -1e-4 || a + b > 1.0001; // the shares of two corners of a triangle: does the point lie beside it?
  // the corner colour of a wall is only a factor for the picture on it (Tex.tint). What hangs there is painted in the colour one sees: the two multiplied
  const seenAs = (v, r) => Math.min(255, (v & 255) * r[0]) | Math.min(255, (v >> 8 & 255) * r[1]) << 8 | Math.min(255, (v >> 16 & 255) * r[2]) << 16 | v & 0xff000000;
  const refOf = n => { const p = /^f_/.test(n) ? n.split('_')[1] : n === 'groundb' ? 'brick' : n === 'ground' ? 'flat' : '', r = p && Tex.ref && Tex.ref(p); return Array.isArray(r) ? r : null; };
  function scan(L, top) {
    nu = Math.max(1, Math.floor(F.L / CE)); ny = Math.max(1, Math.ceil((top - yb) / CE)); const n = nu * ny; if (D.length < n) { D = new Float32Array(n); M = new Uint8Array(n); C = new Uint32Array(n); cov = new Uint8Array(n); } D.fill(NONE, 0, n); M.fill(0, 0, n); cov.fill(0, 0, n); VN = 0; if (!VU) { VU = new Float32Array(6000); VY = new Float32Array(6000); NU = new Int16Array(6000); NY_ = new Int16Array(6000); LU = new Int16Array(4000); LY = new Int16Array(400); } LU.fill(-1); LY.fill(-1);
    const x0 = F.x, z0 = F.z, { tx, tz, nx, nz } = F, deep = D, what = M, tone = C, over = cov; // names of its own: far quicker in the loop below
    const ceiling = yb + (ny - .5) * CE; // the middle of the highest row
    for (let k = 0; k < L.length; k += 2) {
      const S = L[k], t = L[k + 1], p = S.P, t3 = t * 3, ya = p[t3 + 1], yb_ = p[t3 + 4], yc = p[t3 + 7]; if (ya > ceiling && yb_ > ceiling && yc > ceiling) continue;
      const xa = p[t3] - x0, za = p[t3 + 2] - z0, xb = p[t3 + 3] - x0, zb = p[t3 + 5] - z0, xc = p[t3 + 6] - x0, zc = p[t3 + 8] - z0;
      const ua = xa * tx + za * tz, ub = xb * tx + zb * tz, uc = xc * tx + zc * tz, det = (ub - ua) * (yc - ya) - (uc - ua) * (yb_ - ya); if (det < 1e-5 && det > -1e-5) continue;
      const u0 = ua < ub ? ua < uc ? ua : uc : ub < uc ? ub : uc, u1 = ua > ub ? ua > uc ? ua : uc : ub > uc ? ub : uc, v0 = ya < yb_ ? ya < yc ? ya : yc : yb_ < yc ? yb_ : yc, v1 = ya > yb_ ? ya > yc ? ya : yc : yb_ > yc ? yb_ : yc;
      const i0 = first(u0 / CE - .5), i1 = Math.min(nu - 1, last(u1 / CE - .5)), j0 = first((v0 - yb) / CE - .5), j1 = Math.min(ny - 1, last((v1 - yb) / CE - .5)); if (i1 < i0 || j1 < j0) continue;
      const oa = xa * nx + za * nz, ob = xb * nx + zb * nz, oc = xc * nx + zc * nz;
      const kind = S.kind(t, S.C[t], S), col = S.ref ? seenAs(S.C[t], S.ref) : S.C[t]; if (kind === 1 && VN < 5990) for (let e = 0; e < 3; e++) { const u = e ? e > 1 ? uc : ub : ua, y = e ? e > 1 ? yc : yb_ : ya, i = Math.floor(u / CE) + 2, j = Math.floor((y - yb) / CE) + 2; if (i < 0 || j < 0 || i > 3999 || j > 399) continue; VU[VN] = u; VY[VN] = y; NU[VN] = LU[i]; LU[i] = VN; NY_[VN] = LY[j]; LY[j] = VN++; }
      // across a row the shares of the corners change by fixed steps
      const da = (yc - ya) / det, ea = (uc - ua) / det, db = (yb_ - ya) / det, eb = (ub - ua) / det, sb = ob - oa, sc = oc - oa, m = da - db, ia = 1 / da, ib = 1 / db, im = 1 / m;
      for (let j = j0; j <= j1; j++) {
        const dy = yb + (j + .5) * CE - ya, a0 = -ea * dy, b0 = eb * dy; let l = i0, h = i1; // the part of the row that can lie inside, a cell more on each side
        if (h - l > 15) {
          const w0 = 1.0001 - a0 - b0;
          if (da > 1e-9) l = later(l, h, ((-1e-4 - a0) * ia + ua) / CE - 1.5); else if (da < -1e-9) h = sooner(l, h, ((-1e-4 - a0) * ia + ua) / CE + 1.5);
          if (db < -1e-9) l = later(l, h, ((b0 + 1e-4) * ib + ua) / CE - 1.5); else if (db > 1e-9) h = sooner(l, h, ((b0 + 1e-4) * ib + ua) / CE + 1.5);
          if (m < -1e-9) l = later(l, h, (w0 * im + ua) / CE - 1.5); else if (m > 1e-9) h = sooner(l, h, (w0 * im + ua) / CE + 1.5);
        }
        // the exact ends: a row of a triangle has no gaps, so what lies between them needs no test
        while (l <= h && outside(((l + .5) * CE - ua) * da + a0, b0 - ((l + .5) * CE - ua) * db)) l++;
        while (h >= l && outside(((h + .5) * CE - ua) * da + a0, b0 - ((h + .5) * CE - ua) * db)) h--;
        for (let i = l, c = j * nu + l; i <= h; i++, c++) {
          const du = (i + .5) * CE - ua, o = oa + sb * (du * da + a0) + sc * (b0 - du * db);
          if (o > .6) over[c] = 1; else if (o > deep[c]) { deep[c] = o; what[c] = kind; tone[c] = col; }
        }
      }
    }
  }
  const snap = (up, v, lo, hi) => { let b = v, d = CE * 1.02; const A = up ? VY : VU, W = up ? VU : VY, L = up ? LY : LU, N = up ? NY_ : NU, k = Math.floor((up ? v - yb : v) / CE + .01) + 2; for (let q = k - 1; q <= k + 1; q++) for (let i = q >= 0 && q < L.length ? L[q] : -1; i >= 0; i = N[i]) { const e = Math.abs(A[i] - v); if (e < d && W[i] > lo && W[i] < hi) { d = e; b = A[i]; } } return b; };
  // is this piece of wall bare and in one plane? Gives how far out it stands, or null
  const at = (u, y) => { const i = Math.floor(u / CE), j = Math.floor((y - yb) / CE); return i < 0 || j < 0 || i >= nu || j >= ny ? -1 : j * nu + i; };
  function bare(u0, u1, y0, y1, slack = .006, any) {
    if (u0 < 0 || y0 < yb) return null; const i0 = u0 / CE | 0, i1 = u1 / CE | 0, j0 = (y0 - yb) / CE | 0, j1 = (y1 - yb) / CE | 0; if (i1 >= nu || j1 >= ny) return null; // | 0: several times quicker than Math.floor, and called by the million
    const deep = D, what = M, over = cov, wide = nu; let lo = 9, hi = -9;
    for (let i = i0; i <= i1; i += Math.max(1, i1 - i0)) for (let c = j0 * wide + i, e = j1 * wide + i; c <= e; c += wide) if (over[c] || what[c] !== 1 && !any) return null; // most places fail at an edge
    for (let j = j0; j <= j1; j++) for (let c = j * wide + i0, e = j * wide + i1; c <= e; c++) {
      const v = deep[c]; if (over[c] || what[c] !== 1 && !(any && what[c] === 4 && v < .4)) return null;
      if (v < lo) lo = v; if (v > hi) hi = v; if (hi - lo > slack) return null;
    }
    return hi;
  }
  const take = (u0, u1, y0, y1) => { const i0 = Math.max(0, Math.floor(u0 / CE)), i1 = Math.min(nu - 1, Math.floor(u1 / CE)), j0 = Math.max(0, Math.floor((y0 - yb) / CE)), j1 = Math.min(ny - 1, Math.floor((y1 - yb) / CE)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cov[j * nu + i] = 1; };
  // a free place w wide and h high whose middle lies near u, foot between ya and yb
  const place = (u, w, h, y0, m = .06) => { const lim = Math.min(4, F.L * .3); for (let k = 0; k * .25 < lim; k++) for (const s of k ? [1, -1] : [1]) { const c = u + s * k * .25, o = bare(c - w / 2 - m, c + w / 2 + m, y0 - m, y0 + h + m); if (o !== null) return [c, o]; } return null; };
  const paint = c => { const v = C[c]; return [v & 255, v >> 8 & 255, v >> 16 & 255]; }, wallAt = (u, y) => { // the paint at this place, or beside it where there is a window: the colours of glass are no colours (Face.glass in buildings.js)
    const c = at(u, y); if (c < 0) return [150, 146, 138]; if (M[c] && M[c] !== 3) return paint(c); /* 0: the wall ends below, what lies in C there is the wall before */ const row = c - c % nu;
    for (let k = 1; k * CE < 5; k++) for (const q of [c - k, c + k]) if (q >= row && q < row + nu && M[q] === 1) return paint(q);
    return [118, 115, 108];
  };

  // does the house have a sill of its own there? The scan looks at every 12.5 cm and misses a slim one, so this looks at the pieces themselves: an upright face that stands before the wall (p) and holds the point
  const ledged = (u, y, p) => {
    const T = F.T;
    for (let i = 0; i < T.length; i += 2) {
      const P3 = T[i].P, k = T[i + 1] * 3, a = P3[k + 1], b = P3[k + 4], c = P3[k + 7]; if (Math.max(a, b, c) < y || Math.min(a, b, c) > y || Math.max(a, b, c) - Math.min(a, b, c) > .4) continue;
      let lo = 1e9, hi = -1e9, near = 1e9; for (let e = 0; e < 9; e += 3) { const X = P3[k + e] - F.x, Z = P3[k + e + 2] - F.z, w = X * F.tx + Z * F.tz, o = X * F.nx + Z * F.nz; if (w < lo) lo = w; if (w > hi) hi = w; if (o < near) near = o; }
      if (lo <= u && hi >= u && near > p + .02) return true;
    }
    return false;
  };
  // openings: patches that lie deeper than the wall round them. [left, right, foot, head, plane of the wall round it, round top, reaches the ground]
  const BIN = new Int32Array(200); let mark = new Uint8Array(0), Q = new Int32Array(0);
  function openings() {
    const n = nu * ny, O = [], w1 = nu - 1, w2 = n - nu; if (mark.length < n) { mark = new Uint8Array(D.length); Q = new Int32Array(D.length); } BIN.fill(0); let m = 0, base = 0; { const deep = D, what = M; for (let c = 0; c < n; c++) if (what[c] === 1) BIN[(deep[c] + 2) * 50 + .5 | 0]++; } for (let k = 0; k < 200; k++) if (BIN[k] > m) { m = BIN[k]; base = k / 50 - 2; }
    const lim = base - .05, deep = D, fresh = mark; for (let c = 0; c < n; c++) fresh[c] = deep[c] < lim ? 1 : 0; // 1: deeper than the wall and not looked at yet
    for (let s = 0; s < n; s++) {
      if (!mark[s]) continue;
      // fills the patch row by row: Q holds a cell of every stretch still to be looked at
      let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1, edge = false, a = 0, q = 1; Q[0] = s;
      while (q) {
        const c = Q[--q]; if (!mark[c]) continue;
        const j = c / nu | 0, row = j * nu; let l = c, h = c; while (l > row && mark[l - 1]) l--; while (h < row + w1 && mark[h + 1]) h++;
        mark.fill(0, l, h + 1); a += h - l + 1; if (l - row < i0) i0 = l - row; if (h - row > i1) i1 = h - row; if (j < j0) j0 = j; if (j > j1) j1 = j;
        if (l === row || h === row + w1 || l >= w2) edge = true;
        if (j) for (let k = l - nu; k <= h - nu; k++) if (mark[k] && (k === l - nu || !mark[k - 1])) Q[q++] = k;
        if (l < w2) for (let k = l + nu; k <= h + nu; k++) if (mark[k] && (k === l + nu || !mark[k - 1])) Q[q++] = k;
      }
      const w = (i1 - i0 + 1) * CE, h = (j1 - j0 + 1) * CE; if (edge || a * CE * CE / w / h < .78 || w < .45 || h < .4 || w > 8 || h > 7) continue; const g = F.ground((i0 + i1 + 1) / 2 * CE), foot = yb + j0 * CE < g + .3; let top = 0; for (let i = i0; i <= i1; i++) if (D[j1 * nu + i] < lim) top++;
      let u0 = i0 * CE, u1 = (i1 + 1) * CE, y0 = yb + j0 * CE, y1 = yb + (j1 + 1) * CE; const e0 = u0, f0 = u1; u0 = snap(0, u0, y0 - .3, y1 + .3); u1 = snap(0, u1, y0 - .3, y1 + .3); y0 = foot ? g : snap(1, y0, e0 - .3, f0 + .3); y1 = snap(1, y1, e0 - .3, f0 + .3); O.push({ u0, u1, y0, y1, w: u1 - u0, h: y1 - y0, foot, round: top * CE < w * .72 }); }
    return O;
  }

  // ---------- what hangs where
  const lampGoose = (u, y, o, c) => { block(u - .06, u + .06, y - .06, y + .06, o, o + .03, c); run([[u, y, o + .02], [u, y + .17, o + .10], [u, y + .16, o + .27], [u, y + .02, o + .33]], .013, c); tube([u, y + .02, o + .33], [u, y - .10, o + .33], .035, c, 8, .15); K.cyl(B, P(u, y - .101, o + .33), P(u, y - .10, o + .33), .13, .13, 8, [222, 214, 192]); out += 24; };
  const lampJar = (u, y, o, c) => { block(u - .055, u + .055, y, y + .12, o, o + .07, c); tube([u, y, o + .07], [u, y - .15, o + .07], .045, [214, 212, 198], 6, .04, true); tube([u, y + .015, o + .07], [u, y - .02, o + .07], .06, c, 6); };
  const lampBox = (u, y, o, c) => { block(u - .15, u + .15, y, y + .17, o, o + .13, c); quad(P(u - .13, y - .002, o + .02), P(u + .13, y - .002, o + .02), P(u + .13, y + .02, o + .134), P(u - .13, y + .02, o + .134), [214, 214, 202]); };
  const louvre = (u, y, w, h, o, c) => { block(u - w / 2, u + w / 2, y, y + h, o, o + .02, sh(c, .34), 'tblr'); for (const [a, b, p, q] of [[-w / 2 - .035, -w / 2, y - .035, y + h + .035], [w / 2, w / 2 + .035, y - .035, y + h + .035]]) block(u + a, u + b, p, q, o, o + .045, c); block(u - w / 2, u + w / 2, y + h, y + h + .035, o, o + .045, c, 'lr'); block(u - w / 2, u + w / 2, y - .035, y, o, o + .045, c, 'lr'); const n = Math.max(3, Math.min(6, Math.round(h / .09))); for (let i = 0; i < n; i++) { const a = y + h * i / n; quad(P(u - w / 2, a, o + .042), P(u + w / 2, a, o + .042), P(u + w / 2, a + h / n * .8, o + .021), P(u - w / 2, a + h / n * .8, o + .021), c, sh(c, .55)); } };
  const hood = (u, y, o, c) => { tube([u, y, o], [u, y, o + .09], .07, c, 5); quad(P(u - .10, y - .05, o + .17), P(u + .10, y - .05, o + .17), P(u + .10, y + .11, o), P(u - .10, y + .11, o), c, sh(c, .85)); for (const s of [-1, 1]) { const a = P(u + s * .10, y - .05, o), b = P(u + s * .10, y - .05, o + .17), e = P(u + s * .10, y + .11, o); s > 0 ? quad(b, a, e, e, sh(c, .7)) : quad(a, b, e, e, sh(c, .7)); } };
  function downpipe(u, o, top, c, head) { const g = F.ground(u) + .02, R = .05, a = o + R + .025; if (head) { block(u - .15, u + .15, top - .30, top - .06, o, o + .22, c); quad(P(u - .06, top - .46, o + .12), P(u + .06, top - .46, o + .12), P(u + .15, top - .30, o + .22), P(u - .15, top - .30, o + .22), sh(c, .8), c); top -= .4; } tube([u, g + .16, a], [u, top, a], R, c, 7); tube([u, g + .17, a], [u, g + .04, a + .10], R, c, 7); for (let y = g + .9; y < top - .3; y += 2.1) block(u - .085, u + .085, y, y + .035, o, a + R + .008, sh(c, .8)); take(u - .2, u + .2, g, top + .4); }
  function electric(u, o, g, high) { const n = 1 + (r() * 3 | 0), c = pick([[142, 146, 145], [122, 126, 126], [150, 150, 144]]); for (let i = 0; i < n; i++) { const m = u + (i - (n - 1) / 2) * .36, y = g + 1.25; block(m - .15, m + .15, y - .28, y + .28, o, o + .13, c); tube([m, y + .08, o + .13], [m, y + .08, o + .15], .092, sh(c, .7), 16, .088, true); tube([m, y + .08, o + .15], [m, y + .08, o + .195], .080, [206, 212, 210], 16, .066, true); plate(m - .042, m + .042, y + .09, y + .115, o + .1965, [44, 46, 48]); plate(m - .036, m + .036, y + .045, y + .06, o + .1965, [120, 40, 36]); /* a glass over a dial */ block(m - .10, m + .10, y - .22, y - .08, o + .13, o + .136, sh(c, .8), 'tblr'); } const y0 = g + 1.53, y1 = Math.min(high, g + 3.2 + r()); tube([u, y0, o + .04], [u, y1, o + .04], .024, ZINC, 5); tube([u, g + .1, o + .04], [u, g + .98, o + .04], .024, ZINC, 5); for (let y = y0 + .4; y < y1; y += 1.2) block(u - .05, u + .05, y, y + .02, o, o + .068, sh(ZINC, .8), 'lr'); }
  function gas(u, o, g) { const c = [150, 153, 150]; tube([u - .22, g, o + .09], [u - .22, g + .62, o + .09], .022, c, 5); tube([u - .22, g + .62, o + .09], [u + .22, g + .62, o + .09], .022, c, 5); tube([u + .22, g + .62, o + .09], [u + .22, g + .9, o + .02], .022, c, 5); tube([u - .01, g + .36, o + .03], [u - .01, g + .36, o + .20], .125, sh(c, 1.08), 16, .118, true); tube([u - .01, g + .36, o + .20], [u - .01, g + .36, o + .206], .075, [214, 214, 206], 16, .072, true); block(u - .10, u + .08, g + .42, g + .60, o + .06, o + .17, c); tube([u - .22, g + .50, o + .03], [u - .22, g + .50, o + .15], .06, sh(c, .9), 7, .06, true); }
  function standpipe(u, o, g) { const c = pick([RED, BRASS, RED]); block(u - .24, u + .24, g + .62, g + .98, o, o + .025, c === RED ? sh(RED, .8) : [168, 160, 140]); for (const s of [-.11, .11]) { tube([u + s, g + .80, o + .02], [u + s, g + .79, o + .17], .05, c, 8); tube([u + s, g + .79, o + .17], [u + s, g + .788, o + .21], .062, sh(BRASS, .95), 8, .062, true); } }
  const bell = (u, y, o) => { tube([u, y, o], [u, y, o + .07], .115, RED, 9, .10, true); block(u - .04, u + .04, y - .22, y - .13, o, o + .05, [206, 202, 190]); };
  const tie = (u, y, o, c, kind) => { if (kind) { const s = .15, a = [P(u - s, y, o + .025), P(u, y - s, o + .025), P(u + s, y, o + .025), P(u, y + s, o + .025)]; quad(...a, c); } else block(u - .10, u + .10, y - .10, y + .10, o, o + .022, c); block(u - .028, u + .028, y - .028, y + .028, o + .02, o + .06, sh(c, .85)); };
  function cable(y, a, b, o, c) { const n = 1 + (r() * 2 | 0); for (let i = 0; i < n; i++) { const m = Math.max(1, Math.round((b - a) / 3)), L = []; for (let k = 0; k <= m; k++) L.push([a + (b - a) * k / m, y - i * .05 - (k && k < m ? r() * .035 : 0), o + .012]); for (let k = 0; k < m; k++) { const [p, q] = [L[k], L[k + 1]], w = .011; quad(P(p[0], p[1] - w, o + .004), P(q[0], q[1] - w, o + .004), P(q[0], q[1], o + .024), P(p[0], p[1], o + .024), sh(c, .75)); quad(P(p[0], p[1], o + .024), P(q[0], q[1], o + .024), P(q[0], q[1] + w, o + .004), P(p[0], p[1] + w, o + .004), sh(c, 1.15)); } } const u = r() < .5 ? a + .1 : b - .1; block(u - .09, u + .09, y - .16, y + .10, o, o + .08, r() < .5 ? [92, 94, 94] : sh(c, 1.5)); }
  const small = (u, y, o) => { const k = r() * 3 | 0; if (k === 0) block(u - .06, u + .06, y, y + .24, o, o + .03, [176, 178, 176]); else if (k === 1) { block(u - .055, u + .055, y, y + .17, o, o + .05, DARK); block(u - .02, u + .02, y + .04, y + .08, o + .05, o + .054, [170, 170, 166], 'tblr'); } else block(u - .05, u + .05, y + .02, y + .13, o, o + .028, [40, 42, 44]); };

  function dress(q, f, near) { // gives back the openings it found
    const hung = Walls.hung = [], L = F.L, year = f.year || 0, old = year ? year < 1950 : /^f_p?brick|corr/.test(F.skin), top = Math.min(yb + ny * CE, F.top), O = openings(), S = Walls.stats, add = k => { S[k] = (S[k] || 0) + 1; const t = S.by || (S.by = {}); t[k] = (t[k] || 0) + out - was; was = out; }, high = Math.min(top - .3, g0 + 4.6), res = 'MSH'.includes(f.use || '-') && !!f.use, brick = /brick|^groundb/.test(F.skin), full = yb + ny * CE >= F.top - .3; let any = null, was = 0;
    // ledges: a sill where an opening ends in the bare wall, a drip or a steel angle over it
    const ledge = r() < .5 ? .075 : .06, head = brick ? (r() < .6 ? 1 : 0) : r() < .4 ? 2 : 0, own = r() < .35; for (const o of O) {
      const m = (o.u0 + o.u1) / 2; if (!o.foot && o.w < 6) { const p = bare(o.u0 + .13, o.u1 - .13, o.y0 - .22, o.y0 - .13, .02); if (p !== null && !ledged(m, o.y0 - .04, p)) { const c = own ? mix(wallAt(m, o.y0 - .2), [226, 220, 206], .45) : wallAt(m, o.y0 - .2), t = brick ? .085 : .07; block(o.u0 - .07, o.u1 + .07, o.y0 - t, o.y0 + .004, p, p + ledge, sh(c, 1.04)); take(o.u0 - .1, o.u1 + .1, o.y0 - .3, o.y0); add('sill'); } }
      if (head && !o.round && o.w < 5) { const p = bare(o.u0 + .13, o.u1 - .13, o.y1 + .14, o.y1 + .22, .02); if (p !== null) { const c = wallAt(m, o.y1 + .2); if (head === 1) block(o.u0 - .12, o.u1 + .12, o.y1 - .004, o.y1 + .012, p, p + .012, [70, 52, 44], 'lr'); else block(o.u0 - .09, o.u1 + .09, o.y1 + .02, o.y1 + .075, p, p + .05, sh(c, 1.03)); add('head'); } }
    }
    // footing: the strip of concrete every house stands on, level on top, where the ground runs away below it
    { const c0 = 1.4, gs = []; for (let u = 0; u <= L; u += .5) gs.push(F.ground(u)); let a = -1, o = 0, gap = 0; const lvl = Math.max(...gs), th = .10 + r() * .16, tone = mix(wallAt(L / 2, g0 + 1), [126, 122, 114], .55), ends = v => v < .4 || v > L - .4 || O.some(w => w.foot && Math.min(Math.abs(v - w.u0), Math.abs(v - w.u1)) < .4), flush = (e) => { if (a >= 0 && e - a > c0 && ends(a) && ends(e)) { // from a corner or a door to the next, never a plank in the middle of a wall
        block(a, e, Math.min(F.ground(a), F.ground(e)) - .25, Math.max(...gs.slice(Math.floor(a / .5), Math.ceil(e / .5) + 1)) + th, o, o + .022, tone, 'b'); add('foot'); } a = -1; };
      for (let u = .07; u < L - .06; u += CE) { const g = F.ground(u), p = bare(u, u + .01, g + .13, g + .42, .01); if (p === null || a >= 0 && Math.abs(p - o) > .008) { if (a >= 0 && gap < 6 && u < L - 1) { gap++; continue; } /* a pipe, a bracket: it goes on behind */ flush(u - .06 - gap * CE); gap = 0; if (p === null) continue; } else gap = 0; if (a < 0) { a = u - .06; o = p; } } flush(L - .06); }
    if (near > 1 && L < 4) return O;
    // rain water: from the parapet to the pavement
    if (full && top - g0 > 3.5 && r() < (old ? .8 : .35)) { const n = Math.max(1, Math.min(3, Math.round(L / 16))), c0 = r() < .65 ? 0 : r() < .5 ? GALV : [66, 62, 58]; for (let i = 0; i < n; i++) { const side = n === 1 ? (r() < .5 ? .45 : L - .45) : .45 + (L - .9) * i / (n - 1); for (let k = 0; k < 10; k++) { const u = side + (side < L / 2 ? 1 : -1) * k * .3, o = u > .3 && u < L - .3 ? bare(u - .13, u + .13, F.ground(u) + .13, top - .45, .13) : null; if (o === null) continue; downpipe(u, o, top - .12, c0 || sh(wallAt(u, g0 + 2), .8), r() < .6); add('pipe'); break; } } }
    // anchor plates: bolts through brick walls into the floors, after the city's law for old brick houses. In a row at each floor
    if (brick && old && top - g0 > 6 && (f.tie === undefined ? f.tie = r() < .55 ? 1 + (r() * 2 | 0) : 0 : f.tie)) { const c = pick([[58, 44, 38], [52, 54, 56], [96, 60, 46]]), step = 1.9 + r() * .7, fl = Math.max(3.2, Math.min(4.4, (F.top - g0) / Math.max(1, q.b[4]))); for (let y = g0 + fl; y < top - .5; y += fl) for (let u = step * .5; u < L; u += step) { const o = bare(u - .2, u + .2, y - .2, y + .2); if (o !== null) { tie(u, y, o, c, f.tie > 1); take(u - .2, u + .2, y - .2, y + .2); add('tie'); } } }
    // by the doors: a lamp over or beside them, a bell or a key box, a sign that nobody reads
    for (const o of O) if (o.foot && o.w > .7 && o.w < 5.2 && o.h > 1.8) { const lamp = pick([lampGoose, lampJar, lampBox, lampJar]), lc = pick([DARK, [84, 88, 88], [188, 188, 182]]), m = (o.u0 + o.u1) / 2, ly = o.y1 + .42; if (r() < .75) { let p = bare(m - .2, m + .2, ly - .2, ly + .25); if (p !== null) { lamp(m, ly, p, lc); take(m - .25, m + .25, ly - .25, ly + .3); add('lamp'); } else for (const s of [-1, 1]) { const u = s < 0 ? o.u0 - .4 : o.u1 + .4, y = Math.min(o.y0 + 2.35, o.y1); p = bare(u - .2, u + .2, y - .25, y + .25); if (p !== null) { lamp(u, y, p, lc); take(u - .25, u + .25, y - .3, y + .3); add('lamp'); if (r() < .5) break; } } }
      for (const s of r() < .5 ? [-1, 1] : [1, -1]) { const u = s < 0 ? o.u0 - .28 : o.u1 + .28, p = bare(u - .09, u + .09, o.y0 + 1.2, o.y0 + 1.6); if (p !== null) { small(u, o.y0 + 1.25, p); take(u - .1, u + .1, o.y0 + 1.2, o.y0 + 1.6); add('small'); break; } } }
    // the pipes of the fire brigade, once a house, and the bell
    if (near < 2 && !f.fdc && (q.b[4] >= 3 || q.area > 700) && L > 7) { const p = place(L * (.2 + r() * .6), .6, .5, F.ground(L / 2) + .55); if (p) { f.fdc = 1; standpipe(p[0], p[1], F.ground(p[0])); take(p[0] - .3, p[0] + .3, g0, g0 + 1.2); add('fdc'); const e = place(p[0] + .5, .3, .5, g0 + 2.7); if (e) { bell(e[0], g0 + 3.0, e[1]); take(e[0] - .2, e[0] + .2, g0 + 2.6, g0 + 3.3); add('bell'); } } }
    // meters stand where nobody looks: at the ends and in the lanes
    const lane = near > 0, want = L > 5 ? (lane ? .8 : .35) : .15; if (r() < want) { const p = place(r() < .5 ? 1.4 : L - 1.4, .9, 2.4, F.ground(L / 2) + .5); if (p) { electric(p[0], p[1], F.ground(p[0]), high); take(p[0] - .6, p[0] + .6, g0, high); add('electric'); any = p; } }
    if (r() < want * .8) { const p = place(r() < .5 ? 2.8 : L - 2.8, .7, .85, F.ground(L / 2) + .2); if (p) { gas(p[0], p[1], F.ground(p[0])); take(p[0] - .4, p[0] + .4, g0, g0 + 1.3); add('gas'); } }
    // air: louvres and hoods
    for (let i = 0, n = Math.round(L / 11 * (lane ? 1.5 : .8) + r()); i < n; i++) { const big = r() < .45, w = big ? .5 + r() * .5 : .25, h = big ? .35 + r() * .3 : .25, y = g0 + (r() < .5 ? .45 + r() * .5 : 2.7 + r() * 1.4), p = place(L * (.08 + r() * .84), w + .1, h + .1, y); if (!p) continue; const c = r() < .55 ? sh(wallAt(p[0], y), .9) : GALV; if (big) louvre(p[0], y + .05, w, h, p[1], c); else hood(p[0], y + .12, p[1], c); take(p[0] - w / 2 - .15, p[0] + w / 2 + .15, y - .1, y + h + .15); add('vent'); hung.push(['vent', p[0], y]); }
    // cables, stapled along the wall over the shop fronts
    if (L > 6 && r() < (lane ? .7 : old ? .5 : .12)) { let best = 0, by = 0, ba = 0, bo = 0; for (let y = g0 + 2.9; y < Math.min(top - .4, g0 + 5.4); y += .25) { let a = -1, o = 0; const end = e => { if (a >= 0 && e - a > best) { best = e - a; by = y; ba = a; bo = o; } a = -1; }; for (let u = .15; u < L - .1; u += .25) { const p = bare(u, u + .2, y - .1, y + .1, .02, 1); if (p === null || a >= 0 && Math.abs(p - o) > .15) end(u); if (p !== null) { if (a < 0) { a = u; o = p; } else o = Math.max(o, p); } } end(L - .15); } if (best > 3) { cable(by, ba + .1, ba + Math.min(best, 26) - .1, bo, pick([[40, 41, 43], [58, 58, 58], sh(wallAt(ba + 1, by), .8)])); add('cable'); } }
    // holes through the parapet where the roof sheds water when the drain is blocked
    if (full && top < g0 + HIGH - .5 && L > 7 && !f.scup) for (let i = 0, n = Math.round(L / 9); i < n; i++) { const u = (i + .5) * L / n, o = bare(u - .2, u + .2, top - 1.05, top - .75, .01); if (o === null) continue; block(u - .13, u + .13, top - 1.02, top - .80, o, o + .05, sh(wallAt(u, top - .9), .8), 'f'); plate(u - .11, u + .11, top - 1.0, top - .82, o + .02, [18, 18, 18]); add('scupper'); }
    // Long walls with hardly an opening. There are 48 of them on the streets one drives, up to 400 square metres each, and at real ones something has happened in ninety years: windows were filled in,
    // tags rolled over with whatever grey was in the bucket, wires led up in pipes. GUESS, all of it
    if (L > 15 && O.length < L / 8) {
      const row = r() < .55 && top - g0 > 4.6 ? g0 + 2.5 + r() * .9 : 0, ww = 1.0 + r() * .7, wh = 1.3 + r() * .5, gap = 4.4 + r() * 2.4, lost = r() * .5; // windows of one storey, in line, filled with block or board and painted along
      if (row) for (let u = gap * (.5 + r() * .4); u < L - 1.4; u += gap) { if (r() < lost) continue; const p = bare(u - ww / 2 - .16, u + ww / 2 + .16, row - .2, row + wh + .16); if (p === null) continue; const c = wallAt(u, row + wh / 2), a = u - ww / 2, b = u + ww / 2, y1 = row + wh, t = brick ? .86 + .1 * r() : .93 + .05 * r();
        plate(a, b, row, y1, p + .016, sh(c, t), sh(c, t * .97)); for (const [q, e, f, g] of [[a - .07, a, row, y1], [b, b + .07, row, y1], [a - .07, b + .07, y1, y1 + .09]]) block(q, e, f, g, p, p + .035, sh(c, 1.03)); block(a - .12, b + .12, row - .09, row, p, p + .08, sh(mix(c, [170, 166, 156], .3), 1.02)); take(a - .16, b + .16, row - .2, y1 + .16); add('filled'); }
      for (let i = 0, n = brick ? 0 : Math.round(L / 10 + r()); i < n; i++) { /* not on bricks: the joints would show through */ const w = .9 + r() * 2.2, h = .7 + r() * .8, u = L * (.06 + r() * .88), y = F.ground(Math.max(0, Math.min(L, u))) + .3 + r() * .45, p = place(u, w, h, y); if (!p) continue; const c = wallAt(p[0], y + h / 2), k = r() < .7 ? .84 + r() * .08 : 1.08 + r() * .05, t = mix(sh(c, k), [134, 129, 119], .10 + r() * .16), m = w * (.35 + r() * .3), d = .12 + r() * .22; // never one clean square: the second stroke went higher
        plate(p[0] - w / 2, p[0] - w / 2 + m, y, y + h, p[1] + .016, t); plate(p[0] - w / 2 + m, p[0] + w / 2, y + d * .6, y + h + d, p[1] + .016, sh(t, .985)); take(p[0] - w / 2, p[0] + w / 2, y, y + h + d); add('rolled'); }
      for (let i = 0, n = Math.round(L / 24 + r() * .8); i < n; i++) { const p = place(L * (.1 + r() * .8), .34, Math.min(3.6, top - g0 - 1.2), g0 + .9); if (!p) continue; const [u, o] = p, y = F.ground(u) + 1.25 + r() * .4, up = Math.min(top - .35, y + 2.4 + r() * 1.6), c = r() < .5 ? sh(wallAt(u, y + 1), .9) : GALV; block(u - .11, u + .11, y, y + .3, o, o + .10, c); tube([u, y + .3, o + .035], [u, up, o + .035], .017, c); for (let v = y + .8; v < up; v += 1.1) block(u - .035, u + .035, v, v + .025, o, o + .055, c, 'b'); block(u - .06, u + .06, up, up + .12, o, o + .07, c); take(u - .15, u + .15, y - .1, up + .15); add('conduit'); }
    }
    return O;
  }

  // ---------- doors and shutters. From across the street the picture on the leaf is enough; from close by it gets real slats, panels, rails, a sill and something to open it with.
  // Buildings.leaves tells where they hang (buildings.js), and all of it lies before the picture in the same colours, so that nothing is seen of the change
  const SILL = [150, 150, 146], IRON = [58, 60, 62], METAL = [126, 128, 126];
  // slats of 7.5 cm, each round like a real one: the light turns over it by its normals. The dark of the joint is painted into the foot of the slat; as a strip of its own it broke into dots at a few metres
  function slats(a, b, y0, y1, o, c) {
    const n = Math.max(1, Math.round((y1 - y0) / .075)), k = (y1 - y0) / n, rows = [[0, .036, -.45, sh(c, .40)], [.30, .038, 0, sh(c, .78)], [1, .016, .60, sh(c, .92)]];
    for (let i = 0; i < n; i++) {
      const j = B.p.length / 3; for (const [v, e, up, col] of rows) { const s = Math.sqrt(1 - up * up); for (const u of [a, b]) B.v(...P(u, y0 + (i + v) * k, o + e), F.nx * s, up, F.nz * s, 0, 0, col); }
      B.i.push(j, j + 1, j + 3, j, j + 3, j + 2, j + 2, j + 3, j + 5, j + 2, j + 5, j + 4); out += 4;
    }
  }
  const lever = (u, y, o, s) => { block(u - .025, u + .025, y - .11, y + .09, o, o + .012, METAL); tube([u, y, o + .01], [u, y, o + .055], .012, METAL, 4); tube([u, y, o + .05], [u + s * .12, y - .004, o + .05], .010, METAL, 4); block(u - .022, u + .022, y + .14, y + .184, o, o + .016, METAL, 'tblr'); };
  const sill = (a, b, y, o0, o1) => block(a, b, y - .02, y + .022, o0, o1, SILL, 'lr');
  // stiles and rails round fields [left, right, foot, head] cut out of a leaf
  function framed(a, b, y0, y1, fields, o, t, c) {
    const xs = [a, b], ys = [y0, y1]; for (const [p, q, e, f] of fields) { xs.push(p, q); ys.push(e, f); } const X = [...new Set(xs)].sort((p, q) => p - q), Y = [...new Set(ys)].sort((p, q) => p - q);
    for (let j = 0; j < Y.length - 1; j++) for (let i = 0, from = -1; i < X.length; i++) { const free = i < X.length - 1 && !fields.some(([p, q, e, f]) => X[i] >= p && X[i + 1] <= q && Y[j] >= e && Y[j + 1] <= f); if (free && from < 0) from = i; else if (!free && from >= 0) { plate(X[from], X[i], Y[j], Y[j + 1], o + t, c); from = -1; } }
    // the inner edges
    for (const [p, q, e, f] of fields) { quad(P(p, e, o + t), P(p, e, o), P(p, f, o), P(p, f, o + t), sh(c, .72)); quad(P(q, e, o), P(q, e, o + t), P(q, f, o + t), P(q, f, o), sh(c, .72)); quad(P(p, f, o), P(q, f, o), P(q, f, o + t), P(p, f, o + t), sh(c, .5)); quad(P(p, e, o + t), P(q, e, o + t), P(q, e, o), P(p, e, o), sh(c, 1.05)); }
  }
  function leafOf(q, o) { // o: how far out the picture really lies
    const { a, b, y0, y1, up } = q, w = b - a, h = y1 - y0, room = -o, dice = Math.abs(Math.sin((q.x + q.tx * a) * 41.3 + (q.z + q.tz * a) * 17.9) * 9973) % 1;
    if (q.kind === 'slat') {
      const c = q.c, open = up > 0, on = room < .12, g = on ? .10 : .06, box = open || h < 2 ? 0 : on ? .34 : Math.min(.30, h * .1), t = y1 - box, foot = y0 + (open ? 0 : .10);
      slats(a + g, b - g, foot, t, o, c); for (const [p, e] of [[a, a + g], [b - g, b]]) block(p, e, y0, t, o, o + (on ? .10 : .075), sh(c, .60), 'tb');
      if (box) { const d = on ? .34 : Math.min(.24, room - .03); block(a, b, t, y1, o, o + d, sh(c, .64), on ? '' : 'lrt'); for (let u = a + .02; u < b - .1; u += 1.2) block(u, u + .012, t, y1, o + d, o + d + .006, sh(c, .5), 'tblr'); }
      if (open) return .04; block(a + g, b - g, y0 + .015, foot, o, o + .055, sh(c, .66), 'lr'); block(a + g, b - g, y0 - .01, y0 + .016, o, o + .045, [30, 30, 30], 'lrt'); // the bar at the foot on its rubber
      for (const s of [-1, 1]) { const u = (a + b) / 2 + s * w * .27; block(u - .08, u + .08, y0 + .045, y0 + .075, o + .05, o + .085, IRON); } // to lift it by
      for (const [u, s] of [[a + g + .10, 1], [b - g - .10, -1]]) { block(u - .09, u + .09, y0 + .50, y0 + .55, o + .03, o + .066, METAL); tube([u + s * .05, y0 + .525, o + .06], [u + s * .05, y0 + .525, o + .10], .011, IRON, 5, .011, true); } // bolts that slide into the rails
      if (dice < .5) block(dice < .25 ? a + .005 : b - g + .005, (dice < .25 ? a + .005 : b - g + .005) + .05, y0 + 1.22, y0 + 1.36, o + (on ? .10 : .075), o + (on ? .12 : .10), [96, 98, 98]); // a key switch
      if (!on) sill(a, b, y0, o, Math.min(0, o + .5)); return .04;
    }
    if (q.kind === 'panel') { // the picture: 128 by 192, glass above, two fields below
      const c = sh(q.c, .93), U = v => a + w * v / 128, Y = v => y1 - h * v / 192, f = (p, e, r, m) => [U(p), U(p + r), Y(e + m), Y(e)], glass = f(14, 12, 100, 94), L = [f(14, 118, 46, 60), f(68, 118, 46, 60)];
      framed(a + .035, b - .035, y0 + .015, y1 - .035, [glass, ...L], o + .016, .024, c); for (const [p, r, e, m] of L) { const i = Math.min(.05, (r - p) * .2); block(p + i, r - i, e + i, m - i, o + .004, o + .028, sh(c, 1.02)); }
      for (const [p, r, e, m] of [[a, a + .04, y0, y1], [b - .04, b, y0, y1], [a, b, y1 - .045, y1]]) block(p, r, e, m, o, o + .065, sh(c, .8), 'tb'); const s = dice < .5 ? 1 : -1; if (w < 1.5) lever(s > 0 ? a + .11 : b - .11, y0 + 1.0, o + .04, s); else for (const k of [-1, 1]) lever((a + b) / 2 + k * .1, y0 + 1.0, o + .04, k);
      if (dice * 7 % 1 < .4) block(a + .06, b - .06, y0 + .03, y0 + .22, o + .038, o + .046, METAL, 'tblr'); sill(a, b, y0, o, Math.min(.02, o + .3)); return .04;
    }
    if (q.kind === 'glazed') { // a door of glass: something to pull it open with, and the sill
      const two = w > 1.35, s = dice < .5 ? 1 : -1; for (const u of two ? [(a + b) / 2 - .09, (a + b) / 2 + .09] : [s > 0 ? a + .10 : b - .10]) { tube([u, y0 + .82, o + .085], [u, y0 + 1.32, o + .085], .013, METAL, 5, .013, true); for (const y of [.88, 1.26]) tube([u, y0 + y, o], [u, y0 + y, o + .085], .009, METAL, 4); } sill(a, b, y0, o, Math.min(.02, o + .3)); return 0;
    }
    if (q.kind === 'steel' && q.board && w > 1.5) { const m = (a + b) / 2; leafOf({ ...q, b: m, s: -1 }, o); return leafOf({ ...q, a: m, s: 1 }, o); } // two leaves, their levers side by side
    if (q.kind === 'steel') { // a flush steel door without a picture
      const c = q.c, s = q.s || (dice < .5 ? 1 : -1); for (const [p, r, e, m] of [[a, a + .055, y0, y1], [b - .055, b, y0, y1], [a, b, y1 - .055, y1]]) block(p, r, e, m, o, o + .06, sh(c, .8), 'tb'); block(a + .06, b - .06, y0 + .02, y1 - .06, o, o + .03, c, 'b');
      lever(s > 0 ? a + .15 : b - .15, y0 + 1.02, o + .03, s); block(a + .09, b - .09, y0 + .04, y0 + .26, o + .03, o + .036, METAL, 'tblr'); sill(a, b, y0, o, 0); return .03;
    }
    if (q.kind === 'leaf') { // the plain steel door of the street picture, 1 m wide: a field above, louvres below
      const c = q.c, k = h / 2.25, U = v => a + w * v, l = [U(.12), U(.88), y0 + .49 * k, y0 + 1.09 * k], f = [U(.14), U(.86), y0 + 1.36 * k, y0 + 2.06 * k];
      framed(a + .05, b - .05, y0 + .015, y1 - .05, [l, f], o + .016, .024, c); block(f[0] + .05, f[1] - .05, f[2] + .05, f[3] - .05, o + .004, o + .030, sh(c, 1.02));
      for (let i = 0, n = 7, d = (l[3] - l[2]) / n; i < n; i++) { const y = l[2] + i * d; quad(P(l[0], y, o + .036), P(l[1], y, o + .036), P(l[1], y + d * .8, o + .018), P(l[0], y + d * .8, o + .018), c, sh(c, .5)); }
      for (const [p, r, e, m] of [[a, a + .055, y0, y1], [b - .055, b, y0, y1], [a, b, y1 - .055, y1]]) block(p, r, e, m, o, o + .08, sh(c, .78), 'tb'); lever(b - .13, y0 + 1.0 * k + .16, o + .04, -1);
      sill(a, b, y0, o, 0); return .04;
    }
    // the way in: post, door with a tall pane, side light, light above, as in the picture (2.5 m by 3 m)
    const U = v => a + w * v / 2.5, Y = v => y0 + (h - .02) * v / 3.03, c = [62, 52, 46], d = [92, 66, 50]; for (const [p, r, e, m] of [[0, .13, 0, 3.03], [1.19, 1.31, 0, 3.03], [2.37, 2.5, 0, 3.03], [0, 2.5, 2.24, 2.36], [0, 2.5, 2.87, 3.03]]) block(U(p), U(r), Y(e), Y(m), o, o + .07, sh(c, e ? 1.05 : .95), 'tb');
    framed(U(.17), U(1.17), Y(.02), Y(2.22), [[U(.30), U(1.04), Y(.42), Y(2.09)]], o + .016, .026, d); block(U(1.31), U(2.37), Y(0), Y(.54), o, o + .035, sh(c, 1.1)); tube([U(1.10), Y(.80), o + .10], [U(1.10), Y(1.35), o + .10], .014, METAL, 6, .014, true); for (const y of [.86, 1.29]) tube([U(1.10), Y(y), o + .03], [U(1.10), Y(y), o + .10], .010, METAL, 4);
    block(U(.20), U(1.14), Y(.03), Y(.22), o + .040, o + .048, METAL, 'tblr'); sill(a, b, y0, o, o + .30); return .04;
  }
  // Is this board a door? It must lie open to the eye: all of it as a leaf of steel or wood, or with panes on it as a door of glass
  function board(u, w, y0, y1, o) {
    let all = 0, bare_ = 0, glass = 0; for (const v of [-.28, 0, .28]) for (let y = y0 + .3; y < Math.min(y1 - .1, y0 + 2); y += CE) { const c = at(u + v * w, y); if (c < 0) return ''; all++; const e = D[c] - o; if (cov[c] || e < -.03 || e > .13) continue; if (M[c] === 3) glass++; else if (M[c] === 1 && e < .04) bare_++; }
    const beside = [-1, 1].some(s => [.12, .3].every(e => { const c = at(u + s * (w / 2 + e), y0 + 1.4); return c >= 0 && M[c] > 2 && Math.abs(D[c] - o) < .13; })); // a board that a pane follows at once is cladding, no door
    return bare_ > all * .85 && !beside ? 'steel' : glass > all * .35 && glass + bare_ > all * .8 ? 'glazed' : '';
  }
  let hang = null; // leaves by squares of 8 m
  function doorsOf(G) {
    if (!hang) { hang = new Map(); for (const q of Buildings.leaves || []) { const m = (q.a + q.b) / 2, k = Math.floor((q.x + q.tx * m) / 8) * 4096 + Math.floor((q.z + q.tz * m) / 8), l = hang.get(k); l ? l.push(q) : hang.set(k, [q]); } delete Buildings.leaves; }
    const W = F, near = new Set(), wallB = B; for (let u = 0; ; u += 4) { const v = Math.min(u, W.L), x = Math.floor((W.x + W.tx * v - W.nx) / 8), z = Math.floor((W.z + W.tz * v - W.nz) / 8); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of hang.get((x + i) * 4096 + z + j) || []) if (!q.done && q.nx * W.nx + q.nz * W.nz > .97) near.add(q); if (v === W.L) break; }
    const hung = []; for (const q of [...near].sort((p, q) => (p.kind === 'maybe') - (q.kind === 'maybe') || q.o - p.o)) {
      const m = (q.a + q.b) / 2, X = q.x + q.tx * m + q.nx * q.o - W.x, Z = q.z + q.tz * m + q.nz * q.o - W.z, u = X * W.tx + Z * W.tz, o = X * W.nx + Z * W.nz, w = q.b - q.a, h = q.y1 - q.y0, g = W.ground(Math.max(0, Math.min(W.L, u)));
      if (u < 0 || u > W.L || o > .5 || o < -7 || w < .6 || w > 9.5 || h < 1.6 && !q.up || h > 7 || q.y1 < g + 1.7 || q.y0 > g + (q.up ? 3 : .8)) continue; if (hung.some(e => Math.abs(e[0] - u) < (e[1] + w) / 2 - .1 && Math.abs(e[2] - o) < .5)) continue; if (q.kind === 'maybe') q.board = 1; if (q.board && !(q.kind = board(u, w, q.y0, q.y1, o))) { q.kind = 'maybe'; continue; } else if (!q.board && q.kind === 'steel') for (const e of near) if (e !== q && e.kind === 'steel' && e.x === q.x && e.z === q.z && Math.abs(e.o - q.o) < .02) { if (Math.abs(e.a - q.b) < .2) q.s = -1; if (Math.abs(e.b - q.a) < .2) q.s = 1; } /* two leaves of one opening: the levers meet */ q.done = 1; hung.push([u, w, o]);
      const c = at(u, q.y0 + h * .55), real = c >= 0 && M[c] && D[c] - o > -.06 && D[c] - o < .16 ? D[c] - o : 0, foot = Math.max(q.y0, q.up ? q.y0 : g - .02);
      F = new Buildings.Face(q.x + q.tx, q.z + q.tz, q.x, q.z); B = K.buf('fine', q.x + q.tx * m, q.z + q.tz * m); const lift = leafOf({ ...q, y0: Math.min(foot, q.y1 - .5) }, q.o + real); F = W; S_('leaf');
      for (let v = u - w / 2; v < u + w / 2; v += CE) for (let y = q.y0; y < q.y1; y += CE) { const e = at(v, y); if (e >= 0 && Math.abs(D[e] - o - real) < .06) D[e] += lift; } // what is sprayed on it lies on its slats
    }
    B = wallB;
  }
  const S_ = k => { const t = Walls.stats; t[k] = (t[k] || 0) + 1; };

  // tags, streaks and the rest that lies flat on a wall: lived.js, once everything hangs
  const depth = (u, y) => { const c = at(u, y); return c < 0 || !M[c] || D[c] < -1.2 ? null : D[c]; };
  let doors = null; // the garage doors by squares of 8 m
  function marks(G, openings, top) {
    if (!doors) { doors = new Map(); for (const q of Buildings.doors || []) if (q.kind === 'roll' && !q.open) { const k = Math.floor(q.x / 8) + ',' + Math.floor(q.z / 8); doors.has(k) ? doors.get(k).push(q) : doors.set(k, [q]); } }
    const gates = new Set();
    for (let u = 0; u < F.L + 4; u += 4) { const x = F.x + F.tx * Math.min(u, F.L), z = F.z + F.tz * Math.min(u, F.L), k = Math.floor(x / 8) + ',' + Math.floor(z / 8); for (const q of doors.get(k) || []) if (q.nx * F.nx + q.nz * F.nz > .99 && Math.abs((q.x - F.x) * F.nx + (q.z - F.z) * F.nz) < .3) gates.add(q); }
    Lived.face({ F, L: F.L, near: G.near, openings, hung: Walls.hung, r, g0, top, full: yb + ny * CE >= F.top - .3, bare, depth, colour: wallAt, P,
      gates: [...gates].map(q => ({ u: (q.x - F.x) * F.tx + (q.z - F.z) * F.tz, w: q.w, h: q.h, y: q.y, s: q.s })).filter(q => q.u > 1 && q.u < F.L - 1) });
  }

  let todo = null; // the walls and their triangles, between the two halves
  Walls.gather = function* (d, kit, bufs) {
    yield* Buildings.hung(kit); // all houses stand now
    K = kit; const t0 = performance.now(), S = Walls.stats = { faces: 0, tris: 0 }, facts = Buildings.facts || {}, none = {}, list = [], CX = 64, CZ = 64, CN = 128, cells = new Array(256 * CN).fill(null), square = (x, z) => { const a = x / G8 + CX, b = z / G8 + CZ; return a < 0 || b < 0 || a >= 256 || b >= CN ? -1 : (a | 0) * CN + (b | 0); }; // squares of 8 m, -512 to 1536 by -512 to 512
    // the streets as points, by squares of 8 m
    const road = new Array(256 * CN).fill(null), ways = d.lanes.map(L => L.slice(2)), main = ways.length; for (const [, L] of d.names) ways.push(...L); // the lanes traffic uses, and every alley
    for (const [w, L] of ways.entries()) for (let i = 0; i + 3 < L.length; i += 2) { const a = [L[i] / 100, L[i + 1] / 100], b = [L[i + 2] / 100, L[i + 3] / 100], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 5)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, c = square(x, z); if (c >= 0) (road[c] || (road[c] = [])).push([x, z, w < main ? 1 : 0]); } }
    const seen = (G, L) => { let best = 99; G.low = true; for (let u = Math.min(3, L / 2); u < L; u += 7) { const x = G.x + G.tx * u, z = G.z + G.tz * u; const mid = square(x, z); if (mid >= 0) for (let i = -5; i < 6; i++) for (let j = -5; j < 6; j++) { const l8 = road[mid + i * CN + j]; if (l8) for (let e = 0; e < l8.length; e++) { const p = l8[e], ax = p[0] - x, az = p[1] - z, o = ax * G.nx + az * G.nz, l = Math.hypot(ax, az); if (o > 1.5 && l < 36 && o > l * .25) { if (l < best) best = l; if (p[2] && l <= 32) G.low = false; } } } } return best; };
    for (const q of Buildings.list) { if (q.drop || q.gone || /^(tent|open|fuel|cal|park)$/.test(q.special || '')) continue; for (const e of q.b[8]) { const G = new Buildings.Face(e[0] / 100, e[1] / 100, e[2] / 100, e[3] / 100); if (G.L < 1.5) continue; const n = seen(G, G.L); if (n > (G.low ? 13 : 32)) continue; /* of the walls that only an alley sees, those that stand on it */ G.q = q; G.near = n < 17 ? 0 : n < 26 ? 1 : 2; if (e[4] !== 2 && G.near === 0) G.near = 1; G.top = q.top; G.k = e[4]; G.T = []; list.push(G); for (let u = 0; ; u += 4) { const v = Math.min(u, G.L), x = G.x + G.tx * v, z = G.z + G.tz * v; for (const [a, b] of [[0, 0], [G.nx, G.nz]]) { const k = square(x + a * 2, z + b * 2); if (k < 0) continue; const l = cells[k] || (cells[k] = []); if (!l.includes(G)) l.push(G); } if (v === G.L) break; } } } yield;
    // every triangle that stands on, in or before one of these walls
    const all = [...bufs].filter(([k]) => !/^(road|walk|paint|grass|leaf|wire|rails|wear|roof|fine)/.test(k)).map(([k, b]) => [k.split('|')[0], b]); for (const b of [window.Tech && Tech.buf, window.Posters && Posters.buf, window.Art && Art.buf, window.Ads && Ads.buf, window.Ads && Ads.bufR, window.Lots && Lots.sg, window.Lots && Lots.dc]) if (b) all.push(['sign', b]);
    const four = () => 4, KIND = n => /^f_.*_blank$/.test(n) ? () => 1 : /^(f_|groundb?$)/.test(n) ? () => 2 : n === 'plain' ? (i, c) => (c >>> 24) < 200 ? 3 : 1 : n === 'hero' ? (i, c, S) => { const u = S.t[i * 2], v = S.t[i * 2 + 1]; return u < .5 && v > .344 && v < .594 ? 1 : 3; } : four; let since = performance.now(), in_ = null;
    const rooms = new Map(); for (const q of Buildings.rooms || []) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) { const k = square(q.x + i * 8, q.z + j * 8); if (k >= 0) rooms.has(k) ? rooms.get(k).push(q) : rooms.set(k, [q]); } delete Buildings.rooms; // what stands in a room behind an open door belongs to no wall
    for (const [n, b] of all) { const I = b.i.a, p = b.p.a, nn = b.n.a, one = b.k || 127, N = b.i.length, C = new Uint32Array(b.c.a.buffer, 0, b.p.length / 3), uv = n === 'hero' ? b.t.a : null, src = { P: new City.Col(Float32Array, 288), C: new City.Col(Uint32Array), t: uv && new City.Col(), kind: KIND(n), n, ref: refOf(n), wall: /^f_|^ground|^plain|^hero/.test(n) }; let k0 = -1, l = null; // a copy: the buffers are gone when the walls are dressed
      for (let t = 0; t < N; t += 3) { const a = I[t] * 3, e = I[t + 1] * 3, c = I[t + 2] * 3, x = (p[a] + p[e] + p[c]) / 3, z = (p[a + 2] + p[e + 2] + p[c + 2]) / 3, k = square(x, z); if (k !== k0) { k0 = k; l = k < 0 ? null : cells[k]; in_ = k < 0 ? null : rooms.get(k); } if (!l || in_ && in_.some(q => Math.abs((x - q.x) * q.tx + (z - q.z) * q.tz) < q.w && (x - q.x) * q.nx + (z - q.z) * q.nz > -q.d && (x - q.x) * q.nx + (z - q.z) * q.nz < 0)) continue; let to = -1; for (let i = 0; i < l.length; i++) { const G = l[i], X = x - G.x, Z = z - G.z, o = X * G.nx + Z * G.nz; if (o < -1.9 || o > 2.6) continue; const u = X * G.tx + Z * G.tz; if (u < -.5 || u > G.L + .5 || Math.abs(nn[a] * G.nx + nn[a + 2] * G.nz) < .25 * one) continue; if (to < 0) { to = src.C.length; for (const v of [I[t], I[t + 1], I[t + 2]]) { src.P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); src.C.push(C[v]); if (uv) src.t.push(uv[v * 2], uv[v * 2 + 1]); } } G.T.push(src, to); } if (!(t & 16383) && performance.now() - since > 8) { yield; since = performance.now(); } } }
    for (const G of list) for (let i = 0; i < G.T.length; i += 2) { const s = G.T[i]; if (s.P instanceof City.Col) { s.P = s.P.a; s.C = s.C.a; if (s.t) s.t = s.t.a; } }
    S.sort = Math.round(performance.now() - t0); todo = { kit, list, facts };
  };
  // for clutter.js, between the two halves: the walls that can be seen from a street, and where one of them really stands at (u, y): [how far out from its line, what is there: 1 bare wall, 2 wall in a
  // picture, 3 glass, 4 something else, its colour], or null where nothing is drawn within half a metre of the line, or something else is drawn before it
  Walls.seen = () => todo ? todo.list : [];
  Walls.stands = (G, u, y) => {
    if (!G.near3) { // once a wall: its triangles near the ground, in the wall's own frame, with their extent and what they are
      const Q = G.near3 = [], top = G.ground(G.L / 2) + 5;
      for (let i = 0; i < G.T.length; i += 2) {
        const S = G.T[i], t = G.T[i + 1], p = S.P, k = t * 3; if (Math.min(p[k + 1], p[k + 4], p[k + 7]) > top) continue;
        const q = new Float64Array(14); for (let e = 0; e < 3; e++) { const x = p[k + e * 3] - G.x, z = p[k + e * 3 + 2] - G.z; q[e * 3] = x * G.tx + z * G.tz; q[e * 3 + 1] = p[k + e * 3 + 1]; q[e * 3 + 2] = x * G.nx + z * G.nz; }
        q[9] = Math.min(q[0], q[3], q[6]); q[10] = Math.max(q[0], q[3], q[6]); q[11] = Math.max(q[1], q[4], q[7]); q[12] = S.kind(t, S.C[t], S); q[13] = S.C[t]; Q.push(q);
      }
    }
    let best = null;
    for (const q of G.near3) {
      if (u < q[9] || u > q[10] || y > q[11]) continue;
      const du = q[3] - q[0], dy = q[4] - q[1], eu = q[6] - q[0], ey = q[7] - q[1], D = du * ey - eu * dy, a = u - q[0], b = y - q[1]; if (Math.abs(D) < 1e-6) continue;
      const v = (a * ey - eu * b) / D, w = (du * b - a * dy) / D; if (v < 0 || w < 0 || v + w > 1) continue;
      const o = q[2] + (q[5] - q[2]) * v + (q[8] - q[2]) * w; if (o >= .5) return null; if (o > -.5 && (!best || o > best[0])) best = [o, q[12], q[13]];
    }
    return best;
  };
  Walls.dress = function* () {
    if (!todo) return; const { kit, list, facts } = todo, S = Walls.stats, t0 = performance.now(); let since = t0; todo = null; K = kit;
    for (const G of list) {
      if (G.T.length < 4) continue; F = G; g0 = Math.max(F.ground(0), F.ground(F.L)); const low = Math.min(F.ground(0), F.ground(F.L), F.ground(F.L / 2)); yb = low - .3; const e = K.H; void e; const f = facts[G.q.id] ? Object.assign({ }, facts[G.q.id], G.q.wf) : G.q.wf || {}; G.q.wf = f; r = stream(G.x * 3.7 + G.z * 9.1 + G.L); { const m = new Map(); for (let i = 0; i < G.T.length; i += 2) { const S = G.T[i]; let n = 1; while (G.T[i + 2] === S) { i += 2; n++; } if (/^f_|^ground/.test(S.n)) m.set(S.n, (m.get(S.n) || 0) + n); } let b = 0; F.skin = 'plain'; for (const [n, v] of m) if (v > b) { b = v; F.skin = n; } }
      let top = 0; for (let i = 0; i < G.T.length; i += 2) { const s = G.T[i], t = G.T[i + 1]; if (s.wall) for (let q = 0; q < 3; q++) { const y = s.P[(t + q) * 3 + 1]; if (y > top) top = y; } } F.top = Math.min(top, G.top + 1.6); B = K.buf('fine', F.mx, F.mz); out = 0; scan(G.T, Math.min(F.top, g0 + (G.low ? 6 : HIGH))); /* a wall that only an alley sees is looked at as far as one sees it there */ const O = dress(G.q, f, G.near); doorsOf(G); if (window.Lived) marks(G, O, Math.min(F.top, yb + ny * CE)); S.faces++; S.tris += out; G.T = G.near3 = null; if (performance.now() - since > 8) { yield; since = performance.now(); }
    }
    S.ms = Math.round(performance.now() - t0); D = new Float32Array(0); M = cov = mark = new Uint8Array(0); C = new Uint32Array(0); Q = new Int32Array(0); VU = VY = doors = hang = null;
  };
}
