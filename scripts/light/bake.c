// Step 2 of the light bake: how much sky every spot sees, and what light the street throws back at it. Plain ray casting on the processor.
//   cc -O3 -march=native -ffast-math -o bake bake.c -lm -lpthread
//   bake dir pass first last rays      pass 0 = ground, 1 = walls and open air, 2 = probes at a person's height, 3 = the same at the height of tree crowns, as if no tree stood there;
//   rows first..last-1 go to dir/<g|w|p|c><first>.f32
// dir/in.bin (written by bake.py): see load(). Out: 4 floats a spot: share of sky (1 = open level ground), returned light r, g, b in the game's units.
// Probes, 10 floats: for a surface that looks along n, sky = o[0] + n . o[1..3], returned light = o[4..6] (r, g, b) and its direction by brightness: o[7..9]
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z; } V; typedef struct { float lo[3]; int a; float hi[3]; int n; } Node; // n > 0: leaf with prims a..a+n; else children a, a+1
typedef struct { V p, e1, e2, n; float c[3], op, area; } Tri; typedef struct { V p, r; float s, c[3]; } Ell;
static Tri *T; static Ell *E; static int nT, nE, *ID, nN; static Node *N; static float (*PB)[6];
static int GW, GH, WW, WH, WL, HN, HM; static float X0, Z0, GS, WS, HX, HZ, HS, *HD, SUN[3], SUNC[3], SKYC[3], SKYT[16 * 64], ALEV[16], WATER; static float *AMB; static int AW, AH; static float AS, PS; static int PW, PH, BARE; // BARE: rays pass through crowns
static V sub(V a, V b) { return (V){a.x - b.x, a.y - b.y, a.z - b.z}; } static V add(V a, V b, float k) { return (V){a.x + b.x * k, a.y + b.y * k, a.z + b.z * k}; } static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; } static V cross(V a, V b) { return (V){a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; } static V unit(V a) { float l = sqrtf(dot(a, a)); l = l > 1e-12f ? 1 / l : 0; return (V){a.x * l, a.y * l, a.z * l}; }
typedef struct { uint32_t s; } R; static inline float rnd(R *r) { uint32_t x = r->s; x ^= x << 13; x ^= x >> 17; x ^= x << 5; r->s = x; return (x >> 8) * (1.f / 16777216.f); }
static float hgt(float x, float z) { float u = (x - HX) / HS, v = (z - HZ) / HS; u = u < 0 ? 0 : u > HN - 1.001f ? HN - 1.001f : u; v = v < 0 ? 0 : v > HM - 1.001f ? HM - 1.001f : v; int i = u, j = v; u -= i; v -= j; float *d = HD + j * HN + i; return (d[0] * (1 - u) + d[1] * u) * (1 - v) + (d[HN] * (1 - u) + d[HN + 1] * u) * v; }
static void *rd(FILE *f, size_t n) { void *p = malloc(n + 16); if (fread(p, 1, n, f) != n) { fprintf(stderr, "short in.bin\n"); exit(1); } return p; }
static void load(const char *dir) {
  char s[512]; snprintf(s, 512, "%s/in.bin", dir); FILE *f = fopen(s, "rb"); int *h = rd(f, 40); nT = h[0]; nE = h[1]; GW = h[2]; GH = h[3]; WW = h[4]; WH = h[5]; WL = h[6]; HN = h[7]; HM = h[8]; float *q = rd(f, 64 * 4); X0 = q[0]; Z0 = q[1]; GS = q[2]; WS = q[3]; HX = q[4]; HZ = q[5]; HS = q[6]; WATER = q[7]; memcpy(SUN, q + 8, 12); memcpy(SUNC, q + 11, 12); memcpy(SKYC, q + 14, 12); memcpy(ALEV, q + 20, 64); PS = q[36]; PW = q[37]; PH = q[38];
  float *k = rd(f, 16 * 64 * 4); memcpy(SKYT, k, sizeof SKYT); HD = rd(f, HN * HM * 4); float *t = rd(f, (size_t)nT * 52), *e = rd(f, (size_t)nE * 40); T = malloc(sizeof(Tri) * (nT + 1)); E = malloc(sizeof(Ell) * (nE + 1));
  for (int i = 0; i < nT; i++) { float *a = t + i * 13; Tri *o = T + i; o->p = (V){a[0], a[1], a[2]}; o->e1 = sub((V){a[3], a[4], a[5]}, o->p); o->e2 = sub((V){a[6], a[7], a[8]}, o->p); V n = cross(o->e1, o->e2); o->area = sqrtf(dot(n, n)) / 2; o->n = unit(n); memcpy(o->c, a + 9, 12); o->op = a[12]; }
  for (int i = 0; i < nE; i++) { float *a = e + i * 10; E[i] = (Ell){{a[0], a[1], a[2]}, {a[3], a[4], a[5]}, a[6], {a[7], a[8], a[9]}}; } free(t); free(e); fclose(f);
  snprintf(s, 512, "%s/amb.bin", dir); f = fopen(s, "rb"); if (f) { int *m = rd(f, 8); AW = m[0]; AH = m[1]; AS = *(float *)rd(f, 4); AMB = rd(f, AW * AH * 12); fclose(f); } // light level near the ground from the round before
}
// ---------- tree of boxes, split by surface area
static void grow(float *b, float *q) { for (int k = 0; k < 3; k++) { if (q[k] < b[k]) b[k] = q[k]; if (q[k + 3] > b[k + 3]) b[k + 3] = q[k + 3]; } } static float half(float *b) { float x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; }
static void build(int n, int a, int b) {
  float B[6] = {1e9, 1e9, 1e9, -1e9, -1e9, -1e9}, C[6] = {1e9, 1e9, 1e9, -1e9, -1e9, -1e9}; for (int i = a; i < b; i++) { float *q = PB[ID[i]]; grow(B, q); for (int k = 0; k < 3; k++) { float c = q[k] + q[k + 3]; if (c < C[k]) C[k] = c; if (c > C[k + 3]) C[k + 3] = c; } } memcpy(N[n].lo, B, 12); memcpy(N[n].hi, B + 3, 12);
  int best = -1, bs = 0; float bc = half(B) * (b - a); if (b - a > 2) for (int k = 0; k < 3; k++) { float w = C[k + 3] - C[k]; if (w < 1e-5f) continue; float bb[16][6]; int cn[16] = {0}; for (int i = 0; i < 16; i++) { float z[6] = {1e9, 1e9, 1e9, -1e9, -1e9, -1e9}; memcpy(bb[i], z, 24); } for (int i = a; i < b; i++) { float *q = PB[ID[i]]; int s = (q[k] + q[k + 3] - C[k]) / w * 15.999f; cn[s]++; grow(bb[s], q); }
      float r[16], z[6] = {1e9, 1e9, 1e9, -1e9, -1e9, -1e9}, l[6]; memcpy(l, z, 24); int m = 0; for (int i = 15; i > 0; i--) { grow(z, bb[i]); m += cn[i]; r[i] = half(z) * m; } m = 0; for (int i = 0; i < 15; i++) { grow(l, bb[i]); m += cn[i]; float c = half(l) * m + r[i + 1] + half(B); if (m && m < b - a && c < bc) { bc = c; best = k; bs = i; } } }
  if (best < 0) { if (b - a <= 8) { N[n].a = a; N[n].n = b - a; return; } int m = (a + b) / 2, l = nN; nN += 2; N[n].a = l; N[n].n = 0; build(l, a, m); build(l + 1, m, b); return; }
  float w = C[best + 3] - C[best]; int i = a, j = b - 1; while (i <= j) { float *q = PB[ID[i]]; int s = (q[best] + q[best + 3] - C[best]) / w * 15.999f; if (s <= bs) i++; else { int t = ID[i]; ID[i] = ID[j]; ID[j--] = t; } } int l = nN; nN += 2; N[n].a = l; N[n].n = 0; build(l, a, i); build(l + 1, i, b);
}
static void plant(void) {
  int n = nT + nE; PB = malloc(n * 24); ID = malloc(n * 4); N = malloc(sizeof(Node) * (2 * n + 2)); for (int i = 0; i < nT; i++) { Tri *t = T + i; V a = t->p, b = add(a, t->e1, 1), c = add(a, t->e2, 1); float q[6] = {fminf(a.x, fminf(b.x, c.x)), fminf(a.y, fminf(b.y, c.y)), fminf(a.z, fminf(b.z, c.z)), fmaxf(a.x, fmaxf(b.x, c.x)), fmaxf(a.y, fmaxf(b.y, c.y)), fmaxf(a.z, fmaxf(b.z, c.z))}; memcpy(PB[i], q, 24); ID[i] = i; }
  for (int i = 0; i < nE; i++) { Ell *e = E + i; float q[6] = {e->p.x - e->r.x, e->p.y - e->r.y, e->p.z - e->r.z, e->p.x + e->r.x, e->p.y + e->r.y, e->p.z + e->r.z}; memcpy(PB[nT + i], q, 24); ID[nT + i] = nT + i; } nN = 1; build(0, 0, n); free(PB);
}
static int trace(V o, V d, float far, int any, R *r, float *tt) { // nearest thing hit, or -1. Leaves and see-through sheets stop a ray by chance
  float ix = 1 / (fabsf(d.x) < 1e-9f ? 1e-9f : d.x), iy = 1 / (fabsf(d.y) < 1e-9f ? 1e-9f : d.y), iz = 1 / (fabsf(d.z) < 1e-9f ? 1e-9f : d.z); int st[256], sp = 0, n = 0, hit = -1; float best = far;
  #define BOX(k, t) { Node *Q_ = N + (k); float a_ = (Q_->lo[0] - o.x) * ix, b_ = (Q_->hi[0] - o.x) * ix, c_ = (Q_->lo[1] - o.y) * iy, e_ = (Q_->hi[1] - o.y) * iy, f_ = (Q_->lo[2] - o.z) * iz, g_ = (Q_->hi[2] - o.z) * iz; float l_ = fmaxf(fmaxf(fminf(a_, b_), fminf(c_, e_)), fmaxf(fminf(f_, g_), 0)), h_ = fminf(fminf(fmaxf(a_, b_), fmaxf(c_, e_)), fminf(fmaxf(f_, g_), best)); t = l_ <= h_ ? l_ : 1e30f; }
  for (;;) { Node *q = N + n; if (q->n) { for (int i = 0; i < q->n; i++) { int id = ID[q->a + i]; if (id < nT) { Tri *t = T + id; V p = cross(d, t->e2); float D = dot(t->e1, p); if (fabsf(D) < 1e-12f) continue; D = 1 / D; V s = sub(o, t->p); float u = dot(s, p) * D; if (u < 0 || u > 1) continue; V w = cross(s, t->e1); float v = dot(d, w) * D; if (v < 0 || u + v > 1) continue; float k = dot(t->e2, w) * D; if (k < 1e-3f || k >= best) continue; if (t->op < 1 && rnd(r) > t->op) continue; best = k; hit = id; if (any) return id; }
        else if (!BARE) { Ell *e = E + id - nT; V s = {(o.x - e->p.x) / e->r.x, (o.y - e->p.y) / e->r.y, (o.z - e->p.z) / e->r.z}, w = {d.x / e->r.x, d.y / e->r.y, d.z / e->r.z}; float A = dot(w, w), B = dot(s, w), C = dot(s, s) - 1, D = B * B - A * C; if (D <= 0) continue; D = sqrtf(D); float a = fmaxf((-B - D) / A, 0), b = (-B + D) / A; if (b <= a) continue; float k = a - logf(rnd(r) + 1e-7f) / e->s; if (k >= b || k >= best) continue; best = k; hit = id; if (any) return id; } } if (!sp) break; n = st[--sp]; continue; }
    float a, b; BOX(q->a, a); BOX(q->a + 1, b); if (a > 1e29f && b > 1e29f) { if (!sp) break; n = st[--sp]; } else if (a <= b) { if (b < 1e29f) st[sp++] = q->a + 1; n = q->a; } else { if (a < 1e29f) st[sp++] = q->a; n = q->a + 1; } }
  *tt = best; return hit;
}
static void shade(V o, V d, R *r, float w, float *out) { // out: sky, r, g, b
  float t; int h = trace(o, d, 600, 0, r, &t); if (h < 0) { if (d.y > 0) { int i = atan2f(d.z, d.x) * (64 / 6.2831853f) + 64, j = sqrtf(asinf(d.y) / 1.5707963f) * 15.99f; out[0] += w * SKYT[j * 64 + (i & 63)]; } else for (int k = 0; k < 3; k++) out[k + 1] += w * .1f * (SKYC[k] + SUNC[k] * SUN[1] * .6f); return; }
  V p = add(o, d, t), n; float *c; if (h < nT) { n = T[h].n; if (dot(n, d) > 0) n = (V){-n.x, -n.y, -n.z}; c = T[h].c; } else { n = unit((V){rnd(r) - .5f - d.x * .6f, rnd(r) - .2f, rnd(r) - .5f - d.z * .6f}); c = E[h - nT].c; }
  V S = {SUN[0], SUN[1], SUN[2]}; float ns = h < nT ? dot(n, S) : fmaxf(dot(n, S), 0) * .8f + .12f, lit = 0; if (ns > 0) { float u; lit = trace(add(p, n, .012f), S, 600, 1, r, &u) < 0 ? ns : 0; }
  float am[3] = {.5f * SKYC[0], .5f * SKYC[1], .5f * SKYC[2]}; if (AMB) { int i = (p.x + n.x * 2 - X0) / AS, j = (p.z + n.z * 2 - Z0) / AS; if (i >= 0 && j >= 0 && i < AW && j < AH) { float up = fmaxf(0, fminf(1, (p.y - hgt(p.x, p.z)) / 25)); for (int k = 0; k < 3; k++) am[k] = AMB[(j * AW + i) * 3 + k] * (1 - up) + .75f * SKYC[k] * up; } }
  for (int k = 0; k < 3; k++) out[k + 1] += w * c[k] * (SUNC[k] * lit + am[k]);
}
static V lobe(V n, float a, float b) { float s = sqrtf(a), q = 6.2831853f * b; V t = unit(fabsf(n.y) < .9f ? cross((V){0, 1, 0}, n) : cross((V){1, 0, 0}, n)), u = cross(n, t); V d = add(add((V){n.x * sqrtf(1 - a), n.y * sqrtf(1 - a), n.z * sqrtf(1 - a)}, t, s * cosf(q)), u, s * sinf(q)); return d; }
static int inside(V p, R *r) { int b = 0; for (int i = 0; i < 8; i++) { V d = {cosf(i * .7854f + .3f), .02f, sinf(i * .7854f + .3f)}; float t; int h = trace(p, d, 90, 0, r, &t); if (h >= 0 && h < nT && dot(T[h].n, d) > 0 && T[h].area > .3f) b++; } return b >= 5; }
// height at which a spot stands clear of the ground: the height map is coarser than the streets, so a spot can lie under the road or inside a slab. Going up, one then meets the
// top of something from below; an awning or a bridge shows its underside first and stops nothing
static float clear(V p, R *r) { for (int k = 0; k < 4; k++) { float t; int h = trace(p, (V){0.001f, 1, 0.001f}, 1.6f, 0, r, &t); if (h < 0 || h >= nT || T[h].n.y < .5f || T[h].op < 1) break; p.y += t + .04f; } return p.y; }
static int PASS, A, B, RAYS; static float *OUT; static int next; static pthread_mutex_t mu = PTHREAD_MUTEX_INITIALIZER;
static void spot(V p, V n, int cyl, int rays, R *r, float *o) { o[0] = o[1] = o[2] = o[3] = 0; float ou = rnd(r), ov = rnd(r), oa = rnd(r); for (int i = 0; i < rays; i++) { float a = (i + ou) / rays, b = fmodf(i * .6180339887f + ov, 1); V m = n; if (cyl) { float q = 6.2831853f * fmodf(i * .7548776662f + oa, 1); m = (V){cosf(q), 0, sinf(q)}; } shade(p, lobe(m, a, b), r, 1.f / rays, o); } }
// light from all sides at a place in the open, from six spots of the cell. For light L(d): E(n) = mean L + 2 n . mean(L d), exact for an even sky
static void probe(float x, float z, float up, R *r, float *o) {
  int n = 0; V P[6]; for (int k = 0; k < 6; k++) { float a = x + ((k % 3 + rnd(r)) / 3 - .5f) * PS, b = z + ((k / 3 + rnd(r)) / 2 - .5f) * PS; V p = {a, hgt(a, b) + .15f, b}; float y = p.y; p.y = clear(p, r) + up * (.7f + .6f * rnd(r)); if (p.y - y > up * 1.3f + 1.7f || inside(p, r)) continue; P[n++] = p; }
  for (int k = 0; k < 10; k++) o[k] = 0; if (n < 2) { o[0] = -1; return; } float ou = rnd(r), ov = rnd(r), w = 1.f / RAYS;
  for (int i = 0; i < RAYS; i++) { float y = 1 - 2 * (i + ou) / RAYS, q = 6.2831853f * fmodf(i * .6180339887f + ov, 1), s = sqrtf(fmaxf(0, 1 - y * y)); V d = {s * cosf(q), y, s * sinf(q)}; float c[4] = {0, 0, 0, 0}, D[3] = {d.x, d.y, d.z}; shade(P[(i * 7 + i / 6) % n], d, r, w, c); o[0] += c[0]; for (int k = 0; k < 3; k++) { o[1 + k] += 2 * c[0] * D[k]; o[4 + k] += c[1 + k]; o[7 + k] += 2 * (.2126f * c[1] + .7152f * c[2] + .0722f * c[3]) * D[k]; } }
}
static void *work(void *z) {
  for (;;) { pthread_mutex_lock(&mu); int j = next++; pthread_mutex_unlock(&mu); if (j >= B) return 0; R r = {(uint32_t)(j * 7919 + PASS * 104729 + 12345) | 1}; for (int i = 0; i < 20; i++) rnd(&r);
    if (PASS > 1) for (int i = 0; i < PW; i++) probe(X0 + (i + .5f) * PS, Z0 + (j + .5f) * PS, PASS == 2 ? 1.3f : 5.5f, &r, OUT + ((size_t)(j - A) * PW + i) * 10);
    else if (!PASS) for (int i = 0; i < GW; i++) { float *o = OUT + ((size_t)(j - A) * GW + i) * 4, x = X0 + (i + .5f) * GS, zz = Z0 + (j + .5f) * GS, y = hgt(x, zz); o[0] = -1; if (y < WATER + .3f && y < .3f) y = fmaxf(y, WATER); V p = {x, y + .05f, zz}; y = fmaxf(y, clear(p, &r) - .04f); p.y = y + 1.4f; if (inside(p, &r)) continue; float t; int h = trace(p, (V){0.001f, -1, 0.001f}, 3, 0, &r, &t); if (h >= 0 && h < nT && T[h].n.y > .7f && p.y - t < y + .6f && p.y - t > y - .4f) p.y -= t - .03f; else p.y = y + .18f; spot(p, (V){0, 1, 0}, 0, RAYS, &r, o); }
    else for (int i = 0; i < WW; i++) for (int l = 0; l < WL; l++) { float *o = OUT + (((size_t)(j - A) * WW + i) * WL + l) * 4, x = X0 + (i + .5f) * WS, zz = Z0 + (j + .5f) * WS; V p = {x, hgt(x, zz) + .15f + fmaxf(ALEV[l], .12f), zz}; p.y = clear(p, &r) + (l ? 0 : .06f); o[0] = -1; float bt = 2.7f; int bh = -1; V bd = {0, 0, 0};
        for (int k = 0; k < 20; k++) { V d = {cosf(k * .314159f + .1f), 0, sinf(k * .314159f + .1f)}; float t; int h = trace(p, d, bt, 0, &r, &t); if (h >= 0 && h < nT && fabsf(T[h].n.y) < .4f && T[h].area > .7f && T[h].op == 1) { bt = t; bh = h; bd = d; } }
        if (bh >= 0) { V n = T[bh].n; n.y = 0; n = unit(n); V q = add(add(p, bd, bt), n, .04f); spot(q, n, 0, RAYS, &r, o); } else { if (inside(p, &r)) continue; spot(p, (V){0, 1, 0}, 1, RAYS / 2, &r, o); o[1] = -o[1] - 1e-6f; /* a minus sign marks open air */ } }
  }
}
int main(int c, char **v) {
  load(v[1]); PASS = atoi(v[2]); A = atoi(v[3]); B = atoi(v[4]); RAYS = atoi(v[5]); BARE = PASS == 3; int rows[] = {GH, WH, PH, PH}, wide[] = {GW, WW * WL, PW, PW}, n = PASS > 1 ? 10 : 4, w = wide[PASS]; if (B > rows[PASS]) B = rows[PASS]; plant(); fprintf(stderr, "%d triangles, %d crowns, %d boxes; rows %d-%d of %d\n", nT, nE, nN, A, B, rows[PASS]); OUT = calloc((size_t)(B - A) * w, 4 * n); next = A; pthread_t t[2]; for (int i = 0; i < 2; i++) pthread_create(t + i, 0, work, 0); for (int i = 0; i < 2; i++) pthread_join(t[i], 0);
  char s[512]; snprintf(s, 512, "%s/%c%d.f32", v[1], "gwpc"[PASS], A); FILE *f = fopen(s, "wb"); fwrite(OUT, 4 * n, (size_t)(B - A) * w, f); fclose(f); return 0;
}
