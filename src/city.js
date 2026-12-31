// Builds SoMa from city.json: ground, buildings, shops, streets, trees, street furniture.
// Frame: metres, +x toward 2nd St (north-east), +z toward King St (south-east), y up.
const City = {};
{
  const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  const H = s => hex(parseInt(s.slice(1), 16));
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shade = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

  // ---------- geometry buffers, one per material and map tile
  const TILE = 190;
  // Col: a list of numbers kept in a typed array that grows. Plain JS arrays took 8 to 16 bytes a number and made phones run out of memory.
  // It has push, length and slice like an array; read or write single numbers through .a (take .a afresh after a push, it may have moved).
  // Typed arrays free their memory only when the browser gets round to it, which is too late on a phone: City.free gives it back at once, where that is possible.
  const MOVES = City.MOVES = typeof ArrayBuffer.prototype.transfer === 'function'; City.free = b => { if (City.MOVES && b) { b = b.buffer || b; if (b.byteLength) try { b.transfer(0); } catch { } } };
  class Col {
    constructor(T = Float32Array, n = 96) { this.a = new T(n); this.length = 0; }
    room(n) { let c = this.a.length; if (n <= c) return; while (c < n) c = Math.ceil(c * (c < 60000 ? 2 : 1.4)) + 12; const T = this.a.constructor; if (City.MOVES) { this.a = new T(this.a.buffer.transfer(c * T.BYTES_PER_ELEMENT)); return; } const b = new T(c); b.set(this.a); this.a = b; }
    fit(n) { if (n <= this.a.length) return; if (City.MOVES) { this.a = new this.a.constructor(this.a.buffer.transfer(n * this.a.BYTES_PER_ELEMENT)); return; } const b = new this.a.constructor(n); b.set(this.a); this.a = b; }
    free() { City.free(this.a); this.a = null; this.length = 0; }
    push(p, q, r, s, t, u) { const n = arguments.length, o = this.length; if (o + n > this.a.length) this.room(o + n); const a = this.a; if (n === 3) { a[o] = p; a[o + 1] = q; a[o + 2] = r; } else if (n === 6) { a[o] = p; a[o + 1] = q; a[o + 2] = r; a[o + 3] = s; a[o + 4] = t; a[o + 5] = u; } else for (let k = 0; k < n; k++) a[o + k] = arguments[k]; return this.length = o + n; }
    trim() { if (City.MOVES && this.a.length > this.length * 1.05) this.a = new this.a.constructor(this.a.buffer.transfer(this.length * this.a.BYTES_PER_ELEMENT)); }
    get view() { return this.a.subarray(0, this.length); }
    slice(s, e) { return Array.from(this.view.subarray(s, e)); }
    [Symbol.iterator]() { return this.view[Symbol.iterator](); }
  }
  City.Col = Col; // paint.js takes the text of Col and free into a worker: they may use City, but nothing else from here
  City.freeBuf = B => { if (B.cooked) { B.q = null; return; } for (const k of 'pntci') B[k].free(); };
  const UNIT = [0, 0, 1, 1]; class Buf {
    constructor(fine, bare) { this.bare = !!bare; /* a material without a picture: its places in one are not kept */ this.p = new Col(); this.k = fine ? 1 : 127; /* normals are kept in bytes, as the graphics chip gets them; fine: as they are, for shops.js, which looks up walls by them */ this.n = new Col(fine ? Float32Array : Int8Array); this.t = new Col(Float32Array, 64); this.c = new Col(Uint8Array, 128); this.i = new Col(Uint32Array, 48); }
    v(x, y, z, nx, ny, nz, u, w, c) {
      const P = this.p, N = this.n, T = this.t, K = this.c, o = P.length, q = o / 3, k = q * 4; if (o + 3 > P.a.length) P.room(o + 3); if (o + 3 > N.a.length) N.room(o + 3); if (!this.bare && q * 2 + 2 > T.a.length) T.room(q * 2 + 2); if (k + 4 > K.a.length) K.room(k + 4);
      let a = P.a; a[o] = x; a[o + 1] = y; a[o + 2] = z; a = N.a; if (this.k === 1) { a[o] = nx; a[o + 1] = ny; a[o + 2] = nz; } else { a[o] = Math.round(nx * 127); a[o + 1] = Math.round(ny * 127); a[o + 2] = Math.round(nz * 127); } if (!this.bare) { a = T.a; a[q * 2] = u; a[q * 2 + 1] = w; T.length = q * 2 + 2; } a = K.a; a[k] = c[0]; a[k + 1] = c[1]; a[k + 2] = c[2]; a[k + 3] = c[3] ?? 255; P.length = N.length = o + 3; K.length = k + 4; return q;
    }
    // corners a b c d counter-clockwise seen from outside
    quad(a, b, c, d, col, uv = UNIT, col2 = col, nrm) {
      let X, Y, Z; if (nrm) { X = nrm[0]; Y = nrm[1]; Z = nrm[2]; } else {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1; X = x / l; Y = y / l; Z = z / l;
      }
      // the four points at once, as v() would write them one by one: most of the city goes through here
      const P = this.p, N = this.n, K = this.c, o = P.length, k = o / 3, q = k * 4; if (o + 12 > P.a.length) P.room(o + 12); if (o + 12 > N.a.length) N.room(o + 12); if (q + 16 > K.a.length) K.room(q + 16);
      let A = P.a; A[o] = a[0]; A[o + 1] = a[1]; A[o + 2] = a[2]; A[o + 3] = b[0]; A[o + 4] = b[1]; A[o + 5] = b[2]; A[o + 6] = c[0]; A[o + 7] = c[1]; A[o + 8] = c[2]; A[o + 9] = d[0]; A[o + 10] = d[1]; A[o + 11] = d[2]; P.length = o + 12;
      if (this.k !== 1) { X = Math.round(X * 127); Y = Math.round(Y * 127); Z = Math.round(Z * 127); } A = N.a; for (let e = o; e < o + 12; e += 3) { A[e] = X; A[e + 1] = Y; A[e + 2] = Z; } N.length = o + 12;
      if (!this.bare) { const T = this.t, t = k * 2; if (t + 8 > T.a.length) T.room(t + 8); A = T.a; A[t] = A[t + 6] = uv[0]; A[t + 2] = A[t + 4] = uv[2]; A[t + 1] = A[t + 3] = uv[1]; A[t + 5] = A[t + 7] = uv[3]; T.length = t + 8; }
      A = K.a; for (let e = 0; e < 16; e += 4) { const C = e < 8 ? col : col2; A[q + e] = C[0]; A[q + e + 1] = C[1]; A[q + e + 2] = C[2]; A[q + e + 3] = C[3] ?? 255; } K.length = q + 16;
      const I = this.i, m = I.length; if (m + 6 > I.a.length) I.room(m + 6); A = I.a; A[m] = A[m + 3] = k; A[m + 1] = k + 1; A[m + 2] = A[m + 4] = k + 2; A[m + 5] = k + 3; I.length = m + 6;
    }
    // an upright piece of wall from (ax, az) to (bx, bz): what quad() would do with its four corners, without making them
    wall(ax, az, bx, bz, y0, y1, X, Y, Z, col, uv = UNIT, col2 = col) {
      const P = this.p, N = this.n, K = this.c, o = P.length, k = o / 3, q = k * 4; if (o + 12 > P.a.length) P.room(o + 12); if (o + 12 > N.a.length) N.room(o + 12); if (q + 16 > K.a.length) K.room(q + 16);
      let A = P.a; A[o] = A[o + 9] = ax; A[o + 2] = A[o + 11] = az; A[o + 3] = A[o + 6] = bx; A[o + 5] = A[o + 8] = bz; A[o + 1] = A[o + 4] = y0; A[o + 7] = A[o + 10] = y1; P.length = o + 12;
      if (this.k !== 1) { X = Math.round(X * 127); Y = Math.round(Y * 127); Z = Math.round(Z * 127); } A = N.a; for (let e = o; e < o + 12; e += 3) { A[e] = X; A[e + 1] = Y; A[e + 2] = Z; } N.length = o + 12;
      if (!this.bare) { const T = this.t, t = k * 2; if (t + 8 > T.a.length) T.room(t + 8); A = T.a; A[t] = A[t + 6] = uv[0]; A[t + 2] = A[t + 4] = uv[2]; A[t + 1] = A[t + 3] = uv[1]; A[t + 5] = A[t + 7] = uv[3]; T.length = t + 8; }
      A = K.a; const f = col[3] ?? 255, g = col2[3] ?? 255; A[q] = A[q + 4] = col[0]; A[q + 1] = A[q + 5] = col[1]; A[q + 2] = A[q + 6] = col[2]; A[q + 3] = A[q + 7] = f; A[q + 8] = A[q + 12] = col2[0]; A[q + 9] = A[q + 13] = col2[1]; A[q + 10] = A[q + 14] = col2[2]; A[q + 11] = A[q + 15] = g; K.length = q + 16;
      const I = this.i, m = I.length; if (m + 6 > I.a.length) I.room(m + 6); A = I.a; A[m] = A[m + 3] = k; A[m + 1] = k + 1; A[m + 2] = A[m + 4] = k + 2; A[m + 5] = k + 3; I.length = m + 6;
    }
    plain() { if (this.k !== 1) return; const n = this.n, m = new Col(Int8Array, n.a.length), a = m.a, b = n.a; for (let i = 0; i < n.length; i++) a[i] = Math.round(b[i] * 127); m.length = n.length; n.free(); this.n = m; this.k = 127; }
  }
  const BARE = /^(plain|fine|two|cloth|leaf|text2glass|wire|rails|bars)$/; const bufs = new Map(); let cutting = true; // until the shops have cut their openings into the walls
  let now = null, nowM, nowI, nowJ, quick = new Map(); const buf = (mat, x, z) => {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE); if (now && mat === nowM && i === nowI && j === nowJ) return now; // mostly the same as the last time
    let Q = quick.get(mat); if (!Q) quick.set(mat, Q = new Map()); const at = i * 4096 + j; now = Q.get(at); if (now) { nowM = mat; nowI = i; nowJ = j; return now; }
    const k = mat + '|' + i + '|' + j; let b = bufs.get(k); if (!b) bufs.set(k, b = new Buf(cutting && /^(f_|groundb?$)/.test(mat), BARE.test(mat))); Q.set(at, b); nowM = mat; nowI = i; nowJ = j; return now = b;
  };
  // box with yaw; (x,y,z) is the centre of the base. What hangs over the heads of the people on the street has an underside too
  const box = (B, x, y, z, sx, sy, sz, yaw, col, top = col) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), X = sx / 2, Z = sz / 2, y1 = y + sy; y += 0;
    const A = [x + -X * c + Z * s, y, z - -X * s + Z * c], C = [x + X * c + Z * s, y, z - X * s + Z * c], D = [x + X * c + -Z * s, y, z - X * s + -Z * c], E = [x + -X * c + -Z * s, y, z - -X * s + -Z * c], a = [A[0], y1, A[2]], b = [C[0], y1, C[2]], d = [D[0], y1, D[2]], e = [E[0], y1, E[2]];
    B.quad(A, C, b, a, col); B.quad(D, E, e, d, col); B.quad(C, D, d, b, col); B.quad(E, A, a, e, col); B.quad(a, b, d, e, top); if (sx * sz > .02 && y - City.h(x, z) > 1.3) B.quad(E, D, C, A, col);
  };
  const cyl = (B, a, b, r0, r1, n, col, cap = true) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), no = !(l > 1e-6), wx = no ? 0 : dx / l, wy = no ? 1 : dy / l, wz = no ? 0 : dz / l; // a flat ring has no length
    const up = Math.abs(wy) < .9, tx = up ? 0 : 1, ty = up ? 1 : 0;
    let ux = ty * wz - 0 * wy, uy = 0 * wx - tx * wz, uz = tx * wy - ty * wx; const lu = Math.sqrt(ux * ux + uy * uy + uz * uz); ux /= lu; uy /= lu; uz /= lu;
    const qx = wy * uz - wz * uy, qy = wz * ux - wx * uz, qz = wx * uy - wy * ux, s = B.p.length / 3, I = B.i;
    for (let i = 0; i <= n; i++) {
      const g = i / n * 6.2832, c = Math.cos(g), z = Math.sin(g), X = ux * c + qx * z, Y = uy * c + qy * z, Z = uz * c + qz * z;
      B.v(a[0] + X * r0, a[1] + Y * r0, a[2] + Z * r0, X, Y, Z, i / n, 0, col); B.v(b[0] + X * r1, b[1] + Y * r1, b[2] + Z * r1, X, Y, Z, i / n, 1, col);
    }
    for (let i = 0; i < n; i++) { const k = s + i * 2; I.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    if (cap) { const m = B.v(b[0], b[1], b[2], wx, wy, wz, .5, .5, col); for (let i = 0; i <= n; i++) { const g = i / n * 6.2832, c = Math.cos(g), z = Math.sin(g); B.v(b[0] + (ux * c + qx * z) * r1, b[1] + (uy * c + qy * z) * r1, b[2] + (uz * c + qz * z) * r1, wx, wy, wz, .5, .5, col); } for (let i = 0; i < n; i++) I.push(m, m + 1 + i, m + 2 + i); }
  };

  const { canvas, tex, facade, roadTex, walkTex, grassTex, groundTex, shopTex, leafTex, signTex, KIND } = Tex;
  // ---------- lettering atlas: 4 x 48 cells of 512 x 64 px (the street names fill about 30)
  const textCell = {};
  const TH = 3584; let textN = 0, tg, tc;
  // cloth: printed on canvas; otherwise the letters stand a finger's breadth proud of their board and throw a little shade on it
  const addText = (s, bg, fg, font = '700 40px Overpass,Arial,sans-serif', border, cloth) => {
    const key = s + bg + fg; if (textCell[key]) return textCell[key]; if (textN >= TH / 16) { console.warn('lettering atlas full, raise TH:', s); return null; } const x = (textN % 4) * 512, y = (textN >> 2) * 64; textN++;
    if (s.paint) { tg.fillStyle = bg; tg.fillRect(x, y, 512, 64); tg.fillStyle = fg; s.paint(tg, x, y); return textCell[key] = [x / 2048, 1 - (y + 64) / TH, (x + 512) / 2048, 1 - y / TH]; }
    const [f, px] = Type.legacy(s, font), cap = Math.min(46, px * Type.cap(f)); tg.fillStyle = bg; tg.fillRect(x, y, 512, 64); const line = (dx, dy) => Type.line(tg, f, cap, s, x + 256 + dx, y + 32 + cap / 2 - (/[gjpqy]/.test(s) ? cap * .14 : 0) + dy, { w: 484, min: .86, tr: f === 'jo' || f === 'ci' ? .05 : 0 });
    if (!cloth) { tg.fillStyle = 'rgba(0,0,0,.22)'; line(1.2, 2.6); line(.8, 1.6); line(.4, .8); } tg.fillStyle = fg; line(0, 0);
    if (border) { tg.strokeStyle = fg; tg.lineWidth = 3; tg.strokeRect(x + 4, y + 4, 504, 56); }
    return textCell[key] = [x / 2048 + .0008, 1 - (y + 63) / TH, (x + 512) / 2048 - .0008, 1 - (y + 1) / TH];
  };
  City.textCells = () => textN;
  // ---------- terrain queries
  // Bryant below Beale: the roadway runs level across on the hillside and the bank down to the service road lies beside it. The 8 m grid spread that step over the lanes,
  // so 2 m points take its place there: City.fine {x0, z0, s, n, m, d}, on the lines of the big grid. ground.js draws the same points
  const terrace = d => {
    const raw = City.h, g = City.fine = { x0: 536, z0: -280, s: 2, n: 113, m: 21, d: null }, D = new Float32Array(g.n * g.m), S = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, C = v => v / 100; City.fine = null;
    const way = s => { const o = []; for (const L of d.lanes) if (L[0] === 'Bryant' && L[1] === s) for (let i = 2; i < L.length; i += 2) if (C(L[i]) > 480) o.push([C(L[i]), C(L[i + 1])]); return o.sort((a, b) => a[0] - b[0]); }, on = (P, x) => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < x) i++; const a = P[i], b = P[i + 1]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1); }, E = way('+x'), W = way('-x'), mid = x => (on(E, x) + on(W, x)) / 2;
    const level = x => { let s = 0; for (let q = -8; q <= 8; q += 2) { const u = x + q; s += mix(raw(u, -256), raw(u, -264), S(572, 592, u)); } return s / 9; }; // the grid rows that lie on the roadway itself
    for (let i = 0; i < g.n; i++) { const x = g.x0 + i * 2, c = mid(x), y = level(x), k = S(540, 556, x) * (1 - S(738, 756, x)); for (let j = 0; j < g.m; j++) {
      const z = g.z0 + j * 2, o = z - c, r = raw(x, z), low = z < -248 && x > 560 ? Math.min(r, mix(r, raw(x, -248), S(560, 576, x))) : r, v = o > 0 ? mix(y, low, S(5.4, 8.4, o)) : mix(y, r, S(5.4, 10, -o)); D[j * g.n + i] = j === 0 || j === g.m - 1 || i === 0 || i === g.n - 1 ? r : mix(r, v, k); } }
    g.d = D; City.fine = g;
  };
  City.h = (x, z) => {
    if (x > 536 && x < 760 && z > -280 && z < -240 && City.fine) { const g = City.fine, a = (x - g.x0) / 2, b = (z - g.z0) / 2, i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * g.n + i, D = g.d; return (D[k] * (1 - u) + D[k + 1] * u) * (1 - v) + (D[k + g.n] * (1 - u) + D[k + g.n + 1] * u) * v; }
    const g = City.d.h, fx = Math.min(Math.max((x - g.x0) / g.s, 0), g.n - 1.001), fz = Math.min(Math.max((z - g.z0) / g.s, 0), g.m - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, D = g.d, k = j * g.n + i;
    return ((D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + g.n] * (1 - a) + D[k + g.n + 1] * a) * b) / 100;
  };
  const GX = -350, GZ = -300, GS = .5, GW = 2960, GH = 1240; let grid;
  const raster = (V, I, val, GX = -350, GZ = -300, or = 0) => { // or: add this bit instead of setting the value; the origin can be moved by part of a cell
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 2, b = I[k + 1] * 2, c = I[k + 2] * 2, x1 = V[a] / 100, z1 = V[a + 1] / 100, x2 = V[b] / 100, z2 = V[b + 1] / 100, x3 = V[c] / 100, z3 = V[c + 1] / 100, d = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(d) < 1e-6) continue;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x2, x3) - GX) / GS)), i1 = Math.min(GW - 1, Math.ceil((Math.max(x1, x2, x3) - GX) / GS)), j0 = Math.max(0, Math.floor((Math.min(z1, z2, z3) - GZ) / GS)), j1 = Math.min(GH - 1, Math.ceil((Math.max(z1, z2, z3) - GZ) / GS));
      // where each edge crosses a row goes on by the same step from row to row; only the part of the row that can lie inside, plus a cell each side, is tested
      const e1 = z2 - z3, e2 = z3 - z1, ux = x3 - x2, wx = x1 - x3, m1 = e1 / d, m2 = e2 / d, m3 = -(e1 + e2) / d, on1 = Math.abs(m1) >= 1e-9, on2 = Math.abs(m2) >= 1e-9, on3 = Math.abs(m3) >= 1e-9, sure = +on1 + +on2 + +on3, off = (x3 - GX) / GS, q1 = on1 ? 1 / (m1 * GS) : 0, q2 = on2 ? 1 / (m2 * GS) : 0, q3 = on3 ? 1 / (m3 * GS) : 0; for (let j = j0; j <= j1; j++) {
        const z = GZ + j * GS, U = ux * (z - z3), W = wx * (z - z3); let lo = i0, hi = i1;
        if (on1) { const i = (-.001 - U / d) * q1 + off; if (m1 > 0) { const v = Math.floor(i) - 1; if (v > lo) lo = v; } else { const v = Math.ceil(i) + 1; if (v < hi) hi = v; } }
        if (on2) { const i = (-.001 - W / d) * q2 + off; if (m2 > 0) { const v = Math.floor(i) - 1; if (v > lo) lo = v; } else { const v = Math.ceil(i) + 1; if (v < hi) hi = v; } }
        if (on3) { const i = ((U + W) / d - 1.001) * q3 + off; if (m3 > 0) { const v = Math.floor(i) - 1; if (v > lo) lo = v; } else { const v = Math.ceil(i) + 1; if (v < hi) hi = v; } }
        const a = lo + 3, b = hi - 3; if (sure === 3 && b > a) { const r = j * GW; if (or) for (let i = r + a, e = r + b; i <= e; i++) grid[i] |= val; else grid.fill(val, r + a, r + b + 1); } // more than a cell from every edge: inside, whatever the last bit says
        for (let i = lo; i <= hi; i++) { if (i === a && sure === 3 && b > a) i = b + 1; const x = GX + i * GS, u = (e1 * (x - x3) + U) / d, v = (e2 * (x - x3) + W) / d; if (u >= -.001 && v >= -.001 && u + v <= 1.001) or ? grid[j * GW + i] |= val : grid[j * GW + i] = val; }
      }
    }
  };
  const cellOf = (x, z) => { const i = (x - GX) / GS + .5, j = (z - GZ) / GS + .5; return i >= 0 && j >= 0 && i < GW && j < GH ? (j | 0) * GW + (i | 0) : -1; };
  // where the heavy planters stand on King Street, along the ballpark: ground.js builds the boxes, plants.js what grows in them
  City.tubs = d => { const T = (d.trees || []).map(t => [t[0] / 100, t[1] / 100]).filter(t => Math.abs(t[1] - 271) < 3), o = [], z = 271.1; for (let x = 156, i = 0; x < 259; x += i % 3 === 2 ? 7.4 : 2.9, i++) if (City.surf(x, z) === 1 && City.surf(x, z - .85) === 1 && !T.some(t => Math.hypot(t[0] - x, t[1] - z) < 1.5)) o.push([x, z, i]); return o; };
  City.surf = (x, z) => { const k = cellOf(x, z); return k < 0 ? 0 : grid[k] & 3; }; // 0 road, 1 kerbed, 2 grass
  City.kerbed = (x, z) => { const u = (x - GX) / GS, v = (z - GZ) / GS, i = Math.round(u), j = Math.round(v); return i >= 0 && j >= 0 && i < GW && j < GH && (grid[j * GW + i] >> (u > i ? 1 : 0) + (v > j ? 2 : 0) + 4 & 1) === 1; };
  City.layer = (x, z) => { const k = cellOf(x, z); return k < 0 ? 0 : grid[k] >> 2 & 3; }; City.setLayer = (x, z) => { const k = cellOf(x, z); if (k >= 0) grid[k] |= 4; }; // what lies on top of the kerbed ground there, see the end of Ground.build
  City.ground = (x, z) => City.h(x, z) + (City.surf(x, z) ? .15 : 0);
  // how something on four wheels stands: [height of its middle, nose up, right side up], from the ground under each wheel
  City.rest = (x, z, yaw, len, half, g = City.ground, o = [0, 0, 0]) => { const l = len * .3, w = Math.max(.1, half - .16), s = Math.sin(yaw), c = Math.cos(yaw), a = g(x - s * l + c * w, z - c * l - s * w), b = g(x - s * l - c * w, z - c * l + s * w), e = g(x + s * l + c * w, z + c * l - s * w), f = g(x + s * l - c * w, z + c * l + s * w); o[0] = (a + b + e + f) / 4; o[1] = Math.atan2(a + b - e - f, l * 4); o[2] = Math.atan2(a + e - b - f, w * 4); return o; };

  // ---------- collision segments. The last number of a wall or post says what it is, for the sound and the dust of a knock (car.js, WHAT): 0 wall or block, 1 glass, 2 pole, 3 tree, 4 rail or fence
  const segs = new Map(), CS = 12;
  const addSeg = (x1, z1, x2, z2, what = 0) => { const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 5)), s = [x1, z1, x2, z2, what], seen = new Set(); for (let i = 0; i <= n; i++) { const k = Math.floor((x1 + (x2 - x1) * i / n) / CS) * 4096 + Math.floor((z1 + (z2 - z1) * i / n) / CS); if (seen.has(k)) continue; seen.add(k); segs.has(k) ? segs.get(k).push(s) : segs.set(k, [s]); } };
  City.near = (x, z, f) => { const a = Math.floor(x / CS), b = Math.floor(z / CS); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = segs.get((a + i) * 4096 + b + j); if (l) for (let k = 0; k < l.length; k++) f(l[k]); } }; // cells are keyed by one number, so a look-up makes no garbage
  // Which spots can be reached on foot from the streets without going through a wall: everything else is inside a building or a closed yard, and nobody belongs there.
  // Walls are drawn into the half-metre map as closed edges between neighbouring cells, then the open ground is filled from the roadway. City.open(x, z) reads it.
  // where a wall crosses each line of cell middles. (p, q) to (r, t) in cells, p along the line's number; H lines of W cells; one line on is row cells further, one cell on is one
  const shutLine = (E, p, q, r, t, W, H, row, one, bit) => { if (Math.abs(r - p) < 1e-9) return; const lo = Math.max(0, Math.ceil(Math.min(p, r) - .02)), hi = Math.min(H - 1, Math.floor(Math.max(p, r) + .02)); for (let i = lo; i <= hi; i++) { const v = q + (t - q) * Math.min(1, Math.max(0, (i - p) / (r - p))), j = Math.floor(v); if (j >= 0 && j < W - 1) E[i * row + j * one] |= bit; } };
  // looks round from one cell: neighbours that no wall shuts off are open too (8), those inside a building are kept in next
  const lookRound = (g, inside, E, k, Q, next) => { const i = k % GW; for (let s = 0; s < 4; s++) { let m = k; if (s === 0) { if (i === GW - 1 || E[k] & 1) continue; m = k + 1; } else if (s === 1) { if (!i || E[k - 1] & 1) continue; m = k - 1; } else if (s === 2) { if (k >= GW * (GH - 1) || E[k] & 2) continue; m = k + GW; } else { if (k < GW || E[k - GW] & 2) continue; m = k - GW; } if (g[m] & 8) continue; if (inside[m]) next.push(m); else { g[m] |= 8; Q.push(m); } } };
  const roadway = (g, inside, a, b) => { for (let k = a; k < b; k++) if (!(g[k] & 3) && !inside[k]) g[k] |= 8; };
  const edges = (g, inside, E, a, b, Q, next) => { for (let k = a; k < b; k++) if (g[k] & 8 && !(g[k + 1] & g[k - 1] & g[k + GW] & g[k - GW] & 8)) lookRound(g, inside, E, k, Q, next); };
  City.flood = function* () {
    const E = new Uint8Array(GW * GH), done = new Set(), n = GW * GH, PART = GW * 124; // 1: shut towards +x, 2: shut towards +z
    let turn = 0; for (const l of segs.values()) for (const s of l) { if (done.has(s)) continue; if (!(++turn & 1023)) yield; done.add(s); const ax = (s[0] - GX) / GS, az = (s[1] - GZ) / GS, bx = (s[2] - GX) / GS, bz = (s[3] - GZ) / GS; shutLine(E, ax, az, bx, bz, GH, GW, 1, GW, 2); shutLine(E, az, ax, bz, bx, GW, GH, GW, 1, 1); }
    // outlines of buildings count as inside from 3 m behind the front: that is how deep entrances and arcades are set back
    const inside = new Uint8Array(GW * GH), keep = grid; for (const b of City.d.b) { grid = inside; raster(b[0], b[1], 1); grid = keep; if (!(++turn & 63)) yield; } let next = []; yield;
    // The roadway is marked as a whole; only where it ends is there anything to look for. Q: cells still to look round from, each goes in once
    const Q = []; for (let k = 0; k < n; k += PART) { roadway(grid, inside, k, k + PART); yield; } for (let k = 0; k < n; k += PART) { edges(grid, inside, E, k, k + PART, Q, next); yield; }
    for (let deep = 0; deep < 7; deep++) { while (Q.length) { if (!(++turn & 65535)) yield; lookRound(grid, inside, E, Q.pop(), Q, next); } if (deep < 6) for (const k of next) if (!(grid[k] & 8)) { grid[k] |= 8; Q.push(k); } next = []; } City.free(E); City.free(inside);
  };
  // the result of the fill as one bit a place, to send it from one processor to the other: without o it is read, with o it is put in
  City.openMap = o => { const n = GW * GH; if (!o) { o = new Uint8Array(n + 7 >> 3); for (let k = 0; k < n; k++) if (grid[k] & 8) o[k >> 3] |= 1 << (k & 7); return o; } for (let k = 0; k < n; k++) if (o[k >> 3] >> (k & 7) & 1) grid[k] |= 8; };
  City.open = (x, z) => (City.layer(x, z) & 2) > 0;
  // is there a shop window at this spot of a wall? Asked once, when the car runs into it. x, z: on the wall
  City.glass = (x, z) => { for (const s of City.shops || []) { const dx = x - s.x, dz = z - s.z; if (Math.abs(dx * s.nx + dz * s.nz) < 1 && Math.abs(dx * s.nz - dz * s.nx) < s.w / 2 - .25) return true; } return false; };
  City.posts = []; const postG = new Map(); const addPost = (x, z, r, what = r < .35 ? 2 : 0) => { const k = Math.floor(x / CS) * 4096 + Math.floor(z / CS), s = [x, z, r, what]; postG.has(k) ? postG.get(k).push(s) : postG.set(k, [s]); };
  City.nearPosts = (x, z, f) => { const a = Math.floor(x / CS), b = Math.floor(z / CS); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = postG.get((a + i) * 4096 + b + j); if (l) for (let k = 0; k < l.length; k++) f(l[k]); } };

  City.everyPost = f => { for (const l of postG.values()) l.forEach(f); };

  // ---------- main build
  // City.steps builds in small steps so the page can breathe in between (a number is the share done so far, a promise is something to wait for); City.build does it all at once.
  // Two halves: plan() works out every triangle, wall and place, finish() makes pictures, materials and meshes of them on the graphics chip. Where the browser can,
  // builder.js runs the first half on a second processor and hands the results over, see City.save; else both run here.
  City.build = (app, d) => { for (const s of [City.steps(app, d), City.last()]) while (!s.next().done); };
  City.lay = d => { City.d = d; if (Array.isArray(d.h.d)) d.h.d = Int16Array.from(d.h.d); terrace(d); }; // the heights
  const ready = (d, painted) => { // what both halves stand on
    City.lay(d); if (!d.reports) d.reports = Reports.known(); tc = document.createElement('canvas'); tc.width = 2048; tc.height = TH; tg = tc.getContext('2d', { willReadFrequently: true });
    return City.kit = { buf, box, cyl, shade, H, hex, rand, addPost, addSeg, addText, Buf, KIND, shopMats: true };
  };
  City.steps = function* (app, d) {
    City.app = app; Tex.device = app.graphicsDevice; Tex.full = true; if (!d.reports) d.reports = Reports.known(); const far = window.Builder && Builder.go(d), kit = ready(d);
    if (far) { const got = yield* Builder.wait(); apart = !!got; if (got) { yield .7; yield* City.load(got, kit); yield .75; return yield* finish(app, d); } console.warn('builder: ' + Builder.why); }
    yield* City.plan(d, kit); yield .75; return yield* finish(app, d);
  };
  City.plan = function* (d, kit = ready(d), only) { // only 'lists': without the triangles of the ground; only 'floor': nothing else, see City.floor
    grid = new Uint8Array(GW * GH);
    raster(d.side[0], d.side[1], 1); yield; raster(d.isl[0], d.isl[1], 1); raster(d.sf.grass[0], d.sf.grass[1], 2); raster(d.sf.bed[0], d.sf.bed[1], 2);
    yield; for (let q = 0; q < 4; q++) { for (const t of [d.side, d.isl, d.sf.grass, d.sf.bed]) raster(t[0], t[1], 16 << q, GX + (q & 1 ? .125 : -.125), GZ + (q & 2 ? .125 : -.125), 1); yield; } // and the same four times finer, for whoever stands or drives right at a kerb: City.kerbed

    yield .04; if (window.Lots) Lots.prep(d); yield* Ground.build(d, kit, only); if (City.app) yield* Ground.finish(City.app); else yield* Ground.cook(); if (only === 'floor') return;
    // the bank between Bryant and the service road below it is steeper than a roof: its foot is a wall for a car, which used to climb it as far as the railing on top
    { const L = [545, -238.8, 566, -239.6, 574, -243.6, 582, -246, 594, -248.6, 606, -250.6, 618, -252.6, 632, -254.6, 694, -254.8]; for (let i = 0; i + 3 < L.length; i += 2) addSeg(L[i], L[i + 1], L[i + 2], L[i + 3]); }
    const done = () => Buildings.settled(); // the last window of each builder
    yield .33; yield* Buildings.build(d, kit, City.used = new Set()); done();
    yield .42; yield* Shops.build(d, kit); done(); cutting = false; for (const B of bufs.values()) B.plain(); yield; if (window.Tech) yield* Tech.build(d, kit); if (window.Lots) yield* Lots.build(d, kit); done();
    yield .47; yield* Street.build(d, kit); if (window.Posters) yield* Posters.build(d, kit); if (window.Art) yield* Art.build(d, kit); if (window.Ads) yield* Ads.build(d, kit); done(); yield .54; const trim = () => { for (const B of bufs.values()) for (const q of 'pntci') B[q].trim(); }; trim(); yield; yield* Plants.build(d, kit, only); if (City.app) yield* Plants.finish(City.app); yield .73; yield* Buildings.landmarks(d, kit); done(); if (window.Lots) { yield* Lots.open([...bufs.values()]); done(); } if (window.Walls) yield* Walls.gather(d, kit, bufs); if (window.Clutter) yield* Clutter.build(d, kit); done(); trim();
  };

  // The ground and the models of the trees, for a second worker: its meshes go to the page as they are done, then what is left
  City.floor = function* (d) { yield* City.plan(d, undefined, 'floor'); yield ['floor', 0, Ground.floor()]; yield ['trees', 0, yield* Plants.grown()]; };

  // What nobody has to wait for: the things on the walls. Worked out while the page paints the city, by the same processor that worked out the city itself
  City.more = function* () { bufs.clear(); quick.clear(); now = null; if (window.Lived) Lived.begin(City.kit); if (window.Walls) yield* Walls.dress(); if (window.Lived) yield* Lived.ground(City.d); for (const [n, B] of City.packs(bufs)) { yield ['mesh', n, City.ship ? cook(B, false, BARE.test(n)) : B]; City.freeBuf(B); } };
  let apart = false; City.last = function* () { // on the page, before the pictures of the drive are made ready: takes them, from there or from here
    const list = [], flat = [], take = ([, n, v]) => { const mi = City.meshFrom(v, City.mats[n], false, BARE.test(n)); (n === 'marks' ? flat : list).push(mi); City.stats.tris += v.i.length / 3; City.stats.meshes++; };
    if (apart) for (const m of yield* Builder.rest()) { take(m); yield; } else for (const m of City.more()) { if (m) take(m); yield; }
    for (const [name, L] of [['fine', list], ['marks', flat]]) if (L.length) { const e = new pc.Entity(name); e.addComponent('render', { meshInstances: L, castShadows: name === 'fine', receiveShadows: name === 'fine' }); City.root.addChild(e); }
  };

  // ---------- handing over: what the first half leaves behind, as plain numbers, lists and maps. Each file knows its own; functions stay where they are
  const PARTS = () => Object.entries({ Road, Ground, Buildings, Shops, Tech, Lots, Street, Posters, Life, Art, Ads, Clutter, Plants }).map(q => { if (!q[1].save || !q[1].load) throw new Error(q[0] + ' cannot be handed over'); return q; }); // a file that is missing must stop this, not be left out
  City.save = function* () { // on the other processor: [name, value] one by one, a mesh as soon as it is worked out and before the next, so that little is held twice
    for (const [n, B] of City.packs(bufs)) { yield ['mesh', n, cook(B, n === 'roof' || n === 'leaf', BARE.test(n))]; City.freeBuf(B); }
    const lamps = {}; for (const k in City.lampBuf) lamps[k] = cook(City.lampBuf[k]);
    const G = grid; grid = G.slice(); // a copy stays here for Sim.give, what is sent is gone
    yield ['City', 0, { grid: G, segs, posts: postG, seed, lamps, shops: City.shops, hw: City.hw, stands: City.stands, signals: City.signals, scoot: City.scoot, used: City.used, names: textN, sheet: tc }];
    for (const [n, M] of PARTS()) yield [n, 0, M.save()];
  };
    // for detail.js: something that is shown in full from close by. [kind, x, y, z, yaw, tint or null, lean, width, height]; size: [as wide, as high] as the model; lean: metres forwards for each metre of height
  City.stand = (kind, x, y, z, yaw = 0, tint = null, size, lean = 0) => { (City.stands = City.stands || []).push(size || lean ? [kind, x, y, z, yaw, tint || null, lean, ...size || [1, 1]] : [kind, x, y, z, yaw, tint || null]); };
  let sent = null; City.load = function* (got, kit) {
    for (const [p, v] of got.map) { let q = City.d; for (const k of p.slice(0, -1)) q = q[k]; q[p[p.length - 1]] = v; }
    const o = got.City; grid = o.grid; for (const [k, v] of o.segs) segs.set(k, v); for (const [k, v] of o.posts) postG.set(k, v); seed = o.seed; City.lampBuf = o.lamps; textN = o.names; City.shops = o.shops; City.hw = o.hw; City.stands = o.stands; City.signals = o.signals; City.scoot = o.scoot; City.used = o.used; cutting = false; sent = got.mesh; yield* Builder.play(o.sheet, tc);
    for (const [n, M] of PARTS()) { yield; const r = M.load(got[n], kit); if (r && r.next) yield* r; got[n] = null; if (n === 'Ground') yield* Ground.finish(City.app); if (n === 'Plants') yield* Plants.finish(City.app); }
  };

  // One mesh from a Buf: interleaved, sent to the graphics chip at once. The copy in script memory is dropped
  // unless keep is set (sky.js reads the roofs and tree crowns back; City.release drops those too when loading is over).
  const GONE = new ArrayBuffer(0); let fmts;
  City.drop = m => { for (const b of [m.vertexBuffer, ...m.indexBuffer]) if (b) { City.free(b.storage); b.storage = GONE; } };
  City.release = (app, test) => { // loading is over: all still buffers are on the graphics chip, and most of the map data has been turned into meshes
    for (const k in City.d) if (!/^(h|shore|play)$/.test(k)) delete City.d[k]; Street.inBld = Street.kerbAt = Street.ramps = null; if (Sky.forget) Sky.forget(); seat = new Int32Array(0); if (window.Heroes) Heroes.list = {}; if (!test) City.hw = Ground.lines = Buildings.list = Buildings.byId = null;
    for (const b of app.graphicsDevice.buffers) if (b.usage === pc.BUFFER_STATIC && b.storage && b.storage.byteLength) { if (!b.impl.initialized) b.unlock(); b.storage = GONE; }
  };
  // Corners that are the same in every byte are sent once: the picture stays the same to the pixel, the ground needs 57% less memory and the chip works out each corner
  // once. Packs data in place, renumbers the triangles and returns how many corners are left.
  let seat = new Int32Array(0); const weld = (u, n, W, I, c) => {
    let size = 1024; while (size < n * 2) size *= 2; if (seat.length < size) seat = new Int32Array(size); const M = size - 1, to = new Uint32Array(n); seat.fill(0, 0, size); let d = 0;
    for (let i = 0, o = 0; i < n; i++, o += W) {
      let h = 0; for (let q = 0; q < W; q++) h = Math.imul(h ^ u[o + q], 0x9E3779B1) ^ h >>> 15; h = (h ^ h >>> 13) & M;
      for (; ; h = h + 1 & M) { const j = seat[h] - 1; if (j < 0) { if (d < i) for (let q = 0; q < W; q++) u[d * W + q] = u[o + q]; seat[h] = d + 1; to[i] = d++; break; } let q = 0; while (q < W && u[j * W + q] === u[o + q]) q++; if (q === W) { to[i] = j; break; } }
    }
    for (let i = 0; i < c; i++) I[i] = to[I[i]]; return d;
  };
  // A big mesh keeps its triangles sorted by squares of CELL metres, so that main.js (Seen) can have only the squares drawn that are in sight: same picture, same
  // number of draw calls, far fewer triangles. m.cells: box (centre, half sizes), first index and count of each square
  const CELL = 24; const sorted = (m, P, I, c) => {
    const t = c / 3, a = I.a, id = new Int32Array(t), at = new Map(), L = []; let was = NaN, wasN = 0; for (let i = 0; i < t; i++) { const p = a[i * 3] * 3, q = a[i * 3 + 1] * 3, r = a[i * 3 + 2] * 3, u = Math.floor((P[p] + P[q] + P[r]) / 3 / CELL), w = Math.floor((P[p + 2] + P[q + 2] + P[r + 2]) / 3 / CELL), k = ((u >> 2) * 4096 + (w >> 2)) * 16 + (u & 3) * 4 + (w & 3); let n = k === was ? wasN : at.get(k); if (n === undefined) { at.set(k, n = L.length); L.push({ n: 0, k, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); } was = k; wasN = n; id[i] = n; const o = L[n], lo = o.lo, hi = o.hi; o.n++; for (let e = 0; e < 3; e++) { const v = e === 0 ? p : e === 1 ? q : r; for (let j = 0; j < 3; j++) { const w = P[v + j]; if (w < lo[j]) lo[j] = w; if (w > hi[j]) hi[j] = w; } } }
    if (L.length < 2) return; const O = L.slice().sort((x, y) => x.k - y.k), b = new Uint32Array(c); let f = 0; for (const o of O) { o.first = o.to = f; f += o.n * 3; } for (let i = 0; i < t; i++) { const o = L[id[i]]; b[o.to++] = a[i * 3]; b[o.to++] = a[i * 3 + 1]; b[o.to++] = a[i * 3 + 2]; } a.set(b);
    const box = ({ lo, hi }) => ({ x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, a: (hi[0] - lo[0]) / 2, b: (hi[1] - lo[1]) / 2, c: (hi[2] - lo[2]) / 2 }); m.cells = O.map(o => Object.assign(box(o), { first: o.first, n: o.n * 3 }));
    m.blocks = []; let B = null; O.forEach((o, i) => { const id = Math.floor(o.k / 16); if (!B || B.id !== id) m.blocks.push(B = { id, from: i, to: i, lo: o.lo.slice(), hi: o.hi.slice() }); B.to = i + 1; for (let j = 0; j < 3; j++) { B.lo[j] = Math.min(B.lo[j], o.lo[j]); B.hi[j] = Math.max(B.hi[j], o.hi[j]); } }); m.blocks = m.blocks.map(q => Object.assign(box(q), { from: q.from, to: q.to })); // 4 x 4 squares: a whole block out of sight is one look
  };
  // Places lie on a grid of 1/2048 m, a quarter of a millimetre off at most, places on a picture on one of 1/32768 of it (the ground: 1/4096 m): nobody can see it, and the finished city packs
  // to a third less (crate.js). Everybody rounds here, whoever built the mesh, so that it is the same city either way. A number of the ground may carry two, one before the point and one behind it
  // (see its shaders): it never moves on to the next whole one
  const PLACE = 2048, SPOT = { buf: [16, 2, 32768], ground: [16, 4, 4096], wear: [16, 4, 4096] };
  const even = (key, data, n, P) => {
    const f = new Float32Array(data), W = f.length / n, [at, w, K] = SPOT[key] || [0, 0, 1], a = at / 4; let o = 0;
    for (let i = 0; i < n; i++, o += W) { const q = i * 3; P[q] = f[o] = (Math.round(f[o] * PLACE) + 0) / PLACE; P[q + 1] = f[o + 1] = (Math.round(f[o + 1] * PLACE) + 0) / PLACE; P[q + 2] = f[o + 2] = (Math.round(f[o + 2] * PLACE) + 0) / PLACE; }
    for (let c = 0; c < w; c++) for (let i = 0, o = a + c; i < n; i++, o += W) { const v = f[o]; let u = Math.round(v * K); if (K === 4096 && Math.floor(u / K) > Math.floor(v)) u--; f[o] = (u + 0) / K; }
  };
  // points in the order in which the triangles ask for them: what was used last is still at hand on the chip, and in a packed city most of the list goes without saying
  const inTurn = (u, n, W, I, c) => { const to = new Int32Array(n).fill(-1), o = new Uint32Array(n * W); let k = 0; for (let i = 0; i < c; i++) { const v = I[i]; if (to[v] < 0) { o.set(u.subarray(v * W, v * W + W), k * W); to[v] = k++; } I[i] = to[v]; } return [o.subarray(0, k * W), k]; };
  City.squares = sorted; // for crate.js: over triangles that are sorted already it only makes the list again
  // raw: a mesh straight from interleaved bytes. desc: [semantic, components, type, normalize] in order; P positions (for the bounds), I a Col of indices
  City.raw = (key, desc, data, n, P, I, keep) => {
    const m = new pc.Mesh(City.app.graphicsDevice); even(key, data, n, P); m.aabb.compute(P, n); return serve(m, key, desc, boil(m, data, n, P, I, keep), keep);
  };
  const boil = (m, data, n, P, I, keep) => { const c = I.length; if (!keep) { if (c > 1200) sorted(m, P, I, c); const W = data.byteLength / n / 4, k = weld(new Uint32Array(data), n, W, I.a, c), [u, used] = inTurn(new Uint32Array(data, 0, k * W), k, W, I.a, c); data = u; n = used; } return { data, n, c, i: n > 65535 ? I.a.slice(0, c) : new Uint16Array(I.view) }; };
  const serve = (m, key, desc, { data, n, c, i }, keep) => {
    const dev = City.app.graphicsDevice, big = n > 65535; if (!fmts || fmts.dev !== dev) fmts = { dev }; const f = fmts[key] || (fmts[key] = new pc.VertexFormat(dev, desc().map(([semantic, components, type, normalize]) => ({ semantic, components, type, normalize: !!normalize }))));
    m.vertexBuffer = new pc.VertexBuffer(dev, f, n, { data }); m.indexBuffer[0] = new pc.IndexBuffer(dev, big ? pc.INDEXFORMAT_UINT32 : pc.INDEXFORMAT_UINT16, c, pc.BUFFER_STATIC, i);
    m.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: c, indexed: true }; if (!keep) City.drop(m); return m;
  };
  // a mesh that was worked out elsewhere: { cooked, key, box, keep, m: the squares of it, q: its numbers, i.length }. City.cook makes it, City.meshFrom takes it like a Buf
  City.cook = (key, data, n, P, I, keep) => { even(key, data, n, P); const m = {}, box = [P[0], P[1], P[2], P[0], P[1], P[2]]; { let [a, b, c, d, e, f] = box; for (let i = 3; i < n * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < a) a = x; if (y < b) b = y; if (z < c) c = z; if (x > d) d = x; if (y > e) e = y; if (z > f) f = z; } box.splice(0, 6, a, b, c, d, e, f); } const q = boil(m, data, n, P, I, keep); if (q.data.byteLength < (q.data.buffer || q.data).byteLength) q.data = q.data.slice(); const o = { cooked: 1, key, box, keep, m, q, i: { length: q.c } }; return City.ship ? City.ship(o) : o; }; // City.ship: builder.js sends it off
  City.early = o => { const m = new pc.Mesh(City.app.graphicsDevice); m.aabb.compute(o.box, 2); Object.assign(m, o.m); return serve(m, o.key, FORM[o.key], o.q, o.keep); }; // on the graphics chip as soon as it comes
  // a place kept for a mesh that comes while one drives: its box, its form and one triangle without any size, so that all shaders are made with it. City.fill puts the real one in
  City.hollow = o => { const m = new pc.Mesh(City.app.graphicsDevice); m.empty = true; m.aabb.compute(o.box, 2); return serve(m, o.key, FORM[o.key], { data: new ArrayBuffer(o.size * 3), n: 3, c: 3, i: new Uint16Array(3) }); };
  City.fill = (m, full) => { const old = [m.vertexBuffer, m.indexBuffer[0]]; m.vertexBuffer = full.vertexBuffer; m.indexBuffer[0] = full.indexBuffer[0]; m.primitive[0] = full.primitive[0]; m.cells = full.cells; m.blocks = full.blocks; m.empty = false; full.vertexBuffer = null; full.indexBuffer = [null]; for (const b of old) b.destroy(); };
  City.serve = o => { if (!o.ship) return City.early(o); const m = City.made[o.ship]; delete City.made[o.ship]; return m; };
  // 28 bytes a vertex: normals in 8 bits (off by a quarter of a degree at most). bare: the material shows no picture, so no uv is sent, 20 bytes
  const woven = (B, bare) => {
    if (B.plain) B.plain(); const one = B.n.a instanceof Int8Array ? 1 : 127;
    const n = B.p.length / 3, W = bare ? 5 : 7, data = new ArrayBuffer(n * W * 4), f = new Float32Array(data), s = new Int8Array(data), u = new Uint32Array(data), P = B.p.a, N = B.n.a, T = B.t.a, K = new Uint32Array(B.c.a.buffer, 0, n);
    for (let i = 0, o = 0; i < n; i++, o += W) { const a = i * 3, h = o * 4 + 12; f[o] = P[a]; f[o + 1] = P[a + 1]; f[o + 2] = P[a + 2]; s[h] = Math.round(N[a] * one); s[h + 1] = Math.round(N[a + 1] * one); s[h + 2] = Math.round(N[a + 2] * one); if (!bare) { f[o + 4] = T[i * 2] || 0; f[o + 5] = T[i * 2 + 1] || 0; } u[o + W - 1] = K[i]; }
    return [data, n, P];
  };
  const FORM = { bare: () => DESC(true)(), buf: () => DESC(false)(), ground: () => Ground.form(false), wear: () => Ground.form(true) }, DESC = bare => () => [[pc.SEMANTIC_POSITION, 3, pc.TYPE_FLOAT32], [pc.SEMANTIC_NORMAL, 4, pc.TYPE_INT8, 1], ...bare ? [] : [[pc.SEMANTIC_TEXCOORD0, 2, pc.TYPE_FLOAT32]], [pc.SEMANTIC_COLOR, 4, pc.TYPE_UINT8, 1]];
  City.meshFrom = (B, mat, keep, bare) => { if (B.cooked) return new pc.MeshInstance(City.serve(B), mat); const [data, n, P] = woven(B, bare); return new pc.MeshInstance(City.raw(bare ? 'bare' : 'buf', DESC(bare), data, n, P, B.i, keep), mat); };
  // City.hand (builder.js): the numbers of a mesh go to the other worker as they are, and it packs them (City.cookRaw). What stays is a ticket, as after City.ship
  City.hand = null; City.raw_ = B => { const o = { fine: B.k === 1, bare: B.bare }; for (const k of 'pntci') o[k] = [B[k].a, B[k].length]; return o; };
  City.cookRaw = (o, keep, bare) => { const B = new Buf(o.fine, o.bare); for (const k of 'pntci') { B[k].a = o[k][0]; B[k].length = o[k][1]; } const t = cook(B, keep, bare); City.freeBuf(B); return t; };
  const cook = City.cookBuf = (B, keep, bare) => { if (!B || !B.i.length) return null; if (City.hand) return City.hand(B, keep, bare); const [data, n, P] = woven(B, bare); return City.cook(bare ? 'bare' : 'buf', data, n, P, B.i, keep); };

  // Map tiles of one material that together stay below 65,000 corners become one mesh, neighbours first: a third of the draws. What is out of sight in it is still left out, square by square.
  City.packs = function* (bufs, W = 2) { // W: numbers of the picture's place a corner
    now = null; quick.clear(); if (window.Buildings && Buildings.settled) { Buildings.settled(); Buildings.fronts = []; /* only asked while panes are laid */ }
    const L = new Map(); for (const [k, B] of bufs) { if (!B.i.length) { bufs.delete(k); continue; } const [n, i, j] = k.split('|'), at = (+i + 8) * 2 + (+j + 8 & 1) + (+j + 8 >> 1) * 64; if (!L.has(n)) L.set(n, []); L.get(n).push([at, k]); }
    for (const [n, T] of L) { T.sort((a, b) => a[0] - b[0]); let A = null; const N = T.map(q => bufs.get(q[1]).p.length / 3), J_ = T.map(q => bufs.get(q[1]).i.length); for (let g = 0; g < T.length; g++) { const k = T[g][1], B = bufs.get(k), m = N[g]; bufs.delete(k); if (A && A.p.length / 3 + m > 65000) { yield [n, A]; A = null; } if (!A) { A = B; let v = 0, w = 0; for (let h = g; h < T.length && v + N[h] <= 65000; h++) { v += N[h]; w += J_[h]; } if (v > m) for (const [q, c] of [['p', 3], ['n', 3], ['t', W], ['c', 4]]) if (q !== 't' || !A.bare) A[q].fit(v * c); if (v > m) A.i.fit(w); /* room for all that will join, no more */ continue; }
      const o = A.p.length / 3; if (!A.bare) { A.t.room((o + m) * W); A.t.length = o * W; } for (const [q, w] of [['p', 3], ['n', 3], ['t', W], ['c', 4]]) { if (q === 't' && A.bare) continue; const a = A[q], b = B[q]; a.room((o + m) * w); a.a.set(b.a.subarray(0, Math.min(b.length, m * w)), o * w); a.length = (o + m) * w; } const I = A.i, J = B.i, e = I.length; I.room(e + J.length); for (let q = 0; q < J.length; q++) I.a[e + q] = J.a[q] + o; I.length = e + J.length; City.freeBuf(B); }
      if (A) yield [n, A]; }
  };
  function* finish(app, d) {
    const dev = app.graphicsDevice, root = new pc.Entity('city'), T = {}, mats = {};
    // meshes first, each freed before the next, so that the lists of numbers are gone when the pictures are painted; they get their materials after that
    let tris = 0; const groups = { yes: [], no: [] }, made = [], none = new pc.StandardMaterial(); for (const [n, B] of sent || City.packs(bufs)) {
      const mi = City.meshFrom(B, none, n === 'roof' || n === 'leaf', BARE.test(n)), cs = !/road|walk|paint|grass|sign|text|wire|rails|bars/.test(n); mi.castShadows = cs; if (n === 'bars' || n === 'iron') mi.drawBucket = n === 'bars' ? 140 : 139; /* before all other things that let through: they lie on the walls, wires and leaves hang in front */ made.push([mi, n]); groups[cs ? 'yes' : 'no'].push(mi); tris += B.i.length / 3; City.freeBuf(B); yield;
    }
    yield .82;
    if (window.Lived) Lived.start(dev);
    const std = (f) => { const m = new pc.StandardMaterial(); m.useMetalness = true; m.metalness = 0; m.gloss = .2; m.diffuseVertexColor = true; m.vertexColorGamma = true; f && f(m); m.update(); return m; };
    const masked = t => std(m => { m.diffuseMap = t; m.diffuseMapChannel = 'rgb'; m.metalnessMap = t; m.metalnessMapChannel = 'a'; m.metalness = 1; m.glossMap = t; m.glossMapChannel = 'a'; m.gloss = 1.12; }), glazed = t => { const m = masked(t); Tex.slim(t, [m], 'glass'); return m; };
    mats.road = std(m => { m.diffuseMap = (Ground.tex && Ground.tex.road) || roadTex(); m.gloss = .28; }); mats.walk = std(m => { m.diffuseMap = (Ground.tex && Ground.tex.walk) || walkTex(); m.gloss = .18; }); mats.grass = std(m => { m.diffuseMap = (Ground.tex && Ground.tex.grass) || grassTex(); m.gloss = .1; }); mats.roof = std(m => { m.diffuseMap = mats.road.diffuseMap; m.gloss = .1; });
    mats.wire = Street.wire(); mats.rails = Street.rails(); // overhead wires, rails in the street
    mats.bars = Buildings.bars(std);
    yield; mats.plain = std(m => { m.gloss = .38; }); if (window.Walls) mats.fine = Fade.near(std(m => { m.gloss = .3; }), ...Walls.FAR); if (window.Detail) mats.detail = Detail.material(); mats.two = std(m => { m.gloss = .2; m.cull = pc.CULLFACE_NONE; m.twoSidedLighting = true; }); if (window.Clutter) mats.cloth = Clutter.cloth(std);
    mats.paint0 = std(m => { m.depthBias = -1; m.slopeDepthBias = -1; m.gloss = .25; }); mats.paint = std(m => { m.depthBias = -2; m.slopeDepthBias = -2; m.gloss = .3; }); for (const k of ['paint0', 'paint']) Street.domes(mats[k]);
    const pic = function* (n, ...a) { yield; return window.Paint && (yield* Paint.ready(n, ...a)) || Tex[n](...a); }; mats.ground = glazed(yield* pic('groundTex')); mats.groundb = glazed(yield* pic('groundTex', 'brick')); mats.shop = glazed(yield* pic('shopTex')); yield; mats.text = std(m => { m.diffuseMap = tex(tc, null, { clamp: 1, name: 'names' }); m.gloss = .35; }); Tex.slim(mats.text.diffuseMap, [mats.text]); Shops.aged(mats.text); Shops.onCloth(mats.text); yield; mats.sign = std(m => { m.diffuseMap = signTex(d.sgn); m.gloss = .4; m.alphaTest = .5; m.cull = pc.CULLFACE_NONE; m.twoSidedLighting = true; m.opacityMap = m.diffuseMap; m.opacityMapChannel = 'a'; }); Tex.slim(mats.sign.diffuseMap, [mats.sign], 'cut'); Tex.cut(mats.sign); Street.sheeting(mats.sign);
    yield; mats.leaf = std(); Tex.skipLeaf(); // only marks crowns for the shadow sweep in sky.js, never seen: needs no picture
    for (const k of City.used) if (k.startsWith('f_')) { yield; const [, p, w] = k.split('_'), m = mats[k] = glazed(yield* pic('facade', p, w)), n = yield* pic('facadeNrm', p, w); if (n) { m.normalMap = n; m.normalMapTiling = new pc.Vec2(4, 4); m.bumpiness = .8; m.update(); } }
    yield .97; if (Plants.materials) Plants.materials(mats); yield; if (Shops.materials) Shops.materials(mats, std); Tex.free(); City.mats = mats; yield .99;
    // two surfaces in one plane: the windowed one wins over the bare wall, lettering over both. Three steps of the depth buffer, nothing anybody could see
    for (const n in mats) { const k = n === 'text2glass' ? 4 : /^text/.test(n) ? 3 : /^f_.*_(curtain|grid)$|^ground$/.test(n) ? 2 : /^hero|^shop$|^groundb$|^f_.*_(punched|ribbon)$/.test(n) ? 1 : /^f_.*_blank$/.test(n) ? -1 : 0; /* bare wall lies behind whatever is fixed to it */ if (k && !mats[n].depthBias) mats[n].depthBias = -3 * k; }
    for (const [mi, n] of made) mi.material = mats[n];
    for (const g of ['yes', 'no']) { const e = new pc.Entity(g); e.addComponent('render', { meshInstances: groups[g], castShadows: g === 'yes', receiveShadows: true }); root.addChild(e); }
    yield; if (window.Tech) Tech.finish(tex, std, root); yield; if (window.Lots) Lots.finish(tex, std, root); yield; if (window.Posters) Posters.finish(std, root); yield; if (window.Art) yield* Art.finish(std, root); yield; if (window.Lived) { const map = window.Paint && (yield* Paint.ready('marks')) || (yield* Lived.paint()); mats.marks = Lived.material(map); } yield; if (window.Ads) yield* Ads.finish(std, root); yield; if (window.Detail) yield* Detail.start(root); yield;
    // signal lamps
    City.lamps = {}; const lm = Street.lens();
    for (const k in City.lampBuf) { const e = new pc.Entity(k); e.addComponent('render', { meshInstances: [City.meshFrom(City.lampBuf[k], lm)], castShadows: false }); e.enabled = false; root.addChild(e); City.lamps[k] = e; }
    City.stats = { tris, meshes: groups.yes.length + groups.no.length }; bufs.clear(); sent = null; City.lampBuf = null; app.root.addChild(root); return City.root = root;
  }
  City.Buf = Buf; City.hex = H;
}
