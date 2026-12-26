// The low clouds of the game: sixteen small fair-weather cumulus, worked out as bodies of droplets with the sun shining through them from where src/sky.js has it.
//   cc -O3 -march=native -o clouds clouds.c -lm -lpthread && ./clouds out.ppm        (scripts/sky/clouds.py does it and makes the picture)
// Cells of 192 x 96, four by four. Red: light of the sun, green: light of the sky and the ground, blue: how much the cloud hides. Each cell is made for the direction in which far.js
// puts that cloud: AT below and PLACES there must agree. Own work, no photographs.
#include <math.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define W 192
#define H 96
#define N 16
#define SS 3
typedef struct { float x, y, z; } V;
// for each cell: angle between the way to the sun and the way to the cloud, seen from above (degrees, clockwise), width of the cloud in metres, height above its base, how ragged
static const float AT[N][4] = {
#include "clouds.inc"
};
#include "sun.inc"
static float hash(int x, int y, int z, int s) {
  unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u + s * 1274126177u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  return (h & 0xffffff) / 16777216.f;
}
static float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
static float mix(float a, float b, float t) { return a + (b - a) * t; }
static float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
static float value(float x, float y, float z, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z);
  float u = fade(x - i), v = fade(y - j), w = fade(z - k);
#define h(a, b, c) hash(i + a, j + b, k + c, s)
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
#undef h
}
// round cells: 1 in the middle of a cell, 0 at its edge. They give the cauliflower
static float cells(float x, float y, float z, int s) {
  int i = floorf(x), j = floorf(y), k = floorf(z);
  float best = 9;
  for (int c = -1; c < 2; c++) for (int b = -1; b < 2; b++) for (int a = -1; a < 2; a++) {
    float dx = i + a + hash(i + a, j + b, k + c, s) - x, dy = j + b + hash(i + a, j + b, k + c, s + 1) - y, dz = k + c + hash(i + a, j + b, k + c, s + 2) - z;
    float d = dx * dx + dy * dy + dz * dz;
    if (d < best) best = d;
  }
  return 1 - sqrtf(best);
}
typedef struct { V c[90]; float r[90]; int n; float w, h, rag; int seed; } Cloud;
static void grow(Cloud *q, int id) { // heads of rising air: some broad ones on the base, smaller ones on their shoulders
  int s = 900 + id * 37, n = 0;
  q->w = AT[id][1]; q->h = AT[id][2]; q->rag = AT[id][3]; q->seed = s;
  int big = 6 + (int)(hash(1, 2, 3, s) * 4);
  for (int i = 0; i < big; i++) {
    float t = (i + .5f) / big * 2 - 1, r = q->h * (.30f + .34f * hash(i, 1, 0, s)) * (1 - .55f * t * t);
    V c = { t * q->w * .37f + (hash(i, 2, 0, s) - .5f) * q->w * .10f, r * (.15f + .35f * hash(i, 3, 0, s)), (hash(i, 4, 0, s) - .5f) * q->w * .30f };
    q->c[n] = c; q->r[n++] = r;
  }
  int first = 0, last = n;
  for (int level = 0; level < 2; level++) {
    for (int i = first; i < last; i++) {
      int m = level ? 2 : 4;
      for (int k = 0; k < m && n < 90; k++) {
        float a = hash(i, k, 5 + level, s) * 6.2832f, e = hash(i, k, 7 + level, s) * 1.35f, r = q->r[i] * (.38f + .27f * hash(i, k, 9 + level, s));
        V p = q->c[i];
        V c = { p.x + cosf(a) * cosf(e) * q->r[i] * .86f, p.y + sinf(e) * q->r[i] * .92f, p.z + sinf(a) * cosf(e) * q->r[i] * .86f };
        if (c.y + r > q->h * 1.02f) c.y = q->h * 1.02f - r;
        if (c.y < r * .1f) c.y = r * .1f;
        q->c[n] = c; q->r[n++] = r;
      }
    }
    first = last; last = n;
  }
  q->n = n;
}
static float density(const Cloud *q, V p, int fine) {
  if (p.y < -30 || p.y > q->h * 1.3f || fabsf(p.x) > q->w * .8f) return 0;
  // the whole body leans and is stirred
  float sx = (value(p.x / 210, p.y / 170, p.z / 210, q->seed) - .5f) * 90, sy = (value(p.x / 190, p.y / 190, p.z / 190, q->seed + 5) - .5f) * 60;
  V a = { p.x + sx - p.y * .12f, p.y + sy, p.z };
  float sum = 0;
  for (int i = 0; i < q->n; i++) {
    float dx = a.x - q->c[i].x, dy = (a.y - q->c[i].y) * 1.15f, dz = a.z - q->c[i].z, k = q->r[i] - sqrtf(dx * dx + dy * dy + dz * dz);
    if (k > -160) sum += expf(k / 30); // the heads melt into one body
  }
  if (sum < 1e-4f) return 0;
  float d = 30 * logf(sum) - 22;
  if (d < -80) return 0;
  float wx = p.x + 30 * value(p.x / 70, p.y / 70, p.z / 70, q->seed + 61), wy = p.y + 30 * value(p.x / 70, p.y / 70, p.z / 70, q->seed + 62);
  float e = 46 * (cells(wx / 150, wy / 130, p.z / 150, q->seed + 9) - .45f) + 60 * (value(p.x / 130, p.y / 110, p.z / 130, q->seed + 8) - .5f);
  if (fine) e += 20 * (cells(wx / 58, wy / 52, p.z / 58, q->seed + 17) - .45f) + 11 * (cells(wx / 25, wy / 22, p.z / 25, q->seed + 29) - .45f) + 14 * (value(wx / 17, wy / 13, p.z / 17, q->seed + 31) - .5f) + 9 * (value(wx / 8, wy / 7, p.z / 8, q->seed + 33) - .5f);
  float torn = value(p.x / 90, p.y / 60, p.z / 90, q->seed + 41);
  d += e * (.8f + .5f * q->rag) - 70 * q->rag * torn * torn;
  float base = p.y + 16 * (value(p.x / 120, 0, p.z / 120, q->seed + 51) - .5f); // a flat but not a ruled underside
  float edge = 24 + 110 * torn * torn, soft = clampf(d / edge, 0, 1) * clampf(base / 45, 0, 1); // tight heads here, thinning rags there
  return soft * (.45f + .55f * clampf(p.y / q->h + .2f, 0, 1));
}
static float hg(float c, float g) { return (1 - g * g) / (12.566f * powf(1 + g * g - 2 * g * c, 1.5f)); }
static float depth(const Cloud *q, V p, V d, float far, int n) {
  float t = 0, sum = 0;
  for (int i = 0; i < n; i++) {
    float u = far * (i + 1) * (i + 1) / (n * n), m = (t + u) / 2;
    V a = { p.x + d.x * m, p.y + d.y * m, p.z + d.z * m };
    sum += density(q, a, m < 90) * (u - t);
    t = u;
  }
  return sum;
}
static unsigned char out[N][H][W][3];
static const float SIGMA = .055f; // per metre: some 200 droplets of 7 micrometres in a cubic centimetre
static void cell(int id) {
  Cloud q;
  grow(&q, id);
  float az = AT[id][0] * .0174533f, alt = HEIGHT * .0174533f;
  V sun = { sinf(az) * cosf(alt), sinf(alt), cosf(az) * cosf(alt) }; // x right, y up, z away from the eye
  float up = .085f; // the eye looks up at it a little: some of the base shows
  V dir = { 0, sinf(up), cosf(up) };
  float cosv = dir.x * sun.x + dir.y * sun.y + dir.z * sun.z, span = q.w * 1.12f, px = span / W, reach = q.w * .62f + 160;
  for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) {
    float S = 0, A = 0, T = 0;
    for (int sj = 0; sj < SS; sj++) for (int si = 0; si < SS; si++) {
      float x = (i + (si + .5f) / SS) * px - span / 2, y = (H - j - (sj + .5f) / SS) * px - .07f * span, tr = 1, step = 9;
      for (float t = -reach + step * hash(i * 2 + si, j * 2 + sj, 0, id); t < reach && tr > .004f; t += step) {
        V p = { x, y + dir.y * t, dir.z * t };
        float r = density(&q, p, 1);
        if (r <= .002f) continue;
        float tau = depth(&q, p, sun, 700, 9) * SIGMA, s = 0, a = 1, b = 1, c = 1;
        for (int o = 0; o < 6; o++) { // light that was thrown about more than once: weaker, straighter through, from all sides
          s += a * expf(-tau * b) * (.75f * hg(cosv, .80f * c) + .25f * hg(cosv, -.28f * c));
          a *= .62f; b *= .42f; c *= .55f;
        }
        V u = { 0, 1, 0 }, w = { 0, -1, 0 }, l = { -.7f, .5f, -.5f };
        float over = expf(-depth(&q, p, u, 420, 5) * SIGMA * .22f), under = expf(-depth(&q, p, w, 420, 5) * SIGMA * .22f), side = expf(-depth(&q, p, l, 300, 4) * SIGMA * .22f);
        float am = .46f * over + .20f * under + .34f * side, k = 1 - expf(-r * SIGMA * step);
        S += tr * k * s; A += tr * k * am; tr *= 1 - k;
      }
      T += 1 - tr;
    }
    float n = SS * SS, al = T / n, g = al > 1e-4f ? 1 / T : 0;
    float e = fminf(1, fminf(fminf(i, W - 1 - i) / 8.f, fminf(j, H - 1 - j) / 6.f)); // nothing touches the edge of its cell
    out[id][j][i][0] = 255 * clampf(sqrtf(S * g * 5.2f), 0, 1);
    out[id][j][i][1] = 255 * clampf(sqrtf(A * g), 0, 1);
    out[id][j][i][2] = 255 * clampf(al * e, 0, 1);
  }
  // where there is no cloud the light of the nearest cloud goes on, or the edges would turn dark when the picture is made smaller
  for (int pass = 0; pass < 40; pass++) {
    static __thread unsigned char was[H][W][3];
    memcpy(was, out[id], sizeof was);
    for (int j = 0; j < H; j++) for (int i = 0; i < W; i++) if (!was[j][i][0]) {
      int a = 0, b = 0, m = 0;
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
        int u = i + x, v = j + y;
        if (u < 0 || v < 0 || u >= W || v >= H || !was[v][u][0]) continue;
        a += was[v][u][0]; b += was[v][u][1]; m++;
      }
      if (m) { out[id][j][i][0] = a / m; out[id][j][i][1] = b / m; }
    }
  }
}
static int next = 0;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static void *work(void *_) {
  for (;;) {
    pthread_mutex_lock(&lock); int i = next++; pthread_mutex_unlock(&lock);
    if (i >= N) return 0;
    cell(i);
    fprintf(stderr, "%d ", i);
  }
}
int main(int c, char **v) {
  pthread_t t[2];
  for (int i = 0; i < 2; i++) pthread_create(t + i, 0, work, 0);
  for (int i = 0; i < 2; i++) pthread_join(t[i], 0);
  FILE *f = fopen(v[1], "wb");
  fprintf(f, "P6 %d %d 255\n", W * 4, H * 4);
  for (int j = 0; j < H * 4; j++) for (int i = 0; i < 4; i++) fwrite(out[j / H * 4 + i][j % H][0], 3, W, f);
  fclose(f);
}
