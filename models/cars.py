"""Vehicle models for SoMa Drive. Pure numpy geometry, written straight to small .glb files.
Usage: python3 cars.py [name ...]      (all vehicles when no name is given)

Author frame: x right, f forward, h up (metres). Written out as x, y=h, z=-f, so vehicles face -z.
A body is two kinds of patch. The SIDE is drawn in side view (f,h) and pushed out to its width; the STRIP runs over
the car from front bumper to rear bumper in (u,b), u = metres along the centre line, b = sideways. Windows, lamps, gaps
and arches are polygons in those two drawings, cut in with a constrained triangulation, so every edge is crisp, and
normals come from the exact smooth surface, not from the triangles.
Vertex colour alpha: 1 = body paint the game may tint, 0 = fixed colour (glass, lamps, trim).
"""
import sys, os, json, struct, math
import numpy as np, shapely
from shapely.geometry import LineString, Polygon
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.ndimage import gaussian_filter1d
import bpy                              # brings in mathutils
from mathutils.geometry import delaunay_2d_cdt
from mathutils.bvhtree import BVHTree

OUT = os.environ.get('CARS_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cars'))

def lin(h, a=0):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.array([((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in c] + [a], float)
def dim(c, k): return np.array([c[0] * k, c[1] * k, c[2] * k, c[3]])
PAINT = np.array([1, 1, 1, 1.])
GLASS, GLASS2, GASKET = lin('#1b2126'), lin('#262d33'), lin('#101113')
BLACK, TRIM, GAP, TYRE = lin('#141517'), lin('#222427'), lin('#0c0c0d'), lin('#1f1f21')
SILVER, DARKRIM, DISC = lin('#d3d6d9'), lin('#33363a'), lin('#7d8084')
LAMP, DRL, BUCKET, LENS = lin('#dfe7ee'), lin('#ffffff'), lin('#20242a'), lin('#aab6c2')
RED, REDHI, REDLO, AMBER = lin('#b3141a'), lin('#ff3a30'), lin('#5c0a0e'), lin('#e8860f')
LINER = lin('#4a4c50')
PLATE, CHROME = lin('#ecece6'), lin('#b9bdc2')

# ---------------------------------------------------------------- mesh store
class Mesh:
    """Triangle soup by part name: corner positions, normals and colours."""
    def __init__(s): s.p = {}
    def add(s, part, P, N, C):
        P = np.asarray(P, float).reshape(-1, 3, 3)
        if not len(P): return
        C = np.asarray(C, float); C = np.broadcast_to(C[None, None, :] if C.ndim == 1 else C[:, None, :] if C.ndim == 2 else C, (len(P), 3, 4))
        s.p.setdefault(part, []).append((P, np.asarray(N, float).reshape(-1, 3, 3), C.copy()))
    def tris(s, part, P, C, smooth=40):
        """Add triangles; normals are averaged over faces that meet at less than `smooth` degrees."""
        P = np.asarray(P, float).reshape(-1, 3, 3)
        if not len(P): return
        fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-9
        C = np.asarray(C, float)
        if C.ndim > 1: C = C[ok]
        P, fn, ar = P[ok], fn[ok], ar[ok]; n = fn / ar[:, None]
        N = np.repeat(n[:, None], 3, 1)
        if smooth:
            _, idx = np.unique(np.round(P.reshape(-1, 3) * 2e4).astype(np.int64), axis=0, return_inverse=True); idx = idx.ravel()
            order = np.argsort(idx); cut = np.flatnonzero(np.diff(idx[order])) + 1; co = math.cos(math.radians(smooth)); N = N.reshape(-1, 3)
            for g in np.split(order, cut):
                if len(g) < 2: continue
                t = g // 3; m = (n[t] @ n[t].T) > co; a = m @ fn[t]; N[g] = a / np.maximum(np.linalg.norm(a, axis=1), 1e-12)[:, None]
        s.add(part, P, N, C)
    def quads(s, part, Q, C, smooth=40):
        Q = np.asarray(Q, float).reshape(-1, 4, 3); C = np.asarray(C, float)
        s.tris(part, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]), np.concatenate([C, C]) if C.ndim > 1 else C, smooth)
    def merge(s, o, fn=None, flip=False):
        """Add another mesh, moved by fn(points) -> points (rigid motion or mirror)."""
        for k, L in o.p.items():
            for P, N, C in L:
                if fn is not None:
                    z = fn(np.zeros((1, 3))); P2 = fn(P.reshape(-1, 3)).reshape(P.shape); N2 = (fn(N.reshape(-1, 3)) - z).reshape(N.shape)
                    if flip: P2, N2, C = P2[:, ::-1], N2[:, ::-1], C[:, ::-1]
                    P, N = P2, N2 / np.maximum(np.linalg.norm(N2, axis=-1, keepdims=True), 1e-9)
                s.p.setdefault(k, []).append((P, N, C))
    def count(s): return {k: sum(len(a[0]) for a in L) for k, L in s.p.items()}

def rot(axis, deg, c=(0, 0, 0)):
    a = math.radians(deg); co, si = math.cos(a), math.sin(a); i, j = {'x': (1, 2), 'f': (2, 0), 'h': (0, 1)}[axis]; c = np.array(c, float)
    def fn(P):
        P = np.asarray(P, float) - c; Q = P.copy(); Q[:, i] = co * P[:, i] - si * P[:, j]; Q[:, j] = si * P[:, i] + co * P[:, j]; return Q + c
    return fn
def shift(d): return lambda P: P + np.asarray(d, float)
MIRX = lambda P: P * np.array([-1, 1, 1.])

# ---------------------------------------------------------------- simple solids
def cbox(m, part, c, s, col, b=.01, xf=None, smooth=50):
    """Box with chamfered edges, shaded round."""
    c, s = np.array(c, float), np.array(s, float) / 2; b = min(b, *(s * .95)); T = []
    def corner(sg): return [c + np.array([sg[k] * (s[k] - (0 if k == ax else b)) for k in range(3)]) for ax in range(3)]
    K = {(i, j, k): corner((i, j, k)) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)}
    def quad(a, b_, c_, d, out):
        Q = [a, b_, c_, d]; n = np.cross(b_ - a, c_ - a)
        if n @ out < 0: Q = Q[::-1]
        T.extend([Q[0], Q[1], Q[2], Q[0], Q[2], Q[3]])
    for ax in range(3):
        o1, o2 = [(1, 2), (0, 2), (0, 1)][ax]
        for sg in (-1, 1):
            q = []
            for a, d in ((-1, -1), (1, -1), (1, 1), (-1, 1)): k = [0, 0, 0]; k[ax] = sg; k[o1] = a; k[o2] = d; q.append(K[tuple(k)][ax])
            o = np.zeros(3); o[ax] = sg; quad(*q, o)
        if b > 1e-6:
            for a in (-1, 1):
                for d in (-1, 1):
                    k0 = [0, 0, 0]; k0[o1] = a; k0[o2] = d; k1 = list(k0); k0[ax] = -1; k1[ax] = 1; o = np.zeros(3); o[o1] = a; o[o2] = d
                    quad(K[tuple(k0)][o1], K[tuple(k1)][o1], K[tuple(k1)][o2], K[tuple(k0)][o2], o)
    if b > 1e-6:
        for k, v in K.items():
            n = np.cross(v[1] - v[0], v[2] - v[0]); T.extend(v if n @ np.array(k) > 0 else v[::-1])
    P = np.array(T)
    if xf: P = xf(P)
    m.tris(part, P, col, smooth)
def blob(m, part, c, s, col, e=.6, nu=12, nv=7, xf=None, warp=None):
    """Rounded cushion shape (superellipsoid). e=1 is an ellipsoid, small e is boxy. warp bends the unit shape."""
    p = lambda v, k: np.sign(v) * np.abs(v) ** k
    U = np.linspace(0, 2 * np.pi, nu + 1); V = np.linspace(-np.pi / 2, np.pi / 2, nv + 1)
    X = np.array([[[p(np.cos(v), e) * p(np.cos(u), e), p(np.cos(v), e) * p(np.sin(u), e), p(np.sin(v), e)] for u in U] for v in V])
    if warp: X = warp(X.reshape(-1, 3)).reshape(X.shape)
    X = X * np.array(s) / 2 + np.array(c)
    Q = np.array([[X[j, i], X[j, i + 1], X[j + 1, i + 1], X[j + 1, i]] for j in range(nv) for i in range(nu)])
    if xf: Q = xf(Q.reshape(-1, 3)).reshape(-1, 4, 3)
    m.quads(part, Q, col, 75)
def lathe(m, part, prof, n, cols, xf=None, smooth=35):
    """Spin a profile of (x, radius) about the x axis. Going along +x at the top gives an outward face."""
    a = np.linspace(0, 2 * np.pi, n + 1); Q, C = [], []
    for k, ((x0, r0), (x1, r1)) in enumerate(zip(prof, prof[1:])):
        for i in range(n):
            f = lambda x, r, t: (x, r * math.sin(t), r * math.cos(t)); Q.append([f(x0, r0, a[i]), f(x1, r1, a[i]), f(x1, r1, a[i + 1]), f(x0, r0, a[i + 1])]); C.append(cols[k] if isinstance(cols, list) else cols)
    Q = np.array(Q)
    if xf: Q = xf(Q.reshape(-1, 3)).reshape(-1, 4, 3)
    m.quads(part, Q, np.array(C), smooth)
def tube(m, part, pts, r, col, n=6, caps=True, smooth=60, ell=1.0):
    """Round bar along points; r is one radius or one per point."""
    P = np.array(pts, float); R = np.broadcast_to(np.asarray(r, float), (len(P),)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    ref = np.array([1., 0, 0]) if abs(T[0][0]) < .9 else np.array([0, 0, 1.]); rings = []
    for p, t, q in zip(P, T, R):
        a = np.cross(t, ref); a /= np.linalg.norm(a); b = np.cross(t, a); th = np.linspace(0, 2 * np.pi, n, endpoint=False); rings.append(p + q * (np.cos(th)[:, None] * a * ell + np.sin(th)[:, None] * b))
    Q = [[A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]] for A, B in zip(rings, rings[1:]) for i in range(n)]; m.quads(part, Q, col, smooth)
    if caps:
        A, B = rings[0], rings[-1]; m.tris(part, [[A[0], A[i + 1], A[i]] for i in range(1, n - 1)] + [[B[0], B[i], B[i + 1]] for i in range(1, n - 1)], col, 0)
def torus(m, part, c, R, r, col, n=20, k=6, xf=None):
    A = np.linspace(0, 2 * np.pi, n + 1); B = np.linspace(0, 2 * np.pi, k + 1); X = lambda a, b: np.array([(R + r * math.cos(b)) * math.sin(a), r * math.sin(b), (R + r * math.cos(b)) * math.cos(a)]) + np.array(c)
    Q = np.array([[X(A[i], B[j]), X(A[i + 1], B[j]), X(A[i + 1], B[j + 1]), X(A[i], B[j + 1])] for i in range(n) for j in range(k)])[:, ::-1]
    if xf: Q = xf(Q.reshape(-1, 3)).reshape(-1, 4, 3)
    m.quads(part, Q, col, 80)
def extrude(m, part, poly, x0, x1, col, smooth=30, xf=None, caps=True):
    """Push a closed (f,h) outline along x."""
    P = np.array(poly, float)
    if Polygon(P).exterior.is_ccw is False: P = P[::-1]
    a = np.concatenate([np.full((len(P), 1), x0), P], 1); b = np.concatenate([np.full((len(P), 1), x1), P], 1); k = len(P)
    T = []
    for i in range(k): j = (i + 1) % k; T += [[a[i], a[j], b[j]], [a[i], b[j], b[i]]]
    T = [t[::-1] for t in T]
    if caps:
        v, _, F, *_ = delaunay_2d_cdt([tuple(p) for p in P], [], [tuple(range(k))], 1, 1e-6); v = np.array([tuple(q) for q in v])
        for f in F:
            q = v[list(f)]; ar = np.cross(q[1] - q[0], q[2] - q[0]) if False else (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); q = q if ar > 0 else q[::-1]
            T.append([(x1, *z) for z in q]); T.append([(x0, *z) for z in q[::-1]])
    T = np.array(T, float)
    if xf: T = xf(T.reshape(-1, 3)).reshape(-1, 3, 3)
    m.tris(part, T, col, smooth)

# ---------------------------------------------------------------- 2D drawing helpers
def dens(P, d, closed=True):
    P = [np.array(p, float) for p in P]; out = []
    for a, b in zip(P, P[1:] + (P[:1] if closed else [])):
        k = max(1, int(math.ceil(np.linalg.norm(b - a) / d - 1e-6))); out += [a + (b - a) * i / k for i in range(k)]
    if not closed: out.append(P[-1])
    return np.array(out)
def rnd(P, r, n=3):
    """Round the corners of a polygon. r is one radius or one per corner."""
    P = [np.array(p, float) for p in P]; k = len(P); r = [r] * k if np.isscalar(r) else r; out = []
    for i in range(k):
        a, p, b = P[i - 1], P[i], P[(i + 1) % k]; la, lb = np.linalg.norm(a - p), np.linalg.norm(b - p); c = min(r[i], la * .48, lb * .48)
        if c < 1e-4 or n < 1: out.append(p); continue
        s, e = p + (a - p) / la * c, p + (b - p) / lb * c
        out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e for t in np.linspace(0, 1, n + 1)]
    return np.array(out)
def spl(P, n=8):
    """Smooth open curve through points."""
    P = np.array(P, float); t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); return CubicSpline(t, P)(np.linspace(0, t[-1], n))
def inset(P, d):
    g = Polygon(P).buffer(-d, join_style='mitre'); g = max(g.geoms, key=lambda q: q.area) if g.geom_type == 'MultiPolygon' else g; return np.array(g.exterior.coords)[:-1]
def line(P, w):
    g = LineString(np.array(P)).buffer(w / 2, cap_style='flat', join_style='mitre', mitre_limit=2); return np.array(g.exterior.coords)[:-1]
def circle(c, r, n): a = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)

class Reg:
    def __init__(s, poly, part, col, depth=0., wall=None, dirn=None): s.poly, s.part, s.col, s.depth, s.wall, s.dirn = np.array(poly, float), part, col, depth, wall, dirn; s.g = Polygon(s.poly).buffer(0)

def patch(m, fn, regs, lines=(), pts=(), seg=.15, bseg=.022, keep_=None):
    """Triangulate the drawing in regs[0], paint later regions over earlier ones, lift it with fn(points)->xyz."""
    V, E = [], []
    def loop(P, closed):
        n0 = len(V); V.extend(P); k = len(P); E.extend([(n0 + i, n0 + (i + 1) % k) for i in range(k if closed else k - 1)])
    loop(regs[0].poly, True)
    for r in regs[1:]: loop(dens(r.poly, seg), True)
    for l in lines:
        if len(l) > 1: loop(dens(l, seg, False), False)
    pts = np.array(pts, float).reshape(-1, 2)
    if len(pts):
        A = np.array(V); e = np.array(E); a, b = A[e[:, 0]], A[e[:, 1]]; d = b - a; L = np.maximum((d ** 2).sum(1), 1e-12); keep = np.ones(len(pts), bool)
        for i, p in enumerate(pts): t = np.clip(((p - a) * d).sum(1) / L, 0, 1); keep[i] = np.hypot(*(a + d * t[:, None] - p).T).min() > bseg
        V.extend(pts[keep])
    v, _, F, *_ = delaunay_2d_cdt([tuple(p) for p in V], E, [], 0, 2e-5); v = np.array([tuple(p) for p in v]); F = np.array(F)
    c = v[F].mean(1); own = np.full(len(F), -1)
    for i, r in enumerate(regs): own[shapely.contains_xy(r.g, c[:, 0], c[:, 1]) & ((own >= 0) | (i == 0))] = i
    F, own = F[own >= 0], own[own >= 0]
    t = v[F]; ar = (t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0]); F[ar < 0] = F[ar < 0][:, ::-1]; ok = np.abs(ar) > 2e-7; F, own = F[ok], own[ok]
    t = v[F]; c = t.mean(1, keepdims=True); d = c - t; L = np.linalg.norm(d, axis=2, keepdims=True); q = (t + d / np.maximum(L, 1e-9) * np.minimum(.004, L * .35)).reshape(-1, 2); e = .0018
    N = np.cross(fn(q + [e, 0]) - fn(q - [e, 0]), fn(q + [0, e]) - fn(q - [0, e])); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; N = N.reshape(-1, 3, 3)
    P0 = fn(v)[F]; dep = np.array([r.depth for r in regs])[own]; P = P0.copy()
    for i in np.flatnonzero(dep):
        r = regs[own[i]]; P[i] = P0[i] + dep[i] * (np.array(r.dirn, float) if r.dirn is not None else -N[i])
    if dep.any():
        em = {(f[k], f[(k + 1) % 3]): (i, k) for i, f in enumerate(F) for k in range(3)}; W = {}
        for (a, b), (i, k) in em.items():
            j = em.get((b, a)); dj = dep[j[0]] if j else 0
            if dep[i] - dj < 1e-6 or regs[own[i]].part is None or (j and regs[own[j[0]]].part is None): continue
            k2 = (k + 1) % 3; A, B = P0[i, k], P0[i, k2]
            if j and dj: A, B = P[j[0], (j[1] + 1) % 3], P[j[0], j[1]]
            r = regs[own[i]] if abs(dep[i]) >= abs(dj) else regs[own[j[0]]]; W.setdefault(id(r), (r, []))[1].append([A, B, P[i, k2], P[i, k]])
        for r, Q in W.values(): m.quads(r.part, Q, r.wall if r.wall is not None else r.col, 35)
    for i, r in enumerate(regs):
        s = own == i
        if r.part is None or not s.any(): continue
        if keep_ is None: m.add(r.part, P[s], N[s], r.col); continue
        k = keep_(P[s].mean(1)); m.add('matte', (P[s][k] - N[s][k] * .016)[:, ::-1], -N[s][k][:, ::-1], LINER)      # inside trim: the same surface, set in and turned round

# ---------------------------------------------------------------- body
class Body:
    """prof: knots (name, D(f,h), E(f,h), cut, rho, crown, bulge to next). D = centre line, E = line where the strip meets the side."""
    def __init__(s, prof, W, rock, belt, sec, axles, r, lod=1, ledge=.03, tum=.32, curv=.06, flare=.012, arch=.05, bump=None, soft=.02, tol=None, wbump=None, ends=None, coarse=1, res=None):
        s.res = res or {}; T = s.T = lambda k, d: s.res.get(k, d[lod])      # res: overrides for the resolution tables below, by name
        s.m = Mesh(); s.co = coarse; s.lod, s.r, s.R, s.axles, s.ledge, s.tum, s.curv, s.fl, s.bump, s.wb = lod, r, r + arch, axles, ledge, tum, curv, flare, bump, wbump
        def pc(P, g=.10):    # soft curve: monotone through the points, then smoothed so highlights flow
            P = np.array(sorted(P), float); f = PchipInterpolator(*P.T); x = np.linspace(P[0, 0] - .6, P[-1, 0] + .6, 1200); y = f(np.clip(x, P[0, 0], P[-1, 0])); y = np.where(x < P[0, 0], P[0, 1] + f.derivative()(P[0, 0]) * (x - P[0, 0]), np.where(x > P[-1, 0], P[-1, 1] + f.derivative()(P[-1, 0]) * (x - P[-1, 0]), y))
            return CubicSpline(x[::8], gaussian_filter1d(y, g / (x[1] - x[0]))[::8])
        s.Wf, s.rock, s.belt = pc(W), pc(rock), pc(belt); K = [[]]                   # section knots (q, inset); a third item marks a crease
        for k in sec: K[-1].append(k[:2]); (K.append([k[:2]]) if len(k) > 2 else None)
        s.seci = [(PchipInterpolator(*np.array(k, float).T), k[0][0], k[-1][0]) for k in K if len(k) > 1]; s.secq = [k[0] for k in sec]; s.endf = PchipInterpolator(*np.array(ends, float).T) if ends else None; s.crease = [k[0] for k in sec if len(k) > 2]
        s.Wr = float(s.Wf(0)); s.nr = T('nr', {0: 0, 1: 2, 2: 5}); s.z0 = min(k[1][1] for k in prof); s.profile(prof)
        s.st = s.stations(tol or T('tol', {0: .028, 1: .004, 2: .0014}), T('mx', {0: 1.6, 1: .5 * coarse, 2: .20})); s.sregs, s.pregs, s.plines = [], [], []
    def width(s, f, h):
        zr, zb = s.rock(f), s.belt(f); q = np.clip((h - zr) / (zb - zr), 0, 1); i = np.zeros_like(q)
        for fn, a, b in s.seci: k = (q >= a) & (q <= b); i[k] = fn(q[k])
        if s.endf:                          # bumpers: no sill crease ahead of and behind the wheels
            a, b = max(s.axles), min(s.axles); k = np.clip((np.abs(f - (a + b) / 2) - (a - b) / 2 + .12) / .24, 0, 1); k = k * k * (3 - 2 * k); i = i * (1 - k) + s.endf(q) * k
        t = np.maximum(h - zb, 0); k = np.clip(t / .035, 0, 1); x = s.Wf(f) - i - s.ledge * k * k * (3 - 2 * k) - s.tum * t - s.curv * t * t
        for a in s.axles:
            d = np.hypot(f - a, h - s.r - .012); x = x + s.fl * np.exp(-(np.maximum(d - s.R - .03, 0) / .085) ** 2) * np.clip((zb - h) / .16, 0, 1) ** 2 * (3 - 2 * np.clip((zb - h) / .16, 0, 1))
        return x + (s.wb(f, h, q) if s.wb else 0)
    def profile(s, prof):
        s.names = [k[0] for k in prof]; D, E = np.array([k[1] for k in prof], float), np.array([k[2] for k in prof], float); cut, rho, cr, bul = (np.array([k[i] for k in prof], float) for i in (3, 4, 5, 6))
        n = 900; dd, ee, tt = [], [], []
        for i in range(len(D) - 1):
            t = np.linspace(0, 1, n, endpoint=i == len(D) - 2)[:, None]
            for A, B, o in ((D[i], D[i + 1], dd), (E[i], E[i + 1], ee)): d = B - A; nn = np.array([d[1], -d[0]]) / max(np.linalg.norm(d), 1e-9); o.append(A + d * t + nn * bul[i] * 4 * t * (1 - t))   # bulge > 0 swells outward
            tt.append(i + t[:, 0])
        d, e, t = np.concatenate(dd), np.concatenate(ee), np.concatenate(tt); u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))]); uk = np.interp(range(len(D)), t, u)
        U = np.linspace(0, u[-1], 9000); F = np.concatenate([np.stack([np.interp(U, u, c) for c in d.T], 1), np.stack([np.interp(U, u, c) for c in e.T], 1)], 1)
        c = np.max(np.maximum(cut[None] - .75 * np.abs(U[:, None] - uk[None]), 0), 1); c = np.minimum(np.maximum(c, .012), np.minimum(U, U[-1] - U))
        for _ in range(3):   # variable-width moving average, three passes: rounds the corners with continuous curvature
            I = np.concatenate([np.zeros((1, 4)), np.cumsum((F[1:] + F[:-1]) / 2 * np.diff(U)[:, None], 0)]); G = lambda x: np.stack([np.interp(x, U, I[:, j]) for j in range(4)], 1)
            F = np.where(c[:, None] > 1e-3, (G(U + c) - G(U - c)) / (2 * np.maximum(c, 1e-9)[:, None]), F)
        s.U, s.F, s.uk = U, F, dict(zip(s.names, uk)); s.rho = PchipInterpolator(uk, rho); s.cr = PchipInterpolator(uk, cr)
        # end angle of the rounded edge, so that the strip meets the side without a crease
        dv = F[:, 2:] - F[:, :2]; C = np.maximum(np.linalg.norm(dv, axis=1), 1e-6); dn = dv / C[:, None]; w0 = s.width(F[:, 2], F[:, 3]); h = .012; w1 = s.width(F[:, 2] + dn[:, 0] * h, F[:, 3] + dn[:, 1] * h); lam = np.maximum((w1 - w0) / h, 1e-4)
        k = s.cr(U); lam = 1 / np.maximum(1 / lam - 2 * k * C / w0, .02); mm = np.clip(gaussian_filter1d(lam * (1 - k) * C / (np.clip(s.rho(U), .01, .95) * w0), 60), 0, .40); s.th = np.arccos(mm / (1 - mm))
    def tab(s, u): u = np.clip(u, 0, s.U[-1]); return np.stack([np.interp(u, s.U, s.F[:, j]) for j in range(4)], -1)
    def E(s, u): return s.tab(np.array([u]))[0, 2:]
    def D(s, u): return s.tab(np.array([u]))[0, :2]
    def u(s, a, t=0., b=None):
        """u of a knot, moved t metres, or the fraction t toward knot b"""
        return s.uk[a] + (t if b is None else t * (s.uk[b] - s.uk[a]))
    def uh(s, h, a, b, col=3):
        """u where the edge line is at height h, between knots a and b"""
        k = (s.U >= s.uk[a]) & (s.U <= s.uk[b]); return s.U[k][np.argmin(np.abs(s.F[k, col] - h))]
    def stations(s, tol, mx):
        X = np.concatenate([s.F, s.width(s.F[:, 2], s.F[:, 3])[:, None]], 1); st = [0, len(s.U) - 1]; keep = set(st); st = [tuple(st)]
        while st:
            a, b = st.pop()
            if b - a < 6: continue
            t = np.linspace(0, 1, b - a + 1)[:, None]; d = np.linalg.norm(X[a:b + 1] - X[a] - (X[b] - X[a]) * t, axis=1); i = int(np.argmax(d)); L = np.linalg.norm(X[b, :2] - X[a, :2])
            if d[i] > tol or L > mx: j = min(max(a + (i if d[i] > tol else (b - a) // 2), a + 3), b - 3); keep.add(j); st += [(a, j), (j, b)]
        return s.U[sorted(keep)]
    def strip(s, p):
        u, v = p[:, 0], p[:, 1] / s.Wr; T = s.tab(u); a = np.minimum(np.abs(v), 1); rho = np.clip(s.rho(u), .01, .95); k = s.cr(u); th = np.interp(u, s.U, s.th); t = np.clip((a - 1 + rho) / rho, 0, 1) * th
        x = np.where(a > 1 - rho, (1 - rho) + rho * np.sin(t) / np.sin(th), a); g = k * x * x + (1 - k) * (1 - np.cos(t)) / (1 - np.cos(th)); w = s.width(T[:, 2], T[:, 3]); q = T[:, :2] + (T[:, 2:] - T[:, :2]) * g[:, None]
        if s.bump: q = q + s.bump(s, u, v)
        return np.stack([np.sign(v) * x * w, q[:, 0], q[:, 1]], 1)
    def side(s, p): return np.stack([s.width(p[:, 0], p[:, 1]), p[:, 0], p[:, 1]], 1)
    # region adders. lo=True keeps the region in the low-detail model. where: 0 both sides, 1 right, -1 left
    def S(s, poly, part, col, r=0., lo=False, where=0, **k):
        if s.lod or lo: s.sregs.append((where, Reg(rnd(poly, r, s.nr), part, col, **k)))
    def Sgap(s, P, w=.008, col=GAP, part='matte', where=0):
        if s.lod: s.sregs.append((where, Reg(line(P, w), part, col)))
    def P(s, poly, part, col, r=0., lo=False, mir=False, **k):
        if not (s.lod or lo): return
        q = rnd([(a, b * s.Wr) for a, b in poly], r, s.nr); s.pregs.append(Reg(q, part, col, **k))
        if mir: s.pregs.append(Reg(q * [1, -1], part, col, **k))
    def Pgap(s, P, w=.008, col=GAP, part='matte', mir=False):
        if not s.lod: return
        q = line([(a, b * s.Wr) for a, b in P], w); s.pregs.append(Reg(q, part, col))
        if mir: s.pregs.append(Reg(q * [1, -1], part, col))
    def build(s, base='gloss', col=PAINT, xin=None, liner=None, vcols=(.30, .62)):
        m, lod, T = s.m, s.lod, s.T; xin = xin or s.Wr - .36; Ept = s.tab(s.st)[:, 2:]; ff, fr = Ept[0, 0], Ept[-1, 0]; s._g = Polygon(np.concatenate([Ept, [[fr, s.z0 - .2], [ff, s.z0 - .2]]])).buffer(-.012)
        ins = lambda A: np.array([p for p in A if s._g.contains(shapely.Point(*p)) and p[1] > s.rock(p[0]) + .004]).reshape(-1, 2)
        nb = max(2, int((ff - fr) / T('nb', {0: 1.2, 1: .4, 2: .16}))); rf = np.linspace(fr, ff, nb + 1)[1:-1]; dom = np.concatenate([Ept, np.stack([rf, s.rock(rf)], 1)])
        nA = getattr(s, 'na', None) or T('nA', {0: 10, 1: 28, 2: 60}); ha = s.r + .012; arches = [circle((a, ha), s.R, nA) for a in s.axles]; sg = T('sg', {0: .9, 1: .27 * s.co, 2: .12})
        qs = s.res['qs'] if 'qs' in s.res else [q for q in s.secq if 0 < q <= 1] if lod else [s.secq[-1]]
        if lod == 2 and 'qs' not in s.res: qs = sorted(set(qs) | {round((a + b) / 2, 3) for a, b in zip(s.secq, s.secq[1:]) if b - a > .1} | {c + d for c in s.crease for d in (-.035, .035)})
        x = np.linspace(fr + .02, ff - .02, max(3, int((ff - fr) / sg))); lines = [ins(np.stack([x, s.rock(x) + q * (s.belt(x) - s.rock(x))], 1)) for q in qs]
        if lod: lines += [ins(np.stack([x, s.belt(x) + d], 1)) for d in s.res.get('bl', (.018, .036) if lod == 2 else (.036,))]
        if lod: lines += [ins(circle((a, ha), s.R + d, nA)) for a in s.axles for d in s.res.get('al', (.015, .05, .09, .14) if lod == 2 else (.05, .12))]
        pts = ins([(x_, h) for x_ in np.arange(fr, ff, sg) for h in np.arange(s.z0, Ept[:, 1].max(), T('dh', {0: .6, 1: .2, 2: .085})) if not lod or h > s.belt(x_) + .06])     # below the belt the section lines carry the grid
        for sd in (1, -1):
            regs = [Reg(dom, base, col)] + [r for w, r in s.sregs if w in (0, sd)] + [Reg(a, None, None) for a in arches]; k = Mesh()
            patch(k, s.side, regs, lines, pts, seg=sg, bseg=T('bs', (.12, .045, .018)))
            for a in s.axles:    # arch lip and tunnel
                an = np.linspace(-.35, math.pi + .35, T('nT', {0: 6, 1: 14, 2: 34})); q = np.stack([a + s.R * np.cos(an), ha + s.R * np.sin(an)], 1); q[:, 1] = np.maximum(q[:, 1], s.rock(q[:, 0])); x = s.width(q[:, 0], q[:, 1]); xc = xin if lod else xin + .08
                if 1:
                    k.quads('matte', [[(x[i], *q[i]), (x[i + 1], *q[i + 1]), (xc, *q[i + 1]), (xc, *q[i])] for i in range(len(q) - 1)], BLACK, 60)
                k.tris('matte' if lod else base, [[(xc, a, ha), (xc, *q[i]), (xc, *q[i + 1])] for i in range(len(q) - 1)], dim(BLACK, .7), 0)
            if lod:              # floor
                x = np.linspace(fr, ff, 14); x = np.array(sorted([v for v in x if all(abs(v - a) > s.R for a in s.axles)] + [a + e * s.R for a in s.axles for e in (-1, 1)])); h = s.rock(x); w = s.width(x, h)
                k.quads('matte', [[(w[i], x[i], h[i]), (.0, x[i], h[i]), (.0, x[i + 1], h[i + 1]), (w[i + 1], x[i + 1], h[i + 1])][::-1] for i in range(len(x) - 1) if not any(abs((x[i] + x[i + 1]) / 2 - a) < s.R for a in s.axles)], BLACK, 0)
            m.merge(k, None if sd == 1 else MIRX, sd == -1)
        Wr = s.Wr; cols = sorted({v for c in (vcols if lod else (.55,)) for v in (c, -c)} | ({0.} if lod else set())); st = s.st
        bd = np.concatenate([np.stack([st, np.full(len(st), Wr)], 1), [[st[-1], c * Wr] for c in sorted(cols, reverse=True)], np.stack([st[::-1], np.full(len(st), -Wr)], 1), [[0, c * Wr] for c in cols]])
        rl = [np.stack([st, g * Wr * (1 - np.clip(s.rho(st), .01, .95) * (1 - t))], 1)[1:-1] for g in (1, -1) for t in T('rl', {0: (.35,), 1: (0, .5), 2: (0, .25, .5, .75)})]
        patch(m, s.strip, [Reg(bd, base, col)] + s.pregs, rl + s.plines, [(a, c * Wr) for a, g in zip(st[1:-1], np.minimum(np.diff(st)[1:], np.diff(st)[:-1])) for c in (cols if g > .05 or not lod else np.linspace(-.9, .9, T('nc', (13, 13, 25))))], seg=T('sg', {0: .9, 1: .27 * min(s.co, 2), 2: .12}), bseg=T('bp', (.12, .03, .012)))
        if liner:
            cs = s.stations(.008, .5)[1:-1]; no = lambda R: [Reg(q.poly, None, q.col) for q in R if q.part == 'glass']; cd = s.tab(s.stations(.008, .5))[:, 2:]; cd = np.concatenate([cd, np.stack([np.linspace(fr, ff, 8)[1:-1], s.rock(np.linspace(fr, ff, 8)[1:-1])], 1)]); k = Mesh()
            patch(k, s.side, [Reg(cd, 'gloss', col)] + no([r for w, r in s.sregs]), [], ins([(x, h) for x in np.arange(fr, ff, .35) for h in np.arange(.5, 1.4, .15)]), seg=.3, bseg=.06, keep_=liner); both(m, k)
            c2 = s.stations(.008, .5); cb = np.concatenate([np.stack([c2, np.full(len(c2), Wr)], 1), np.stack([c2[::-1], np.full(len(c2), -Wr)], 1)]); patch(m, s.strip, [Reg(cb, 'gloss', col)] + no(s.pregs), [], [(a, c * Wr) for a in cs for c in (-.6, 0, .6)], seg=.35, bseg=.06, keep_=liner)
        if lod:
            for u0, g in ((0, 1), (s.U[-1], -1)):   # close under the bumpers
                q = s.strip(np.stack([np.full(9, u0), np.linspace(-Wr, Wr, 9)], 1)); f2 = ff - .2 if g == 1 else fr + .2
                Q = [[q[i], q[i + 1], (q[i + 1][0], f2, q[i + 1][2]), (q[i][0], f2, q[i][2])] for i in range(8)]; m.quads('matte', [z[::-1] for z in Q] if g == 1 else Q, BLACK, 0)
        return m
    def at(s, f, h): return float(s.width(np.array([f]), np.array([h]))[0])
    def on(s, u, v, off=0.):
        """Point on the strip, lifted off metres along the normal"""
        p = np.array([[u, v * s.Wr]]); e = .003; X = s.strip(p)[0]; n = np.cross(s.strip(p + [[e, 0]])[0] - s.strip(p - [[e, 0]])[0], s.strip(p + [[0, e]])[0] - s.strip(p - [[0, e]])[0]); return X + n / np.linalg.norm(n) * off

# ---------------------------------------------------------------- output
def soup(m, part): L = m.p[part]; return [np.concatenate([a[i] for a in L]) for i in range(3)]
def bake(m, amount=.75, reach=.55, rays=40, skip=('glass', 'lamps', 'brake', 'needle0', 'needle1', 'needle2'), wheels=True, seed=3):
    """Ambient occlusion into vertex colours: how much of the sky half-space each corner sees within reach, ground included."""
    parts = [p for p in m.p if p not in ('glass',)]; S = {p: soup(m, p) for p in m.p}; T = np.concatenate([S[p][0] for p in parts if wheels or p != 'wheels'])
    V = T.reshape(-1, 3); g = 6.; V2 = np.concatenate([V, [[-g, -g, 0], [g, -g, 0], [g, g, 0], [-g, g, 0]]]); k = len(V); F = [(i, i + 1, i + 2) for i in range(0, k, 3)] + [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    tree = BVHTree.FromPolygons([tuple(v) for v in V2], F); rg = np.random.default_rng(seed); d = rg.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    for p in m.p:
        P, N, C = S[p]
        if p not in skip:
            key = np.concatenate([np.round(P.reshape(-1, 3) * 1000), np.round(N.reshape(-1, 3) * 3)], 1); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); X, Y = P.reshape(-1, 3)[fi], N.reshape(-1, 3)[fi]; o = np.zeros(len(X))
            for i, (x, n) in enumerate(zip(X, Y)):
                w = n + d; w /= np.maximum(np.linalg.norm(w, axis=1), 1e-6)[:, None]; q = tuple(x + n * .006); hit = 0
                for z in w:
                    h = tree.ray_cast(q, tuple(z), reach)
                    if h[0] is not None: hit += 1 - (h[3] / reach) ** 1.5 * .8
                o[i] = hit / rays
            C = C.copy(); C[..., :3] *= (1 - amount * o[inv.ravel()]).reshape(-1, 3, 1)
        m.p[p] = [(P, N, C)]
def write(m, path, order=('gloss', 'matte', 'wheels', 'glass', 'lamps', 'brake', 'caliper', 'steer', 'arm0', 'arm1', 'needle0', 'needle1', 'needle2'), fine=('wheels',)):
    """Weld corners and write a compact binary glTF: float positions, byte normals, byte linear colours."""
    J = dict(asset=dict(version='2.0', generator='SoMa Drive cars.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[]); B = bytearray(); st = {}
    def acc(a, ct, ty, target, stride=None, **k):
        while len(B) % 4: B.append(0)
        v = dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=target)
        if stride: v['byteStride'] = stride
        B.extend(a.tobytes()); J['bufferViews'].append(v); J['accessors'].append(dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=a.size if ty == 'SCALAR' else len(a), type=ty, **k)); return len(J['accessors']) - 1
    for part in [p for p in order if p in m.p]:
        P, N, C = soup(m, part); ok = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) > 2e-8; P, N, C = P[ok], N[ok], C[ok]
        g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1).reshape(-1, 3); p, n, c = g(P), g(N), np.round(np.clip(C, 0, 1).reshape(-1, 4) * 255).astype(np.int32)
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); n[np.linalg.norm(n, axis=1) < .5] = (0, 1, 0)
        _, inv = np.unique(np.round(p * 5000).astype(np.int32), axis=0, return_inverse=True); order_c = np.argsort(inv.ravel(), kind='stable'); vid = np.zeros(len(p), int); PP, NN, CC = [], [], []
        for q in np.split(order_c, np.flatnonzero(np.diff(inv.ravel()[order_c])) + 1):      # corners at one point whose normals lie within 11 degrees and whose colours match share a vertex
            left = q
            while len(left):
                k0 = c[left[0]]; s = (n[left] @ n[left[0]] > .982) & (np.abs(c[left] - k0).max(1) <= max(.14 * k0[:3].max(), 2.01)); a = left[s]; v = n[a].sum(0); vid[a] = len(PP); PP.append(p[a[0]]); NN.append(v / max(np.linalg.norm(v), 1e-9)); CC.append(c[a].mean(0)); left = left[~s]
        I = vid.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1); p, nn, c = np.array(PP, '<f4'), np.array(NN, '<f4'), np.round(np.array(CC)).astype('u1')
        if part in fine: na = acc(nn, 5126, 'VEC3', 34962)
        else: nb = np.zeros((len(nn), 4), 'i1'); nb[:, :3] = np.round(nn * 127); na = acc(nb, 5120, 'VEC3', 34962, 4, normalized=True)
        pa = acc(p, 5126, 'VEC3', 34962, min=[float(x) for x in p.min(0)], max=[float(x) for x in p.max(0)]); ca = acc(c, 5121, 'VEC4', 34962, normalized=True); big = len(p) > 65535; ia = acc(I.astype('<u4' if big else '<u2'), 5125 if big else 5123, 'SCALAR', 34963)
        i = len(J['nodes']); J['materials'].append(dict(name=part, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=dict(gloss=.18, glass=.05, lamps=.2, brake=.2).get(part, .72)))); J['meshes'].append(dict(name=part, primitives=[dict(attributes=dict(POSITION=pa, NORMAL=na, COLOR_0=ca), indices=ia, material=i)])); J['nodes'].append(dict(mesh=i, name=part)); J['scenes'][0]['nodes'].append(i); st[part] = (len(I) // 3, len(p))
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(j) + len(B), len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + B)
    print(os.path.basename(path), 'tris', sum(a for a, _ in st.values()), {k: v for k, v in st.items()}, os.path.getsize(path) // 1024, 'KB', flush=True)
def one_part(m, name='gloss'):
    """All parts joined under one node, for the far versions."""
    o = Mesh()
    for k, L in m.p.items(): o.p.setdefault(name, []).extend(L)
    return o

# ---------------------------------------------------------------- wheels
def wheel(r, w, q=1, style=0, rim=SILVER, part='matte', k=.665):
    """One wheel, outside facing +x, hub at the origin. q 0 low, 1 traffic, 2 player."""
    m = Mesh(); n = {0: 9, 1: 18, 2: 32}[q]; hw = w / 2; lip = r * (k + .02)
    if q == 0:
        lathe(m, part, [(-hw, r * .7), (-hw, r), (hw, r), (hw, r * .66)], n, TYRE, smooth=30); lathe(m, part, [(hw - .004, r * .67), (hw - .03, r * .56), (hw - .02, 0)], n, [dim(rim, .75), dim(rim, .30)], smooth=80); return m
    if q == 2:
        prof = [(-hw + .012, r * k), (-hw, r * .82), (-hw + .008, r * .93), (-hw + .036, r * .995), (-.050, r), (-.040, r), (-.005, r), (.005, r), (.040, r), (.050, r), (hw - .036, r * .995), (hw - .018, r * .968), (hw - .004, r * .90), (hw, r * .82), (hw - .006, r * .745), (hw - .011, lip)]
        cols = [TYRE] * 15; cols[4] = cols[6] = cols[8] = dim(TYRE, .35); cols[13] = dim(TYRE, 1.25)
    else: prof = [(-hw, r * .70), (-hw + .012, r * .955), (-hw + .035, r), (hw - .035, r), (hw - .012, r * .955), (hw, r * .82), (hw - .011, lip)]; cols = TYRE
    lathe(m, part, prof, n, cols, smooth=42)
    lathe(m, part, [(hw - .011, lip), (hw - .003, r * k), (hw - .006, r * (k - .018)), (hw - .014, r * (k - .035))], n, [rim, rim, dim(rim, .7)], smooth=40)
    lathe(m, part, [(hw - .014, r * (k - .035)), (hw - .05, r * (k - .055)), (-hw + .02, r * (k - .05))], n, dim(DARKRIM, .6), smooth=60)
    lathe(m, part, [(-hw + .03, r * (k - .05)), (-hw + .03, 0)], max(8, n // 2), dim(BLACK, .6), smooth=0); lathe(m, part, [(-hw + .02, 0), (-hw + .012, r * .8)], max(8, n // 2), BLACK, smooth=0)
    if style == 3:   # truck or bus wheel: dished steel centre with hub
        lathe(m, part, [(hw - .02, r * (k - .03)), (hw - .10, r * .40), (hw - .10, r * .24), (hw - .02, r * .20), (hw - .015, 0)], n, [rim, dim(rim, .8), DARKRIM, rim], smooth=30)
        if q: [cbox(m, part, (hw - .085, r * .32 * math.sin(a), r * .32 * math.cos(a)), (.03, .03, .03), dim(rim, .6), 0) for a in np.arange(8) * math.pi / 4]
        return m
    if q == 2:       # vented brake disc, hat and caliper
        lathe(m, part, [(-.045, r * .52), (-.028, r * .52), (-.028, r * .30), (-.012, r * .285), (-.012, 0)], 28, [dim(DISC, .5), DISC, dim(DISC, .45), dim(DISC, .5)], smooth=20)
        for a in range(12): t = a * math.pi / 6; [m.tris(part, [[(-.0275, R * math.sin(t + b), R * math.cos(t + b)) for b in (-.016, .016)] + [(-.0275, (R + .010) * math.sin(t), (R + .010) * math.cos(t))]], dim(DISC, .25), 0) for R in ((r * .36, r * .44) if a % 2 else (r * .40, r * .48))]
        extrude(m, part, [(R * math.sin(a), R * math.cos(a)) for R, A in ((r * .555, np.linspace(-2.05, -1.25, 7)), (r * .37, np.linspace(-1.25, -2.05, 7))) for a in A], -.06, -.006, lin('#3f4348'), 30)
    else: lathe(m, part, [(hw - .10, r * .52), (hw - .10, r * .27), (hw - .085, r * .25), (hw - .085, 0)], 12, [dim(DISC, .55), dim(DISC, .3), dim(DISC, .3)], smooth=0)
    X = hw - .014
    if q == 2:       # ten twin-blade aero spokes: broad flat machined faces, dark flanks
        R = [r * .13, r * .24, r * .44, r * (k - .045)]
        def spoke(a, wd, tw, face, side, back):
            L = [];
            for i, (rr, h) in enumerate(zip(R, wd)):
                A = a + tw * (rr / R[-1]) ** 1.4; x = X - .020 + .018 * (i / 3) ** 1.2 - (.006 if i == 0 else 0); s_, c_ = math.sin(A), math.cos(A); L.append([np.array([x - dx, rr * s_ + g * h * c_ * e, rr * c_ - g * h * s_ * e]) for g, dx, e in ((-1, .004, 1), (-1, 0, .82), (1, 0, .82), (1, .004, 1), (1, .030, .8), (-1, .030, .8))])
            Q, K = [], []
            for A, B in zip(L, L[1:]):
                for j, c_ in ((0, side), (1, face), (2, side), (3, back), (5, back)): j2 = (j + 1) % 6; Q.append([A[j2], B[j2], B[j], A[j]]); K.append(c_)
            m.quads(part, Q, np.array(K), 30)
        for i in range(10): spoke(i * math.pi / 5, (.014, .015, .0165, .026), .30, rim, dim(rim, .55), DARKRIM)
        lathe(m, part, [(X - .05, r * .19), (X - .022, r * .185), (X - .010, r * .165), (X - .006, r * .10), (X - .010, r * .095), (X - .008, 0)], 30, [DARKRIM, rim, rim, DARKRIM, dim(DARKRIM, .7)], smooth=40)
        for i in range(5): a = i * 2 * math.pi / 5 + .3; lathe(m, part, [(0, .008), (.012, .008), (.012, 0)], 6, dim(DARKRIM, .5), shift((X - .018, r * .142 * math.sin(a), r * .142 * math.cos(a))))
        return m
    N = {0: 10, 1: 5, 2: 7, 4: 6}[style]
    for i in range(N):
        if style == 0: a = 2 * math.pi * (i // 2 + (.12 if i % 2 else -.12)) / 5; a0 = 2 * math.pi * (i // 2 + (.05 if i % 2 else -.05)) / 5; h0, h1 = .017, .015
        else: a = a0 = 2 * math.pi * i / N; h0, h1 = {1: (.045, .034), 2: (.026, .022), 4: (.036, .056)}[style]
        d = lambda A, R, h, x: (x, R * math.sin(A) + h * math.cos(A), R * math.cos(A) - h * math.sin(A)); R0, R1 = r * .10, r * (k - .03)
        fr = [d(a0, R0, -h0, X - .014), d(a, R1, -h1, X - .002), d(a, R1, h1, X - .002), d(a0, R0, h0, X - .014)][::-1]; bk = [(p[0] - .04, p[1], p[2]) for p in fr]
        m.quads(part, [fr], rim, 0); m.quads(part, [[bk[j], bk[(j + 1) % 4], fr[(j + 1) % 4], fr[j]] for j in (0, 2)], DARKRIM, 0)
    lathe(m, part, [(X - .035, r * .20), (X - .006, r * .17), (X - .002, r * .08), (X - .002, 0)], 9, [DARKRIM, rim, DARKRIM], smooth=30)
    return m
def wheels(m, body, x, r, w, q, part='matte', **k):
    W = wheel(r, w, q, part=part, **k)
    for f in body.axles: m.merge(W, shift((x, f, r))); m.merge(W, lambda P, f=f: P * np.array([-1, 1, 1.]) + np.array([-x, f, r]), True)

# ---------------------------------------------------------------- small parts
def both(m, k): m.merge(k); m.merge(k, MIRX, True)
def mirror(m, b, f, h, q=1, s=(.20, .13, .13), col=PAINT, foot=BLACK):
    x = b.at(f, h); k = Mesh(); c = np.array((x + .05 + s[0] / 2, f - .01, h + .085))
    if q == 0: cbox(k, 'gloss', c, s, col, 0); both(m, k); return
    nose = lambda X: X * np.stack([np.ones(len(X)), np.where(X[:, 1] > 0, 1 - .25 * np.abs(X[:, 0]) ** 2, .75), 1 - .16 * np.clip(X[:, 0], 0, 1) ** 2], 1)
    blob(k, 'gloss', c, s, col, .48, 20 if q == 2 else 10, 10 if q == 2 else 5, warp=nose)
    y = c[1] - s[1] * .375 - .0015; a, z = s[0] * .41, s[2] * .37; R = rnd([(c[0] - a, c[2] - z), (c[0] + a, c[2] - z * .9), (c[0] + a, c[2] + z * .85), (c[0] - a, c[2] + z)], .03, 4 if q == 2 else 1); ctr = R.mean(0)
    k.tris('gloss', [[(ctr[0], y, ctr[1]), (p[0], y, p[1]), (g[0], y, g[1])] for p, g in zip(R, np.roll(R, -1, 0))], lin('#8093a1'), 0)
    tube(k, 'matte', [(x - .03, f + .02, h + .005), (x + .05, f + .01, h + .028), (x + .10, f, h + .05)], [.028, .022, .02], foot, 10 if q == 2 else 5, False, ell=.6)
    if q == 2: extrude(k, 'lamps', [(c[1] + s[1] * .33, c[2] - .004), (c[1] + s[1] * .49, c[2] - .004), (c[1] + s[1] * .49, c[2] + .004), (c[1] + s[1] * .33, c[2] + .004)], c[0] - .02, c[0] + .075, AMBER, 0)
    both(m, k)
def handle(m, b, f, h, col=PAINT, L=.17):
    x = b.at(f, h); k = Mesh(); cbox(k, 'gloss', (x + .013, f, h), (.022, L, .024), col, .008); cbox(k, 'matte', (x + .001, f, h - .004), (.004, L * .7, .040), GAP, 0); both(m, k)
def wiper(m, b, u0, v0, u1, v1, q=1, off=.010):
    n = 8 if q == 2 else 3; T = np.linspace(0, 1, n); P = [b.on(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t, off) for t in T]; tube(m, 'matte', P, .007, BLACK, 4 if q == 1 else 6, False)
    if q == 2: tube(m, 'matte', [b.on(u0 + .07, v0 * 1.0 + .01, .008), b.on((u0 + u1) / 2 + .03, (v0 + v1) / 2, .022), P[n // 2]], [.011, .008, .006], BLACK, 6, False)
GLY = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd', 'S': 'afgcd', 'O': 'abcdef', 'A': 'abcefg', 'F': 'aefg', 'E': 'adefg', 'H': 'bcefg', 'L': 'def', 'U': 'bcdef', 'P': 'abefg', 'C': 'adef', 'J': 'bcd'}
def plate(m, f, h, sgn, text=None, tilt=0, q=1):
    """Licence plate facing sgn*f, with block digits when text is given."""
    k = Mesh(); W, H = .305, .152; cbox(k, 'matte', (0, 0, 0), (W, .008, H), PLATE, .0)
    if q == 2: cbox(k, 'matte', (0, -.004, 0), (W + .020, .010, H + .020), TRIM, .004)
    bar = lambda x0, x1, z0, z1, c: k.quads('matte', [[(x0, .0048, z0), (x0, .0048, z1), (x1, .0048, z1), (x1, .0048, z0)]], c, 0); ink = lin('#1d2f63')
    if text:
        n = len(text); t = .0085; bar(-.045, .045, .050, .058, lin('#b3222c'))
        for i, ch in enumerate(text):
            if ch not in GLY: continue
            x = -(i - (n - 1) / 2) * .036; a, z, H2 = .0118, -.012, .034
            seg = dict(a=(-a, a, H2 - t, H2), d=(-a, a, -H2, -H2 + t), g=(-a, a, -t / 2, t / 2), f=(a - t, a, 0, H2), b=(-a, -a + t, 0, H2), e=(a - t, a, -H2, 0), c=(-a, -a + t, -H2, 0))
            for s in GLY[ch]: x0, x1, z0, z1 = seg[s]; bar(x + x0, x + x1, z + z0, z + z1, ink)
        if q == 2: [bar(x - .006, x + .006, .049, .059, dim(TRIM, .5)) for x in (-.115, .115)]
    else: [bar(x - .013, x + .013, -.044, .022, ink * .75 + PLATE * .25) for x in (-.114, -.076, -.038, 0, .038, .076, .114)]; bar(-.05, .05, .045, .056, lin('#b3222c'))
    if tilt: k2 = Mesh(); k2.merge(k, rot('x', tilt)); k = k2
    m.merge(k, shift((0, f, h)) if sgn > 0 else (lambda P: P * np.array([-1, -1, 1.]) + np.array([0, f, h])))
def fin(m, b, u, col=PAINT, q=1):
    c = b.on(u, 0, -.006); n = 8 if q == 2 else 2; R = []
    for i in range(n + 1): t = i / n; f = .085 - .15 * t; h = .058 * math.sin(math.pi * min(.5, t * .55)) ** .9; w = .024 * (1 - t * .35); R.append([(-w, f, 0), (-w * .45, f - .012, h * .75), (0, f - .015, h), (w * .45, f - .012, h * .75), (w, f, 0)])
    R = np.array(R) + c; Q = [[A[j], A[j + 1], B[j + 1], B[j]] for A, B in zip(R, R[1:]) for j in range(4)]; m.quads('gloss', Q, col, 70); m.tris('gloss', [[R[-1][0], R[-1][j + 1], R[-1][j]][::1] for j in range(1, 4)], col, 0)

# ---------------------------------------------------------------- the player's car: an original electric sedan
def person(m, c, q=2, grip=None, move=False):
    """Seated driver, hips at c, facing forward. Plain clothes, no likeness."""
    x, f, h = c; skin, hair, coat, trs = lin('#a87a5c'), lin('#1e1714'), lin('#2c3a4a'), lin('#1f2227'); n = 14 if q == 2 else 8; p = 'matte'
    prof = [(-.03, -.02, .17, .12), (-.05, .12, .165, .115), (-.085, .28, .185, .12), (-.105, .42, .205, .115), (-.105, .49, .185, .095), (-.10, .535, .09, .07), (-.095, .56, .055, .055)]; R = []
    for df, dh, a, b in prof: t = np.linspace(0, 2 * np.pi, n, endpoint=False); R.append(np.stack([x + a * np.sin(t), f + df + b * np.cos(t), np.full(n, h + dh)], 1))
    m.quads(p, [[A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]][::-1] for A, B in zip(R, R[1:]) for i in range(n)][::1], coat, 70)
    tube(m, p, [(x, f - .10, h + .53), (x, f - .075, h + .64)], .052, skin, 10, False)
    egg = lambda X: X * np.stack([1 - .14 * np.clip(-X[:, 2], 0, 1), np.ones(len(X)), np.ones(len(X))], 1)
    blob(m, p, (x, f - .055, h + .715), (.152, .195, .235), skin, 1, 16, 12, warp=egg); blob(m, p, (x, f - .100, h + .752), (.168, .180, .205), hair, .95, 16, 10); blob(m, p, (x, f + .047, h + .700), (.028, .035, .045), skin, 1, 8, 6)
    for s in (-1, 1):
        blob(m, p, (x + s * .077, f - .06, h + .705), (.02, .045, .06), skin, 1, 6, 5)
        sh = np.array((x + s * .185, f - .10, h + .45)); el = np.array((x + s * .235, f + .10, h + .22)); ha = np.array((x + s * .155, f + .36, h + .36));
        if grip: el = np.array((x + s * .27, f + .20, h + .20)); ha = np.array((x + s * grip[0], f + grip[1], h + grip[2]))
        if move:         # forearm and hand on their own, turned about the elbow by the game
            a = 'arm0' if s < 0 else 'arm1'; tube(m, p, [sh, (sh + el) / 2 + [s * .01, 0, 0], el], [.062, .056, .05], coat, 9, True, 70); blob(m, a, el, (.104, .104, .104), coat, 1, 9, 6); tube(m, a, [el, (el + ha) / 2, ha], [.05, .042, .034], coat, 9, True, 70); blob(m, a, ha + [0, .03, .01], (.075, .10, .08), skin, .9, 8, 6)
        else: tube(m, p, [sh, (sh + el) / 2 + [s * .01, 0, 0], el, (el + ha) / 2, ha], [.062, .056, .05, .042, .034], coat, 9, True, 70); blob(m, p, ha + [0, .03, .01], (.075, .10, .08), skin, .9, 8, 6)
        tube(m, p, [(x + s * .09, f - .02, h + .02), (x + s * .11, f + .22, h + .08), (x + s * .11, f + .44, h + .10), (x + s * .10, f + .62, h - .12)], [.085, .08, .068, .05], trs, 9, True, 70)
def seat(m, c, q=2, w=.50, col=lin('#3a3c40'), acc=lin('#5a5d62')):
    x, f, h = c; p = 'matte'; n = (12, 6) if q == 2 else (10, 5); back = rot('x', 17, (x, f - .24, h))
    blob(m, p, (x, f, h - .05), (w * .72, .54, .15), acc, .45, *n); blob(m, p, (x, f - .245, h + .29), (w * .70, .13, .62), acc, .45, *n, xf=back); blob(m, p, (x, f - .245, h + .705), (.27, .085, .17), col, .55, *n, xf=back)
    for s in (-1, 1): blob(m, p, (x + s * w * .40, f, h - .03), (.12, .52, .17), col, .55, *n); blob(m, p, (x + s * w * .39, f - .215, h + .26), (.11, .17, .54), col, .6, *n, xf=back); tube(m, p, [back(np.array([[x + s * .06, f - .245, h + .57]]))[0], back(np.array([[x + s * .06, f - .245, h + .66]]))[0]], .006, CHROME, 6, False)
    cbox(m, p, (x, f, h - .17), (w * .7, .46, .10), BLACK, .02)
def ev():
    S_ = 2; F0 = 1.44
    hood = lambda b, u, v: np.stack([np.zeros_like(u), .011 * (1 - _ss((np.abs(v) - .50) / .13)) * _ss((u - b.u('fn', .03)) / .35) * (1 - _ss((u - b.u('cw', -.22)) / .2))], 1)
    prof = [('fb', (2.17, .165), (1.90, .165), 0, .34, .50, 0), ('fl', (2.315, .215), (2.00, .215), .045, .34, .50, .006), ('fm', (2.385, .47), (2.03, .475), .16, .34, .50, .008), ('fn', (2.295, .675), (1.955, .672), .11, .32, .50, .012),
            ('hm', (1.72, .845), (1.68, .806), .42, .12, .55, .004), ('cw', (1.12, .955), (1.04, .905), .14, .07, .6, .012), ('wt', (.17, 1.398), (.09, 1.326), .42, .10, .6, .006), ('rm', (-.30, 1.44), (-.34, 1.366), .5, .10, .6, .006),
            ('rr', (-1.12, 1.352), (-1.12, 1.285), .5, .10, .6, .018), ('rg', (-1.97, 1.052), (-1.84, .985), .22, .10, .6, 0), ('dk', (-2.335, 1.040), (-2.03, .965), .028, .20, .42, 0), ('ds', (-2.325, .985), (-2.04, .925), .03, .30, .42, 0),
            ('tb', (-2.365, .79), (-2.085, .785), .10, .32, .42, 0), ('rb', (-2.415, .60), (-2.10, .60), .11, .32, .42, .006), ('rd', (-2.375, .375), (-2.075, .375), .05, .32, .42, 0), ('re', (-2.18, .19), (-1.90, .17), 0, .32, .42, 0)]
    b = Body(prof, W=[(2.4, .80), (2.0, .862), (1.44, .905), (.7, .915), (-.4, .915), (-1.2, .925), (-1.6, .925), (-2.1, .872), (-2.4, .81)], rock=[(2.3, .168), (0, .168), (-2.3, .168)], belt=[(2.3, .70), (1.9, .775), (1.5, .862), (1.0, .915), (0, .945), (-1.0, .968), (-1.7, .982), (-2.2, .965)],
             sec=[(0, .085), (.055, .046), (.105, .024, 1), (.17, .046), (.34, .052), (.55, .030), (.72, .008), (.80, 0, 1), (.88, .016), (1.0, .044)], axles=(F0, -F0), r=.345, lod=S_, ledge=.030, tum=.40, curv=.10, flare=.010, arch=.040, bump=hood, ends=[(0, .050), (.10, .030), (.25, .018), (.45, .012), (.80, .004), (1, .040)])
    g, mt = 'gloss', 'matte'; U = b.u; edge = lambda u, d=0: 1 - float(b.rho(u)) * d
    # --- glass over the car: screen, roof, rear window in one dark sweep
    us0, us1, ur0, ur1, uw0, uw1 = U('cw', .045), U('wt', .06), U('wt', .115), U('rr', .10), U('rr', .15), U('rg', -.075)
    vs = lambda u, d: 1 - float(b.rho(u)) - d
    sweep = [us0 - .055, us0 + .3, us0 + .7, us1, ur0 + .35, ur0 + .8, ur1, uw0 + .25, uw0 + .5, uw1 + .035]; band = [(u, vs(u, .0) + .045) for u in sweep]
    b.P(band + [(u, -v) for u, v in band[::-1]], g, GASKET, 0)
    def pane(a, c, d=.028, k=6): e = [(u, vs(u, 0) + .045 - d) for u in np.linspace(a, c, k)]; return e + [(u, -v) for u, v in e[::-1]]
    b.P(pane(us0, us1), 'glass', GLASS, .05); b.P(pane(ur0, ur1), g, lin('#17191c'), .04); b.P(pane(uw0, uw1), 'glass', GLASS, .05)
    b.P([(us0 - .055, -.93), (us0 - .055, .93), (us0 + .012, .90), (us0 + .012, -.90)], mt, BLACK, .01)                                           # cowl
    b.P([(us1 - .10, -.09), (us1 - .10, .09), (us1 + .01, .13), (us1 + .01, -.13)], g, GASKET, .02)                                              # camera housing behind the screen
    # --- shut lines on hood and deck
    hv = [(U('cw', -.035), .885), (U('cw', -.3), .885), (U('hm', .1), .878), (U('hm', -.25), .84), (U('fn', .16), .72), (U('fn', .085), .60)]; hv = [tuple(p) for p in spl(hv, 14)] + [(U('fn', .060), .4), (U('fn', .052), 0)]
    b.Pgap(hv + [(u, -v) for u, v in hv[-2::-1]], .0065)
    dv = [(U('rg', -.02), .885), (U('rg', .16), .885), (U('dk', -.03), .86), (U('dk', .02), .855), (U('tb', -.02), .80), (U('tb', .03), .77)]
    for s in (1, -1): b.Pgap([(u, s * v) for u, v in dv], .0065)
    b.Pgap([(U('tb', .03), -.77), (U('tb', .03), .77)], .0065); b.Pgap([(U('rg', -.02), -.885), (U('rg', -.02), .885)], .010)
    b.Pgap([(U('tb', .04), .79), (U('tb', .04), 1.0)], .0065, mir=True)
    # --- face: closed nose, slim lamp blades that sit in dark slots, a low intake and two air curtains
    l0, l1 = b.uh(.640, 'fm', 'fn', 1), b.uh(.600, 'fm', 'fn', 1)
    slot = lambda a, c, v0, v1: [(c + (a - c) * .5, v0), (a, v0 + .05), (a + .012, v1), (c + .012, v1)]
    b.P(slot(l0, l1, .47, 1.0), g, BUCKET, .006, mir=True, depth=.012, wall=dim(BUCKET, .6))
    um = (l0 + l1) / 2; b.P([(um + .012, .52), (um + .012, .995), (um + .004, .995), (um + .004, .52)], 'lamps', DRL, 0, mir=True, depth=.007)
    for i in range(4): v = .60 + i * .085; b.P([(l1 + .008, v), (um - .004, v), (um - .004, v + .058), (l1 + .008, v + .058)], 'lamps', LAMP, .004, mir=True, depth=.007)
    e0, e1 = b.E(l1 + .012), b.E(l0 + .012); b.S([e1 + [.004, 0], (e1[0] - .10, e1[1] + .010), (e1[0] - .135, e1[1] - .008), (e0[0] - .05, e0[1]), e0 + [.004, 0]], g, BUCKET, .006); em = b.E(um + .008); b.S([em + [.004, .004], (em[0] - .085, em[1] + .008), (em[0] - .085, em[1] + .001), em + [.004, -.004]], 'lamps', DRL, 0)
    i0, i1 = b.uh(.235, 'fl', 'fm', 1), b.uh(.335, 'fl', 'fm', 1); b.P([(i0, -.50), (i0, .50), (i1, .60), (i1, -.60)], mt, BLACK, .02, depth=.05, wall=TRIM)
    for k in (.30, .62): u = i0 + (i1 - i0) * k; b.P([(u - .006, -.53), (u - .006, .53), (u + .006, .53), (u + .006, -.53)], g, lin('#2c2f33'), 0, depth=.016)
    c0, c1 = b.uh(.30, 'fl', 'fm', 1), b.uh(.50, 'fl', 'fm', 1); b.P([(c0, .70), (c0, .80), (c1, .855), (c1 - .02, .80)], mt, BLACK, .015, mir=True, depth=.035, wall=TRIM)
    b.P([(U('fl', -.06), -1), (U('fl', -.06), 1), (U('fl', .012), 1), (U('fl', .012), -1)], g, TRIM, 0); b.P([(b.uh(.40, 'fl', 'fm', 1), -.022), (b.uh(.40, 'fl', 'fm', 1), .022), (b.uh(.425, 'fl', 'fm', 1), .022), (b.uh(.425, 'fl', 'fm', 1), -.022)], g, GASKET, .008)
    for v in (.36, .66): u = b.uh(.545, 'fl', 'fn', 1); b.P(circle((0, 0), 1, 10) * [.011, .012] + [u, v], g, lin('#0a0a0b'), 0, mir=True)      # parking sensors
    # --- tail: dark panel under the lip with a thin red line and stacked blocks at the corners
    t0, t1 = b.uh(.905, 'ds', 'tb', 1), b.uh(.815, 'ds', 'tb', 1); b.P([(t0, -1), (t0, 1), (t1, 1), (t1, -1)], g, lin('#16090b'), 0, depth=.006)
    tm = t0 + (t1 - t0) * .30; b.P([(tm - .0055, -.995), (tm - .0055, .995), (tm + .0055, .995), (tm + .0055, -.995)], 'lamps', RED, 0, depth=.004)
    for i in range(5): v = .56 + i * .085; b.P([(tm + .020, v), (tm + .020, v + .064), (t1 - .012, v + .064), (t1 - .012, v)], 'brake', REDHI, .004, mir=True, depth=.004)
    b.P([(tm + .022, .44), (tm + .022, .53), (t1 - .014, .53), (t1 - .014, .44)], 'lamps', dim(LAMP, .75), .004, mir=True, depth=.004)
    a0, a1 = b.E(t0), b.E(t1); b.S([a0 - [.004, 0], (a0[0] + .15, a0[1] + .004), (a0[0] + .20, a0[1] - .030), (a1[0] + .10, a1[1]), a1 - [.004, 0]], g, lin('#16090b'), .006); am = b.E(tm); b.S([am + [-.004, .005], (am[0] + .125, am[1] + .008), (am[0] + .125, am[1] - .002), am + [-.004, -.005]], 'lamps', RED, 0)
    b.P([(uw0 + .012, -.16), (uw0 + .012, .16), (uw0 + .026, .16), (uw0 + .026, -.16)], 'brake', REDHI, 0)
    p0, p1 = b.uh(.735, 'tb', 'rb', 1), b.uh(.525, 'rb', 'rd', 1); b.P([(p0, -.235), (p0, .235), (p1, .25), (p1, -.25)], g, PAINT, .03, depth=.022)
    d0 = b.uh(.385, 'rb', 'rd', 1); b.P([(d0 - .075, -.62), (d0 - .075, .62), (d0, .80), (d0, 1), (U('re'), 1), (U('re'), -1), (d0, -1), (d0, -.80)], mt, TRIM, .02, depth=.004)
    b.P([(d0 - .05, -.50), (d0 - .05, .50), (d0 + .10, .55), (d0 + .10, -.55)], mt, BLACK, .02, depth=.045); b.P([(b.uh(.455, 'rb', 'rd', 1), .70), (b.uh(.455, 'rb', 'rd', 1), .93), (b.uh(.425, 'rb', 'rd', 1), .93), (b.uh(.425, 'rb', 'rd', 1), .72)], g, REDLO, .005, mir=True)
    # --- side: frameless glass, doors, flush handles, sill, charge port
    dlo = [(.855, .958), (.20, 1.262), (-.10, 1.316), (-.42, 1.330), (-.80, 1.303), (-1.12, 1.240), (-1.42, 1.135), (-1.60, 1.045), (-1.555, 1.008), (-1.2, 1.000), (-.4, .983), (.3, .968)]; dl = rnd(dlo, [.03, .15, .1, .1, .1, .1, .1, .03, .03, .1, .1, .1], 5)
    b.S(dl, g, GASKET); G = Polygon(dl).buffer(-.013)
    for a, c in ((-.215, 2), (-1.115, -.285), (-2, -1.140)):
        q = G.intersection(shapely.box(a, 0, c, 3)); b.S(np.array(q.exterior.coords)[:-1], 'glass', GLASS, 0, depth=.004)
    top = lambda f: float(np.interp(f, [-1.42, -1.12, -.8, -.42, -.10, .2], [1.135, 1.240, 1.303, 1.33, 1.316, 1.262])); w = .0065
    d1 = [(.845, .955), (.90, .90), (.925, .80), (.918, .55), (.885, .36), (.84, .285)]; d2 = [(-.25, .985), (-.262, .75), (-.268, .45), (-.262, .285)]; d3 = [(-1.128, 1.0), (-1.13, .93), (-1.085, .82), (-1.0, .66), (-.945, .50), (-.915, .36), (-.90, .285)]
    b.Sgap(spl(d1, 16), w); b.Sgap(spl(d2, 8), w); b.Sgap(spl(d3, 18), w); sill = lambda a, c: [(x, float(b.rock(x) + .125 * (b.belt(x) - b.rock(x)))) for x in np.linspace(a, c, 14)]; b.Sgap(sill(.845, -.905), w)
    b.Sgap([(1.80, .30), (1.86, .47), (1.88, .60)], w); b.Sgap([(-1.86, .42), (-1.93, .60), (-1.975, .765), tuple(b.E(U('tb', .04)) - [.003, 0])], w); b.Sgap([(.62, 1.10), (.60, .96)], .0) if 0 else None
    b.S([(x, float(b.rock(x) + .105 * (b.belt(x) - b.rock(x)))) for x in np.linspace(1.08, -1.08, 16)] + [(x, .10) for x in (-1.08, 1.08)], mt, TRIM)
    for f in (-.045, -.925):
        h = .845; b.S([(f + .105, h - .0155), (f + .105, h + .0155), (f - .105, h + .0155), (f - .105, h - .0155)], mt, GAP, .015); b.S([(f + .101, h - .0118), (f + .101, h + .0118), (f - .101, h + .0118), (f - .101, h - .0118)], g, dim(PAINT, 1), .012)
    cp = rnd([(-1.60, .80), (-1.60, .925), (-1.755, .925), (-1.755, .80)], .035, 5); b.S(cp, mt, GAP, where=-1); b.S(inset(cp, .0055), g, PAINT, where=-1)
    b.S([(.985, .74), (1.02, .79), (.93 + .02, .79), (.955, .745)], g, GASKET, .005) if 0 else None
    m = b.build(liner=lambda c: (c[:, 2] > .55) & (c[:, 1] < 1.16) & (c[:, 1] > -1.95), xin=.58, vcols=(.25, .42, .50, .565, .63))
    # --- fittings
    mirror(m, b, .66, .975, 2, (.215, .125, .125)); fin(m, b, U('rr', -.02), GASKET, 2)
    wiper(m, b, us0 - .012, .62, us0 + .018, -.10, 2); wiper(m, b, us0 - .012, -.12, us0 + .020, -.80, 2)
    plate(m, b.D((p0 + p1) / 2)[0] + .012, .630, -1, '0SFA000', 0, 2); plate(m, b.D(b.uh(.47, 'fl', 'fm', 1))[0] + .008, .47, 1, '0SFA000', 0, 2)
    for x in (-.42, -.21, 0, .21, .42): extrude(m, mt, [(-2.30, .33), (-2.375, .335), (-2.36, .27), (-2.17, .185), (-2.0, .185)], x - .006, x + .006, TRIM, 0)
    cbox(m, mt, (0, 0, .25), (1.16, 4.0, .13), BLACK, .02)
    # --- cabin
    dk, md, lt = lin('#26282b'), lin('#3a3c40'), lin('#8d9094'); cbox(m, mt, (0, -.35, .335), (1.62, 2.5, .03), dk, 0)
    extrude(m, mt, rnd([(1.10, .60), (1.10, .895), (.95, .915), (.70, .905), (.60, .875), (.60, .80), (.66, .77), (.72, .60)], .03, 3), -.80, .80, dk, 40); extrude(m, mt, rnd([(.60, .845), (.592, .845), (.592, .815), (.60, .815)], .002, 1), -.78, .78, lin('#9a7c58'), 0)
    cbox(m, mt, (0, .555, .915), (.40, .016, .235), lin('#0b0c0e'), .007, rot('x', -14, (0, .555, .915))); scr = rot('x', -14, (0, .555, .915)); sc = lambda x0, x1, z0, z1, c, o=.0088: m.quads('lamps', scr(np.array([(x0, .555 - o, z0), (x1, .555 - o, z0), (x1, .555 - o, z1), (x0, .555 - o, z1)])), c, 0)
    sc(-.19, .19, .805, 1.022, lin('#1c2836')); sc(-.185, -.07, .83, 1.015, lin('#2e3a48'), .0095); sc(-.06, .185, .83, 1.015, lin('#4a6a62'), .0095); sc(-.02, .02, .835, 1.01, lin('#d9e4ea'), .0102); sc(-.06, .185, .90, .915, lin('#d9e4ea'), .0102); sc(-.17, -.09, .95, .99, lin('#7fb0d8'), .0102)
    cbox(m, mt, (-.37, .70, .925), (.27, .02, .07), lin('#0b0c0e'), .006); wx = rot('x', 24, (-.37, .47, .835)); torus(m, mt, (-.37, .47, .835), .178, .0155, lin('#1a1b1d'), 36, 8, wx := (lambda P, r=rot('x', 24, (-.37, .47, .835)), q=rot('h', 90, (-.37, .47, .835)): r(q(P)))); w2 = rot('x', -24, (-.37, .47, .780))
    blob(m, mt, (-.37, .475, .780), (.15, .05, .10), md, .6, 16, 8, w2); cbox(m, mt, (-.37, .48, .84), (.34, .014, .03), md, .005, w2); cbox(m, mt, (-.37, .48, .755), (.03, .014, .15), md, .005, w2); tube(m, mt, [(-.37, .49, .83), (-.37, .72, .74)], .035, dk, 10, False)
    extrude(m, mt, rnd([(.60, .36), (.60, .56), (-.05, .60), (-.38, .66), (-.40, .36)], .03, 3), -.115, .115, md, 40); cbox(m, mt, (0, -.2, .635), (.20, .32, .04), dk, .015)
    for x in (-.37, .37): seat(m, (x, -.12, .485), 2)
    blob(m, mt, (0, -1.02, .47), (1.32, .52, .20), md, .35, 24, 8); bk = rot('x', 24, (0, -1.26, .5)); blob(m, mt, (0, -1.27, .80), (1.30, .15, .66), md, .35, 24, 8, bk)
    for x in (-.36, .36): blob(m, mt, (x, -1.27, 1.135), (.25, .08, .13), dk, .55, 14, 7, bk)
    cbox(m, mt, (0, -1.70, .935), (1.42, .62, .02), dk, 0); cbox(m, g, (0, .30, 1.265), (.23, .03, .055), lin('#101113'), .012)
    k = Mesh(); person(k, (0, 0, 0)); m.merge(k, lambda P: P * .925 + np.array([-.37, -.13, .505]))
    wheels(m, b, .80, .345, .215, 2, 'wheels', k=.72)
    return m
def _ss(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)

# ==================================================================== PLAYER COUPE 2026: BEGIN
# An original rear-engined 2+2. The skin is one implicit surface: smooth height fields for bonnet and wings, sides, nose, tail and cabin,
# joined by blends whose curvature is continuous. Two drawings cover it, both cut with patch-like triangulation: the RING (s, h), a band
# round nose, flank and tail, and the TOP (x, f), all that is seen from above. Every region is drawn in a plain front, side, rear or top view, thrown
# onto the skin and cut into both drawings, and every normal comes from the gradient of the skin, so highlights run on over seams and cuts.
def _crv(*P, g=.12):
    """Soft curve through (f, value) knots: monotone, then smoothed so that curvature flows; straight on past the ends."""
    P = np.array(sorted(P), float); f = PchipInterpolator(*P.T); x = np.linspace(P[0, 0] - 1, P[-1, 0] + 1, 1600); a, b = P[0], P[-1]; y = f(np.clip(x, a[0], b[0])) + f.derivative()(a[0]) * np.minimum(x - a[0], 0) + f.derivative()(b[0]) * np.maximum(x - b[0], 0)
    return CubicSpline(x[::6], gaussian_filter1d(y, g / (x[1] - x[0]))[::6])
def _smax(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.maximum(a, b) + h * h * h * k / 6
def _smin(a, b, k): return -_smax(-a, -b, k)
def _pos(t, k): return _smax(t, 0 * t, k)                    # max(t, 0) with a rounded corner
class Shell:
    L, FA, RA, FR, RR = 2.2765, 1.2605, -1.1895, .340, .361      # half length, axles, tyre radii (src/car.js)
    def __init__(s):
        c = _crv
        # flank: half width at the shoulder line, height of that line, how it leans in above, how it tucks in below
        s.wm = c((2.3, .895), (1.75, .915), (1.26, .926), (.75, .893), (.25, .872), (-.25, .880), (-.70, .912), (-1.19, .936), (-1.65, .922), (-2.0, .885), (-2.3, .84), g=.13)
        s.hs = c((2.3, .560), (1.6, .610), (1.26, .640), (.6, .690), (-.2, .725), (-.8, .752), (-1.4, .775), (-2.3, .800), g=.2)
        s.up = c((2.3, .10), (1.26, .16), (.5, .22), (-.3, .24), (-1.19, .14), (-2.3, .16)); s.up2 = c((2.3, .9), (1.26, 1.3), (.4, 1.5), (-.5, 1.6), (-1.19, 1.5), (-2.3, .9))
        s.dn = c((2.3, .02), (1.26, .02), (.75, .085), (.2, .115), (-.3, .115), (-.68, .075), (-1.19, .012), (-1.8, .03), (-2.3, .10))
        s.ks = c((2.3, .10), (1.26, .08), (.7, .024), (0, .012), (-.6, .014), (-1.19, .035), (-1.8, .05), (-2.3, .08))
        s.sc = c((1.0, 0), (.75, .006), (.3, .016), (-.2, .027), (-.55, .032), (-.80, .010), (-1.0, 0), g=.09); s.lc = c((1.0, 0), (.82, .004), (.55, .036), (.1, .048), (-.5, .050), (-.70, .030), (-.86, 0), (-1.2, 0), g=.07)      # hollow in the lower door
        # top skin of bonnet, wings, haunches and deck: centre height, crest height, crest position, width of the valley
        s.tc = c((2.35, .545), (2.05, .592), (1.7, .650), (1.4, .700), (1.1, .752), (.9, .795), (.6, .845), (-.5, .86), (-1.2, .87), (-1.7, .885), (-1.95, .893), (-2.10, .908), (-2.28, .934), g=.07)
        s.hc = c((2.35, .560), (2.10, .640), (1.85, .720), (1.60, .772), (1.35, .796), (1.10, .802), (.8, .808), (.3, .828), (-.3, .850), (-.8, .880), (-1.19, .896), (-1.6, .900), (-1.95, .906), (-2.10, .926), (-2.28, .962), g=.09)
        s.xc = c((2.3, .66), (1.7, .715), (1.26, .735), (.5, .74), (-.3, .755), (-1.19, .790), (-1.8, .800), (-2.3, .84)); s.dr = c((2.3, .10), (1.26, .13), (.3, .10), (-.5, .09), (-1.19, .11), (-1.8, .08), (-2.3, .03))
        s.xl = c((2.3, .40), (2.0, .425), (1.5, .500), (1.0, .600), g=.15)
        s.kt = c((2.3, .09), (1.26, .17), (.4, .12), (-.3, .11), (-1.19, .20), (-1.8, .11), (-2.15, .035), (-2.3, .022))
        # nose and tail in side view (h, f) at the middle, and their curve in plan
        s.nf = c((.05, 2.185), (.14, 2.245), (.26, 2.268), (.38, 2.2765), (.48, 2.272), (.555, 2.245), (.64, 2.165), (.74, 2.03), (.88, 1.82), g=.026)
        s.tf = c((.05, -2.02), (.20, -2.12), (.36, -2.238), (.50, -2.276), (.62, -2.262), (.72, -2.222), (.80, -2.205), (.88, -2.236), (.94, -2.268), g=.022)
        # cabin: centre line, crown, half width at h = .88 and tumblehome
        s.rc = c((1.8, .50), (1.35, .690), (1.04, .812), (.70, .968), (.36, 1.116), (.08, 1.222), (-.14, 1.276), (-.38, 1.297), (-.64, 1.285), (-.95, 1.232), (-1.3, 1.141), (-1.65, 1.035), (-1.95, .945), (-2.12, .900), (-2.3, .86), g=.10)
        s.cr = c((1.3, .21), (.8, .20), (.1, .13), (-.4, .10), (-.9, .11), (-1.5, .13), (-2.2, .14)); s.cb = c((1.4, .74), (1.0, .765), (.7, .780), (.4, .782), (0, .775), (-.4, .762), (-.8, .738), (-1.2, .690), (-1.6, .615), (-2.0, .52), (-2.3, .45))
        s.ku = c((1.4, .05), (.9, .035), (.2, .025), (-.5, .03), (-1.0, .06), (-1.6, .10), (-2.2, .10)); s.kr = c((1.0, .08), (.3, .10), (-.3, .115), (-1.0, .10), (-2.0, .09))
        s.arch = ((s.FA, s.FR + .010, .385), (s.RA, s.RR + .008, .405))                                  # centre and radius of the cut
    def W(s, f, h):
        t = h - s.hs(f); k = s.ks(f); u, d = _pos(t, k), _pos(-t, k); x = s.wm(f) - s.up(f) * u - s.up2(f) * u * u - s.dn(f) * d - s.sc(f) * np.exp(-((h - .455 - .10 * (-.2 - f)) / .115) ** 2)
        x = x + s.lc(f) * _ss((s.lh(f) - h) / .050)
        for a, z, R in s.arch: q = np.maximum(np.hypot(f - a, h - z) - R, 0); x = x + .011 * np.exp(-(q / .075) ** 2) * (1 - _ss((h - z - .20) / .26))
        return x
    def lh(s, f): return .286 + .070 * _ss((.7 - f) / 1.4)      # upper edge of the light catcher over the sill
    def T(s, x, f):
        c, H, X = s.tc(f), s.hc(f), s.xc(f); t = x / X; v = np.clip(t, 0, 1); S = v ** 3 * (10 - 15 * v + 6 * v * v); o = np.maximum(t - 1, 0); return c + (H - c) * S - s.dr(f) * 9 * o * o + .008 * (_ss((x - s.xl(f)) / .050) - .55) * _ss((f - .95) / .45) * _ss((2.20 - f) / .45)      # a crease from the lamp to the foot of the screen 
    def ends(s, x, f, h):
        y = np.minimum(x / .9, 1.3); return f - s.nf(h) + .185 * y ** 2 + .235 * y ** 7, s.tf(h) - f + .070 * y ** 2 + .15 * y ** 8
    def F(s, P):
        x, f, h = np.abs(P[..., 0]), P[..., 1], P[..., 2]; n, t = s.ends(x, f, h); w = s.W(f, h); kb = .10 * (1 - _ss((h - .70) / .12)) + .022
        a = _smax(_smax(_smax(h - s.T(x, f), x - w, s.kt(f)), n, .065), t, kb)                                       # body: top and side, cut off by nose and tail
        q = _pos(h - .88, .03); c = _smax(_smax(h - s.rc(f) + s.cr(f) * x * x, (x - s.cb(f) + .48 * q + .55 * q * q) * .88, s.kr(f)), np.maximum(n, t) + .05, .05)
        return _smin(a, c, s.ku(f))
    def N(s, P, e=.0012):
        P = np.asarray(P, float); g = np.stack([s.F(P + d) - s.F(P - d) for d in np.eye(3) * e], -1); return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-12)
    def cast(s, O, D, t0, t1, it=26):
        """First surface along rays from inside to outside (F grows along the way)."""
        O, D = np.broadcast_arrays(np.asarray(O, float), np.asarray(D, float)); a, b = np.full(len(O), float(t0)), np.full(len(O), float(t1))
        for _ in range(it): m = (a + b) / 2; g = s.F(O + D * m[:, None]) < 0; a, b = np.where(g, m, a), np.where(g, b, m)
        return O + D * ((a + b) / 2)[:, None]
    # --- the two charts. ring: s runs from the middle of the nose (0) round the right side to the middle of the tail
    IX, IF, OF = .52, 1.72, .40                                 # spine of the ring: a rectangle, its corners fanned out with nominal radius OF
    def ring(s, p):
        p = np.asarray(p, float); u, h = p[:, 0], p[:, 1]; q = math.pi / 2 * s.OF; a, b, c, d = s.IX, s.IX + q, s.IX + q + 2 * s.IF, s.IX + 2 * q + 2 * s.IF
        t1 = np.clip((u - a) / s.OF, 0, math.pi / 2); t2 = np.clip((u - c) / s.OF, 0, math.pi / 2); th = t1 + t2; O = np.stack([np.where(u < a, u, np.where(u > d, s.IX - (u - d), s.IX)), np.where(u < b, s.IF, np.where(u > c, -s.IF, s.IF - (u - b))), h], 1); D = np.stack([np.sin(th), np.cos(th), 0 * th], 1); P = s.cast(O, D, 0, .75); i = np.flatnonzero((h > .86) & (u > b + 3.0))
        if len(i):                                              # the tail lip stands higher than the deck before it: come from outside
            t = np.full(len(i), .75); go = np.ones(len(i), bool)
            while go.any() and t.max() > 0: j = np.flatnonzero(go); t[j] -= .005; go[j[(s.F(O[i[j]] + D[i[j]] * t[j, None]) < 0) | (t[j] <= 0)]] = False
            P[i] = s.cast(O[i] + D[i] * np.maximum(t, 0)[:, None], D[i], 0, .006, 12)
        return P
    SE = 2 * .52 + math.pi * .40 + 4 * 1.72 - 2 * 1.72
    def to_ring(s, P):
        x, f = P[:, 0], P[:, 1]; q = math.pi / 2 * s.OF; b = s.IX + q; c = b + 2 * s.IF; dx, a1, a2 = x - s.IX, f - s.IF, -s.IF - f
        u = np.where(a1 > 0, np.where(dx > 0, s.IX + s.OF * np.arctan2(np.maximum(dx, 0), np.maximum(a1, 1e-9)), x), np.where(a2 > 0, np.where(dx > 0, c + s.OF * np.arctan2(np.maximum(a2, 1e-9), np.maximum(dx, 1e-9)), c + q - dx), b + s.IF - f)); return np.stack([u, P[:, 2]], 1)
    def top(s, p):
        p = np.asarray(p, float); x, f = p[:, 0], p[:, 1]; T = s.T(np.abs(x), f); z = np.full(len(p), .42); lip = f < -1.60; todo = lip.copy()
        for d in (.075, .060, .048, .038, .030, .023, .017, .012, .008): i = np.flatnonzero(todo); ok = s.F(np.stack([x[i], f[i], T[i] - d], 1)) < 0; z[i] = T[i] - d; todo[i[ok]] = False          # start inside the lip, not in the bumper below it
        return s.cast(np.stack([x, f, z], 1), [[0, 0, 1.]], 0, 1.1)
    def to_top(s, P): return P[:, :2]
    # plain views: (x,h) from the front or rear, (f,h) from the side, (x,f) from above -> points on the skin
    def front(s, q): q = np.asarray(q, float); return s.cast(np.stack([q[:, 0], np.full(len(q), 1.3), q[:, 1]], 1), [[0, 1., 0]], 0, 1.2)
    def rear(s, q): q = np.asarray(q, float); return s.cast(np.stack([q[:, 0], np.full(len(q), -1.5), q[:, 1]], 1), [[0, -1., 0]], 0, 1.0)
    def side(s, q): q = np.asarray(q, float); return s.cast(np.stack([np.full(len(q), .15), q[:, 0], q[:, 1]], 1), [[1., 0, 0]], 0, 1.0)
def _thin(P, N, L=.11, a=6., closed=True):
    """Drop points of a dense line where it runs straight and the skin under it is flat."""
    keep = [0]; co = math.cos(math.radians(a)); n = len(P)
    for i in range(1, n):
        j = keep[-1]
        if i == n - 1 or np.linalg.norm(P[i + 1] - P[j]) > L or N[i + 1] @ N[j] < co: keep.append(i); continue
        d = P[i + 1] - P[j]; l = np.linalg.norm(d); q = P[j + 1:i + 1] - P[j]
        if l < 1e-9 or np.linalg.norm(q - np.outer(q @ d / l / l, d), axis=1).max() > .0007: keep.append(i)
    return np.array(keep if not closed else keep)
class Draw:
    """Regions in plain views, thrown on the skin and cut into its two charts."""
    def __init__(s, sk, q=1.):
        s.k, s.q, s.R, s.T, s.m = sk, q, [], [], Mesh(); s.lr, s.lt = [], []; U = np.linspace(0, sk.SE, 700); H = np.linspace(.36, .985, 129)
        P = sk.ring(np.array([(u, h) for u in U for h in H])); nz = np.where((np.abs(sk.F(P)) < 1e-3) & (P[:, 2] < sk.T(np.abs(P[:, 0]), P[:, 1]) + .010), sk.N(P)[:, 2], 1).reshape(len(U), -1); hs = []
        for u, r in zip(U, nz):                  # the seam runs where the skin has turned up; at the tail it follows the outer edge of the lip
            v = sk.SE - u; lim = .60 - .28 * (1 - _ss((v - .74) / .22)); up = r > lim; i = len(H) - 1 - int(np.argmax(~up[::-1])) if v < 1.7 else int(np.argmax(up)) - 1; i = min(max(i, 0), len(H) - 2); t = (lim - r[i]) / max(r[i + 1] - r[i], 1e-6); hs.append(H[i] + (H[i + 1] - H[i]) * min(max(t, 0), 1))
        s.hs = CubicSpline(U, gaussian_filter1d(np.array(hs), 3, mode='nearest'))
    def lift(s, P, view): k = s.k; return getattr(k, view)(np.asarray(P, float))
    def add(s, P3, part, col, on, **kw):
        for c in on: (s.R if c == 'r' else s.T).append(Reg((s.k.to_ring if c == 'r' else s.k.to_top)(P3), part, col, **kw))
    def reg(s, view, P, part, col, r=0., n=4, on=None, **kw):
        q = dens(rnd(P, r, n), .010); P3 = s.lift(q, view); i = _thin(P3, s.k.N(P3)); c = {'ring': 'r', 'top': 't'}.get(view)
        if c and (on or c) == c: (s.R if c == 'r' else s.T).append(Reg(q[i], part, col, **kw))       # already drawn in the chart itself
        else: s.add(P3[i], part, col, on or 'r', **kw)
    def path(s, view, P, n=60, smooth=True):
        P = spl(P, n) if smooth and len(P) > 2 else dens(P, .012, False); P3 = s.lift(P, view); P3 = P3[np.abs(s.k.F(P3)) < 1e-3]; return P3, s.k.N(P3)
    def gap(s, view, P, w=.0042, col=GAP, part='matte', smooth=True, n=70, on=None, depth=0.):
        P3, N = s.path(view, P, n, smooth); T = np.gradient(P3, axis=0); B = np.cross(N, T); B /= np.linalg.norm(B, axis=1)[:, None]; on = on or ('t' if view == 'top' else 'r'); d = P3[:, 2] - s.hs(s.k.to_ring(P3)[:, 0])
        for c in on:                                            # each chart takes the stretch on its own side of the seam
            z = np.ones(len(P3), bool) if len(on) < 2 else d > -.012 if c == 't' else d < .012
            if z.sum() > 2: a, b, n_ = P3[z] + B[z] * w / 2, P3[z] - B[z] * w / 2, N[z]; i = _thin(P3[z], n_, .10, 7, False); s.add(np.concatenate([a[i], b[i][::-1]]), part, col, c, depth=depth)
    def bar(s, part, P3, N, w, t, lift, col, side=None, ends=True, m=None):
        """A solid strip that follows a line on the skin: outer face `lift` off the skin, w wide, t thick."""
        m = m or s.m; T = np.gradient(P3, axis=0); B = np.cross(N, T); B /= np.linalg.norm(B, axis=1)[:, None]; w = np.broadcast_to(w, (len(P3),))[:, None]; o = P3 + N * lift; a, b = o + B * w / 2, o - B * w / 2; c, d = b - N * t, a - N * t; side = col if side is None else side
        for A, C, k in ((a, b, col), (b, c, side), (d, a, side)): m.quads(part, np.stack([A[:-1], C[:-1], C[1:], A[1:]], 1), k, 40)
        if ends: m.quads(part, [[a[0], d[0], c[0], b[0]], [a[-1], b[-1], c[-1], d[-1]]], side, 0)
    def cells(s, fn, dom, a=7., big=.13, small=.011):
        """Points of a quadtree that splits until the skin turns less than a degrees across a cell."""
        g = Polygon(dom); x0, y0, x1, y1 = g.bounds; C = np.array([(x, y) for x in np.arange(x0 + big / 2, x1 + big, big) for y in np.arange(y0 + big / 2, y1 + big, big)]); h = big; out = []; g = g.buffer(.02); import shapely as sh
        while len(C):
            C = C[sh.dwithin(g, sh.points(C), h * .7)] if hasattr(sh, 'dwithin') else C; K = np.array([(0, 0), (-1, -1), (1, -1), (1, 1), (-1, 1)]) * h / 2
            N = s.k.N(fn((C[:, None] + K).reshape(-1, 2))).reshape(-1, 5, 3); c = fn(C); co = np.cos(np.radians(a * np.where(c[:, 1] < -1.90, .50, np.where((c[:, 1] < -1.45) | (c[:, 0] > .45) & (c[:, 1] < .3) & (c[:, 2] > .85) & (c[:, 2] < .97), .62, 1.)))); bad = np.min([(N[:, i] * N[:, j]).sum(1) for i, j in ((0, 1), (0, 2), (0, 3), (0, 4), (1, 3), (2, 4))], 0) < co; go = bad & (h > small * 1.5)
            out.append(np.column_stack([C[~go], np.full((~go).sum(), h)])); C = (C[go][:, None] + K[1:] / 2).reshape(-1, 2); h /= 2
        return np.concatenate(out)
    def cut(s, fn, dom, regs, lines=(), a=7., big=.13, small=.011, keep=None):
        m = s.m; regs = [Reg(dom, 'gloss', PAINT)] + regs; V, E = [], []
        def loop(P, closed): n0 = len(V); V.extend(P); k = len(P); E.extend([(n0 + i, n0 + (i + 1) % k) for i in range(k if closed else k - 1)])
        for r in regs: loop(r.poly, True)
        for l in lines: loop(l, False)
        A = np.array(V); e = np.array(E); p, q = A[e[:, 0]], A[e[:, 1]]; L = np.linalg.norm(q - p, axis=1); S = np.concatenate([p[i] + (q[i] - p[i]) * np.linspace(0, 1, max(2, int(L[i] / .006)))[:, None] for i in range(len(p))])
        from scipy.spatial import cKDTree
        C = s.cells(fn, dom, a, big, small); C = C[cKDTree(S).query(C[:, :2])[0] > np.minimum(C[:, 2] * .42, .03)]; V = V + list(C[:, :2])
        v, _, F, *_ = delaunay_2d_cdt([tuple(p) for p in V], E, [], 0, 1e-5); v = np.array([tuple(p) for p in v]); F = np.array(F); c = v[F].mean(1); own = np.full(len(F), -1)
        for i, r in enumerate(regs): own[shapely.contains_xy(r.g, c[:, 0], c[:, 1]) & ((own >= 0) | (i == 0))] = i
        F, own = F[own >= 0], own[own >= 0]; P0 = fn(v); Nv = s.k.N(P0); t = P0[F]; cr = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ok = np.linalg.norm(cr, axis=1) > 1e-8; F, own, cr = F[ok], own[ok], cr[ok]; fl = (cr * Nv[F].mean(1)).sum(1) < 0; F[fl] = F[fl][:, ::-1]
        P0, N = P0[F], Nv[F]; dep = np.array([r.depth for r in regs])[own]; P = P0.copy()
        for i in np.flatnonzero(dep): r = regs[own[i]]; P[i] = P0[i] + dep[i] * (np.array(r.dirn, float) if r.dirn is not None else -N[i])
        if keep is not None:
            for i, r in enumerate(regs):
                z = own == i
                if r.part is None or r.part == 'glass' or not z.any(): continue
                k = keep(P0[z].mean(1)); m.add('matte', (P0[z][k] - N[z][k] * .016)[:, ::-1], -N[z][k][:, ::-1], LINER)
            return
        em = {(f[k], f[(k + 1) % 3]): (i, k) for i, f in enumerate(F.tolist()) for k in range(3)}; W = {}
        for (x, y), (i, k) in em.items():
            j = em.get((y, x)); dj = dep[j[0]] if j else 0
            if j is None: continue                             # the rim of the drawing: the middle of the car or the seam
            if dep[i] - dj < 1e-6 or regs[own[i]].part is None or (j and regs[own[j[0]]].part is None): continue
            k2 = (k + 1) % 3; A, B = P0[i, k], P0[i, k2]
            if j and dj: A, B = P[j[0], (j[1] + 1) % 3], P[j[0], j[1]]
            r = regs[own[i]] if abs(dep[i]) >= abs(dj) else regs[own[j[0]]]; W.setdefault(id(r), (r, []))[1].append([A, B, P[i, k2], P[i, k]])
        for r, Q in W.values():
            Q = np.array(Q); part = r.part if r.part != 'glass' else 'gloss'; col = r.wall if r.wall is not None else r.col; fz = np.cross(Q[:, 1] - Q[:, 0], Q[:, 3] - Q[:, 0]); up = (fz[:, 2] > .5 * np.linalg.norm(fz, axis=1)) & (r.depth >= .06)
            if up.any():                                        # the sill of a deep intake lies in shade: it looks outward and at the road too
                o = Q[up][:, :2].mean(1) - Q[up][:, 2:].mean(1); o[:, 2] = 0; o = o / np.maximum(np.linalg.norm(o, axis=1), 1e-9)[:, None] * .95 - [0, 0, .31]; [m.add(part, Q[up][:, j], np.repeat(o[:, None], 3, 1), dim(col, .6)) for j in ((0, 1, 2), (0, 2, 3))]
            m.quads(part, Q[~up], col, 35)
        for i, r in enumerate(regs):
            z = own == i
            if r.part and z.any():
                n = N[z]
                if r.part == 'matte' and r.depth > .02: n = n * [1, 1, .2] + [0, 0, -.9]; n /= np.linalg.norm(n, axis=-1, keepdims=True)      # the back of an intake sees the road, not the sky
                m.add(r.part, P[z], n, r.col)
    def outline(s, bottom):
        k = s.k; U = np.linspace(0, k.SE, 1600); low = np.stack([U, bottom(U)], 1); up = np.stack([U, s.hs(U)], 1); out = []
        for q in (low, up): P = k.ring(q); out.append(q[_thin(P, k.N(P), .10, 5, False)])
        mid = lambda u, a, b: (lambda q: q[_thin(k.ring(q), k.N(k.ring(q)), .10, 5, False)][1:-1])(np.stack([np.full(80, u), np.linspace(a, b, 80)], 1))
        lo, up = out; dr = np.concatenate([lo, mid(k.SE, lo[-1, 1], up[-1, 1]), up[::-1], mid(0, up[0, 1], lo[0, 1])]); E3 = k.ring(up); E3[0, 0] = E3[-1, 0] = 0; c = np.stack([np.zeros(500), np.linspace(E3[-1, 1], E3[0, 1], 500)], 1); C3 = k.top(c); c = c[_thin(C3, k.N(C3), .10, 5, False)][1:-1]
        return dr, np.concatenate([E3[:, :2], c])
INK, CARBON, MESH, SATIN = lin('#0a0b0d'), lin('#16181b'), lin('#0d0e10'), lin('#2a2d31')
CALIPER, CUT = lin('#ee7424'), lin('#a9aeb4')
def _rail(P, r, n=6): """Open path with rounded corners"""; q = rnd(P, [0] + [r] * (len(P) - 2) + [0], n); return q
def coupe_wheel(r, w, k=.795, face=CUT, dark=lin('#1a1c1f'), part='wheels', disc=.60, n=48):
    """Forged wheel: nine slim blades that lean with the turning direction, each with a short second arm to the rim; faces cut bright on one side, open to a drilled disc."""
    m = Mesh(); hw = w / 2; R = r * k; ty = TYRE
    lathe(m, part, [(-hw + .012, R + .004), (-hw, r * .87), (-hw + .010, r * .955), (-hw + .032, r * .992), (-hw * .52, r), (-hw * .52, r - .006), (-hw * .44, r - .006), (-hw * .44, r), (hw * .44, r), (hw * .44, r - .006), (hw * .52, r - .006), (hw * .52, r), (hw - .030, r * .992), (hw - .010, r * .958), (hw - .001, r * .905), (hw, r * .868), (hw - .004, r * .835), (hw - .010, R + .005)], n,
          [ty, ty, ty, ty, ty, dim(ty, .4), ty, ty, ty, dim(ty, .4), ty, ty, ty, dim(ty, 1.15), dim(ty, 1.3), ty, dim(ty, .8)], smooth=48)
    lathe(m, part, [(hw - .010, R + .006), (hw - .003, R + .003), (hw - .003, R - .004), (hw - .008, R - .008), (hw - .030, R - .014), (-hw + .03, R - .020)], n, [dark, face, dark, dark, dim(dark, .7)], smooth=40)
    lathe(m, part, [(-hw + .03, R - .02), (-hw + .03, 0)], 16, dim(BLACK, .5), smooth=0); lathe(m, part, [(-hw + .02, 0), (-hw + .012, R + .004)], 16, BLACK, smooth=0)
    xd = -.012; D = r * disc; lathe(m, part, [(xd - .032, D), (xd - .020, D), (xd - .012, D), (xd, D), (xd, D * .60), (xd + .004, D * .58), (xd + .026, D * .50), (xd + .026, 0)], 40, [dim(DISC, .5), dim(DISC, .22), dim(DISC, .5), dim(DISC, .8), dim(DISC, .5), dim(BLACK, 1.2), dim(BLACK, 1.2)], smooth=25)
    holes = [(q, t * 2 * math.pi / 18 + j * .12) for j, q in enumerate((.68, .77, .86, .94)) for t in range(18)]
    m.tris(part, [[(xd + .0008, D * q * math.sin(t) + .0052 * math.sin(b), D * q * math.cos(t) + .0052 * math.cos(b)) for b in (z, z + 2.09, z + 4.19)] for q, t in holes for z in (0, 1.05)], dim(DISC, .16), 0)
    # blades
    x_face = lambda q: hw - .012 - .040 * np.clip(1 - q, 0, 1) ** 1.3
    def blade(T, wd, th=.030):       # T: list of (radius share, angle)
        q = np.array(T); c = np.stack([q[:, 0] * R * np.sin(q[:, 1]), q[:, 0] * R * np.cos(q[:, 1])], 1); d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; b = np.stack([d[:, 1], -d[:, 0]], 1); x = x_face(q[:, 0]); wd = np.asarray(wd)[:, None]; col = lambda dx, off: np.column_stack([x - dx, c + b * wd * off])
        A, B, C, D_, E_, F_ = col(.007, -.5), col(0, -.30), col(0, .42), col(.004, .5), col(th, .36), col(th, -.36)
        for p, q_, cc in ((A, B, dark), (B, C, face), (C, D_, face), (D_, E_, dim(dark, .8)), (E_, F_, dim(dark, .4)), (F_, A, dim(dark, .8))): m.quads(part, np.stack([p[:-1], q_[:-1], q_[1:], p[1:]], 1), cc, 30)
    for i in range(9):
        a = i * 2 * math.pi / 9; s = np.linspace(0, 1, 7); q = .16 + .825 * s; an = a + .34 * s ** 1.5; blade(np.stack([q, an], 1), np.interp(s, [0, .25, 1], [.025, .0175, .0200]))
        s = np.linspace(0, 1, 5); q = .56 + .425 * s; an = a + .34 * ((q - .16) / .825) ** 1.5 + .30 * s ** 1.15; blade(np.stack([q, an], 1), np.interp(s, [0, 1], [.010, .0155]), .024)
    x0 = float(x_face(np.array(.16))); lathe(m, part, [(x0 - .032, R * .215), (x0 - .004, R * .205), (x0 + .002, R * .185), (x0 + .002, R * .125), (x0 - .004, R * .118), (x0 - .002, R * .10), (x0 + .001, 0)], 32, [dark, dark, dark, INK, CALIPER, INK], smooth=35)
    for i in range(5): t = i * 2 * math.pi / 5 + .3; lathe(m, part, [(0, .0075), (.007, .0065), (.007, 0)], 6, dim(face, .55), shift((x0 + .001, R * .158 * math.sin(t), R * .158 * math.cos(t))))
    return m
def coupe_caliper(r, disc, a0, w=.052):
    """Six-piston clamp over the disc edge; it does not turn with the wheel (part 'caliper')."""
    m = Mesh(); D = r * disc; A = np.linspace(a0 - .42, a0 + .42, 9); ring_ = lambda q: [(q * math.sin(t), q * math.cos(t)) for t in A]; out = ring_(D * 1.07); inn = ring_(D * .72)[::-1]
    P = rnd(out + inn, .012, 2); extrude(m, 'caliper', P, -.012 - .045, .012, CALIPER, 25); P = rnd(ring_(D * 1.0) + ring_(D * .80)[::-1], .014, 2); extrude(m, 'caliper', P, .010, .019, CALIPER, 25); return m
def coupe():
    k = Shell(); s = Draw(k); g, mt = 'gloss', 'matte'; SE = k.SE; m = s.m; v_ = lambda P: [(SE - a, h) for a, h in P]
    bot = _crv((0, .118), (1.3, .122), (SE - 1.9, .128), (SE - 1.25, .150), (SE - .9, .165), (SE, .165), g=.05)
    # ---------- the graphics, front
    ring = s.k; R_ = lambda P, *a, **q: s.reg('ring', P, *a, **q)
    # one dark shape each side: a lamp slot that turns down at the corner and opens into a deep air intake
    R_([(.43, .478), (.415, .512), (.76, .543), (1.10, .586), (1.180, .580), (1.120, .200), (1.085, .176), (.720, .176), (.700, .205), (.735, .255), (.955, .350), (1.010, .385), (1.030, .470), (.975, .488)], g, INK, [.004, .004, .3, .02, .015, .02, .02, .015, .012, .02, .05, .03, .04, .08], depth=.034, wall=dim(INK, .8))
    R_([(.752, .200), (.770, .240), (.975, .328), (1.075, .372), (1.090, .345), (1.066, .200)], mt, MESH, .010, depth=.110, wall=CARBON)
    P, N = s.path('ring', _rail([(.432, .5035), (.76, .5325), (1.095, .5745), (1.146, .5695), (1.104, .385)], .035, 5), smooth=False); s.bar('lamps', P, N, .0085, .010, -.004, DRL, LAMP)
    for i in range(3):                                      # three low, wide lens blocks under the line
        u = .640 + i * .118; P, N = s.path('ring', [(u, .4930 + i * .009), (u + .090, .4995 + i * .009)], smooth=False); s.bar(g, P, N, .030, .02, -.012, SATIN); s.bar('lamps', P, N, .019, .004, -.0095, lin('#e9f1f8'))
    P, N = s.path('ring', [(.745, .216), (1.092, .292)], smooth=False); s.bar(mt, P, N, .008, .060, -.020, CARBON)
    R_([(-.3, .176), (.600, .176), (.632, .222), (.545, .286), (-.3, .286)], mt, dim(MESH, .7), [0, .012, .012, .02, 0], depth=.120, wall=CARBON)
    P, N = s.path('ring', [(0, .233), (.6235, .233)], smooth=False); s.bar(g, P, N, .0065, .012, -.012, lin('#5a5f66'), INK, ends=False)
    R_([(-.3, .05), (-.3, .152), (.62, .152), (1.16, .160), (1.62, .172), (1.62, .05)], g, CARBON, 0)
    s.gap('ring', [(1.165, .585), (1.24, .640), (1.36, .690)], .0040, on='rt')
    s.gap('top', [(0, 2.000), (.30, 1.985), (.50, 1.90), (.565, 1.76), (.585, 1.5), (.610, 1.25), (.660, 1.02)], .0040)
    # ---------- flank
    skirt = lambda f: .170 + .055 * _ss((.2 - f) / .9)
    X = np.linspace(.93, -.86, 14); s.reg('side', [(x, .06) for x in (-.86, .93)] + [(x, float(skirt(x))) for x in X], g, CARBON, 0)
    s.reg('side', [(-.585, .705), (-.655, .725), (-.785, .39), (-.765, .315), (-.715, .325)], mt, MESH, [.02, .012, .03, .012, .02], depth=.060, wall=INK)                 # intake in front of the rear wheel
    s.reg('side', [(.905, .60), (.862, .60), (.842, .43), (.865, .30), (.885, .30), (.872, .44)], mt, MESH, .008, depth=.035, wall=INK)                                   # outlet behind the front wheel
    d1 = [(.575, float(skirt(.57)) + .012), (.600, .34), (.625, .55), (.634, .72), (.632, .800), (.622, .858)]; d2 = [(-.545, float(skirt(-.54)) + .012), (-.565, .34), (-.590, .55), (-.600, .74), (-.640, .85), (-.700, .912)]
    for q in (d1, d2): s.gap('side', q, on='rt')
    s.gap('side', [(x, float(skirt(x)) + .012) for x in np.linspace(.575, -.545, 12)])
    h0 = .742; s.reg('side', [(-.33, h0 - .012), (-.33, h0 + .010), (-.545, h0 + .018), (-.545, h0 - .004)], mt, GAP, .010); s.reg('side', [(-.334, h0 - .0085), (-.334, h0 + .0065), (-.541, h0 + .0145), (-.541, h0 - .0005)], g, PAINT, .008)
    # ---------- glasshouse
    zt = lambda f: float(np.interp(f, *ZT)); fs = np.linspace(.92, -1.45, 66)
    lo = lambda f: float(np.interp(f, [-1.40, -.9, -.3, .7], [.985, .936, .890, .866]))
    roofl = []                                              # upper edge of the side windows: where the roof turns over
    for f in fs: h = np.linspace(lo(f) + .025, 1.29, 120); p = k.side(np.stack([np.full(120, f), h], 1)); n = k.N(p); i = int(np.argmax((n[:, 2] > .60 + .06 * _ss((f + .10) / .20)) | (p[:, 0] < .22))); roofl.append(h[i] if i else lo(f) + .03)
    roofl = gaussian_filter1d(np.array(roofl), 2); ZT = (fs[::-1], roofl[::-1])
    band = [(f, zt(f) - .004) for f in np.linspace(.84, -1.10, 30)] + [(-1.36, lo(-1.36) + .012)] + [(f, lo(f)) for f in np.linspace(-1.36, .90, 16)]
    # windscreen and the black band that ties it to the side windows
    xe = lambda f, d=0.: float(np.interp(f, *XE)) - d; F = np.linspace(1.00, -1.75, 76); Xs = []
    for f in F: x = np.linspace(.2, .85, 120); p = k.top(np.stack([x, np.full(120, f)], 1)); n = k.N(p); i = int(np.argmax(np.abs(n[:, 0]) > .52 + .10 * _ss((f + .02) / .20))); Xs.append(x[i])
    XE = (F[::-1], gaussian_filter1d(np.array(Xs), 2)[::-1])
    s.reg('top', [(-.3, .985), (.0, .985), (.30, .962), (.54, .900), (.712, .800), (.60, .10), (.50, -.10), (.40, -.135), (-.3, -.150)], g, INK, 0)
    s.reg('side', band, g, INK, 0, on='t')
    fb = np.linspace(.88, .02, 18); xb = k.side(np.stack([fb, [lo(f) for f in fb]], 1))[:, 0]; s.reg('top', [(.35, .90), (.62, .885)] + list(zip(xb, fb)) + [(xe(.02) + .035, -.02), (xe(-.1) - .02, -.125), (.35, -.135)], g, INK, 0)      # the pillars belong to the glass: one dark visor
    s.reg('top', [(-.3, .935), (0, .935), (.30, .913), (.53, .852), (.672, .760)] + [(xe(f, .012), f) for f in np.linspace(.64, -.02, 10)] + [(.44, -.085), (-.3, -.105)], 'glass', GLASS, [0, 0, .1, .06, .05] + [0] * 9 + [.05, .05, 0], depth=.003)
    dl = [(f, zt(f) - .011) for f in np.linspace(.60, -.664, 18)] + [(-.690, lo(-.70) + .016)] + [(f, lo(f) + .016) for f in np.linspace(-.66, .60, 9)]; s.reg('side', dl, 'glass', GLASS, [.02] + [0] * 16 + [.02, .02] + [0] * 8 + [.03], on='t', depth=.003)
    s.reg('side', [(f, zt(f) - .014) for f in np.linspace(-.700, -.93, 6)] + [(-1.00, lo(-1.0) + .016), (-.726, lo(-.72) + .016)], 'glass', GLASS, .012, on='t', depth=.003)
    # a dark spine: roof panel, rear window and engine cover in one shape that narrows to the tail
    rw = lambda d, a, b, n=10: [(xe(f, d), f) for f in np.linspace(a, b, n)]; sp = lambda f: float(np.interp(f, [-2.0, -1.5, -1.0, -.2], [.085, .072, .056, .050]))
    s.reg('top', [(-.3, -.16), (.40, -.145)] + [(xe(f, sp(f)), f) for f in np.linspace(-.17, -1.93, 24)] + [(.27, -2.000), (-.3, -2.005)], g, INK, [0, .03] + [0] * 23 + [.02, .03, 0], depth=.0015, wall=GAP)
    s.gap('top', [(0, -.905), (.30, -.900), (xe(-.88, .058), -.88)], .005, on='t', smooth=False); s.gap('top', [(0, -.185), (xe(-.185, .06), -.180)], .004, on='t', smooth=False)
    s.reg('top', [(-.3, -.940), (0, -.940), (.34, -.930)] + rw(.085, -.965, -1.47, 7) + [(-.3, -1.485)], 'glass', GLASS, [0, 0, .04] + [0] * 6 + [.03, 0], depth=.003)
    s.gap('top', [(0, -1.520), (xe(-1.50, .085), -1.505)], .004, on='t', smooth=False)                                            # engine cover: plain
    # ---------- tail
    s.gap('top', [(.0, -2.075), (.62, -2.068), (.74, -2.040), (.83, -1.985)], .006, on='t', smooth=False)
    R_(v_([(-.3, .722), (.50, .722), (.72, .640), (1.000, .610), (1.085, .625), (1.125, .800), (1.110, .842), (.96, .866), (.70, .866), (-.3, .852)]), g, INK, [0, .06, .06, .05, .02, .02, .02, .05, .1, 0], depth=.034, wall=dim(INK, .8))
    P, N = s.path('ring', v_(_rail([(.505, .812), (.60, .842), (.99, .846), (1.085, .826), (1.045, .655), (.745, .672)], .035, 6)), smooth=False); s.bar('lamps', P, N, .0095, .012, -.005, REDHI, RED)       # one line bent into a hook
    P, N = s.path('ring', v_(_rail([(.660, .806), (.975, .812), (1.046, .798), (1.014, .690), (.800, .704)], .026, 6)), smooth=False); s.bar('brake', P, N, .0190, .022, -.012, REDHI, REDLO)      # and the brake light: the same hook, broader, set deep inside the first
    for h in (.785,): P, N = s.path('ring', v_([(0, h), (.50, h)]), smooth=False); s.bar(mt, P, N, .006, .026, -.012, SATIN, ends=True)
    P, N = s.path('ring', v_([(-.0, .886), (.12, .886)]), smooth=False); s.bar('brake', P, N, .008, .006, .0015, REDHI, ends=True)
    R_(v_([(-.3, .478), (.205, .478), (.225, .652), (-.3, .652)]), g, PAINT, [0, .025, .025, 0], depth=.014)
    s.gap('ring', v_([(1.19, .845), (1.30, .74), (1.42, .60)]), .0042, on='r')
    R_(v_([(.985, .585), (1.040, .600), (1.115, .315), (1.075, .285), (1.00, .375)]), mt, MESH, .014, depth=.045, wall=INK)
    R_(v_([(-.3, .438), (.60, .438), (.70, .412), (.86, .325), (1.02, .240), (1.30, .205), (1.30, .05), (-.3, .05)]), g, CARBON, [0, .05, .06, .1, .05, 0, 0, 0])
    R_(v_([(-.3, .192), (.650, .192), (.610, .290), (-.3, .290)]), mt, MESH, [0, .012, .02, 0], depth=.110, dirn=(0, 1, 0), wall=CARBON)
    for x in (0, .155, .31, .465): P, N = s.path('ring', v_([(x, .190), (x, .292)]), smooth=False); s.bar(g, P, N, .008, .100, -.003, CARBON)
    xq, hq = .345, .382; o = lambda a, b, n=5: rnd([(xq - a, hq - b), (xq + a, hq - b), (xq + a, hq + b), (xq - a, hq + b)], b * .85, n); R_(v_(o(.092, .040)), None, MESH, 0)
    P, N = s.path('ring', v_([(.80, .478), (.965, .486)]), smooth=False); s.bar('lamps', P, N, .008, .004, .001, REDLO)
    yq = float(k.ring(np.array([[SE - xq, hq]]))[0, 1])     # exhausts: a thick lip, a dark bore
    for (a0, b0, y0), (a1, b1, y1), c in (((.092, .040, yq + .02), (.092, .040, yq - .004), CARBON), ((.092, .040, yq - .004), (.086, .034, yq - .010), CARBON), ((.086, .034, yq + .010), (.086, .034, yq - .012), lin('#8b9096')), ((.086, .034, yq - .012), (.080, .028, yq - .013), lin('#aeb3b8')), ((.080, .028, yq - .013), (.078, .026, yq + .16), dim(BLACK, .7))):
        A, B = np.array([(p[0], y0, p[1]) for p in o(a0, b0)]), np.array([(p[0], y1, p[1]) for p in o(a1, b1)]); Q4 = np.stack([A, np.roll(A, -1, 0), np.roll(B, -1, 0), B], 1); C = Q4.mean(1); nn = np.cross(Q4[:, 1] - Q4[:, 0], Q4[:, 2] - Q4[:, 0]); inn = a0 != .092 and y1 > y0 or (a0, y0) == (.092, yq + .02); out = (C - [xq, 0, hq]) * [1, 0, 1]
        s.m.quads(g, Q4 if (nn * out).sum(1).mean() > 0 else Q4[:, ::-1], c, 40) if not inn else s.m.quads(mt if a0 < .085 else g, Q4 if (nn * out).sum(1).mean() < 0 else Q4[:, ::-1], c, 40)
    s.m.quads(mt, [[(xq - .1, yq + .15, hq - .05), (xq + .1, yq + .15, hq - .05), (xq + .1, yq + .15, hq + .05), (xq - .1, yq + .15, hq + .05)]], dim(BLACK, .3), 0)
    # ---------- arches, then cut both charts
    for a, z, r in k.arch: s.R.append(Reg(circle((k.IX + math.pi / 2 * k.OF + k.IF - a, z), r + .006, 64), None, None))
    dr, dt = s.outline(lambda u: bot(u)); s.seam_top = dt
    f = np.linspace(.84, -.76, 40); s.cut(k.ring, dr, s.R, lines=[np.stack([k.IX + math.pi / 2 * k.OF + k.IF - f, k.lh(f) - d], 1) for d in (-.006, .008, .025, .042, .056)], a=7.5, small=.012); val = []                                               # guide lines along the valley between cabin and haunch, so that the tight curve there is meshed cleanly
    for f in np.arange(.50, -1.70, -.045): x = np.linspace(.50, .84, 90); z = k.N(k.top(np.stack([x, np.full(90, f)], 1)))[:, 0]; val.append((x[int(np.argmax(np.diff(z) * -1))], f))
    val = np.array(val); val[:, 0] = gaussian_filter1d(val[:, 0], 1.5, mode='nearest'); s.val = val
    s.cut(k.top, dt, s.T, lines=[np.stack([k.xl(fc) + d, fc], 1) for fc in [np.linspace(1.0, 2.0, 24)] for d in (-.004, .016, .034, .054)] + [val + np.stack([c * .8 * k.ku(val[:, 1]), 0 * val[:, 1]], 1) for c in (-.9, -.45, 0, .45, 1)], a=7.5, small=.012)
    U = np.linspace(0, SE, 900); P = k.ring(np.stack([U, s.hs(U)], 1)); N = k.N(P); B = np.cross(N, np.gradient(P, axis=0)); B /= np.linalg.norm(B, axis=1)[:, None]; i = _thin(P, N, .10, 5, False); A, C, N = (P - N * .0008 + B * .004)[i], (P - N * .0008 - B * .004)[i], N[i]
    for t in ((A[:-1], C[:-1], C[1:]), (A[:-1], C[1:], A[1:])): s.m.add(g, np.stack(t, 1), np.stack([N[:-1], N[:-1] if t[1] is not C[1:] else N[1:], N[1:]], 1), PAINT)
    for i_, (a, z, r) in enumerate(k.arch):
        an = np.linspace(-.5, math.pi + .5, 61); q = np.stack([a + (r + .006) * np.cos(an), z + (r + .006) * np.sin(an)], 1); ok = q[:, 1] > .10; q, an = q[ok], an[ok]; P = k.side(q); N = k.N(P); I = np.stack([0 * an, -np.cos(an), -np.sin(an)], 1); rho = .007
        L = [(P, N)] + [((P - N * rho) + rho * (math.cos(t) * N + math.sin(t) * I), math.cos(t) * N + math.sin(t) * I) for t in (.5, 1.05, math.pi / 2)]; L.append((L[-1][0] + [-.028, 0, 0], I)); Q = lambda A, B: np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1)
        for (A, Na), (B, Nb) in zip(L, L[1:]):
            Z, M_ = Q(A, B), Q(Na, Nb); fl = (np.cross(Z[:, 1] - Z[:, 0], Z[:, 2] - Z[:, 0]) * M_.mean(1)).sum(1) < 0; Z[fl], M_[fl] = Z[fl][:, ::-1], M_[fl][:, ::-1]; [m.add(g, Z[:, j], M_[:, j], PAINT) for j in ((0, 1, 2), (0, 2, 3))]
        B = L[-1][0]; C = np.array([(b[0], a + (b[1] - a) * 1.05, z + (b[2] - z) * 1.05) for b in B]); xi = (.50, .55)[i_]; D = C.copy(); D[:, 0] = xi
        for A_, B_ in ((B, C), (C, D)): m.quads(mt, Q(A_, B_), dim(BLACK, .8), 60); 
        m.tris(mt, [[(xi, a, z), D[j], D[j + 1]] for j in range(len(D) - 1)], dim(BLACK, .5), 0)
    # mirrors: a slim wing on a blade
    M = Mesh(); K = np.array([(.772, .505, .868, .150, .020), (.800, .500, .876, .140, .020), (.835, .492, .894, .128, .026), (.866, .486, .918, .124, .046), (.895, .482, .934, .126, .064), (.940, .478, .942, .126, .070), (.985, .472, .943, .112, .062), (1.006, .468, .942, .084, .044), (1.014, .465, .941, .040, .020)]); T = np.linspace(0, 1, 26); K = PchipInterpolator(np.linspace(0, 1, len(K)), K)(T); t = np.linspace(0, 2 * np.pi, 25)[:-1]; e = lambda v, p: np.sign(v) * np.abs(v) ** p
    Rg = np.stack([np.column_stack([np.full(24, x), f + cw / 2 * e(np.cos(t), .72) * np.where(np.cos(t) < 0, .86, 1.06), h + ch / 2 * e(np.sin(t), .80)]) for x, f, h, cw, ch in K]); Q = np.stack([Rg[:-1], np.roll(Rg, -1, 1)[:-1], np.roll(Rg, -1, 1)[1:], Rg[1:]], 2).reshape(-1, 4, 3); ctr = np.repeat(((K[1:, :3] + K[:-1, :3]) / 2), 24, 0); fl = (np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]) * (Q.mean(1) - ctr)).sum(1) < 0; Q[fl] = Q[fl][:, ::-1]; M.quads(g, Q, np.where((Q.mean(1)[:, 0] < .850)[:, None], INK[None], PAINT[None]), 60)
    c = np.array((.938, .478, .942)); y = c[1] - .0560; q = rnd([(c[0] - .056, c[2] - .024), (c[0] + .050, c[2] - .022), (c[0] + .054, c[2] + .023), (c[0] - .050, c[2] + .026)], .016, 4); ct = q.mean(0); M.tris(g, [[(ct[0], y, ct[1]), (p[0], y, p[1]), (n_[0], y, n_[1])] for p, n_ in zip(q, np.roll(q, -1, 0))], lin('#74838f'), 0)
    extrude(M, 'lamps', [(c[1] + .052, c[2] - .002), (c[1] + .0665, c[2] - .002), (c[1] + .0665, c[2] + .002), (c[1] + .052, c[2] + .002)], c[0] - .03, c[0] + .040, AMBER, 0); s.m.merge(M)
    # floor: closed from lip to tail, straight along the lower edge of the skin, narrow between the wheels
    U = np.linspace(0, SE, 260); P = k.ring(np.stack([U, bot(U)], 1)); P[:, 2] += .001; P[0, 0] = P[-1, 0] = 0
    for a, z, r in k.arch: q = np.sqrt((r + .006) ** 2 - (z - .125) ** 2); w = np.abs(P[:, 1] - a) < q; P[w, 0] = .50
    C = P * [0, 1, 1]; Qf = np.stack([C[:-1], P[:-1], P[1:], C[1:]], 1); s.m.quads(mt, np.concatenate([Qf, Qf[:, ::-1] + [0, 0, .003]]), dim(BLACK, .7), 0)
    # wheels
    k2 = Mesh(); both(k2, m); s.m = m = k2; plate(m, float(k.ring(np.array([[SE, .565]]))[0, 1]) + .006, .565, -1, '0SFA000', 0, 2); coupe_cabin(s, m)
    for a, x, r, w, ds, ca in ((k.FA, .801, k.FR, .236, .60, -1.25), (k.RA, .7775, k.RR, .290, .53, 1.25)):
        W = coupe_wheel(r, w, disc=ds); W2 = Mesh(); W2.merge(W); W2.merge(coupe_caliper(r, ds, ca)); both(m, (lambda o: (o.merge(W2, shift((x, a, r))), o)[1])(Mesh()))
    return m

def coupe_seat(m, c, xf):
    """Sports seat: a hard shell with a one-piece back, side wings, quilted centre and two belt slots."""
    x, f, h = c; p = 'matte'; dk, md, st = lin('#1d1f22'), lin('#33363b'), CALIPER; back = lambda P: xf(rot('x', 19, (x, f - .235, h))(P)); r = lambda P: xf(P)
    wing = lambda X: X * np.stack([1 - .30 * _ss((X[:, 2] - .15) / .75), np.ones(len(X)), np.ones(len(X))], 1) + np.stack([0 * X[:, 0], .55 * np.abs(X[:, 0]) ** 2.4 * (1 - .75 * _ss((X[:, 2] - .1) / .6)), 0 * X[:, 0]], 1)
    blob(m, p, (x, f - .245, h + .375), (.50, .135, .86), dk, .42, 22, 14, back, wing); blob(m, p, (x, f - .222, h + .33), (.27, .125, .60), md, .35, 12, 8, back); blob(m, p, (x, f - .222, h + .70), (.20, .125, .12), md, .45, 10, 6, back)
    seat_ = lambda X: X + np.stack([0 * X[:, 0], 0 * X[:, 0], .55 * np.abs(X[:, 0]) ** 2.6], 1); blob(m, p, (x, f + .02, h - .045), (.51, .56, .15), dk, .42, 20, 9, r, seat_); blob(m, p, (x, f + .03, h - .020), (.29, .50, .13), md, .35, 12, 6, r)
    for s_ in (-1, 1): cbox(m, p, (x + s_ * .055, f - .245, h + .615), (.060, .150, .022), lin('#0a0a0b'), .006, back); tube(m, p, [back(np.array([[x + s_ * .155, f - .150, h + z]]))[0] for z in (.10, .30, .50)], .0035, st, 4, False)
    cbox(m, p, (x, f, h - .165), (.40, .46, .09), BLACK, .02, r)
def coupe_cabin(s, m):
    """Two seats and two small ones, a thin wing of a dash with a curved display, a flat-bottomed wheel. The points the game turns things about stay as they were."""
    k = s.k; mt, g = 'matte', 'gloss'; dk, md, al = lin('#1a1c1f'), lin('#2c2f33'), lin('#8d9196'); two = lambda p, Q, c: m.quads(p, [q for a in Q for q in (a, a[::-1])], c, 0)
    # inside of roof and pillars: the skin again, set in and turned round
    d2 = Draw.__new__(Draw); d2.__dict__.update(s.__dict__); d2.m = Mesh(); E = s.seam_top; no = [Reg(r.poly, 'glass', r.col) for r in s.T if r.part == 'glass']; d2.cut(k.top, E, no, a=14, big=.2, small=.05, keep=lambda c: (c[:, 2] > np.interp(c[:, 1], [-1.4, -.9, -.3, .7], [.985, .936, .890, .866]) + .002) & (c[:, 1] < .98) & ((c[:, 1] < .50) | (c[:, 0] > .60)) & (c[:, 1] > -1.60)); both(m, d2.m)
    cbox(m, mt, (0, -.40, .235), (1.50, 2.2, .03), dk, 0)
    # dash: a thin upper wing, a light line, a lower shelf
    top = rnd([(.335, .786), (.350, .764), (.56, .735), (.80, .735), (.80, .822), (.62, .832), (.43, .818)], .012, 3); extrude(m, mt, top, -.735, .735, dk, 40); extrude(m, mt, rnd([(.420, .748), (.440, .690), (.60, .655), (.80, .655), (.80, .75), (.50, .75)], .012, 3), -.735, .735, md, 40)
    for x0, x1 in ((-.735, -.615), (-.12, .735)): two('lamps', [[(x0, .372, .7575), (x1, .372, .7575), (x1, .374, .7545), (x0, .374, .7545)]], lin('#ff9a62'))
    extrude(m, mt, [(.60, .24), (.60, .70), (.80, .70), (.80, .24)], -.735, .735, dk, 0)
    # trims that close the gap from the dash to the foot of the screen and from the doors to the glass
    x_ = np.linspace(0, .70, 15); A = k.top(np.stack([x_, .965 - .40 * x_ ** 2.2], 1)) - [0, .002, .004]; B = np.column_stack([x_, np.full(15, .60), np.full(15, .832)]); B[:, 1] = np.minimum(B[:, 1], A[:, 1] - .02); q = Mesh(); q.quads(mt, np.stack([A[:-1], B[:-1], B[1:], A[1:]], 1), dk, 40)
    f_ = np.linspace(.68, -1.30, 24); lw = np.interp(f_, [-1.4, -.9, -.3, .7], [.985, .936, .890, .866]) + .012; A = k.side(np.stack([f_, lw], 1)) - [.010, 0, 0]; o_ = A[:, 0] > (.69 - .35 * _ss((.2 - f_) / .8)); A, f_, lw = A[o_], f_[o_], lw[o_]; B = np.column_stack([np.minimum(.748, A[:, 0] - .02), f_, np.minimum(lw - .05, .842)]); q.quads(mt, np.stack([A[:-1], A[1:], B[1:], B[:-1]], 1)[:, ::-1], dk, 40); both(m, q)
    # curved display in front of the driver: three dials (needle0..2 rest on the first tick), bars at both ends
    pf = lambda x: .2765 - .42 * (x + .37) ** 2; X = np.linspace(-.605, -.135, 19); z0, z1 = .792, .912
    for o, c, a, b, pr in ((0, INK, z0, z1, g), (-.0012, lin('#0b1016'), z0 + .006, z1 - .006, 'lamps')): m.quads(pr, [[(p, pf(p) + o, a), (q, pf(q) + o, a), (q, pf(q) + o, b), (p, pf(p) + o, b)] for p, q in zip(X, X[1:])], c, 40)
    m.quads(mt, [[(p, pf(p) + .012, a), (q, pf(q) + .012, a), (q, pf(q) + .012, b), (p, pf(p) + .012, b)][::-1] for p, q in zip(X, X[1:]) for a, b in ((z0, z1),)], INK, 40); m.quads(mt, [[(p, pf(p), z1), (q, pf(q), z1), (q, pf(q) + .012, z1), (p, pf(p) + .012, z1)] for p, q in zip(X, X[1:])], INK, 40); cbox(m, mt, (-.37, .315, .80), (.20, .08, .05), dk, .01)
    for i_, (x, r) in enumerate(((-.37, .046), (-.460, .034), (-.280, .034))):
        D = lambda R, t, y=.2715: (x + R * math.sin(t), y, .85 + R * math.cos(t)); T = np.linspace(-2.2, 2.2, 27); face = lambda q, c: m.quads('lamps', q, c, 0)
        face([[D(r, b), D(r, a), D(r * .955, a), D(r * .955, b)] for a, b in zip(T, T[1:])], lin('#c9d2d8')); face([[D(r * .955, b, .2718), D(r * .955, a, .2718), D(r * .80, a, .2718), D(r * .80, b, .2718)] for a, b in zip(T[-7:], T[-6:])], lin('#e0442a') if not i_ else lin('#2f6f86'))
        for j in range(9): t0 = -2.2 + j * .55; face([[D(r * .90, t0 + .03), D(r * .90, t0 - .03), D(r * .76, t0 - .03), D(r * .76, t0 + .03)]], lin('#d9dcde'))
        q = [D(r * .84, -2.2 - .03, .2705), D(r * .84, -2.2 + .03, .2705), D(r * .30, -2.2 + .10, .2705), D(r * .30, -2.2 - .10, .2705)]; m.quads(f'needle{i_}', [q, q[::-1]], lin('#ff6a3a'), 0)
    for x, s_ in ((-.545, 1), (-.192, 1)):
        for j in range(4): a = pf(x) - .0022; w = (.052, .040, .046, .030)[j]; z = .878 - j * .018; m.quads('lamps', [[(x - .024, a, z), (x - .024 + w, a, z), (x - .024 + w, a, z + .006), (x - .024, a, z + .006)]], lin('#7f98a8') if j else lin('#dfe8ee'), 0)
    # middle screen: thin, turned to the driver, a map on it
    tl = lambda P: rot('h', 9, (.03, .36, .85))(rot('x', -12, (.03, .36, .85))(np.asarray(P, float).reshape(-1, 3))); cbox(m, g, (.03, .366, .850), (.275, .010, .135), INK, .004, tl); sc = lambda x0, x1, a, b, c, o=0.: m.quads('lamps', [tl([(x0, .3602 - o, a), (x1, .3602 - o, a), (x1, .3602 - o, b), (x0, .3602 - o, b)])], c, 0)
    sc(-.100, .160, .789, .911, lin('#101a22')); [sc(-.095 + i * .001, .085, a, a + w, lin('#26404d'), .0004) for i, (a, w) in enumerate(((.812, .004), (.838, .003), (.866, .004), (.893, .003)))]; [sc(a, a + .003, .793, .907, lin('#26404d'), .0005) for a in (-.07, -.035, .035, .062)]; sc(-.004, .004, .793, .866, lin('#ff7a3c'), .0008); sc(-.07, .004, .862, .870, lin('#ff7a3c'), .0009); [sc(.098, .152, .880 - i * .030, .900 - i * .030, lin('#1f3240') if i else lin('#3d6b80'), .0004) for i in range(4)]
    # wheel: flat at the bottom, thin rim, two slim spokes and a short lower one
    w2 = lambda P: rot('x', -24, (-.37, .07, .705))(P); t = np.linspace(0, 2 * np.pi, 45); R = .170; cx, cz = R * np.sin(t), np.maximum(R * np.cos(t), -.128); q = np.stack([-.37 + cx, np.full(45, .07), .705 + cz], 1); q[:, [0, 2]] = gaussian_filter1d(q[:, [0, 2]][:-1], .8, axis=0, mode='wrap')[np.r_[0:44, 0]]
    n = 9; Tn = np.roll(q[:-1], -1, 0) - np.roll(q[:-1], 1, 0); Tn /= np.linalg.norm(Tn, axis=1)[:, None]; B = np.cross(Tn, [0, 1., 0]); b_ = np.linspace(0, 2 * np.pi, n, endpoint=False); Rg = q[:-1, None] + (np.cos(b_)[None, :, None] * B[:, None] * .0135 + np.sin(b_)[None, :, None] * np.array([0, 1., 0]) * .0165); A = np.roll(Rg, -1, 0); S_ = lambda Z: np.roll(Z, -1, 1); Q = np.stack([Rg, S_(Rg), S_(A), A], 2).reshape(-1, 4, 3); out = Q.mean(1) - np.repeat(q[:-1], n, 0); fl = (np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]) * out).sum(1) < 0; Q[fl] = Q[fl][:, ::-1]; ia = np.repeat(np.arange(44), n); mark = (ia == 0) | (ia == 43); m.quads('steer', w2(Q.reshape(-1, 3)).reshape(-1, 4, 3), np.where(mark[:, None], CALIPER[None], lin('#131416')[None]), 60)
    blob(m, 'steer', (-.37, .078, .705), (.125, .050, .095), dk, .55, 16, 8, w2); cbox(m, 'steer', (-.37, .0525, .705), (.034, .004, .014), al, .001, w2)
    for a, b, wd in (((-.37 - .05, .712), (-.37 - .163, .722), .030), ((-.37 + .05, .712), (-.37 + .163, .722), .030)): xm = (a[0] + b[0]) / 2; cbox(m, 'steer', (xm, .080, .714), (abs(a[0] - b[0]) + .02, .014, wd), md, .005, w2); cbox(m, 'steer', (xm, .0725, .714), (.052, .004, .018), al, .002, w2)
    cbox(m, 'steer', (-.37, .082, .610), (.040, .012, .090), al, .004, w2)
    for s_ in (-1, 1): cbox(m, 'steer', (-.37 + s_ * .100, .098, .745), (.055, .005, .060), al, .002, w2)       # shift paddles
    tube(m, mt, [(-.37, .10, .695), (-.37, .33, .62)], .032, dk, 10, False)
    # console, doors, seats, driver
    extrude(m, mt, rnd([(.44, .24), (.44, .690), (.30, .640), (.05, .520), (-.42, .515), (-.66, .56), (-.70, .24)], .05, 4), -.105, .105, md, 40); cbox(m, g, (0, .16, .592), (.150, .22, .008), INK, .003, rot('x', 26, (0, .16, .592))); cbox(m, mt, (0, -.02, .545), (.030, .055, .050), al, .012)
    for s_ in (-1, 1):
        cbox(m, mt, (s_ * .765, .02, .545), (.030, 1.40, .60), dk, .008); cbox(m, mt, (s_ * .765, .78, .480), (.030, .14, .47), dk, 0); cbox(m, mt, (s_ * .725, -.16, .600), (.075, .70, .050), md, .015); cbox(m, mt, (s_ * .748, .10, .745), (.010, .62, .012), al, .003); two('lamps', [[(s_ * .7485, .42, .726), (s_ * .7485, -.30, .726), (s_ * .7485, -.30, .7235), (s_ * .7485, .42, .7235)]], lin('#ff9a62'))
        coupe_seat(m, (s_ * .36, -.42, .400), lambda P: P)
        blob(m, mt, (s_ * .30, -1.02, .50), (.44, .42, .14), dk, .4, 12, 6); blob(m, mt, (s_ * .28, -1.24, .72), (.40, .12, .44), md, .4, 12, 6, rot('x', 20, (0, -1.24, .72)))
    cbox(m, mt, (0, -1.45, .905), (1.02, .34, .02), dk, .01); cbox(m, g, (0, -.02, 1.150), (.215, .022, .046), INK, .010)
    P_ = Mesh(); person(P_, (0, 0, 0), grip=(.185, .535, .345), move=True); hr = lin('#1c1613'); blob(P_, mt, (0, -.080, .790), (.178, .205, .150), hr, .9, 16, 9); cbox(P_, g, (0, .036, .728), (.128, .020, .036), INK, .008); [cbox(P_, g, (e * .073, -.010, .732), (.006, .10, .008), INK, .002) for e in (-1, 1)]; m.merge(P_, lambda P: P * .90 + np.array([-.36, -.43, .420]))
# ==================================================================== PLAYER COUPE 2026: END

# ---------------------------------------------------------------- traffic cars
SPEC = dict(
    sedan=dict(ax=(1.42, -1.42), r=.335, w=.215, xw=.79, k=.70, style=0, hw=.92, rock=.20, tum=.38, curv=.10, ledge=.03, flare=.010, roofcol=None,
        prof=[('fb', (2.14, .19), (1.86, .19), 0, .34, .5, 0), ('fl', (2.30, .25), (1.965, .25), .05, .34, .5, 0), ('fm', (2.36, .50), (2.00, .50), .12, .34, .5, .006), ('fn', (2.275, .745), (1.94, .735), .075, .30, .5, .01), ('hm', (1.55, .900), (1.50, .862), .4, .11, .55, .004), ('cw', (.92, .985), (.84, .935), .14, .07, .6, .012),
              ('wt', (.05, 1.392), (-.03, 1.325), .36, .10, .6, .006), ('rm', (-.45, 1.44), (-.48, 1.372), .45, .10, .6, .004), ('rr', (-1.05, 1.385), (-1.03, 1.32), .36, .10, .6, .016), ('rg', (-1.74, 1.085), (-1.63, 1.02), .20, .10, .6, 0), ('dk', (-2.25, 1.062), (-1.97, .985), .04, .20, .45, 0),
              ('ds', (-2.275, .985), (-2.0, .935), .05, .30, .45, 0), ('tb', (-2.315, .78), (-2.03, .78), .08, .32, .45, 0), ('rb', (-2.36, .58), (-2.05, .58), .09, .32, .45, .004), ('rd', (-2.32, .34), (-2.02, .34), .05, .32, .45, 0), ('re', (-2.15, .21), (-1.86, .21), 0, .32, .45, 0)],
        W=[(2.3, .79), (1.9, .855), (1.42, .895), (.6, .905), (-.5, .905), (-1.42, .908), (-2.0, .865), (-2.35, .80)], belt=[(2.3, .77), (1.9, .815), (1.5, .885), (.9, .94), (0, .965), (-1.0, .99), (-1.7, 1.01), (-2.2, .985)],
        dlo=[(.66, .985), (.06, 1.262), (-.22, 1.318), (-.55, 1.334), (-.90, 1.305), (-1.18, 1.215), (-1.42, 1.078), (-1.36, 1.035), (-.5, 1.005), (.3, .988)], pil=[(-.30, .055), (-1.13, .03)], d1=[(.665, .985), (.70, .90), (.715, .70), (.70, .42), (.665, .32)], d2=[(-.33, 1.0), (-.345, .75), (-.34, .32)], d3=[(-1.16, 1.04), (-1.18, .95), (-1.12, .80), (-1.0, .62), (-.945, .45), (-.93, .32)], han=(-.17, -.98), hh=.86, mir=(.50, 1.0), plates=(.44, .69)),
    hatch=dict(ax=(1.29, -1.29), r=.325, w=.20, xw=.775, k=.665, style=2, hw=.90, rock=.19, tum=.33, curv=.10, ledge=.03, flare=.010, spoil=1,
        prof=[('fb', (1.90, .19), (1.685, .19), 0, .34, .5, 0), ('fl', (2.04, .25), (1.76, .25), .05, .34, .5, 0), ('fm', (2.09, .50), (1.80, .50), .12, .34, .5, .006), ('fn', (1.985, .775), (1.73, .765), .09, .30, .5, .012), ('hm', (1.45, .935), (1.42, .895), .3, .12, .55, .004), ('cw', (1.00, 1.01), (.92, .958), .12, .07, .6, .010),
              ('wt', (.20, 1.45), (.13, 1.385), .30, .10, .6, .006), ('rm', (-.40, 1.51), (-.42, 1.44), .4, .10, .6, .004), ('rr', (-1.62, 1.46), (-1.58, 1.385), .2, .10, .6, .006), ('sp', (-1.80, 1.425), (-1.66, 1.35), .02, .12, .6, 0), ('su', (-1.755, 1.385), (-1.67, 1.32), .02, .12, .6, 0), ('rg', (-1.955, 1.055), (-1.79, 1.045), .06, .22, .5, .012),
              ('tb', (-2.02, .86), (-1.81, .86), .08, .32, .45, 0), ('rb', (-2.09, .62), (-1.82, .62), .08, .32, .45, .004), ('rd', (-2.05, .35), (-1.79, .35), .05, .32, .45, 0), ('re', (-1.90, .22), (-1.68, .22), 0, .32, .45, 0)],
        W=[(2.05, .77), (1.7, .84), (1.29, .875), (.6, .885), (-.5, .885), (-1.29, .89), (-1.7, .86), (-2.1, .80)], belt=[(2.05, .80), (1.7, .85), (1.4, .91), (.95, .965), (0, .995), (-1.0, 1.03), (-1.7, 1.06), (-2.0, 1.06)],
        dlo=[(.76, 1.01), (.20, 1.31), (-.05, 1.385), (-.45, 1.402), (-1.00, 1.375), (-1.22, 1.335), (-1.36, 1.235), (-1.27, 1.085), (-.5, 1.045), (.3, 1.018)], pil=[(-.22, .055), (-1.02, .06)], d1=[(.765, 1.01), (.80, .92), (.805, .70), (.78, .42), (.745, .31)], d2=[(-.25, 1.03), (-.265, .75), (-.26, .31)], d3=[(-1.05, 1.06), (-1.09, .97), (-1.02, .80), (-.90, .62), (-.85, .45), (-.84, .31)], han=(-.09, -.90), hh=.89, mir=(.60, 1.03), plates=(.42, .76)),
    suv=dict(ax=(1.41, -1.41), r=.365, w=.225, xw=.81, k=.66, style=1, hw=.94, rock=.27, tum=.27, curv=.10, ledge=.035, flare=.022, clad=1, spoil=1, rails=1,
        prof=[('fb', (2.08, .27), (1.86, .27), 0, .34, .5, 0), ('fl', (2.27, .34), (1.93, .34), .05, .34, .5, 0), ('fm', (2.34, .64), (1.96, .64), .12, .34, .5, .006), ('fn', (2.27, .955), (1.905, .94), .07, .30, .5, .008), ('hm', (1.60, 1.085), (1.55, 1.035), .35, .10, .55, .004), ('cw', (1.00, 1.15), (.92, 1.085), .12, .07, .6, .010),
              ('wt', (.28, 1.585), (.21, 1.515), .28, .10, .6, .006), ('rm', (-.35, 1.665), (-.38, 1.59), .4, .10, .6, .003), ('rr', (-1.78, 1.62), (-1.75, 1.54), .2, .10, .6, .004), ('sp', (-2.02, 1.585), (-1.86, 1.505), .02, .12, .6, 0), ('su', (-1.965, 1.54), (-1.87, 1.475), .02, .12, .6, 0), ('rg', (-2.17, 1.145), (-1.98, 1.135), .06, .22, .5, .010),
              ('tb', (-2.245, .98), (-2.00, .98), .08, .32, .45, 0), ('rb', (-2.33, .70), (-2.01, .70), .08, .32, .45, .004), ('rd', (-2.29, .43), (-1.98, .43), .05, .32, .45, 0), ('re', (-2.10, .29), (-1.86, .29), 0, .32, .45, 0)],
        W=[(2.3, .80), (1.9, .87), (1.41, .905), (.6, .912), (-.5, .912), (-1.41, .915), (-1.9, .885), (-2.3, .82)], belt=[(2.3, .98), (1.9, 1.00), (1.5, 1.05), (.9, 1.09), (0, 1.115), (-1.0, 1.14), (-1.8, 1.165), (-2.2, 1.16)],
        dlo=[(.77, 1.135), (.28, 1.44), (.05, 1.515), (-.40, 1.545), (-1.2, 1.53), (-1.62, 1.49), (-1.76, 1.36), (-1.70, 1.205), (-.5, 1.165), (.3, 1.142)], pil=[(-.22, .06), (-1.12, .065)], d1=[(.775, 1.135), (.83, 1.05), (.86, .85), (.85, .55), (.81, .40)], d2=[(-.25, 1.15), (-.265, .85), (-.26, .40)], d3=[(-1.15, 1.18), (-1.17, 1.08), (-1.10, .92), (-.985, .75), (-.945, .55), (-.93, .40)], han=(-.09, -.98), hh=1.0, mir=(.60, 1.155), plates=(.50, .86)),
    robotaxi=dict(ax=(1.44, -1.44), r=.365, w=.225, xw=.81, k=.70, style=4, hw=.94, rock=.24, tum=.30, curv=.10, ledge=.03, flare=.014, spoil=1, ev=1,
        prof=[('fb', (2.12, .24), (1.90, .24), 0, .36, .5, 0), ('fl', (2.28, .31), (1.955, .31), .06, .36, .5, 0), ('fm', (2.34, .60), (1.98, .60), .16, .36, .5, .008), ('fn', (2.24, .87), (1.91, .86), .13, .32, .5, .014), ('hm', (1.70, 1.02), (1.66, .97), .35, .12, .55, .006), ('cw', (1.22, 1.095), (1.14, 1.03), .14, .07, .6, .012),
              ('wt', (.30, 1.55), (.22, 1.48), .36, .10, .6, .006), ('rm', (-.30, 1.625), (-.34, 1.55), .45, .10, .6, .004), ('rr', (-1.60, 1.53), (-1.56, 1.455), .25, .10, .6, .010), ('sp', (-1.94, 1.455), (-1.78, 1.385), .02, .12, .6, 0), ('su', (-1.885, 1.41), (-1.79, 1.355), .02, .12, .6, 0), ('rg', (-2.18, 1.115), (-1.98, 1.09), .06, .22, .5, .008),
              ('tb', (-2.25, .93), (-2.01, .93), .10, .34, .45, 0), ('rb', (-2.33, .68), (-2.03, .68), .10, .34, .45, .006), ('rd', (-2.28, .40), (-1.99, .40), .05, .34, .45, 0), ('re', (-2.10, .26), (-1.88, .26), 0, .34, .45, 0)],
        W=[(2.3, .79), (1.9, .865), (1.44, .905), (.6, .912), (-.5, .912), (-1.44, .92), (-1.9, .885), (-2.3, .81)], belt=[(2.3, .90), (1.9, .945), (1.5, 1.01), (1.0, 1.05), (0, 1.075), (-1.0, 1.10), (-1.8, 1.115), (-2.2, 1.10)],
        dlo=[(.96, 1.09), (.30, 1.395), (.02, 1.473), (-.40, 1.50), (-1.05, 1.462), (-1.45, 1.395), (-1.72, 1.24), (-1.66, 1.155), (-.5, 1.118), (.4, 1.098)], pil=[(-.18, .06), (-1.16, .05)], d1=[(.965, 1.09), (1.0, 1.0), (1.0, .82), (.95, .55), (.90, .36)], d2=[(-.21, 1.11), (-.225, .80), (-.22, .36)], d3=[(-1.18, 1.14), (-1.20, 1.05), (-1.13, .90), (-1.01, .72), (-.965, .52), (-.95, .36)], han=(-.05, -1.0), hh=.965, mir=(.76, 1.105), plates=(.50, .80)),
    # two more driverless cars of our own design: a tall six-seat van and a short one-box city shuttle. Not modelled on any maker's car
    robovan=dict(ax=(1.52, -1.50), r=.365, w=.225, xw=.83, k=.70, style=2, hw=.95, rock=.24, tum=.17, curv=.08, ledge=.025, flare=.014, spoil=1, ev=1, rz=1.845, rf=-.45,
        prof=[('fb', (2.16, .24), (1.95, .24), 0, .36, .5, 0), ('fl', (2.31, .31), (2.0, .31), .06, .36, .5, 0), ('fm', (2.36, .62), (2.02, .62), .14, .34, .5, .008), ('fn', (2.28, .93), (1.97, .92), .11, .30, .5, .012), ('hm', (1.93, 1.08), (1.88, 1.03), .30, .12, .55, .006), ('cw', (1.56, 1.155), (1.48, 1.09), .14, .07, .6, .010),
              ('wt', (.66, 1.765), (.58, 1.695), .32, .10, .6, .006), ('rm', (-.20, 1.855), (-.22, 1.78), .42, .10, .6, .004), ('rr', (-1.88, 1.80), (-1.84, 1.725), .16, .10, .6, .006), ('sp', (-2.13, 1.755), (-1.97, 1.68), .02, .12, .6, 0), ('su', (-2.085, 1.71), (-1.99, 1.65), .02, .12, .6, 0), ('rg', (-2.25, 1.17), (-2.06, 1.15), .05, .20, .5, .008),
              ('tb', (-2.30, .97), (-2.06, .97), .08, .30, .45, 0), ('rb', (-2.36, .69), (-2.06, .69), .08, .30, .45, .006), ('rd', (-2.31, .40), (-2.02, .40), .05, .30, .45, 0), ('re', (-2.14, .26), (-1.92, .26), 0, .30, .45, 0)],
        W=[(2.35, .80), (1.95, .875), (1.52, .92), (.6, .935), (-.5, .935), (-1.50, .935), (-1.95, .905), (-2.35, .84)], belt=[(2.35, .95), (1.95, 1.00), (1.6, 1.055), (1.1, 1.09), (0, 1.11), (-1.0, 1.125), (-1.8, 1.14), (-2.25, 1.14)],
        dlo=[(1.34, 1.135), (.68, 1.60), (.46, 1.685), (-.10, 1.715), (-1.2, 1.705), (-1.72, 1.665), (-1.93, 1.55), (-1.93, 1.20), (-.6, 1.15), (.6, 1.14)], pil=[(.02, .07), (-1.12, .07)], d1=[(1.33, 1.13), (1.30, 1.0), (1.18, .82), (1.02, .55), (.98, .36)], d2=[(-.02, 1.15), (-.03, .80), (-.03, .36)], d3=[(-1.14, 1.70), (-1.15, 1.15), (-1.12, .92), (-1.06, .72), (-1.02, .52), (-1.0, .36)], han=(.14, -.18), hh=1.0, mir=(1.16, 1.15), plates=(.52, .76)),
    shuttle=dict(ax=(1.27, -1.27), r=.345, w=.215, xw=.79, k=.72, style=1, hw=.92, rock=.25, tum=.13, curv=.09, ledge=.02, flare=.012, spoil=1, ev=1, rz=1.965, rf=-.35,
        prof=[('fb', (1.79, .25), (1.60, .25), 0, .40, .5, 0), ('fl', (1.93, .32), (1.65, .32), .08, .40, .5, 0), ('fm', (1.985, .62), (1.67, .62), .18, .38, .5, .008), ('fn', (1.93, .93), (1.63, .92), .16, .34, .5, .014), ('hm', (1.76, 1.06), (1.68, 1.01), .28, .16, .55, .006), ('cw', (1.60, 1.12), (1.51, 1.06), .20, .10, .6, .010),
              ('wt', (.98, 1.86), (.90, 1.785), .34, .12, .6, .008), ('rm', (.05, 1.975), (.03, 1.895), .42, .12, .6, .006), ('rr', (-1.38, 1.905), (-1.34, 1.825), .20, .12, .6, .008), ('sp', (-1.66, 1.85), (-1.51, 1.77), .03, .14, .6, 0), ('su', (-1.625, 1.80), (-1.53, 1.74), .03, .14, .6, 0), ('rg', (-1.86, 1.15), (-1.67, 1.13), .10, .26, .5, .010),
              ('tb', (-1.93, .95), (-1.69, .95), .12, .36, .45, 0), ('rb', (-1.985, .67), (-1.70, .67), .12, .36, .45, .006), ('rd', (-1.93, .39), (-1.66, .39), .06, .36, .45, 0), ('re', (-1.78, .26), (-1.57, .26), 0, .36, .45, 0)],
        W=[(1.97, .76), (1.6, .845), (1.27, .885), (.5, .90), (-.5, .90), (-1.27, .89), (-1.6, .86), (-1.97, .78)], belt=[(1.97, .95), (1.6, .99), (1.3, 1.02), (.9, 1.04), (0, 1.05), (-.9, 1.06), (-1.5, 1.08), (-1.9, 1.09)],
        dlo=[(1.40, 1.085), (.96, 1.66), (.74, 1.765), (.1, 1.80), (-.8, 1.785), (-1.24, 1.72), (-1.44, 1.52), (-1.50, 1.14), (-.6, 1.09), (.6, 1.08)], pil=[(-.02, .05), (-1.02, .06)], d1=[(1.02, 1.62), (.93, 1.08), (.90, .85), (.88, .55), (.86, .37)], d2=[(-.02, 1.09), (-.02, .80), (-.02, .37)], d3=[(-1.04, 1.76), (-1.03, 1.09), (-.98, .85), (-.92, .62), (-.88, .37)], han=(.12, -.16), hh=.95, mir=(1.22, 1.11), plates=(.52, .74)),
    pickup=dict(ax=(1.86, -1.72), r=.41, w=.265, xw=.86, k=.60, style=4, hw=1.0, rock=.40, tum=.27, curv=.08, ledge=.03, flare=.022, clad=2, bed=1,
        prof=[('fb', (2.70, .42), (2.36, .42), 0, .28, .4, 0), ('fl', (2.86, .50), (2.45, .50), .05, .28, .4, 0), ('fm', (2.895, .72), (2.47, .72), .06, .28, .4, 0), ('fn', (2.85, 1.12), (2.45, 1.095), .07, .24, .4, 0), ('hm', (2.1, 1.215), (2.05, 1.165), .3, .08, .5, .004), ('cw', (1.30, 1.265), (1.22, 1.205), .10, .06, .6, .006),
              ('wt', (.62, 1.775), (.55, 1.71), .24, .09, .6, .006), ('rm', (.05, 1.86), (0, 1.785), .35, .09, .6, .002), ('rr', (-.66, 1.825), (-.64, 1.755), .07, .09, .6, .004), ('rg', (-.79, 1.31), (-.75, 1.27), .03, .06, .3, .004), ('bf', (-.86, 1.268), (-.86, 1.235), .02, .05, .3, 0), ('dk', (-2.78, 1.268), (-2.70, 1.235), .03, .05, .3, 0),
              ('tb', (-2.825, 1.05), (-2.735, 1.05), .04, .10, .3, 0), ('rb', (-2.815, .74), (-2.725, .74), .01, .10, .3, 0), ('rd', (-2.895, .69), (-2.71, .69), .02, .14, .3, 0), ('re', (-2.86, .48), (-2.62, .48), 0, .14, .3, 0)],
        W=[(2.9, .88), (2.4, .955), (1.86, .985), (.6, .985), (-1.72, .985), (-2.8, .965)], belt=[(2.9, 1.14), (2.4, 1.16), (1.9, 1.19), (1.2, 1.215), (0, 1.235), (-1.0, 1.245), (-2.8, 1.25)],
        dlo=[(1.07, 1.245), (.60, 1.62), (.42, 1.715), (.05, 1.735), (-.45, 1.725), (-.56, 1.68), (-.60, 1.30), (-.56, 1.275), (-.2, 1.268), (.5, 1.255)], pil=[(.17, .08)], d1=[(1.08, 1.245), (1.13, 1.15), (1.15, .95), (1.14, .65), (1.12, .53)], d2=[(.13, 1.27), (.115, 1.0), (.12, .53)], d3=[(-.655, 1.30), (-.675, 1.2), (-.67, .9), (-.67, .53)], han=(.29, -.50), hh=1.09, mir=(.86, 1.275), plates=(.60, .585)),
    van=dict(ax=(2.02, -1.62), r=.35, w=.225, xw=.86, k=.60, style=3, hw=1.0, rock=.30, tum=.055, curv=.055, ledge=.02, flare=.012, van=1,
        prof=[('fb', (2.72, .28), (2.475, .28), 0, .32, .5, 0), ('fl', (2.84, .36), (2.51, .36), .05, .32, .5, 0), ('fm', (2.875, .62), (2.53, .62), .10, .32, .5, .006), ('fn', (2.80, .985), (2.47, .96), .10, .28, .5, .010), ('hm', (2.52, 1.17), (2.36, 1.11), .15, .12, .55, .004), ('cw', (2.28, 1.26), (2.16, 1.20), .10, .08, .6, .004),
              ('wt', (1.52, 2.19), (1.40, 2.12), .20, .12, .6, .012), ('rm', (1.10, 2.455), (1.05, 2.34), .30, .14, .6, .006), ('rt', (.3, 2.52), (.3, 2.40), .4, .14, .6, 0), ('rr', (-2.72, 2.50), (-2.70, 2.38), .06, .14, .5, 0), ('tb', (-2.83, 2.30), (-2.77, 2.27), .08, .10, .4, .006), ('rb', (-2.865, .62), (-2.79, .62), .02, .10, .4, 0), ('rc', (-2.90, .58), (-2.79, .58), .01, .12, .4, 0), ('rd', (-2.90, .42), (-2.78, .42), .03, .12, .4, 0), ('re', (-2.80, .34), (-2.70, .34), 0, .12, .4, 0)],
        W=[(2.9, .85), (2.5, .925), (2.0, .965), (1.2, .985), (-2.0, .985), (-2.85, .97)], belt=[(2.9, 1.0), (2.5, 1.09), (2.1, 1.20), (1.5, 1.26), (0, 1.27), (-2.8, 1.27)],
        dlo=[(1.98, 1.32), (1.42, 1.95), (1.28, 2.0), (.92, 2.0), (.86, 1.95), (.86, 1.34), (.90, 1.30), (1.5, 1.265)], pil=[], d1=[(1.99, 1.31), (2.02, 1.2)], d2=[(.80, 2.10), (.79, 1.3), (.79, .42)], d3=None, han=(.93,), hh=1.13, mir=(1.78, 1.36), plates=(.52, .75)))
ROBO = ('robotaxi', 'robovan', 'shuttle')
SEC = [(0, .075), (.07, .042), (.12, .024, 1), (.20, .042), (.38, .046), (.60, .022), (.80, 0, 1), (.89, .016), (1.0, .042)]
def auto(name, lod=1):
    c = SPEC[name]; g, mt = 'gloss', 'matte'; van, bed, evv = c.get('van'), c.get('bed'), c.get('ev')
    sec = [(0, .05), (.08, .015), (.14, .004, 1), (.30, .010), (.62, .010), (.80, 0, 1), (1, .020)] if van else [(0, .05), (.08, .016), (.14, .006, 1), (.25, .026), (.55, .024), (.80, 0, 1), (.90, .010), (1, .030)] if bed else SEC
    if not lod: sec = [(0, .035), (.80, .006), (1, .030)]        # far version: plain flank, so few triangles still shade evenly
    pr = c['prof']; ff, fr = pr[0][1][0], pr[-1][1][0]; amp = {1: .014}.get(1) if not evv else .009
    def bump(b, u, v):
        cw, fn = b.uk['cw'], b.uk['fn']; k = amp * (1 - _ss((np.abs(v) - .52) / .12)) * _ss((u - fn - .03) / .3) * (1 - _ss((u - cw + .2) / .18)); return np.stack([np.zeros_like(u), k], 1)
    b = Body(pr, W=c['W'], rock=[(3, c['rock']), (0, c['rock']), (-3, c['rock'])], belt=c['belt'], sec=sec, axles=c['ax'], r=c['r'], lod=lod, ledge=c['ledge'], tum=c['tum'], curv=c['curv'], flare=c['flare'] if lod else .004, arch=.05 if not bed else .065, bump=bump, ends=None if bed or not lod else [(0, .05), (.10, .030), (.25, .018), (.45, .012), (.80, .004), (1, sec[-1][1])])
    U, D, E, uh = b.u, b.D, b.E, b.uh; rho = lambda u: float(b.rho(u)); F, R = max(c['ax']), min(c['ax']); W = b.Wr; rk = c['rock']
    # --- cladding and sill
    if c.get('clad') == 1:
        ha = b.r + .012
        for a in c['ax']: b.S(circle((a, ha), b.R + .055, 22 if lod else 8), mt, TRIM)
        b.S([(3, rk + .115), (3, .05), (-3, .05), (-3, rk + .115)], mt, TRIM, lo=True)
    elif not van: b.S([(F - b.R, rk + .085), (F - b.R, .05), (R + b.R, .05), (R + b.R, rk + .085)], mt, TRIM, lo=True)
    if van: b.S([(F - b.R - .05, .62), (F - b.R - .05, .54), (R + b.R + .03, .54), (R + b.R + .03, .62)], mt, TRIM, .015); b.S([(R - b.R - .03, .62), (R - b.R - .03, .54), (-2.70, .54), (-2.70, .62)], mt, TRIM, .015)
    # --- front and rear glass
    ug = 'rg'; ws0, ws1 = U('cw', .05), U('wt', .02)
    def pane(a, z, d, k=5): e = [(u, 1 - rho(u) * .92 - d) for u in np.linspace(a, z, k if lod else 2)]; return e + [(u, -v) for u, v in e[::-1]]
    b.P([(ws0 - .055, -.93), (ws0 - .055, .93), (ws0 + .02, .90), (ws0 + .02, -.90)], mt, BLACK, .01)
    b.P(pane(ws0 - .02, ws1 + .03, 0), g, GASKET, .05); b.P(pane(ws0 + .005, ws1, .030), g, GLASS, .05, lo=True)
    if van: rw0, rw1 = uh(2.02, 'tb', 'rb'), uh(1.42, 'tb', 'rb'); [b.P([(rw0 - e, .10 - e), (rw0 - e, .76 + e), (rw1 + e, .80 + e), (rw1 + e, .10 - e)], g, q, .05, mir=True, lo=e == 0) for e, q in ((.022, GASKET), (0, GLASS))]
    elif bed: rw0, rw1 = U('rr', .10), U('rg', -.07); b.P(pane(rw0 - .03, rw1 + .03, .10), g, GASKET, .05); b.P(pane(rw0, rw1, .13), g, GLASS, .04, lo=True)
    elif c.get('spoil'): rw0, rw1 = U('su', .02), U('rg', -.045); b.P(pane(rw0 - .02, rw1 + .03, .03), g, GASKET, .06); b.P(pane(rw0, rw1, .07), g, GLASS, .06, lo=True); b.P([(U('sp', -.035), -.14), (U('sp', -.035), .14), (U('sp', -.018), .14), (U('sp', -.018), -.14)], g, RED, 0)
    else: rw0, rw1 = U('rr', .06), U('rg', -.06); b.P(pane(rw0 - .03, rw1 + .03, 0), g, GASKET, .06); b.P(pane(rw0, rw1, .030), g, GLASS, .06, lo=True)
    if evv: b.P(pane(U('wt', .16), U('rr', -.05), .06), g, lin('#17191c'), .05, lo=True)
    # --- side glass
    dlo = c['dlo']; dl = rnd(dlo, .05 if not van else .035, 2 if lod else 0); b.S(dl, g, GASKET, lo=False); G = Polygon(dl).buffer(-.017 if lod else -.008); cut = [9] + [v for p, w in c['pil'] for v in (p + w / 2, p - w / 2)] + [-9]
    for i in range(0, len(cut), 2):
        q = G.intersection(shapely.box(cut[i + 1], 0, cut[i], 4))
        if not q.is_empty: b.S(np.array(q.simplify(.001 if lod else .02).exterior.coords)[:-1], g, GLASS, lo=True)
    if c.get('spoil') and not evv: x = c['pil'][-1][0]; b.S([(x - .30, 0), (x - .30, 0)], None, None) if 0 else None
    # --- shut lines
    w = .008; sill = lambda a, z, k=8: [(x, rk + .125 * (float(b.belt(x)) - rk) if not bed else rk + .135) for x in np.linspace(a, z, k)]
    if c['d3'] is not None:
        b.Sgap(spl(c['d1'], 9), w); b.Sgap(spl(c['d2'], 4), w); b.Sgap(spl(c['d3'], 10), w); b.Sgap(sill(c['d1'][-1][0], c['d3'][-1][0]), w)
    else:   # van: cab door, sliding door on the right, pressed cargo panels
        b.Sgap([(1.985, 1.31), (1.99, 1.2), (1.60, .80), (1.52, .42)], w); b.Sgap(c['d2'], w); b.Sgap([(1.52, .42), (.79, .42)], w); b.Sgap([(.80, 2.10), (1.24, 2.10), (1.45, 1.98)], w)
        b.Sgap([(.74, 2.14), (-.62, 2.14), (-.62, .42), (.74, .42), (.74, 2.14)], w, where=1); b.S([(-.62, 1.215), (-.62, 1.255), (-2.55, 1.255), (-2.55, 1.215)], mt, TRIM, .01, where=1)
        for x0, x1, wh in ((.62, -.50, 0), (-.74, -1.66, 0), (-1.78, -2.62, 0)): b.S([(x0, 1.36), (x0, 2.10), (x1, 2.10), (x1, 1.36)], g, PAINT, .07, depth=.004, where=wh)
    hv = [(U('cw', -.03), .90), (U('hm', .1), .885), (U('fn', .22), .83), (U('fn', .07), .66), (U('fn', .045), .3), (U('fn', .04), 0)] if not van else [(U('cw', -.03), .88), (U('hm', 0), .84), (U('fn', .08), .70), (U('fn', .04), .4), (U('fn', .03), 0)]
    hv = [tuple(p) for p in spl(hv, 10)]; b.Pgap(hv + [(u, -v) for u, v in hv[-2::-1]], w)
    # --- face
    fascia = lambda h: uh(h, 'fl', 'hm', 1); z0, z1 = c['prof'][1][1][1], c['prof'][3][1][1]; H = lambda t: z0 + (z1 - z0) * t; sq = lambda a, z, v0, v1, v2=None, v3=None: [(fascia(a), v0), (fascia(a), v1), (fascia(z), v3 if v3 else v1), (fascia(z), v2 if v2 is not None else v0)]
    def lamp(lo_, hi_, vin, wrap, skew=0., drl='top', two=True):
        a, z = fascia(lo_), fascia(hi_); m_ = lambda t: a + (z - a) * t
        b.P([(m_(.10), vin + .02), (m_(.95), vin), (z, 1), (a, 1)], g, BUCKET, .0, mir=True, lo=True) if lod else b.P([(a, vin), (z, vin), (z, 1), (a, 1)], g, LENS, 0, mir=True, lo=True)
        t0, t1 = ((.80, .93) if drl == 'top' else (.10, .24)); b.P([(m_(t0), vin + .03), (m_(t1), vin + .02), (m_(t1), .995), (m_(t0), .995)], g, DRL, 0, mir=True)
        n = 2 if two else 1
        for i in range(n):
            s = (1 - vin) / (n + .5); v = vin + .05 + i * s; y0, y1 = (.14, .68) if drl == 'top' else (.34, .88); b.P([(m_(y0), v), (m_(y1), v), (m_(y1), v + s * .72), (m_(y0), v + s * .72)], g, LENS, .012, mir=True); yc = m_((y0 + y1) / 2); ry = abs(m_(y1) - m_(y0)) * .36; b.P(circle((0, 0), 1, 8) * [ry, ry / W] + [yc, v + s * .36], g, LAMP, 0, mir=True)
        e0, e1 = E(a), E(z); q = [e1 + [.004, 0], (e1[0] - wrap, e1[1] + (hi_ - lo_) * .25 + skew), (e1[0] - wrap * .85, e1[1] - (hi_ - lo_) * .35 + skew), e0 + [.004, 0]]; b.S(q, g, BUCKET if lod else LENS, .01, lo=True)
        e2, e3 = E(m_(t0)), E(m_(t1)); b.S([e3 + [.004, 0], (e3[0] - wrap * .72, e3[1] + skew * .6), (e3[0] - wrap * .72, e3[1] + skew * .6 - .010), e2 + [.004, 0]], g, DRL); b.S([(e0[0] - wrap * .30, (e0[1] + e1[1]) / 2 + .012), (e0[0] - wrap * .55, (e0[1] + e1[1]) / 2 + .015 + skew * .5), (e0[0] - wrap * .55, (e0[1] + e1[1]) / 2 - .012 + skew * .5), (e0[0] - wrap * .30, (e0[1] + e1[1]) / 2 - .018)], g, AMBER, 0)
    def grille(poly, bars, frame=None, depth=.035, vert=False):
        if frame is not None: b.P(poly, g, frame, .025); P2 = Polygon([(p[0], p[1] * W) for p in rnd([(p[0], p[1] * W) / np.array([1, W]) for p in poly], 0, 0)]).buffer(-.013); poly = [(x, y / W) for x, y in np.array(P2.exterior.coords)[:-1]]
        b.P(poly, mt, BLACK, .025, lo=True, depth=depth if lod else 0, wall=TRIM); us = [p[0] for p in poly]; vs = [abs(p[1]) for p in poly]; u0, u1, v0 = min(us), max(us), min(vs) if min(vs) > .05 else max(vs)
        if vert:
            for v in np.linspace(-v0 * .9, v0 * .9, bars): b.P([(u0 + .015, v - .006), (u0 + .015, v + .006), (u1 - .015, v + .006), (u1 - .015, v - .006)], g, lin('#4b4f54'), 0, depth=.012)
        else:
            for i in range(bars): u = u0 + (u1 - u0) * (i + 1) / (bars + 1); b.P([(u - .005, -v0 * .93), (u - .005, v0 * .93), (u + .005, v0 * .93), (u + .005, -v0 * .93)], g, lin('#4b4f54'), 0, depth=.012)
    def low(h0, h1, v, col=BLACK, d=.03): b.P(sq(h0, h1, -v, v, -v * 1.06, v * 1.06), mt, col, .02, depth=d, wall=TRIM)
    if name == 'sedan': lamp(H(.70), H(.93), .58, .24, .01); grille([(fascia(H(.52)), -.34), (fascia(H(.52)), .34), (fascia(H(.70)), .52), (fascia(H(.92)), .54), (fascia(H(.92)), -.54), (fascia(H(.70)), -.52)], 5, CHROME); low(H(.03), H(.24), .50); b.P(sq(H(.05), H(.36), .70, .86, .78, .90), mt, BLACK, .015, mir=True, depth=.03, wall=TRIM); b.P(sq(H(.14), H(.22), .74, .84), g, LAMP, 0, mir=True)
    elif name == 'hatch': lamp(H(.66), H(.94), .60, .20, .02, 'low'); grille([(fascia(H(.78)), -.56), (fascia(H(.78)), .56), (fascia(H(.87)), .58), (fascia(H(.87)), -.58)], 1, None, .02); low(H(.06), H(.46), .56); [b.P(sq(H(t), H(t) + .012, -.56, .56), g, lin('#4b4f54'), 0, depth=.012) for t in (.18, .32)]; b.P(sq(H(.08), H(.30), .70, .86), mt, BLACK, .02, mir=True, depth=.025, wall=TRIM); b.P(sq(H(.14), H(.24), .75, .83), g, LAMP, 0, mir=True)
    elif name == 'suv': lamp(H(.72), H(.92), .60, .22, .015); grille([(fascia(H(.44)), -.46), (fascia(H(.44)), .46), (fascia(H(.58)), .56), (fascia(H(.93)), .56), (fascia(H(.93)), -.56), (fascia(H(.58)), -.56)], 4, lin('#2b2e32')); low(H(-.02), H(.24), .62, TRIM, .015); b.P(sq(H(.0), H(.13), -.40, .40), g, SILVER, .02); b.P(sq(H(.34), H(.52), .66, .88), g, BUCKET, .015, mir=True); b.P(sq(H(.39), H(.48), .70, .80), g, LAMP, 0, mir=True)
    elif name in ROBO: lamp(H(.74), H(.94), .62, .26, .015, 'low'); low(H(.06), H(.30), .58); b.P(sq(H(.60), H(.82), -.46, .46, -.50, .50), g, dim(GASKET, 1.6), .03); b.P(sq(H(.10), H(.40), .72, .84, .80, .88), mt, BLACK, .015, mir=True, depth=.03, wall=TRIM)
    elif name == 'pickup': lamp(H(.62), H(.94), .70, .14, 0, 'low'); grille(sq(H(.34), H(.95), -.66, .66), 4, CHROME); b.P([(U('fb'), -1), (U('fb'), 1), (fascia(H(.24)), 1), (fascia(H(.24)), -1)], g, lin('#8d9196'), 0, lo=True); b.S([E(U('fb')) + [.05, 0], E(fascia(H(.24))) + [.01, 0], E(fascia(H(.24))) - [.12, 0], E(U('fb')) - [.12, 0]], g, lin('#8d9196')); low(H(-.02), H(.16), .42); b.P(sq(H(.02), H(.14), .62, .76), g, LAMP, .01, mir=True)
    elif name == 'van': lamp(H(.62), H(.98), .66, .20, .05, 'low'); grille([(fascia(H(.55)), -.52), (fascia(H(.55)), .52), (fascia(H(.80)), .58), (fascia(H(.80)), -.58)], 2, None); b.P([(U('fb'), -1), (U('fb'), 1), (fascia(H(.40)), 1), (fascia(H(.40)), -1)], mt, TRIM, 0, lo=True); b.S([E(U('fb')) + [.05, 0], E(fascia(H(.40))) + [.01, 0], (F + b.R - .01, H(.40)), (F + b.R - .01, .1)], mt, TRIM, lo=True); low(H(.05), H(.28), .60)
    # --- tail
    tail = lambda h: uh(h, 'rg' if not van else 'tb', 'rd', 1); tq = lambda a, z, v0, v1, v2=None, v3=None: [(tail(a), v0), (tail(a), v1), (tail(z), v3 if v3 is not None else v1), (tail(z), v2 if v2 is not None else v0)]
    def tlamp(lo_, hi_, vin, wrap, rise=0.):
        b.P(tq(hi_, lo_, vin, 1, vin + .06, 1), g, REDLO if lod else RED, .01, mir=True, lo=True); d = hi_ - lo_; b.P(tq(hi_ - d * .12, hi_ - d * .34, vin + .03, .995), g, REDHI, 0, mir=True); b.P(tq(hi_ - d * .46, lo_ + d * .10, vin + .10, vin + .22), g, LAMP, 0, mir=True); b.P(tq(hi_ - d * .46, lo_ + d * .10, vin + .25, .995), g, RED, 0, mir=True)
        a, z = E(tail(hi_)), E(tail(lo_)); b.S([a - [.004, 0], (a[0] + wrap, a[1] + rise), (a[0] + wrap * .8, a[1] - d * .6 + rise), z - [.004, 0]], g, REDLO if lod else RED, .01, lo=True); q = E(tail(hi_ - d * .12)); q2 = E(tail(hi_ - d * .34)); b.S([q - [.004, 0], (q[0] + wrap * .8, q[1] + rise * .8), (q[0] + wrap * .75, q2[1] + rise * .7), q2 - [.004, 0]], g, REDHI)
    ph = c['plates'][1]
    if name == 'sedan': tlamp(.80, .955, .56, .26); b.P(tq(.86, .845, -.56, .56), g, CHROME, 0); lid = [(U('rg', -.01), .88), (U('dk', -.02), .86), (tail(.88), .56), (tail(.665), .54)]
    elif name == 'hatch': tlamp(.80, 1.00, .64, .20, .02); lid = [(U('su', .03), .97), (tail(1.02), .93), (tail(.80), .80), (tail(.62), .70)]
    elif name == 'suv': tlamp(.93, 1.09, .54, .26, .02); b.P(tq(1.045, 1.030, -.54, .54), g, RED, 0); lid = [(U('su', .03), .97), (tail(1.10), .94), (tail(.90), .82), (tail(.70), .74)]
    elif name in ROBO: tlamp(.90, .99, .50, .28, .01); b.P(tq(.965, .945, -.52, .52), g, REDHI, 0); lid = [(U('su', .03), .97), (tail(1.05), .92), (tail(.85), .80), (tail(.66), .72)]
    elif name == 'pickup':
        b.P(tq(1.20, .80, .84, 1), g, REDLO if lod else RED, 0, mir=True, lo=True); b.P(tq(1.18, 1.05, .86, .985), g, REDHI, .01, mir=True); b.P(tq(1.03, .95, .86, .985), g, LAMP, .01, mir=True); b.P(tq(.93, .82, .86, .985), g, RED, .01, mir=True); b.S([E(tail(1.20)) - [.01, 0], E(tail(1.20)) + [.07, 0], E(tail(.80)) + [.07, 0], E(tail(.80)) - [.01, 0]], g, RED, lo=True)
        lid = [(U('dk', .0), .815), (tail(.76), .815)]; b.P(tq(1.13, 1.09, -.14, .14), mt, BLACK, .01, depth=.015); b.P(tq(1.0, .84, -.62, .62), g, PAINT, .03, depth=.008)
        b.P([(U('rb', .005), -1), (U('rb', .005), 1), (U('re'), 1), (U('re'), -1)], g, lin('#8d9196'), 0, lo=True); b.P([(U('rb', .01), -.6), (U('rb', .01), .6), (U('rb', .07), .6), (U('rb', .07), -.6)], mt, TRIM, 0); b.P([(U('rd', .03), -.28), (U('rd', .03), .28), (U('rd', .16), .28), (U('rd', .16), -.28)], mt, TRIM, .01, depth=.01)
        b.P([(U('bf', .05), -.885), (U('bf', .05), .885), (U('dk', -.075), .885), (U('dk', -.075), -.885)], mt, TRIM, .02, lo=True, depth=.50 if lod else .22, dirn=(0, 0, -1), wall=dim(TRIM, 1.2)); b.Pgap([(U('rg', .02), -1), (U('rg', .02), 1)], .022); b.Sgap([(-.795, 1.40), (-.795, .40)], .014)
    elif name == 'van':
        b.P(tq(1.36, .84, .885, 1), g, REDLO if lod else RED, 0, mir=True, lo=True); b.P(tq(1.34, 1.16, .90, .985), g, REDHI, .01, mir=True); b.P(tq(1.14, 1.04, .90, .985), g, AMBER, .01, mir=True); b.P(tq(1.02, .86, .90, .985), g, LAMP, .01, mir=True); b.S([E(tail(1.36)) - [.01, 0], E(tail(1.36)) + [.06, 0], E(tail(.84)) + [.06, 0], E(tail(.84)) - [.01, 0]], g, RED, lo=True)
        lid = [(U('tb', -.08), .865), (tail(.66), .865)]; b.Pgap([(U('tb', -.08), 0), (tail(.66), 0)], .010); b.P([(U('rb', .006), -1), (U('rb', .006), 1), (U('re'), 1), (U('re'), -1)], mt, TRIM, 0, lo=True); b.P([(U('tb', -.105), -.12), (U('tb', -.105), .12), (U('tb', -.085), .12), (U('tb', -.085), -.12)], g, RED, 0); b.P(tq(1.16, 1.03, .04, .09), mt, BLACK, .01)
    [b.Pgap([(u, s * v) for u, v in lid], w) for s in (1, -1)]; b.Pgap([(lid[-1][0], -lid[-1][1]), (lid[-1][0], lid[-1][1])], w)
    if not van and not bed:
        zr = c['prof'][-2][1][1]; a = uh(zr + .10 + (.06 if c.get('clad') else 0), 'rb', 'rd', 1); b.P([(a, -.66), (a, .66), (a + .04, .84), (a + .04, 1), (U('re'), 1), (U('re'), -1), (a + .04, -1), (a + .04, -.84)], mt, TRIM, .015, lo=True); [b.P([(a - .035, v), (a - .035, v + .18), (a - .010, v + .18), (a - .010, v)], g, REDLO, .005, mir=True) for v in (.70,)]
        b.P(tq(ph + .095, ph - .10, -.25, .25, -.27, .27), g, PAINT, .03, depth=.018); q = E(uh(rk + .32, 'rb', 'rd')); b.Sgap([(R - b.R + .02, rk + .24), (R - b.R - .06, rk + .42), E(tail(c['prof'][-4][1][1])) - [.004, 0]], w); q = E(fascia(H(.68))); b.Sgap([(F + b.R - .02, rk + .22), (q[0] - .10, H(.45)), (q[0] - .10, H(.72))], w)
    if name in ('sedan', 'hatch', 'suv'): f = R - .22; h = c['hh']; q = rnd([(f + .075, h - .07), (f + .075, h + .07), (f - .075, h + .07), (f - .075, h - .07)], .03, 2); b.S(q, mt, GAP, where=1); b.S(inset(q, .007), g, PAINT, where=1)
    m = b.build(vcols=(.28, .52, .66) if not van else (.33, .66)); q = lod
    # --- fittings
    mirror(m, b, *c['mir'], q, (.20, .13, .135) if not (bed or van) else (.20, .12, .25), PAINT if not (van or bed) else TRIM)
    if q:
        for f in c['han']: handle(m, b, f, c['hh'], PAINT if not bed else TRIM)
        wiper(m, b, ws0 - .01, .62, ws0 + .022, -.10); wiper(m, b, ws0 - .01, -.12, ws0 + .024, -.78)
        if c.get('spoil'): wiper(m, b, rw1 - .01, 0, rw1 - .05, .42)
        if not van: fin(m, b, U('rr', -.12 if not bed else -.3))
        fh = c['plates'][0]; plate(m, D(fascia(fh))[0] + .010, fh, 1); plate(m, D(tail(ph) if not bed else U('rd', .09))[0] + (-.008 if (bed or van) else .008), ph, -1)
        cbox(m, mt, (0, (F + R) / 2, rk + .07), (1.10, F - R + .7, .12), BLACK, 0)
    if c.get('rails') and q: k = Mesh(); fs = np.linspace(.0, -1.62, 7); tube(k, 'gloss', [(b.at(f, 1.55) - .105, f, float(np.interp(f, [-1.75, -.38, .21], [1.60, 1.645, 1.585])) + (.035 if 0 < i < 6 else -.01)) for i, f in enumerate(fs)], .016, lin('#2a2d30'), 5); both(m, k)
    if name in ROBO: sensors(m, b, q, c.get('rz', 1.61), c.get('rf', -.25))
    if bed and q: k = Mesh(); cbox(k, mt, (.62, -1.72, .90), (.24, .95, .30), dim(TRIM, 1.2), .02); both(m, k)
    wheels(m, b, c['xw'], c['r'], c['w'], q, style=c['style'], k=c['k'], rim=SILVER if name != 'pickup' else lin('#9da1a6'))
    return m
def sensors(m, b, q, z0=1.61, rf=-.25):
    """Generic self-driving sensor set: roof pod with a spinning-lidar style drum, and pods on all four corners."""
    dk, z = lin('#17191c'), z0; df = rf + .25; ff_, fr_ = {1.61: (1.78, 1.98), 1.845: (1.90, 2.04), 1.965: (1.54, 1.66)}[z0]
    if not q:
        cbox(m, 'gloss', (0, rf, z + .05), (1.0, .85, .10), PAINT, 0); lathe(m, 'gloss', [(0, .17), (.24, .16), (.24, 0)], 6, dk, lambda P: np.stack([P[:, 1], P[:, 2] + rf, P[:, 0] + z + .10], 1)); k = Mesh(); cbox(k, 'gloss', (b.at(ff_ - .05, .90) + .04, ff_ - .08, .92), (.12, .16, .18), dk, 0); both(m, k); return
    up = lambda x, f, h: (lambda P: np.stack([P[:, 1] + x, P[:, 2] + f, P[:, 0] + h], 1)); extr = lambda X: X * np.stack([1 - .18 * np.clip(X[:, 2], 0, 1), np.where(X[:, 1] > 0, 1 - .18 * np.clip(X[:, 2], 0, 1), 1), np.ones(len(X))], 1)
    blob(m, 'gloss', (0, rf, z + .02), (1.16, 1.02, .17), PAINT, .38, 20, 8, warp=extr)
    lathe(m, 'gloss', [(.09, .205), (.115, .20), (.125, .175), (.30, .168), (.315, .172), (.345, .150), (.362, .09), (.366, 0)], 20, [PAINT, PAINT, dk, PAINT, PAINT, PAINT, PAINT], up(0, rf, z - .005), 45)
    for x, f, sx, sf in ((.26, .222, .09, .03), (0, .228, .13, .03), (.55, .02, .03, .09), (.565, -.50, .03, .09), (.30, -.745, .09, .03)): [cbox(m, 'gloss', (s * x, f + df, z + .035), (sx, sf, .05), dk, .01) for s in ((1, -1) if x else (1,))]
    k = Mesh(); x = b.at(ff_, .88)
    lathe(k, 'gloss', [(-.10, .0), (-.095, .06), (-.06, .068), (.07, .068), (.10, .058), (.112, 0)], 12, [PAINT, PAINT, dk, PAINT, PAINT], up(x + .045, ff_ + .02, .90), 40); cbox(k, 'gloss', (x + .0, ff_ + .02, .86), (.10, .10, .06), PAINT, .015)
    x = b.at(-fr_, .92); lathe(k, 'gloss', [(-.09, .0), (-.085, .05), (-.05, .058), (.06, .058), (.085, .05), (.095, 0)], 10, [PAINT, PAINT, dk, PAINT, PAINT], up(x + .03, -fr_ + .01, .99), 40); cbox(k, 'gloss', (x, -fr_ + .01, .95), (.08, .08, .05), PAINT, .012)
    cbox(k, 'gloss', (.50, .22 + df, z + .015), (.10, .12, .075), dk, .02); both(m, k)

# ==== AV BLOCK: driverless fleets of our own design ================================================================
# Two invented operators: LIRRO (white cars with a cobalt and saffron sweep) and PELLOO (burgundy city pods with sand trim). Nothing here follows a real maker's car, livery or mark.
# av_robotaxi / av_robovan / av_shuttle (L): L = 2 near (glass you can see through, cabin, lettering), 1 middle, 0 far (one part).
SKY, SKYD, LINE, INKB, SAND, SNOW = lin('#93cdea'), lin('#5fadd8'), lin('#2f7fb5'), lin('#1f5f93'), lin('#6db4dc'), lin('#f3f6f7')      # light blue and white; the van's light blue is its tint, PAINT.robovan
AVGL, PIANO, SEATC, SEATD, LEDW, LEDR = lin('#12161a'), lin('#0d0e10'), lin('#8c8f96'), lin('#4a4d55'), lin('#ffffff'), lin('#ff2418')
def _rp(P, r, n=3):
    """Open line with rounded corners."""
    P = [np.array(p, float) for p in P]; out = [P[0]]
    for a, p, b in zip(P, P[1:], P[2:]):
        la, lb = np.linalg.norm(a - p), np.linalg.norm(b - p); c = min(r, la * .5, lb * .5); s, e = p + (a - p) / la * c, p + (b - p) / lb * c; out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e for t in np.linspace(0, 1, n + 1)]
    return out + [P[-1]]
_G = {'I': (0, [[(0, 1), (0, 0)]]), 'L': (.46, [[(0, 1), (0, 0), (.46, 0)]]), 'O': (.62, [[(.31, 1), (0, 1), (0, 0), (.62, 0), (.62, 1), (.31, 1)]]), 'D': (.58, [[(.2, 1), (.58, 1), (.58, 0), (.0, 0), (0, 1), (.2, 1)]]), 'R': (.56, [[(0, 0), (0, 1), (.54, 1), (.54, .45), (0, .45)], [(.27, .45), (.56, 0)]]),
      'P': (.54, [[(0, 0), (0, 1), (.54, 1), (.54, .42), (0, .42)]]), 'E': (.48, [[(.48, 1), (0, 1), (0, 0), (.48, 0)], [(0, .5), (.42, .5)]]), 'V': (.60, [[(0, 1), (.30, 0), (.60, 1)]]), 'S': (.52, [[(.52, 1), (0, 1), (0, .52), (.52, .52), (.52, 0), (0, 0)]]),
      '0': (.54, [[(.27, 1), (0, 1), (0, 0), (.54, 0), (.54, 1), (.27, 1)]]), '1': (.22, [[(0, .8), (.22, 1), (.22, 0)]]), '2': (.52, [[(0, 1), (.52, 1), (.52, .52), (0, .52), (0, 0), (.52, 0)]]), '3': (.52, [[(0, 1), (.52, 1), (.52, 0), (0, 0)], [(.1, .52), (.52, .52)]]), '4': (.56, [[(.42, 0), (.42, 1), (0, .3), (.56, .3)]]),
      '6': (.54, [[(.50, 1), (0, 1), (0, 0), (.54, 0), (.54, .56), (0, .56)]]), '7': (.52, [[(0, 1), (.52, 1), (.16, 0)]]), '8': (.54, [[(.27, 1), (0, 1), (0, 0), (.54, 0), (.54, 1), (.27, 1)], [(0, .52), (.54, .52)]]), '-': (.36, [[(0, .5), (.36, .5)]]), ' ': (.3, [])}
_SHARP = 'LEV147-I'
def av_text(text, H, t=.17, gap=.26, slant=0., n=3):
    """Lettering of our own as plain polygons without holes, cap height H, from (0,0) to the reader's right. Returns polygons and total width."""
    out, x = [], 0.
    for ch in text:
        w, S = _G[ch]; g = shapely.unary_union([LineString(q if ch in _SHARP else _rp(q, .26, n)).buffer(t / 2, cap_style='flat', join_style='mitre', mitre_limit=3) for q in S]) if S else None; Q = [g] if g is not None else []
        while Q:
            a = Q.pop()
            if a.is_empty or a.area < 1e-5: continue
            if a.geom_type != 'Polygon': Q += [k for k in a.geoms if k.geom_type == 'Polygon']; continue
            if len(a.interiors): c = Polygon(a.interiors[0]).centroid.x; Q += [a.intersection(shapely.box(-9, -9, c, 9)), a.intersection(shapely.box(c, -9, 9, 9))]; continue
            p = np.array(a.simplify(.004).exterior.coords)[:-1]; out.append(np.stack([(p[:, 0] + x + slant * p[:, 1]) * H, p[:, 1] * H], 1))
        x += w + gap + (t if ch != ' ' else 0)
    return out, (x - gap - t) * H
def av_side_text(b, text, f, h, H, col, part='gloss', **k):
    """The same words on both flanks, each side reading left to right, centred on f."""
    P, w = av_text(text, H, **k)
    for p in P: b.S(np.stack([f - w / 2 + p[:, 0], h + p[:, 1]], 1), part, col, where=1); b.S(np.stack([f + w / 2 - p[:, 0], h + p[:, 1]], 1), part, col, where=-1)
def av_strip_text(b, text, u, v, H, col, rear=True, part='gloss', **k):
    """Words across the car on the strip; u is the foot of the letters, v the centre (fraction of half width). rear: read from behind or from above behind."""
    P, w = av_text(text, H, **k); s = 1 if rear else -1
    for p in P: b.P([(u - s * y, v + s * (x - w / 2) / b.Wr) for x, y in p], part, col)
_DOT = {'J': '00111 00010 00010 00010 00010 10010 01100', 'M': '10001 11011 10101 10101 10001 10001 10001', 'K': '10001 10010 10100 11000 10100 10010 10001', 'A': '01110 10001 10001 11111 10001 10001 10001', 'T': '11111 00100 00100 00100 00100 00100 00100', '7': '11111 00001 00010 00100 01000 01000 01000', '2': '01110 10001 00001 00110 01000 10000 11111', '>': '01000 00100 00010 00001 00010 00100 01000'}
def av_dots(m, text, c, ux, uz, pitch, col, part='lamps'):
    """Dot-matrix characters centred on c; ux is the reader's right, uz up."""
    ux, uz, c = np.array(ux, float) * pitch, np.array(uz, float) * pitch, np.array(c, float); W = len(text) * 6 - 1; Q = []
    for i, ch in enumerate(text):
        for r, row in enumerate(_DOT[ch].split()):
            for k, v in enumerate(row):
                if v == '1': p = c + ux * (i * 6 + k - W / 2 + .5) + uz * (3 - r); Q.append([p - .38 * ux - .38 * uz, p + .38 * ux - .38 * uz, p + .38 * ux + .38 * uz, p - .38 * ux + .38 * uz])
    m.quads(part, Q, col, 0)
def av_stack(m, part, poly, levels, cols, top, crown=.0, smooth=50, xf=None):
    """Housing from a plan outline (x,f): levels (h, scale x, scale f, move f); cols one per band; closed on top."""
    P = np.array(poly, float); P = P if Polygon(P).exterior.is_ccw else P[::-1]; c = P.mean(0); n = len(P); R = [np.concatenate([(P - c) * [a, d] + c + [0, e], np.full((n, 1), h)], 1) for h, a, d, e in levels]; Q, C = [], []
    for A, B, k in zip(R, R[1:], cols): Q += [[A[j], A[(j + 1) % n], B[(j + 1) % n], B[j]] for j in range(n)]; C += [k] * n
    T = R[-1]; o = np.array([*T[:, :2].mean(0), T[0, 2] + crown]); fx = (lambda X: xf(X.reshape(-1, 3)).reshape(X.shape)) if xf else (lambda X: X)
    m.quads(part, fx(np.array(Q)), np.array(C), smooth); m.tris(part, fx(np.array([[T[j], T[(j + 1) % n], o] for j in range(n)])), top, smooth)
def av_wheel(r, w, q, k=.745, kind='petal', face=lin('#c9ccd0'), dark=lin('#17181a'), part='wheels'):
    """Large aero wheel with a thin tyre; outside faces +x, hub at the origin."""
    m = Mesh(); hw = w / 2; R = r * k
    if q == 0:
        lathe(m, part, [(-hw, r * .72), (-hw, r), (hw, r), (hw, R)], 12, TYRE, smooth=30); lathe(m, part, [(hw - .002, R), (hw - .004, R * .86), (hw - .010, R * .50), (hw - .008, 0)], 12, [dim(face, .8), dim(face, .34) if kind != 'cover' else dim(face, .7), dim(face, .8)], smooth=80); return m
    n = {1: 12, 2: 26}[q]; tp = [(-hw, r * .74), (-hw + .010, r * .97), (-hw + .045, r), (hw - .045, r), (hw - .020, r * .985), (hw, r * .90), (hw - .010, R + .006)] if q == 2 else [(-hw, r * .74), (-hw + .02, r), (hw - .03, r), (hw - .006, R + .004)]
    lathe(m, part, tp, n, TYRE, smooth=48); lathe(m, part, [(hw - .010, R + .008), (hw - .001, R + .003), (hw - .004, R - .006)], n, [dim(face, 1.1), face], smooth=40) if q == 2 else None; lathe(m, part, [(-hw + .02, 0), (-hw + .012, r * .8)], 8, BLACK, smooth=0)
    fn = lambda p: np.stack([hw - .010 - .016 * np.exp(-((np.hypot(p[:, 0], p[:, 1]) / R - .42) / .22) ** 2), p[:, 0], p[:, 1]], 1); ns = 2 if q == 2 else 0; regs = [Reg(circle((0, 0), R - .003, n), part, face)]
    def pol(a, f): f = np.array(f, float); return np.stack([f[:, 1] * R * np.cos(a + f[:, 0]), f[:, 1] * R * np.sin(a + f[:, 0])], 1)
    slot = lambda P, dep=.022, col=dark, rr=.014: regs.append(Reg(rnd(P, rr, ns), part, col, depth=dep if q == 2 else 0, wall=dim(face, .35)))
    if kind == 'petal':          # five wide closed petals parted by raked dark openings, a dark outer groove
        for i in range(5):
            a = i * 2 * math.pi / 5 + math.pi / 2; slot(pol(a, [(-.20, .90), (-.02, .915), (.16, .90), (.06, .62), (-.10, .34), (-.20, .33), (-.15, .60)])); slot(pol(a, [(.31, .91), (.42, .915), (.34, .70), (.24, .56), (.24, .66)]), .0, dim(face, .16), .008) if q == 2 else None
    elif kind == 'rays':         # a nearly closed disc with two rings of short cuts
        for i in range(10): a = i * math.pi / 5; slot(pol(a, [(-.115, .92), (.115, .92), (.085, .66), (-.085, .66)])); slot(pol(a + math.pi / 10, [(-.075, .58), (.075, .58), (.06, .40), (-.06, .40)]), .0, dim(dark, 1.4), .006) if q == 2 else None
    elif kind == 'cover':        # a plain cover with one ring and a crescent
        slot([*pol(0, [(t, .86) for t in np.linspace(.35, 2.79, 14 if q == 2 else 6)]), *pol(0, [(t, .70) for t in np.linspace(2.72, .42, 14 if q == 2 else 6)])], .010, dark, .01); slot([*pol(math.pi, [(t, .86) for t in np.linspace(.35, 2.79, 14 if q == 2 else 6)]), *pol(math.pi, [(t, .70) for t in np.linspace(2.72, .42, 14 if q == 2 else 6)])], .010, dark, .01)
    regs.append(Reg(circle((0, 0), R * .15, 14 if q == 2 else 6), part, dim(face, .55)))
    if q == 2: regs.append(Reg(circle((0, 0), R * .10, 12), part, dark))
    k_ = Mesh(); patch(k_, fn, regs, pts=[p for rr in ((.3, .55) if q == 2 else ()) for p in circle((0, 0), R * rr, 10)], seg=.09 if q == 2 else .4, bseg=.012); m.merge(k_); return m
def av_wheels(m, b, x, r, w, q, part, **k):
    W = av_wheel(r, w, q, part=part, **k)
    for f in b.axles: m.merge(W, shift((x, f, r))); m.merge(W, lambda P, f=f: P * np.array([-1, 1, 1.]) + np.array([-x, f, r]), True)
def av_seat(m, c, face=1, w=.46, col=SEATC, acc=SEATD, back=.66):
    """Plain moulded seat, hip point c; face 1 looks forward, -1 rearward."""
    k = Mesh(); p = 'matte'; blob(k, p, (0, .02, -.06), (w, .50, .15), acc, .4, 8, 3); X = rot('x', 14, (0, -.22, 0)); blob(k, p, (0, -.24, back / 2 - .06), (w * .96, .12, back), col, .4, 8, 4, xf=X); blob(k, p, (0, -.245, back + .05), (w * .55, .085, .17), acc, .5, 6, 3, xf=X); cbox(k, p, (0, 0, -.18), (w * .7, .36, .14), BLACK, 0)
    m.merge(k, shift(c) if face == 1 else (lambda P: P * np.array([-1, -1, 1.]) + np.array(c)))
def av_rider(m, c, face=1, coat=lin('#7a3b34'), hair=lin('#1d1613'), skin=lin('#9c7053'), phone=True):
    """A seated passenger in few triangles, no likeness."""
    k = Mesh(); p = 'matte'; blob(k, p, (0, -.10, .25), (.40, .23, .56), coat, .75, 8, 5); tube(k, p, [(0, -.11, .50), (0, -.09, .62)], .05, skin, 6, False); blob(k, p, (0, -.075, .70), (.15, .19, .23), skin, .95, 9, 7); blob(k, p, (0, -.115, .735), (.172, .185, .20), hair, .9, 9, 6)
    for s in (-1, 1): tube(k, p, [(s * .19, -.10, .43), (s * .235, .04, .20), (s * .10, .25, .20)], [.06, .05, .036], coat, 5); tube(k, p, [(s * .09, -.02, .03), (s * .10, .40, .07), (s * .10, .46, -.28)], [.08, .065, .05], lin('#23262e'), 5)
    if phone: cbox(k, p, (.04, .29, .24), (.07, .012, .14), PIANO, 0, xf=rot('x', -30, (.04, .29, .24)))
    m.merge(k, shift(c) if face == 1 else (lambda P: P * np.array([-1, -1, 1.]) + np.array(c)))
def av_corner(m, b, f, h, L, fwd=1, size=(.15, .40, .15), base=PAINT, part='gloss'):
    """Sensor blister that grows out of the bodywork: a painted fairing with a dark window drum and a washer jet at its end."""
    x = b.at(f, h); k = Mesh(); sx, sf, sh = size
    if L == 0: cbox(k, part, (x, f, h), (sx * .7, sf * .7, sh * .8), base, 0); both(m, k); return
    long = lambda X: X * np.stack([np.where(X[:, 1] * fwd < 0, 1 - .55 * np.abs(X[:, 1]) ** 1.5, 1), np.ones(len(X)), np.where(X[:, 1] * fwd < 0, 1 - .45 * np.abs(X[:, 1]) ** 1.5, 1)], 1); n = (14, 8) if L == 2 else (7, 3)
    blob(k, part, (x - .012, f - fwd * sf * .20, h), (sx, sf, sh), base, .62, *n, warp=long); up = lambda P: np.stack([P[:, 1] + x + sx * .10, P[:, 2] + f, P[:, 0] + h], 1); r = sx * .40
    lathe(k, part, [(-sh * .42, 0), (-sh * .40, r * .92), (-sh * .27, r), (-sh * .24, r * .94), (sh * .24, r * .94), (sh * .27, r), (sh * .40, r * .88), (sh * .43, 0)] if L == 2 else [(-sh * .42, 0), (-sh * .3, r), (sh * .3, r), (sh * .43, 0)], 14 if L == 2 else 6, [base, base, base, PIANO, base, base, base] if L == 2 else [base, PIANO, base], up, 40)
    if L == 2: cbox(k, 'matte', (x + sx * .10, f - fwd * r * .9, h + sh * .34), (.016, .030, .012), TRIM, .003)
    both(m, k)
def av_pod(m, z, rf, L, W=1.0, D=.80, H=.105, drum=(.082, .10), base=PAINT, text='JM', side=True, accent=None, part='gloss'):
    """Low faired roof pod: a wing-like housing with a dark window band, camera eyes, wipers, a short spinning drum, and a small rider display on the front edge and flanks."""
    ol = rnd([(-W / 2, -D * .34), (-W * .40, -D * .5), (W * .40, -D * .5), (W / 2, -D * .34), (W / 2, D * .22), (W * .33, D * .5), (-W * .33, D * .5), (-W / 2, D * .22)], .12, {0: 0, 1: 1, 2: 4}[L]) + [0, rf]
    if L == 0: av_stack(m, part, ol, [(z - .05, 1, 1, 0), (z + H * .2, 1, 1, 0), (z + H * .72, .96, .94, -.01), (z + H, .80, .74, -.03)], [base, PIANO, base], base, 0)
    else: av_stack(m, part, ol, [(z - .06, .97, .97, 0), (z + H * .10, 1, 1, 0), (z + H * .20, .995, .995, 0), (z + H * .22, .985, .985, 0), (z + H * .66, .965, .955, -.008), (z + H * .68, .975, .965, -.008), (z + H * .84, .93, .90, -.014), (z + H * .97, .80, .74, -.026)], [base, base, dim(BLACK, .6), PIANO, dim(BLACK, .6), base, base], base, H * .06, 55)
    r, h = drum; up = lambda P: np.stack([P[:, 1], P[:, 2] + rf - .04, P[:, 0] + z + H * .98], 1)
    if L == 0: lathe(m, part, [(-.01, r * 1.1), (h * .85, r), (h, 0)], 7, [PIANO, base], up); return
    lathe(m, part, [(-.012, r * 1.35), (.010, r * 1.12), (.012, r), (h * .74, r * .97), (h * .76, r * 1.03), (h * .92, r * .94), (h, r * .55), (h * 1.01, 0)] if L == 2 else [(-.012, r * 1.3), (.012, r), (h * .76, r), (h, r * .6), (h, 0)], 24 if L == 2 else 10, [base, dim(BLACK, .7), PIANO, dim(BLACK, .7), base, base, base] if L == 2 else [base, PIANO, base, base], up, 40)
    y0 = rf + D * .5 * .97; zc = z + H * .44
    if L == 2:
        for i in range(18): a = i * math.pi / 9; cbox(m, part, (r * .985 * math.sin(a), rf - .04 + r * .985 * math.cos(a), z + H * .98 + h * .40), (.004, .004, h * .60), dim(TRIM, 1.4), 0) if i % 2 else None
        for x, f, sx, sf in ((.235, y0 - .004, .050, .03), (.40, rf + D * .375, .03, .05), (W * .485, rf - .06, .03, .055), (W * .485, rf - .20, .03, .040), (.27, rf - D * .485, .055, .03)):
            for s in (-1, 1): cbox(m, part, (s * x, f, zc), (sx, sf, H * .34), lin('#2c3640'), .0); cbox(m, part, (s * x, f, zc), (sx * .5 if sx > sf else sx + .006, sf * .5 if sf > sx else sf + .006, H * .17), lin('#07080a'), 0)
        for s in (-1, 1): tube(m, 'matte', [(s * .285, y0 + .010, z + H * .18), (s * .20, y0 + .016, z + H * .60)], .004, BLACK, 4, False); cbox(m, 'matte', (s * .30, y0 + .006, z + H * .16), (.02, .02, .016), TRIM, 0); cbox(m, 'matte', (s * W * .492, rf - .13, z + H * .74), (.018, .03, .010), TRIM, 0)
    dc = LEDW
    if L == 2 and text:
        cbox(m, part, (0, y0 + .000, zc), (.25, .018, H * .62), PIANO, 0); av_dots(m, text, (0, y0 + .0100, zc), (-1, 0, 0), (0, 0, 1), .0076, dc)
        if side:
            for s in (-1, 1): cbox(m, part, (s * (W * .490 + .002), rf + .085, zc), (.018, .17, H * .62), PIANO, 0); av_dots(m, text, (s * (W * .490 + .0120), rf + .085, zc), (0, s, 0), (0, 0, 1), .0076, dc)
    elif text and L == 1: m.quads(part, [[(x0, y0 + .004, zc - .014), (x0 - .05, y0 + .004, zc - .014), (x0 - .05, y0 + .004, zc + .014), (x0, y0 + .004, zc + .014)] for x0 in (.055, -.005)], dim(LEDW, .55), 0)
    if accent is not None: [cbox(m, part, (s * W * .30, rf - .10, z + H * .935), (.10, .30, .012), accent, 0) for s in (-1, 1)]
def av_glass(b, poly, L, r, rim=GASKET, d=.016, cuts=(), glass=AVGL):
    """Side glass: dark surround, then panes parted at cuts [(f, width)]."""
    pl = rnd(poly, r, {0: 0, 1: 2, 2: 5}[L]); 
    if L: b.S(pl, 'gloss', rim)
    G = Polygon(pl).buffer(-d if L else -.004); e = [9.] + [v for p, w in cuts for v in (p + w / 2, p - w / 2)] + [-9.]
    for i in range(0, len(e), 2):
        q = G.intersection(shapely.box(e[i + 1], 0, e[i], 4))
        for g in (q.geoms if q.geom_type == 'MultiPolygon' else [q]):
            if g.area > 1e-3: b.S(np.array(g.simplify({0: .02, 1: .004, 2: .0008}[L]).exterior.coords)[:-1], 'glass' if L == 2 else 'gloss', glass if L else dim(glass, 1.6), lo=True)
class AVkit:
    """Shared drawing help on a Body: heights on nose and tail turned into strip coordinates, bands that wrap round the corners."""
    def __init__(s, b, L): s.b, s.L = b, L; s.hi = L == 2
    def F(s, h): return s.b.uh(h, 'fl', 'hm', 1)
    def T(s, h): return s.b.uh(h, 'rg', 'rd', 1)
    def fq(s, lo, hi, v0, v1, w0=None, w1=None): return [(s.F(lo), v0), (s.F(lo), v1), (s.F(hi), v1 if w1 is None else w1), (s.F(hi), v0 if w0 is None else w0)]
    def tq(s, lo, hi, v0, v1, w0=None, w1=None): return [(s.T(hi), v0 if w0 is None else w0), (s.T(hi), v1 if w1 is None else w1), (s.T(lo), v1), (s.T(lo), v0)]
    def wrap(s, lo, hi, L, end='F', part='gloss', col=PIANO, rise=0., taper=1., lo_=True):
        """Carry a nose or tail band L metres on along the flank."""
        u = s.F if end == 'F' else s.T; g = -1 if end == 'F' else 1; a, z = s.b.E(u(hi)), s.b.E(u(lo)); m = (a[1] + z[1]) / 2 + rise; h = (a[1] - z[1]) / 2 * taper; s.b.S([a - [g * .004, 0], (a[0] + g * L, m + h), (z[0] + g * L * .94, m - h), z - [g * .004, 0]], part, col, lo=lo_)
    def handle(s, f, h, L=.20, col=PAINT):
        if s.L < 2: return
        s.b.S([(f + L / 2, h - .015), (f + L / 2, h + .015), (f - L / 2, h + .015), (f - L / 2, h - .015)], 'matte', GAP, .013); s.b.S([(f + L / 2 - .005, h - .0105), (f + L / 2 - .005, h + .0105), (f - L / 2 + .005, h + .0105), (f - L / 2 + .005, h - .0105)], 'gloss', col, .010)
AV_SEC = [(0, .078), (.055, .040), (.105, .018, 1), (.17, .046), (.40, .060), (.64, .030), (.83, 0, 1), (.90, .012), (1.0, .040)]
def av_body(L, prof, W, rock, belt, axles, r, sec=AV_SEC, **k):
    if not L: sec = [(0, .040), (.12, .030), (.83, .004), (1, .036)]
    mid = dict(coarse=6.0, tol=.040) if L == 1 else dict(coarse=1.2, tol=.0055) if L == 2 else {}
    b = Body(prof, W=W, rock=[(3, rock), (0, rock), (-3, rock)], belt=belt, sec=sec, axles=axles, r=r, lod=min(L, 1), ends=[(0, .05), (.10, .028), (.25, .016), (.45, .010), (.80, .004), (1, sec[-1][1])] if L else None, **{**dict(ledge=.026, tum=.30, curv=.10, flare=.012 if L else .004, arch=.034), **mid, **k}); b.nr = {0: 0, 1: 0, 2: 3}[L]; b.na = {0: 9, 1: 12, 2: 26}[L]; return b, AVkit(b, L)
def av_pane(b, a, z, d, L, k=.92, wf=0.):
    e = [(u, 1 - float(b.rho(u)) * k - d - wf * i) for i, u in enumerate(np.linspace(a, z, {0: 2, 1: 3, 2: 7}[L]))]; return e + [(u, -v) for u, v in e[::-1]]

# ---------------------------------------------------------------- LIRRO crossover
def av_robotaxi(L=2):
    g, mt = 'gloss', 'matte'; hi = L == 2; F_, R_, r, rk = 1.50, -1.47, .372, .215
    prof = [('fb', (2.15, .225), (1.95, .225), 0, .30, .5, 0), ('fl', (2.285, .29), (2.00, .29), .05, .30, .5, 0), ('fm', (2.34, .56), (2.03, .56), .10, .30, .5, .010), ('fn', (2.285, .895), (1.985, .880), .075, .24, .5, .012), ('hm', (1.84, 1.035), (1.79, .988), .28, .12, .55, .006), ('cw', (1.29, 1.095), (1.20, 1.035), .10, .07, .6, .010),
            ('wt', (.38, 1.535), (.30, 1.468), .34, .10, .6, .006), ('rm', (-.30, 1.615), (-.34, 1.543), .50, .10, .6, .006), ('rr', (-1.50, 1.550), (-1.47, 1.475), .30, .10, .6, .008), ('sp', (-2.05, 1.430), (-1.87, 1.360), .015, .10, .6, 0), ('su', (-1.985, 1.385), (-1.88, 1.330), .02, .10, .6, 0), ('rg', (-2.215, 1.060), (-2.03, 1.045), .04, .20, .5, .006),
            ('tb', (-2.275, .915), (-2.06, .915), .06, .30, .45, 0), ('rb', (-2.34, .655), (-2.07, .655), .08, .30, .45, .006), ('rd', (-2.285, .37), (-2.03, .37), .04, .30, .45, 0), ('re', (-2.12, .235), (-1.92, .235), 0, .30, .45, 0)]
    b, K = av_body(L, prof, [(2.3, .815), (1.95, .885), (1.50, .922), (.6, .918), (-.5, .920), (-1.47, .936), (-1.95, .898), (-2.3, .83)], rk, [(2.3, .915), (1.9, .965), (1.5, 1.010), (1.0, 1.040), (0, 1.058), (-1.0, 1.078), (-1.8, 1.095), (-2.2, 1.075)], (F_, R_), r, tum=.33)
    U, E, D = b.u, b.E, b.D
    # --- livery first, so lamps, glass and joints are drawn over it: a cobalt sweep that climbs from the front door to the tail, saffron edge, three fading bars ahead of it
    up_ = spl([(.92, .345), (.30, .430), (-.45, .605), (-1.15, .845), (-1.72, 1.12), (-2.05, 1.36)], {0: 4, 1: 7, 2: 16}[L]); dn = [(-2.40, 1.36), (-2.40, .52), (-1.80, .50), (-1.0, .335), (0, .315)]; b.S([*up_, *dn], g, SKY, lo=True)
    dk = spl([(-.55, .335), (-1.05, .44), (-1.6, .66), (-2.12, .90)], {0: 3, 1: 5, 2: 12}[L]); b.S([*dk, (-2.40, .98), (-2.40, .52), (-1.80, .50), (-1.0, .335)], g, SKYD, lo=True)
    if 1: s2 = np.array(up_); n_ = np.gradient(s2, axis=0); n_ = np.stack([-n_[:, 1], n_[:, 0]], 1) / np.linalg.norm(n_, axis=1)[:, None]; n_ *= np.sign(n_[:, 1:2]); a = s2 + n_ * .016; w_ = np.linspace(.010, .034, len(a))[:, None]; b.S([*a, *(a + n_ * w_)[::-1]], g, LINE, lo=True)
    b.P(K.tq(.54, .885, .60, 1, .80, 1), g, SKYD, 0, mir=True, lo=True)
    # --- lower body
    sill = [(F_ - b.R, rk + .120), (F_ - b.R, .05), (R_ + b.R, .05), (R_ + b.R, rk + .120)]; b.S(sill, mt, TRIM, lo=True)
    for a in (F_, R_): b.S(circle((a, r + .012), b.R + .020, {0: 9, 1: 20, 2: 48}[L]), mt, TRIM) if hi else None
    # --- screens: one dark sheet from bonnet to tailgate
    w0, w1 = U('cw', .055), U('wt', .02); GL = 'glass' if hi else g; gc = AVGL if L else dim(AVGL, 1.6)
    if L: b.P([(w0 - .06, -.93), (w0 - .06, .93), (w0 + .02, .90), (w0 + .02, -.90)], mt, BLACK, .01); b.P(av_pane(b, w0 - .02, U('rr', .30), 0, L), g, PIANO, .05)
    b.P(av_pane(b, w0 + .005, w1, .030, L), GL, gc, .05, lo=True); b.P(av_pane(b, U('wt', .13), U('rr', .22), .05, L), g, lin('#0f1114'), .06, lo=True)
    if hi: b.Pgap([(U('rm', .30), -.80), (U('rm', .30), .80)], .012)
    q0, q1 = U('su', .02), U('rg', -.035); L and b.P(av_pane(b, q0 - .018, q1 + .03, .02, L), g, PIANO, .05); b.P(av_pane(b, q0, q1, .06, L), GL, gc, .05, lo=True)
    # --- side glass and door joints
    dlo = [(.95, 1.062), (.38, 1.385), (.10, 1.465), (-.30, 1.494), (-1.0, 1.468), (-1.52, 1.388), (-1.84, 1.212), (-1.78, 1.134), (-.5, 1.100), (.4, 1.080)]; av_glass(b, dlo, L, [.02, .1, .1, .1, .1, .1, .05, .04, .1, .1], cuts=[(-.17, .055), (-1.20, .045)])
    if L:
        w = .0075; sl = lambda a, z, k=8: [(x, rk + .165 * (float(b.belt(x)) - rk)) for x in np.linspace(a, z, k)]; b.Sgap(spl([(.96, 1.06), (1.02, .95), (1.045, .78), (1.02, .55), (.98, .36)], 12 if hi else 4), w); b.Sgap([(-.195, 1.08), (-.21, .78), (-.205, .36)], w); b.Sgap(spl([(-1.215, 1.10), (-1.235, 1.00), (-1.16, .85), (-1.045, .68), (-.985, .50), (-.97, .36)], 14 if hi else 4), w); b.Sgap(sl(.99, -.97), w)
        K.handle(-.06, .945); K.handle(-1.03, .965)
        hv = [tuple(p) for p in spl([(U('cw', -.03), .90), (U('hm', .1), .885), (U('fn', .20), .85), (U('fn', .065), .76)], 12 if hi else 4)] + [(U('fn', .055), .68), (U('fn', .055), 0)]; b.Pgap(hv + [(u, -v) for u, v in hv[-2::-1]], w)
    # --- face: a slim dark visor right across the nose holding a broken light line, three square lamps at each end; the rest is closed
    v0, v1 = .745, .832; b.P(K.fq(v0, v1, -1, 1), g, PIANO, 0, lo=True); K.wrap(v0, v1, .34, 'F', rise=.030, taper=.42)
    lm = 'lamps' if L else g; b.P(K.fq(.800, .814, .16, 1), lm, LEDW, 0, mir=True, lo=not L); K.wrap(.800, .814, .27, 'F', lm, LEDW, rise=.022, lo_=False)
    if L:
        for i in range(3): v = .655 + i * .105; hi and b.P(K.fq(.754, .791, v, v + .080), g, BUCKET, .006, mir=True, depth=.010); b.P(K.fq(.761, .784, v + .012, v + .066), lm, LAMP, .004, mir=True, depth=.008 if hi else 0)
        hi and b.P(K.fq(.754, .791, -.055, .055), g, lin('#2c3640'), .010)
    b.P(K.fq(.285, .420, -.60, .60, -.54, .54), mt, BLACK, .02, lo=True, depth=.035 if L else 0, wall=TRIM)
    if L:
        for h in (.325, .365) if hi else (): b.P(K.fq(h, h + .009, -.56, .56), g, lin('#34383d'), 0, depth=.014)
        b.P(K.fq(.30, .405, -.17, .17), g, PIANO, .012, depth=.004); b.P(K.fq(.29, .44, .73, .90, .79, .92), mt, BLACK, .016, mir=True, depth=.03, wall=TRIM); b.P([(U('fb'), -1), (U('fb'), 1), (U('fl', .012), 1), (U('fl', .012), -1)], mt, TRIM, 0)
        if hi: av_strip_text(b, 'LIRRO', K.F(.640), 0, .050, INKB, rear=False, t=.19)
    # --- tail: a thin red line between two stepped ends, dark under-panel
    b.P(K.tq(.925, .990, -1, 1), g, PIANO, 0, lo=True); K.wrap(.925, .990, .30, 'T', rise=.012, taper=.5); br = 'lamps' if L else g
    b.P(K.tq(.963, .975, -.60, .60), br, LEDR, 0, lo=not L); b.P(K.tq(.934, .981, .66, 1), br, LEDR if L else RED, .004, mir=True, lo=True); K.wrap(.950, .976, .22, 'T', br, LEDR, rise=.010, taper=.7, lo_=False)
    if L:
        [b.P(K.tq(.940, .960, v, v + .035), g, PIANO, 0, mir=True) for v in (.74, .83, .92) if hi]; w = .0075; ld = [(U('su', .03), .97), (K.T(1.01), .93), (K.T(.90), .83), (K.T(.60), .76)]; [b.Pgap([(u, s * v) for u, v in ld], w) for s in (1, -1)]; b.Pgap([(ld[-1][0], -.76), (ld[-1][0], .76)], w)
        b.P(K.tq(.665, .830, -.26, .26), g, dim(PIANO, 1.5), .02, depth=.014)
    uz = K.T(.475); b.P([(uz, -.70), (uz, .70), (uz + .05, .86), (uz + .05, 1), (U('re'), 1), (U('re'), -1), (uz + .05, -1), (uz + .05, -.86)], mt, TRIM, .015, lo=True)
    if L: [b.P([(uz + .035, v), (uz + .035, v + .16), (uz + .055, v + .17), (uz + .055, v + .01)], g, REDLO, .004, mir=True) for v in (.60,)]
    # --- words and numbers
    if hi:
        av_side_text(b, 'LIRRO', .47, .700, .125, INKB, t=.19, slant=.0); av_side_text(b, 'DRIVERLESS', .52, .480, .048, lin('#30343c'), t=.17); av_side_text(b, '0417', -1.50, .835, .085, INKB, t=.18); av_strip_text(b, '0417', U('rr', .43), .58, .10, INKB, t=.18)
    elif L: av_side_text(b, 'LIRRO', .47, .700, .125, INKB, t=.19, n=1)
    m = b.build(vcols=(.28, .52, .66) if hi else (.55,)); av_liner(m, b, U('cw', .02), U('rg', -.02), 1.0) if hi else None
    # --- sensors: one low roof pod and four corner blisters, slim camera arms instead of mirrors
    av_pod(m, 1.600, -.26, L, W=1.02, D=.84, H=.11, accent=None); av_corner(m, b, 1.90, .885, L, 1, (.115, .46, .105)); av_corner(m, b, -1.93, 1.050, L, -1, (.105, .40, .10))
    if L:
        k = Mesh(); x = b.at(.74, 1.08); av_stack(k, g, rnd([(x - .02, .70), (x + .15, .715), (x + .17, .775), (x + .15, .83), (x - .02, .80)], .02, 2 if hi else 0), [(1.072, .92, .9, 0), (1.082, 1, 1, 0), (1.098, 1, 1, 0), (1.108, .9, .8, 0)], [PIANO] * 3, PIANO, 0); cbox(k, g, (x + .11, .712, 1.09), (.05, .012, .018), lin('#33404a'), 0) if hi else None; both(m, k)
        k = Mesh(); x = b.at(1.17, .83); cbox(k, g, (x + .002, 1.17, .83), (.018, .10, .045), PIANO, .006); both(m, k); plate(m, D(K.T(.745))[0] - .000, .747, -1, '9L0417' if hi else None, 0, 1); plate(m, D(K.F(.50))[0] + .012, .480, 1, '9L0417' if hi else None, 0, 1)
        if hi: wiper(m, b, w0 - .012, .62, w0 + .022, -.10); wiper(m, b, w0 - .012, -.12, w0 + .024, -.78)
        cbox(m, mt, (0, 0, rk + .05), (1.2, 3.3, .10), BLACK, 0)
    if hi:       # cabin: flat floor, a low shelf with one wide screen, no wheel; empty front seats, a rider behind
        av_cabin(m, 1.02, -1.80, .74, 1.05, rk + .16); extrude(m, mt, rnd([(1.30, .55), (1.30, .985), (1.10, 1.000), (.94, .965), (.90, .88), (1.02, .55)], .04, 2), -.76, .76, SEATD, 40); cbox(m, g, (0, .925, 1.010), (.80, .025, .150), PIANO, .008); m.quads('lamps', [[(-.37, .911, .945), (.37, .911, .945), (.37, .911, 1.075), (-.37, .911, 1.075)], ], lin('#2a4a86'), 0)
        for x in (-.36, .36): av_seat(m, (x, .12, .56)); av_seat(m, (x, -.92, .58)); cbox(m, g, (x, -.155, .98), (.20, .02, .13), PIANO, .006); m.quads('lamps', [[(x + .085, -.1655, .93), (x - .085, -.1655, .93), (x - .085, -.1655, 1.03), (x + .085, -.1655, 1.03)][::-1]], lin('#3b5fae'), 0)
        av_rider(m, (.36, -.90, .60))
    av_wheels(m, b, .815, r, .235, L, mt if L else g, k=.755, kind='petal'); return m
def av_liner(m, b, u0, u1, h):
    """Inside trim above height h: roof lining and pillars, with the windows left open."""
    k = Mesh(); st = b.stations(.02, .5); E = b.tab(st)[:, 2:]; E = E[E[:, 1] > h + .03]; dom = np.concatenate([[[E[0, 0] + .03, h]], E, [[E[-1, 0] - .03, h]]]); no = lambda R: [Reg(q.poly, None, q.col) for q in R if q.part == 'glass']; al = lambda c: np.ones(len(c), bool); g = Polygon(dom).buffer(-.008)
    dom = np.array(g.exterior.coords)[:-1]; patch(k, b.side, [Reg(dom, 'gloss', LINER)] + no([r for w, r in b.sregs if w >= 0]), [], [], seg=.4, bseg=.05, keep_=al); both(m, k)
    c = np.concatenate([[u0], st[(st > u0 + .02) & (st < u1 - .02)], [u1]]); W = b.Wr; patch(m, b.strip, [Reg(np.concatenate([np.stack([c, np.full(len(c), W)], 1), np.stack([c[::-1], np.full(len(c), -W)], 1)]), 'gloss', LINER)] + no(b.pregs), [], [(a, v * W) for a in c[1:-1] for v in (-.6, 0, .6)], seg=.4, bseg=.05, keep_=al)
# ---------------------------------------------------------------- LIRRO six-seat people mover
def av_robovan(L=2):
    g, mt = 'gloss', 'matte'; hi = L == 2; F_, R_, r, rk = 1.56, -1.52, .372, .215; lm = 'lamps' if L else g
    prof = [('fb', (2.20, .225), (1.99, .225), 0, .30, .5, 0), ('fl', (2.325, .29), (2.04, .29), .05, .30, .5, 0), ('fm', (2.36, .60), (2.065, .60), .10, .30, .5, .008), ('fn', (2.325, 1.000), (2.035, .985), .07, .28, .5, .010), ('hm', (2.17, 1.115), (2.08, 1.065), .12, .16, .55, .004), ('cw', (1.98, 1.180), (1.86, 1.120), .09, .09, .6, .010),
            ('wt', (1.20, 1.790), (1.10, 1.720), .30, .11, .6, .006), ('rm', (.30, 1.905), (.28, 1.830), .46, .11, .6, .003), ('rr', (-1.80, 1.885), (-1.78, 1.805), .20, .11, .6, .004), ('sp', (-2.21, 1.840), (-2.05, 1.765), .02, .12, .6, 0), ('su', (-2.150, 1.800), (-2.06, 1.735), .02, .12, .6, 0), ('rg', (-2.285, 1.120), (-2.10, 1.105), .05, .20, .5, .006),
            ('tb', (-2.315, .95), (-2.11, .95), .07, .28, .45, 0), ('rb', (-2.36, .68), (-2.12, .68), .08, .28, .45, .006), ('rd', (-2.31, .38), (-2.08, .38), .04, .28, .45, 0), ('re', (-2.16, .235), (-1.97, .235), 0, .28, .45, 0)]
    b, K = av_body(L, prof, [(2.35, .845), (2.0, .912), (1.56, .945), (.6, .948), (-.5, .948), (-1.52, .955), (-2.0, .925), (-2.35, .86)], rk, [(2.35, 1.00), (1.9, 1.035), (1.5, 1.05), (0, 1.055), (-1.5, 1.065), (-2.25, 1.07)], (F_, R_), r, tum=.165, curv=.09, ledge=.022)
    U, E, D = b.u, b.E, b.D
    # --- livery: the same sweep, steeper, running up the last pillar to the roof
    up_ = spl([(1.10, .355), (.40, .445), (-.40, .660), (-1.15, 1.00), (-1.78, 1.45), (-2.06, 1.80)], {0: 4, 1: 7, 2: 16}[L]); b.S([*up_, (-2.5, 1.80), (-2.5, .50), (-1.9, .50), (-1.0, .345), (0, .325)], g, SNOW, lo=True)
    dk = spl([(-.50, .345), (-1.05, .46), (-1.65, .72), (-2.15, 1.02)], {0: 3, 1: 5, 2: 12}[L]); b.S([*dk, (-2.5, 1.12), (-2.5, .50), (-1.9, .50), (-1.0, .345)], g, SKYD, lo=True); b.P(K.tq(.52, 1.00, .60, 1, .84, 1), g, SKYD, 0, mir=True, lo=True)
    if 1: s2 = np.array(up_); n_ = np.gradient(s2, axis=0); n_ = np.stack([-n_[:, 1], n_[:, 0]], 1) / np.linalg.norm(n_, axis=1)[:, None]; n_ *= np.sign(n_[:, 1:2]); a = s2 + n_ * .018; w_ = np.linspace(.010, .038, len(a))[:, None]; b.S([*a, *(a + n_ * w_)[::-1]], g, LINE, lo=True)
    b.S([(F_ - b.R, rk + .115), (F_ - b.R, .05), (R_ + b.R, .05), (R_ + b.R, rk + .115)], mt, TRIM, lo=True)
    if hi: [b.S(circle((a, r + .012), b.R + .020, 30), mt, TRIM) for a in (F_, R_)]
    # --- screens
    w0, w1 = U('cw', .05), U('wt', .03); GL = 'glass' if hi else g; gc = AVGL if L else dim(AVGL, 1.6)
    if L: b.P([(w0 - .055, -.93), (w0 - .055, .93), (w0 + .02, .90), (w0 + .02, -.90)], mt, BLACK, .01); b.P(av_pane(b, w0 - .02, U('wt', .30), 0, L), g, PIANO, .05)
    b.P(av_pane(b, w0 + .005, w1, .030, L), GL, gc, .06, lo=True); [b.P(av_pane(b, a, z, .16, L), g, lin('#0f1114'), .06, lo=True) for a, z in ((U('rm', -.02), U('rr', -.42)),)]
    q0, q1 = U('su', .03), U('rg', -.035); L and b.P(av_pane(b, q0 - .018, q1 + .025, .10, L), g, PIANO, .06); b.P(av_pane(b, q0, q1, .13, L), GL, gc, .05, lo=True)
    # --- one long window, the sliding door in it
    av_glass(b, [(1.70, 1.100), (1.13, 1.590), (.94, 1.668), (.20, 1.738), (-1.55, 1.722), (-1.86, 1.660), (-1.98, 1.500), (-2.00, 1.150), (-1.92, 1.100)], L, [.03, .10, .1, .1, .1, .08, .08, .05, .05], cuts=[(.905, .070), (-.575, .070)])
    if L:
        w = .0085; q = lambda s, y: _rp([(.165, y[0]), (.165 + s * .74, y[0]), (.165 + s * .74, y[1]), (.165, y[1])], .05, 3 if hi else 1); [b.Sgap(q(s, (.360, 1.772)), w) for s in (1, -1)]
        b.S([(-.60, .965), (-.60, 1.005), (-1.93, 1.005), (-1.93, .965)], mt, GAP, .015, depth=.012 if hi else 0, wall=TRIM); b.S([(-.61, .981), (-.61, .989), (-1.91, .989), (-1.91, .981)], g, lin('#b4b8bd'), 0)            # the door's track
        b.S([(.845, .80), (.845, 1.00), (.800, 1.00), (.800, .80)], mt, GAP, .02); hi and b.S([(.838, .807), (.838, .993), (.807, .993), (.807, .807)], g, PIANO, .014)                                      # upright pull
        b.S([(.83, .336), (.83, .350), (-.50, .350), (-.50, .336)], lm, lin('#ffe9c8'), 0)                                                                                                         # step light under the door
        hv = [tuple(p) for p in spl([(U('cw', -.03), .90), (U('hm', .02), .87), (U('fn', .055), .78)], 9 if hi else 4)] + [(U('fn', .050), .70), (U('fn', .050), 0)]; b.Pgap(hv + [(u, -v) for u, v in hv[-2::-1]], w)
    # --- face: a dark greeting panel between two upright light brackets
    b.P(K.fq(.640, .900, -.52, .52, -.48, .48), g, PIANO, .05, lo=True); K.wrap(.600, .940, .13, 'F', col=PIANO, taper=.72, rise=.01); b.P(K.fq(.600, .940, .70, 1, .67, 1), g, PIANO, .02 if L else 0, mir=True, lo=True)
    b.P(K.fq(.615, .925, .720, .745, .690, .715), lm, LEDW, 0, mir=True, lo=not L); b.P(K.fq(.915, .927, .690, 1), lm, LEDW, 0, mir=True); K.wrap(.915, .927, .11, 'F', lm, LEDW, rise=.004, lo_=False)
    if L: [b.P(K.fq(h, h + .062, .785, .955), g, lin('#7d868f'), .010, mir=True) or b.P(K.fq(h + .012, h + .050, .800, .940), lm, LAMP, .006, mir=True) for h in ((.660, .745, .830) if hi else (.700, .800))]
    b.P(K.fq(.285, .400, -.62, .62, -.58, .58), mt, BLACK, .02, lo=True, depth=.035 if L else 0, wall=TRIM)
    if hi: b.P(K.fq(.300, .385, -.17, .17), g, PIANO, .012, depth=.004); [b.P(K.fq(h, h + .008, -.58, .58), g, lin('#34383d'), 0, depth=.014) for h in (.325, .360)]; av_strip_text(b, 'LIRRO', K.F(.955), 0, .050, INKB, rear=False, t=.19)
    if L: b.P([(U('fb'), -1), (U('fb'), 1), (U('fl', .012), 1), (U('fl', .012), -1)], mt, TRIM, 0)
    # --- tail: upright red lines beside the hatch glass, joined low down
    ul, ur = U('su', .12), U('rg', .10); b.P([(ul, .885), (ul, .955), (ur, .955), (ur, .885)], g, PIANO, .012 if L else 0, mir=True, lo=True); b.P([(ul + .015, .905), (ul + .015, .935), (ur - .014, .935), (ur - .014, .905)], lm, LEDR, 0, mir=True, lo=True)
    b.P(K.tq(1.000, 1.045, -.88, .88), g, PIANO, 0, lo=True); b.P(K.tq(1.016, 1.030, -.86, .86), lm, LEDR, 0, lo=not L)
    if L:
        w = .0075; ld = [(U('su', .03), .97), (K.T(1.06), .965), (K.T(.90), .90), (K.T(.56), .86)]; [b.Pgap([(u, s * v) for u, v in ld], w) for s in (1, -1)]; b.Pgap([(ld[-1][0], -.86), (ld[-1][0], .86)], w); b.P(K.tq(.665, .830, -.25, .25), g, dim(PIANO, 1.5), .02, depth=.014)
    uz = K.T(.46); b.P([(uz, -.72), (uz, .72), (uz + .05, .86), (uz + .05, 1), (U('re'), 1), (U('re'), -1), (uz + .05, -1), (uz + .05, -.86)], mt, TRIM, .015, lo=True)
    if L: b.P([(uz + .035, .62), (uz + .035, .78), (uz + .055, .79), (uz + .055, .63)], g, REDLO, .004, mir=True)
    if L: av_side_text(b, 'LIRRO', .33, .735, .150, INKB, t=.19, n=2 if hi else 1)
    if hi: av_side_text(b, 'DRIVERLESS', .44, .555, .050, lin('#30343c'), t=.17); av_side_text(b, '0622', -1.52, .845, .085, INKB, t=.18); av_strip_text(b, '0622', U('rr', .10), .60, .11, INKB, t=.18)
    m = b.build(vcols=(.28, .52, .66) if hi else (.55,)); av_liner(m, b, U('cw', .02), U('rg', -.02), 1.03) if hi else None
    av_pod(m, 1.895, .10, L, W=1.10, D=.86, H=.11, text='KT'); av_corner(m, b, 1.93, 1.005, L, 1, (.115, .40, .105)); av_corner(m, b, -2.02, 1.175, L, -1, (.10, .28, .10))
    if L:
        k = Mesh(); x = b.at(1.13, .88); cbox(k, g, (x + .002, 1.10, .90), (.018, .09, .045), PIANO, .006); both(m, k); plate(m, D(K.T(.747))[0], .747, -1, '9L0622' if hi else None, 0, 1); plate(m, D(K.F(.47))[0] + .012, .470, 1, '9L0622' if hi else None, 0, 1)
        if hi: wiper(m, b, w0 - .012, .10, w0 + .030, .80); wiper(m, b, w0 - .012, -.10, w0 + .030, -.80)
        cbox(m, mt, (0, 0, rk + .05), (1.2, 3.3, .10), BLACK, 0); av_dots(m, '>', (0, D(K.F(.79))[0] + .012, .775), (-1, 0, 0), (0, 0, 1), .017, LEDW, lm) if hi else None
    if hi:       # cabin: two benches of three, face to face, a screen on each end wall
        z = rk + .13; av_cabin(m, 1.80, -1.98, .80, 1.07, z); X = (-.50, 0, .50); [av_seat(m, (x, f, z + .40), fc, .44) for x in X for f, fc in ((.98, -1), (-1.22, 1))]
        cbox(m, g, (0, 1.30, 1.18), (.66, .03, .24), PIANO, .01); m.quads('lamps', [[(.31, 1.283, 1.08), (-.31, 1.283, 1.08), (-.31, 1.283, 1.28), (.31, 1.283, 1.28)][::-1]], lin('#2f55a8'), 0); cbox(m, mt, (0, 1.42, 1.02), (1.56, .50, .06), SEATD, .02)
        for s in (-1, 1): tube(m, mt, [(s * .70, .60, z), (s * .70, .60, 1.74)], .015, lin('#f0a81c'), 6, False)
        av_rider(m, (-.50, -1.20, z + .42), 1, lin('#33506e')); av_rider(m, (.50, -1.20, z + .42), 1, lin('#8a8d92'), lin('#4a3324'), lin('#c39a7d'))
    av_wheels(m, b, .838, r, .235, L, mt if L else g, k=.755, kind='rays'); return m

# ---------------------------------------------------------------- PELLOO city pod
def av_shuttle(L=2):
    g, mt = 'gloss', 'matte'; hi = L == 2; A_, r, rk = 1.29, .345, .225; lm = 'lamps' if L else g
    half = [('fb', (1.80, .235), (1.60, .235), 0, .42, .5, 0), ('fl', (1.93, .30), (1.65, .30), .06, .42, .5, 0), ('fm', (1.985, .62), (1.675, .62), .16, .42, .5, .008), ('fn', (1.965, .98), (1.655, .97), .14, .40, .5, .006), ('hm', (1.925, 1.10), (1.62, 1.08), .06, .36, .5, 0), ('cw', (1.89, 1.18), (1.59, 1.15), .10, .32, .55, .010), ('wt', (1.36, 1.850), (1.16, 1.765), .34, .20, .6, .010), ('rm', (.45, 2.010), (.42, 1.910), .50, .16, .6, .004)]
    nm = dict(fb='re', fl='rd', fm='rb', fn='tb', hm='rh', cw='rg', wt='su', rm='rr'); prof = half + [(nm[n], (-d[0], d[1]), (-e[0], e[1]), c, h, k, bg) for (n, d, e, c, h, k, _), bg in zip(half[::-1], [q[6] for q in half[::-1]][1:] + [0])]
    b, K = av_body(L, prof, [(1.98, .79), (1.62, .862), (1.29, .895), (.5, .908), (-.5, .908), (-1.29, .895), (-1.62, .862), (-1.98, .79)], rk, [(1.98, 1.04), (1.3, 1.06), (0, 1.07), (-1.3, 1.06), (-1.98, 1.04)], (A_, -A_), r, sec=[(0, .080), (.055, .042), (.105, .018, 1), (.17, .030), (.40, .026), (.70, .006), (.83, 0), (1.0, .012)], tum=.135, curv=.10, ledge=.004)
    U, E, D = b.u, b.E, b.D
    # --- a broad sand-coloured arch frames the doorway, a rose shadow leans away from it
    arch = lambda w, lo_, top, n: [(w, lo_), *[(w * abs(math.cos(t)) ** .55 * (1 if math.cos(t) >= 0 else -1), top - .52 + .52 * math.sin(t) ** .8) for t in np.linspace(.02, math.pi - .02, n)], (-w, lo_)]; n = {0: 6, 1: 11, 2: 26}[L]
    b.S(arch(.835, .05, 1.858, n), g, SAND, lo=True); b.S([(A_ - b.R, rk + .095), (A_ - b.R, .05), (-A_ + b.R, .05), (-A_ + b.R, rk + .095)], mt, TRIM, lo=True)
    # --- doorway: two leaves of glass nearly to the floor
    G = Polygon(rnd(arch(.775, .335, 1.800, n), .0)); G2 = G.buffer(-.030 if L else -.02); L and b.S(np.array(G.exterior.coords)[:-1], g, PIANO); GL = 'glass' if hi else g; gc = AVGL if L else dim(AVGL, 1.6)
    for s in (1, -1): q = G2.intersection(shapely.box(*((.018, .44, 2, 3) if s > 0 else (-2, .44, -.018, 3)))); b.S(np.array(q.simplify(.001 if hi else .012).exterior.coords)[:-1], GL, gc, lo=True)
    if not hi: [b.S([(s * .34, .50), (s * .30, .82), (s * .52, .86), (s * .56, 1.32), (s * .70, 1.32), (s * .70, .50)], g, lin('#4a3a34'), 0, lo=True) for s in (1, -1)]      # the seats, as they show through the glass
    if L: b.Sgap([(0, .345), (0, 1.79)], .008); [b.S([(s * .055, .92), (s * .055, 1.16), (s * .080, 1.16), (s * .080, .92)], g, SAND, .010) for s in (1, -1)] if hi else None; b.S([(.62, .338), (.62, .352), (-.62, .352), (-.62, .338)], lm, lin('#ffdfae'), 0)
    for s in (1, -1):            # end windows, leaf shaped
        pl = [(s * x, y) for x, y in ((.905, 1.165), (.905, 1.560), (1.00, 1.690), (1.10, 1.690), (1.44, 1.260), (1.40, 1.165))][::s]; pr = rnd(pl, .07, {0: 0, 1: 2, 2: 5}[L]); L and b.S(pr, g, PIANO); b.S(np.array(Polygon(pr).buffer(-.018 if L else 0).simplify(.001 if hi else .01).exterior.coords)[:-1], GL, gc, lo=True)
    # --- both ends alike: a tall screen in a dark shield, a light bar with a kink at each end
    for a0, a1, end in ((U('cw', .02), U('wt', .06), 'F'), (U('su', -.06), U('rg', -.02), 'T')):
        L and b.P(av_pane(b, a0 - .03, a1 + .03, .03, L, .60), g, PIANO, .09); b.P(av_pane(b, a0, a1, .065, L, .60), GL, gc, .08, lo=True); q = K.fq if end == 'F' else K.tq; c = LEDW if end == 'F' else LEDR
        b.P(q(.840, .925, -1, 1), g, PIANO, 0, lo=True); K.wrap(.840, .925, .20, end, rise=-.004, taper=.62); b.P(q(.874, .892, -.70, .70), lm, c, 0, lo=not L); b.P(q(.853, .912, .74, 1), lm, c if L else dim(c, .8), .004, mir=True, lo=True); K.wrap(.862, .902, .13, end, lm, c, rise=-.003, taper=.7, lo_=False)
        b.P(q(.285, .430, -.60, .60, -.52, .52), mt, BLACK, .03, lo=True, depth=.03 if L else 0, wall=TRIM)
        if hi: [b.P(q(.853, .912, v, v + .022), g, PIANO, 0, mir=True) for v in (.80, .88)]; b.P(q(.300, .410, -.16, .16), g, PIANO, .012, depth=.004); av_strip_text(b, 'PELLOO', K.F(.715) if end == 'F' else K.T(.715), 0, .070, SAND, rear=end == 'T', t=.18)
        if L: b.P(q(.455, .470, -1, 1), g, SAND, 0); K.wrap(.455, .470, .30, end, col=SAND, taper=1, lo_=False)
        e0, e1 = (U('fb'), U('fl', .02)) if end == 'F' else (U('rd', -.02), U('re')); b.P([(e0, -1), (e0, 1), (e1, 1), (e1, -1)], mt, TRIM, 0, lo=True)
    b.P(av_pane(b, U('rm', .02), U('rr', -.02), .20, L), g, lin('#0f1114'), .08, lo=True)
    if hi: av_side_text(b, 'PELLOO', 1.205, .885, .082, SAND, t=.18); av_side_text(b, '28', -1.235, .860, .135, SAND, t=.17); av_strip_text(b, '28', U('rr', .30), 0, .16, SAND, t=.17)
    elif L: av_side_text(b, 'PELLOO', 1.205, .885, .082, SAND, t=.18, n=1); av_side_text(b, '28', -1.235, .860, .135, SAND, t=.17, n=1)
    m = b.build(vcols=(.28, .52, .66) if hi else (.55,)); av_liner(m, b, U('cw', .01), U('rg', -.01), 1.10) if hi else None
    av_pod(m, 2.000, 0, L, W=.98, D=.92, H=.095, drum=(.085, .09), base=SAND, text='A7'); av_corner(m, b, 1.56, 1.020, L, 1, (.11, .26, .115)); av_corner(m, b, -1.56, 1.020, L, -1, (.11, .26, .115))
    if L: plate(m, D(K.T(.565))[0] - .010, .565, -1, '7P0028' if hi else None, 0, 1); plate(m, D(K.F(.565))[0] + .010, .565, 1, '7P0028' if hi else None, 0, 1); cbox(m, mt, (0, 0, rk + .05), (1.15, 2.9, .10), BLACK, 0)
    if hi:       # cabin: two sofas face to face across a lit floor
        z = rk + .11; W_ = .76; P = lambda x, f, h: (x, f, h)
        m.quads(mt, [[P(-W_, -1.6, z), P(W_, -1.6, z), P(W_, 1.6, z), P(-W_, 1.6, z)]], lin('#8a7a68'), 0); m.quads(mt, [[P(s * W_, f0, z), P(s * W_, f1, z), P(s * W_, f1, 1.12), P(s * W_, f0, 1.12)][::(1 if s * (f1 - f0) < 0 else -1)] for s in (-1, 1) for f0, f1 in ((.80, 1.6), (-1.6, -.80))], lin('#7b6a5c'), 0); m.quads(mt, [[P(-W_, s * 1.6, z), P(W_, s * 1.6, z), P(W_, s * 1.6, 1.14), P(-W_, s * 1.6, 1.14)][::-s] for s in (1, -1)], lin('#7b6a5c'), 0)
        [av_seat(m, (x, s * 1.02, z + .42), -s, .58, lin('#c7a27c'), lin('#3d6f8c')) for x in (-.36, .36) for s in (1, -1)]; [tube(m, mt, [(s * .62, s * .55, z), (s * .62, s * .55, 1.80)], .016, SAND, 6, False) for s in (1, -1)]
        for s in (1, -1): cbox(m, g, (0, s * 1.50, 1.30), (.46, .03, .20), PIANO, 0); m.quads('lamps', [[(-s * .21, s * 1.483, 1.22), (s * .21, s * 1.483, 1.22), (s * .21, s * 1.483, 1.38), (-s * .21, s * 1.483, 1.38)]], lin('#b86a3a'), 0)
        av_rider(m, (.36, -1.00, z + .44), 1, lin('#4f6a5a'), lin('#2a1d15')); av_rider(m, (-.36, 1.00, z + .44), -1, lin('#c9b27a'), lin('#6a6460'), lin('#7a5038'))
    av_wheels(m, b, .800, r, .215, L, mt if L else g, k=.76, kind='cover', face=lin('#b7a88f')); return m
def av_cabin(m, f0, f1, x, h, z, col=lin('#6d7078')):
    """Inward-facing tub under the glass line, so that a see-through window never shows the road behind."""
    a, b_, c, d = (-x, f1), (x, f1), (x, f0), (-x, f0); P = lambda p, h_: (*p, h_); m.quads('matte', [[P(a, z), P(b_, z), P(c, z), P(d, z)]], lin('#3a3c41'), 0); m.quads('matte', [[P(q, z), P(p, z), P(p, h), P(q, h)] for p, q in ((a, b_), (b_, c), (c, d), (d, a))], col, 0)
AVS = dict(robotaxi=av_robotaxi, robovan=av_robovan, shuttle=av_shuttle)
def av_write(n, levels='2 1 0'):
    """<n>.glb near, <n>_mid.glb middle, <n>_lo.glb far (one part)."""
    lv = os.environ.get('AVL', levels).split()
    if '2' in lv: m = AVS[n](2); bake(m, .65, rays=24); write(m, f'{OUT}/{n}.glb')
    if '1' in lv: m = AVS[n](1); bake(m, .38, reach=.40, rays=24); write(m, f'{OUT}/{n}_mid.glb')
    if '0' in lv: m = AVS[n](0); write(one_part(m), f'{OUT}/{n}_lo.glb')
# ==== END OF AV BLOCK ================================================================================================

# ---------------------------------------------------------------- bus and train
SIL, RED_, DKGL = lin('#b9bdc1'), lin('#c8102e'), lin('#1a1e22')
GLY.update(n='ceg', d='bcdeg', T='fed', r='eg', N='abcef')
def sign(m, text, x0, f, h, H, sgn=1, col=lin('#ffb02e'), xf=None):
    """Amber block letters on a plane facing sgn*f, starting at the reader's left."""
    w = H * .5; t = H * .14; x = 0; Q = []
    for ch in text:
        for s in GLY.get(ch, ''):
            a, b, c, d = dict(a=(0, w, H - t, H), d=(0, w, 0, t), g=(0, w, H / 2 - t / 2, H / 2 + t / 2), f=(0, t, H / 2, H), b=(w - t, w, H / 2, H), e=(0, t, 0, H / 2), c=(w - t, w, 0, H / 2))[s]; X = lambda v: x0 - sgn * (x + v)
            q = [(X(a), f, h + c), (X(a), f, h + d), (X(b), f, h + d), (X(b), f, h + c)]; Q.append(q[::-1])
        x += w + t * 1.5
    m.quads('gloss', Q, col, 0)
def box_panes(b, f0, f1, h0, h1, n, gap=.05, r=.05, **k):
    """A run of window panes between f0 and f1 over a black band."""
    L = (f0 - f1) / n
    for i in range(n): a, z = f0 - i * L - gap / 2, f0 - (i + 1) * L + gap / 2; b.S([(a, h0), (a, h1), (z, h1), (z, h0)], 'gloss', GLASS, r, lo=True, **k)
def door(b, f0, f1, h0, h1, frame, where=0, glass0=None):
    fm = (f0 + f1) / 2; b.S([(f0, h0), (f0, h1), (f1, h1), (f1, h0)], 'gloss', GASKET, .03, where=where)
    for a, z in ((f0 - .025, fm + .012), (fm - .012, f1 + .025)): b.S([(a, h0 + .02), (a, h1 - .025), (z, h1 - .025), (z, h0 + .02)], 'gloss', frame, .02, where=where); b.S([(a - .06, glass0 or h0 + .14), (a - .06, h1 - .10), (z + .06, h1 - .10), (z + .06, glass0 or h0 + .14)], 'gloss', GLASS, .05, where=where)
def bus():
    k0 = [('fb', (6.00, .30), (5.80, .30), 0, .30, .4, 0), ('fl', (6.09, .38), (5.86, .38), .05, .30, .4, 0), ('cw', (6.10, 1.12), (5.87, 1.12), .10, .30, .4, 0), ('wt', (6.00, 2.60), (5.78, 2.58), .12, .28, .4, .012), ('rf', (5.92, 2.97), (5.66, 2.80), .12, .22, .4, 0), ('rm', (5.55, 3.07), (5.45, 2.93), .16, .18, .4, 0),
          ('rr', (-5.80, 3.07), (-5.80, 2.93), .16, .18, .4, 0), ('tb', (-6.05, 2.86), (-5.97, 2.78), .12, .12, .3, 0), ('rb', (-6.10, .60), (-6.02, .60), .06, .12, .3, 0), ('re', (-6.05, .32), (-5.97, .32), 0, .12, .3, 0)]
    b = Body(k0, W=[(6.1, 1.255), (5.4, 1.275), (0, 1.275), (-6.1, 1.27)], rock=[(6, .30), (-6, .30)], belt=[(6, 1.28), (-6, 1.28)], sec=[(0, .035), (.10, .004, 1), (.5, .0), (1, .0)], axles=(3.72, -3.33), r=.48, lod=1, ledge=0, tum=.018, curv=.006, flare=0, arch=.085, coarse=3.5)
    g, mt = 'gloss', 'matte'; U, D, E, uh = b.u, b.D, b.E, b.uh; H = lambda h: uh(h, 'fl', 'rm', 1); T = lambda h: uh(h, 'tb', 're', 1); ln = lin('#8d9196')
    b.S([(7, 1.13), (7, 1.27), (-7, 1.27), (-7, 1.13)], g, RED_); b.S([(7, .50), (7, .58), (-7, .58), (-7, .50)], g, RED_)
    b.S([(-3.9, 1.27), (-4.5, 1.27), (-5.55, 3.2), (-4.95, 3.2)], g, RED_); b.S([(-4.7, 1.27), (-4.85, 1.27), (-5.9, 3.2), (-5.75, 3.2)], g, RED_)
    b.S([(5.42, 1.40), (5.42, 2.62), (-4.30, 2.62), (-4.30, 1.40)], g, GASKET, .08)
    box_panes(b, 5.36, 4.30, 1.46, 2.56, 1, where=-1); box_panes(b, 4.24, -4.24, 1.46, 2.56, 6, where=-1); [b.Sgap([(4.24 - (i + .04) * 8.48 / 6, 2.22), (4.24 - (i + .96) * 8.48 / 6, 2.22)], .022, GASKET, g, where=-1) for i in range(6)]
    box_panes(b, 4.24, .05, 1.46, 2.56, 3, where=1); box_panes(b, -1.55, -4.24, 1.46, 2.56, 2, where=1)
    door(b, 5.50, 4.36, .36, 2.66, lin('#2a2d31'), 1); door(b, -.10, -1.45, .36, 2.66, lin('#2a2d31'), 1)
    b.S([(4.10, 2.64), (4.10, 2.80), (3.05, 2.80), (3.05, 2.64)], g, DKGL, .02, where=1)
    b.S([(-4.65, 1.50), (-4.65, 2.3), (-5.75, 2.3), (-5.75, 1.50)], mt, TRIM, .03, where=-1); [b.Sgap([(-4.7, h), (-5.7, h)], .02, ln, mt, where=-1) for h in np.arange(1.6, 2.25, .12)]
    for x in (2.2, .6, -2.2, -4.55): b.Sgap([(x, .34), (x, 1.12)], .010)
    b.S([(-4.7, .62), (-4.7, 1.08), (-5.7, 1.08), (-5.7, .62)], mt, TRIM, .02); [b.Sgap([(-4.75, h), (-5.65, h)], .02, ln, mt) for h in (.72, .82, .92, 1.0)]
    for x in (5.0, 1.4, -2.0, -5.85): b.S([(x + .06, .66), (x + .06, .70), (x - .06, .70), (x - .06, .66)], g, AMBER)
    b.P([(H(1.18), -1), (H(1.18), 1), (H(2.96), 1), (H(2.96), -1)], g, GASKET, 0); b.S([E(H(1.20)) + [.05, 0], (5.72, 1.42), (5.62, 2.62), E(H(2.78)) + [.05, 0]], g, GASKET, .02)
    for s in (1, -1): b.P([(H(1.25), s * .015), (H(1.22), s * .93), (H(2.50), s * .93), (H(2.55), s * .015)], g, GLASS, .05)
    b.P([(H(2.62), -.72), (H(2.62), .72), (H(2.90), .70), (H(2.90), -.70)], g, lin('#0c0d0f'), .03)
    b.P([(H(1.18), -1), (H(1.18), 1), (H(1.10), 1), (H(1.10), -1)], g, RED_); b.P([(U('fb'), -1), (U('fb'), 1), (H(.50), 1), (H(.50), -1)], mt, TRIM, 0); b.S([E(U('fb')) + [.05, 0], E(H(.50)) + [.01, 0], (5.45, .50), (5.45, .2)], mt, TRIM)
    b.P([(H(.62), .52), (H(.62), .93), (H(.88), .93), (H(.88), .52)], g, BUCKET, .05, mir=True)
    for v in (.61, .78): b.P(circle((0, 0), 1, 12) * [.085, .085 / 1.275] + [H(.75), v], g, LENS, 0, mir=True); b.P(circle((0, 0), 1, 8) * [.045, .045 / 1.275] + [H(.75), v], g, DRL, 0, mir=True)
    b.P([(H(.68), .87), (H(.82), .87), (H(.82), .915), (H(.68), .915)], g, AMBER, .01, mir=True)
    b.P([(T(2.66), -.74), (T(2.66), .74), (T(1.98), .74), (T(1.98), -.74)], g, GASKET, .06); b.P([(T(2.63), -.71), (T(2.63), .71), (T(2.01), .71), (T(2.01), -.71)], g, GLASS, .05)
    b.P([(T(2.92 - .10), -.30), (T(2.92 - .10), .30), (T(2.70), .30), (T(2.70), -.30)], g, lin('#0c0d0f'), .02); b.P([(T(1.26), -1), (T(1.26), 1), (T(1.12), 1), (T(1.12), -1)], g, RED_)
    b.P([(T(1.84), -.62), (T(1.84), .62), (T(.62), .62), (T(.62), -.62)], g, dim(SIL, .8), .03, depth=.008); [b.P([(T(h), -.52), (T(h), .52), (T(h - .035), .52), (T(h - .035), -.52)], mt, TRIM, 0, depth=.02) for h in np.arange(1.76, 1.3, -.09)]
    for h, c in ((1.98, RED), (1.80, AMBER), (1.62, RED), (1.44, LAMP)): b.P(circle((0, 0), 1, 10) * [.062, .062 / 1.275] + [T(h), .82], g, c, 0, mir=True)
    b.P([(T(.58), -1), (T(.58), 1), (U('re'), 1), (U('re'), -1)], mt, TRIM, 0)
    m = b.build('gloss', SIL, vcols=(.33, .66), xin=.86)
    wheels(m, b, 1.095, .48, .29, 1, style=3, k=.60, rim=lin('#cfd2d5'))
    for f, L, x, h in ((3.2, 2.4, 1.7, .20), (-.6, 3.6, 1.9, .26), (-4.3, 2.0, 1.8, .24)): cbox(m, g, (0, f, 3.05 + h / 2), (x, L, h), SIL, .08); cbox(m, mt, (0, f, 3.055 + h), (x * .7, L * .7, .02), TRIM, 0)
    f = D(H(2.76))[0]; k = Mesh(); sign(k, '30', .56, 0, -.085, .17); sign(k, '3rd', .22, 0, -.085, .17); m.merge(k, lambda P: rot('x', 12)(P) + np.array([0, f + .006, 2.76])); sign(m, '30', b.at(3.9, 2.7) * 0 - .12, D(T(2.76))[0] - .006, 2.705, .11, -1)
    k = Mesh()
    for s in (1, -1): tube(k, mt, [(s * 1.12, 5.90, 2.72), (s * 1.30, 6.22, 2.66), (s * 1.33, 6.30, 2.45)], .018, BLACK, 5); cbox(k, mt, (s * 1.34, 6.30, 2.16), (.24, .10, .52), BLACK, .04); k.quads(g, [[(s * 1.34 - .10, 6.249, 1.93), (s * 1.34 + .10, 6.249, 1.93), (s * 1.34 + .10, 6.249, 2.38), (s * 1.34 - .10, 6.249, 2.38)]], lin('#8093a1'), 0)
    for a in (0, 1): z = .62 + a * .0; tube(k, mt, [(-.75, 6.10, .60), (-.75, 6.42 + a * .22, .60), (.75, 6.42 + a * .22, .60), (.75, 6.10, .60)], .016, lin('#3b3f43'), 5)
    for x in (-.45, -.25, .25, .45): tube(k, mt, [(x, 6.12, .60), (x, 6.64, .60)], .012, lin('#3b3f43'), 4)
    tube(k, mt, [(-.75, 6.60, .60), (-.55, 6.60, .92), (.55, 6.60, .92), (.75, 6.60, .60)], .014, lin('#3b3f43'), 5); m.merge(k)
    wiper(m, b, H(1.20), .72, H(1.30), .06, 1, .02); wiper(m, b, H(1.20), -.06, H(1.30), -.74, 1, .02); plate(m, D(H(.95))[0] + .012, .98, 1); plate(m, D(T(.95))[0] + .004, .92, -1); cbox(m, mt, (0, .2, .42), (1.6, 11, .2), BLACK, 0)
    return m
def lrv():
    k0 = [('fb', (11.02, .46), (10.62, .46), 0, .42, .5, 0), ('fl', (11.26, .60), (10.80, .60), .10, .42, .5, 0), ('fm', (11.40, 1.10), (10.92, 1.10), .28, .42, .5, .01), ('cw', (11.32, 1.62), (10.86, 1.60), .22, .40, .5, .01), ('wt', (10.88, 2.92), (10.50, 2.86), .24, .34, .5, .03), ('rf', (10.42, 3.30), (10.20, 3.12), .26, .22, .45, .01), ('rm', (9.9, 3.34), (9.8, 3.16), .2, .18, .4, 0),
          ('rr', (.60, 3.34), (.60, 3.16), .02, .18, .4, 0), ('tb', (.50, 3.24), (.50, 3.10), .02, .10, .3, 0), ('re', (.50, .46), (.50, .46), 0, .10, .3, 0)]
    M = Mesh(); g, mt = 'gloss', 'matte'; dr = lin('#a9adb1')
    for end in (1, -1):
        b = Body(k0, W=[(11.4, 1.24), (10.6, 1.305), (9.8, 1.325), (.5, 1.325)], rock=[(11, .46), (0, .46)], belt=[(11, 1.60), (0, 1.60)], sec=[(0, .06), (.14, .012, 1), (.4, 0), (1, 0)], axles=(), r=.33, lod=1, ledge=0, tum=.03, curv=.022, flare=0, coarse=4)
        U, D, E, uh = b.u, b.D, b.E, b.uh; H = lambda h: uh(h, 'fl', 'rm', 1); front = end == 1; hd, tl = (DRL, RED) if front else (REDHI, REDHI)
        b.S([(12, 1.02), (12, 1.20), (0, 1.20), (0, 1.02)], g, RED_); b.S([(12, .40), (12, 1.62), (10.05, 1.62), (9.35, 1.20), (9.0, 1.02), (9.3, .40)], g, RED_); b.S([(8.85, 1.02), (8.6, 1.02), (8.9, .40), (9.15, .40)], g, RED_)
        b.S([(10.02, 1.66), (10.02, 2.72), (0, 2.72), (0, 1.66)], g, GASKET, .06); D1, D2 = (8.35, 7.00), (3.75, 2.40)
        box_panes(b, 9.94, 8.44, 1.72, 2.66, 1); box_panes(b, 6.92, 3.83, 1.72, 2.66, 2); box_panes(b, 2.32, .62, 1.72, 2.66, 1)
        for a, z in (D1, D2): door(b, a, z, .52, 2.80, dr, 0, 1.30); b.S([(a - .04, 1.06), (a - .04, 1.16), (z + .04, 1.16), (z + .04, 1.06)], g, RED_)
        for x in (10.1, 6.6, 4.1, 2.1): b.Sgap([(x, .48), (x, 1.02)], .010)
        b.S([E(H(1.62)) + [.05, 0], (10.46, 1.66), (10.14, 2.76), E(H(2.86)) + [.05, 0]], g, GASKET, .03); b.S([E(H(1.70)) + [.05, .0], (10.42, 1.76), (10.20, 2.68), (10.40, 2.68)], g, GLASS, .04)
        b.P([(H(1.62), -1), (H(1.62), 1), (H(3.20), 1), (H(3.20), -1)], g, GASKET, 0); b.P([(U('fb'), -1), (U('fb'), 1), (H(1.62), 1), (H(1.62), -1)], g, RED_, 0); b.P([(H(1.70), -.95), (H(1.70), .95), (H(2.78), .97), (H(2.78), -.97)], g, GLASS, .08, lo=True)
        b.P([(H(2.86), -.60), (H(2.86), .60), (H(3.12), .58), (H(3.12), -.58)], g, lin('#0c0d0f'), .03); b.P([(H(1.16), .46), (H(1.13), .90), (H(1.32), .94), (H(1.36), .52)], g, BUCKET, .03, mir=True); b.P([(H(1.29), .52), (H(1.27), .92), (H(1.31), .93), (H(1.335), .53)], g, hd, 0, mir=True)
        for v in (.60, .76): b.P(circle((0, 0), 1, 10) * [.045, .045 / 1.325] + [H(1.225), v], g, LAMP if front else RED, 0, mir=True)
        b.P([(U('fb'), -1), (U('fb'), 1), (H(.66), 1), (H(.66), -1)], mt, TRIM, 0); b.S([E(U('fb')) + [.05, 0], E(H(.66)) + [.02, 0], (9.9, .66), (9.9, .3)], mt, TRIM); b.P([(H(.72), -.24), (H(.72), .24), (H(1.0), .22), (H(1.0), -.22)], mt, TRIM, .04, depth=.05)
        b.P([(U('tb', .02), -.52), (U('tb', .02), .52), (U('re'), .52), (U('re'), -.52)], mt, BLACK, 0)
        m = b.build('gloss', SIL, vcols=(.33, .66)); q = D(H(2.99)); k = Mesh(); sign(k, 'n JUdAH', .50, 0, -.07, .14); m.merge(k, lambda P: rot('x', 34)(P) + np.array([0, q[0] + .012, q[1]])); wiper(m, b, H(1.68), .50, H(2.45), .30, 1, .02); wiper(m, b, H(1.68), -.50, H(2.45), -.30, 1, .02)
        cbox(m, mt, (0, 11.12, .55), (.34, .55, .22), BLACK, .04); [cbox(m, g, (0, f, 3.34 + h / 2), (1.75, L, h), dim(SIL, .85), .07) for f, L, h in ((7.6, 2.8, .24), (3.9, 2.0, .20))]; [cbox(m, mt, (x, 7.6, 3.585), (.62, 2.2, .01), TRIM, 0) for x in (-.42, .42)]
        k = Mesh(); cbox(k, mt, (0, 8.35, .36), (1.5, 2.9, .34), BLACK, .04); cbox(k, mt, (0, 5.0, .60), (2.2, 9.0, .30), BLACK, 0)
        for f in (7.40, 9.30): [lathe(k, mt, [(-.06, .33), (.06, .33), (.06, .25), (.035, .23), (.035, 0)], 14, [lin('#4a4d50'), lin('#8a8d90'), TRIM, TRIM], (lambda P, s=s, f=f: P + np.array([.80, f, .33])) if s > 0 else rot('h', 180, (0, f, 0)) if 0 else (lambda P, s=s, f=f: np.stack([-P[:, 0] - .80, -P[:, 1] + f, P[:, 2] + .33], 1))) for s in (1, -1)]
        m.merge(k); M.merge(m, None if front else (lambda P: P * np.array([-1, -1, 1.])))
        if not front:
            k = Mesh(); y = -4.9; dk = lin('#3a3e42'); [tube(k, mt, [(s * .42, y - .7, 3.46), (s * .30, y + .55, 3.95), (s * .22, y - .5, 4.62)], .022, dk, 5) for s in (1, -1)]; cbox(k, mt, (0, y, 3.42), (1.1, 1.7, .10), dk, .02); [tube(k, mt, [(-.95, y - .5 + d, 4.58), (-.70, y - .5 + d, 4.66), (.70, y - .5 + d, 4.66), (.95, y - .5 + d, 4.58)], .016, dk, 5) for d in (-.14, .14)]; M.merge(k)
    for i in range(7): f = -.42 + i * .14; cbox(M, mt, (0, f, 1.86), (2.44 if i % 2 else 2.28, .10, 2.70), lin('#2b2e31'), .04)
    cbox(M, mt, (0, 0, .36), (1.5, 2.5, .34), BLACK, .04)
    for f in (-.95, .95):
        for s in (1, -1): lathe(M, mt, [(-.06, .33), (.06, .33), (.06, .25), (.035, .23), (.035, 0)], 14, [lin('#4a4d50'), lin('#8a8d90'), TRIM, TRIM], lambda P, s=s, f=f: np.stack([s * P[:, 0] + s * .80, s * P[:, 1] + f, P[:, 2] + .33], 1))
    return M

# ---------------------------------------------------------------- two-wheelers
LW, LG, LK = lin('#f2f4f1'), lin('#12c21c'), lin('#1b1b1c')
def rwheel(m, f, r, w, n=16, spokes=0, tyre=LK, rim=lin('#aeb2b6')):
    """Narrow wheel standing on the ground."""
    mv = lambda P: P + np.array([0, f, r]); t = min(w * .5, r * .16)
    lathe(m, 'matte', [(-w * .30, r - 1.7 * t), (-w / 2, r - t), (-w * .22, r), (w * .22, r), (w / 2, r - t), (w * .30, r - 1.7 * t)], n, tyre, mv, 60)
    if spokes:
        lathe(m, 'matte', [(w * .30, r - 1.7 * t), (w * .22, r - 2.4 * t), (-w * .22, r - 2.4 * t), (-w * .30, r - 1.7 * t)], n, rim, mv, 60); lathe(m, 'matte', [(-.035, 0), (-.035, .022), (.035, .022), (.035, 0)], 8, TRIM, mv, 30)
        for i in range(spokes):
            a = 2 * math.pi * i / spokes; x = .028 if i % 2 else -.028; tube(m, 'matte', [(x, f + .02 * math.sin(a + .9), r + .02 * math.cos(a + .9)), (0, f + (r - 2.3 * t) * math.sin(a), r + (r - 2.3 * t) * math.cos(a))], .0022, rim, 3, False)
    else: lathe(m, 'gloss', [(-w * .36, 0), (-w * .36, r * .30), (-w * .20, r * .55), (-w * .30, r - 1.7 * t)], n, dim(LW, .55), mv, 40); lathe(m, 'gloss', [(w * .30, r - 1.7 * t), (w * .20, r * .55), (w * .36, r * .30), (w * .36, 0)], n, dim(LW, .55), mv, 40)
def scooter():
    m = Mesh(); g, mt = 'gloss', 'matte'; rwheel(m, .47, .135, .062, 13); rwheel(m, -.46, .115, .062, 13)
    cbox(m, g, (0, -.02, .150), (.185, .62, .062), LW, .018); cbox(m, mt, (0, -.02, .1835), (.155, .56, .006), LK, 0); cbox(m, g, (0, -.02, .124), (.189, .50, .012), LG, .004); cbox(m, mt, (0, -.02, .112), (.14, .5, .02), LK, .006)
    tube(m, g, [(0, .27, .155), (0, .36, .19), (0, .405, .285)], [.045, .040, .036], LW, 8, True, 70); st = np.array([(0, .412, .24), (0, .330, 1.08)]); tube(m, g, [st[0], st[0] * .72 + st[1] * .28], .034, LG, 8, True); tube(m, g, [st[0] * .72 + st[1] * .28, st[0] * .05 + st[1] * 1.0], .029, LW, 8, False); cbox(m, mt, (0, .358, .62), (.052, .055, .16), LK, .012, rot('x', 5.6, (0, .358, .62)))
    for s in (1, -1): tube(m, mt, [(s * .042, .47, .135), (s * .046, .455, .25), (s * .025, .415, .30)], .013, LK, 6); tube(m, mt, [(0, .335, 1.09), (s * .12, .335, 1.10), (s * .235, .285, 1.095)], .013, LK, 6, False); tube(m, mt, [(s * .15, .327, 1.10), (s * .275, .265, 1.09)], .018, LK, 7); tube(m, mt, [(s * .13, .345, 1.09), (s * .20, .345, 1.075)], .006, dim(CHROME, .6), 4)
    cbox(m, g, (0, .345, 1.10), (.085, .10, .055), LW, .018); cbox(m, mt, (0, .335, 1.130), (.055, .06, .006), LK, 0); cbox(m, g, (0, .400, 1.075), (.045, .02, .032), DRL, .006)
    a = np.linspace(-1.2, 1.15, 7); c = [(-.46 + .137 * math.sin(t), .115 + .137 * math.cos(t)) for t in a]; Q = [[(-.036, *p), (.036, *p), (.036, *q), (-.036, *q)] for p, q in zip(c, c[1:])]; m.quads(g, Q, LG, 60); m.quads(g, [z[::-1] for z in Q], dim(LG, .5), 60); cbox(m, g, (0, -.590, .172), (.05, .014, .028), RED, .004)
    a = np.linspace(-1.0, 1.1, 6); c = [(.47 + .155 * math.sin(t), .135 + .155 * math.cos(t)) for t in a]; Q = [[(-.034, *p), (.034, *p), (.034, *q), (-.034, *q)] for p, q in zip(c, c[1:])]; m.quads(g, Q, LW, 60); m.quads(g, [z[::-1] for z in Q], dim(LW, .4), 60)
    tube(m, mt, [(-.06, .12, .12), (-.12, .15, .004)], .009, TRIM, 5); tube(m, mt, [(-.06, -.02, .12), (-.12, .01, .004)], .009, TRIM, 5)
    return m
def bar_set(m, x, f, h, back=.10, w=.30, col=LK):
    for s in (1, -1): tube(m, 'matte', [(0, f, h), (s * w * .5, f + .01, h + .015), (s * w, f - back, h + .02)], .0115, dim(CHROME, .5), 6, False); tube(m, 'matte', [(s * w * .72, f - back * .42, h + .018), (s * w * 1.02, f - back * 1.05, h + .02)], .017, col, 7); tube(m, 'matte', [(s * w * .60, f + .03, h + .01), (s * w * .92, f - back * .5, h - .005)], .005, TRIM, 4)
def crank(m, f, h, a=.6, ph=0.):
    lathe(m, 'matte', [(.045, .09), (.052, .09), (.052, .05), (.052, 0)], 14, dim(CHROME, .4), shift((0, f, h)), 30); out = []
    for s, t in ((1, ph), (-1, ph + math.pi)): p = np.array((s * .075, f + .17 * math.sin(t), h + .17 * math.cos(t))); tube(m, 'matte', [(s * .060, f, h), p], .010, TRIM, 5); cbox(m, 'matte', p + [s * .055, 0, 0], (.09, .075, .022), LK, .005); out.append(p + [s * .055, 0, .02])
    return out
def guard(m, f, r, a0, a1, w, col, n=9):
    c = [(f + r * math.sin(t), r - .035 + r * math.cos(t)) for t in np.linspace(a0, a1, n)]; Q = [[(-w, *p), (w, *p), (w, *q), (-w, *q)] for p, q in zip(c, c[1:])]; m.quads('gloss', Q, col, 60); m.quads('gloss', [z[::-1] for z in Q], dim(col, .45), 60)
def ebike():
    m = Mesh(); g, mt = 'gloss', 'matte'; F, R, r = .56, -.55, .33; rwheel(m, F, r, .052, 20, 10); rwheel(m, R, r, .052, 20, 10)
    tube(m, g, [(0, .40, .80), (0, .30, .60), (0, .14, .42), (0, -.06, .33), (0, -.16, .34)], [.036, .044, .050, .052, .045], LW, 9, True, 75); tube(m, g, [(0, -.12, .33), (0, -.20, .56), (0, -.245, .70)], [.036, .030, .026], LW, 8, False); tube(m, mt, [(0, -.24, .68), (0, -.285, .86)], .015, CHROME, 6, False); tube(m, g, [(0, .37, .90), (0, .43, .66)], .030, LG, 8); cbox(m, mt, (0, .21, .535), (.07, .24, .06), LK, .015, rot('x', 44, (0, .21, .535)))
    for s in (1, -1): tube(m, g, [(s * .035, .435, .68), (s * .045, .50, .50), (s * .045, F, r)], .014, LG, 6); tube(m, g, [(s * .03, -.14, .33), (s * .055, -.34, .33), (s * .055, R, r)], .013, LW, 6); tube(m, g, [(s * .02, -.21, .60), (s * .055, R, r)], .010, LW, 5); extrude(m, g, [(R + .235 * math.sin(t), r + .28 * math.cos(t)) for t in np.linspace(-.95, .75, 6)] + [(R + .08, r + .06), (R - .07, r + .06)], s * .052 - .003, s * .052 + .003, LG, 0)
    blob(m, mt, (0, -.31, .895), (.20, .27, .075), LK, .8, 10, 5, warp=lambda X: X * np.stack([.62 - .42 * X[:, 1], np.ones(len(X)), np.ones(len(X))], 1)); tube(m, mt, [(0, .37, .88), (0, .345, 1.02)], .017, TRIM, 6); bar_set(m, 0, .345, 1.03, .16, .30); cbox(m, g, (0, .36, 1.045), (.07, .08, .035), LW, .01); cbox(m, g, (0, .47, .83), (.05, .03, .04), DRL, .008)
    b0 = (.62, .90)
    for x in (-.15, .15): extrude(m, mt, [(.46, .80), (.74, .80), (.78, .99), (.46, .99)], x - .004, x + .004, LK, 0)
    extrude(m, mt, [(.74, .80), (.746, .80), (.786, .99), (.78, .99)], -.15, .15, LK, 0); cbox(m, mt, (0, .60, .803), (.30, .28, .008), LK, 0); cbox(m, mt, (0, .463, .895), (.30, .008, .19), LK, 0)
    guard(m, F, .352, -1.1, .6, .030, LW); guard(m, R, .352, -1.45, .55, .030, LW); crank(m, -.10, .30, ph=.9); lathe(m, mt, [(-.05, 0), (-.05, .075), (.05, .075), (.05, 0)], 12, TRIM, shift((0, R, r)), 30); cbox(m, g, (0, -.862, .50), (.05, .015, .035), RED, .005); tube(m, mt, [(-.05, -.30, .30), (-.15, -.33, .006)], .010, TRIM, 5)
    return m
def cyclist():
    """Ordinary bicycle with a helmeted rider: one frozen pedalling pose."""
    m = Mesh(); g, mt = 'gloss', 'matte'; F, R, r = .52, -.50, .34; fr = PAINT; rwheel(m, F, r, .038, 20, 10); rwheel(m, R, r, .038, 20, 10); H0, H1, S, B = np.array((0, .345, .70)), np.array((0, .315, .86)), np.array((0, -.20, .80)), np.array((0, -.07, .28))
    for a, b, q in ((H1 - [0, -.004, .02], S - [0, 0, .06], .016), (H0, B, .020), (S, B, .016), (H0 - [0, 0, .02], H1 + [0, 0, .03], .021)): tube(m, g, [a, b], q, fr, 7)
    for s in (1, -1): tube(m, g, [(s * .03, .355, .68), (s * .045, F, r)], .012, fr, 6); tube(m, g, [(s * .03, -.10, .28), (s * .05, R, r)], .009, fr, 5); tube(m, g, [(s * .012, -.195, .78), (s * .05, R, r)], .008, fr, 5)
    tube(m, mt, [S - [0, 0, .03], S + [0, -.03, .14]], .013, CHROME, 6); blob(m, mt, (0, -.25, .955), (.15, .26, .055), LK, .8, 10, 5, warp=lambda X: X * np.stack([.62 - .42 * X[:, 1], np.ones(len(X)), np.ones(len(X))], 1)); tube(m, mt, [H1, (0, .37, .97)], .015, TRIM, 6); bar_set(m, 0, .37, .975, .05, .29); ped = crank(m, -.07, .28, ph=.55); cbox(m, g, (0, -.228, .85), (.03, .02, .04), RED, .005); cbox(m, g, (0, .40, .95), (.035, .03, .03), DRL, .005)
    skin, top, pant, shoe, hel = lin('#b98763'), lin('#2f6f77'), lin('#2b2f36'), lin('#d8d8d4'), lin('#e9ebec'); hip, neck = np.array((0, -.22, 1.02)), np.array((0, .06, 1.45)); d = (neck - hip) / np.linalg.norm(neck - hip); nrm = np.array((0, d[2], -d[1])); n = 12; R_ = []
    for t, a, b in ((-.14, .11, .08), (-.03, .165, .125), (.12, .160, .115), (.45, .165, .11), (.78, .195, .115), (.94, .175, .095), (1.03, .06, .055)): th = np.linspace(0, 2 * np.pi, n, endpoint=False); c = hip + (neck - hip) * t; R_.append(c + np.sin(th)[:, None] * [a, 0, 0] + np.cos(th)[:, None] * nrm * b)
    m.quads(mt, [[A[(i + 1) % n], B_[(i + 1) % n], B_[i], A[i]] for A, B_ in zip(R_, R_[1:]) for i in range(n)], np.array([pant] * (2 * n) + [top] * (4 * n)), 70); m.tris(mt, [[R_[0][0], R_[0][i], R_[0][i + 1]] for i in range(1, n - 1)], pant, 0)
    tube(m, mt, [neck - d * .02, neck + [0, .05, .10]], .05, skin, 8, False); hd = neck + [0, .085, .185]; blob(m, mt, hd, (.150, .195, .225), skin, 1, 12, 9, warp=lambda X: X * np.stack([1 - .14 * np.clip(-X[:, 2], 0, 1), np.ones(len(X)), np.ones(len(X))], 1)); blob(m, mt, hd + [0, .10, -.015], (.028, .035, .045), skin, 1, 6, 5); blob(m, g, hd + [0, -.012, .062], (.195, .275, .165), hel, .9, 14, 7)
    for s, p in zip((1, -1), ped):
        h = hip + [s * .09, 0, -.03]; an = p + [0, -.05, .09]; L1, L2 = .43, .43; v = an - h; D_ = np.linalg.norm(v); a = math.sqrt(max(L1 ** 2 - (D_ / 2) ** 2, .0004)); u = v / D_; pn = np.array((0, -u[2], u[1])); pn = pn if pn[1] > 0 else -pn; kn = h + v / 2 + pn * a
        tube(m, mt, [h, (h + kn) / 2, kn, (kn + an) / 2, an], [.085, .074, .058, .052, .038], pant, 9, True, 70); blob(m, mt, p + [0, .02, .035], (.085, .25, .085), shoe, .7, 8, 5)
        sh = neck + [s * .17, -.035, -.06]; ha = np.array((s * .27, .335, 1.005)); el = (sh + ha) / 2 + [s * .06, -.03, -.05]; tube(m, mt, [sh, (sh + el) / 2 + [s * .012, 0, 0], el], [.055, .050, .042], top, 8, True, 70); tube(m, mt, [el, (el + ha) / 2, ha], [.038, .036, .028], skin, 8, True, 70); blob(m, mt, ha, (.055, .10, .06), skin, .9, 7, 5)
    return m

# ==================================================================== MODERN TRAFFIC: BEGIN
# Everyday cars of the 2024-2026 kind, all our own designs. modern(name, q): q 2 = near (see-through glass, cabin), 1 = middle, 0 = far. All three are cut
# from the same drawing, only with fewer points, so lamps, windows, wheels and outline stay put when the game changes from one to the next.
INK, SMOKE, PIANO, CLAD, BRIGHT, GUN = lin('#0b0d10'), lin('#12171c'), lin('#0d0e10'), lin('#1c1d1f'), lin('#c9ccd0'), lin('#4a4d52')
MRES = {2: dict(nr=3, tol=.0022, mx=.30, nb=.24, nA=34, sg=.19, dh=.16, bl=(.02,), al=(.018, .075), nT=18, rl=(0, .3, .65), nc=15, bs=.03, bp=.018),
        1: dict(nr=1, tol=.007, mx=.75, nb=.7, nA=18, sg=.60, dh=.40, bl=(.038,), al=(.05,), nT=8, rl=(0, .5), nc=7, bs=.09, bp=.05),
        0: dict(nr=0, tol=.018, mx=1.3, nb=1.2, nA=14, sg=1.1, dh=.7, bl=(), al=(), nT=6, rl=(.3,), nc=3, bs=.16, bp=.14)}
def _pol(P): return [(R * math.sin(a), R * math.cos(a)) for R, a in P]
def mwheel(r, w, q, style='blade', k=.76, face=BRIGHT, dark=PIANO, rim='gloss', tyre='matte'):
    """Large alloy with a thin tyre, outside facing +x. The face is one drawing: openings are cut into a dished disc, the brake shows at the bottom of them."""
    m = Mesh(); hw = w / 2; n = (12, 18, 30)[q]; R = r * (k - (.03 if q else 0)); T2 = dim(TYRE, .8)
    if q == 2:
        lathe(m, tyre, [(-hw, r * .80), (-hw + .012, r * .962), (-hw + .032, r), (hw - .030, r), (hw - .010, r * .968), (hw, r * (k + 1) / 2), (hw - .007, r * k)], n, [T2, T2, TYRE, TYRE, TYRE, dim(TYRE, 1.1)], smooth=45)
        lathe(m, rim, [(hw - .007, r * k), (hw - .001, r * (k - .010)), (hw - .012, R)], n, [face, dim(face, .8)], smooth=40)
    elif q == 1: lathe(m, tyre, [(-hw, r * .7), (-hw, r * .985), (hw - .015, r), (hw, r * .95), (hw - .008, R)], n, [T2, TYRE, TYRE, TYRE], smooth=50)
    else: lathe(m, tyre, [(-hw + .02, r * .98), (hw - .01, r), (hw - .008, R)], n, [TYRE, TYRE], smooth=0)
    if q: lathe(m, tyre, [(-hw + .02, 0), (-hw + .005, r * .82)], n // 2, dim(BLACK, .6), smooth=0)
    dish = {'six': .035, 'cargo': .045}.get(style, .022)
    fn = lambda p: np.stack([hw - .012 - dish * (1 - np.clip(np.hypot(p[:, 0], p[:, 1]) / R, 0, 1) ** 2) + .010 * np.exp(-(np.hypot(p[:, 0], p[:, 1]) / (R * .18)) ** 4), p[:, 0], p[:, 1]], 1)
    regs = [Reg(circle((0, 0), R, n), rim, dark if style not in ('six', 'cargo') else face)]; dp = {2: .05, 1: 0, 0: 0}[q]; rr = (0, 0, 2)[q]; well, brk = lin('#08090a'), dim(DISC, .62)
    def hole(P, a, rad=.012):
        """An opening, given in (fraction of the face radius, angle); its inner part shows the brake disc."""
        X = np.array(_pol([(R * x, a + t) for x, t in P])); X = rnd(X, rad, rr); regs.append(Reg(X, rim if q < 1 else tyre, well, depth=dp, wall=dim(dark if style not in ('six', 'cargo') else GUN, .7)))
        if q == 2 or (q and style != 'fork'):
            g = Polygon(X).buffer(0).intersection(Polygon(circle((0, 0), R * .66, n)))
            if not g.is_empty and g.geom_type == 'Polygon' and g.area > 1e-4: regs.append(Reg(np.array(g.exterior.coords)[:-1], rim if q < 1 else tyre, brk if math.sin(a + .4) > -.75 else dim(brk, .55), depth=dp, wall=dim(dark, .7)))
    def skin(P, a, c=None): regs.append(Reg(_pol([(R * x, a + t) for x, t in P]), rim, face if c is None else c))
    if style == 'blade':        # five wide machined blades, each leaning into the turn
        for i in range(5):
            a = i * 2 * math.pi / 5
            hole([(.30, .20), (.93, .36), (.93, .86), (.34, .60)], a)
            if q: skin([(.24, .02), (.97, .20), (.97, .33), (.27, .16)], a)
            skin([(.27, .66), (.97, .92), (.97, 1.20), (.24, .98)], a) if q else skin([(.27, .66), (.97, .92), (.97, 1.56), (.24, 1.26)], a)
    elif style == 'fork':       # five machined Y spokes on black
        for i in range(5):
            a = i * 2 * math.pi / 5
            hole([(.27, .26), (.62, .19), (.93, .34), (.93, .92), (.62, 1.07), (.27, 1.0)], a)
            if q == 2: hole([(.60, -.055), (.60, .055), (.93, .20), (.93, -.20)], a, .008)
            if q: [skin([(.24, s * .20), (.60, s * .17), (.97, s * .31), (.97, s * .24), (.60, s * .085), (.24, s * .06)], a) for s in (-1, 1)]
            else: skin([(.24, -.2), (.62, -.17), (.97, -.31), (.97, .31), (.62, .17), (.24, .2)], a)
    elif style == 'vane':       # ten slim blades
        for i in range(10):
            a = i * math.pi / 5; hole([(.30, .12), (.93, .235), (.93, .60), (.30, .47)], a, .008)
            if q == 2: skin([(.24, -.09), (.97, .03), (.97, .115), (.24, .02)], a)
    elif style == 'disc':       # flat aero cover: closed centre, five hooked slots
        skin([(.90, t) for t in np.linspace(0, 2 * math.pi, 26 if q == 2 else 14 if q else 9)[:-1]], 0, dim(face, .62))
        for i in range(5):
            a = i * 2 * math.pi / 5; hole([(.42, .10), (.88, .16), (.88, .62), (.76, .60), (.70, .30), (.46, .26)], a, .010)
            if q: skin([(.44, .36), (.68, .38), (.74, .68), (.86, .70), (.86, 1.02), (.50, .98)], a)
    elif style == 'six':        # six broad spokes for rough ground
        for i in range(6):
            a = i * math.pi / 3; hole([(.38, .20), (.88, .17), (.88, .88), (.38, .84)], a, .016)
            if q == 2: skin([(.36, -.10), (.86, -.085), (.86, .085), (.36, .10)], a, dim(face, .55))
    elif style == 'cargo':      # plain steel-look van wheel with ten holes
        for i in range(10 if q else 5):
            a = i * math.pi / (5 if q else 2.5); hole([(.60, .10), (.84, .08), (.84, .54), (.60, .52)] if q else [(.6, .1), (.84, .1), (.84, 1.1), (.6, 1.1)], a, .012)
    if q: skin([(.155, t) for t in np.linspace(0, 2 * math.pi, 13 if q == 2 else 7)[:-1]], 0, dim(face, .5)); 
    if q == 2: skin([(.095, t) for t in np.linspace(0, 2 * math.pi, 11)[:-1]], 0, dark); [regs.append(Reg(circle(_pol([(R * .20, i * 2 * math.pi / 5 + .3)])[0], .008, 5), rim, INK)) for i in range(5)]
    patch(m, fn, regs, [], [], seg=.09 if q == 2 else .3, bseg=.02)
    return m
def mmirror(m, b, f, h, q, s=(.19, .115, .105), col=PAINT, foot=PIANO):
    """Slim door mirror: painted cap over a dark lower half, on a thin arm."""
    x = b.at(f, h - .02); k = Mesh(); c = np.array((x + .055 + s[0] / 2, f - .01, h + s[2] * .55))
    if q == 0: cbox(k, 'gloss', c, s, col, 0); both(m, k); return
    nose = lambda X: X * np.stack([1 - .10 * np.clip(-X[:, 2], 0, 1), np.where(X[:, 1] > 0, 1 - .30 * np.abs(X[:, 0]) ** 2, .62), 1 - .28 * np.clip(X[:, 0], 0, 1) ** 2], 1)
    j = Mesh(); blob(j, 'gloss', c, s, col, .5, 12 if q == 2 else 7, 7 if q == 2 else 4, warp=nose)
    for P, N, C in j.p['gloss']: C[P[..., 2].mean(1) < c[2] - s[2] * .16] = foot; k.add('gloss', P, N, C)
    y = c[1] - s[1] * .31 - .0015; a, z = s[0] * .40, s[2] * .36; Q = rnd([(c[0] - a, c[2] - z), (c[0] + a, c[2] - z * .8), (c[0] + a, c[2] + z * .7), (c[0] - a, c[2] + z)], .025, 2 if q == 2 else 0); o = Q.mean(0)
    k.tris('gloss', [[(o[0], y, o[1]), (p[0], y, p[1]), (g[0], y, g[1])] for p, g in zip(Q, np.roll(Q, -1, 0))], lin('#8397a6'), 0)
    tube(k, 'gloss', [(x - .02, f + .015, h - .025), (x + .05, f + .005, h + .005), (x + .10, f, h + .02)], [.024, .017, .016], foot, 5 if q == 2 else 4, False, ell=.6); both(m, k)
def mplate(P, u, hs, sgn, q, W, H=.150, B=.305):
    """California-style plate drawn flat on the bumper: P adds a region, u maps a height to the strip."""
    v = B / 2 / W; a, z = hs + H / 2, hs - H / 2; sq = lambda h1, h0, v0, v1: [(u(h1), v0), (u(h1), v1), (u(h0), v1), (u(h0), v0)]
    if q == 2: P(2, sq(a + .010, z - .010, -v - .011, v + .011), 'gloss', PIANO, .01)
    P(0, sq(a, z, -v, v), 'gloss', dim(PLATE, .9), .008 if q == 2 else 0)
    if q == 2: P(2, sq(a - .010, a - .026, -v * .40, v * .40), 'gloss', lin('#b3222c')); [P(2, sq(hs + .032, hs - .038, v * (x - .075), v * (x + .075)), 'gloss', lin('#33457c')) for x in (-.75, -.50, -.25, 0, .25, .50, .75)]
    else: P(1, sq(hs + .026, hs - .034, -v * .84, v * .84), 'gloss', lin('#8d95ae'))
def mcabin(m, b, c, q):
    """Seats, dash, screen and wheel: enough to read through dark glass."""
    mt = 'matte'; sh, sf = c['seat']; x0 = c.get('sx', .38); dk, md = lin('#1b1c1e'), c.get('trimcol', lin('#54565a')); lo = c['rock'] + .10; W = b.at(0, float(b.belt(0)) - .15) - .10; rear = c.get('rear', sf - .88)
    cbox(m, mt, (0, sf - .15, lo), (W * 2, 2.9 if rear else 1.9, .04), dk, 0)
    def one(x, f, h, w, wd=None):
        back = rot('x', 16, (x, f - .24, h)); cbox(m, mt, (x, f, h - .06), (w, .50, .16), md, .05); cbox(m, mt, (x, f - .25, h + .27), (w * .92, .12, .60), md, .05, xf=back)
        for e in wd or (0,): cbox(m, mt, (x + e, f - .25, h + .68), (.25, .08, .16), dk, .035, xf=back)
    for s in (-1, 1): one(s * x0, sf, sh, .50)
    if rear: one(0, rear, sh + .03, 1.22, (-.42, 0, .42))
    fd = c['dash']; hb = float(b.belt(fd)) - .02; cbox(m, mt, (0, fd, hb - .17), (W * 2 - .02, .34, .32), dk, .06); cbox(m, mt, (0, sf + .10, sh), (.20, .80, .20), dk, .03); cbox(m, 'gloss', (0, fd - .22, hb + .02), (.34, .02, .19), lin('#17242e'), .006); cbox(m, mt, (0, b.D(b.u('wt', -.10))[0], b.D(b.u('wt', -.10))[1] - .10), (.22, .03, .055), dk, .01)
    torus(m, mt, (0, 0, 0), .178, .015, dk, 14, 4, xf=lambda P: rot('x', -24)(P) + np.array([-x0, sf + .50, sh + .36])); cbox(m, mt, (-x0, sf + .52, sh + .35), (.30, .03, .07), dk, .01, xf=rot('x', -24, (-x0, sf + .52, sh + .35)))
def mdriver():
    """Someone at the wheel for moving cars, seen through dark glass: hips at the origin, coat tinted by the game. Placed per type at MSEAT."""
    m = Mesh(); p = 'matte'; skin, hair = lin('#a87a5c'), lin('#1b1512'); n = 8; R = []
    for f, h, a, b_ in [(-.06, .04, .18, .11), (-.10, .28, .19, .12), (-.13, .46, .21, .11), (-.125, .53, .17, .085), (-.115, .575, .065, .06), (-.10, .65, .05, .055)]: t = np.linspace(0, 2 * np.pi, n, endpoint=False); R.append(np.stack([a * np.sin(t), f + b_ * np.cos(t), np.full(n, h)], 1))
    for j, (A, B) in enumerate(zip(R, R[1:])): m.quads(p, [[A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]][::-1] for i in range(n)], PAINT if j < 4 else skin, 70)
    blob(m, p, (0, -.075, .745), (.150, .19, .235), skin, 1, 9, 7); blob(m, p, (0, -.105, .775), (.168, .185, .205), hair, .95, 9, 6)
    for s in (-1, 1): tube(m, p, [(s * .185, -.12, .47), (s * .25, .06, .25), (s * .15, .40, .37)], [.062, .050, .034], PAINT, 6, True, 70); blob(m, p, (s * .15, .43, .38), (.07, .09, .08), skin, .9, 6, 4)
    return m
MSEC = [(0, .052), (.05, .030), (.10, .016, 1), (.20, .042), (.36, .050), (.58, .026), (.79, 0, 1), (.89, .014), (1.0, .034)]
MOD = dict(
    # long low hybrid sedan with a fast roof
    sedan=dict(ax=(1.48, -1.43), r=.345, w=.225, xw=.80, k=.755, rock=.185, tum=.40, curv=.12, ledge=.022, flare=.012, arch=.032, pano=1, seat=(.43, .02), dash=.86, sx=.37, wheel=('fork', BRIGHT, PIANO),
        prof=[('fb', (2.18, .160), (1.83, .160), 0, .36, .5, 0), ('fl', (2.325, .205), (1.93, .205), .035, .36, .5, 0), ('fm', (2.365, .43), (1.955, .43), .10, .36, .5, .004), ('fn', (2.305, .640), (1.895, .655), .055, .32, .5, .006), ('hm', (1.60, .835), (1.55, .800), .40, .09, .55, .010), ('cw', (1.02, .945), (.93, .893), .12, .05, .6, .010),
              ('wt', (.12, 1.352), (.04, 1.285), .34, .075, .6, .010), ('rm', (-.42, 1.428), (-.44, 1.357), .45, .075, .6, .004), ('rr', (-1.12, 1.352), (-1.10, 1.283), .40, .075, .6, .014), ('rg', (-1.96, 1.080), (-1.80, 1.010), .10, .09, .6, .004), ('dk', (-2.315, 1.045), (-2.03, .960), .022, .22, .45, 0),
              ('ds', (-2.295, .975), (-2.03, .905), .025, .30, .45, 0), ('tb', (-2.325, .77), (-2.055, .77), .06, .32, .45, 0), ('rb', (-2.375, .56), (-2.07, .56), .08, .32, .45, .004), ('rd', (-2.335, .32), (-2.03, .32), .04, .32, .45, 0), ('re', (-2.16, .195), (-1.86, .195), 0, .32, .45, 0)],
        W=[(2.36, .80), (1.95, .875), (1.48, .915), (.7, .905), (-.4, .908), (-1.43, .928), (-1.95, .885), (-2.36, .82)], belt=[(2.3, .70), (1.9, .775), (1.48, .845), (.95, .900), (0, .930), (-1.0, .957), (-1.7, .965), (-2.2, .930)],
        qtr=(-1.60, -1.40), pil=[(-.27, .050, .02), (-1.13, .035, .10)], doors=(.80, -.30, -1.20), han=(-.17, -1.02), hh=.80, mir=(.66, .945), crease=((.95, .33), (-.98, .44), .020), plates=(.40, .62)),
    # family crossover
    suv=dict(ax=(1.45, -1.42), r=.375, w=.235, xw=.825, k=.725, rock=.255, tum=.27, curv=.12, ledge=.024, flare=.016, arch=.040, clad=1, spoil=1, rails=1, seat=(.62, -.02), dash=.84, sx=.39, wheel=('blade', BRIGHT, PIANO),
        prof=[('fb', (2.10, .235), (1.82, .235), 0, .34, .5, 0), ('fl', (2.26, .290), (1.90, .290), .04, .34, .5, 0), ('fm', (2.325, .58), (1.935, .58), .10, .34, .5, .004), ('fn', (2.275, .860), (1.885, .860), .060, .30, .5, .004), ('hm', (1.62, 1.030), (1.56, .985), .34, .09, .55, .010), ('cw', (1.04, 1.110), (.95, 1.050), .12, .05, .6, .008),
              ('wt', (.24, 1.560), (.16, 1.490), .28, .075, .6, .008), ('rm', (-.36, 1.645), (-.39, 1.570), .4, .075, .6, .003), ('rr', (-1.66, 1.595), (-1.63, 1.515), .25, .075, .6, .006), ('sp', (-2.06, 1.545), (-1.86, 1.470), .015, .10, .6, 0), ('su', (-1.985, 1.500), (-1.86, 1.435), .02, .10, .6, 0), ('rg', (-2.215, 1.115), (-1.98, 1.110), .05, .20, .5, .010),
              ('tb', (-2.275, .96), (-2.00, .96), .07, .30, .45, 0), ('rb', (-2.34, .70), (-2.02, .70), .08, .32, .45, .004), ('rd', (-2.30, .40), (-1.98, .40), .05, .32, .45, 0), ('re', (-2.12, .265), (-1.86, .265), 0, .32, .45, 0)],
        W=[(2.3, .82), (1.9, .895), (1.45, .940), (.7, .930), (-.5, .932), (-1.42, .950), (-1.9, .915), (-2.3, .85)], belt=[(2.3, .89), (1.9, .935), (1.5, .99), (.95, 1.045), (0, 1.075), (-1.0, 1.105), (-1.8, 1.135), (-2.2, 1.13)],
        qtr=(-1.72, -1.72), pil=[(-.24, .055, .02), (-1.14, .055, .05)], doors=(.82, -.27, -1.20), han=(-.14, -1.02), hh=.945, mir=(.68, 1.09), crease=((.95, .46), (-.95, .60), .020), sill=.125, sillh=.165, plates=(.46, .80)),
    # small electric crossover: short nose, black roof that seems to float
    hatch=dict(ax=(1.37, -1.29), r=.350, w=.215, xw=.775, k=.735, rock=.215, tum=.29, curv=.12, ledge=.022, flare=.014, arch=.036, clad=1, spoil=1, pano=1, dark_c=1, sill=.105, sillh=.145, seat=(.55, .00), rear=-.80, dash=.86, sx=.36, trimcol=lin('#8b8a86'), wheel=('disc', BRIGHT, PIANO), fincol=INK,
        prof=[('fb', (1.93, .195), (1.66, .195), 0, .36, .5, 0), ('fl', (2.055, .245), (1.745, .245), .04, .36, .5, 0), ('fm', (2.105, .50), (1.78, .50), .11, .36, .5, .006), ('fn', (2.040, .765), (1.725, .770), .075, .32, .5, .010), ('hm', (1.58, .925), (1.52, .882), .30, .09, .55, .010), ('cw', (1.14, 1.010), (1.05, .952), .12, .05, .6, .010),
              ('wt', (.30, 1.470), (.22, 1.402), .30, .075, .6, .008), ('rm', (-.34, 1.550), (-.36, 1.478), .4, .075, .6, .004), ('rr', (-1.45, 1.490), (-1.42, 1.415), .22, .075, .6, .008), ('sp', (-1.88, 1.430), (-1.69, 1.358), .015, .10, .6, 0), ('su', (-1.80, 1.385), (-1.69, 1.325), .02, .10, .6, 0), ('rg', (-2.005, 1.050), (-1.80, 1.040), .05, .22, .5, .012),
              ('tb', (-2.050, .88), (-1.82, .88), .08, .32, .45, 0), ('rb', (-2.110, .63), (-1.84, .63), .08, .34, .45, .004), ('rd', (-2.070, .35), (-1.81, .35), .05, .34, .45, 0), ('re', (-1.91, .225), (-1.69, .225), 0, .34, .45, 0)],
        W=[(2.1, .77), (1.7, .845), (1.37, .885), (.6, .872), (-.4, .874), (-1.29, .897), (-1.7, .865), (-2.1, .80)], belt=[(2.05, .80), (1.7, .855), (1.37, .905), (.95, .955), (0, .985), (-1.0, 1.025), (-1.7, 1.065), (-2.0, 1.06)],
        qtr=(-1.34, -1.12), pil=[(-.20, .050, .02), (-1.07, .040, .10)], doors=(.90, -.23, -1.09), han=(-.10, -.92), hh=.865, mir=(.76, 1.00), crease=((1.02, .38), (-.86, .52), .018), plates=(.42, .74)),
    # electric crossover with a coupe roof and closed nose
    cross=dict(ax=(1.50, -1.43), r=.385, w=.245, xw=.830, k=.755, rock=.235, tum=.34, curv=.12, ledge=.022, flare=.018, arch=.036, clad=1, cladw=.030, pano=1, seat=(.58, .00), dash=.88, sx=.39, trimcol=lin('#a39d94'), wheel=('vane', GUN, PIANO), fin=0,
        prof=[('fb', (2.15, .220), (1.80, .220), 0, .38, .5, 0), ('fl', (2.300, .275), (1.90, .275), .045, .38, .5, 0), ('fm', (2.355, .54), (1.945, .54), .13, .38, .5, .008), ('fn', (2.270, .805), (1.870, .815), .10, .34, .5, .014), ('hm', (1.66, .985), (1.60, .943), .36, .09, .55, .012), ('cw', (1.10, 1.075), (1.01, 1.015), .13, .05, .6, .012),
              ('wt', (.16, 1.515), (.08, 1.445), .34, .075, .6, .010), ('rm', (-.42, 1.598), (-.44, 1.524), .45, .075, .6, .004), ('rr', (-1.16, 1.515), (-1.14, 1.440), .40, .075, .6, .014), ('rg', (-2.02, 1.215), (-1.85, 1.145), .08, .10, .6, .002), ('dk', (-2.330, 1.180), (-2.04, 1.095), .018, .24, .45, 0),
              ('ds', (-2.290, 1.115), (-2.03, 1.050), .025, .32, .45, 0), ('tb', (-2.335, .90), (-2.06, .90), .08, .34, .45, 0), ('rb', (-2.400, .67), (-2.08, .67), .09, .34, .45, .004), ('rd', (-2.355, .38), (-2.03, .38), .05, .34, .45, 0), ('re', (-2.17, .245), (-1.87, .245), 0, .34, .45, 0)],
        W=[(2.35, .81), (1.95, .895), (1.50, .945), (.7, .930), (-.4, .932), (-1.43, .960), (-1.95, .915), (-2.4, .845)], belt=[(2.3, .84), (1.9, .905), (1.5, .965), (.95, 1.015), (0, 1.045), (-1.0, 1.085), (-1.7, 1.105), (-2.2, 1.065)],
        qtr=(-1.66, -1.36), pil=[(-.27, .050, .02), (-1.15, .035, .12)], doors=(.86, -.30, -1.20), han=(-.17, -1.03), hh=.915, mir=(.72, 1.065), crease=((.98, .42), (-.96, .58), .022), sill=.10, sillh=.145, plates=(.40, .70)),
    # upright off-road style wagon
    boxy=dict(ax=(1.42, -1.42), r=.410, w=.260, xw=.850, k=.640, rock=.345, tum=.115, curv=.06, ledge=.018, flare=.010, arch=.050, clad=1, cladw=.085, spoil=1, sill=.115, sillh=.160, sec=[(0, .030), (.06, .012), (.12, .004, 1), (.30, .012), (.62, .012), (.86, 0, 1), (.94, .008), (1, .014)], qs={2: (.12, .5, .86), 1: (.12, .5, .86), 0: (.86,)}, dome=.022, seat=(.74, -.06), rear=-.96, dash=.72, sx=.42, wheel=('six', GUN, PIANO), fincol=INK, finu=.10,
        prof=[('fb', (2.10, .36), (1.92, .36), 0, .24, .4, 0), ('fl', (2.245, .43), (2.00, .43), .035, .24, .4, 0), ('fm', (2.275, .70), (2.015, .70), .06, .22, .4, 0), ('fn', (2.250, 1.055), (1.995, 1.035), .045, .20, .4, 0), ('hm', (1.70, 1.145), (1.65, 1.105), .22, .07, .5, .004), ('cw', (1.10, 1.185), (1.02, 1.135), .07, .05, .5, .004),
              ('wt', (.60, 1.735), (.53, 1.675), .15, .07, .55, .004), ('rm', (.05, 1.845), (.03, 1.780), .25, .075, .55, .002), ('rr', (-1.80, 1.850), (-1.78, 1.782), .12, .075, .55, 0), ('sp', (-2.10, 1.835), (-2.00, 1.770), .018, .09, .5, 0), ('su', (-2.085, 1.790), (-2.00, 1.745), .02, .09, .5, 0), ('rg', (-2.165, 1.165), (-2.05, 1.160), .04, .13, .4, .002),
              ('tb', (-2.185, 1.02), (-2.06, 1.02), .05, .18, .4, 0), ('rb', (-2.265, .72), (-2.07, .72), .06, .22, .4, 0), ('rd', (-2.235, .47), (-2.05, .47), .04, .22, .4, 0), ('re', (-2.10, .36), (-1.94, .36), 0, .22, .4, 0)],
        W=[(2.3, .895), (1.9, .945), (1.42, .958), (0, .955), (-1.42, .958), (-2.0, .945), (-2.3, .905)], belt=[(2.3, 1.05), (1.9, 1.075), (1.4, 1.105), (1.0, 1.125), (0, 1.135), (-1.0, 1.140), (-2.2, 1.140)],
        qtr=(-1.88, -1.88), pil=[(-.22, .075, 0), (-1.13, .085, 0)], doors=(.90, -.26, -1.17), han=(-.13, -1.00), hh=1.035, mir=(.80, 1.17), ms=(.20, .105, .150), mcol=PIANO, crease=None, plates=(.56, .86)),
    # crew-cab truck with a one-piece light bar
    pickup=dict(ax=(1.90, -1.76), r=.420, w=.270, xw=.858, k=.640, rock=.40, tum=.24, curv=.08, ledge=.024, flare=.018, arch=.055, clad=1, cladw=.045, bed=1, sill=.10, sillh=.15, sec=[(0, .040), (.06, .016), (.12, .006, 1), (.28, .024), (.55, .022), (.82, 0, 1), (.91, .010), (1, .022)], qs={2: (.12, .40, .82), 1: (.12, .82), 0: (.82,)}, ends=[(0, .030), (.12, .010), (.82, 0), (1, .022)], dome=.022, dend='rr', cabend=-.86, seat=(.80, .22), rear=-.52, dash=1.12, sx=.42, wheel=('six', BRIGHT, PIANO), finu=-.25, fincol=INK,
        prof=[('fb', (2.72, .42), (2.42, .42), 0, .26, .4, 0), ('fl', (2.845, .50), (2.50, .50), .04, .26, .4, 0), ('fm', (2.885, .82), (2.525, .82), .07, .26, .4, 0), ('fn', (2.850, 1.165), (2.49, 1.135), .055, .22, .4, 0), ('hm', (2.12, 1.255), (2.07, 1.205), .28, .08, .5, .004), ('cw', (1.44, 1.295), (1.35, 1.238), .10, .055, .6, .006),
              ('wt', (.68, 1.800), (.60, 1.735), .22, .075, .6, .006), ('rm', (.08, 1.895), (.05, 1.822), .35, .08, .6, .002), ('rr', (-.79, 1.850), (-.77, 1.782), .06, .08, .6, .004), ('rg', (-.895, 1.345), (-.87, 1.305), .03, .06, .3, .004), ('bf', (-.97, 1.298), (-.97, 1.268), .02, .05, .3, 0), ('dk', (-2.79, 1.298), (-2.71, 1.268), .025, .05, .3, 0),
              ('tb', (-2.835, 1.06), (-2.745, 1.06), .04, .10, .3, 0), ('rb', (-2.825, .76), (-2.735, .76), .01, .10, .3, 0), ('rd', (-2.910, .71), (-2.72, .71), .02, .14, .3, 0), ('re', (-2.87, .50), (-2.63, .50), 0, .14, .3, 0)],
        W=[(2.9, .90), (2.4, .965), (1.9, .988), (.6, .982), (-1.76, .988), (-2.8, .965)], belt=[(2.9, 1.17), (2.4, 1.19), (1.9, 1.222), (1.3, 1.245), (0, 1.262), (-1.0, 1.272), (-2.8, 1.276)],
        qtr=(-.72, -.70), pil=[(.10, .070, 0)], doors=(1.18, .06, -.80), han=(.20, -.62), hh=1.115, mir=(.98, 1.27), ms=(.22, .12, .20), mcol=PIANO, hoodl=None, crease=((1.30, .62), (-1.20, .68), .012), plates=(.62, .605)),
    # high-roof electric delivery van
    van=dict(ax=(2.04, -1.70), r=.360, w=.235, xw=.868, k=.655, rock=.27, tum=.050, curv=.055, ledge=.012, flare=.012, arch=.045, van=1, sill=.13, sillh=.16, sec=[(0, .040), (.06, .014), (.13, .004, 1), (.35, .010), (.70, .006), (1, 0)], qs={2: (.13, .5), 1: (.13,), 0: (.13,)}, ends=[(0, .040), (.12, .012), (.4, .004), (1, 0)], dome=.004, dend='rr', cabend=.55, dtop=1.985, bl=.030, rail=.05, seat=(.92, 1.02), rear=None, dash=1.72, sx=.42, wheel=('cargo', lin('#9ea2a6'), GUN), fin=0,
        prof=[('fb', (2.66, .255), (2.40, .255), 0, .34, .5, 0), ('fl', (2.795, .325), (2.465, .325), .05, .34, .5, 0), ('fm', (2.845, .62), (2.49, .62), .12, .34, .5, .006), ('fn', (2.785, .930), (2.43, .930), .12, .30, .5, .012), ('hm', (2.58, 1.095), (2.36, 1.075), .16, .14, .55, .006), ('cw', (2.36, 1.205), (2.19, 1.160), .10, .07, .6, .006),
              ('wt', (1.42, 2.200), (1.31, 2.115), .24, .10, .6, .014), ('rm', (.94, 2.450), (.89, 2.340), .32, .14, .6, .006), ('rt', (.2, 2.510), (.2, 2.390), .4, .14, .6, 0), ('rr', (-2.71, 2.490), (-2.69, 2.370), .07, .14, .5, 0), ('tb', (-2.815, 2.300), (-2.755, 2.270), .08, .10, .4, .006), ('rb', (-2.855, .62), (-2.78, .62), .02, .10, .4, 0), ('rc', (-2.89, .58), (-2.78, .58), .01, .12, .4, 0), ('rd', (-2.89, .42), (-2.77, .42), .03, .12, .4, 0), ('re', (-2.79, .30), (-2.69, .30), 0, .12, .4, 0)],
        W=[(2.9, .855), (2.5, .930), (2.04, .972), (1.2, .985), (-2.0, .985), (-2.85, .968)], belt=[(2.9, .96), (2.5, 1.05), (2.1, 1.155), (1.6, 1.21), (0, 1.22), (-2.8, 1.22)],
        qtr=(.90, .90), pil=[], doors=(1.98, .80, None), han=(.94,), hh=1.10, mir=(1.80, 1.27), ms=(.21, .12, .27), mcol=PIANO, crease=None, plates=(.44, .74)))
def modern(name, q=2):
    c = MOD[name]; hi, mid = q == 2, q == 1; g, mt = 'gloss', 'matte'; GL, LP, BR = ('glass', 'lamps', 'lamps') if hi else ('gloss', 'lamps' if mid else 'gloss', 'gloss'); Fa, Ra = max(c['ax']), min(c['ax']); rk = c['rock']; r = c['r']
    cr = c.get('crease'); a0 = r + c['arch']
    def crl(f): (f0, h0), (f1, h1), _ = cr; return h0 + (h1 - h0) * np.clip((f0 - f) / (f0 - f1), 0, 1) ** 1.6
    def wb(f, h, k):        # muscle over the wheels, and a hollow above the rising edge low on the doors
        x = sum(.013 * np.exp(-((f - a) / .40) ** 2) * np.exp(-((k - .74) / .15) ** 2) for a in c['ax'])
        if cr: (f0, _), (f1, _), d = cr; t = h - crl(f); x = x - d * _ss((f0 + .02 - f) / .25) * _ss((f - f1 + .02) / .25) * np.where(t > 0, np.exp(-t / .13), _ss(1 + t / .035))
        return x
    amp = c.get('dome', .010)
    def bump(b, u, v):      # bonnet: a raised centre between two soft edges
        k = amp * (1 - _ss((np.abs(v) - .50) / .10)) * _ss((u - b.uk['fn'] - .06) / .35) * (1 - _ss((u - b.uk['cw'] + .22) / .18)); return np.stack([np.zeros_like(u), k], 1)
    b = Body(c['prof'], W=c['W'], rock=[(3.2, rk), (0, rk), (-3.2, rk)], belt=c['belt'], sec=c.get('sec', MSEC), axles=c['ax'], r=r, lod=q, ledge=c['ledge'], tum=c['tum'], curv=c['curv'], flare=c['flare'], arch=c['arch'], bump=bump, wbump=wb,
             ends=c.get('ends', [(0, .045), (.10, .024), (.25, .012), (.45, .006), (.79, .002), (1, .030)]), res=dict(MRES[q], qs=c.get('qs', {2: (.10, .30, .55, .755, .79, .825), 1: (.10, .36, .79), 0: (.10, .79)}[q])))
    U, D, E, uh, W = b.u, b.D, b.E, b.uh, b.Wr; rho = lambda u: float(b.rho(u)); sgn = lambda v: 1 if v >= 0 else -1
    # region adders: lv is the coarsest level that still shows the region (0 = always, 2 = near only)
    def S(lv, poly, part, col, r=0., where=0, **k):
        if q >= lv: k.update(depth=k.get('depth', 0) if hi else 0); b.S(poly, part, col, r if q else 0, True, where, **k)
    def P(lv, poly, part, col, r=0., mir=False, **k):
        if q >= lv: k.update(depth=k.get('depth', 0) if hi else 0); b.P(poly, part, col, r if q else 0, True, mir, **k)
    def Pline(lv, L, w=.007, mir=False, col=GAP):
        if q >= lv: b.Pgap(L, w if hi else w * 1.1, col, mt, mir)
    def Sline(lv, L, w=.007, where=0, col=GAP):
        if q >= lv: b.Sgap(L, w if hi else w * 1.1, col, mt if col[3] < .5 else g, where)
    top = 'cw'; fas = lambda h: uh(h, 'fb', top, 1); tk = 'su' if c.get('spoil') else 'dk'; tail = lambda h: uh(h, c.get('tk', tk), 're', 1)
    def band(lv, u, hs, v0, v1, part, col, r=0., wrap=None, depth=0., **k):
        """Patch across nose or tail. hs = (low inner, high inner, low outer, high outer) heights; it reaches v0..v1 on both sides, or straight across when v0 < 0. wrap = (length, low height, high height) carries it round the corner."""
        a, z, a1, z1 = hs if len(hs) == 4 else (*hs, *hs); X = [(u(a), v0), (u(z), v0), (u(z1), v1), (u(a1), v1)]
        if v0 < 0: X = [(u(a1), -v1), (u(z1), -v1), (u(z), v0), (u(z), -v0), (u(z1), v1), (u(a1), v1), (u(a), -v0), (u(a), v0)]
        P(lv, X, part, col, r, v0 >= 0, depth=depth, **k)
        if wrap: d = -1 if u is fas else 1; e0, e1 = E(u(a1)), E(u(z1)); L, h0, h1 = wrap; S(lv, [e0 - [d * .004, 0], e1 - [d * .004, 0], (e1[0] + d * L, h1), (e0[0] + d * L, h0)], part, col, 0)
    # --- black parts low down and round the wheels
    ha = r + .012
    if c.get('clad'):
        for a in c['ax']: S(0, circle((a, ha), b.R + c.get('cladw', .045), (9, 18, 30)[q]), mt, CLAD)
    sl = c.get('sill', .075); S(0, [(Fa - b.R + (.02 if not c.get('clad') else 0), rk + sl), (Fa - b.R, .05), (Ra + b.R, .05), (Ra + b.R - (.02 if not c.get('clad') else 0), rk + sl)], mt, CLAD)
    if cr and q: x = np.linspace(cr[0][0] - .08, cr[1][0] + .08, 12 if hi else 6); S(1, line(np.stack([x, crl(x)], 1), .014), g, PAINT)
    # --- glass: screen, roof panel, rear window
    ws0, ws1 = U('cw', .035), U('wt', .02)
    def pane(a, z, d, k=6): e = [(u, 1 - rho(u) * .92 - d) for u in np.linspace(a, z, (2, 3, k)[q])]; return e + [(u, -v) for u, v in e[::-1]]
    P(1, [(ws0 - .050, -.93), (ws0 - .050, .93), (ws0 + .03, .92), (ws0 + .03, -.92)], mt, BLACK, .01)
    P(1, pane(ws0 - .02, ws1 + .035, -.012), g, INK, .03); P(0, pane(ws0 + .008, ws1 - .01, .030), GL, SMOKE, .035)
    van, bed = c.get('van'), c.get('bed')
    if c.get('spoil'): rw0, rw1 = U('su', .025), U('rg', -.03)
    elif van: rw0 = None
    elif c.get('bed'): rw0, rw1 = U('rr', .08), U('rg', -.05)
    else: rw0, rw1 = U('rr', .05), U('rg', -.05)
    d = c.get('rwd', .02 if not bed else .05)
    if van: tl = lambda h: uh(h, 'tb', 'rb', 1); [P(1 if e else 0, [(tl(2.00 + e), .09 - e), (tl(2.00 + e), .80 + e), (tl(1.40 - e), .82 + e), (tl(1.40 - e), .09 - e)], *t, .04, True) for e, t in ((.022, (g, INK)), (0, (g, SMOKE)))]
    else: P(1, pane(rw0 - .02, rw1 + .03, d - .03), g, INK, .04); P(0, pane(rw0, rw1, d + .015), GL, SMOKE, .045)
    if c.get('spoil'): P(1, [(U('sp', -.030), -.16), (U('sp', -.030), .16), (U('sp', -.016), .16), (U('sp', -.016), -.16)], BR, RED, 0)
    if c.get('pano'): P(0, pane(ws1 + .07, U('rr', -.02 if not c.get('spoil') else .0), .05), g, INK, .05)
    # --- side glass: everything between shoulder and roof rail, less a thin frame
    k = (b.U >= U('cw')) & (b.U <= U(c.get('dend', 'sp' if c.get('spoil') else 'rg'))); X = b.F[k][::(120 if hi else 300)][:, 2:]; X = np.concatenate([X, b.F[k][-1:, 2:]]); A = Polygon(np.concatenate([X, [[X[-1, 0], .3], [X[0, 0], .3]]])).buffer(0)
    x = np.linspace(X[-1, 0] - .1, X[0, 0] + .1, 14); above = Polygon(np.concatenate([np.stack([x, b.belt(x) + c.get('bl', .036)], 1), [[x[-1], 3], [x[0], 3]]])); f0, f1 = c['qtr']; hb, ht = float(b.belt(f0)), X[:, 1].max(); lim = Polygon([(f0 - (f1 - f0) * .3, hb - .3 * (ht - hb)), (f1 + (f1 - f0) * .3, ht + .3 * (ht - hb)), (4, ht + .5), (4, 0)])
    if c.get('dtop'): lim = lim.intersection(shapely.box(-4, 0, 4, c['dtop']))
    G = A.buffer(-c.get('rail', .036)).intersection(above).intersection(lim).buffer(-.022).buffer(.022, quad_segs=2 if hi else 1).simplify((.02, .008, .0015)[q]); S(0, np.array(G.exterior.coords)[:-1], g, INK if q else SMOKE)
    if c.get('dark_c'): Z = A.intersection(above).difference(lim).buffer(-.002); [S(0, np.array(z.exterior.coords)[:-1], g, INK) for z in (Z.geoms if hasattr(Z, 'geoms') else [Z]) if z.area > .004]
    H_ = G.buffer(-.011 if q else -.012); cut = [(9, 0)] + [v for p, w, s_ in c['pil'] for v in ((p + w / 2, s_), (p - w / 2, s_))] + [(-9, 0)]
    for i in range(0, len(cut), 2):         # pillars lean with the doors
        (a, sa), (z, sz) = cut[i], cut[i + 1]; t = lambda p, s_, h: p + s_ * (h - hb); y = H_.intersection(Polygon([(t(z, sz, 0), 0), (t(a, sa, 0), 0), (t(a, sa, 3), 3), (t(z, sz, 3), 3)]))
        if not y.is_empty: S(1, np.array(y.exterior.coords)[:-1], GL, SMOKE)
    # --- shut lines
    if van: X = X[X[:, 0] > .5]
    d1, d2, d3 = c['doors']; bh = lambda f: float(b.belt(f)); si = rk + c.get('sillh', .118); R2 = b.R + .060; ang = [t for t in np.linspace(1.35, .10, 9) if d3 is not None and ha + R2 * math.sin(t) > si + .03 and Ra + R2 * math.cos(t) > d3 - .005]
    da = [(d1 - .035, bh(d1) + .012), (d1 + .02, bh(d1) - .06), (d1 + .045, bh(d1) - .22), (d1 + .035, si + .16), (d1 - .005, si)]; Sline(1, spl(da, 10 if hi else 5)); Sline(1, [(d2, bh(d2) + .012), (d2 - .008, (bh(d2) + si) / 2), (d2, si)] if not van else [(1.36, 2.055), (d2, 2.055), (d2, si)])
    if d3 is not None: dc = [(d3 - .01, bh(d3) + .014), (d3 - .012, bh(d3) - .06)] + [(Ra + R2 * math.cos(t), ha + R2 * math.sin(t)) for t in ang]; dc.append((dc[-1][0] + .02, si)); Sline(1, dc if hi else dc[::2] + dc[-1:])
    Sline(1, [(x, si) for x in np.linspace(d1 - .005, dc[-1][0] if d3 is not None else d2, 8 if hi else 3)])
    if van:                 # sliding door on the right, fine swages and sheet joints, seam below the roof
        Sline(1, [(.74, si), (.74, 2.09), (-.60, 2.09), (-.60, si + .004)], where=1); S(1, [(-.62, 1.185), (-.62, 1.215), (-2.10, 1.215), (-2.10, 1.185)], mt, CLAD, .008, where=1); Sline(1, [(1.10, 2.235), (-2.74, 2.235)], .010)
        for h in (1.40, 2.02): S(1, [(.72, h), (.72, h + .016), (-2.66, h + .016), (-2.66, h)], g, PAINT * [.62, .62, .63, 1], 0)
        for x in (-1.72,): Sline(1, [(x, 2.235), (x, si)], .006, col=PAINT * [.45, .45, .46, 1])
        for x in (-.60,): Sline(1, [(x, 2.235), (x, 2.09)], .006, col=PAINT * [.45, .45, .46, 1])
        S(0, [(Fa + b.R + .01, rk + .13), (3, rk + .13), (3, .05), (Fa + b.R + .01, .05)], mt, CLAD); S(0, [(Ra - b.R + .01, rk + .13), (-3, rk + .13), (-3, .05), (Ra - b.R + .01, .05)], mt, CLAD)
    if c.get('hood', 1): hv = [(U('cw', -.03), .89), (U('hm', 0), .86), (U('fn', .05), .74), (U('fn', .035), .4), (U('fn', .03), 0)] if van else [(U('cw', -.03), .90), (U('hm', -.02), .885), (U('fn', .20), .865), (U('fn', .07), .83), (U('fn', .035), .74), (U('fn', .03), 0)] if c.get('sec') else [(U('cw', -.03), .905), (U('hm', -.05), .885), (U('fn', .22), .82), (U('fn', .085), .72), (U('fn', .046), .52), (U('fn', .036), .28), (U('fn', .034), 0)]; hv = [tuple(p) for p in spl(hv[:-2], 14 if hi else 5)] + hv[-2:]; Pline(1, hv + [(u, -v) for u, v in hv[-2::-1]])
    for f in c['han']:      # flush door handles
        h = c['hh'] + .02 * (f < d2) + c.get('hslope', 0) * f; S(1, [(f + .098, h - .015), (f + .098, h + .015), (f - .098, h + .017), (f - .098, h - .013)], *((mt, GAP) if hi else (g, PAINT * [.30, .30, .30, 1])), .012); S(2, [(f + .094, h - .011), (f + .094, h + .011), (f - .094, h + .013), (f - .094, h - .009)], g, PAINT, .010)
    fh, rh = c['plates']; K = dict(locals()); MFACE[name](type('K', (), {k: staticmethod(v) if callable(v) and k in ('S', 'P', 'Pline', 'Sline', 'band', 'fas', 'tail', 'U', 'D', 'E', 'uh') else v for k, v in K.items()}))
    if bed:                 # open box, gap behind the cab, dark step bumper
        P(0, [(U('bf', .06), -.885), (U('bf', .06), .885), (U('dk', -.08), .885), (U('dk', -.08), -.885)], mt, CLAD, .02, depth=.48, dirn=(0, 0, -1), wall=dim(CLAD, 1.3)); Pline(1, [(U('rg', .035), -1), (U('rg', .035), 1)], .022); Sline(1, [(-.915, 1.40), (-.915, .40)], .014); Pline(1, [(U('dk', -.03), -.90), (U('dk', -.03), .90)])
    m = b.build(vcols=c.get('vcols', (.30, .62) if q else (.5,)), liner=(lambda p: (p[:, 2] > np.asarray(b.belt(p[:, 1])) - .06) & (p[:, 1] < c['dash'] + .75) & (p[:, 1] > c.get('cabend', Ra - .5))) if hi else None, xin=c['xw'] - c['w'] / 2 - .04)
    # --- fittings
    mmirror(m, b, *c['mir'], q, c.get('ms', (.19, .115, .105)), c.get('mcol', PAINT))
    if hi: wiper(m, b, ws0 - .012, .60, ws0 + .012, -.12); wiper(m, b, ws0 - .012, -.14, ws0 + .012, -.80); mcabin(m, b, c, q); cbox(m, mt, (0, (Fa + Ra) / 2, rk + .05), (1.10, Fa - Ra + .6, .10), BLACK, 0)
    if q and c.get('fin', 1): fin(m, b, U('rr', c.get('finu', -.14)), c.get('fincol', PAINT))
    if c.get('rails') and q: k = Mesh(); fs = np.linspace(-.02, -1.60, 6 if hi else 4); er = lambda f: float(np.interp(-f, -b.F[b.U < U('sp'), 2], b.F[b.U < U('sp'), 3])); tube(k, g, [(b.at(f, er(f)) - .055, f, er(f) + (.050 if 0 < i < len(fs) - 1 else .012)) for i, f in enumerate(fs)], .014, CLAD, 5 if hi else 4, False); both(m, k)
    if bed and not hi: cbox(m, g, (0, -1.88, 1.262), (1.70, 1.72, .02), dim(CLAD, .6), 0)
    if van and hi: cbox(m, mt, (0, .62, 1.32), (1.78, .03, 1.56), lin('#8b8e92'), 0)
    st, face, dark = c['wheel']; Q = mwheel(r, c['w'], q, st, c['k'], face if q else dim(face, .6 if st == 'fork' else .85), dark, g, mt)
    for f in c['ax']: m.merge(Q, shift((c['xw'], f, r))); m.merge(Q, lambda p, f=f: p * np.array([-1, 1, 1.]) + np.array([-c['xw'], f, r]), True)
    if not q:               # far version: the arch tunnels share the lacquered material, so their normals face straight out and never catch a glancing reflection
        for part, L in m.p.items():
            for i, (p, n, col) in enumerate(L):
                o = p.mean(1); k = (np.minimum(*(np.hypot(o[:, 1] - a, o[:, 2] - ha) for a in c['ax'])) < b.R + .015) & (np.abs(o[:, 0]) > .4) & (col[:, 0, 3] < .5) & ((np.abs(col[:, 0] - BLACK).max(1) < 1e-6) | (np.abs(col[:, 0] - dim(BLACK, .7)).max(1) < 1e-6)); n = n.copy(); n[k] = np.sign(o[k, 0])[:, None, None] * np.array([1., 0, 0]); L[i] = (p, n, col)
    return m
def f_sedan(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q
    # thin blade lamps joined by a slim black slot; one wide dark mouth below
    band(0, fas, (.598, .640, .612, .668), .50, 1, g, PIANO, 0, (.13, .672, .690)); band(0, fas, (.606, .634), -.50, .50, g, PIANO, .004)
    band(0, fas, (.624, .634, .645, .658), .515, 1, LP, DRL, 0, (.11, .672, .682)); [band(2, fas, (.604, .619, .604 + .008 * i, .620 + .008 * i), .55 + .10 * i, .625 + .10 * i, LP, LAMP, .003) for i in range(3)]
    band(0, fas, (.215, .390, .215, .325), -.52, .66, mt, BLACK, .02, depth=.05, wall=CLAD); [band(2, fas, (h, h + .007), -.60, .60, g, GUN, 0, depth=.022) for h in (.262, .305, .348)]
    P(0, [(fas(.235), .76), (fas(.42), .84), (fas(.43), .93), (fas(.225), .95)], g, PIANO, .012, True, depth=.02, wall=CLAD); P(1, [(fas(.33), .82), (fas(.36), .835), (fas(.365), .915), (fas(.335), .915)], LP, LAMP, .003, True, depth=.012)
    band(1, fas, (.165, .190), -1, 1, mt, CLAD); mplate(P, fas, .455, 1, q, W)
    # tail: one light line right across, thicker toward the corners, under a ducktail
    band(0, tail, (.866, .894, .826, .902), 0, 1, g, lin('#1a0507'), 0, (.20, .862, .897)); band(0, tail, (.874, .886, .878, .893), -.40, 1, BR, REDHI, 0, (.18, .881, .891)); band(1, tail, (.853, .866, .837, .864), .50, .985, BR, RED, .002)
    Pline(1, [(tail(.905), .985), (tail(.68), .80), (tail(.665), .72), (tail(.665), 0)], mir=True); band(0, tail, (.19, .355, .19, .385), -.70, 1, mt, CLAD, .015); band(2, tail, (.23, .315), -.48, .54, mt, BLACK, .015, depth=.04, wall=CLAD); [P(2, [(tail(.33), v - .006), (tail(.33), v + .006), (tail(.21), v + .006), (tail(.21), v - .006)], mt, CLAD, 0, True) for v in (.14, .36)]
    band(1, tail, (.405, .420, .415, .432), .70, .93, g, REDLO, .003); mplate(P, tail, .56, -1, q, W); Sline(1, [(-2.02, .40), tuple(E(tail(.80)) + [.02, 0])])
def f_suv(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q
    # slim upper lamps, a shield grille with a fine horizontal weave, low main beams in tall dark pockets
    band(0, fas, (.800, .850, .815, .880), .56, 1, g, PIANO, 0, (.15, .860, .895)); band(0, fas, (.836, .846, .858, .872), .57, 1, LP, DRL, 0, (.13, .878, .889)); band(1, fas, (.804, .814, .820, .832), .57, .80, LP, DRL, 0)
    P(0, [(fas(.44), -.40), (fas(.44), .40), (fas(.62), .53), (fas(.835), .545), (fas(.835), -.545), (fas(.62), -.53)], mt, INK, .03, depth=.03, wall=CLAD); [band(1, fas, (h, h + .013), -w, w, g, GUN, 0, depth=.012) for h, w in ((.49, .42), (.545, .455), (.60, .495), (.655, .515), (.71, .52), (.765, .525))]
    P(0, [(fas(.50), .73), (fas(.72), .67), (fas(.735), .90), (fas(.49), .90)], g, PIANO, .02, True, depth=.018, wall=CLAD); [P(1, [(fas(h), .735), (fas(h + .055), .728), (fas(h + .055), .86), (fas(h), .865)], LP, LAMP, .008, True, depth=.012) for h in (.555, .640)]
    band(0, fas, (.20, .385, .20, .44), -.62, 1, mt, CLAD, .015); band(1, fas, (.245, .330), -.50, .56, mt, BLACK, .015, depth=.04, wall=CLAD); band(1, fas, (.250, .270), -.42, .46, g, BRIGHT, .004)
    mplate(P, fas, .455 if 0 else .50, 1, q, W)
    band(0, tail, (.985, 1.060, .965, 1.085), .50, 1, g, lin('#1a0507'), 0, (.24, 1.030, 1.082)); band(0, tail, (1.028, 1.046, 1.040, 1.068), -.50, 1, BR, REDHI, 0, (.21, 1.050, 1.070)); band(1, tail, (.995, 1.012, .985, 1.014), .56, .985, BR, RED, .003); band(2, tail, (.995, 1.012, .990, 1.012), .64, .74, LP, LAMP, .003)
    Pline(1, [(U('su', .02), .97), (tail(1.10), .955), (tail(.90), .86), (tail(.66), .78), (tail(.645), .70), (tail(.645), 0)], mir=True); band(0, tail, (.25, .50, .25, .56), -.68, 1, mt, CLAD, .015); band(1, tail, (.285, .345), -.44, .50, g, GUN, .008); band(1, tail, (.515, .532, .545, .565), .74, .95, g, REDLO, .003)
    band(2, tail, (.715, .885), -.24, .26, g, PAINT, .03, depth=.012); mplate(P, tail, .80, -1, q, W); Sline(1, [(-1.93, .58), tuple(E(tail(.95)) + [.02, 0])])
def f_hatch(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q
    # closed nose under one light bar; the main beams sit in dark corner pods
    band(0, fas, (.722, .752, .690, .788), 0, 1, g, PIANO, 0, (.13, .735, .800)); band(0, fas, (.730, .741, .742, .758), -.45, 1, LP, DRL, 0, (.11, .768, .784)); [band(1, fas, (.700 + .004 * i, .725 + .004 * i), .66 + .14 * i, .765 + .14 * i, LP, LAMP, .004) for i in range(2)]
    P(0, [(fas(.36), .66), (fas(.47), .76), (fas(.55), .93), (fas(.34), .95)], g, PIANO, .015, True, depth=.02, wall=CLAD); P(1, [(fas(.405), .77), (fas(.435), .785), (fas(.445), .91), (fas(.41), .915)], LP, LAMP, .004, True, depth=.012)
    band(0, fas, (.20, .335, .20, .31), -.60, 1, mt, CLAD, .015); band(1, fas, (.245, .315), -.50, .54, mt, BLACK, .012, depth=.04, wall=CLAD); band(2, fas, (.275, .283), -.48, .52, g, GUN, 0, depth=.02)
    mplate(P, fas, .435, 1, q, W)
    band(0, tail, (.925, .985, .905, 1.000), 0, 1, g, lin('#16070a'), 0, (.19, .940, .998)); band(0, tail, (.950, .962, .955, .972), -.50, 1, BR, REDHI, 0, (.16, .965, .980)); [band(1, tail, (.918, .936), .60 + .13 * i, .70 + .13 * i, BR, RED, .003) for i in range(3)]
    Pline(1, [(U('su', .02), .97), (tail(1.03), .955), (tail(.86), .88), (tail(.60), .80), (tail(.585), .70), (tail(.585), 0)], mir=True); band(0, tail, (.21, .46, .21, .50), -.70, 1, mt, CLAD, .015); band(1, tail, (.25, .31), -.42, .48, g, GUN, .008); band(1, tail, (.475, .490, .505, .522), .76, .95, g, REDLO, .003)
    band(2, tail, (.655, .825), -.24, .26, g, PAINT, .03, depth=.012); mplate(P, tail, .74, -1, q, W); Sline(1, [(-1.76, .52), tuple(E(tail(.90)) + [.02, 0])])
def f_cross(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q
    # smooth body-coloured nose; two rising strokes each side, main beams hidden in upright air slots
    band(0, fas, (.690, .742, .772, .842), .52, 1, g, PIANO, 0, (.17, .835, .868)); band(0, fas, (.722, .734, .816, .832), .54, 1, LP, DRL, 0, (.14, .848, .862)); band(1, fas, (.700, .709, .772, .783), .62, .93, LP, DRL, 0)
    P(0, [(fas(.36), .80), (fas(.60), .74), (fas(.62), .90), (fas(.34), .945)], g, PIANO, .015, True, depth=.03, wall=CLAD); [P(1, [(fas(h), .805 - (h - .44) * .15), (fas(h + .038), .800 - (h - .44) * .15), (fas(h + .038), .895), (fas(h), .905)], LP, LAMP, .005, True, depth=.016) for h in (.44, .50)]
    band(0, fas, (.235, .350, .235, .300), -.56, .72, mt, BLACK, .02, depth=.05, wall=CLAD); [band(2, fas, (h, h + .007), -.52, .66, g, GUN, 0, depth=.022) for h in (.268, .300)]; band(0, fas, (.18, .222), -1, 1, mt, CLAD); mplate(P, fas, .435, 1, q, W)
    band(0, tail, (.995, 1.035, .932, 1.045), 0, 1, g, lin('#16070a'), 0, (.22, .985, 1.040)); band(0, tail, (1.010, 1.022, 1.012, 1.028), -.50, 1, BR, REDHI, 0, (.19, 1.016, 1.030)); P(1, [(tail(.962), .60), (tail(.972), .60), (tail(.958), 1.0), (tail(.944), 1.0)], BR, REDHI, 0, True); [band(2, tail, (.985 - .010 * i, 1.000 - .010 * i, .975 - .010 * i, .992 - .010 * i), .56 + .12 * i, .66 + .12 * i, BR, RED, .002) for i in range(3)]
    Pline(1, [(U('rg', -.02), .93), (U('dk', -.04), .90), (tail(1.06), .90), (tail(.72), .80), (tail(.70), .70), (tail(.70), 0)], mir=True); band(0, tail, (.23, .47, .23, .53), -.64, 1, mt, CLAD, .015); band(1, tail, (.29, .39), -.46, .54, mt, BLACK, .015, depth=.04, wall=CLAD); [P(2, [(tail(.40), v - .006), (tail(.40), v + .006), (tail(.27), v + .006), (tail(.27), v - .006)], mt, CLAD, 0, True) for v in (.13, .33)]
    band(1, tail, (.485, .500, .515, .532), .72, .94, g, REDLO, .003); mplate(P, tail, .61, -1, q, W); Sline(1, [(-1.98, .54), tuple(E(tail(.93)) + [.02, 0])])
def f_boxy(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q
    # one dark panel with square lamps at its ends and three wide slats between
    band(0, fas, (.800, 1.000), -.93, .93, g, PIANO, .03, depth=.012, wall=CLAD); [band(1, fas, (h, h + .022), -.54, .54, g, GUN, .004, depth=.004) for h in (.835, .889, .943)]
    P(0, [(fas(.822), .64), (fas(.978), .64), (fas(.978), .905), (fas(.822), .905)], LP, DRL, .02, True, depth=.008); P(0, [(fas(.840), .665), (fas(.960), .665), (fas(.960), .880), (fas(.840), .880)], g, INK, .015, True, depth=.010); P(1, [(fas(.862), .70), (fas(.938), .70), (fas(.938), .845), (fas(.862), .845)], LP, LAMP, .012, True, depth=.006); P(2, [(fas(.896), .665), (fas(.904), .665), (fas(.904), .880), (fas(.896), .880)], g, INK, 0, True, depth=.004)
    band(0, fas, (.33, .640, .33, .640), -1, 1, mt, CLAD, 0, (.60, .30, .640)); band(1, fas, (.455, .530), -.55, .55, mt, BLACK, .015, depth=.04, wall=CLAD); band(1, fas, (.355, .425), -.36, .40, g, lin('#8f9397'), .015); P(1, [(fas(.50), .70), (fas(.555), .70), (fas(.555), .82), (fas(.50), .82)], LP, LAMP, .010, True, depth=.010); [P(1, [(fas(.445), v), (fas(.500), v), (fas(.500), v + .07), (fas(.445), v + .07)], g, lin('#b5231d'), .012, True) for v in (.42,)]
    mplate(P, fas, .585, 1, q, W)
    P(0, [(tail(1.075), .845), (tail(1.075), 1), (tail(.800), 1), (tail(.800), .845)], g, PIANO, 0, True); P(0, [(tail(1.058), .865), (tail(1.058), .985), (tail(.905), .985), (tail(.905), .865)], BR, REDHI, .012, True); P(1, [(tail(1.035), .888), (tail(1.035), .962), (tail(.928), .962), (tail(.928), .888)], g, REDLO, .008, True); P(1, [(tail(.888), .870), (tail(.888), .982), (tail(.852), .982), (tail(.852), .870)], BR, AMBER, .005, True); P(1, [(tail(.842), .870), (tail(.842), .982), (tail(.815), .982), (tail(.815), .870)], g, LENS, .005, True)
    S(0, [E(tail(1.075)) - [.004, 0], E(tail(1.075)) + [.05, 0], E(tail(.800)) + [.05, 0], E(tail(.800)) - [.004, 0]], g, REDLO); Pline(1, [(U('su', .02), .95), (tail(1.12), .94), (tail(1.09), .83), (tail(.70), .83), (tail(.70), 0)], mir=True)
    band(0, tail, (.34, .670), -1, 1, mt, CLAD, 0); S(0, [(-2.4, .670), (K.Ra - K.b.R - .05, .640), (K.Ra - K.b.R - .05, .28), (-2.4, .28)], mt, CLAD); band(1, tail, (.375, .440), -.36, .40, g, lin('#8f9397'), .015); band(1, tail, (.60, .625), .70, .90, g, REDLO, .003); P(1, [(tail(.99), .62), (tail(.99), .74), (tail(.955), .74), (tail(.955), .62)], mt, BLACK, .008, depth=.015); mplate(P, tail, .86, -1, q, W)
def f_pickup(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q
    # tall flat face: light bar along the top, stacked beams at its ends, a dark grille with two body-coloured blades
    band(0, fas, (1.060, 1.120, 1.045, 1.105), -.60, 1, g, PIANO, 0, (.16, 1.055, 1.105)); P(0, [(fas(.735), .70), (fas(1.065), .70), (fas(1.052), 1), (fas(.755), 1)], g, PIANO, .012, True); S(0, [E(fas(.760)) + [.004, 0], E(fas(1.05)) + [.004, 0], E(fas(1.05)) - [.12, 0], E(fas(.80)) - [.08, 0]], g, PIANO)
    band(0, fas, (1.092, 1.106, 1.080, 1.094), -.60, 1, LP, DRL, 0, (.14, 1.080, 1.094)); P(0, [(fas(.770), .965), (fas(1.085), .965), (fas(1.085), .995), (fas(.775), .995)], LP, DRL, 0, True); [P(1, [(fas(h), .745), (fas(h + .040), .745), (fas(h + .040), .915), (fas(h), .915)], LP, LAMP, .008, True, depth=.010) for h in (.800, .890, .980)]
    band(0, fas, (.700, 1.045), -.66, .66, mt, INK, .025, depth=.035, wall=CLAD); [band(1, fas, (h, h + .055), -.655, .655, g, PAINT, .010, depth=.004) for h in (.800, .920)]; [band(2, fas, (h, h + .010), -.64, .64, g, GUN, 0, depth=.018) for h in (.735, .765, .890, 1.005)]
    band(0, fas, (.41, .545, .41, .565), -.62, 1, mt, CLAD, .012); S(0, [(2.60, .565), E(fas(.565)) - [.20, 0], (K.Fa + K.b.R, .555), (K.Fa + K.b.R, .30), (2.6, .3)], mt, CLAD); band(1, fas, (.450, .520), -.44, .48, mt, BLACK, .015, depth=.03, wall=CLAD); P(1, [(fas(.470), .68), (fas(.510), .68), (fas(.510), .80), (fas(.470), .80)], LP, LAMP, .008, True); P(1, [(fas(.44), .53), (fas(.50), .53), (fas(.50), .60), (fas(.44), .60)], g, lin('#8f9397'), .012, True)
    mplate(P, fas, .625, 1, q, W)
    P(0, [(tail(1.225), .855), (tail(1.225), 1), (tail(.800), 1), (tail(.800), .855)], g, lin('#1a0507'), 0, True); P(0, [(tail(1.205), .870), (tail(1.205), .985), (tail(1.175), .985), (tail(1.175), .902), (tail(.87), .902), (tail(.87), .870)], BR, REDHI, 0, True); P(1, [(tail(1.155), .918), (tail(1.155), .985), (tail(.97), .985), (tail(.97), .918)], BR, RED, .006, True); P(1, [(tail(.95), .918), (tail(.95), .985), (tail(.87), .985), (tail(.87), .918)], g, LENS, .006, True); S(0, [E(tail(1.225)) - [.01, 0], E(tail(1.225)) + [.075, 0], E(tail(.800)) + [.075, 0], E(tail(.800)) - [.01, 0]], g, REDLO)
    Pline(1, [(U('dk', 0), .84), (tail(.775), .84)], mir=True); Pline(1, [(tail(.775), -.84), (tail(.775), .84)]); band(1, tail, (1.115, 1.215), -.70, .70, g, PAINT, .02, depth=.010); band(1, tail, (1.150, 1.185), -.13, .13, mt, BLACK, .01, depth=.012); band(1, tail, (.83, .845), -.70, .70, g, REDLO, .003)
    P(0, [(U('rb', .006), -1), (U('rb', .006), 1), (U('re'), 1), (U('re'), -1)], mt, CLAD, 0); band(1, tail, (.545, .685), -.30, .30, g, GUN, .012); u = lambda h: K.uh(h, 'rd', 're', 1); mplate(P, u, .610, -1, q, W)
def f_van(K):
    S, P, Pline, Sline, band, fas, tail, U, E, g, mt, LP, BR, W, q = K.S, K.P, K.Pline, K.Sline, K.band, K.fas, K.tail, K.U, K.E, K.g, K.mt, K.LP, K.BR, K.W, K.q; tail = lambda h: K.uh(h, 'tb', 're', 1)
    # dark visor between two slim lamps, plain bumper that can take a knock
    band(0, fas, (.790, .905, .770, .985), -.46, 1, g, PIANO, .0, (.16, .860, 1.040)); band(0, fas, (.880, .892, .955, .972), .48, 1, LP, DRL, 0, (.13, .990, 1.012)); [band(1, fas, (.805 + .012 * i, .850 + .016 * i), .56 + .15 * i, .68 + .15 * i, LP, LAMP, .006) for i in range(2)]
    band(0, fas, (.24, .540, .24, .600), -.60, 1, mt, CLAD, .01, (.16, .30, .600)); S(0, [E(fas(.600)) + [.004, 0], (K.Fa + K.b.R, .55), (K.Fa + K.b.R, .10), (2.6, .10)], mt, CLAD); band(1, fas, (.300, .400), -.55, .62, mt, BLACK, .015, depth=.04, wall=CLAD); [band(2, fas, (h, h + .008), -.54, .60, g, GUN, 0, depth=.018) for h in (.325, .355)]; P(1, [(fas(.45), .72), (fas(.49), .72), (fas(.49), .86), (fas(.45), .86)], LP, LAMP, .008, True)
    mplate(P, fas, .485, 1, q, W)
    P(0, [(tail(1.56), .905), (tail(1.56), 1), (tail(.96), 1), (tail(.96), .905)], g, lin('#1a0507'), 0, True); P(0, [(tail(1.54), .925), (tail(1.54), .985), (tail(1.24), .985), (tail(1.24), .925)], BR, REDHI, .008, True); P(1, [(tail(1.22), .925), (tail(1.22), .985), (tail(1.12), .985), (tail(1.12), .925)], BR, AMBER, .008, True); P(1, [(tail(1.10), .925), (tail(1.10), .985), (tail(.98), .985), (tail(.98), .925)], g, LENS, .008, True); S(0, [E(tail(1.56)) - [.01, 0], E(tail(1.56)) + [.05, 0], E(tail(.96)) + [.05, 0], E(tail(.96)) - [.01, 0]], g, REDLO)
    Pline(1, [(U('tb', -.06), .885), (tail(.665), .885)], mir=True); Pline(1, [(tail(.665), -.885), (tail(.665), .885)]); Pline(1, [(U('tb', -.06), -.885), (U('tb', -.06), .885)]); Pline(1, [(U('tb', -.06), 0), (tail(.665), 0)], .010); P(0, [(U('rb', .006), -1), (U('rb', .006), 1), (U('re'), 1), (U('re'), -1)], mt, CLAD, 0); P(1, [(U('tb', -.105), -.14), (U('tb', -.105), .14), (U('tb', -.085), .14), (U('tb', -.085), -.14)], BR, RED, 0)
    P(1, [(tail(1.12), .035), (tail(1.12), .085), (tail(1.00), .085), (tail(1.00), .035)], mt, BLACK, .008); [P(1, [(tail(h), .865), (tail(h), .90), (tail(h - .07), .90), (tail(h - .07), .865)], mt, CLAD, 0, True) for h in (2.05, .84)]; v = .38; P(1, [(tail(.815), v - .165), (tail(.815), v + .165), (tail(.665 + .0), v + .165), (tail(.665), v - .165)], g, dim(PLATE, .9), 0); P(2, [(tail(.772), v - .13), (tail(.772), v + .13), (tail(.702), v + .13), (tail(.702), v - .13)], g, lin('#8d95ae'), 0)
MFACE = dict(sedan=f_sedan, suv=f_suv, hatch=f_hatch, cross=f_cross, boxy=f_boxy, pickup=f_pickup, van=f_van)
# ==================================================================== MODERN TRAFFIC: END
def main(sel):
    os.makedirs(OUT, exist_ok=True); jobs = dict(ev=ev, coupe=coupe, bus=bus, lrv=lrv, scooter=scooter, ebike=ebike, cyclist=cyclist)
    for n in sel or ['coupe', *MOD, 'driver', *AVS, 'lrv']:
        if n in AVS: av_write(n)
        elif n in MOD:
            for q, e in ((2, ''), (1, '_mid'), (0, '_lo')): m = modern(n, q); bake(m, .6, rays=24); write(m if q else one_part(m), f'{OUT}/{n}{e}.glb')
        elif n == 'driver': write(one_part(mdriver(), 'matte'), f'{OUT}/driver.glb')
        elif n in SPEC: m = auto(n); bake(m, .65, rays=24); write(m, f'{OUT}/{n}.glb'); write(one_part(auto(n, 0)), f'{OUT}/{n}_lo.glb')
        else: m = jobs[n](); bake(m, .7 if n in ('ev', 'coupe') else .55, rays=40 if n in ('ev', 'coupe') else 20, reach=.55 if n in ('ev', 'coupe', 'bus', 'lrv') else .25); write(m, f'{OUT}/{n}.glb', **(dict(fine=('wheels', 'gloss')) if n == 'coupe' else {}))      # the player's paint is looked at closely: full normals
if __name__ == '__main__': main(sys.argv[1:])
