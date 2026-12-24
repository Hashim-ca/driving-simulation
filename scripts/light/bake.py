"""The light bake: python3 scripts/light/bake.py work_dir [seconds]
Needs work_dir/tris.f32 and scene.json (export.py). Casts rays for about [seconds], then stops; call it again until it says "written". Two rounds: the first is rough and
gives the second one the light level that sunlit walls and streets pass on. Result: src/light.json, see src/light.js for the format."""
import sys, os, json, time, subprocess, base64, glob
import numpy as np
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.abspath(sys.argv[1]); END = time.time() + float(sys.argv[2] if len(sys.argv) > 2 else 500); OUT = os.environ.get('OUT', os.path.join(HERE, '..', '..', 'src', 'light.json'))
X0, Z0, GS, GW, GH = -370., -328., .64, 2200, 1024; WS, WW, WH, WL = 2., 705, 330, 8; LA, LK = 1.5, 1.7   # ground map; map of walls: height of layer l = LA * (2 ^ (l / LK) - 1)
R0 = (24, 16); R1 = (int(os.environ.get('GRAYS', 100)), int(os.environ.get('WRAYS', 80)))
ALEV = np.array([LA * (2 ** (l / LK) - 1) for l in range(WL)], 'f4')
# crowns by tree code: where they start and how wide they are as a share of the height, and how much they stop per metre
CROWN = dict(P=(.31, .33, .12), E=(.26, .41, .1), Q=(.3, .37, .1), C=(.31, .39, .45), F=(.31, .37, 1.1), M=(.3, .29, 1.1), B=(.3, .27, .9), V=(.33, .37, 1.1), X=(.28, .4, 1.1), O=(.33, .38, .6), G=(.31, .27, .15), R=(.29, .23, .5), L=(.33, .31, .12), K=(.32, .28, .45), H=(.34, .45, .12), W=(.14, .1, .25))

def prep():
    S = json.load(open(D + '/scene.json')); T = np.fromfile(D + '/tris.f32', 'f4').reshape(-1, 13); ell, tr = [], []
    for x, y, z, h, code, r, warm in S['trees']:
        if h < 2: continue
        if code[0] in 'DNU': ell.append([x, y + h * .93, z, 2.0, .75, 2.0, .9, .05, .07, .025]); w = .2
        else:
            y0, rr, s = CROWN.get(code[0], (.31, .33, .6)); ell.append([x, y + h * (1 + y0) / 2, z, h * rr, h * (1 - y0) / 2, h * rr, s] + ([.16, .10, .05] if s < .2 else [.05, .075, .028])); w = .14
        c = [(x - w, z - w), (x + w, z - w), (x + w, z + w), (x - w, z + w)]; top = y + h * .7
        for i in range(4):
            a, b = c[i], c[(i + 1) % 4]; q = [.12, .10, .08, 1]; tr.append([a[0], y, a[1], b[0], top, b[1], b[0], y, b[1]] + q); tr.append([a[0], y, a[1], a[0], top, a[1], b[0], top, b[1]] + q)
    T = np.concatenate([T, np.array(tr, 'f4').reshape(-1, 13)]); ok = np.isfinite(T).all(1); T = T[ok]
    # the bay, and level ground out to the edge of the map
    for x0, z0, x1, z1, y, c in [(-900, -900, 1700, 900, S['water'] - .6, [.05, .06, .06])]: T = np.concatenate([T, np.array([[x0, y, z0, x0, y, z1, x1, y, z1] + c + [1], [x0, y, z0, x1, y, z1, x1, y, z0] + c + [1]], 'f4')])
    ell = np.array(ell, 'f4'); H = S['h']; sky = np.array(S['sky'], 'f4'); dome = np.array(S['dome'], 'f4') / float(sky @ [.2126, .7152, .0722]); dome = np.minimum(dome, 6)
    q = np.zeros(64, 'f4'); q[:8] = [X0, Z0, GS, WS, H['x0'], H['z0'], H['s'], S['water']]; q[8:11] = S['sun']; q[11:14] = S['sunRGB']; q[14:17] = sky; q[20:28] = ALEV
    with open(D + '/in.bin', 'wb') as f: np.array([len(T), len(ell), GW, GH, WW, WH, WL, H['n'], H['m'], 0], 'i4').tofile(f); q.tofile(f); dome.tofile(f); (np.array(H['d'], 'f4') / 100).tofile(f); T.astype('f4').tofile(f); ell.tofile(f)
    print(len(T), 'triangles,', len(ell), 'crowns; sun', S['sunRGB'], 'sky', S['sky'])

def cast(rnd):
    for p, rows, w, step in [(0, GH, GW, 64), (1, WH, WW * WL, 20)]:
        for a in range(0, rows, step):
            f = f'{D}/r{rnd}_{"gw"[p]}{a}.f32'
            if os.path.exists(f): continue
            if time.time() > END: print('more to do: round', rnd, 'pass', p, 'row', a, 'of', rows); sys.exit()
            subprocess.run([D + '/bake', D, str(p), str(a), str(min(rows, a + step)), str((R0, R1)[rnd][p])], check=True, stderr=subprocess.DEVNULL); os.rename(f'{D}/{"gw"[p]}{a}.f32', f)

def read(rnd):
    g = np.concatenate([np.fromfile(f'{D}/r{rnd}_g{a}.f32', 'f4') for a in range(0, GH, 64)]).reshape(GH, GW, 4); w = np.concatenate([np.fromfile(f'{D}/r{rnd}_w{a}.f32', 'f4') for a in range(0, WH, 20)]).reshape(WH, WW, WL, 4); return g, w

def fill(a, ok):  # spots inside buildings take the nearest open one, so that nothing dark leaks out through a wall; deeper in it only has to pack well
    d, i = nd.distance_transform_edt(~ok, return_indices=True); f = a[tuple(i)]; t = np.clip((d - 2) / 3, 0, 1)[..., None].astype('f4'); return f * (1 - t) + np.stack([nd.gaussian_filter(f[..., c], 6) for c in range(f.shape[-1])], -1) * t

def quiet(a, ok, s, tol):  # take out the grain of the ray casting but keep edges: weights fall with the difference in value
    o = np.zeros_like(a); W = np.zeros(ok.shape, 'f4'); l = np.sqrt(np.maximum(a[..., 0], 0)) + .7 * np.sqrt(np.maximum(a[..., 1:].mean(-1), 0)); r = 2 if s > .9 else 1
    for dj in range(-r, r + 1):
        for di in range(-r, r + 1):
            b = np.roll(a, (dj, di), (0, 1)); k = np.roll(ok, (dj, di), (0, 1)); m = np.roll(l, (dj, di), (0, 1)); w = k * np.exp(-(di * di + dj * dj) / (2 * s * s) - ((m - l) / tol) ** 2); o += b * w[..., None]; W += w
    return o / np.maximum(W, 1e-6)[..., None]

def smooth(a, ok, s):  # plain blur among the open spots
    k = nd.gaussian_filter(ok.astype('f4'), s); return np.stack([nd.gaussian_filter(a[..., c] * ok, s) / np.maximum(k, 1e-4) for c in range(4)], -1)

def amb(g, w):  # light level near the ground on a 4.5 m grid, for the second round
    gg = fill(g, g[..., 0] >= 0); sc = json.load(open(D + '/scene.json')); sky = np.array(sc['sky'], 'f4'); E = gg[..., :1] * sky + gg[..., 1:]; k = 7; H2, W2 = GH // k, GW // k; E = E[:H2 * k, :W2 * k].reshape(H2, k, W2, k, 3).mean((1, 3))
    with open(D + '/amb.bin', 'wb') as f: np.array([W2, H2], 'i4').tofile(f); np.array([k * GS], 'f4').tofile(f); E.astype('f4').tofile(f)

# ---------- packing: each value is guessed from its neighbours, and the errors go through an adaptive binary coder (the one of LZMA). light.js undoes it
PACKC = r"""
#include <stdint.h>
static uint64_t lo; static uint32_t r; static int c; static long n; static uint8_t *o; static long k;
static void sh(void) { if (lo < 0xff000000u || lo > 0xffffffffu) { int t = c; while (n) { o[k++] = t + (lo >> 32); t = 255; n--; } c = (lo >> 24) & 255; } n++; lo = (lo & 0xffffff) << 8; }
static void bit(uint16_t *P, int b) { uint32_t q = (r >> 11) * *P; if (!b) { r = q; *P += (2048 - *P) >> 5; } else { lo += q; r -= q; *P -= *P >> 5; } while (r < 1u << 24) { r <<= 8; sh(); } }
long pack(const uint8_t *a, int W, int H, uint8_t *out) { // one plane, values 0..255
  static uint16_t P[9][64]; for (int j = 0; j < 9; j++) for (int i = 0; i < 64; i++) P[j][i] = 1024; lo = 0; r = 0xffffffffu; c = 0; n = 1; o = out; k = 0; int e1 = 0;
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { int L = x ? a[y * W + x - 1] : y ? a[(y - 1) * W + x] : 0, U = y ? a[(y - 1) * W + x] : L, Q = x && y ? a[(y - 1) * W + x - 1] : U, g = L + U - Q, mx = L > U ? L : U, mn = L < U ? L : U, p = Q >= mx ? mn : Q <= mn ? mx : g, d = a[y * W + x] - p, v = mx - mn + (Q > mx ? Q - mx : Q < mn ? mn - Q : 0) + e1, t = v == 0 ? 0 : v < 2 ? 1 : v < 3 ? 2 : v < 5 ? 3 : v < 8 ? 4 : v < 13 ? 5 : v < 22 ? 6 : v < 40 ? 7 : 8, m = d < 0 ? -d : d; uint16_t *q = P[t]; e1 = m;
    bit(q, m > 0); if (m) { bit(q + 1, d < 0); int i = 1; for (; i < 40; i++) { bit(q + 1 + i, m > i); if (m == i) break; } if (i == 40) for (int b = 7; b >= 0; b--) bit(q + 50 + b, (m >> b) & 1); } }
  for (int i = 0; i < 5; i++) sh(); return k; }
"""
def pack(a):
    import ctypes; so = D + '/pack.so'
    open(D + '/pack.c', 'w').write(PACKC); subprocess.run(['cc', '-O2', '-shared', '-fPIC', '-o', so, D + '/pack.c'], check=True)
    L = ctypes.CDLL(so); L.pack.restype = ctypes.c_long; a = np.ascontiguousarray(a, 'u1'); o = np.zeros(a.size * 2 + 64, 'u1'); n = L.pack(a.ctypes.data_as(ctypes.c_void_p), a.shape[1], a.shape[0], o.ctypes.data_as(ctypes.c_void_p)); return o[:n].tobytes()

def finish(g, w):
    sun = np.array(json.load(open(D + '/scene.json'))['sunRGB'], 'f4'); lum = np.array([.2126, .7152, .0722], 'f4'); STEP = int(os.environ.get('STEP', 4))
    air = w[..., 1] < 0; w[..., 1] = np.abs(w[..., 1]); og, ow = [(v[..., 0] >= 0) & (v[..., 0] + v[..., 1:].mean(-1) > .02) for v in (g, w)]  # pitch dark: inside a building after all
    g = np.where(og[..., None], g, 0); w = np.where(ow[..., None], w, 0); g = fill(quiet(quiet(quiet(g, og, 1.4, .09), og, 1.4, .06), og, 1.4, .04), og)
    L = []
    for l in range(WL): k = ow[:, :, l] & ~air[:, :, l]; q = quiet(quiet(w[:, :, l], k, 1.4, .11), k, 1.4, .07); z = smooth(w[:, :, l], ow[:, :, l], 1.2 if l < 4 else 2.4); L.append(fill(np.where(k[..., None], q, z), ow[:, :, l]))   # walls keep their edges, the air between them is soft
    w = np.stack(L, 2)
    enc = lambda v, top, st=STEP: np.clip(np.sqrt(np.clip(v, 0, None) / top) * 255 / st + .5, 0, 255 // st).astype('u1')   # roots: finer steps in the dark
    Gs, Gb = enc(g[..., 0], 1.3), enc(g[..., 1:] @ lum / (sun @ lum), .45); Wv, Wb = enc(w[..., 0], 1.3, STEP + 1), enc(w[..., 1:] @ lum / (sun @ lum), .45, STEP + 1)
    # colour of the returned light, red against blue, on a 3 m grid: near the ground, walls and street together
    B = w[:, :, 1:5, 1:].mean(2) + .3 * w[:, :, 0, 1:]; q = (B[..., 0] / sun[0]) / np.maximum(B[..., 2] / sun[2], 1e-4); q = nd.zoom(nd.gaussian_filter(q, 1.2), .5, order=1); tint = np.clip((.5 + np.log2(np.maximum(q, .05)) / 4) * 63 + .5, 0, 63).astype('u1')
    P = [Gs, Gb] + [np.concatenate([v[:, :, l] for l in range(WL)], 0) for v in (Wv, Wb)] + [tint]; raw = [pack(p) for p in P]; print('kB', [len(r) // 1000 for r in raw], 'mean', [round(float(p.mean()), 1) for p in P])
    json.dump(dict(x0=X0, z0=Z0, gs=GS, gw=GW, gh=GH, ws=WS, ww=WW, wh=WH, wl=WL, tw=tint.shape[1], th=tint.shape[0], step=STEP, d=[base64.b64encode(r).decode() for r in raw]), open(OUT, 'w')); np.save(D + '/g.npy', g.astype('f2')); np.save(D + '/w.npy', w.astype('f2')); print('written', OUT, os.path.getsize(OUT) // 1000, 'kB')

if __name__ == '__main__':
    if not os.path.exists(D + '/bake') or os.path.getmtime(D + '/bake') < os.path.getmtime(HERE + '/bake.c'): subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-o', D + '/bake', HERE + '/bake.c', '-lm', '-lpthread'], check=True)
    if not os.path.exists(D + '/in.bin') or os.path.getmtime(D + '/in.bin') < os.path.getmtime(D + '/tris.f32'):
        for f in glob.glob(D + '/r[01]_*') + glob.glob(D + '/amb.bin'): os.remove(f)
        prep()
    if not os.path.exists(D + '/amb.bin'): cast(0); amb(*read(0))
    cast(1); finish(*read(1))
