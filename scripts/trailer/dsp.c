// The parts of the synthesiser that need one sample after the other. Built by music.py: cc -O3 -shared -fPIC dsp.c
#include <math.h>
#include <string.h>
#define TAU 6.283185307179586
static double blep(double t, double d) { if (t < d) { t /= d; return t + t - t * t - 1; } if (t > 1 - d) { t = (t - 1) / d; return t * t + t + t + 1; } return 0; }
// band-limited saw (w < 0) or pulse of width w; f: Hz per sample; added to o
void osc(double *o, const double *f, long n, double ph, double w, double g, double sr) {
  for (long i = 0; i < n; i++) { double d = f[i] / sr, v = 2 * ph - 1 - blep(ph, d); if (w > 0) { double q = ph + 1 - w; if (q >= 1) q -= 1; v = v - (2 * q - 1 - blep(q, d)) ; } o[i] += v * g; ph += d; if (ph >= 1) ph -= 1; }
}
// four-pole low-pass with feedback k (0..4) and a saturating input, cutoff per sample
void ladder(double *x, const double *fc, long n, double k, double drive, double sr) {
  double a = 0, b = 0, c = 0, d = 0;
  for (long i = 0; i < n; i++) { double f = fc[i]; if (f > sr * .45) f = sr * .45; if (f < 15) f = 15; double g = tan(M_PI * f / sr), G = g / (1 + g), h = 1 / (1 + g), S = h * (((a * G + b) * G + c) * G + d), u = (x[i] * drive - k * S) / (1 + k * G * G * G * G), v; u = tanh(u);
    v = (u - a) * G; double y = v + a; a = y + v; v = (y - b) * G; y = v + b; b = y + v; v = (y - c) * G; y = v + c; c = y + v; v = (y - d) * G; y = v + d; d = y + v; x[i] = y * (1 + k * .45) / drive; }
}
// two-pole state variable filter, cutoff per sample; m 0 low, 1 band, 2 high
void svf(double *x, const double *fc, long n, double q, int m, double sr) {
  double s1 = 0, s2 = 0, R = 1 / q; for (long i = 0; i < n; i++) { double f = fc[i]; if (f > sr * .45) f = sr * .45; if (f < 10) f = 10; double g = tan(M_PI * f / sr), h = (x[i] - (R + g) * s1 - s2) / (1 + R * g + g * g), b = g * h + s1; s1 = g * h + b; double l = g * b + s2; s2 = g * b + l; x[i] = m == 0 ? l : m == 1 ? b * R : h; }
}
// echo that crosses from side to side, darker and thinner each time
void pingpong(double *l, double *r, long n, long dl, long dr, double fb, double lp, double hp, double *bl, double *br, long bn) {
  long w = 0; double a = 0, b = 0, c = 0, d = 0; memset(bl, 0, bn * 8); memset(br, 0, bn * 8);
  for (long i = 0; i < n; i++) { double x = bl[(w - dl + bn) % bn], y = br[(w - dr + bn) % bn]; a += (x - a) * lp; b += (y - b) * lp; c += (a - c) * hp; d += (b - d) * hp; double p = a - c, q = b - d; bl[w] = tanh((l[i] + r[i]) * .5 + q * fb); br[w] = tanh(p * fb + (r[i] - l[i]) * .3); l[i] = p; r[i] = q; if (++w == bn) w = 0; }
}
// one gain for both sides from the detector signal k (already filtered); ratio above thr (dB), soft knee
void comp(double *l, double *r, const double *k, long n, double thr, double ratio, double knee, double att, double rel, double sr) {
  double e = 0, A = exp(-1 / (att * sr)), B = exp(-1 / (rel * sr)); for (long i = 0; i < n; i++) { double v = 20 * log10(fabs(k[i]) + 1e-9) - thr, g = v < -knee / 2 ? 0 : v > knee / 2 ? v : (v + knee / 2) * (v + knee / 2) / (2 * knee); g *= 1 - 1 / ratio; e = g > e ? g + (e - g) * A : g + (e - g) * B; double m = pow(10, -e / 20); l[i] *= m; r[i] *= m; }
}
// limiter gain: falls at once (the caller has looked ahead), rises slowly
void release(double *g, long n, double rel, double sr) { double e = 1, B = exp(-1 / (rel * sr)); for (long i = 0; i < n; i++) { e = g[i] < e ? g[i] : g[i] + (e - g[i]) * B; g[i] = e; } }
// reads x at position p (samples), cubic
void readat(const double *x, long n, const double *p, double *o, long m) { for (long i = 0; i < m; i++) { long j = (long)floor(p[i]); double t = p[i] - j; if (j < 1 || j > n - 3) { o[i] = 0; continue; } double a = x[j - 1], b = x[j], c = x[j + 1], d = x[j + 2]; o[i] = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); } }
