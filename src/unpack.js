// Unpack: turns the model bundles (models/*.png, written by scripts/pack.mjs) back into the .glb files they were made from: every number the same, points and triangles in another order.
//
//   await Unpack.pack(source, give, tick)   source: Response, ReadableStream or ArrayBuffer. give(name, glb) is called for each model as soon as its bytes are there, and waited for;
//                              the glb is an ArrayBuffer of its own. tick(n): n more bytes came in. Fails on a cut or damaged file
//   Unpack.codec, .reader, .size            the model coder itself; scripts/pack.mjs runs the same code with a writer in place of the reader
//
// All of it is one function that uses nothing from outside, so that a worker can be made of its text: `(${unpacker})()`.
const unpacker = () => {
  const Unpack = {};
  // ---------- the model coder. What a phone's graphics chip gets is number for number the model, in another order: triangles are written from edge to edge over the surface, points in the
  // order they are met. So almost every number can be guessed from what is there already, and only the small error is stored, in an adaptive binary code (each yes or no costs the less the
  // surer the guess was). A mirrored half is stored as such; normals are guessed from the triangles, places on a picture from the triangle's shape, movements from the person before.
  // The same code writes (C = the writer of scripts/pack.mjs, E = what is to be written) and reads (C = reader, E = nothing), so both always guess alike.
  const NUM = 200, SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  let CTX = 0; const room = n => (CTX += n) - n, nums = n => room(n * NUM);
  const reader = () => {
    const A = new Uint16Array(CTX).fill(32768), B = new Uint16Array(CTX).fill(32768); let buf = null, range = 0, code = 0, at = 0;
    const bit = i => { const a = A[i], b = B[i], m = (range >>> 12) * (a + b >>> 5); let v = 0; if (code < m) { range = m; A[i] = a + (65535 - a >> 4); B[i] = b + (65535 - b >> 7); v = 1; } else { code -= m; range -= m; A[i] = a - (a >> 4); B[i] = b - (b >> 7); } while (range < 8388608) { range <<= 8; code = code << 8 | buf[at++]; } return v; };
    const raw = n => { let v = 0; while (n > 0) { const k = n > 8 ? 8 : n, r = range >>> k; let q = code / r | 0; if (q >> k) q = (1 << k) - 1; code -= q * r; range = r; v = v << k | q; n -= k; while (range < 8388608) { range <<= 8; code = code << 8 | buf[at++]; } } return v; };
    const tree = (i, n) => { let k = 1; for (let q = 0; q < n; q++) k = k << 1 | bit(i + k); return k - (1 << n); };
    const num = i => { // the same as bits one after the other, with the state at hand in local variables: half of all the time goes here
      let R = range, K = code, P = at, q = 1; const B_ = buf;
      do { const x = i + q, a = A[x], b = B[x], m = (R >>> 12) * (a + b >>> 5); if (K < m) { R = m; A[x] = a + (65535 - a >> 4); B[x] = b + (65535 - b >> 7); q = q << 1 | 1; } else { K -= m; R -= m; A[x] = a - (a >> 4); B[x] = b - (b >> 7); q <<= 1; } while (R < 8388608) { R <<= 8; K = K << 8 | B_[P++]; } } while (q < 16);
      let k = q - 16; if (!k) { range = R; code = K; at = P; return 0; } if (k === 15) { range = R; code = K; at = P; k += tree(i + 15, 4); R = range; K = code; P = at; }
      const c = i + 33 + k * 5, n = k < 4 ? k : 4; let v = 1, s = 0, x = i + 32;
      for (let j = 0; j < n; j++) { const a = A[x], b = B[x], m = (R >>> 12) * (a + b >>> 5); let e = 0; if (K < m) { R = m; A[x] = a + (65535 - a >> 4); B[x] = b + (65535 - b >> 7); e = 1; } else { K -= m; R -= m; A[x] = a - (a >> 4); B[x] = b - (b >> 7); } while (R < 8388608) { R <<= 8; K = K << 8 | B_[P++]; } if (j) { v = v << 1 | e; x = c + j * 2 - 1 + e; } else { s = e; x = c; } }
      for (let l = k - 4; l > 0;) { const w = l > 8 ? 8 : l; R >>>= w; let e = K / R | 0; if (e >> w) e = (1 << w) - 1; K -= e * R; v = v << w | e; l -= w; while (R < 8388608) { R <<= 8; K = K << 8 | B_[P++]; } }
      range = R; code = K; at = P; return s ? -v : v; };
    return { bit, raw, tree, num, open(b, p) { buf = b; at = p; range = 0x7fffffff; code = 0; for (let i = 0; i < 4; i++) code = code << 8 | buf[at++]; } };
  };
  // contexts
  const X_OP = room(4 * 5 * 36 * 4), X_START = room(16), X_REF = nums(1), X_SAME = room(64), X_LIST = room(16), X_MF = room(64), X_MN = room(8), X_MREF = nums(1), X_MSAME = room(64), X_HEAD = nums(8);
  const X_EQ = room(3 * 64), X_GRID = room(3 * 4), X_POS = nums(3 * 3 * 4), X_ORD = nums(3 * 4 + 12), X_SEEN = room(64), X_BIG = room(8);
  const X_NRM = nums(3 * 6), X_NMEQ = room(8), X_CEQ = room(64), X_COL = nums(4 * 4 * 2), X_GEN = nums(6 * 4 * 5), X_GEQ = room(6 * 8);
  const X_LIT = room(256 * 256), X_MATCH = room(4), X_REP = room(4), X_LEN = nums(2), X_DIST = nums(1), X_UV = nums(24), X_JNT = room(4 * 4 * 8 + 4 * 256), X_WGT = nums(8), X_ANIM = nums(16), X_FTURN = nums(3), X_ROW = nums(3), X_KEEP = nums(3), X_SWAP = nums(3), X_AEQ = room(64);
  const F1 = new Float32Array(1), I1 = new Int32Array(F1.buffer), bitsOf = v => { F1[0] = v; return I1[0]; }, valOf = b => { I1[0] = b; return F1[0]; }, ord = b => b < 0 ? -2147483649 - b | 0 : b; // ord: floats in a row, as whole numbers

  const codec = C => {
    const HK = new Int32Array(1 << 18), HV = new Int32Array(1 << 18);
    let text = new Uint8Array(1 << 16), tn = 0; // all JSON so far
    const grow = n => { if (tn + n > text.length) { const t = new Uint8Array(Math.max(tn + n, text.length * 2)); t.set(text); text = t; } };
    function words(E) { // E: bytes to write. LZ over everything told so far
      const n = E ? C.num(X_HEAD, E.length) : C.num(X_HEAD), from = tn; grow(n); let last = 1, m = 0; const end = tn + n;
      while (tn < end) { const w = E ? E.next(text, tn, last) : null; // w: [len, dist] or null
        if (C.bit(X_MATCH + m, w && w[0] ? 1 : 0)) { const rep = C.bit(X_REP + m, w && w[1] === last ? 1 : 0), d = rep ? last : C.num(X_DIST, w && w[1]), l = C.num(X_LEN + rep * NUM, w && w[0]) ; last = d; for (let i = 0; i < l; i++, tn++) text[tn] = text[tn - d]; m = 1; }
        else { text[tn] = C.tree(X_LIT + (tn ? text[tn - 1] : 0) * 256, 8, E ? E.byte(tn - from) : 0); tn++; m = 0; } }
      return text.subarray(from, tn);
    }
    // ---------- which points make the triangles. Grows over the surface from edge to edge; M: what comes out
    function connect(nT, all, nP, nW, E) { // nT triangles of all: the others are mirror images
      const cap = 3 * nT + 8, gs = new Int32Array(cap), g0 = new Int32Array(cap), g1 = new Int32Array(cap), go = new Int32Array(cap), nx = new Int32Array(cap), pv = new Int32Array(cap), live = new Uint8Array(cap), inl = new Uint8Array(cap), stack = new Int32Array(cap * 2);
      const node = new Int32Array(nW), wnext = new Int32Array(nW), head = new Int32Array(nP).fill(-1), at = new Int32Array(nP).fill(-1), val = new Uint8Array(nP), NA = new Int32Array(nP).fill(-1), NB = new Int32Array(nP).fill(-1), NO = new Int32Array(nP).fill(-1), RA = new Int32Array(nW).fill(-1), RB = new Int32Array(nW).fill(-1), RO = new Int32Array(nW).fill(-1), RK = new Uint8Array(nW), RT = new Int32Array(nW).fill(-1), TV = new Int32Array(all * 3);
      let np = 0, nw = 0, ng = 0, sp = 0, prev = 0, sa = 1;
      const fresh = p => { const w = nw++; node[w] = p; wnext[w] = head[p]; head[p] = w; return w; };
      const pick = (p, c, x, want) => { if (c >= 0 && C.bit(x, want === c ? 1 : 0)) return c; let k = 0; for (let w = head[p]; w >= 0; w = wnext[w]) if (w !== c) { if (C.bit(X_LIST + k, want === w ? 1 : 0)) return w; if (k < 7) k++; } const w = fresh(p); RA[w] = c >= 0 ? c : wnext[w]; RK[w] = 1; return w; };
      const kill = g => { live[g] = 0; inl[g] = 0; };
      const zip = g => { for (; ;) { const h = nx[g]; if (h === g || !live[g] || !live[h] || gs[nx[h]] !== gs[g]) return; const p = pv[g], r = nx[h]; kill(g); kill(h); if (r === g) return; nx[p] = r; pv[r] = p; g = p; } };
      for (let t = 0; t < nT; t++) {
        let g = -1; while (sp) { const q = stack[--sp]; if (live[q]) { const n = nx[q], p = pv[q], a = gs[q], b = gs[n], e = gs[nx[n]], s = gs[p], canF = live[n] && e !== a ? 1 : 0, canB = live[p] && s !== b ? 1 : 0;
          const want = E ? E.op(a, b, canF ? e : -1, canB ? s : -1) : 0, x = X_OP + (((prev * 4 + canF * 2 + canB) * 6 + Math.max(0, Math.min(5, val[b] - 2))) * 6 + Math.max(0, Math.min(5, val[a] - 2))) * 4; // want: 0 none, 1 new, 2 forward, 3 back, 4 elsewhere
          if (C.bit(x, want === 0 ? 1 : 0)) { live[q] = 0; prev = 0; continue; }
          const op = C.bit(x + 1, want === 1 ? 1 : 0) ? 1 : canF && C.bit(x + 2, want === 2 ? 1 : 0) ? 2 : canB && C.bit(x + 3, want === 3 ? 1 : 0) ? 3 : 4; prev = op; g = q;
          let n0 = nw; const wa = pick(a, g0[g], X_SAME + sa * 2, E ? E.wedge(1) : 0), wb = pick(b, g1[g], X_SAME + 8 + (sa * 2 + (wa === g0[g] ? 1 : 0)) * 2, E ? E.wedge(0) : 0); if (wa >= n0) RT[wa] = t * 3 + 1; if (wb >= n0) RT[wb] = t * 3; n0 = nw; sa = wa === g0[g] && wb === g1[g] ? 1 : 0; if (E) { E.made(1, wa); E.made(0, wb); }
          let c, wc; const o = go[g];
          if (op === 1) { c = np++; NA[c] = a; NB[c] = b; NO[c] = node[o]; wc = fresh(c); RA[wc] = wa; RB[wc] = wb; RO[wc] = sa ? o : -1; if (E) E.born(c); }
          else if (op === 2) { c = e; wc = pick(c, g1[n], X_SAME + 32 + sa * 2, E ? E.wedge(2) : 0); } else if (op === 3) { c = s; wc = pick(c, g0[p], X_SAME + 40 + sa * 2, E ? E.wedge(2) : 0); }
          else { c = np - 1 - C.num(X_REF, E ? np - 1 - E.ref() : 0); wc = pick(c, -1, 0, E ? E.wedge(2) : 0); }
          if (wc >= n0) RT[wc] = t * 3 + 2; if (E) E.made(2, wc); TV[t * 3] = wb; TV[t * 3 + 1] = wa; TV[t * 3 + 2] = wc; val[a]++; val[b]++; val[c]++;
          if (op === 2) { g1[g] = wc; g0[g] = wa; go[g] = wb; kill(n); const r = nx[n]; nx[g] = r; pv[r] = g; stack[sp++] = g; zip(g); }
          else if (op === 3) { g0[p] = wc; g1[p] = wb; go[p] = wa; kill(g); nx[p] = n; pv[n] = p; stack[sp++] = p; zip(p); }
          else { const h = ng++; g0[g] = wa; g1[g] = wc; go[g] = wb; gs[h] = c; g0[h] = wc; g1[h] = wb; go[h] = wa; live[h] = inl[h] = 1; nx[h] = n; pv[n] = h; nx[g] = h; pv[h] = g; stack[sp++] = g; stack[sp++] = h;
            if (op === 4) { const k = at[c]; if (k >= 0 && inl[k] && gs[k] === c) { const y = pv[k]; nx[g] = k; pv[k] = g; nx[y] = h; pv[h] = y; zip(g); zip(y); } } at[c] = h; }
          break; } }
        if (g < 0) { if (E) E.start(); const W = [0, 0, 0]; for (let k = 0; k < 3; k++) { const q0 = nw; let p, w; if (C.bit(X_START + k * 2 + (k && W.old ? 1 : 0), E ? E.old(k) : 0)) { p = np - 1 - C.num(X_REF, E ? np - 1 - E.ref(k) : 0); W.old = 1; w = pick(p, -1, 0, E ? E.wedge(k) : 0); } else { p = np++; W.old = 0; NA[p] = k ? node[W[0]] : p - 1; NB[p] = k === 2 ? node[W[1]] : -1; w = fresh(p); RA[w] = k ? W[k - 1] : w - 1; RK[w] = 2; if (E) E.born(p, k); } if (nw > q0) RT[w] = t * 3 + k; W[k] = w; if (E) E.made(k, w); val[p]++; TV[t * 3 + k] = w; }
          for (let k = 0; k < 3; k++) { const h = ng + k; gs[h] = node[W[k]]; g0[h] = W[k]; g1[h] = W[(k + 1) % 3]; go[h] = W[(k + 2) % 3]; nx[h] = ng + (k + 1) % 3; pv[h] = ng + (k + 2) % 3; live[h] = inl[h] = 1; at[gs[h]] = h; } stack[sp++] = ng + 2; stack[sp++] = ng + 1; stack[sp++] = ng; ng += 3; prev = 1; sa = 1; }
      }
      return { pick, add: fresh, node, wnext, head, NA, NB, NO, RA, RB, RO, RK, RT, TV, get nw() { return nw; }, get np() { return np; }, set np(v) { np = v; } };
    }
    // ---------- where the points are. PB: the numbers as stored (floats as their bits), PV: their value
    const len2 = v => { v = v < 0 ? -v : v; return v < 4 ? 0 : v < 32 ? 1 : v < 512 ? 2 : 3; };
    function place(Z, PB, PV, isF, K, E) {
      const { NA, NB, NO, np } = Z, H = [0, 0, 0], G = [0, 0, 0], L = [0, 0, 0], S = [0, 0, 0];
      for (let i = 0; i < np; i++) { const a = NA[i] * 3, b = NB[i] * 3, o = NO[i] * 3;
        for (let c = 0; c < 3; c++) { const at = i * 3 + c, A = a < 0 ? 0 : PB[a + c], want = E ? E.pos(i, c) : 0; let v = 0;
          const flat = b >= 0 && PB[b + c] === A ? 1 : 0, x = X_EQ + c * 64 + (H[c] * 2 + flat) * 2;
          if (a >= 0 && C.bit(x, want === A ? 1 : 0)) { v = A; H[c] = H[c] % 3 * 3; }
          else if (b >= 0 && !flat && C.bit(x + 1, want === PB[b + c] ? 1 : 0)) { v = PB[b + c]; H[c] = H[c] % 3 * 3 + 1; }
          else { H[c] = H[c] % 3 * 3 + 2; const p = a < 0 ? 0 : o >= 0 ? PV[a + c] + PV[b + c] - PV[o + c] : PV[a + c];
            if (!isF) { const q = Math.round(p), r = C.num(X_POS + (c * 4 + L[c]) * NUM, want - q); L[c] = len2(r); v = q + r; }
            else { let k = 0, on = 0; if (K) { if (E) { const f = valOf(want); k = Math.round(f * K); on = bitsOf(k / K) === want ? 1 : 0; } on = C.bit(X_GRID + c * 2 + G[c], on); G[c] = on; }
              if (on) { const q = Math.round(p * K), r = C.num(X_POS + (12 + c * 4 + L[c]) * NUM, k - q); L[c] = len2(r); v = bitsOf((q + r) / K); }
              else { // a cell of a quarter of a millimetre first, then the exact value: often one that this axis has had before, in the model or its simpler versions
                const w = E ? Math.abs(valOf(want)) : 0, g = E ? Math.floor(w * 4096) * (want < 0 ? -1 : 1) : 0, q = Math.trunc(p * 4096), r = C.num(X_ORD + (c * 4 + L[c]) * NUM, g - q); L[c] = len2(r); const k = q + r, m = k < 0 ? -k : k, neg = k < 0 || !k && C.bit(X_BIG, want < 0 ? 1 : 0);
                const h = (Math.imul(m * 3 + c, 0x9e3779b1) >>> 15) * 2, key = m * 3 + c + 1, wa = want & 0x7fffffff; let u;
                const x = X_SEEN + c * 16 + S[c] * 2, h0 = HK[h] === key, h1 = HK[h + 1] === key;
                if (h0 && C.bit(x, HV[h] === wa ? 1 : 0)) { u = HV[h]; S[c] = S[c] * 2 & 7 | 1; } else if (h1 && C.bit(x + 1, HV[h + 1] === wa ? 1 : 0)) { u = HV[h + 1]; S[c] = S[c] * 2 & 7 | 1; }
                else { if (h0) S[c] = S[c] * 2 & 7; const lo = bitsOf(m / 4096), n = 32 - Math.clz32(bitsOf((m + 1) / 4096) - lo - 1); u = lo + C.raw(n, wa - lo); HK[h + 1] = HK[h]; HV[h + 1] = HV[h]; HK[h] = key; HV[h] = u; }
                v = neg ? u | -2147483648 : u; } } }
          PB[at] = v; PV[at] = isF ? valOf(v) : v; } }
    }
    // the other half of a car: triangles that are there a second time with left and right exchanged
    function mirror(Z, nT1, nT, PB, PV, isF, E) {
      const { TV, node, NA, NB, RA, RK } = Z, MP = new Int32Array(Z.np).fill(-1), MW = new Int32Array(Z.nw).fill(-1); let t2 = nT1, last = 1, sm = 1;
      for (let t = 0; t2 < nT; t++) { const f = C.bit(X_MF + last, E ? E.twin(t) : 0); last = (last * 2 + f) & 15; if (!f) continue;
        for (let j = 0; j < 3; j++) { const w = TV[t * 3 + (3 - j) % 3], p = node[w], mid = PV[p * 3] === 0; let q = mid ? p : MP[p];
          if (q < 0) { if (C.bit(X_MN, E ? E.fresh2(j) : 0)) { q = Z.np++; PV[q * 3] = -PV[p * 3]; PB[q * 3] = isF ? PB[p * 3] ^ -2147483648 : -PB[p * 3]; for (let c = 1; c < 3; c++) { PB[q * 3 + c] = PB[p * 3 + c]; PV[q * 3 + c] = PV[p * 3 + c]; } if (E) E.born(q, j); } else q = Z.np - 1 - C.num(X_MREF, E ? Z.np - 1 - E.ref(j) : 0); MP[p] = q; if (q < MP.length) MP[q] = p; }
          const had = MW[w] >= 0, c = had ? MW[w] : mid ? w : -1, n = Z.nw, v = Z.pick(q, c, X_MSAME + (mid ? 4 : 0) + (had ? 2 : 0) + sm, E ? E.wedge(j) : 0); if (c >= 0) sm = v === c ? 1 : 0; if (Z.nw > n) { RA[v] = w; RK[v] = 3; Z.RT[v] = t2 * 3 + j; } MW[w] = v; if (E) E.made(j, v); TV[t2 * 3 + j] = v; }
        t2++; }
    }
    function loose(Z, nW, PB, PV, isF, E) { // points no triangle uses: they come last, as they are
      while (Z.nw < nW) { const q = Z.np++, w = Z.add(q); Z.RA[w] = w - 1; Z.RK[w] = 2; if (E) E.lost(w, q); for (let c = 0; c < 3; c++) { const x = E ? E.pos(q, c) : 0, v = C.raw(16, x >>> 16) << 16 | C.raw(16, x & 65535); PB[q * 3 + c] = v; PV[q * 3 + c] = isF ? valOf(v) : v; } }
    }
    // ---------- normals: guessed from the triangles around
    function guess(Z, nT, PV) {
      const { TV, node, nw } = Z, S = new Float64Array(nw * 4); for (let t = 0; t < nT; t++) { const u = TV[t * 3], v = TV[t * 3 + 1], w = TV[t * 3 + 2], a = node[u] * 3, b = node[v] * 3, c = node[w] * 3, ux = PV[b] - PV[a], uy = PV[b + 1] - PV[a + 1], uz = PV[b + 2] - PV[a + 2], vx = PV[c] - PV[a], vy = PV[c + 1] - PV[a + 1], vz = PV[c + 2] - PV[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z); S[u * 4] += x; S[u * 4 + 1] += y; S[u * 4 + 2] += z; S[u * 4 + 3] += l; S[v * 4] += x; S[v * 4 + 1] += y; S[v * 4 + 2] += z; S[v * 4 + 3] += l; S[w * 4] += x; S[w * 4 + 1] += y; S[w * 4 + 2] += z; S[w * 4 + 3] += l; }
      return S;
    }
    function normals(Z, S, N, M, isF, K, E) { // M: the number that stands for 1. N: numbers as stored
      const { RA, RK, nw } = Z, f = [0, 0, 0], val = v => isF ? valOf(v) * M : v; let eq = 1, lm = 0;
      for (let i = 0; i < nw; i++) { const r = RA[i], at = i * 3; let k;
        if (RK[i] === 3) { const mx = isF ? N[r * 3] ? N[r * 3] ^ -2147483648 : 0 : -N[r * 3]; eq = C.bit(X_NMEQ + eq, E && E.nrm(i, 0) === mx && E.nrm(i, 1) === N[r * 3 + 1] && E.nrm(i, 2) === N[r * 3 + 2] ? 1 : 0); if (eq) { N[at] = mx; N[at + 1] = N[r * 3 + 1]; N[at + 2] = N[r * 3 + 2]; continue; } f[0] = val(mx); f[1] = val(N[r * 3 + 1]); f[2] = val(N[r * 3 + 2]); k = 0; }
        else { const x = S[i * 4], y = S[i * 4 + 1], z = S[i * 4 + 2], l = Math.sqrt(x * x + y * y + z * z), q = l / (S[i * 4 + 3] || 1); if (l > 0) { f[0] = x / l * M; f[1] = y / l * M; f[2] = z / l * M; } else { f[0] = f[2] = 0; f[1] = M; } k = q > .99999 ? 1 : q > .995 ? 2 : q > .95 ? 3 : 4; }
        const X = Math.abs(f[0]), Y = Math.abs(f[1]), Q = Math.abs(f[2]), c3 = X > Y && X > Q ? 0 : Y > Q ? 1 : 2, c1 = c3 ? 0 : 1, c2 = c3 === 2 ? 1 : 2; let u = 0, r1 = 0;
        for (let j = 0; j < 3; j++) { const c = j ? j === 1 ? c2 : c3 : c1, p = j < 2 ? f[c] : (f[c] < 0 ? -1 : 1) * Math.sqrt(Math.max(0, M * M - u)), want = E ? E.nrm(i, c) : 0; let v;
          const x = X_NRM + (Math.min(j, 1) * 6 + (j < 2 ? k : r1 ? 5 : 0) + (j === 2 ? 6 : 0)) * NUM;
          if (!isF) { const q = Math.round(p), e = C.num(x, want - q); v = q + e; if (e) r1 = 1; u += v * v; } else if (K) { const q = Math.round(p / M * K), e = C.num(x, E ? Math.round(valOf(want) * K) - q : 0); v = bitsOf((q + e) / K); if (e) r1 = 1; u += ((q + e) / K * M) ** 2; }
          else { const q = ord(bitsOf(p / M)); let e = E ? ord(want) - q : 0; if (C.bit(X_BIG + 1 + j, e >= 1073741824 || e <= -1073741824 ? 1 : 0)) v = C.raw(16, want >>> 16) << 16 | C.raw(16, want & 65535); else { e = C.num(X_ORD + (12 + j) * NUM, e); v = ord(q + e | 0); } u += (valOf(v) * M) ** 2; }
          N[at + c] = v; } }
    }
    function colours(Z, V, n, E) {
      const { RA, RB, RK, nw } = Z; let eq = 1; for (let i = 0; i < nw; i++) { const k = RK[i], a = RA[i] * n, b = RB[i] * n, at = i * n; let same = 0;
        if (a >= 0 && C.bit(X_CEQ + k * 4 + (eq & 3), same = E ? E.all(i, a) : 0) ) { for (let c = 0; c < n; c++) V[at + c] = V[a + c]; eq = eq * 2 + 1; continue; }
        if (b >= 0 && C.bit(X_CEQ + 32 + (eq & 3), E ? E.all(i, b) : 0)) { for (let c = 0; c < n; c++) V[at + c] = V[b + c]; eq = eq * 2; continue; } eq = eq * 2;
        let g = 1; for (let c = 0; c < n; c++) { const p = a < 0 ? 128 : b >= 0 ? (V[a + c] + V[b + c]) / 2 : V[a + c], q = c && c < 3 ? Math.min(255, Math.round(p * g)) : Math.round(p), r = C.num(X_COL + (k * 4 + c) * NUM, E ? E.want(i, c) - q : 0); V[at + c] = q + r; if (!c) g = p > 0 ? V[at] / p : 1; } }
    }
    // joints and weights of a body, four each
    function limbs(Z, J, W, E, F) {
      const { RA, RB, nw } = Z; let eq = 1; for (let i = 0; i < nw; i++) { const a = RA[i] * 4, b = RB[i] * 4, at = i * 4;
        if (a >= 0 && C.bit(X_JNT + (eq & 3), E && E.all(i, a) && F.all(i, a) ? 1 : 0)) { for (let c = 0; c < 4; c++) { J[at + c] = J[a + c]; W[at + c] = W[a + c]; } eq = eq * 2 + 1; continue; } eq = eq * 2; let left = 255;
        for (let c = 0; c < 4; c++) { const x = X_JNT + 8 + c * 8 + (left ? 0 : 4), want = E ? E.want(i, c) : 0; let j; if (a >= 0 && C.bit(x, want === J[a + c] ? 1 : 0)) j = J[a + c]; else if (b >= 0 && J[b + c] !== J[a + c] && C.bit(x + 1, want === J[b + c] ? 1 : 0)) j = J[b + c]; else j = C.tree(X_JNT + 64 + c * 64, 6, want); J[at + c] = j;
          let s = 0, m = 0; if (a >= 0) for (let q = 0; q < 4; q++) if (J[a + q] === j) { s += W[a + q]; m++; break; } if (b >= 0) for (let q = 0; q < 4; q++) if (J[b + q] === j) { s += W[b + q]; m++; break; } const p = c === 3 ? left : Math.min(left, m ? Math.round(s / m) : left >> 1); const w = p + C.num(X_WGT + (left ? c : 4 + c) * NUM, F ? F.want(i, c) - p : 0); W[at + c] = w; left -= w; } }
    }
    // the place on a picture: a triangle has about the same shape there as in space. tall: height of the picture by its width
    function onto(Z, V, PV, tall, E) {
      const { RA, RT, TV, node, nw } = Z, L = [0, 0]; let sg = 1, eq = 1; for (let i = 0; i < nw; i++) { const r = RT[i], at = i * 2; let a = -1, b = -1; if (r >= 0) { const t = r - r % 3, u = TV[t + (r + 1) % 3], v = TV[t + (r + 2) % 3]; if (u < i) a = u; if (v < i) { if (a < 0) a = v; else b = v; } }
        let x, y, k = 0, h = 0, ax = 0, ay = 0, dx = 0, dy = 0; if (b >= 0) { const A = node[a] * 3, B = node[b] * 3, Q = node[i] * 3, ex = PV[B] - PV[A], ey = PV[B + 1] - PV[A + 1], ez = PV[B + 2] - PV[A + 2], fx = PV[Q] - PV[A], fy = PV[Q + 1] - PV[A + 1], fz = PV[Q + 2] - PV[A + 2], ee = ex * ex + ey * ey + ez * ez; ax = V[a * 2]; ay = V[a * 2 + 1]; dx = V[b * 2] - ax; dy = V[b * 2 + 1] - ay; const s = ee > 0 ? (ex * fx + ey * fy + ez * fz) / ee : 0; h = ee > 0 ? Math.sqrt(Math.max(0, (fx * fx + fy * fy + fz * fz) / ee - s * s)) : 0; x = ax + s * dx - sg * h * dy * tall; y = ay + s * dy + sg * h * dx / tall; k = 1; }
        else if (a >= 0) { x = V[a * 2]; y = V[a * 2 + 1]; } else { const q = RA[i]; x = q < 0 ? 0 : V[q * 2]; y = q < 0 ? 0 : V[q * 2 + 1]; k = 2; }
        const m = a >= 0 ? a * 2 : RA[i] * 2; if (m >= 0 && C.bit(X_GEQ + 16 + k * 2 + (eq & 1), E ? E.all(i, m) : 0)) { V[at] = V[m]; V[at + 1] = V[m + 1]; eq = 1; continue; } eq = 0;
        for (let c = 0; c < 2; c++) { const q = Math.round(c ? y : x), e = C.num(X_UV + ((k * 2 + c) * 4 + L[c]) * NUM, E ? E.want(i, c) - q : 0); L[c] = len2(e); V[at + c] = q + e; }
        if (k === 1 && h > 0) { const o = dx * (V[at + 1] - ay) - dy * (V[at] - ax); if (o) sg = o > 0 ? 1 : -1; } }
    }
    function plain(Z, V, n, isF, uv, E) { // any other property
      const { RA, RB, RO, nw } = Z, L = [0, 0, 0, 0]; let eq = 1; for (let i = 0; i < nw; i++) { const a = RA[i] * n, b = RB[i] * n, o = RO[i] * n, at = i * n; if (a >= 0 && C.bit(X_GEQ + (uv ? 0 : 8) + (eq & 3), E ? E.all(i, a) : 0)) { for (let c = 0; c < n; c++) V[at + c] = V[a + c]; eq = eq * 2 + 1; continue; } eq = eq * 2;
        for (let c = 0; c < n; c++) { const f = q => isF ? valOf(V[q + c]) : V[q + c], p = a < 0 ? 0 : uv && o >= 0 ? f(a) + f(b) - f(o) : b >= 0 ? (f(a) + f(b)) / 2 : f(a), want = E ? E.want(i, c) : 0; let v;
          if (isF) { const q = ord(bitsOf(p)); let e = E ? ord(want) - q : 0; if (C.bit(X_BIG + 4, e >= 1073741824 || e <= -1073741824 ? 1 : 0)) v = C.raw(16, want >>> 16) << 16 | C.raw(16, want & 65535); else { e = C.num(X_ORD + (15 + (uv ? 0 : 3)) * NUM, e); v = ord(q + e | 0); } } else { const q = Math.round(p), e = C.num(X_GEN + ((uv ? 0 : 1) * 16 + Math.min(c, 3) * 4 + L[c & 3]) * NUM, want - q); L[c & 3] = len2(e); v = q + e; } V[at + c] = v; } }
    }
    // ---------- movement: turns (four numbers of length one, the largest follows from the others) and everything else in rows
    const far = v => v >= 1073741824 || v <= -1073741824 ? 1 : 0, wide = (x, want) => { const h = C.raw(16, want >>> 16); return h << 16 | C.raw(16, want & 65535); };
    const real = (x, b, p, want) => { const q = ord(bitsOf(p)); let e = E0 ? ord(want) - q : 0; if (C.bit(b, far(e))) return wide(0, want); e = C.num(x, e); return ord(q + e | 0); }; // a float near p
    function turns(V, n, isF, old, first, E) { // old: the same movement of the one before, first: how this joint stood last
      const L = [0, 0, 0, 0], p = [0, 0, 0, 0], one = isF ? 1 : 32767, val = isF ? valOf : v => v, m = old ? Math.min(n, old.length / 4) : 0;
      for (let i = 0; i < n; i++) { const at = i * 4; let g = 0, u = 0;
        for (let c = 0; c < 4; c++) { const l = i ? val(V[at - 4 + c]) : 0; p[c] = i ? i < m ? l + val(old[at + c]) - val(old[at - 4 + c]) : i > 1 ? l + (l - val(V[at - 8 + c])) * .8 : l : m ? val(old[c]) : first ? val(first[c]) : c === 3 ? one : 0; if (c && Math.abs(p[c]) > Math.abs(p[g])) g = c; }
        for (let j = 0; j < 4; j++) { const c = j === 3 ? g : j < g ? j : j + 1; if (j === 3) p[c] = (p[c] < 0 ? -1 : 1) * Math.sqrt(Math.max(0, one * one - u)); const x = j === 3 ? 8 : (i ? i < m ? 0 : 12 : 4) + L[c]; let v; const want = E ? E.want(i, c) : 0;
          if (isF) v = real(X_FTURN + (j === 3 ? 2 : i ? 1 : 0) * NUM, X_BIG + 5, p[c], want); else { const q = Math.round(p[c]), e = C.num(X_ANIM + x * NUM, want - q); if (j < 3) L[c] = len2(e); v = q + e; } V[at + c] = v; u += val(v) * val(v); } }
    }
    function rows(V, count, n, isF, first, kind, E) { for (let i = 0; i < count; i++) for (let c = 0; c < n; c++) { const at = i * n + c, f = q => isF ? valOf(V[q]) : V[q], p = i ? kind && i > 1 ? 2 * f(at - n) - f(at - 2 * n) : f(at - n) : first ? isF ? valOf(first[c]) : first[c] : 0, want = E ? E.want(i, c) : 0; const eq = !kind && i ? V[at - n] : first && !i ? first[c] : null; if (eq !== null && C.bit(X_AEQ + (i ? 1 : 0), want === eq ? 1 : 0)) { V[at] = eq; continue; } if (isF) V[at] = real(X_ROW + kind * NUM, X_BIG + 6, p, want); else { const q = Math.round(p); V[at] = q + C.num(X_ROW + 2 * NUM, want - q); } } }

    // ---------- a whole model. E: what to write; without it, read and give the .glb
    const past = new Map(), stood = new Map(); let E0 = null;
    return (E, tail) => {
      E0 = E || null; const text = words(E && E.text), J = JSON.parse(new TextDecoder().decode(text)), at0 = 28 + text.length, g = new Uint8Array(C.num(X_HEAD + NUM, E && E.size)); let cut = 0;
      { const h = new Uint32Array(g.buffer, 0, 5); h[0] = 0x46546c67; h[1] = 2; h[2] = g.length; h[3] = text.length; h[4] = 0x4e4f534a; g.set(text, 20); const b = new Uint32Array(g.buffer, 20 + text.length, 2); b[0] = g.length - at0; b[1] = 0x004e4942; }
      const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Int32Array, 5126: Int32Array }, acc = J.accessors || [], done = new Uint8Array(acc.length), used = new Uint8Array(J.bufferViews.length);
      for (const A of acc) if (A.bufferView !== undefined) used[A.bufferView] = 1;
      const put = (i, V) => { const A = acc[i], v = J.bufferViews[A.bufferView], n = WIDE[A.type], w = SIZE[A.componentType], st = (v.byteStride && v.target ? v.byteStride : w * n) / w, o = new TYPE[A.componentType](g.buffer, at0 + (v.byteOffset || 0) + (A.byteOffset || 0), (A.count - 1) * st + n); done[i] = 1; if (st === n) { o.set(V); return; } for (let k = 0, q = 0, r = 0; k < A.count; k++, q += st) for (let c = 0; c < n; c++) o[q + c] = V[r++]; };
      for (let mi = 0; mi < (J.meshes || []).length; mi++) for (let pi = 0; pi < J.meshes[mi].primitives.length; pi++) {
        const p = J.meshes[mi].primitives[pi], a = p.attributes, P = acc[a.POSITION], nW = P.count, all = acc[p.indices].count / 3, isF = P.componentType === 5126, e = E ? E.prim(J, p) : null; let Z;
        const keep = C.raw(1, e && e.keep), K = isF ? C.raw(16, e && e.K) : 0, nT = keep ? all : C.num(X_HEAD + 2 * NUM, e && e.nT1), nP = keep ? nW : C.num(X_HEAD + 3 * NUM, e && e.nP), PB = new Int32Array(nP * 3), PV = new Float64Array(nP * 3);
        if (keep) { const same = Int32Array.from({ length: nW }, (_, i) => i), back = same.map(i => i - 1), none = new Int32Array(nW).fill(-1), TV = new Int32Array(all * 3); let l = 0; for (let i = 0; i < TV.length; i++) l = TV[i] = l + C.num(X_KEEP + i % 3 * NUM, E ? e.idx[i] - l : 0); Z = { np: nW, nw: nW, node: same, NA: back, NB: none, NO: none, RA: back, RB: none, RO: none, RK: new Uint8Array(nW), RT: none, TV }; place(Z, PB, PV, isF, K, e); }
        else { Z = connect(nT, all, nP, nW, e); place(Z, PB, PV, isF, K, e); mirror(Z, nT, all, PB, PV, isF, e); loose(Z, nW, PB, PV, isF, e); }
        for (let n = C.num(X_SWAP, E && e.swaps(Z.TV)), l = 0; n > 0; n--) { const i = l + C.num(X_SWAP + NUM, E && e.swap[0] - l), j = i + C.num(X_SWAP + 2 * NUM, E && e.swap[1] - i); if (E) e.swap.splice(0, 2); l = i; for (let c = 0; c < 3; c++) { const v = Z.TV[i * 3 + c]; Z.TV[i * 3 + c] = Z.TV[j * 3 + c]; Z.TV[j * 3 + c] = v; } } // where two triangles lie back to back, the simpler models of Fade.thin keep the first: it must be the same one
        { const V = new Int32Array(nW * 3), node = Z.node; for (let i = 0; i < nW; i++) { const q = node[i] * 3; V[i * 3] = PB[q]; V[i * 3 + 1] = PB[q + 1]; V[i * 3 + 2] = PB[q + 2]; } put(a.POSITION, V); put(p.indices, Z.TV); }
        for (const k in a) if (k !== 'POSITION' && !(k === 'WEIGHTS_0' && done[a[k]])) { const A = acc[a[k]], n = WIDE[A.type], f = A.componentType === 5126, V = new Int32Array(nW * n), o = E ? e.acc(k) : null;
          if (k === 'NORMAL' && (f || A.componentType === 5120)) { const KN = f ? C.raw(16, e && e.KN) : 0; normals(Z, guess(Z, all, PV), V, f ? 1 : 127, f, KN, o); }
          else if (k === 'JOINTS_0' && A.componentType === 5121 && acc[a.WEIGHTS_0].componentType === 5121) { const W = new Int32Array(nW * 4); limbs(Z, V, W, o, E ? e.acc('WEIGHTS_0') : null); put(a.WEIGHTS_0, W); }
          else if (A.componentType === 5121 && n > 2) colours(Z, V, n, o); else if (n === 2 && !f) onto(Z, V, PV, C.raw(12, e && e.tall) / 1024, o); else plain(Z, V, n, f, n === 2, o); put(a[k], V); }
      }
      for (const a of J.animations || []) for (const h of a.channels) { const s = a.samplers[h.sampler], i = s.output, A = acc[i]; if (!done[s.input]) { const T = acc[s.input], V = new Int32Array(T.count); rows(V, T.count, 1, true, null, 1, E && E.acc(s.input)); put(s.input, V); }
        if (done[i]) continue; const n = WIDE[A.type], f = A.componentType === 5126, V = new Int32Array(A.count * n), key = J.nodes[h.target.node].name + h.target.path, id = a.name.split('.')[0] + key, o = E ? E.acc(i) : null; if (n === 4) turns(V, A.count, f, past.get(id), stood.get(key), o); else rows(V, A.count, n, f, stood.get(key), 0, o); past.set(id, V); stood.set(key, V.slice(0, n)); put(i, V); }
      acc.forEach((A, i) => { if (done[i] || A.bufferView === undefined) return; const n = WIDE[A.type], V = new Int32Array(A.count * n); rows(V, A.count, n, A.componentType === 5126, null, 0, E && E.acc(i)); put(i, V); });
      if (tail) J.bufferViews.forEach((v, i) => { if (!used[i]) { g.set(tail.subarray(cut, cut + v.byteLength), at0 + (v.byteOffset || 0)); cut += v.byteLength; } });
      return g;
    };
  };
  Unpack.codec = codec; Unpack.reader = reader; Unpack.size = () => CTX;

  // A bundle is a picture of one point (PNG: every host serves those as they are, byte for byte) with a private chunk 'soMa' that holds the models. The picture is never drawn, only the bytes are read
  Unpack.pack = async (src, give, tick) => {
    const own = src instanceof ArrayBuffer, body = own ? null : src.getReader ? src : src.body, rd = body ? body.getReader() : null, L = [], cut = () => { throw new Error('a model file was cut off'); }; let have = 0, off = 0, last = false;
    const more = async () => { let v; if (rd) { const r = await rd.read(); if (r.done) cut(); v = r.value; } else { if (last) cut(); last = true; v = new Uint8Array(own ? src : await src.arrayBuffer()); } have += v.length; L.push(v); if (tick) tick(v.length); };
    const take = async n => { while (have < n) await more(); have -= n; const f = L[0]; if (f && f.length - off >= n) { const r = f.subarray(off, off + n); off += n; if (off === f.length) { L.shift(); off = 0; } return r; } const o = new Uint8Array(n); let k = 0; while (k < n) { const f = L[0], m = Math.min(n - k, f.length - off); o.set(f.subarray(off, off + m), k); k += m; off += m; if (off === f.length) { L.shift(); off = 0; } } return o; };
    const u32 = async () => { const b = await take(4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
    const h = await take(41); if (h[0] !== 137 || h[37] !== 115 || h[39] !== 77) throw new Error('not a model file');
    const C = reader(), model = codec(C); for (let n = await u32(); n > 0; n--) { const name = String.fromCharCode(...await take((await take(1))[0])), z = await u32(), t = await u32(), d = await take(z + t); C.open(d, 0); await give(name, model(null, d.subarray(z)).buffer); }
    while (rd) { const r = await rd.read(); if (r.done) break; if (tick) tick(r.value.length); }
  };
  return Unpack;
}, Unpack = unpacker();
if (typeof window !== 'undefined') window.Unpack = Unpack;
