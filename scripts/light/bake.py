"""The light bake: python3 scripts/light/bake.py work_dir [seconds]
Needs work_dir/tris.f32 and scene.json (export.py). Casts rays for about [seconds], then stops; call it again until it says "written". Three rounds: the first two are rough and
give the next one the light, with its colour, that walls and streets pass on, so the last one holds four bounces. Result: src/light.json, see src/light.js for the format."""
import sys, os, json, time, subprocess, base64, glob, shutil
import numpy as np
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.abspath(sys.argv[1]); END = time.time() + float(sys.argv[2] if len(sys.argv) > 2 else 500); OUT = os.environ.get('OUT', os.path.join(HERE, '..', '..', 'src', 'light.json'))
X0, Z0, GS, GW, GH = -370., -328., .64, 2200, 1024; WS, WW, WH, WL = 2., 705, 330, 8; LA, LK = 1.5, 1.7   # ground map; map of walls: height of layer l = LA * (2 ^ (l / LK) - 1)
PS, PW, PH = 3., 470, 220   # probes: light from all sides for whatever moves, and the colour of returned light
ROUGH = int(os.environ.get('ROUGH', 2)); R0 = (24, 16); R1 = (int(os.environ.get('GRAYS', 100)), int(os.environ.get('WRAYS', 80)), int(os.environ.get('PRAYS', 768)), int(os.environ.get('CRAYS', 384)))
ALEV = np.array([LA * (2 ** (l / LK) - 1) for l in range(WL)], 'f4')
# crowns by tree code: where they start and how wide they are as a share of the height, and how much they stop per metre
CROWN = dict(P=(.31, .33, .12), E=(.26, .41, .1), Q=(.3, .37, .1), C=(.31, .39, .45), F=(.31, .37, 1.1), M=(.3, .29, 1.1), B=(.3, .27, .9), V=(.33, .37, 1.1), X=(.28, .4, 1.1), O=(.33, .38, .6), G=(.31, .27, .15), R=(.29, .23, .5), L=(.33, .31, .12), K=(.32, .28, .45), H=(.34, .45, .12), W=(.14, .1, .25))

SKYHUE, SUNHUE = .52, .85   # the camera's white balance: how much of the sky's blue and of the sun's gold is left (sky.js: shadeTint, lt_sun). All bounces are worked out in the colours it shows
def lights():
    S = json.load(open(D + '/scene.json')); lum = np.array([.2126, .7152, .0722], 'f4'); f = lambda v, k: (lambda a: a @ lum + (a - a @ lum) * k)(np.array(v, 'f4')); return f(S['sunRGB'], SUNHUE), f(S['sky'], SKYHUE)

def prep():
    S = json.load(open(D + '/scene.json')); sunC, skyC = lights(); T = np.fromfile(D + '/tris.f32', 'f4').reshape(-1, 13); ell, tr = [], []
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
    q = np.zeros(64, 'f4'); q[:8] = [X0, Z0, GS, WS, H['x0'], H['z0'], H['s'], S['water']]; q[8:11] = S['sun']; q[11:14] = sunC; q[14:17] = skyC; q[20:28] = ALEV; q[36:39] = [PS, PW, PH]
    with open(D + '/in.bin', 'wb') as f: np.array([len(T), len(ell), GW, GH, WW, WH, WL, H['n'], H['m'], 0], 'i4').tofile(f); q.tofile(f); dome.tofile(f); (np.array(H['d'], 'f4') / 100).tofile(f); T.astype('f4').tofile(f); ell.tofile(f)
    print(len(T), 'triangles,', len(ell), 'crowns; sun', S['sunRGB'], 'sky', S['sky'])

KIND = [('g', GH, GW, 64, 4), ('w', WH, WW * WL, 20, 4), ('p', PH, PW, 20, 10), ('c', PH, PW, 20, 10)]
def cast(rnd):
    for p, (n, rows, w, step, _) in enumerate(KIND[:2] if rnd < ROUGH else KIND):
        for a in range(0, rows, step):
            f = f'{D}/r{rnd}_{n}{a}.f32'
            if os.path.exists(f): continue
            if time.time() > END: print('more to do: round', rnd, 'pass', p, 'row', a, 'of', rows); sys.exit()
            t = time.time(); subprocess.run(['nice', '-n', '10', D + '/bake', D, str(p), str(a), str(min(rows, a + step)), str((R0 if rnd < ROUGH else R1)[p])], check=True, stderr=subprocess.DEVNULL); os.rename(f'{D}/{n}{a}.f32', f); open(D + '/time.txt', 'a').write(f'{rnd} {n} {a} {time.time() - t:.1f}\n')

def read(rnd):
    return [np.concatenate([np.fromfile(f'{D}/r{rnd}_{n}{a}.f32', 'f4') for a in range(0, rows, step)]).reshape((rows, WW, WL, 4) if n == 'w' else (rows, w, c)) for n, rows, w, step, c in (KIND[:2] if rnd < ROUGH else KIND)]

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
    gg = fill(g, g[..., 0] >= 0); sky = lights()[1]; E = gg[..., :1] * sky + gg[..., 1:]; k = 7; H2, W2 = GH // k, GW // k; E = E[:H2 * k, :W2 * k].reshape(H2, k, W2, k, 3).mean((1, 3))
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

RED, BLUE = 1.8, 1.5   # the colour of returned light, against the sun's: red / green = (RED x)^2, blue / green = (BLUE x)^2; light.js: ltHue
def finish(g, w, p, c):
    sun = lights()[0]; STEP = int(os.environ.get('STEP', 4)); np.savez(D + '/last.npz', g=g.astype('f2'), w=w.astype('f2'), p=p, c=c)
    air = w[..., 1] < 0; w[..., 1] = np.abs(w[..., 1]); og, ow = [(v[..., 0] >= 0) & (v[..., 0] + v[..., 1:].mean(-1) > .02) for v in (g, w)]  # pitch dark: inside a building after all
    g = np.where(og[..., None], g, 0); w = np.where(ow[..., None], w, 0); g = fill(quiet(quiet(quiet(g, og, 1.4, .09), og, 1.4, .06), og, 1.4, .04), og)
    L = []
    for l in range(WL): k = ow[:, :, l] & ~air[:, :, l]; q = quiet(quiet(w[:, :, l], k, 1.4, .11), k, 1.4, .07); z = smooth(w[:, :, l], ow[:, :, l], 1.2 if l < 4 else 2.4); L.append(fill(np.where(k[..., None], q, z), ow[:, :, l]))   # walls keep their edges, the air between them is soft
    w = np.stack(L, 2)
    enc = lambda v, top, st=STEP: np.clip(np.sqrt(np.clip(v, 0, None) / top) * 255 / st + .5, 0, 255 // st).astype('u1')   # roots: finer steps in the dark
    Gs, Gb = enc(g[..., 0], 1.3), enc(g[..., 2] / sun[1], .45); Wv, Wb = enc(w[..., 0], 1.3, STEP + 1), enc(w[..., 2] / sun[1], .45, STEP + 1)
    # ---------- the probe grid
    def cells(a, sx):  # a picture of rgb light on the finer grid, brought to the probe grid; light is averaged, not colour
        n = max(1e-3, PS / sx / 2.4); a = np.stack([nd.gaussian_filter(a[..., k], n) for k in range(3)], -1); y, x = np.meshgrid((np.arange(PH) + .5) * PS / sx - .5, (np.arange(PW) + .5) * PS / sx - .5, indexing='ij'); return np.stack([nd.map_coordinates(a[..., k], [y, x], order=1, mode='nearest') for k in range(3)], -1)
    hue = lambda a: ((a[..., 0] / sun[0]) / np.maximum(a[..., 1] / sun[1], 1e-4), (a[..., 2] / sun[2]) / np.maximum(a[..., 1] / sun[1], 1e-4))
    hr, hb = hue(cells(g[..., 1:], GS)); tint = np.clip((.5 + np.log2(np.clip(hr / np.maximum(hb, .05), .05, 20)) / 4) * 63 + .5, 0, 63).astype('u1'); wr, wb = hue(cells(w[:, :, 0:5, 1:].mean(2), WS))
    def open_(a):  # probes inside buildings take the nearest in the open, then grain out
        ok = a[..., 0] >= 0; ok &= a[..., 0] + a[..., 4:7].mean(-1) > .01; a = np.where(ok[..., None], a, 0); k = np.stack([a[..., 0], a[..., 4], a[..., 5], a[..., 6]], -1); o = np.zeros_like(a); W = np.zeros(ok.shape, 'f4'); m = np.sqrt(k[..., 0]) + .7 * np.sqrt(k[..., 1:].mean(-1))
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1): b = np.roll(a, (dj, di), (0, 1)); q = np.roll(ok, (dj, di), (0, 1)) * np.exp(-(di * di + dj * dj) / 1.0 - ((np.roll(m, (dj, di), (0, 1)) - m) / .12) ** 2); o += b * q[..., None]; W += q
        return fill(o / np.maximum(W, 1e-6)[..., None], ok)
    p, c = open_(p), open_(c); U = lambda a, i, n: np.maximum(a[..., i] + sum(n[k] * a[..., i + 1 + k] for k in range(3)), 0)
    way = lambda a, i, k, m: np.clip(a[..., i + k] / np.maximum(m, 1e-4), -1.25, 1.25) / 2.5 + .5   # direction as a share of the mean, +-1.25
    q8 = lambda v, st: np.clip(np.round(np.clip(v, 0, 1) * 255 / st), 0, 255 // st).astype('u1'); LUM = np.array([.2126, .7152, .0722], 'f4'); pl = p[..., 4:7] @ LUM; cl = c[..., 4:7] @ LUM; pr, pb = hue(p[..., 4:7]); by = [int(v) for v in os.environ.get('BY', '6,12,12,12,6,12,12,12,10,10,10,10,8,8,8,8').split(',')]
    lo = lambda v, k: np.sqrt(np.clip(v, 0, None)) / k; root = lambda v, top: np.sqrt(np.clip(v, 0, None) / top); green = p[..., 5] / sun[1]; cg = c[..., 5] / np.maximum(cl, 1e-4) / sun[1]
    V = [root(p[..., 0], 1.3), way(p, 0, 1, p[..., 0]), way(p, 0, 2, p[..., 0]), way(p, 0, 3, p[..., 0]), root(green, .45), way(p, 6, 1, pl), way(p, 6, 2, pl), way(p, 6, 3, pl), lo(wr, RED), lo(wb, BLUE), lo(pr, RED), lo(pb, BLUE)]
    V += [root(c[..., 0] + c[..., 2], 1.3), root(c[..., 0], 1.3), root(np.maximum(cl, 0) * cg, .45), root(np.maximum(cl - c[..., 8], 0) * cg, .45)]   # in the crowns: sky from above, from the side; returned light from the side, from below
    probes = [q8(v, st) for v, st in zip(V, by)]
    P = [Gs, Gb] + [np.concatenate([v[:, :, l] for l in range(WL)], 0) for v in (Wv, Wb)] + [tint] + probes; raw = [pack(q) for q in P]; print('kB', [round(len(r) / 1000, 1) for r in raw], 'mean', [round(float(q.mean()), 1) for q in P])
    json.dump(dict(x0=X0, z0=Z0, gs=GS, gw=GW, gh=GH, ws=WS, ww=WW, wh=WH, wl=WL, tw=PW, th=PH, step=STEP, ps=PS, pw=PW, ph=PH, by=by, d=[base64.b64encode(r).decode() for r in raw]), open(OUT, 'w')); print('written', OUT, os.path.getsize(OUT) // 1000, 'kB')

if __name__ == '__main__':
    if not os.path.exists(D + '/bake') or os.path.getmtime(D + '/bake') < os.path.getmtime(HERE + '/bake.c'): subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-o', D + '/bake', HERE + '/bake.c', '-lm', '-lpthread'], check=True)
    if not os.path.exists(D + '/in.bin') or os.path.getmtime(D + '/in.bin') < os.path.getmtime(D + '/tris.f32'):
        for f in glob.glob(D + '/r[0-9]_*') + glob.glob(D + '/amb*.bin'): os.remove(f)
        prep()
    for i in range(ROUGH):
        if not os.path.exists(f'{D}/amb{i}.bin'): cast(i); amb(*read(i)); shutil.copy(D + '/amb.bin', f'{D}/amb{i}.bin')
    cast(ROUGH); finish(*read(ROUGH))
