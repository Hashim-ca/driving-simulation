# Puffs of tyre smoke, worked out as small clouds and lit from six sides: python3 scripts/smoke/bake.py [preview.png]
# Writes src/smoke_puffs.js. Four clouds of 128 x 128 points. For each point of the picture, seen from the front:
#   right, left, top, bottom, front, back   how much light comes out towards the eye when the light falls in from that side (white wall = 1, square root)
#   thick   how much smoke lies behind the point, near   how close to the eye the smoke begins (1 = front of the ball, 0 = its middle or behind)
# A cloud is lumps on lumps, as smoke rolls up, with torn edges. Light loses strength along its way into the cloud (sums along the six axes), and what is
# scattered more than once goes deeper and is softer: four rounds with less loss each.
import sys, os, io, base64
import numpy as np
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
from PIL import Image

N, OUT = 144, 128
ax = (np.arange(N) + .5) / N * 2 - 1
Z, Y, X = np.meshgrid(ax, ax, ax, indexing='ij')  # z towards the eye, y up, x right


def noise(rng, f, oct=4, gain=.5):
    v = np.zeros((N, N, N), np.float32); a = 1; s = 0
    for _ in range(oct):
        n = max(2, int(round(f))) + 3; g = rng.random((n, n, n)).astype(np.float32); q = (ax + 1) / 2 * f + 1
        c = np.stack(np.meshgrid(q, q, q, indexing='ij')); v += a * map_coordinates(g, c.reshape(3, -1), order=3, mode='nearest').reshape(N, N, N); s += a; a *= gain; f *= 2
        if f > N / 3: break
    return v / s


def cloud(seed):
    rng = np.random.default_rng(seed); balls = [(np.zeros(3), .50)]
    def around(c, r, n, lo, hi, out):
        for i in range(n):
            h = 1 - 2 * (i + .5) / n; a = i * 2.39996 + rng.random() * 1.2; d = np.array([np.sqrt(1 - h * h) * np.cos(a), h, np.sqrt(1 - h * h) * np.sin(a)]); q = r * rng.uniform(lo, hi); out.append((c + d * r * rng.uniform(.70, 1.0), q))
    a, b = [], []; around(balls[0][0], .50, 15, .36, .62, a)
    for c, r in a: around(c, r, 10, .30, .54, b)
    wx, wy, wz = [(noise(rng, 3, 3) - .5) * .20 for _ in range(3)]; d = np.full((N, N, N), 9., np.float32)
    for L, k in ((balls, .10), (a, .05), (b, .025)):
        for c, r in L:
            e = np.sqrt((X + wx - c[0]) ** 2 + (Y + wy - c[1]) ** 2 + (Z + wz - c[2]) ** 2) - r; h = np.clip(k - np.abs(d - e), 0, None) / k; d = np.minimum(d, e) - h * h * k * .25
    f = noise(rng, 7, 4, .55); g = noise(rng, 4, 3); d = d + (f - .5) * .20
    r = np.clip(-d / .15, 0, 1); r = r * r * (3 - 2 * r); r *= .45 + 1.1 * g; ball = np.clip((1 - np.sqrt(X * X + Y * Y + Z * Z)) / .14, 0, 1); return (r * ball).astype(np.float32)


def light(r):
    s = 13; dx = 2 / N; o = r * s * dx; cum = lambda a, axis, rev: (np.flip(np.cumsum(np.flip(a, axis), axis), axis) if rev else np.cumsum(a, axis)) - a / 2
    tv = cum(o, 0, True); T = np.exp(-tv); full = 1 - np.exp(-o.sum(0)); w = T * (1 - np.exp(-o)); res = []
    for axis, rev in ((2, True), (2, False), (1, True), (1, False), (0, True), (0, False)):  # light from the right (+x), left, top, bottom, front (+z), back
        t = cum(o, axis, rev); L = 0
        for n, (a, b) in enumerate(((.78, 1), (.40, .40), (.24, .14), (.14, .05))): e = np.exp(-b * t); L = L + a * (gaussian_filter(e, n * 2.2) if n else e)
        res.append(np.stack([(w * L).sum(0), full]))
    near = (w * Z).sum(0); return res, full, o.sum(0), near


def small(a): return zoom(a, OUT / N, order=1)


def one(seed):
    r = cloud(seed); res, full, col, near = light(r); W = gaussian_filter(full, 6) + 1e-3; ch = []
    for a, _ in res + [(near, 0)]:
        v = a / np.maximum(full, 1e-4); soft = gaussian_filter(a, 6) / W; k = np.clip(full / .06, 0, 1); ch.append(small(v * k + soft * (1 - k)))
    d = small(col); d = d / np.percentile(d, 99.5); return [np.sqrt(np.clip(c / 1.56, 0, 1)) for c in ch[:6]] + [np.clip(d, 0, 1), np.clip(ch[6] * .5 + .5, 0, 1)]


if __name__ == '__main__':
    P = [one(s) for s in (3, 11, 29, 47)]; at = lambda k: np.flipud(np.block([[P[2][k][:, :], P[3][k]], [P[0][k], P[1][k]]]))  # y up in the arrays, down in the picture
    im = np.concatenate([np.stack([at(0), at(1), at(2)], -1), np.stack([at(3), at(4), at(5)], -1), np.stack([at(6), at(7), at(6)], -1)]); im = Image.fromarray((im * 255 + .5).astype(np.uint8)); b = io.BytesIO(); im.save(b, 'WEBP', quality=90, method=6, exact=True); s = base64.b64encode(b.getvalue()).decode()
    here = os.path.dirname(os.path.abspath(__file__)); open(os.path.join(here, '../../src/smoke_puffs.js'), 'w').write("// Made by scripts/smoke/bake.py: four puffs of smoke, lit from six sides (see there)\nSmoke.puffs = 'data:image/webp;base64," + s + "';\n"); print(len(s), 'characters')
    if len(sys.argv) > 1: im.save(sys.argv[1])
    if len(sys.argv) > 2:  # a look at the puffs with the sun from some sides
        c = [at(k) for k in range(8)]; pics = []
        for l in ((.75, .35, .56), (-.3, .35, -.89), (.9, .35, -.25)):
            q = [v * v * 1.56 for v in c[:6]]; s = sum((l[i] ** 2) * (q[i * 2] if l[i] > 0 else q[i * 2 + 1]) for i in range(3)); amb = .22 * (q[2] * .6 + .25 * (q[4] + q[0] + q[1]) / 3 + .15 * q[3]); al = 1 - np.exp(-4.5 * c[6]); v = np.stack([s * 1.0 + amb * .85, s * .95 + amb, s * .88 + amb * 1.25], -1); v = v / (1 + v) * 1.5; bg = np.array([.10, .11, .12]); p = v * al[..., None] + bg * (1 - al[..., None]); pics.append(np.clip(p, 0, 1) ** (1 / 2.2))
        Image.fromarray((np.concatenate(pics, 1) * 255).astype(np.uint8)).resize((1536, 512), 3).save(sys.argv[2])
