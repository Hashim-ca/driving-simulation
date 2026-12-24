// The reading half of the model coder in src/unpack.js once more, in C, for WebAssembly: a phone runs this at full speed from the first model on, while script has to warm up.
// It must do exactly what the script does; scripts/pack.mjs unpacks every bundle with both and compares. Function for function the same names. X_...: places in the tables, given by make.mjs
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef double f64;
#define EXPORT __attribute__((visibility("default")))
#define FOR(i, n) for (int i = 0; i < (n); i++)
extern u8 __heap_base;
static u32 top;
static void *grab(u32 n) { if (!top) top = (u32)&__heap_base; top = (top + 15) & ~15u; u32 p = top; top += n; u32 have = __builtin_wasm_memory_size(0) << 16; if (top > have) __builtin_wasm_memory_grow(0, ((top - have) + 0xffff) >> 16); return (void *)p; }
// shelves: working arrays that serve one model after the other
enum { IN, OUT, DESC, GS, G0, G1, GO, NX, PV_, LIVE, INL, STACK, NODE, WNEXT, HEAD, AT, VAL, NA, NB, NO, RA, RB, RO, RK, RT, TV, MP, MW, PB, PV, NRM, VV, WW, SLOT, TT, E0, E1, SHELVES };
static struct { u8 *p; u32 n; } shelf[SHELVES];
EXPORT void *room(int k, u32 n) { if (shelf[k].n < n) { u32 m = n + n / 4; shelf[k].p = grab(m); shelf[k].n = m; } return shelf[k].p; }
EXPORT void *keep(u32 n) { return grab(n); }
static int *ints(int k, int n) { return room(k, n * 4); }
static int *filled(int k, int n, int v) { int *a = room(k, n * 4); FOR(i, n) a[i] = v; return a; }

static inline int bitsOf(f64 v) { union { float f; int i; } u; u.f = (float)v; return u.i; }
static inline f64 valOf(int b) { union { float f; int i; } u; u.i = b; return u.f; }
static inline int ord(int b) { return b < 0 ? (int)(0x7fffffffu - (u32)b) : b; }
static inline f64 rnd(f64 v) { f64 r = __builtin_floor(v); return v - r >= .5 ? r + 1 : r; } // as Math.round
static inline f64 max0(f64 v) { return v > 0 ? v : 0; }
static inline f64 mag(f64 v) { return __builtin_fabs(v); }

typedef struct { u8 *map, *T; u16 *fr, *cu; } Tables;
static Tables t_; static const u8 *at_; static u32 x_;
EXPORT Tables *tables(const u8 *b) {
  int n = b[0], p = 1; Tables *t = grab(sizeof(Tables)); t->map = grab(CTX); t->T = grab(n << 12); t->fr = grab(n << 9); t->cu = grab(n << 9);
  for (int i = 0; i < CTX;) { int v = b[p++]; for (int l = 1 + b[p++]; l > 0; l--) t->map[i++] = v; }
  FOR(c, n) for (int s = 0, u = 0; u < 4096; s++) { int f = b[p++]; if (f > 127) f = (f & 127) << 7 | b[p++]; if (!f) { s += b[p++]; continue; } t->fr[c << 8 | s] = f; t->cu[c << 8 | s] = u; FOR(i, f) t->T[(c << 12 | u) + i] = s; u += f; }
  return t;
}
EXPORT void open(Tables *t, const u8 *b) { t_ = *t; x_ = b[0] | b[1] << 8 | b[2] << 16 | (u32)b[3] << 24; at_ = b + 4; }
#define MORE if (x_ < 32768) { x_ = x_ << 16 | at_[0] | at_[1] << 8; at_ += 2; }
static inline int sym(int i) { int c = t_.map[i], s = x_ & 4095, t = t_.T[c << 12 | s], k = c << 8 | t; x_ = t_.fr[k] * (x_ >> 12) + s - t_.cu[k]; MORE return t; }
static inline int raw15(int n) { int v = x_ & ((1 << n) - 1); x_ >>= n; MORE return v; }
EXPORT int raw(int n) { if (n > 15) { int h = raw15(n - 15); return h << 15 | raw15(15); } return raw15(n); }
EXPORT int num(int i) { int t = sym(i); if (t < 16) return t >> 1 ^ -(t & 1); int n = ((t - 16) >> 2) + 2; return ((2 | (t >> 1 & 1)) << n | raw(n)) ^ -(t & 1); }
static int wide(void) { int h = raw(16); return h << 16 | raw(16); }

typedef struct { u8 *text; int n, cap; int *HK, *HV; } Bundle;
static int *HK, *HV;
EXPORT Bundle *fresh_(void) { Bundle *b = grab(sizeof(Bundle)); b->cap = 1 << 17; b->text = grab(b->cap); b->n = 0; b->HK = grab(8 << 17); b->HV = b->HK + (1 << 17); FOR(i, 1 << 17) b->HK[i] = 0; return b; }
EXPORT int words(Bundle *S) { // -> length; the text ends at S->n
  HK = S->HK; HV = S->HV; int n = num(X_HEAD), from = S->n, end = from + n, tn = from, last = 1, m = 0; if (end > S->cap) { S->cap = end * 2; u8 *t = grab(S->cap); FOR(i, from) t[i] = S->text[i]; S->text = t; } u8 *text = S->text;
  while (tn < end) if (sym(X_MATCH + m)) { int rep = sym(X_REP + m), d = rep ? last : num(X_DIST), l = num(X_LEN + rep); last = d; FOR(i, l) { text[tn] = text[tn - d]; tn++; } m = 1; } else { text[tn] = sym(X_LIT + (tn ? text[tn - 1] : 0)); tn++; m = 0; }
  S->n = tn; return n;
}

static int *node, *wnext, *head, *na, *nb, *no, *ra, *rb, *ro, *rk, *rt, *tv, nw, np, *pb; static f64 *pv;
static int fresh(int p) { int w = nw++; node[w] = p; wnext[w] = head[p]; head[p] = w; return w; }
static int pick(int p, int c, int x) { if (c >= 0 && sym(x)) return c; int k = 0; for (int w = head[p]; w >= 0; w = wnext[w]) if (w != c) { if (sym(X_LIST + k)) return w; if (k < 7) k++; } int w = fresh(p); ra[w] = c >= 0 ? c : wnext[w]; rk[w] = 1; return w; }
static int *gs, *nx, *pv_, *live, *inl;
static void kill(int g) { live[g] = inl[g] = 0; }
static void zip(int g) { for (;;) { int h = nx[g]; if (h == g || !live[g] || !live[h] || gs[nx[h]] != gs[g]) return; int p = pv_[g], r = nx[h]; kill(g); kill(h); if (r == g) return; nx[p] = r; pv_[r] = p; g = p; } }
static inline int c05(int v) { return v < 0 ? 0 : v > 5 ? 5 : v; }
static void connect(int nT) {
  int cap = 3 * nT + 8, *g0 = ints(G0, cap), *g1 = ints(G1, cap), *go = ints(GO, cap), *stack = ints(STACK, cap * 2), *at = filled(AT, np, -1), *val = filled(VAL, np, 0), ng = 0, sp = 0, prev = 0, sa = 1;
  gs = ints(GS, cap); nx = ints(NX, cap); pv_ = ints(PV_, cap); live = filled(LIVE, cap, 0); inl = filled(INL, cap, 0); np = 0;
  FOR(t, nT) {
    int g = -1;
    while (sp) {
      int q = stack[--sp]; if (!live[q]) continue; int n = nx[q], p = pv_[q], a = gs[q], b = gs[n], e = gs[nx[n]], s = gs[p], canF = live[n] && e != a, canB = live[p] && s != b, x = X_OP + (((prev * 4 + canF * 2 + canB) * 6 + c05(val[b] - 2)) * 6 + c05(val[a] - 2)) * 4;
      if (sym(x)) { live[q] = 0; prev = 0; continue; }
      int op = sym(x + 1) ? 1 : canF && sym(x + 2) ? 2 : canB && sym(x + 3) ? 3 : 4; prev = op; g = q; int n0 = nw, wa = pick(a, g0[g], X_SAME + sa * 2), wb = pick(b, g1[g], X_SAME + 8 + (sa * 2 + (wa == g0[g])) * 2); if (wa >= n0) rt[wa] = t * 3 + 1; if (wb >= n0) rt[wb] = t * 3; n0 = nw; sa = wa == g0[g] && wb == g1[g];
      int c, wc, o = go[g];
      if (op == 1) { c = np++; na[c] = a; nb[c] = b; no[c] = node[o]; wc = fresh(c); ra[wc] = wa; rb[wc] = wb; ro[wc] = sa ? o : -1; } else if (op == 2) { c = e; wc = pick(c, g1[n], X_SAME + 32 + sa * 2); } else if (op == 3) { c = s; wc = pick(c, g0[p], X_SAME + 40 + sa * 2); } else { c = np - 1 - num(X_REF); wc = pick(c, -1, 0); }
      if (wc >= n0) rt[wc] = t * 3 + 2; tv[t * 3] = wb; tv[t * 3 + 1] = wa; tv[t * 3 + 2] = wc; val[a]++; val[b]++; val[c]++;
      if (op == 2) { g1[g] = wc; g0[g] = wa; go[g] = wb; kill(n); int r = nx[n]; nx[g] = r; pv_[r] = g; stack[sp++] = g; zip(g); }
      else if (op == 3) { g0[p] = wc; g1[p] = wb; go[p] = wa; kill(g); nx[p] = n; pv_[n] = p; stack[sp++] = p; zip(p); }
      else { int h = ng++; g0[g] = wa; g1[g] = wc; go[g] = wb; gs[h] = c; g0[h] = wc; g1[h] = wb; go[h] = wa; live[h] = inl[h] = 1; nx[h] = n; pv_[n] = h; nx[g] = h; pv_[h] = g; stack[sp++] = g; stack[sp++] = h; if (op == 4) { int k = at[c]; if (k >= 0 && inl[k] && gs[k] == c) { int y = pv_[k]; nx[g] = k; pv_[k] = g; nx[y] = h; pv_[h] = y; zip(g); zip(y); } } at[c] = h; }
      break;
    }
    if (g < 0) {
      int W[3], old = 0; FOR(k, 3) { int q0 = nw, p, w; if (sym(X_START + k * 2 + (k && old))) { p = np - 1 - num(X_REF); old = 1; w = pick(p, -1, 0); } else { p = np++; old = 0; na[p] = k ? node[W[0]] : p - 1; nb[p] = k == 2 ? node[W[1]] : -1; w = fresh(p); ra[w] = k ? W[k - 1] : w - 1; rk[w] = 2; } if (nw > q0) rt[w] = t * 3 + k; W[k] = w; val[p]++; tv[t * 3 + k] = w; }
      FOR(k, 3) { int h = ng + k; gs[h] = node[W[k]]; g0[h] = W[k]; g1[h] = W[(k + 1) % 3]; go[h] = W[(k + 2) % 3]; nx[h] = ng + (k + 1) % 3; pv_[h] = ng + (k + 2) % 3; live[h] = inl[h] = 1; at[gs[h]] = h; } stack[sp++] = ng + 2; stack[sp++] = ng + 1; stack[sp++] = ng; ng += 3; prev = 1; sa = 1;
    }
  }
}
static inline int len2(int v) { v = v < 0 ? -v : v; return v < 4 ? 0 : v < 32 ? 1 : v < 512 ? 2 : 3; }
static void place(int isF, int K) {
  int H[3] = {0}, G[3] = {0}, L[3] = {0}, S[3] = {0};
  FOR(i, np) { int a = na[i] * 3, b = nb[i] * 3, o = no[i] * 3; FOR(c, 3) {
    int at = i * 3 + c, A = a < 0 ? 0 : pb[a + c], v, flat = b >= 0 && pb[b + c] == A, x = X_EQ + c * 64 + (H[c] * 2 + flat) * 2;
    if (a >= 0 && sym(x)) { v = A; H[c] = H[c] % 3 * 3; } else if (b >= 0 && !flat && sym(x + 1)) { v = pb[b + c]; H[c] = H[c] % 3 * 3 + 1; }
    else {
      H[c] = H[c] % 3 * 3 + 2; f64 p = a < 0 ? 0 : o >= 0 ? pv[a + c] + pv[b + c] - pv[o + c] : pv[a + c];
      if (!isF) { int r = num(X_POS + c * 4 + L[c]); L[c] = len2(r); v = (int)rnd(p) + r; }
      else {
        int on = 0; if (K) G[c] = on = sym(X_GRID + c * 2 + G[c]);
        if (on) { int r = num(X_POS + 12 + c * 4 + L[c]); L[c] = len2(r); v = bitsOf((rnd(p * K) + r) / K); }
        else {
          int r = num(X_ORD + c * 4 + L[c]); L[c] = len2(r); int k = (int)(p * 4096) + r, m = k < 0 ? -k : k, neg = k < 0 || (!k && sym(X_BIG)); u32 h = ((u32)(m * 3 + c) * 0x9e3779b1u >> 16) * 2; int key = m * 3 + c + 1, u, y = X_SEEN + c * 16 + S[c] * 2, h0 = HK[h] == key, h1 = HK[h + 1] == key;
          if (h0 && sym(y)) { u = HV[h]; S[c] = (S[c] * 2 & 7) | 1; } else if (h1 && sym(y + 1)) { u = HV[h + 1]; S[c] = (S[c] * 2 & 7) | 1; }
          else { if (h0) S[c] = S[c] * 2 & 7; int lo = bitsOf(m / 4096.), w = bitsOf((m + 1) / 4096.) - lo - 1; u = lo + raw(w ? 32 - __builtin_clz(w) : 0); HK[h + 1] = HK[h]; HV[h + 1] = HV[h]; HK[h] = key; HV[h] = u; }
          v = neg ? u | (int)0x80000000 : u;
        }
      }
    }
    pb[at] = v; pv[at] = isF ? valOf(v) : v;
  } }
}
static void mirror(int nT1, int nT, int isF) {
  int nP1 = np, *mp = filled(MP, np, -1), *mw = filled(MW, nw, -1), t2 = nT1, last = 1, sm = 1;
  for (int t = 0; t2 < nT; t++) {
    int f = sym(X_MF + last); last = (last * 2 + f) & 15; if (!f) continue;
    FOR(j, 3) {
      int w = tv[t * 3 + (3 - j) % 3], p = node[w], mid = pv[p * 3] == 0, q = mid ? p : mp[p];
      if (q < 0) { if (sym(X_MN)) { q = np++; pv[q * 3] = -pv[p * 3]; pb[q * 3] = isF ? pb[p * 3] ^ (int)0x80000000 : -pb[p * 3]; for (int c = 1; c < 3; c++) { pb[q * 3 + c] = pb[p * 3 + c]; pv[q * 3 + c] = pv[p * 3 + c]; } } else q = np - 1 - num(X_MREF); mp[p] = q; if (q < nP1) mp[q] = p; }
      int had = mw[w] >= 0, c = had ? mw[w] : mid ? w : -1, n = nw, v = pick(q, c, X_MSAME + (mid ? 4 : 0) + (had ? 2 : 0) + sm); if (c >= 0) sm = v == c; if (nw > n) { ra[v] = w; rk[v] = 3; rt[v] = t2 * 3 + j; } mw[w] = v; tv[t2 * 3 + j] = v;
    }
    t2++;
  }
}
static void loose(int nW, int isF) { while (nw < nW) { int q = np++, w = fresh(q); ra[w] = w - 1; rk[w] = 2; FOR(c, 3) { int v = wide(); pb[q * 3 + c] = v; pv[q * 3 + c] = isF ? valOf(v) : v; } } }
static void normals(int nT, int *N, int M, int isF, int K) {
  f64 *S = room(NRM, nw * 32); FOR(i, nw * 4) S[i] = 0;
  FOR(t, nT) { int w[3] = { tv[t * 3], tv[t * 3 + 1], tv[t * 3 + 2] }, a = node[w[0]] * 3, b = node[w[1]] * 3, c = node[w[2]] * 3; f64 ux = pv[b] - pv[a], uy = pv[b + 1] - pv[a + 1], uz = pv[b + 2] - pv[a + 2], vx = pv[c] - pv[a], vy = pv[c + 1] - pv[a + 1], vz = pv[c + 2] - pv[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = __builtin_sqrt(x * x + y * y + z * z); FOR(k, 3) { f64 *s = S + w[k] * 4; s[0] += x; s[1] += y; s[2] += z; s[3] += l; } }
  int eq = 1; f64 f[3], MM = (f64)M * M;
  FOR(i, nw) {
    int r = ra[i] * 3, at = i * 3, k;
    if (rk[i] == 3) { int mx = isF ? N[r] ? N[r] ^ (int)0x80000000 : 0 : -N[r]; eq = sym(X_NMEQ + eq); if (eq) { N[at] = mx; N[at + 1] = N[r + 1]; N[at + 2] = N[r + 2]; continue; } int q[3] = { mx, N[r + 1], N[r + 2] }; FOR(c, 3) f[c] = isF ? valOf(q[c]) * M : q[c]; k = 0; }
    else { f64 *s = S + i * 4, l = __builtin_sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]), q = l / (s[3] == 0 ? 1 : s[3]); if (l > 0) FOR(c, 3) f[c] = s[c] / l * M; else { f[0] = f[2] = 0; f[1] = M; } k = q > .99999 ? 1 : q > .995 ? 2 : q > .95 ? 3 : 4; }
    f64 X = mag(f[0]), Y = mag(f[1]), Q = mag(f[2]), u = 0; int c3 = X > Y && X > Q ? 0 : Y > Q ? 1 : 2, C[3] = { c3 ? 0 : 1, c3 == 2 ? 1 : 2, c3 }, r1 = 0;
    FOR(j, 3) {
      int c = C[j], v; f64 p = j < 2 ? f[c] : (f[c] < 0 ? -1 : 1) * __builtin_sqrt(max0(MM - u)); int x = X_NRM + (j ? 6 : 0) + (j < 2 ? k : r1 ? 5 : 0) + (j == 2 ? 6 : 0);
      if (!isF) { int e = num(x); v = (int)rnd(p) + e; if (e) r1 = 1; u += (f64)v * v; } else if (K) { int e = num(x); f64 s = rnd(p / M * K) + e; v = bitsOf(s / K); if (e) r1 = 1; s = s / K * M; u += s * s; }
      else { int q = ord(bitsOf(p / M)); v = sym(X_BIG + 1 + j) ? wide() : ord((int)((u32)q + num(X_ORD + 12 + j))); f64 s = valOf(v) * M; u += s * s; } N[at + c] = v;
    }
  }
}
#define COPY(V, to, from, n) FOR(c, n) V[(to) + c] = V[(from) + c]
static void colours(int *V, int n) {
  int eq = 1; FOR(i, nw) {
    int k = rk[i], a = ra[i] * n, b = rb[i] * n, at = i * n; if (a >= 0 && sym(X_CEQ + k * 4 + (eq & 3))) { COPY(V, at, a, n); eq = eq * 2 + 1; continue; } if (b >= 0 && sym(X_CEQ + 32 + (eq & 3))) { COPY(V, at, b, n); eq = eq * 2; continue; } eq = eq * 2;
    f64 g = 1; FOR(c, n) { f64 p = a < 0 ? 128 : b >= 0 ? (V[a + c] + V[b + c]) / 2. : V[a + c], q = c && c < 3 ? rnd(p * g) : rnd(p); if (c && c < 3 && q > 255) q = 255; V[at + c] = (int)q + num(X_COL + k * 4 + c); if (!c) g = p > 0 ? V[at] / p : 1; }
  }
}
static void limbs(int *J, int *W) {
  int eq = 1; FOR(i, nw) {
    int a = ra[i] * 4, b = rb[i] * 4, at = i * 4; if (a >= 0 && sym(X_JNT + (eq & 3))) { COPY(J, at, a, 4); COPY(W, at, a, 4); eq = eq * 2 + 1; continue; } eq = eq * 2; int left = 255;
    FOR(c, 4) { int x = X_JNT + 8 + c * 8 + (left ? 0 : 4), j; if (a >= 0 && sym(x)) j = J[a + c]; else if (b >= 0 && J[b + c] != (a >= 0 ? J[a + c] : -1) && sym(x + 1)) j = J[b + c]; else j = sym(X_JNT + 64 + c); J[at + c] = j;
      int s = 0, m = 0; if (a >= 0) FOR(q, 4) if (J[a + q] == j) { s += W[a + q]; m++; break; } if (b >= 0) FOR(q, 4) if (J[b + q] == j) { s += W[b + q]; m++; break; } int p = left; if (c < 3) { p = m ? (int)rnd((f64)s / m) : left >> 1; if (p > left) p = left; } int w = p + num(X_WGT + (left ? c : 4 + c)); W[at + c] = w; left -= w; }
  }
}
static void onto(int *V, f64 tall) {
  int L[2] = {0}, eq = 1; f64 sg = 1; FOR(i, nw) {
    int r = rt[i], at = i * 2, a = -1, b = -1, k = 0; if (r >= 0) { int t = r - r % 3, u = tv[t + (r + 1) % 3], v = tv[t + (r + 2) % 3]; if (u < i) a = u; if (v < i) { if (a < 0) a = v; else b = v; } }
    f64 x, y, h = 0, ax = 0, ay = 0, dx = 0, dy = 0;
    if (b >= 0) { f64 *A = pv + node[a] * 3, *B = pv + node[b] * 3, *Q = pv + node[i] * 3, ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2], fx = Q[0] - A[0], fy = Q[1] - A[1], fz = Q[2] - A[2], ee = ex * ex + ey * ey + ez * ez; ax = V[a * 2]; ay = V[a * 2 + 1]; dx = V[b * 2] - ax; dy = V[b * 2 + 1] - ay; f64 s = ee > 0 ? (ex * fx + ey * fy + ez * fz) / ee : 0; h = ee > 0 ? __builtin_sqrt(max0((fx * fx + fy * fy + fz * fz) / ee - s * s)) : 0; x = ax + s * dx - sg * h * dy * tall; y = ay + s * dy + sg * h * dx / tall; k = 1; }
    else if (a >= 0) { x = V[a * 2]; y = V[a * 2 + 1]; } else { int q = ra[i]; x = q < 0 ? 0 : V[q * 2]; y = q < 0 ? 0 : V[q * 2 + 1]; k = 2; }
    int m = a >= 0 ? a * 2 : ra[i] * 2; if (m >= 0 && sym(X_GEQ + 16 + k * 2 + (eq & 1))) { V[at] = V[m]; V[at + 1] = V[m + 1]; eq = 1; continue; } eq = 0;
    FOR(c, 2) { int e = num(X_UV + (k * 2 + c) * 4 + L[c]); L[c] = len2(e); V[at + c] = (int)rnd(c ? y : x) + e; }
    if (k == 1 && h > 0) { f64 o = dx * (V[at + 1] - ay) - dy * (V[at] - ax); if (o != 0) sg = o > 0 ? 1 : -1; }
  }
}
static int real(int x, int b, f64 p) { int q = ord(bitsOf(p)); return sym(b) ? wide() : ord((int)((u32)q + num(x))); }
static void plain(int *V, int n, int isF, int uv) {
  int L[4] = {0}, eq = 1; FOR(i, nw) {
    int a = ra[i] * n, b = rb[i] * n, o = ro[i] * n, at = i * n; if (a >= 0 && sym(X_GEQ + (uv ? 0 : 8) + (eq & 3))) { COPY(V, at, a, n); eq = eq * 2 + 1; continue; } eq = eq * 2;
#define VAL(q) (isF ? valOf(V[(q) + c]) : V[(q) + c])
    FOR(c, n) { f64 p = a < 0 ? 0 : uv && o >= 0 ? VAL(a) + VAL(b) - VAL(o) : b >= 0 ? (VAL(a) + VAL(b)) / 2 : VAL(a); if (isF) V[at + c] = real(X_ORD + 15 + (uv ? 0 : 3), X_BIG + 4, p); else { int e = num(X_GEN + (uv ? 0 : 16) + (c < 3 ? c : 3) * 4 + L[c & 3]); L[c & 3] = len2(e); V[at + c] = (int)rnd(p) + e; } }
  }
}
EXPORT void put(const int *V, u8 *o, int type, int stride, int count, int n) { // numbers to where the model has them
  int w = type < 5122 ? 1 : type < 5124 ? 2 : 4; stride -= w * n; FOR(i, count) { FOR(c, n) { int v = *V++; if (w == 1) *o = v; else if (w == 2) *(u16 *)o = v; else *(int *)o = v; o += w; } o += stride; }
}
// one surface. d: for the points, the corners and every other property seven numbers: what (0 points, 1 corners, 2 normals, 3 joints, 4 colours, 5 place on a picture, 6 other), how many numbers, address, type, stride, and for joints address and stride of the weights
EXPORT void surface(int all, int nW, const int *d, int kinds) {
  int isF = d[3] == 5126, keep_ = raw(1), K = isF ? raw(16) : 0, nT = keep_ ? all : num(X_HEAD + 2), nP = keep_ ? nW : num(X_HEAD + 3); pb = ints(PB, nP * 3); pv = room(PV, nP * 24);
  node = ints(NODE, nW); wnext = ints(WNEXT, nW); head = filled(HEAD, nP, -1); na = filled(NA, nP, -1); nb = filled(NB, nP, -1); no = filled(NO, nP, -1); ra = filled(RA, nW, -1); rb = filled(RB, nW, -1); ro = filled(RO, nW, -1); rk = filled(RK, nW, 0); rt = filled(RT, nW, -1); tv = ints(TV, all * 3); nw = 0; np = nP;
  if (keep_) { FOR(i, nW) { node[i] = i; na[i] = ra[i] = i - 1; } nw = nW; int l = 0; FOR(i, all * 3) l = tv[i] = l + num(X_KEEP + i % 3); place(isF, K); } else { connect(nT); place(isF, K); mirror(nT, all, isF); loose(nW, isF); }
  { int n = num(X_SWAP), *slot = ints(SLOT, n + 1), *T = ints(TT, n * 3 + 3), l = 0; FOR(i, n) { l += num(X_SWAP + 1); slot[i] = l; T[i * 3] = tv[l * 3]; T[i * 3 + 1] = tv[l * 3 + 1]; T[i * 3 + 2] = tv[l * 3 + 2]; } FOR(i, n) { int k = num(X_SWAP + 2); FOR(c, 3) tv[slot[i] * 3 + c] = T[k * 3 + c]; for (int q = k * 3; q < (n - i - 1) * 3; q++) T[q] = T[q + 3]; } }
  int *V = ints(VV, nW * 4); FOR(i, nW) FOR(c, 3) V[i * 3 + c] = pb[node[i] * 3 + c]; put(V, (u8 *)d[2], d[3], d[4], nW, 3); d += 7; put(tv, (u8 *)d[2], d[3], d[4], all * 3, 1); d += 7;
  for (; kinds > 2; kinds--, d += 7) {
    int n = d[1], f = d[3] == 5126; if (d[0] == 2) { int KN = f ? raw(16) : 0; normals(all, V, f ? 1 : 127, f, KN); } else if (d[0] == 3) { int *W = ints(WW, nW * 4); limbs(V, W); put(W, (u8 *)d[5], 5121, d[6], nW, 4); } else if (d[0] == 4) colours(V, n); else if (d[0] == 5) onto(V, raw(12) / 1024.); else plain(V, n, f, n == 2);
    put(V, (u8 *)d[2], d[3], d[4], nW, n);
  }
}
EXPORT void turns(int *V, int n, int isF, const int *old, int m, const int *first) {
  int L[4] = {0}; f64 p[4], one = isF ? 1 : 32767; if (m > n) m = n;
#define NUMBER(v) (isF ? valOf(v) : (f64)(v))
  FOR(i, n) {
    int at = i * 4, g = 0; f64 u = 0; FOR(c, 4) { f64 l = i ? NUMBER(V[at - 4 + c]) : 0; p[c] = i ? i < m ? l + NUMBER(old[at + c]) - NUMBER(old[at - 4 + c]) : i > 1 ? l + (l - NUMBER(V[at - 8 + c])) * .8 : l : m ? NUMBER(old[c]) : first ? NUMBER(first[c]) : c == 3 ? one : 0; if (c && mag(p[c]) > mag(p[g])) g = c; }
    FOR(j, 4) { int c = j == 3 ? g : j < g ? j : j + 1, v; if (j == 3) p[c] = (p[c] < 0 ? -1 : 1) * __builtin_sqrt(max0(one * one - u)); int x = j == 3 ? 8 : (i ? i < m ? 0 : 12 : 4) + L[c]; if (isF) v = real(X_FTURN + (j == 3 ? 2 : i ? 1 : 0), X_BIG + 5, p[c]); else { int e = num(X_ANIM + x); if (j < 3) L[c] = len2(e); v = (int)rnd(p[c]) + e; } V[at + c] = v; f64 s = NUMBER(v); u += s * s; }
  }
}
EXPORT void rows(int *V, int count, int n, int isF, const int *first, int kind) {
  FOR(i, count) FOR(c, n) { int at = i * n + c; f64 p = i ? kind && i > 1 ? 2 * NUMBER(V[at - n]) - NUMBER(V[at - 2 * n]) : NUMBER(V[at - n]) : first ? NUMBER(first[c]) : 0; int some = (!kind && i) || (first && !i); if (some && sym(X_AEQ + (i ? 1 : 0))) { V[at] = i ? V[at - n] : first[c]; continue; } V[at] = isF ? real(X_ROW + kind, X_BIG + 6, p) : (int)rnd(p) + num(X_ROW + 2); }
}
static inline int calm(int v) { return v < 4 ? v : v < 6 ? 4 : v < 8 ? 5 : v < 11 ? 6 : v < 16 ? 7 : v < 24 ? 8 : v < 40 ? 9 : 10; }
static inline int side(int v) { return v == 0 ? 1 : v > 0 ? v > 2 ? 3 : 2 : v < -2 ? 5 : 4; }
static inline int abs_(int v) { return v < 0 ? -v : v; }
EXPORT void plane_(int W, int H, const signed char *twin, int layer, signed char *err, u8 *a) {
  int i = 0; FOR(y, H) FOR(x, W) {
    int L = x ? a[i - 1] : y ? a[i - W] : 0, U = y ? a[i - W] : L, Q = x && y ? a[i - W - 1] : U, R = y && x < W - 1 ? a[i - W + 1] : U, mx = L > U ? L : U, mn = L < U ? L : U, p = Q >= mx ? mn : Q <= mn ? mx : L + U - Q;
    int k = calm(mx - mn + (Q > mx ? Q - mx : Q < mn ? mn - Q : 0) + abs_(R - U) + (x ? abs_(err[i - 1]) : 0) + (y ? abs_(err[i - W]) : 0)), d = num(X_LIGHT + (k * 6 + (twin ? side(twin[i]) : 0)) * 6 + (layer && y >= layer ? side(err[i - layer * W]) : 0)); err[i] = d; a[i] = p + d; i++;
  }
}
