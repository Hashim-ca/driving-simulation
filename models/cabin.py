"""The inside of the player's car as the driver sees it -> cars/cabin.glb (src/cabin.js loads and shades it).
Usage: python3 cabin.py [--fast] [--nobake]     --fast bakes a rough light map for a quick look, --nobake none, --charm hangs a fog bank under the top of the windscreen

Space: the car model's own, metres: x to the right, y up from the road, z backwards. The driver sits on the left and looks to -z.
Everything is made of patches: a grid or a plate that knows its surface coordinates in metres, so that grain and weave keep their true size and
every patch can be laid flat in the light map. What a vertex is made of (leather, metal, a printed sign...) is a number in its colour's alpha.
The windows, pillars and roof follow cars/coupe.glb: its glass is measured here, so run this again after the body has changed.
The light map holds how much light each spot gets through the windows from the front (red), the left (green) and the right (blue), with bounces, traced by Cycles.
The arms are the CC0 MakeHuman mesh; hand.py shapes and poses them. The driver wears a T-shirt and on the left wrist a fitness band without a screen."""
import sys, os, json, struct, math
import numpy as np, bpy, cv2
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
from scipy.ndimage import gaussian_filter, gaussian_filter1d

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('CARS_OUT', os.path.join(HERE, 'cars')); FAST = '--fast' in sys.argv; NOBAKE = '--nobake' in sys.argv; CHARM = '--charm' in sys.argv
EYE = np.array([-.37, 1.07, .38])
# ---------------------------------------------------------------- materials: number, size of one tile of the detail picture in metres (along, across)
MATS = dict(leather=(0, .075), perf=(1, .040), suede=(2, .060), soft=(3, .050), piano=(4, 1), brushed=(5, .055), knurl=(6, .016), carpet=(7, .070), rubber=(8, .050), stitch=(9, 1), knit=(10, .036), skin=(11, .024),
            icon=(12, 1), glow=(13, 1), cloth=(14, .040), black=(15, 1), web=(16, .024), nail=(17, 1), chrome=(18, 1), vent=(19, 1), mirror=(20, 1), stitchd=(21, 1), mesh=(22, .012), thread=(23, 1), hem=(24, 1), lens=(25, 1), mirror2=(26, 1))
def lin(h, k=1.): c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return np.array([((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in c]) * k
CHAR, TAN, TAND = lin('#2b2a2a'), lin('#7a5539'), lin('#583e2b'); SOFT, INKY, DARK = lin('#2a2b2e'), lin('#0d0e10'), lin('#17181a')
ALU, BRONZE, GUN = lin('#b4b2ad'), lin('#7d7468'), lin('#55575b'); SUEDE, ROOF = lin('#434142'), lin('#8d8880'); RUBBER, CARPET = lin('#1c1d1f'), lin('#2a2a2d'); THREAD = lin('#b0926f')

def v3(*a): return np.array(a, float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return np.asarray(a) * (1 - t) + np.asarray(b) * t
def rotm(ax, deg): return np.array(Matrix.Rotation(math.radians(deg), 3, Vector(ax)))

# ---------------------------------------------------------------- patches
class Cab:
    def __init__(s): s.g = {}
    def add(s, grp, P, F, N, UV, L, col, mat, w=1.):
        """P points, F triangles, N normals, UV metres on the surface, L metres in the light map, w: how fine the light map is here"""
        P = np.asarray(P, float); n = len(P); m, t = MATS[mat]; col = np.broadcast_to(np.asarray(col, float), (n, 3)).copy()
        s.g.setdefault(grp, []).append(dict(P=P, F=np.asarray(F, int), N=np.asarray(N, float), UV=np.asarray(UV, float) / t, L=np.asarray(L, float) - np.min(L, 0), C=col, m=np.full(n, m), w=w))
        return s.g[grp][-1]
C = Cab()
def fnormals(P, F, n):
    a = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros((n, 3)); [np.add.at(N, F[:, k], a) for k in range(3)]; return N
def grid(grp, P, mat, col, out=None, cu=False, cv=False, w=1., uvs=None, N=None, flat=False):
    """A sheet P[i, j]. cu, cv: closed along i or j (first row = last row). out: a point the sheet looks away from, or a function P -> direction"""
    P = np.asarray(P, float); a, b = P.shape[:2]; I = np.arange(a * b).reshape(a, b); q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); F = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = P.reshape(-1, 3)
    ar = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); F = F[ar > 1e-10]
    if N is None:
        N = fnormals(V, F, len(V)).reshape(a, b, 3)
        if cu: N[0] = N[-1] = N[0] + N[-1]
        if cv: N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
        for i in (0, -1):                               # closed ends: one normal for the whole tip
            if np.ptp(P[i], 0).max() < 1e-7: N[i] = N[i].sum(0)
            if np.ptp(P[:, i], 0).max() < 1e-7: N[:, i] = N[:, i].sum(0)
        N = unit(N)
    if out is not None:
        o = out(P) if callable(out) else P - np.asarray(out, float)
        if (N * o).sum(-1).mean() < 0: N = -N; F = F[:, ::-1]
    du = np.linalg.norm(np.diff(P, axis=0), axis=2); dv = np.linalg.norm(np.diff(P, axis=1), axis=2); U = np.concatenate([[0], np.cumsum(du.mean(1))]); W = np.concatenate([[0], np.cumsum(np.percentile(dv, 80, axis=0))]); uv = np.stack(np.broadcast_arrays(U[:, None], W[None]), -1).reshape(-1, 2)
    d = uv if uvs is None else np.asarray(uvs, float).reshape(-1, 2)
    if uvs is None:                                     # surface coordinates follow each row's own length, measured from the middle, so that the grain does not stretch
        c = np.concatenate([np.zeros((a, 1)), np.cumsum(dv, 1)], 1); d = np.stack([np.broadcast_to(U[:, None], (a, b)), c - c[:, -1:] / 2], -1).reshape(-1, 2)
    if isinstance(col, np.ndarray) and col.ndim == 3: col = col.reshape(-1, 3)
    return C.add(grp, V, F, N.reshape(-1, 3), d, uv, col, mat, w)
def fil(P, r, n=4, closed=False):
    """Round the corners of a line (2D or 3D). r: one radius or one per point"""
    P = np.asarray(P, float); m = len(P); r = np.broadcast_to(r, m); o = []
    for i in range(m):
        if not closed and i in (0, m - 1) or r[i] < 1e-6: o.append(P[i][None]); continue
        a, b = P[i - 1] - P[i], P[(i + 1) % m] - P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; ang = math.acos(np.clip(a @ b, -1, 1))
        if ang > 3.13: o.append(P[i][None]); continue
        d = min(r[i] / math.tan(ang / 2), la * .49, lb * .49); R = d * math.tan(ang / 2); c = P[i] + unit(a + b) * R / math.sin(ang / 2); p0, p1 = P[i] + a * d - c, P[i] + b * d - c; th = math.pi - ang; t = np.linspace(0, 1, n + 1)[:, None]
        o.append(c + (np.sin((1 - t) * th) * p0 + np.sin(t * th) * p1) / math.sin(th))
    return np.concatenate(o)
def rrect(w, h, r, n=4): return fil([(w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2)], r, n, True)      # counter-clockwise
def circ(r, n=24, a0=0): a = a0 + np.arange(n) / n * 2 * np.pi; return np.stack([np.cos(a), np.sin(a)], 1) * r
def resamp(P, n, closed=False):
    P = np.asarray(P, float); Q = np.concatenate([P, P[:1]]) if closed else P; d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); t = np.linspace(0, d[-1], n + 1)[:-1] if closed else np.linspace(0, d[-1], n); return np.stack([np.interp(t, d, Q[:, k]) for k in range(Q.shape[1])], 1)
def inset(O, d):
    """Move a closed counter-clockwise outline inwards"""
    t = unit(np.roll(O, -1, 0) - O); n = np.stack([-t[:, 1], t[:, 0]], 1); m = unit(n + np.roll(n, 1, 0)); k = np.maximum((m * n).sum(1), .5); return O + m * (d / k)[:, None]
class Fr:
    """A place to build on: origin, right, up; z looks at the viewer"""
    def __init__(s, o, r=(1, 0, 0), u=(0, 1, 0)): s.o = np.asarray(o, float); s.r = unit(r); s.n = unit(np.cross(s.r, np.asarray(u, float))); s.u = np.cross(s.n, s.r)
    def __call__(s, x, y, z=0): return s.o + np.asarray(x, float)[..., None] * s.r + np.asarray(y, float)[..., None] * s.u + np.asarray(z, float)[..., None] * s.n
    def at(s, x, y, z=0, turn=0, tilt=0, yaw=0):
        r, u = s.r, s.u
        if turn: M = rotm(s.n, turn); r, u = M @ r, M @ u
        if tilt: M = rotm(r, tilt); u = M @ u
        if yaw: M = rotm(u, yaw); r = M @ r
        return Fr(s(x, y, z), r, u)
def face(eye, o, up=(0, 1, 0), k=1.):
    """A frame at o that looks towards a point, or part of the way (k)"""
    n = unit(mix((0, 0, 1.), unit(np.asarray(eye, float) - o), k)); r = unit(np.cross(up, n)); return Fr(o, r, np.cross(n, r))
def plate(grp, fr, O, th, bev, mat, col, seg=2, crown=0, w=1., base=0, uvrot=0, mids=1, hole=None, sidecol=None, topcol=None):
    """A flat or slightly domed piece with a rounded edge. O: outline, counter-clockwise. hole: an outline with as many points: a frame"""
    O = np.asarray(O, float); k = len(O); R = [(O, 0., -th + base), (O, 0., -bev)]; a = np.linspace(0, math.pi / 2, seg + 1)[1:]; ins = lambda d: O if d < 1e-9 else inset(O, d)
    R += [(ins(bev * (1 - math.cos(t))), bev * (1 - math.cos(t)), -bev + bev * math.sin(t)) for t in a]; lay = [-(th - base - bev), 0] + [bev * t for t in a]
    if hole is None:
        c = O.mean(0); last = R[-1][0]
        for m in range(1, mids + 1): f = 1 - m / (mids + 1); R.append((c + (last - c) * f, 1, crown * (1 - f * f)))
        R.append((np.repeat(c[None], k, 0), 1, crown))
    else:
        H = np.asarray(hole, float); hb = lambda d: inset(H, -d); R.append((hb(bev), 1, 0)); R += [(hb(bev * (1 - math.sin(t))), 1, -bev + bev * math.cos(t)) for t in a]; R.append((H, 1, -th + base))
    P = np.stack([fr(q[:, 0], q[:, 1], z) for q, _, z in R]); P = np.concatenate([P, P[:, :1]], 1)
    XY = np.stack([q for q, _, _ in R]); XY = np.concatenate([XY, XY[:, :1]], 1); L = XY.copy(); t = unit(O - O.mean(0)); t = np.concatenate([t, t[:1]]); L[0] += t * (th - base - bev + bev * .5); L[1] += t * bev * .5
    if hole is not None: c = O.mean(0); L[-1] = c + (L[-1] - c) * .85 + 0
    ca, sa = math.cos(uvrot), math.sin(uvrot); D = np.stack([L[..., 0] * ca - L[..., 1] * sa, L[..., 0] * sa + L[..., 1] * ca], -1); cc = np.asarray(col, float)
    if topcol is not None or sidecol is not None: cc = np.broadcast_to(cc, P.shape).copy(); cc[:2] = cc[:2] if sidecol is None else sidecol; cc[3:] = cc[3:] if topcol is None else topcol
    return _sheet(grp, P, L, D, mat, cc, w, fr.n)
def _sheet(grp, P, L, D, mat, col, w, up):
    a, b = P.shape[:2]; I = np.arange(a * b).reshape(a, b); q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); F = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = P.reshape(-1, 3); ar = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); F = F[ar > 1e-11]
    N = fnormals(V, F, len(V)).reshape(a, b, 3); N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    if np.ptp(P[-1], 0).max() < 1e-7: N[-1] = N[-1].sum(0)
    N = unit(N)
    if (N[2] * up).sum(-1).mean() < 0: N = -N; F = F[:, ::-1]
    if isinstance(col, np.ndarray) and col.ndim == 3: col = col.reshape(-1, 3)
    return C.add(grp, V, F, N.reshape(-1, 3), D.reshape(-1, 2), L.reshape(-1, 2), col, mat, w)
def bar(grp, fr, size, r, mat, col, seg=2, w=1., shape=None, uvrot=False, bend=None):
    """A block with round edges along fr.r: size (length, height, depth). shape: other cross-section. bend: function of (points, 0..1 along)"""
    lx, ly, lz = size; r = min(r, ly / 2 - 1e-5, lz / 2 - 1e-5, lx / 2 - 1e-5); S = rrect(ly, lz, r, seg) if shape is None else np.asarray(shape, float); a = np.linspace(0, math.pi / 2, seg + 1); X = [(-lx / 2 + r * (1 - math.sin(t)), r * (1 - math.cos(t))) for t in a[::-1]]; X = [(x, d) for x, d in X]
    X = sorted({(round(x, 6), round(d, 6)) for x, d in [(-lx / 2 + r * (1 - math.sin(t)), r * (1 - math.cos(t))) for t in a]}); mid = [(x, 0.) for x in np.linspace(-lx / 2 + r, lx / 2 - r, 8 if bend else 2)[1:-1]]; X = X + mid + [(-x, d) for x, d in X[::-1]]
    c = S.mean(0); rows = [np.repeat(c[None], len(S), 0)] + [inset(S, d) if d > 1e-9 else S for _, d in X] + [np.repeat(c[None], len(S), 0)]; xs = [X[0][0]] + [x for x, _ in X] + [X[-1][0]]
    P = np.stack([fr(np.full(len(S), x), q[:, 0], q[:, 1]) for x, q in zip(xs, rows)])
    if bend: P = np.stack([bend(p, x / lx + .5) for p, x in zip(P, xs)])
    P = np.concatenate([P, P[:, :1]], 1); mid_ = P.mean(1, keepdims=True); return grid(grp, P, mat, col, out=lambda Q: Q - mid_ + (np.linspace(-1, 1, len(P))[:, None, None] ** 9) * fr.r * .01, cv=True, w=w)
def frames(P, up):
    T = unit(np.gradient(P, axis=0)); S = unit(np.cross(np.broadcast_to(up, P.shape), T)); return T, S, np.cross(T, S)
def tube(grp, P, r, mat, col, k=12, up=(0, 1, 0), cap=True, w=1., sq=1.):
    P = np.asarray(P, float); r = np.broadcast_to(r, len(P)).astype(float); T, S, U = frames(P, up); a = np.linspace(0, 2 * np.pi, k + 1); Q = P[:, None] + (np.cos(a)[None, :, None] * S[:, None] + np.sin(a)[None, :, None] * U[:, None] * sq) * r[:, None, None]
    if cap:
        e = lambda i, s: [P[i] + (Q[i] - P[i]) * .72 + T[i] * s * r[i] * .30, np.repeat((P[i] + T[i] * s * r[i] * .36)[None], k + 1, 0)]; Q = np.concatenate([np.stack(e(0, -1)[::-1]), Q, np.stack(e(-1, 1))]); P = np.concatenate([P[:1] - T[:1] * r[0] * .2, P[:1], P, P[-1:], P[-1:] + T[-1:] * r[-1] * .2])
    return grid(grp, Q, mat, col, out=lambda q: q - P[:, None], cv=True, w=w)
def lathe(grp, fr, prof, mat, col, n=24, w=1.):
    """prof: (radius, height along the frame's axis), from the outside in"""
    a = np.linspace(0, 2 * np.pi, n + 1); prof = np.asarray(prof, float); P = np.stack([fr(r * np.cos(a), r * np.sin(a), np.full(n + 1, z)) for r, z in prof]); cl = len(prof); g = np.gradient(prof, axis=0)
    p = grid(grp, P, mat, col, cv=True, w=w)
    d = np.stack([np.stack([-g[i][1] * np.cos(a) * -1, -g[i][1] * np.sin(a) * -1, np.full(n + 1, -g[i][0])], -1) for i in range(cl)]); want = d[..., 0:1] * fr.r + d[..., 1:2] * fr.u + d[..., 2:3] * fr.n
    if (p['N'].reshape(cl, n + 1, 3) * want).sum() < 0: p['N'] = -p['N']; p['F'] = p['F'][:, ::-1]
    if mat not in ('knurl', 'brushed'):
        rr = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof[::-1], axis=0), axis=1))])[::-1]; q = rr[:, None, None] * np.stack([np.cos(a), np.sin(a)], -1); p['L'] = q.reshape(-1, 2) - q.min((0, 1)); p['UV'] = q.reshape(-1, 2) / MATS[mat][1]      # flat like a plate: no seam
    return p
def ribbon(grp, P, N, wd, mat, col, lift=.0004, closed=False, w=1., pitch=.040, bulge=0):
    """A band laid on a surface: seams with their stitches, gaps, light strips"""
    P, N = np.asarray(P, float), unit(N)
    if closed: P, N = np.concatenate([P, P[:1]]), np.concatenate([N, N[:1]])
    T = unit(np.gradient(P, axis=0))
    if closed: T[0] = T[-1] = unit(T[0] + T[-1])
    B = unit(np.cross(N, T)); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); Q = np.stack([P + N * lift + B * wd * t + N * bulge * (1 - 4 * t * t) for t in (-.5, 0, .5)], 1); uv = np.stack([np.stack([d / pitch, np.full(len(d), t)], 1) for t in (0, .5, 1)], 1) * MATS[mat][1]
    return grid(grp, Q, mat, col, out=lambda q: N[:, None], w=w, uvs=uv)
def threads(grp, A, B, N, r, col, lift=.3):
    """Real stitches: a short rounded thread from each A to its B, lying on the surface with normal N"""
    A, B, N = map(lambda q: np.asarray(q, float), (A, B, N)); T = unit(B - A); S = unit(np.cross(N, T)); t = np.array([0, .25, .75, 1]); h = np.array([-.5, .95, .95, -.5]) * r; wd = np.array([.4, 1, 1, .4]) * r
    P = A[:, None] + (B - A)[:, None] * t[None, :, None] + N[:, None] * h[None, :, None]; Q = np.stack([P - S[:, None] * wd[None, :, None] - N[:, None] * r * .5, P + N[:, None] * r * .55, P + S[:, None] * wd[None, :, None] - N[:, None] * r * .5], 2); n = len(A)
    I = np.arange(12).reshape(4, 3); q = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); F = (np.arange(n)[:, None, None] * 12 + f[None]).reshape(-1, 3); nn = np.stack([-S * .85 + N * .5, N, S * .85 + N * .5], 1); nn = np.repeat(unit(nn)[:, None], 4, 1).reshape(-1, 3); V = Q.reshape(-1, 3)
    a = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); F = F if (a * nn[F[:, 0]]).sum() > 0 else F[:, ::-1]; l = np.zeros((len(V), 2)); l[:, 1] = np.tile(np.repeat(t, 3) * .004, n)
    k = max(1, int(math.sqrt(n))); l[:, 0] = np.repeat((np.arange(n) % k) * .004, 12) + np.tile(np.tile([0, .0015, .003], 4), n); l[:, 1] += np.repeat(np.arange(n) // k * .005, 12); return C.add(grp, V, F, nn, l, l, col, 'thread', .5)
ICONS = 'phone voice up down left right ok menu plus minus lane mode lamp wiper fan defrost rdefrost seat heat lock hazard park start cam mute cool ac recirc handl home map car auto beam track winup windn mirror key light airbag belt fuel gear_p gear_r gear_n gear_d vol esc hold usb wash horn mark s1 s2 dot'.split()
def icon(grp, fr, name, size, col=(.8, .8, .8), lift=.0004, h=None):
    """A printed or lit sign on a button. Its picture comes from the sheet that cabin.js draws: 8 x 8 places in the order of ICONS"""
    i = ICONS.index(name); u, v = i % 8 / 8, i // 8 / 8; e = .002; x = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * size / 2; uv = np.array([[u + e, v + .125 - e], [u + .125 - e, v + .125 - e], [u + .125 - e, v + e], [u + e, v + e]])
    return C.add(grp, fr(x[:, 0], x[:, 1], np.full(4, lift)), [[0, 1, 2], [0, 2, 3]], np.repeat(fr.n[None], 4, 0), uv, x, col, 'icon', .5)

# ---------------------------------------------------------------- the car's shell, measured on the finished model
def read_glb(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; K = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(T[a['componentType']]); k = K[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0) or t.itemsize * k; raw = np.frombuffer(B, 'u1', count=s * (a['count'] - 1) + t.itemsize * k, offset=o)
        return np.lib.stride_tricks.as_strided(raw, (a['count'], t.itemsize * k), (s, 1)).copy().view(t).reshape(a['count'], k)
    return {nd['name']: (acc(p['attributes']['POSITION']).astype(float), acc(p['indices']).reshape(-1, 3).astype(int)) for nd in j['nodes'] if 'mesh' in nd for p in j['meshes'][nd['mesh']]['primitives']}
class Shell:
    def __init__(s, f):
        o = read_glb(f); s.gloss = o['gloss']; V, F, k = [], [], 0
        for n in ('glass', 'gloss'): V.append(o[n][0]); F.append(o[n][1] + k); k += len(o[n][0]); s.ng = getattr(s, 'ng', len(o[n][1]))
        s.t = BVHTree.FromPolygons([tuple(p) for p in np.concatenate(V).tolist()], np.concatenate(F).tolist())
    def ray(s, o, d, far=4):
        """First piece of the skin that looks along the ray's way in from outside: point, normal, is it glass"""
        h = s.t.ray_cast(tuple(o), tuple(unit(d)), far); return None if h[0] is None else (np.array(h[0]), np.array(h[1]), h[2] < s.ng)
    def top(s, x, z): return s.ray((x, 2.5, z), (0, -1, 0))
    def out(s, x, y, z, sg): return s.ray((sg * 1.6, y, z), (-sg, 0, 0))
    def mask(s, f, A, B):
        m = np.zeros((len(B), len(A)), np.uint8)
        for j, b in enumerate(B):
            for i, a in enumerate(A): h = f(a, b); m[j, i] = h is not None and h[2] and abs(h[1][0]) < s.lim[1] and abs(h[1][0]) >= s.lim[0]
        return m
    def rim(s, f, A, B, n, sm, pick=None):
        """Edge of a window in a plan (a, b), as n evenly spaced points, counter-clockwise in (a, b)"""
        m = s.mask(f, A, B); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); s.last = m; big = cv2.resize(m * 255, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC); c, _ = cv2.findContours((big > 127).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(c, key=cv2.contourArea)[:, 0].astype(float) / 4 - .375
        q = np.stack([A[0] + c[:, 0] * (A[1] - A[0]), B[0] + c[:, 1] * (B[1] - B[0])], 1); q = resamp(q, 800, True); q = np.stack([gaussian_filter1d(q[:, k], sm, mode='wrap') for k in (0, 1)], 1); q = resamp(q, n, True); ar = (q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]).sum(); return q if ar > 0 else q[::-1]
S = Shell(os.path.join(OUT, 'coupe.glb'))
S.lim = (0, .66); WS = S.rim(lambda x, z: S.top(x, z), np.arange(-.80, .801, .008), np.arange(-1.02, .22, .008), 108, 6)            # windscreen (x, z)
S.lim = (.3, 9); SW = S.rim(lambda z, y: S.out(0, y, z, -1), np.arange(-.70, .76, .007), np.arange(.82, 1.27, .007), 72, 6)       # door window (z, y)
ws_front = lambda x: float(np.interp(abs(x), *(lambda q: (q[:, 0], q[:, 1]))(np.array(sorted([(abs(a), b) for a, b in WS if b < -.45 and a > 0])))))      # where the glass ends at the bottom
def ws_y(x, z):
    h = S.top(x, z); return h[0][1] if h else .84
def sm(P, s, wrap=False): return np.stack([gaussian_filter1d(P[..., k], s, axis=0, mode='wrap' if wrap else 'nearest') for k in range(P.shape[-1])], -1)
print('windscreen x %.3f z %.3f..%.3f, side window z %.3f..%.3f y %.3f..%.3f' % (WS[:, 0].max(), WS[:, 1].min(), WS[:, 1].max(), SW[:, 0].min(), SW[:, 0].max(), SW[:, 1].min(), SW[:, 1].max()), flush=True)

# ---------------------------------------------------------------- dashboard
X = np.unique(np.round(np.concatenate([np.linspace(-.735, -.60, 8), np.linspace(-.56, .56, 26), np.linspace(.60, .735, 8), *[np.array([c - h, c - h - .008, c - h - .016, c + h, c + h + .008, c + h + .016]) for c, h in ((-.370, .150), (-.004, .084))]]), 4))
ZC = {x: ws_front(min(abs(x), .66)) - .03 for x in X}; sweep = lambda x: .085 * ss(.50, .76, abs(x)) ** 1.3                       # the ends sweep back into the doors
niche = lambda x: -.078 * (1 - ss(.150, .166, abs(x + .370))) - .066 * (1 - ss(.084, .100, abs(x + .004))); wrap = lambda x: sweep(x) + niche(x)        # room for the two screens
def dash_top(x):
    """(z, y) from under the windscreen to the nose and into the band"""
    w, zc = wrap(x), ZC[x]; yg = lambda z: ws_y(np.clip(x, -.70, .70), z) - .016; h = .868 - .004 * (x / .7) ** 2; a = max(zc, -.93)
    p = [(a, min(.835, yg(a + .012))), (a + .10, min(.853, yg(a + .10))), (min(-.62 + w * .5, a + .24), min(h, yg(min(-.62, a + .24)))), (-.455 + w, h - .001), (-.400 + w, h - .010), (-.396 + w, h - .032), (-.428 + w, .803), (-.462 + w, .800)]
    return fil(p, [0, .05, .08, .10, .016, .013, .010, 0], 4)
q = np.stack([[(x, y, z) for z, y in dash_top(x)] for x in X]); C_DASH = q
grid('static', q, 'leather', CHAR, out=lambda P: P - v3(0, .70, -.60), w=.62)
N_ = unit(np.cross(np.gradient(q, axis=0), np.gradient(q, axis=1))); N_ *= np.sign((N_ * (q - v3(0, .70, -.60))).sum(-1, keepdims=True))
def dash_line(z0, x0, x1, n=60):
    """A line along the car on the dashboard's skin, z0 ahead of the nose"""
    P, N = [], []
    for x in np.linspace(x0, x1, n):
        i = np.interp(x, X, np.arange(len(X))); a = int(min(i, len(X) - 2)); t = i - a; r, rn = mix(q[a], q[a + 1], t), mix(N_[a], N_[a + 1], t); nose = r[:, 2].max(); k = int(np.argmax(r[:, 2])); d = nose + z0; j = np.interp(d, r[:k + 1, 2], np.arange(k + 1)); b = int(min(j, k - 1)); P.append(mix(r[b], r[b + 1], j - b)); N.append(mix(rn[b], rn[b + 1], j - b))
    return np.array(P), unit(np.array(N))
P, N = dash_line(-.034, -.72, .72, 90); ribbon('static', P, N, .013, 'stitch', CHAR, w=1.6)
# defroster: a long slot with ribs under the glass; light sensor; the speaker in the middle
def on_dash(x, z):          # a point of the dashboard's skin right under (x, z)
    i = np.interp(x, X, np.arange(len(X))); a = int(min(i, len(X) - 2)); row = mix(q[a], q[a + 1], i - a); k = int(np.argmax(row[:, 2])) + 1; return v3(x, np.interp(z, row[:k, 2], row[:k, 1]), z)
for x0, x1 in ((-.52, -.02), (.02, .52)):
    xs = np.linspace(x0, x1, 28); L_ = [np.array([on_dash(x, ws_front(x) + .078 + d) for x in xs]) for d in (-.010, 0, .010)]; N = unit(np.cross(L_[2] - L_[0], np.gradient(L_[1], axis=0))); N *= np.sign(N[:, 1:2]); ribbon('static', L_[1], N, .026, 'black', INKY, .0012); ribbon('static', L_[1], N, .019, 'vent', DARK, .0020, pitch=.012)
f = Fr((0, .873, -.555), (1, 0, 0), (0, .02, -1)); plate('static', f, circ(.052, 32), .010, .004, 'soft', SOFT, crown=.002); plate('static', f.at(0, 0, .0005), circ(.045, 32), .004, .001, 'mesh', GUN * .7, crown=.003); lathe('static', f, [(.0475, .0010), (.0468, .0028), (.0452, .0028), (.0446, .0010)], 'chrome', ALU, 32)
f = Fr((0, .853, -.80), (1, 0, 0), (0, .1, -1)); lathe('static', f, [(.012, -.004), (.0115, .002), (.008, .0055), (.004, .0068), (0, .007)], 'piano', INKY, 16)
# the band under the nose: brushed metal, a thread of light along its top edge
def band(x): w = wrap(x); return fil([(-.460 + w, .8005), (-.474 + w, .796), (-.476 + w, .744), (-.462 + w, .738), (-.4455 + w, .7362)], [0, .006, .006, .008, 0], 3)
b_ = np.stack([[(x, y, z) for z, y in band(x)] for x in X]); grid('static', b_, 'brushed', BRONZE * .62, out=lambda P: v3(0, 0, 1.) + 0 * P, w=.8)
P = np.stack([(x, .7985, -.4625 + wrap(x)) for x in X]); ribbon('static', P, np.tile(v3(0, -.75, .66), (len(X), 1)), .0035, 'glow', (1., .80, .55), .0008, w=.6)
# lower panel: a padded roll in tan leather that runs from door to door
def lower(x):
    w = sweep(x); k = .020 * ss(.13, .22, abs(x)); return fil([(-.445 + wrap(x), .7365), (-.402 + w, .7345), (-.383 + w, .722), (-.374 + w, .690), (-.384 + w - k * .5, .640), (-.420 + w - k, .575), (-.520 + w, .520), (-.72, .48), (-.86, .47)], [0, .007, .012, .03, .05, .05, .06, .05, 0], 3)
lo = np.stack([[(x, y, z) for z, y in lower(x)] for x in X]); cl = np.where((lo[..., 1] < .585)[..., None], CHAR, TAN); grid('static', lo, 'leather', cl, out=lambda P: P - v3(0, .62, -.75), w=.62)
def on(G, Gn, x, k):
    i = np.interp(x, X, np.arange(len(X))); a = int(min(i, len(X) - 2)); t = i - a; b = int(min(k, G.shape[1] - 2)); u = k - b; return mix(mix(G[a, b], G[a, b + 1], u), mix(G[a + 1, b], G[a + 1, b + 1], u), t), unit(mix(Gn[a, b], Gn[a, b + 1], u))
def sheet_n(G, c): n = unit(np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))); return n * np.sign((n * (G - c)).sum(-1, keepdims=True))
lon = sheet_n(lo, v3(0, .62, -.75))
def low_line(y, x0, x1, n):
    P, N = [], []
    for x in np.linspace(x0, x1, n): r = np.array([on(lo, lon, x, k)[0] for k in np.linspace(3, 30, 60)]); k = np.linspace(3, 30, 60)[int(np.argmin(np.abs(r[:, 1] - y)))]; k = np.interp(-y, -r[:, 1], np.linspace(3, 30, 60)); p, n_ = on(lo, lon, x, k); P.append(p); N.append(n_)
    return np.array(P), np.array(N)
P, N = low_line(.713, -.72, .72, 80); ribbon('static', P, N, .013, 'stitchd', TAN, w=1.5)
P, N = low_line(.588, -.72, .72, 60); ribbon('static', P, N, .005, 'black', INKY, .0006)
for y in (.700, .600): P, N = low_line(y, .165, .690, 24); ribbon('static', P, N, .0022, 'black', INKY, .0007)              # glove box
for x in (.165, .690): r = [on(lo, lon, x, k) for k in np.linspace(3, 30, 80)]; r = [a for a in r if .600 <= a[0][1] <= .700]; ribbon('static', [a[0] for a in r], [a[1] for a in r], .0022, 'black', INKY, .0007)
p, n = on(lo, lon, .43, 12); p = low_line(.690, .43, .44, 2)[0][0]; plate('static', Fr(p + v3(0, 0, .0), (1, 0, 0), (0, 1, 0)), rrect(.085, .016, .006), .012, .003, 'brushed', ALU * .8)

# vents: a metal frame, slats that can be told apart, darkness behind
def vent(x, wd, y=.7690, hh=.0225, yaw=0):
    f = Fr((x, y, -.4655 + wrap(x)), (1, 0, 0), (0, 1, 0)).at(0, 0, 0, yaw=yaw); O = rrect(wd, hh * 2, .010, 4); In = rrect(wd - .007, hh * 2 - .007, .0068, 4)
    plate('static', f.at(0, 0, .0135), O, .014, .0016, 'chrome', ALU * .72, 2, hole=In, w=1.5); plate('static', f.at(0, 0, -.0085), In, .001, .0002, 'black', INKY * .5, 1)['keep'] = True
    for i in range(4): bar('static', f.at(0, (i - 1.5) * .0098, .0040, tilt=-14), (wd - .008, .0024, .0155), .0010, 'soft', DARK * 1.5, 1, w=1.4)
    for i in range(int(wd / .015)): bar('static', f.at(-wd / 2 + .0115 + i * .015, 0, -.0045), (.0016, hh * 2 - .008, .008), .0006, 'soft', DARK, 1, w=.6)
    bar('static', f.at(0, .0049, .0118, tilt=-14), (.017, .0066, .0066), .0022, 'knurl', ALU * .8, 2, w=1.5)
for x, wd in ((-.640, .105), (.640, .105), (-.0615, .112), (.0615, .112)): vent(x, wd, yaw=math.copysign(18 if abs(x) > .5 else 0, -x) * (abs(x) > .5))
tube('static', [(x, .770, -.4585 + .030 * ss(0, .025, min(x - .175, .555 - x))) for x in np.concatenate([np.linspace(.175, .205, 5), np.linspace(.23, .50, 6), np.linspace(.525, .555, 5)])], .0085, 'brushed', ALU * .85, 12, sq=.75)                      # grab rail for the passenger

# ---------------------------------------------------------------- the driver's display and its hood
DC = v3(-.37, .8305, -.402); DF = face(EYE, DC, k=.80)
def hoodring(g, d):
    """Outline of the hood, g larger all round, d along the depth: lines run to the dashboard"""
    O = fil([(.166 + g, -.066 - g), (.158 + g, .067 + g), (-.158 - g, .067 + g), (-.166 - g, -.066 - g)], [.020 + g * .8, .034 + g * .8, .034 + g * .8, .020 + g * .8], 10, True).reshape(4, 11, 2); O = np.concatenate([q for i, m in enumerate((3, 14, 3, 8)) for q in (O[i], O[i][-1] + (O[(i + 1) % 4][0] - O[i][-1]) * (np.arange(1, m + 1) / (m + 1))[:, None])]); O[:, 1] += .006 * (1 - (O[:, 0] / .16) ** 2) * (O[:, 1] > 0) * ss(0, .05, O[:, 1]); return O
lip = lambda O: .036 * ss(-.07, .07, O[:, 1]) + .024                                                         # the hood reaches out further at the top
rows = []; cols = []
for g, k in ((.0005, .02), (.0010, .5), (.0022, .94), (.0045, 1.03), (.0085, 1.055), (.0125, 1.03), (.0150, .95), (.0165, .80), (.0170, .3), (.0150, -1.2), (.006, -4.0), (-.012, -7.5)):
    O = hoodring(g, 0); z = lip(O) * k if k > 0 else lip(O) * k * np.where(O[:, 1] > .0, 1, .55); p = DF(O[:, 0], O[:, 1], z); p[:, 1] = np.where(k < -1, np.maximum(p[:, 1], .80), p[:, 1]); rows.append(p); cols.append(np.tile(SOFT * .55 if len(rows) < 3 else CHAR, (72, 1)))
Hd = np.stack(rows); Hc = np.concatenate([Hd, Hd[:, :1]], 1); hc = np.stack(cols); hc = np.concatenate([hc, hc[:, :1]], 1)
grid('static', Hc[:4], 'soft', hc[:4] * .6, out=lambda P: DF.o + DF.n * .03 - P, cv=True, w=1.3); grid('static', Hc[3:], 'leather', CHAR, out=lambda P: P - (DF.o - DF.n * .06), cv=True, w=1.6)
nh = sheet_n(Hc[3:], DF.o - DF.n * .06)[5]; ok = Hc[8, :72, 1] > .800; st = int(np.flatnonzero(ok & ~np.roll(ok, 1))[0]); path = [(st + i) % 72 for i in range(72) if ok[(st + i) % 72]]
ribbon('static', mix(Hc[8, path], Hc[9, path], .10), nh[path], .012, 'stitch', CHAR, .0007, w=2)
plate('static', DF.at(0, 0, .0005), hoodring(.003, 0), .004, .0005, 'black', INKY * .4, 1, w=.7)['keep'] = True
SCR0 = (.290, .1185); plate('static', DF.at(0, .001, .0060), fil([(.153, -.0625), (.150, .0645), (-.150, .0645), (-.153, -.0625)], [.012, .020, .020, .012], 5, True), .005, .0012, 'lens', INKY * .35, 2, w=.8)
def screen(grp, f, w, h, r, n=5):
    O = np.concatenate([rrect(w, h, r, n), [[0, 0]]]); k = len(O) - 1; F = [(i, (i + 1) % k, k) for i in range(k)]; C.add(grp, f(O[:, 0], O[:, 1], 0 * O[:, 0]), F, np.tile(f.n, (k + 1, 1)), np.stack([O[:, 0] / w + .5, .5 - O[:, 1] / h], 1), O, (1, 1, 1), 'lens', .3)
screen('screen0', DF.at(0, .001, .0064), *SCR0, .010)
# screen in the middle, turned to the driver: a slab in a metal edge on a leather foot
MC = v3(-.004, .8505, -.4150); MF = face(EYE, MC, k=.42); SCR1 = (.186, .1330); O = fil([(.103, -.077), (.103, .077), (-.103, .077), (-.103, -.077)], .015, 6, True)
plate('static', MF.at(0, 0, .0010), inset(O, -.0022), .0165, .0045, 'brushed', BRONZE * .8, 3, w=1.2); plate('static', MF.at(0, 0, .0032), O, .004, .0014, 'lens', INKY * .35, 2, w=1); screen('screen1', MF.at(0, .001, .0036), *SCR1, .007)
bar('static', MF.at(0, -.040, -.030), (.17, .075, .045), .012, 'leather', CHAR, 2); 

# ---------------------------------------------------------------- steering wheel, built round its hub: the game turns it about the frame's axis
HUB = v3(-.37, .790, -.125); TILT = 24; WF = Fr((0, 0, 0), (1, 0, 0), (0, math.cos(math.radians(TILT)), -math.sin(math.radians(TILT)))); RIM = .1690
def rim_r(t): s_ = np.sin(t); return RIM - .0135 * ss(.72, 1.0, -s_)
def rim_c(t): return np.stack([np.cos(t) * rim_r(t), np.sin(t) * rim_r(t)], -1)
deg = np.radians
def rim_sec(t, k=18):
    """Points of the rim's cross-section at angle t: leather over foam, thicker where the thumbs lie, flatter on the back"""
    t = np.asarray(t, float); g = sum(np.exp(-((np.angle(np.exp(1j * (t - deg(a))))) / deg(11)) ** 2) for a in (33, 147)); g2 = sum(np.exp(-((np.angle(np.exp(1j * (t - deg(a))))) / deg(16)) ** 2) for a in (0, 180)); a = np.linspace(0, 2 * np.pi, k + 1); ca, sa = np.cos(a), np.sin(a); e = lambda c: np.sign(c) * np.abs(c) ** .86
    ar = .0146 + .0034 * g[..., None] * (ca < .3) - .0008 * g2[..., None]; an = .0172 + .0016 * g[..., None] * (sa > 0) - .0010 * (sa < 0); return e(ca) * ar, e(sa) * an
def rim_pt(t, k=18, only=None):
    c = rim_c(t); er = np.stack([np.cos(t), np.sin(t)], -1); a, n = rim_sec(t, k); return WF(c[:, None, 0] + er[:, None, 0] * a, c[:, None, 1] + er[:, None, 1] * a, n)
def rim_part(t0, t1, n, mat, col, w=1.6):
    t = deg(np.linspace(t0, t1, n)); P = rim_pt(t); cen = WF(*rim_c(t).T)[:, None]; return grid('wheel', P, mat, col, out=lambda q: q - cen, cv=True, w=w)
for t0, t1, n, mat, col in ((-32, 50, 16, 'perf', CHAR * .92), (50, 86.6, 8, 'leather', CHAR * .92), (86.6, 93.4, 3, 'leather', TAN), (93.4, 130, 8, 'leather', CHAR * .92), (130, 212, 16, 'perf', CHAR * .92), (212, 328, 22, 'leather', CHAR * .92)): rim_part(t0, t1, n, mat, col)
for t0 in (-32, 50, 130, 212):
    P = rim_pt(deg(np.array([t0 - .3, t0, t0 + .3])), 28)[1][:-1]; cen = WF(*rim_c(deg(t0))); ribbon('wheel', P, P - cen, .0016, 'black', INKY, .0002, True, w=.7)
# the seam on the inner side: a dark joint with crossed threads
def inner(t, d=0.): t = np.asarray(t, float); c = rim_c(t) - np.stack([np.cos(t), np.sin(t)], -1) * .0148; er = np.stack([np.cos(t), np.sin(t)], -1); return WF(c[..., 0], c[..., 1], .0036 + d), -(er[..., :1] * WF.r + er[..., 1:] * WF.u) * .96 + WF.n * .28
for t0, t1 in ((23, 157), (203, 337)):
    t = deg(np.linspace(t0, t1, int((t1 - t0) / 4) + 2)); P, N = inner(t); ribbon('wheel', P, N, .0044, 'black', CHAR * .35, .0003, w=.8); m = int((t1 - t0) / 2.05); t = deg(np.linspace(t0 + 1, t1 - 1, m)); h = deg(.62)
    a, na = inner(t - h, -.0030); b, _ = inner(t + h, .0030); c, _ = inner(t - h, .0030); d, _ = inner(t + h, -.0030); threads('wheel', a, b, unit(na), .00062, THREAD); threads('wheel', c, d, unit(na), .00062, THREAD)
# hub: the bag's cover, domed, with its parting line and a small mark
HB = fil([(.046, -.031), (.066, .012), (.058, .046), (-.058, .046), (-.066, .012), (-.046, -.031)], [.020, .03, .018, .018, .03, .020], 6, True); HB = resamp(HB, 60, True); f = WF.at(0, 0, .0135)
plate('wheel', f, HB, .034, .0095, 'leather', CHAR, 4, crown=.0052, mids=3, w=1.5); plate('wheel', f.at(0, 0, -.018), inset(HB, -.0055), .016, .004, 'soft', SOFT * .8, 2, w=.8)
pc_ = inset(HB, .0128); ribbon('wheel', f(pc_[:, 0], pc_[:, 1], np.full(60, .0016)), np.tile(f.n, (60, 1)), .0015, 'black', INKY * .7, .0002, True); th_ = resamp(inset(HB, .0165), 84, True); tb_ = np.roll(th_, -1, 0); threads('wheel', f(*mix(th_, tb_, .14).T, .0024), f(*mix(th_, tb_, .86).T, .0024), np.tile(f.n, (84, 1)), .00055, THREAD)
plate('wheel', f.at(0, .002, .0062), fil([(.0165, 0), (0, .0105), (-.0165, 0), (0, -.0105)], .003, 3, True), .003, .0009, 'chrome', ALU * .8, 2, w=1.2); plate('wheel', f.at(0, .002, .0064), fil([(.0112, 0), (0, .0066), (-.0112, 0), (0, -.0066)], .0015, 2, True), .0004, .0002, 'piano', INKY, 1); bar('wheel', f.at(0, .002, .0068, turn=32), (.0150, .0016, .0012), .0004, 'chrome', ALU, 1)
# spokes: a metal frame round a dark pod with keys, on either side; two slim legs below
for s in (-1, 1):
    O = [(.047, -.0265), (.098, -.0215), (.1585, -.0195), (.1585, .0225), (.100, .0245), (.047, .0280)]; O = [(x * s, y) for x, y in O][::s]; O = resamp(fil(O, [.004, .03, .003, .003, .03, .004], 4, True), 44, True); g = WF.at(0, 0, .0065); arch_ = lambda f_: f_
    plate('wheel', g, O, .015, .0022, 'brushed', ALU * .66, 2, hole=inset(O, .0040), w=1.4); plate('wheel', g.at(0, 0, -.0022), inset(O, .0036), .010, .0010, 'soft', SOFT * .75, 1, w=1.2)
    bar('wheel', WF.at(.108 * s, -.0250, -.0010, turn=3 * s), (.100, .0034, .012), .0014, 'brushed', BRONZE, 1)
    keys = [(-.0215, .0092, .017, .0125, 'phone' if s < 0 else 'lane'), (.0215, .0092, .017, .0125, 'voice' if s < 0 else 'cam'), (-.0215, -.0088, .017, .0125, 'left' if s < 0 else 'minus'), (.0215, -.0088, .017, .0125, 'right' if s < 0 else 'plus')]
    for x, y, a, b, ic in keys: p = g.at(.1020 * s + x, y, .0004, tilt=0); plate('wheel', p, rrect(a, b, .0032, 3), .004, .0011, 'soft', SOFT * 1.15, 2, crown=.0006, w=1.3); icon('wheel', p, ic, .0088, lift=.0009)
    c = WF.at(.1020 * s, 0, .0052); a = np.linspace(-1.2, 1.2, 9); lathe('wheel', Fr(c.o - WF.r * .0062, WF.u, np.cross(WF.r, WF.u)), [(.0001, .0002), (.0080, .0002), (.0090, .0012), (.0090, .0112), (.0080, .0122), (.0001, .0122)], 'knurl', ALU * .62, 20, w=1.2); plate('wheel', g.at(.1020 * s, 0, -.0018), rrect(.0160, .0240, .003, 3), .0015, .0004, 'black', INKY, 1)
    bar('wheel', WF.at(.0745 * s, -.0815, -.0010, turn=-90 + 27 * s), (.124, .0150, .0125), .0042, 'brushed', ALU * .66, 2, w=1.2); bar('wheel', WF.at(.0745 * s, -.0815, .0054, turn=-90 + 27 * s), (.070, .0066, .002), .0009, 'black', INKY, 1)          # they part, so that the pedals and the feet show between them
    O = [(.060, .000), (.128, .010), (.1385, .040), (.130, .078), (.112, .083), (.088, .052), (.060, .034)]; O = [(x * s, y) for x, y in O][::s]; O = resamp(fil(O, [.004, .012, .02, .010, .008, .03, .004], 4, True), 40, True); p = WF.at(0, 0, -.0330, yaw=7 * s); plate('wheel', p, O, .0036, .0012, 'brushed', GUN, 2, crown=.0012, w=1.1); icon('wheel', p.at(.1165 * s, .0600, .0010), 'plus' if s > 0 else 'minus', .012, (.75, .75, .75))
bar('wheel', WF.at(0, .006, -.030), (.104, .064, .030), .014, 'soft', SOFT * .6, 2, w=.6)

# column shroud and its two stalks
AX = WF.n; CB = HUB - AX * .062; f = Fr(CB - AX * .085, AX, (1, 0, 0)); bar('static', f, (.200, .118, .092), .024, 'soft', SOFT, 3, w=1.0); bar('static', Fr(CB - AX * .001 , AX, (1, 0, 0)), (.012, .100, .078), .003, 'soft', SOFT * .6, 1); P = CB - AX * .088 + v3(.0605, 0, 0); 
for s in (-1, 1):
    o = CB - AX * .022 + v3(.052 * s, .006, 0); d = unit(v3(s, .10, .16)); L_ = .120 if s < 0 else .108; T_ = np.array([0, .10, .30, .55, .70]) * L_; tube('static', o + d * T_[:, None], [.0085, .0068, .0060, .0064, .0072], 'soft', SOFT * 1.1, 14, cap=False); e = o + d * L_ * .70; tube('static', e + d * np.array([0, .002, .010, .012])[:, None], [.0074, .0082, .0082, .0074], 'knurl', ALU * .55, 16, cap=False); tube('static', e + d * np.array([.012, .014, .026, .031])[:, None], [.0070, .0078, .0078, .0066], 'soft', SOFT * 1.1, 14)
    g = Fr(o + d * L_ * .44 + v3(0, .0045, .0050), d * s, np.cross((0, .55, .8), d * s)); icon('static', g, 'lamp' if s < 0 else 'wiper', .0100, lift=.0006)

# ---------------------------------------------------------------- centre console
Z = np.concatenate([np.linspace(-.52, -.10, 18), np.linspace(-.06, .62, 14)]); top = lambda z: np.interp(z, [-.52, -.43, -.36, -.27, -.15, .0, .62], [.700, .672, .628, .585, .568, .562, .562]); ty = gaussian_filter1d(top(np.linspace(-.6, .7, 400)), 9); top = lambda z, ty=ty: np.interp(z, np.linspace(-.6, .7, 400), ty)
def cons(z): y = top(z); return fil([(-.150, .20), (-.150, y - .10), (-.140, y - .022), (-.112, y + .006), (-.096, y + .004), (-.092, y - .006), (.092, y - .006), (.096, y + .004), (.112, y + .006), (.140, y - .022), (.150, y - .10), (.150, .20)], [0, .05, .03, .012, .002, .002, .002, .002, .012, .03, .05, 0], 4)
cg = np.stack([[(x, y, z) for x, y in cons(z)] for z in Z]); k = cg.shape[1]; cn = sheet_n(cg, v3(0, .35, 0)); c0, c1 = 21, k - 22
xs = cg[0, :, 0]; ia, ib = int(np.argmin(np.abs(xs + .0945))), int(np.argmin(np.abs(xs - .0945))); i_, j_ = min(ia, ib), max(ia, ib)
grid('static', cg[:, :i_ + 1], 'leather', TAN, out=lambda P: P - v3(0, .35, 0) * v3(0, 1, 0) - P * v3(0, 0, 1), w=.45); grid('static', cg[:, j_:], 'leather', TAN, out=lambda P: P - v3(0, .35, 0) * v3(0, 1, 0) - P * v3(0, 0, 1), w=.45); grid('static', cg[:, i_:j_ + 1], 'piano', INKY, out=lambda P: v3(0, 1, 0) + 0 * P, w=1.1)
for s in (-1, 1): P = np.stack([(s * .124, top(z) - .0015, z) for z in Z]); ribbon('static', P, np.tile(v3(s * .55, 1, 0), (len(Z), 1)), .012, 'stitchd', TAN, .0022, w=1.2); P = np.stack([(s * .0945, top(z) + .0012, z) for z in Z]); tube('static', P, .0021, 'chrome', ALU * .7, 6, cap=False, w=.6)
def ctop(z, x=0): t = v3(0, top(z - .004) - top(z + .004), -.008); return Fr((x, float(top(z)) - .0055, z), (1, 0, 0), t)
# climate row where the panel meets the console: two knurled drums and a row of keys on a dark plate
p = low_line(.672, -.002, .002, 3); f = Fr(p[0][1] + v3(0, .010, .003), (1, 0, 0), unit(np.cross(p[1][1], (1, 0, 0)))); f = Fr(f.o, (1, 0, 0), f.u if f.n[2] > 0 else -f.u); plate('static', f, resamp(rrect(.262, .036, .009, 5), 44, True), .012, .002, 'brushed', BRONZE * .8, 2, w=1.2); plate('static', f.at(0, 0, .0006), resamp(rrect(.252, .0275, .006, 5), 44, True), .003, .0008, 'piano', INKY, 1, w=1.2)
for s in (-1, 1):
    a = Fr(f(np.array(.103 * s - .0160), np.array(0.), np.array(.0040)), f.u, f.n); lathe('static', a, [(.0001, 0), (.0110, 0), (.0122, .0014), (.0122, .0306), (.0110, .0320), (.0001, .0320)], 'knurl', ALU * .8, 28, w=1.4)
for i, ic in enumerate(('defrost', 'seat', 'fan', 'auto', 'ac', 'recirc', 'hazard')): x = (i - 3) * .0235; q = f.at(x, 0, .0034); plate('static', q, rrect(.0205, .0205, .003, 3), .004, .0010, 'soft', SOFT * 1.1, 2, crown=.0004, w=1.3); icon('static', q, ic, .0118, (.9, .12, .06) if ic == 'hazard' else (.8, .8, .8), .0007)
# phone tray, selector, rotary control, keys, cups, arm rest
f = ctop(-.335); plate('static', f.at(0, 0, .0015), resamp(rrect(.150, .092, .014, 6), 48, True), .006, .0018, 'chrome', GUN, 2, hole=resamp(rrect(.143, .085, .011, 6), 48, True)); plate('static', f.at(0, 0, .0005), rrect(.144, .086, .011, 5), .002, .0004, 'rubber', RUBBER, 1); [bar('static', f.at(0, y, .0008), (.128, .0058, .0024), .0011, 'rubber', RUBBER * 1.2, 2, w=.5) for y in np.linspace(-.032, .032, 7)]
f = ctop(-.205, -.030); plate('static', f.at(0, 0, .0010), rrect(.052, .100, .014, 6), .005, .0015, 'brushed', BRONZE * .7, 2, hole=rrect(.044, .092, .010, 6)); plate('static', f.at(0, 0, .0004), rrect(.0445, .0925, .010, 5), .002, .0004, 'black', INKY, 1); bar('static', f.at(0, .004, .016, tilt=-12, turn=90), (.058, .030, .030), .010, 'leather', CHAR, 3, w=1.2, bend=lambda P, t: P * 1.0); plate('static', f.at(0, -.0015, .0312, tilt=-12), rrect(.021, .046, .007, 5), .004, .0014, 'chrome', ALU * .7, 2, w=1.2); plate('static', f.at(0, .004, .0318, tilt=-12), rrect(.016, .020, .004, 4), .002, .0006, 'piano', INKY, 1)
for i, ic in enumerate(('gear_p', 'gear_r', 'gear_n', 'gear_d')): icon('static', f.at(-.037, .030 - i * .020, .0004), ic, .0105, (1, .55, .25) if ic == 'gear_d' else (.75, .75, .75))
f = ctop(-.190, .042); lathe('static', f, [(.0270, 0), (.0268, .003), (.0250, .0045), (.0246, .0045), (.0240, .0050), (.0240, .0200), (.0228, .0216), (.0180, .0222), (.0174, .0216), (.0100, .0212), (0, .0211)], 'knurl', ALU * .75, 36, w=1.3); lathe('static', f, [(.0176, .0219), (.0100, .0216), (0, .0215)], 'piano', INKY, 24); icon('static', f.at(0, 0, .0217), 'mark', .016)
for i, ic in enumerate(('home', 'map', 'car', 'esc', 'hold', 'park')): q = ctop(-.120, (i - 2.5) * .0275); plate('static', q.at(0, 0, .0022), rrect(.0245, .0185, .003, 3), .004, .0010, 'soft', SOFT * 1.1, 2, crown=.0004, w=1.2); icon('static', q.at(0, 0, .0022), ic, .0115, lift=.0007)
for x in (-.045, .045):
    f = ctop(-.030, x); lathe('static', f, [(.0400, 0), (.0398, .0022), (.0375, .0030), (.0360, .0015), (.0355, -.004)], 'chrome', ALU * .7, 32); lathe('static', f, [(.0360, .0012), (.0345, -.0040), (.0345, -.0040)], 'black', INKY, 24); lathe('static', f, [(.0350, .0003), (.012, .0003), (0, .0003)], 'rubber', RUBBER * .6, 24)
bar('static', Fr((0, .592, .260), (0, 0, 1), (1, 0, 0)), (.460, .205, .055), .022, 'leather', TAN, 4, w=1.0); P = np.stack([(x, .6197, z) for x, z in resamp(rrect(.165, .42, .02, 5), 60, True) + [0, .26]]); ribbon('static', P, np.tile(v3(0, 1, 0), (60, 1)), .010, 'stitchd', TAN, .0004, True)

# ---------------------------------------------------------------- doors, both the same way round
belt = lambda z: float(np.interp(z, *(lambda q: (q[:, 0], q[:, 1]))(np.array(sorted([(a, b) for a, b in SW if b < .93]))))); DZ = np.concatenate([np.linspace(-.84, -.42, 10), np.linspace(-.38, .30, 18), np.linspace(.36, .74, 8)])
def door(z):
    y = max(.862, min(belt(z) + .002, .885)) if z > -.62 else .872; a = ss(-.34, -.20, z) * (1 - ss(.34, .46, z)); h = .056 * a; b = .012 * ss(-.45, -.25, z)
    return fil([(.772, y - .012), (.752, y), (.712, y + .001), (.690, y - .016), (.684, .806), (.697, .800), (.701, .745), (.688, .7385), (.672, .728), (.676, .668), (.664 - h * .55, .640 + .004 * a), (.655 - h - b, .626), (.655 - h - b, .596), (.668 - h * .4, .560), (.676, .500), (.668, .360), (.690, .250), (.70, .18)], [0, .012, .022, .020, .010, .005, .005, .006, .014, .03, .014 + .01 * (1 - a), .012, .016, .03, .05, .04, .03, 0], 3)
dg = np.stack([[(x, y, z) for x, y in door(z)] for z in DZ]); nd = dg.shape[1]; cx = lambda y0, y1: [k for k in range(nd) if y0 <= dg[len(DZ) // 2, k, 1] <= y1]
def seg_door(s, k0, k1, mat, col, w=.9): P = dg[:, k0:k1 + 1] * [s, 1, 1]; grid('static', P, mat, col, out=lambda q: v3(-s, .15, 0) + 0 * q, w=w)
kb = int(np.argmin(np.abs(dg[20, :, 1] - .8015))); kc = int(np.argmin(np.abs(dg[20, :, 1] - .7385) + (np.arange(nd) < kb) * 9)); kd = int(np.argmin(np.abs(dg[20, :, 1] - .560))); 
for s in (-1, 1):
    seg_door(s, 0, kb, 'leather', CHAR, .6); seg_door(s, kb, kc, 'brushed', BRONZE * .62, .5); ke = int(np.argmin(np.abs(dg[20, :, 1] - .690) + (np.arange(nd) < kc) * 9)); kf = int(np.argmin(np.abs(dg[20, :, 1] - .648) + (np.arange(nd) < kc) * 9)); seg_door(s, kc, ke, 'leather', TAN, .5); seg_door(s, ke, kf, 'perf', TAN, .5); seg_door(s, kf, kd, 'leather', TAN, .5); seg_door(s, kd, nd - 1, 'soft', SOFT * 1.2, .25)
    dn = sheet_n(dg, v3(1.2, .6, 0)) * -1; m = [s, 1, 1]
    for y, mat, col, wd in ((.846, 'stitch', CHAR, .012), (.717, 'stitchd', TAN, .012)):
        P, N = [], []
        for i in range(len(DZ)): yy = dg[i, :, 1]; k = (range(3, kb) if y > .8 else range(kc, kc + 9)); k = min(k, key=lambda k: abs(yy[k] - y)); P.append(dg[i, k]); N.append(dn[i, k])
        ribbon('static', sm(np.array(P), 1.) * m, np.array(N) * m, wd, mat, col, .0006, w=1.1)
    P = dg[:, kb] * m; ribbon('static', P + [-s * .0035, -.0030, 0], np.tile(v3(-s * .7, -.7, 0), (len(DZ), 1)), .0032, 'glow', (1., .80, .55), .0004, w=.5)
    # handle in the metal band, pull cup, window keys on the arm rest, speaker, pocket, sill
    f = Fr((s * .699, .7715, -.265), (0, 0, s), (0, 1, 0)); plate('static', f.at(0, 0, .0016), rrect(.150, .044, .014, 5), .006, .0016, 'chrome', ALU * .7, 2, hole=rrect(.141, .035, .0105, 5)); plate('static', f.at(0, 0, .0008), rrect(.142, .036, .010, 4), .002, .0004, 'black', INKY * .6, 1); bar('static', f.at(.006, .002, .0125), (.118, .0165, .0085), .0036, 'brushed', ALU * .9, 3, w=1.2)
    y_ = .6315; f = Fr((s * .622, y_, -.105), (1, 0, 0), (0, .05, -1)); plate('static', f, rrect(.062, .125, .010, 4), .006, .0014, 'piano', INKY, 1)
    for x, z, ic in ((-.014, .036, 'winup'), (.014, .036, 'winup'), (-.014, .004, 'winup'), (.014, .004, 'winup')) if s < 0 else ((0, .020, 'winup'),): q = f.at(x, z, .0045, tilt=-7); plate('static', q, rrect(.023, .026, .004, 3), .007, .0022, 'soft', SOFT * 1.1, 2, crown=.0006); icon('static', q, ic, .0115, lift=.0009)
    lathe('static', f.at(0, -.036, .0006), [(.0125, 0), (.0122, .0070), (.0110, .0084), (0, .0088)], 'knurl', ALU * .6, 20); icon('static', f.at(0, -.036, .0098), 'mirror' if s < 0 else 'lock', .010)
    f = Fr((s * .668, .420, -.42), (0, 0, s), (0, 1, 0)); plate('static', f, circ(.082, 32), .014, .005, 'soft', SOFT, 2, w=.6); plate('static', f.at(0, 0, .002), circ(.072, 32), .006, .002, 'mesh', GUN * .7, 1, crown=.006, w=.6)
    bar('static', Fr((s * .690, .262, .02), (0, 0, 1), (s * .3, 1, 0)), (.62, .030, .006), .002, 'brushed', ALU * .8, 1, w=.5)
    f = Fr((s * .716, .898, -.605), (.55 * s * s, 0, s * .84), (0, 1, .1)); f = face(v3(s * -.2, 1.05, .3), v3(s * .703, .896, -.598), k=.9); plate('static', f, circ(.0265, 24), .02, .003, 'soft', SOFT, 2); lathe('static', f, [(.0235, .0002), (.0230, .0022), (.0216, .0026), (.0210, .0012)], 'chrome', ALU * .8, 28); plate('static', f.at(0, 0, .0010), circ(.0210, 24), .001, .0003, 'mesh', GUN, 1, crown=.003)

# ---------------------------------------------------------------- roof lining, pillars and the soft edge round each window
def round2(P): from scipy.interpolate import CubicSpline; n = len(P); return CubicSpline(np.arange(n), P, axis=0)(np.linspace(0, n - 1, 2 * n - 1))
def edge(grp, R, f, inn, wd, col, keep, mat='suede', w=.5, e_=None):
    """A padded trim that runs along a window's rim R (points in a plan, f gives the skin there). wd: its width over the roof"""
    t = unit(np.roll(R, -1, 0) - np.roll(R, 1, 0)); o = np.stack([t[:, 1], -t[:, 0]], 1); rows = []; e_ = e_ or [(-.0045, .003), (-.0050, .0100), (-.0035, .0160), (.0010, .0215), (.0080, .0255), (.0180, .0275), (wd * .7, .0275), (wd * .95, .0268), (wd * 1.03, .0120)]; pr = []
    B0 = [f(*(r + q * .004)) for r, q in zip(R, o)]
    for i, (r, q) in enumerate(zip(R, o)):
        h = B0[i] or B0[i - 1]; p0, n0 = h[0], unit(h[1]); g = f(*(r + q * .022)); nn = unit(n0 + (unit(g[1]) if g is not None else n0)); a3 = inn(q); a3 = unit(a3 - nn * (a3 @ nn)); pr.append((p0, nn, a3))
    p0, nn, a3 = map(lambda k: sm(np.array([q[k] for q in pr]), 3.0, True), range(3)); nn, a3 = unit(nn), unit(a3); slim = 1 - .60 * (1 - ss(-.32, -.08, p0[:, 2]))[:, None] if mat == 'suede' and wd > .078 else 1.; sink = 1 - .50 * (1 - ss(-.375, -.30, p0[:, 2]))[:, None] if wd > .078 else 1.; P = np.stack([p0 + a3 * a * (slim if a > .02 else 1.) - nn * d * sink for a, d in e_], 1); idx = [i for i in range(len(R)) if keep(P[i, 0])]; brk = [k for k in range(len(idx)) if (idx[k] - idx[k - 1]) % len(R) != 1]; idx = idx if not brk else idx[brk[0]:] + idx[:brk[0]]; P = P[idx]
    if not brk: P = np.concatenate([P, P[:1]])
    cen = P.mean(1, keepdims=True) - nn[idx + ([] if brk else idx[:1])][:, None] * -.02
    if brk: P, cen = round2(P), round2(cen)          # its edge stands against the sky: half as long pieces, bent
    return grid(grp, P, mat, col, out=lambda q: q - cen, cu=not brk, w=w), P
sw_t = np.array(sorted([(a, b) for a, b in SW if b > .955 and a > -.427 and a < .64])); ws_l = np.array(sorted([(b, a) for a, b in WS if a < -.44 and b > -.80])); sw_top = lambda z: float(np.interp(z, sw_t[:, 0], sw_t[:, 1])); ws_x = lambda z: float(np.interp(z, ws_l[:, 0], ws_l[:, 1]))
def round_(a, r, d0, d1): a = np.clip(np.asarray(a, float) / r, 0, 1); return d0 + (d1 - d0) * np.sqrt(np.maximum(0, 1 - (1 - a) ** 2))
def across(z, A, B, da, db, mid):
    """Points on the shell from A to B in the plane of one z, at set distances from either end: point, normal, distance from A, from B"""
    c = v3(0, .80, z); T = np.linspace(0, 1, 60); L = []
    for t in T:
        d = unit(mix(A, B, t) - c); h = S.ray(c + d * 1.7, -d); L.append((h[0], unit(h[1])) if h is not None and np.linalg.norm(h[0] - mix(A, B, t)) < .06 else (mix(A, B, t), L[-1][1] if L else d))
    P, N = np.array([q[0] for q in L]), np.array([q[1] for q in L]); N = unit(sm(N, 4.)); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; W = l[-1]; x = np.r_[da, np.linspace(da[-1], W - db[-1], mid + 2)[1:-1], W - np.array(db)[::-1]] if W > da[-1] + db[-1] + .004 else np.r_[np.array(da) / da[-1] * W * .5, np.linspace(.5, .5, mid) * W, W - np.array(db)[::-1] / db[-1] * W * .5]
    I = np.interp(x, l, np.arange(60)); g = lambda Q: np.stack([np.interp(I, np.arange(60), Q[:, k]) for k in range(3)], 1); return g(P), unit(g(N)), x, W - x
# The windscreen pillar: one stiff panel in suede from the dashboard up to the roof lining, over which it laps with an edge of its own. Ahead of the door's glass it runs down into the door as the corner panel
Zp = np.r_[np.linspace(-.805, -.445, 14), -.4335, -.4255, np.linspace(-.405, .022, 17), .0265, .0285, .0292]; lap = lambda z: .0215 + .0085 * ss(-.17, -.065, z); PP, PN, PO, PA = [], [], [], []
for z in Zp:
    zc = min(z, .0292); x = ws_x(zc); A = S.top(x + .0045, zc)[0]; open_ = zc >= -.43; y1 = sw_top(max(zc, -.424)) - .003 if open_ else .858; h = S.out(0, y1, zc, -1); B = h[0] if h is not None else v3(-.752, y1, zc); B = B if B[0] > -.80 else v3(-.77, y1, zc)
    q, n, a, b = across(zc, A, B, (0, .0006, .0022, .0050, .0090, .0140), (0, .0010, .0030, .0070, .0120), 7); d = np.minimum(round_(a, .013, .003, lap(z)), round_(b, .011, .004, lap(z)) if open_ else 9.); PP.append(q); PN.append(n); PO.append(d); PA.append(a)
PP, PN, PO = np.array(PP), np.array(PN), np.array(PO); PN = unit(sm(PN, 1.2)); PO[-2] = np.minimum(PO[-2], .0270); PO[-1] = np.minimum(PO[-1], .0150); PO[-3:] = np.minimum(PO[-3:], np.array([round_(a, .020, .003, .0237) + k * .003 for a, k in zip(PA[-3:], (1, -.35, -.9))]) + 9 * (np.array(PA[-3:]) > .020)); # its end does not stand out over the glass like a horn
PIL = PP - PN * PO[..., None]; PIL[:-3] = sm(PIL[:-3], .7); PIL[-3:, :4] = PIL[-3:, 4:5]
for s in (-1, 1): grid('static', PIL * [-s, 1, 1], 'knit', SUEDE, out=lambda P: v3(-s, .1, .15) + 0 * P, w=.75)
# The roof lining: one woven sheet, stretched from the head of the windscreen to behind the driver and from door to door. It rolls in at the glass and at the doors; its front corners lie under the pillars' panels
def on_shell(a, z):
    """The skin where a ray leaves the car's long axis at the angle a from upright: point, normal"""
    for da in (0, .01, -.01, .02, -.02, .04, -.04):
        d = v3(math.sin(a + da), math.cos(a + da), 0); h = S.ray(v3(0, .80, z) + d * 1.7, -d)
        if h is not None: return h[0], unit(h[1])
    return None
def lining(z_corner=-.030, z_end=.64):
    angle = lambda p: math.atan2(p[0], p[1] - .80)
    head = np.array(sorted([(a, b) for a, b in WS if a >= 0 and b > z_corner - .03])); xk = abs(ws_x(z_corner))
    head = np.array([(0, np.interp(0, head[:, 0], head[:, 1]))] + [(a, b) for a, b in head if 0 < a and b > z_corner] + [(xk, z_corner)])
    head = head - unit(head - [0, -.45]) * .0045; head = resamp(head, 60)
    hu = np.linspace(0, 1, 60); ha = np.array([angle(S.top(x, z)[0]) if S.top(x, z) else 0 for x, z in head]); hz = head[:, 1]
    rim = lambda z: angle(S.out(0, sw_top(z) - .003, z, -1)[0] * [-1, 1, 1]); side_z = np.r_[np.full(8, z_corner), np.linspace(z_corner, z_end, 40)[1:]]
    side_a = np.r_[np.linspace(ha[-1], rim(z_corner), 8), [rim(z) for z in np.linspace(z_corner, z_end, 40)[1:]]]; side_a[8:] = gaussian_filter1d(side_a[8:], 1.5, mode='nearest')
    pts = [on_shell(a, z)[0] for a, z in zip(side_a, side_z)]; sv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; sv /= sv[-1]
    near_ = np.array([0, .0010, .0030, .0070, .0120, .0190]); v_ = np.r_[near_ / .60, np.linspace(.019 / .60, 1, 17)[1:]]; u_ = np.r_[1 - near_ / .62, np.linspace(1 - .019 / .62, 0, 25)[1:]]; u_ = np.r_[-u_, u_[::-1][1:]]
    P, N = [], []
    for v in v_:
        az, zz, row, rn = np.interp(v, sv, side_a), np.interp(v, sv, side_z), [], []
        for u in u_:
            w = abs(u); e = w ** 8; h0 = np.interp(w, hu, hz); a = np.sign(u) * np.interp(w, hu, ha) / ha[-1] * az; z = (1 - e) * (h0 + (z_end - h0) * v) + e * zz
            q = on_shell(a, z) or (row[-1], rn[-1]); row.append(q[0]); rn.append(q[1])
        row, rn = np.array(row), np.array(rn); P.append((row + row[::-1] * [-1, 1, 1]) / 2); N.append((rn + rn[::-1] * [-1, 1, 1]) / 2)
    P, N = np.array(P), np.array(N); N = unit(gaussian_filter(N, (1.5, 1.5, 0), mode='nearest')); P[6:, 6:-6] = gaussian_filter(P, (1., 1., 0), mode='nearest')[6:, 6:-6]
    run = lambda Q, ax: np.concatenate([np.zeros_like(Q.take([0], ax)[..., 0]), np.cumsum(np.linalg.norm(np.diff(Q, axis=ax), axis=-1), ax)], ax); dv, du = run(P, 0), run(P, 1); du = np.minimum(du, du[:, -1:] - du)
    d = np.minimum(round_(dv, .020, .003, .0237), round_(du, .013, .004, .0237)); return P - N * d[..., None]
LIN = lining(); grid('static', LIN[:, ::-1], 'knit', ROOF, out=lambda P: v3(0, .80, 0) * [0, 1, 0] - P * [1, 1, 0], w=.55)
# the seal the door's glass is pressed into: a rubber bead with a lip, all round the opening
q_ = [tuple(q) for q in resamp(SW, 150, True)]; SP, SN = [], []
for i, (z, y) in enumerate(q_):
    h = S.out(0, y, z, -1) if y > .97 else None; SP.append(h[0] if h is not None and -.80 < h[0][0] else v3(np.interp(y, [.89, .96, .975], [-.7720, -.7360, -.7260]) + (0 if z < 0 else .02), y, z))
SP = sm(np.array(SP), 2.2, True); t_ = unit(np.roll(SP, -1, 0) - np.roll(SP, 1, 0)); n_ = unit(np.stack([SP[:, 0], (SP[:, 1] - .80) * 1.2, 0 * SP[:, 0]], 1)); o_ = unit(np.cross(t_, n_)); o_ = o_ * np.sign((o_ * (SP - SP.mean(0))).sum(1, keepdims=True)); kp = list(range(len(SP))) + [0, 1]          # all the way round
# below the glass goes down into the door: between it and the leather lies the scraper, a dark lip of flocked rubber
low = sorted((i for i in range(len(SP)) if SP[i, 1] <= .932 and SP[i, 2] > -.405 and SP[i, 2] < .60), key=lambda i: SP[i, 2]); door_y = lambda z: max(.862, min(belt_low(z) + .002, .885)) if z > -.62 else .872
belt_low = lambda z: float(np.interp(z, *(lambda q: (q[:, 0], q[:, 1]))(np.array(sorted([(a, b) for a, b in SW if b < .93])))))
sill = []
for i in low:
    a = SP[i] - n_[i] * .0070 + v3(0, .0015, 0); b = v3(max(-.7480, a[0] + .010), door_y(SP[i, 2]) + .0008, SP[i, 2]); sill.append([mix(a, b, t) + v3(0, h, 0) for t, h in ((0, -.0050), (.02, .0010), (.16, .0040), (.34, .0030), (.42, .0002), (.70, .0010), (1, -.0030))])
sill = sm(np.array(sill), 1.2)
for s in (-1, 1): grid('static', sill * [-s, 1, 1], 'rubber', RUBBER * .8, out=lambda P: v3(0, 1, 0) + 0 * P, w=.9)
for s in (-1, 1):
    Q = (SP - n_ * .0120 + o_ * .0030)[kp] * [-s, 1, 1]; tube('static', Q, .0068, 'rubber', RUBBER * .55, 10, w=.8); Q = (SP - n_ * .0150 - o_ * .0045)[kp] * [-s, 1, 1]; tube('static', Q, .0028, 'rubber', RUBBER * .55, 6, w=.5)
# the glass of the door mirrors, over the plain one of the body (which keeps it for all other views). Slightly bulged; the game puts the picture of what lies behind in
for s in (-1, 1):
    c = v3(s * .9373, .9429, -.4205); O = resamp([(-.0512, .0092), (-.0534, -.0091), (-.0533, -.0159), (-.0508, -.0209), (-.0462, -.0237), (-.0394, -.0246), (.0347, -.0232), (.0418, -.0221), (.0471, -.0189), (.0505, -.0139), (.0521, -.0070), (.0533, .0062), (.0529, .0132), (.0504, .0183), (.0456, .0213), (.0387, .0226), (-.0332, .0246), (-.0404, .0239), (-.0458, .0210), (-.0494, .0161)], 40, True) * [s * 1.02, 1.03];          # the outline of the body's own glass, a hair larger
    R_ = np.array([(0, 0)] + [(k * a, k * b) for k in (.5, 1.) for a, b in O]); n = len(O); F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]; F += [f for i in range(n) for f in ((1 + i, 1 + n + i, 1 + n + (i + 1) % n), (1 + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n))]; F = np.array(F); F = F if s > 0 else F[:, ::-1]
    P = c + np.c_[R_, np.zeros(len(R_))]; N0 = unit(unit(EYE - c) + unit(v3(s * .145, .012, 1))); N = unit(N0 + np.c_[R_[:, 0] * .42, R_[:, 1] * .42, np.zeros(len(R_))]); C.add('static', P, F, N, R_, R_, (1, 1, 1), 'mirror2', .2)['keep'] = True
Zr = np.concatenate([np.arange(-.93, .30, .031), np.arange(.33, 1.4, .09)]); A = np.linspace(deg(4), deg(176), 47)
def skin(z, a):
    d = v3(math.cos(a), math.sin(a), 0); h = S.ray(v3(0, .86, z) + d * 1.6, -d); return h
H = [[skin(z, a) for a in A] for z in Zr]; ok = np.array([[h is not None for h in r] for r in H]); gl = np.array([[h is not None and h[2] for h in r] for r in H]); LP = np.array([[h[0] - unit(h[1]) * .021 if h else (0, 0, 0) for h in r] for r in H])
for i in range(len(Zr)):             # rays that found nothing take the place of their neighbour
    good = np.flatnonzero(ok[i]); 
    if len(good): LP[i] = LP[i][good[np.argmin(np.abs(np.arange(len(A))[:, None] - good[None]), 1)]]
    elif i: LP[i] = LP[i - 1] + [0, 0, Zr[i] - Zr[i - 1]]
def masked(grp, P, M, mat, col, out, w):
    p = grid(grp, P, mat, col, out=out, w=w); b = P.shape[1]; q = p['F'].min(1); i, j = q // b, q % b; p['F'] = p['F'][M[np.minimum(i, M.shape[0] - 1), np.minimum(j, M.shape[1] - 1)]]; return p
cellok = ok[:-1, :-1] & ok[1:, :-1] & ok[1:, 1:] & ok[:-1, 1:]; near_ = gl | np.roll(gl, 1, 1) | np.roll(gl, -1, 1); near_ = near_[:-1, :-1] & near_[1:, :-1] | near_[1:, 1:] & near_[:-1, 1:]; near_ = near_ | (Zr[:-1] < -.02)[:, None]; ng = gl[:-1, :-1].astype(int) + gl[1:, :-1] + gl[1:, 1:] + gl[:-1, 1:]
masked('static', LP, cellok & (ng < 1) & ~near_ & (Zr[:-1] > .56)[:, None], 'knit', ROOF, lambda P: v3(0, .86, 0) * [0, 1, 0] - P * [1, 1, 0], .3)
# what only throws shade: the roof and pillars once more, coarse, with the rear end, for the sun's own shadow picture
Q_ = (LP + (LP - v3(0, .8, 0)) * [.01, .01, 0])[:, ::2]; M_ = cellok & (ng < 3); masked('shade', Q_, M_[:, ::2] & M_[:, 1::2], 'black', INKY, lambda P: P - v3(0, .8, 0), .1)
for x in (-.37, .37): bar('shade', Fr((x, .74, .47), (0, 1, -.22), (1, 0, 0)), (.66, .46, .12), .05, 'black', INKY, 1); bar('shade', Fr((x, .42, .10), (1, 0, 0), (0, 0, 1)), (.50, .52, .10), .03, 'black', INKY, 1)          # the seats, and who sits in the left one
a_ = np.linspace(0, math.pi, 9); [lathe('shade', Fr((-.37, y, z), (1, 0, 0), (0, 0, -1)), [(r * math.sin(t), h_ * math.cos(t)) for t in a_], 'black', INKY, 12) for y, z, r, h_ in ((1.075, .515, .100, .125), (.76, .50, .200, .30))]
# visors, roof console, mirror
def roofpt(x, z, d): h = S.top(x, z); n = unit(h[1]); return Fr(h[0] - n * d, (1, 0, 0) if True else 0, np.cross(-n, (1, 0, 0)))
for x in (-.355, .355):
    f = roofpt(x, .192, .0440); f = Fr(f.o, (1, 0, 0), np.cross(f.n if f.n[1] < 0 else -f.n, (1, 0, 0))); O = resamp(rrect(.350, .135, .018, 6), 60, True); plate('static', f, O, .015, .006, 'knit', ROOF * .86, 3, crown=.0015); q = resamp(rrect(.332, .117, .012, 6), 72, True); ribbon('static', f(q[:, 0], q[:, 1], np.full(72, .0002)), np.tile(f.n, (72, 1)), .006, 'hem', ROOF * .8, .0004, True, w=.8); plate('static', f.at(0, 0, .0018), rrect(.150, .080, .008, 4), .003, .0008, 'soft', ROOF * .7, 1); [tube('static', [f.o + f.r * a * .176 + f.u * -.055 * 1, f.o + f.r * a * .194 + f.u * -.055], .0045, 'soft', SOFT, 8) for a in (-1, 1)]
f = roofpt(0, .215, .0400); f = Fr(f.o, (1, 0, 0), np.cross(f.n if f.n[1] < 0 else -f.n, (1, 0, 0))); plate('static', f, resamp(rrect(.150, .115, .020, 6), 48, True), .014, .005, 'soft', SUEDE * 1.35, 3); plate('static', f.at(0, 0, .0004), rrect(.120, .085, .012, 5), .002, .0006, 'piano', INKY, 1)
for x, y, ic in ((-.040, 0, 'light'), (.040, 0, 'light'), (0, .018, 'esc'), (0, -.018, 'usb')): plate('static', f.at(x, y, .0018), rrect(.030, .060, .006, 4) if ic == 'light' else rrect(.024, .022, .004, 3), .003, .0010, 'lens' if ic == 'light' else 'soft', SOFT if ic != 'light' else ROOF, 2, crown=.001); icon('static', f.at(x, y, .0018), ic, .012, lift=.0012)
MO = v3(0, 1.158, -.030); mn = unit(unit(EYE - MO) + unit(v3(0, 1.06, 1.5) - MO)); f = Fr(MO, np.cross((0, 1, 0), mn), np.cross(mn, np.cross((0, 1, 0), mn))); O = resamp(fil([(.112, -.026), (.120, .031), (-.120, .031), (-.112, -.026)], [.020, .022, .022, .020], 8, True), 64, True)
plate('static', f, O, .022, .0060, 'soft', SOFT, 3, w=1.); plate('static', f.at(0, 0, .0006), inset(O, .0035), .002, .0010, 'chrome', INKY, 2); C.add('static', *(lambda K: (f(K[:, 0], K[:, 1], np.full(len(K), .0010)), [(i, (i + 1) % (len(K) - 1), len(K) - 1) for i in range(len(K) - 1)], np.tile(f.n, (len(K), 1)), K, K))(np.concatenate([inset(O, .0055), [[0, 0]]])), (1, 1, 1), 'mirror', .2)
h = S.top(0, -.135); gn = unit(h[1]); f = Fr(h[0] - gn * .022, (1, 0, 0), np.cross(-gn, (1, 0, 0))); plate('static', f, fil([(.050, -.085), (.066, .050), (-.066, .050), (-.050, -.085)], .016, 6, True), .020, .006, 'soft', SOFT * .8, 3); ribbon('static', [f.o + f.r * x + f.u * .020 + f.n * .0003 for x in np.linspace(-.044, .044, 6)], np.tile(f.n, (6, 1)), .012, 'vent', DARK, pitch=.010); tube('static', [f.o + f.u * -.040, f.o * .45 + MO * .55 + v3(0, .012, -.012), MO - mn * .018], [.0085, .0070, .0095], 'soft', SOFT * .8, 12, up=(1, 0, 0))

# ---------------------------------------------------------------- what swings under the top of the windscreen: a fog bank cut from felt, out of which the head of a bridge tower looks. cabin.js moves it as a pendulum
HANG = v3(-.185, 0, -.205); HANG[1] = ws_y(-.185, -.205) - .010
def charm():
    """In its own frame: the pin is the origin, the cord goes straight down, the front looks at the driver"""
    g = 'hang'; f = face(EYE, HANG + v3(0, -.07, 0)); f = Fr(HANG, unit(np.cross((0, 1, 0), f.n * [1, 0, 1])), (0, 1, 0)); RED_, PALE, GREY = lin('#b5482c'), lin('#e9e8e4'), lin('#bfc4c8')
    cloud = lambda P, r: resamp(fil(P, r, 6, True), 72, True)
    lathe('static', Fr(HANG + v3(0, .0085, 0), (1, 0, 0), (0, 0, 1)), [(.0001, .0002), (.0085, .0002), (.0085, -.0020), (.0040, -.0030), (.0016, -.0085), (.0001, -.0088)], 'soft', SOFT, 16)                      # a clear little foot on the glass
    tube(g, [f(0, y, z) for y, z in ((0, 0), (-.010, .0003), (-.0225, 0))], .00065, 'cloth', lin('#3a3b3e'), 6, up=(1, 0, 0)); f = f.at(0, .0110); lathe(g, Fr(f(0, -.0285), f.r, f.n), [(.0001, .0026), (.0018, .0020), (.0026, 0), (.0018, -.0020), (.0001, -.0026)], 'chrome', ALU, 12)
    for s_ in (-1, 1): plate(g, f.at(s_ * .0068, -.058, 0), [(-.0021, -.022), (.0021, -.022), (.0016, .0205), (.0010, .0235), (-.0010, .0235), (-.0016, .0205)], .0030, .0005, 'soft', RED_, 1)                       # the tower: two legs, three beams, the upper ones lower
    for y, h in ((-.0390, .0036), (-.0480, .0030), (-.0590, .0030)): plate(g, f.at(0, y, -.0003), rrect(.0135, h, .0004, 1), .0024, .0004, 'soft', RED_ * .92, 1)
    for s_ in (-1, 1): t = np.linspace(0, 1, 9); tube(g, [f(s_ * (.0070 + .0300 * u), -.0355 - .0330 * (1 - (1 - u) ** 2) * .98, -.0014) for u in t], .00055, 'soft', RED_, 5, up=f.n)                                    # its cables run down into the fog
    plate(g, f.at(-.004, -.0735, -.0052), cloud([(-.0310, -.0100), (.0360, -.0100), (.0400, -.0040), (.0290, .0010), (.0240, .0070), (.0130, .0065), (.0060, .0105), (-.0070, .0100), (-.0130, .0050), (-.0260, .0060), (-.0350, .0000)], [.004, .004, .004, .005, .006, .005, .006, .006, .005, .006, .005]), .0030, .0011, 'suede', GREY, 2)
    plate(g, f.at(.002, -.0795, .0036), cloud([(-.0400, -.0085), (.0330, -.0085), (.0370, -.0035), (.0280, -.0005), (.0250, .0055), (.0120, .0060), (.0050, .0025), (-.0060, .0080), (-.0190, .0075), (-.0240, .0020), (-.0360, .0025), (-.0430, -.0030)], [.004, .004, .004, .005, .006, .005, .004, .007, .006, .005, .005, .004]), .0032, .0012, 'suede', PALE, 2)
if CHARM: charm()

# ---------------------------------------------------------------- floor, pedals, seats
Zf = np.array([.62, .30, .0, -.30, -.58, -.70, -.80, -.92, -1.02]); Yf = np.array([.185, .180, .172, .170, .176, .200, .262, .380, .470]); Xf = np.linspace(-.70, .70, 15); grid('static', np.stack([[(x, y, z) for x in Xf] for z, y in zip(Zf, Yf)]), 'carpet', CARPET, out=lambda P: v3(0, 1, .2) + 0 * P, w=.25)
for s in (-1, 1): f = Fr((s * .405, .181, -.36), (1, 0, 0), (0, 0, -1)); O = resamp(rrect(.440, .52, .05, 6), 60, True); plate('static', f, O, .010, .004, 'carpet', CARPET * 1.3, 2, w=.6); q = inset(O, .006); ribbon('static', f(q[:, 0], q[:, 1], np.full(60, .0008)), np.tile(f.n, (60, 1)), .012, 'hem', TAND, .0008, True, w=.4)
import leg as lg
def rigged(grp, m0, bone, wt=None):
    """Pieces that hang on bones of their own: 16 foot, 17 shin, 18 thigh, 19 gas, 20 brake"""
    for d in C.g[grp][m0:]: n = len(d['P']); d['bone'] = np.tile(np.asarray(bone, float), (n, 1)) if np.ndim(bone) == 1 else np.asarray(bone, float); d['wt'] = np.tile([1., 0, 0], (n, 1)) if wt is None else wt; d['bw'], d['tw'], d['up'], d['leg'] = np.zeros(n), np.zeros(n), np.zeros(n), True
C.g['arm1'] = []; C.g['arm0'] = []
for name, Q_ in lg.PEDAL.items():
    (x, y, z), (a, b), t = Q_['at'], Q_['size'], Q_['tilt']; g_ = 'static' if name == 'rest' else 'arm1'; m0_ = len(C.g[g_]); f = Fr((x, y, z), (1, 0, 0), (0, math.cos(deg(t)), -math.sin(deg(t)))); plate(g_, f, rrect(a, b, .008, 4), .006, .0016, 'brushed', ALU * .8, 2, w=.8); [plate(g_, f.at(u, v, .0016), circ(.0052, 6), .002, .0008, 'rubber', RUBBER, 1, mids=0, w=.3) for u in np.arange(-(a / 2 - .012), a / 2 - .009, .0165) for v in np.arange(-(b / 2 - .013), b / 2 - .009, .0185)]
    if Q_['pin']: tube(g_, [(x, y + .01, z - .012), (x, y + .12, z - .07), (x, y + .22, z - .10)], .007, 'soft', SOFT, 8, w=.4); rigged(g_, m0_, [19 if name == 'gas' else 20, 0, 0])
def driver_leg(s, grp):
    F0 = lg.foot(s); sg = 1 if s == 'R' else -1; put = lambda P: F0['heel'] + (P * [sg, 1, 1]) @ F0['M'].T
    for P, mat, col, w in lg.shoe():
        m0 = len(C.g[grp]); Q = put(P); cen = put(P.reshape(-1, 3).mean(0)[None])[0]; up = F0['M'] @ v3(0, 1, 0); cl = P.shape[0] == 5 and mat == 'knit' or P.shape[1] > 40
        if mat == 'web': d = grid(grp, Q, mat, col, out=lambda q: up + 0 * q, w=w)
        elif mat == 'leather': d = grid(grp, Q, mat, col, out=lambda q: q - (q[:, :1] + q[:, -1:]) / 2 + up * .002, w=w); d['UV'] *= 1.6
        else: c = Q.mean(1, keepdims=True); d = grid(grp, Q, mat, col, out=lambda q: q - c, cv=True, w=w)
        n = len(d['P']); h = P.reshape(-1, 3)[:, 1]; k = ss(.105, .17, h) if mat == 'knit' else np.zeros(n); rigged(grp, m0, np.tile([16., 17, 0], (n, 1)), np.stack([1 - k, k, 0 * k], 1))
    Q, W = lg.trousers(s, F0); m0 = len(C.g[grp]); c = Q.mean(1, keepdims=True); d = grid(grp, Q, 'cloth', lin('#2a3140'), out=lambda q: q - c, cv=True, w=.7); W = np.repeat(W, Q.shape[1]); n = len(W); rigged(grp, m0, np.tile([18., 17, 0], (n, 1)), np.stack([np.maximum(1 - W, 1 / 255), np.minimum(W, 254 / 255), 0 * W], 1))
driver_leg('L', 'arm0'); driver_leg('R', 'arm1')
def seat(x):
    y0, z0 = .335, .10; zz = np.linspace(-.30, .30, 12); xx = np.linspace(-1, 1, 23); P = np.stack([[(x + .262 * u, y0 + .125 - .016 * math.cos(u * 2.2 * math.pi) * (abs(u) < .62) + .060 * ss(.58, .82, abs(u)) - .16 * ss(.90, 1.0, abs(u)) - .055 * ss(.75, 1, -t) ** 2 - .035 * (t + 1) / 2, z0 + .27 * t) for u in xx] for t in np.concatenate([np.linspace(-1, 1, 12)])]); 
    grid('static', P, 'leather', np.where((np.abs(np.broadcast_to(xx, P.shape[:2])) < .56)[..., None], TAN, CHAR), out=lambda q: q - v3(x, .1, z0), w=.6)
    for u in (-.57, .57): k = int(np.argmin(np.abs(xx - u))); ribbon('static', P[:, k], np.tile(v3(-u * .5, 1, 0), (12, 1)), .010, 'stitch', CHAR, .003, w=.6)
    b = .33; Q = np.stack([[(x + (.235 + .02 * t) * u, .46 + .62 * t, b + .16 * t - .060 * ss(.55, .85, abs(u)) + .10 * ss(.92, 1, abs(u)) + .008 * math.cos(u * 2.2 * math.pi)) for u in xx] for t in np.linspace(0, 1, 10)]); grid('static', Q, 'leather', np.where((np.abs(np.broadcast_to(xx, Q.shape[:2])) < .56)[..., None], TAN, CHAR), out=lambda q: v3(0, 0, -1) + 0 * q, w=.35)
seat(.37); seat(-.37); belt_ = [(.585, 1.05, .36), (.50, .88, .30), (.36, .66, .22), (.24, .50, .16)]; ribbon('static', resamp(belt_, 12), np.tile(v3(-.2, .5, -.8), (12, 1)), .046, 'web', CHAR * 1.2, .004, pitch=.024, w=.4); [bar('static', Fr((s * .185, .545, .235), (0, 1, -.35), (1, 0, 0)), (.075, .020, .030), .006, 'soft', SOFT, 2, w=.5) for s in (-1, 1)]

# ---------------------------------------------------------------- windscreen and door glass as seen from inside: uv.x = distance from the rim, uv.y unused
def pane(R, f, inn, flip=1):
    rows = []; c = R.mean(0)
    for d in (0, .009, .025, .060): q = inset(R, d); rows.append((q, np.full(len(R), d)))
    last = rows[-1][0]
    for k in (.6, .25, 0): rows.append((c + (last - c) * k, np.full(len(R), .2)))
    P, D = [], []
    for q, d in rows: P.append([(lambda h: h[0] - unit(h[1]) * .0045 if h is not None else (np.nan,) * 3)(f(*p)) for p in q]); D.append(d)
    P = np.array(P); 
    for r in P: bad = np.isnan(r[:, 0]); r[bad] = r[~bad][0] if (~bad).any() else 0
    P[:2] = P[:2] * 0 + sm(P[:2].transpose(1, 0, 2), 1.5, True).transpose(1, 0, 2); P = np.concatenate([P, P[:, :1]], 1); D = np.array(D); D = np.concatenate([D, D[:, :1]], 1); al = np.concatenate([np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P[0], axis=0), axis=1))])[None]] * len(P)); return P, np.stack([D, al], -1)
P, D = pane(WS, S.top, 1); p = grid('glass', P, 'lens', (0, 0, 0), out=lambda q: v3(0, .9, .6) - q, uvs=D, cv=True, w=.1)
def door_glass(z, y):          # in its front corner a ray from the side meets the stem of the mirror: there the pane goes on as it would
    h = S.out(0, y, z, -1); return h if h is not None and h[0][0] > -.785 else (v3(-np.interp(y, [.89, .96, .975, 1.03], [.7720, .7360, .7260, .700]), y, z), unit(v3(-1, .45, 0)), True)
for s in (-1, 1): P, D = pane(SW, door_glass, 1); grid('glass', P * [-s, 1, 1], 'lens', (0, 0, 1), out=lambda q: v3(0, 1, 0) - q, uvs=D, cv=True, w=.1)

# ---------------------------------------------------------------- arms: posed and shaped in hand.py; a T-shirt's sleeves; a fitness band on the left wrist
import hand as hd
HD = hd.Hand(); WHEEL = hd.Wheel(HUB, WF.r, WF.u, WF.n, RIM); f = ctop(-.205, -.030); LEVER = hd.Lever(f.o, f.r, f.u, f.n); SHOULDER = v3(-.19, .835, .44); ARM = v3(.16, -.44, .88); GR = hd.grips(HD, WHEEL, LEVER, unit(ARM)); ARMS = {k: hd.Arm(HD, GR[k]['G'], GR[k]['T'], SHOULDER) for k in ('right', 'left')}
UVH, WIDE = hd.unwrap(HD, ARMS['right'].Re.T @ unit(EYE - (GR['right']['T'] * .5 + ARMS['right'].E * .5))); HANDPIC = None; SK_ = hd.Skin(HD)
FLIP = np.array([-1, 1, 1.]); MID = np.array([2 * HUB[0], 0, 0]); BAND = (.0395, .0125)         # the band's middle above the wrist, half its width
def hand(s):
    """s 'L' or 'R'. Points and normals of the arm as it holds the rim, in the car's frame, who moves with what, and the joints of its other poses"""
    global HANDPIC
    k = 'right' if s == 'R' else 'left'; g, A = GR[k], ARMS[k]; G, T = g['G'], g['T']; lv = GR['lever']
    def seen(P, N, W, X):
        a = (N * unit(EYE - P)).sum(1); k = ss(-.25, .35, a); d = X @ HD.arm; fg = W[:, 1:16].sum(1) > .5; back = -(N @ (G @ HD.n)); k = np.maximum(k, .62 * ss(-.2, .5, back) * (d < 0)); k = np.maximum(k, .85 * np.exp(-(a / .20) ** 2)); th = W[:, 1:4].sum(1) > .5; k = np.where(th, np.maximum(k, .85 * ss(-.5, -.2, a)), k); return np.clip(.06 + .94 * k * np.where(fg & ~th, .72, 1.) * np.where(fg, 1., np.interp(d, (-.03, .03, .16, .22), (.80, .55, .45, .12))), 0, 1)
    M, fine = hd.build(HD, UVH, WIDE, g['a'], A, 8000 if s == 'R' else 7300, seen)
    if HANDPIC is None: HANDPIC = hd.picture(HD, fine, WIDE)
    other = [hd.OPEN, GR['pullr' if s == 'R' else 'pulll']] + ([lv['a']] if s == 'R' else []); qs = [hd.joints(HD, g['a'], o, G, T) for o in other]; P, N, F = M['P'], M['N'], M['F']; piv = qs[0][1]; qs = [q for q, _ in qs]; mid = T + G @ (HD.J['finger3-1'] * .95 + HD.n * .022); top3 = np.argsort(-M['W'][:, 1:16], 1)[:, :3]; w3 = np.take_along_axis(M['W'][:, 1:16], top3, 1); w3 = w3 * (M['W'][:, 1:16].sum(1) / np.maximum(w3.sum(1), 1e-9))[:, None]; m = (lambda P: P * FLIP + MID) if s == 'L' else (lambda P: P); v = FLIP if s == 'L' else 1
    if s == 'L': P, N, F, qs = m(P), N * FLIP, F[:, ::-1], [q * [1, -1, -1, 1] for q in qs]
    x = dict(P=P, N=N, F=F, U=M['U'], R=M['R'], O=M['O'], W=M['W'], vi=M['vi'], bone=np.where(w3 > 1 / 510, top3 + 1, 0), wt=np.where(w3 > 1 / 510, w3, 0), palm=M['palm'], tw=M['twist'], up=M['up'], thin=M['thin'], wrist=m(T), elbow=m(A.E), shoulder=m(SHOULDER), upper=A.u1 * v, sg=-1 if s == 'L' else 1, piv=m(piv), poses=qs, mid=m(mid), fine=fine, A=A, m=m)
    if s == 'R': x['lever'] = dict(turn=hd.quat(lv['G'] @ G.T), at=lv['T'])
    return x
def worn(grp, h, R, mat, col, out=None, cv=True, w=1., uvs=None):
    """A sheet R[i, j] told where the body has it (hand.py's rest), laid on the arm as the skin is"""
    a, b = R.shape[:2]; q = R.reshape(-1, 3); bw, tw, up = hd.Arm.shares(HD, q); P = h['m'](h['A'].place(q, bw)).reshape(a, b, 3); cen = P.mean(1, keepdims=True); d = grid(grp, P, mat, col, out=out or (lambda Q: Q - cen), cv=cv, w=w, uvs=uvs); d['bw'], d['tw'], d['up'] = bw, tw, up; return d
def band(grp, h):
    """A flat woven strap, 25 mm wide, round the arm; on its back a low sensor lies under it, beside that a small plain clasp of metal, where the strap's end is laid back over itself"""
    X, F = h['fine']['X'], h['fine']['F']; tr = BVHTree.FromPolygons(X.tolist(), F.tolist()); d0, hw = BAND; n = 60; ax = HD.arm; cx = lambda d: ax * d + SK_.fe * np.interp(d, SK_.mid[0], SK_.mid[1][:, 0]) + SK_.fu * np.interp(d, SK_.mid[0], SK_.mid[1][:, 1])
    fi = np.linspace(0, 2 * np.pi, n + 1); D = np.array([-1, -.5, 0, .5, 1]) * hw + d0; ry = lambda t: SK_.fe * math.cos(t) + SK_.fu * math.sin(t); rad = np.array([[.06 - tr.ray_cast(tuple(cx(d) + ry(t) * .06), tuple(-ry(t)), .06)[3] for t in fi[:-1]] for d in D])
    rad = gaussian_filter1d(rad, 1.2, axis=1, mode='wrap'); rad = np.maximum(rad, gaussian_filter1d(rad, 5, axis=1, mode='wrap') * .985); rad = rad * .35 + rad.mean(0) * .65 + (np.linspace(rad[:2].mean() - rad[3:].mean(), rad[3:].mean() - rad[:2].mean(), 5) * .5)[:, None] * 1.; rad = np.c_[rad, rad[:, :1]]; R0 = float(rad.mean()); deg_ = np.degrees(fi)
    arc = lambda c: ((deg_ - c + 180) % 360 - 180) * np.pi / 180 * R0; pod = lambda c, l, e: ss(l + e, l - e, np.abs(arc(c)))[None]; PC, CC = 104., 46.; lift = .0044 * pod(PC, .0165, .0050)                    # the sensor is 33 mm long and 4.4 high; the clasp sits on the thumb's side of it, where the driver sees it
    lap = .0011 * ss(-.002, .0005, arc(CC)) * ss(.0245, .0235, arc(CC)); lap = np.where(np.abs(arc(CC)) < .06, lap, 0)[None]          # the end of the strap, folded back under the clasp and laid on itself
    at = lambda d, r: np.stack([cx(d) + ry(t) * q for t, q in zip(fi, r)]); on = lambda d: np.array([np.interp(d, D, rad[:, j]) for j in range(n + 1)]); prof = [(-hw + .0012, -.0010, 0), (-hw, .0002, 0), (-hw + .0001, .0011, .6), (-hw + .0008, .0016, 1), (0, .0017, 1), (hw - .0008, .0016, 1), (hw - .0001, .0011, .6), (hw, .0002, 0), (hw - .0012, -.0010, 0)]
    R = np.stack([at(d0 + x, on(d0 + x) + z + lift[0] + lap[0] * k) for x, z, k in prof]); u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R[4], axis=0), axis=1))]); yy = np.array([x + (z if i > 4 else -z) for i, (x, z, _) in enumerate(prof)]); uv = np.stack(np.broadcast_arrays(u[None], yy[:, None]), -1) * 1.7; worn(grp, h, R, 'web', lin('#1b1c1e'), w=1.5, uvs=uv)
    j = np.flatnonzero(pod(PC, .0165, .0050)[0] > .02); hs = hw - .0016; q = [at(d0 + x, on(d0 + x) + z)[j] for x, z in ((-hs - .0004, -.0006),)] + [at(d0 - hs, on(d0 - hs) + lift[0] + .0004)[j], at(d0 + hs, on(d0 + hs) + lift[0] + .0004)[j], at(d0 + hs + .0004, on(d0 + hs) - .0006)[j]]; worn(grp, h, np.stack(q), 'soft', lin('#101113'), cv=False, w=1.)
    # the clasp: a bar of brushed metal across the strap
    tt = np.radians(CC) + np.array([-.0034, -.0033, -.0026, 0, .0026, .0033, .0034]) / R0; hz = np.array([.0006, .0024, .0031, .0033, .0031, .0024, .0006]); dd_ = np.array([-1, -1, -.93, 0, .93, 1, 1]) * (hw + .0012); ez = np.array([-9, -.0010, 0, 0, 0, -.0010, -9]); rr = lambda t, d: float(np.interp(t % (2 * np.pi), fi, on(np.clip(d0 + d, D[0], D[-1])) + lift[0])); Q = np.array([[cx(d0 + d) + ry(t) * (rr(t, d) + (max(z + e, .0002) if e > -1 else .0002)) for t, z in zip(tt, hz)] for d, e in zip(dd_, ez)]); cq = cx(d0); worn(grp, h, Q, 'brushed', ALU * .62, cv=False, w=1.6, out=lambda P: P - h['m'](h['A'].place(cq[None], np.array([0.])))[0])
def sleeve(grp, h):
    """The short sleeve of a heavy cotton T-shirt: it lies on the arm above, hangs below, and its folds run up to the armpit"""
    A = h['A']; E, u, H_ = A.E, A.u1, hd.HEM; n = 27; a = np.linspace(0, 2 * np.pi, n); up = unit(v3(0, 1, 0) - u * u[1]); sd = np.cross(u, up); rows = []; X = h['fine']['X']; J = HD.J['elbow']; k = hd.UPLEN / np.linalg.norm(HD.J['shoulder'] - J); e = A.place(X, hd.Arm.shares(HD, X)[0]); al = (e - E) @ u; q = e[(al > H_ - .02) & (al < H_ + .025)] - E; c = np.array([(q @ up).max() + (q @ up).min(), (q @ sd).max() + (q @ sd).min()]) / 2; r0 = max(np.ptp(q @ up), np.ptp(q @ sd)) / 2
    for i, (t, o, s_) in enumerate(((.012, -.0016, 0), (0, -.0016, 0), (-.0010, 0, 0), (.004, .0008, 0), (.022, .0010, .2), (.045, .002, .7), (.075, .005, 1), (.110, .009, 1), (.150, .014, 1), (.190, .020, 1))):
        r = r0 + .0045 + o + .0085 * (1 - np.cos(a)) * (1 - .25 * t / .19); w_ = np.sin(a * 2 + 1.1 - t * 22) * .55 + np.sin(a * 5 + t * 41 + .6) * .30 + np.sin(a * 3 - t * 60 + 2.2) * .35; r = r + .0042 * s_ * w_ * (.45 + .55 * (1 - np.cos(a)) / 2) + .0012 * np.sin(a * 4 + .7); rows.append(E + u * (H_ + t + .004 * np.sin(a * 2 + 2)) [:, None] + up * (c[0] + r * np.cos(a) - .0075 * (1 - np.cos(a)) / 2 * 0)[:, None] + sd * (c[1] + r * np.sin(a))[:, None])
    Q = h['m'](np.stack(rows)); Q[:, -1] = Q[:, 0]; cen = Q.mean(1, keepdims=True); d = grid(grp, Q, 'knit', TEE, out=lambda q: q - cen, cv=True, w=.22); d['UV'] *= 2.; L_ = [d]; cn = cen[4]; ribbon(grp, Q[4][:-1], (Q[4] - cn)[:-1], .005, 'hem', TEE, .0006, True, w=.5); L_.append(C.g[grp][-1])
    for d in L_: m = len(d['P']); d['bw'], d['tw'], d['up'] = np.zeros(m), np.zeros(m), np.ones(m)
TEE = lin('#2c2d30')
for s, grp in (('L', 'arm0'), ('R', 'arm1')):
    h = hand(s); P = h['P']; c = SK_.tone(h['R'], h['O'], h['W'])
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    isle = connected_components(coo_matrix((np.ones(len(h['F']) * 2), (h['F'][:, [0, 1]].T.ravel(), h['F'][:, [1, 2]].T.ravel())), (len(P), len(P))), False)[1]         # each sheet of the picture is a piece
    for il in np.unique(isle[h['F'][:, 0]]):
        Fi = h['F'][isle[h['F'][:, 0]] == il]; ids = np.unique(Fi); r = np.zeros(len(P), int); r[ids] = np.arange(len(ids)); ar = lambda K, d3: np.linalg.norm(np.cross(K[Fi[:, 1]] - K[Fi[:, 0]], K[Fi[:, 2]] - K[Fi[:, 0]]), axis=1).sum() if d3 else np.abs((lambda a, b: a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])(K[Fi[:, 1]] - K[Fi[:, 0]], K[Fi[:, 2]] - K[Fi[:, 0]])).sum(); k_ = math.sqrt(ar(P, 1) / max(ar(h['U'], 0), 1e-12)); L_ = h['U'][ids] * k_; d = C.add(grp, P[ids], r[Fi], h['N'][ids], h['U'][ids] * hd.TILES * MATS['skin'][1], L_, c[ids], 'skin', 1.0 if WIDE / k_ > .6 else .4); d['bone'], d['wt'], d['bw'], d['tw'], d['up'] = (h[k][ids] for k in ('bone', 'wt', 'palm', 'tw', 'up')); d['thin'] = h['thin'][ids]; d['id'] = h['vi'][ids]; d['chart'] = 'h%s%d' % (s, il); d['Lraw'] = L_
    if s == 'L': band(grp, h)
    sleeve(grp, h)
    rd = lambda a, k=5: np.round(np.asarray(a, float), k).tolist(); C.arm = getattr(C, 'arm', []) + [dict(side=h['sg'], wrist=rd(h['wrist']), elbow=rd(h['elbow']), shoulder=rd(h['shoulder']), upper=rd(h['upper']), joints=rd(h['piv']), palm=rd(h['mid']), poses=[rd(q, 4) for q in h['poses']], **(dict(lever=dict(turn=rd(h['lever']['turn']), at=rd(h['lever']['at']))) if 'lever' in h else {}))]

# ---------------------------------------------------------------- what the driver can never see goes (the head moves a few centimetres, the wheel turns)
def turn(P, a, o=HUB): M = rotm(WF.n, a); return P @ M.T + o
def soup_(grps, ang=0): return [(turn(p['P'], ang) if g == 'wheel' else p['P'])[p['F']] for g in grps for p in C.g[g]]
def tree(T): V = T.reshape(-1, 3); return BVHTree.FromPolygons(V.tolist(), np.arange(len(V)).reshape(-1, 3).tolist())
def cull():
    heads = [EYE + v3(*o) for o in ((0, 0, 0), (.035, .02, -.05), (-.035, -.02, -.05), (0, .03, .03), (.05, -.015, .02), (-.05, .01, .02))]; bc = np.array([(1/3, 1/3, 1/3), (.9, .05, .05), (.05, .9, .05), (.05, .05, .9), (.48, .48, .04), (.48, .04, .48), (.04, .48, .48)]); fine = np.random.default_rng(1).dirichlet((1, 1, 1), 60)
    def vis(T, tr, only=None):
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); seen = np.zeros(len(T), bool)
        for e in heads:
            face_ = ((e - T[:, 0]) * n).sum(1) > 0; q = np.einsum('kj,tjd->tkd', bc, T); c = T[:, 0] - e; ahead = (T[..., 2].min(1) < e[2] + .02)
            big = np.linalg.norm(n, axis=1) > 3e-4
            for i in np.flatnonzero(face_ & ~seen & ahead):
                for p in (q[i] if not big[i] else np.concatenate([q[i], fine @ T[i]])):
                    d = p - e; l = float(np.linalg.norm(d)); h = tr.ray_cast(tuple(e), tuple(d / l), l - 2e-4)
                    if h[0] is None: seen[i] = True; break
        return seen
    sg = MATS['icon'][0]; mark = lambda g: np.concatenate([np.full(len(p['F']), int(p['m'][0]) != sg) for p in C.g[g]])         # a sign does not hide the key it is printed on
    st = np.concatenate(soup_(['static'])); keep = vis(st, tree(st[mark('static')])); k = 0; gone = []
    for p in C.g['static']:
        n = len(p['F']); m = keep[k:k + n].copy(); k += n; m |= bool(p.get('keep')); T_ = p['P'][p['F']]; nn = np.cross(T_[:, 1] - T_[:, 0], T_[:, 2] - T_[:, 0]); wide = (np.linalg.norm(nn, axis=1) > 8e-5) & (((EYE - T_[:, 0]) * nn).sum(1) > 0); ed = {}        # a large piece next to one that shows may show by a sliver that no test ray met
        for i in np.flatnonzero(m): f = p['F'][i]; [ed.__setitem__((min(f[a], f[a - 1]), max(f[a], f[a - 1])), 1) for a in (0, 1, 2)]
        for i in np.flatnonzero(wide & ~m): f = p['F'][i]; m[i] = any((min(f[a], f[a - 1]), max(f[a], f[a - 1])) in ed for a in (0, 1, 2))
        gone.append(p['P'][p['F'][~m]]); p['F'] = p['F'][m]
    wh = np.concatenate(soup_(['wheel'], 0)); kw = np.zeros(len(wh), bool)
    for a in (0, 35, -35, 80, -80, 125, -125, 180): t = np.concatenate(soup_(['wheel'], a)); kw |= vis(t, tree(t[mark('wheel')]))
    k = 0
    for p in C.g['wheel']: n = len(p['F']); m = kw[k:k + n]; k += n; gone.append(turn(p['P'], 0)[p['F'][~m]]); p['F'] = p['F'][m]
    for g in ('static', 'wheel'): C.g[g] = [p for p in C.g[g] if len(p['F'])]
    for g in C.g:
        for p in C.g[g]:
            ids = np.unique(p['F']); r = np.zeros(len(p['P']), int); r[ids] = np.arange(len(ids)); p['F'] = r[p['F']]
            for key in ('P', 'N', 'UV', 'L', 'C', 'm', 'bone', 'wt', 'thin', 'id', 'bw', 'tw', 'up', 'Lraw'):
                if key in p: p[key] = p[key][ids]
    return np.concatenate(gone)
def cull_arms():
    """Of the arms goes what looks away from the driver in every pose: along the rim, letting go, on the way to the selector and there"""
    qv = lambda q, v: v + 2 * np.cross(q[:3], np.cross(q[:3], v) + q[3] * v); I4 = np.array([0, 0, 0, 1.])
    for i, g in enumerate(('arm0', 'arm1')):
        A = C.arm[i]; w0 = np.array(A['wrist']); cases = []
        for a in np.radians((0, 32, -32, 62, -62, 84, -84)): cases.append((None, *hd.on_rim(A, dict(axis=WF.n, hub=HUB, rim=RIM), a)))
        cases.append((0, I4, w0, 0.))
        if i: t = np.array(A['lever']['turn']); cases += [(2, t, np.array(A['lever']['at']), 0.), (0, hd.unit(I4 + t), (w0 + np.array(A['lever']['at'])) / 2 + [0, .03, .04], 0.)]
        for p in C.g[g]:
            if p.get('leg'): T3 = p['P'][p['F']]; nn = unit(np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0])); p['F'] = p['F'][(nn * unit(EYE - T3.mean(1))).sum(1) > -.45]; continue
            keep = np.zeros(len(p['F']), bool); n = len(p['P'])
            for pose, q, w1, out in cases:
                P = p['P']; bent = None
                if pose is not None and 'bone' in p and p['wt'].max() > 0:
                    W = np.zeros((n, 16)); [np.add.at(W, (np.arange(n), p['bone'][:, c].astype(int)), p['wt'][:, c]) for c in range(3)]; Q, T, pv = np.zeros((15, 4)), np.zeros((15, 3)), np.array(A['joints'])
                    for j in range(15): r = np.array(A['poses'][pose][j]); q0, t0 = (Q[j - 1], T[j - 1]) if j % 3 else (I4, np.zeros(3)); Q[j] = hd.qmul(q0, r); T[j] = qv(q0, pv[j] - qv(r, pv[j])) + t0
                    bent, _ = hd.bend(P, None, W[:, 1:], Q, T)
                for off in ((0, 0, 0), (.03, .02, -.02), (-.03, -.02, .02)):
                    P1, _ = hd.follow(A, P, p['bw'], p['tw'], p['up'], q, w1, bent, out); T3 = P1[p['F']]; nn = unit(np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0])); keep |= (nn * unit(EYE + v3(*off) - T3.mean(1))).sum(1) > -.16
            p['F'] = p['F'][keep | (p['up'][p['F']].max(1) > .5)]
        C.g[g] = [p for p in C.g[g] if len(p['F'])]
print('before', {g: sum(len(p['F']) for p in L) for g, L in C.g.items()}, flush=True); cull_arms(); GONE = cull(); print('after', {g: sum(len(p['F']) for p in L) for g, L in C.g.items()}, flush=True)

# ---------------------------------------------------------------- light map: every patch gets a rectangle, larger where the driver looks closely
SIZE = 512 if FAST else 1024; LITG = ('static', 'wheel', 'arm0', 'arm1') + (('hang',) if CHARM else ())
def pack():
    ch = {}
    for g in LITG:
        for p in C.g[g]:
            P = turn(p['P'], 0) if g == 'wheel' else p['P']; c = p.get('chart', id(p)); L = p.get('Lraw', p['L']); d = float(np.linalg.norm(P - EYE, axis=1).min()); q = ch.setdefault(c, dict(p=[], a=L.min(0), b=L.max(0), d=0, g=g)); q['p'].append(p); q['a'] = np.minimum(q['a'], L.min(0)); q['b'] = np.maximum(q['b'], L.max(0)); q['d'] = max(q['d'], p['w'] / max(.45, d))
    ch = list(ch.values())
    def fit(k, put=False):
        B = []
        for q in ch: s = (q['b'] - q['a']) * q['d'] * k; s = np.where(s > .45 * SIZE, .45 * SIZE + (s - .45 * SIZE) * .25, s); s = np.clip(np.ceil(s), 2, SIZE - 8).astype(int); r = s[1] > s[0]; B.append((s[1], s[0], 1) if r else (s[0], s[1], 0))
        o = sorted(range(len(ch)), key=lambda i: (-B[i][1], -B[i][0])); G = 3; free = [[0, 0, SIZE, SIZE]]
        for i in o:             # guillotine cuts, best short side
            w, h = B[i][0] + G, B[i][1] + G; best = None
            for j, (x, y, a, b) in enumerate(free):
                if w <= a and h <= b: sc = min(a - w, b - h); best = (sc, j) if best is None or sc < best[0] else best
            if best is None: return False
            x, y, a, b = free.pop(best[1])
            if put: ch[i]['r'] = (x + 1, y + 1, B[i][0], B[i][1], B[i][2])
            if a - w > b - h: free += [[x + w, y, a - w, b], [x, y + h, w, b - h]]
            else: free += [[x + w, y, a - w, h], [x, y + h, a, b - h]]
            free = [f for f in free if f[2] > 4 and f[3] > 4]
        return True
    lo_, hi = 20., 3000.
    for _ in range(15): m = math.sqrt(lo_ * hi); lo_, hi = (m, hi) if fit(m) else (lo_, m)
    if '--charts' in sys.argv: print([(round(float(np.prod(q['b'] - q['a']) * q['d'] ** 2), 3), q['g'], list(MATS)[int(q['p'][0]['m'][0])], np.round(q['b'] - q['a'], 2).tolist(), np.round(q['p'][0]['P'].mean(0), 1).tolist()) for q in sorted(ch, key=lambda q: -np.prod(q['b'] - q['a']) * q['d'] ** 2)[:34]])
    fit(lo_, True); print('light map: %d charts, %.2f mm a texel at 0.6 m' % (len(ch), 1000 / (lo_ / .6)), flush=True)
    for q in ch:
        x, y, w, h, r = q['r']; q['r'] = (x, y, w, h)
        for p in q['p']: L = (p.get('Lraw', p['L']) - q['a']) / np.maximum(q['b'] - q['a'], 1e-9); L = L[:, ::-1] if r else L; p['LM'] = (np.array([x, y]) + .5 + L * np.array([w - 1, h - 1])) / SIZE
    return ch
CH = pack()
def bake(seed=0, part=None):
    sc = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = 20 if FAST else 48; cy.seed = seed; cy.max_bounces = 5; cy.diffuse_bounces = 5; cy.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; cy.sample_clamp_indirect = 3
    # the light outside: what comes from ahead is red, from the left green, from the right blue; together white. The road gives a third of the sky's light
    w, h = 128, 64; u = (np.arange(w) + .5) / w * 2 * np.pi - np.pi; v = (np.arange(h) + .5) / h * np.pi - np.pi / 2; dx, dy, dz = np.cos(v)[:, None] * np.sin(u), np.cos(v)[:, None] * np.cos(u), np.sin(v)[:, None] * np.ones(w)                 # Blender's axes: x right, y ahead, z up
    fr_, l_, r_ = np.maximum(dy, 0) ** 1.5 + .30, np.maximum(-dx, 0) ** 1.5 + .5 * np.maximum(-dy, 0) ** 1.5 + .15, np.maximum(dx, 0) ** 1.5 + .5 * np.maximum(-dy, 0) ** 1.5 + .15; k = mix(.30, 1., ss(-.06, .10, dz)) / (fr_ + l_ + r_); im = np.stack([fr_ * k, l_ * k, r_ * k, np.ones_like(k)], -1).astype('f4')
    W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; nt = W.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); I = bpy.data.images.new('env', w, h, float_buffer=True); I.colorspace_settings.name = 'Non-Color'; I.pixels.foreach_set(im.ravel()); I.pack(); e.image = I; nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0])
    img = bpy.data.images.new('lm', SIZE, SIZE, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    def mat(n, col=None): m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t; a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'c'; nt.links.new(a.outputs[0], b.inputs['Base Color']) if col is None else b.inputs['Base Color'].__setattr__('default_value', (*col, 1)); return m
    M, D_ = mat('m'), mat('d', (.12, .12, .12)); B = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
    def ob(name, T, uv=None, col=None, m=M, N=None):
        me = bpy.data.meshes.new(name); V = B(T.reshape(-1, 3)); me.from_pydata(V.tolist(), [], np.arange(len(V)).reshape(-1, 3).tolist())
        if uv is not None: u_ = me.uv_layers.new(name='u'); u_.data.foreach_set('uv', np.c_[uv[:, 0], 1 - uv[:, 1]].astype('f4').ravel()); c = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype('f4').ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update()
        if N is not None: me.normals_split_custom_set(B(N).tolist())
        me.materials.append(m); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
    sign = lambda p: int(p['m'][0]) == MATS['icon'][0]        # signs are printed on: they get light, but take none
    def make(g, L):  T = np.concatenate([(turn(p['P'], 0) if g == 'wheel' else p['P'])[p['F']].reshape(-1, 3) for p in L]); f = lambda k: np.concatenate([p[k][p['F']].reshape(-1, p[k].shape[-1]) for p in L]); grey = f('C') @ np.array([.3, .6, .1]); return ob(g, T, f('LM'), np.clip(np.repeat(grey[:, None], 3, 1), .02, .8), N=f('N'))
    O = {g: make(g, [p for p in C.g[g] if not sign(p) and not p.get('leg')]) for g in LITG}; O['legs'] = make('legs', [p for g in ('arm0', 'arm1') for p in C.g[g] if p.get('leg')]); O['icons'] = make('icons', [dict(p, P=turn(p['P'], 0)) if g == 'wheel' else p for g in ('static', 'wheel') for p in C.g[g] if sign(p)]); ob('gone', GONE, m=D_); V, F = S.gloss; ob('shell', V[F], m=D_); scr = np.concatenate([p['P'][p['F']] for g in ('screen0', 'screen1') for p in C.g[g]]); ob('scr', scr, m=D_)
    def run(sel): bpy.ops.object.select_all(action='DESELECT'); [O[g].select_set(True) for g in sel]; bpy.context.view_layer.objects.active = O[sel[0]]; sc.render.bake.use_pass_direct = sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False; bpy.ops.object.bake(type='DIFFUSE', margin=3, use_clear=False)
    free = [a for a in LITG if a not in ('static', 'wheel')]
    for a in free + ['icons']: O[a].hide_render = True          # the hands move, so they leave no shade on the car
    a = np.zeros(SIZE * SIZE * 4, 'f4'); done = 0
    if part and os.path.exists(part): z = np.load(part); a, done = z['a'], int(z['k']); img.pixels.foreach_set(a)
    def stage(k, sel):          # what is ready is kept on the disk: a stopped run goes on from there
        if done >= k: return
        run(sel); img.pixels.foreach_get(a); part and np.savez(part, a=a, k=k); print('baked', *sel, flush=True)
    stage(1, ['wheel']); stage(2, ['static']); O['icons'].hide_render = False; stage(3, ['icons']); O['icons'].hide_render = True
    for q in free: O[q].hide_render = False
    stage(4, free + ['legs'])          # the legs hardly move: they do shade the floor
    if part and os.path.exists(part): os.remove(part)
    img.pixels.foreach_get(a); a = a.reshape(SIZE, SIZE, 4)[::-1, :, :3].copy()
    return a
def heal(a):
    """The two sheets of a hand's skin meet with the same light"""
    for g in ('arm0', 'arm1'):
        L = [p for p in C.g[g] if 'id' in p]; ids, uv = np.concatenate([p['id'] for p in L]), np.concatenate([p['LM'] for p in L]) * SIZE - .5; rc = np.concatenate([np.tile(next(q['r'] for q in CH if any(x is p for x in q['p'])), (len(p['id']), 1)) for p in L]); o = np.argsort(ids, kind='stable'); ids, uv, rc = ids[o], uv[o], rc[o]; st = np.flatnonzero(np.r_[True, np.diff(ids) > 0]); get = lambda u: a[np.clip(np.round(u[:, 1]).astype(int), 0, SIZE - 1), np.clip(np.round(u[:, 0]).astype(int), 0, SIZE - 1)]
        for r in (7, 4, 2):
            v = get(uv); num, den = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE)); y, x = np.mgrid[-2 * r:2 * r + 1, -2 * r:2 * r + 1]; k = np.exp(-(x * x + y * y) / r ** 2)
            for i, j in zip(st, np.r_[st[1:], len(ids)]):
                if j - i < 2: continue
                m = v[i:j].mean(0)
                for q in range(i, j): X, Y = np.round(uv[q]).astype(int); xs, ys = X + x, Y + y; ok = (xs >= rc[q, 0] - 1) & (ys >= rc[q, 1] - 1) & (xs <= rc[q, 0] + rc[q, 2]) & (ys <= rc[q, 1] + rc[q, 3]); num[ys[ok], xs[ok]] += k[ok][:, None] * (m - v[q]); den[ys[ok], xs[ok]] += k[ok]
            a += num / np.maximum(den, 1.)[..., None]
    return np.maximum(a, 0)
def quiet(a):
    for q in CH:                # quieten the grain inside each rectangle
        x, y, w, h = q['r']; r = a[y:y + h, x:x + w]
        for c in range(3): z = r[..., c]; z = cv2.medianBlur(np.ascontiguousarray(z, 'f4'), 3) if min(z.shape) > 4 else z; r[..., c] = gaussian_filter(z, 1.7 if min(z.shape) > 28 else 1.0 if min(z.shape) > 6 else .5, mode='nearest')
        a[y - 1:y + h + 1, x - 1:x + w + 1] = np.pad(r, ((1, 1), (1, 1), (0, 0)), mode='edge')
    return a
import time as _t; t0_ = _t.time(); 
def passes():
    """Passes with other rays each (PASSES=3 is smoother and takes three times as long), kept in a scratch file, so that a stopped run goes on where it was"""
    import hashlib, tempfile; h = hashlib.md5(b''.join(np.round(p[k] * 1e4).astype('i4').tobytes() for g in LITG for p in C.g[g] for k in ('P', 'LM'))).hexdigest()[:12]; f = os.path.join(tempfile.gettempdir(), 'cabin_light_%s.npz' % h); a, n = np.zeros((SIZE, SIZE, 3), 'f4'), 0
    if os.path.exists(f): z = np.load(f); a, n = z['a'], int(z['n'])
    lim = int(os.environ.get('PASSES', 1))
    while n < lim: a = a + bake(n, f + '.part.npz'); n += 1; np.savez(f, a=a, n=n); print('pass', n, 'after %.0f s' % (_t.time() - t0_), flush=True)
    return heal(quiet(a / n)).astype('f4')
LM = np.full((SIZE, SIZE, 3), .12, 'f4') if NOBAKE else passes(); print('bake %.0f s, mean %.3f max %.2f' % (_t.time() - t0_, LM.mean(), LM.max()), flush=True)

# ---------------------------------------------------------------- write
def write(path):
    from io import BytesIO; from PIL import Image
    J = dict(asset=dict(version='2.0', generator='SoMa Drive cabin.py'), extensionsUsed=['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], textures=[], images=[], accessors=[], bufferViews=[]); B = bytearray(); st = {}
    def view(b, **k):
        while len(B) % 4: B.append(0)
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(B), byteLength=len(b), **k)); B.extend(b); return len(J['bufferViews']) - 1
    im = Image.fromarray(np.clip(np.sqrt(np.clip(LM, 0, 1)) * 255 + .5, 0, 255).astype('u1')); b = BytesIO(); im.save(b, 'WEBP', quality=95, method=6); J['images'].append(dict(bufferView=view(b.getvalue()), mimeType='image/webp', name='light')); J['textures'].append(dict(extensions=dict(EXT_texture_webp=dict(source=0)))); g4 = [.5 + HANDPIC[..., 0] / hd.SLOPE / 2, .5 + HANDPIC[..., 1] / hd.SLOPE / 2, HANDPIC[..., 2] / 2, HANDPIC[..., 3]]; hp = np.clip(np.block([g4[:2], g4[2:]]) * 255 + .5, 0, 255).astype('u1')[..., None].repeat(3, 2); b2 = BytesIO(); Image.fromarray(hp).save(b2, 'WEBP', quality=90, method=6); J['images'].append(dict(bufferView=view(b2.getvalue()), mimeType='image/webp', name='hand')); print('picture of the arm', len(b2.getvalue()) // 1024, 'KB'); J['extras'] = dict(hub=HUB.tolist(), **(dict(hang=[float(v) for v in HANG]) if CHARM else {}), axis=WF.n.tolist(), rim=RIM, arms=C.arm); im.resize((SIZE, SIZE)).save('/tmp/cabin_light.png') if '--keep' in sys.argv else 0
    for g, L in C.g.items():
        f = lambda k: np.concatenate([p[k] for p in L]); P = f('P'); o = 0; I = []; n = len(P)
        for p in L: I.append(p['F'] + o); o += len(p['P'])
        I = np.concatenate(I).ravel(); lo_, hi = P.min(0), P.max(0); c = (lo_ + hi) / 2; k = float((hi - lo_).max() / 2 * 1.0001); q = np.zeros((n, 4), '<i2'); q[:, :3] = np.round((P - c) / k * 32767); m = np.zeros((n, 4), 'i1'); m[:, :3] = np.round(unit(f('N')) * 127); cols = [('POSITION', q, 5122, 'VEC3'), ('NORMAL', m, 5120, 'VEC3')]        # one block of memory: the game hands it to the graphics chip as it is
        if g != 'shade':
            uv = np.concatenate([p['UV'] - (np.round(p['UV'].mean(0)) if int(p['m'][0]) not in (MATS['icon'][0], MATS['skin'][0]) and g[:2] not in ('sc', 'gl') else 0) for p in L]); assert np.abs(uv).max() < 40, [(g, list(MATS)[int(p['m'][0])], np.abs(p['UV'] - p['UV'].mean(0)).max(0)) for p in L if np.abs(p['UV'] - p['UV'].mean(0)).max() > 31]; cols.append(('TEXCOORD_0', np.round(uv / dict(sc=1.01, gl=6).get(g[:2], 40) * 32767).astype('<i2'), 5122, 'VEC2'))
            cols.append(('COLOR_0', np.round(np.c_[np.sqrt(np.clip(f('C'), 0, 1)) * 255, np.concatenate([p['m'] for p in L])]).astype('u1'), 5121, 'VEC4'))
            if g in LITG: cols.append(('TEXCOORD_1', np.round(f('LM') * 65535).astype('<u2'), 5123, 'VEC2'))
            if g[:3] == 'arm':          # three finger bones and their shares; the hand's share against the forearm; how thin the flesh is. Where no finger has a say (legs, from bone 16 on, never go with the arm): the share of the forearm's twist, of the upper arm
                z = lambda p, k, d: p.get(k, np.zeros((len(p['P']), d) if d > 1 else len(p['P']))); bn, wt = (np.concatenate([z(p, k, 3) for p in L]).astype(float) for k in ('bone', 'wt')); own = (wt[:, 0] <= 0) & (bn[:, 0] < 16); bn[own] = 0; wt[own, 0] = f('tw')[own]; bn[own, 2] = f('up')[own] * 255
                cols.append(('TEXCOORD_2', np.round(np.c_[bn, f('bw') * 255]).astype('u1'), 5121, 'VEC4')); cols.append(('TEXCOORD_3', np.round(np.c_[wt, np.concatenate([z(p, 'thin', 1) for p in L])] * 255).astype('u1'), 5121, 'VEC4'))
        raw = np.concatenate([a.view('u1').reshape(n, -1) for _, a, _, _ in cols], 1); v = view(raw.tobytes(), target=34962, byteStride=raw.shape[1]); at = {}; off_ = 0
        for name, a, ct, ty in cols: J['accessors'].append(dict(bufferView=v, byteOffset=off_, componentType=ct, normalized=True, count=n, type=ty, **(dict(min=[float(x) / 32767 for x in q[:, :3].min(0)], max=[float(x) / 32767 for x in q[:, :3].max(0)]) if name == 'POSITION' else {}))); at[name] = len(J['accessors']) - 1; off_ += a.itemsize * a.shape[1]
        big = n > 65535; J['accessors'].append(dict(bufferView=view(I.astype('<u4' if big else '<u2').tobytes(), target=34963), componentType=5125 if big else 5123, count=len(I), type='SCALAR')); i = len(J['nodes']); J['materials'].append(dict(name=g))
        J['meshes'].append(dict(name=g, primitives=[dict(attributes=at, indices=len(J['accessors']) - 1, material=i)])); J['nodes'].append(dict(mesh=i, name=g, translation=[float(x) for x in c], scale=[k] * 3)); J['scenes'][0]['nodes'].append(i); st[g] = len(I) // 3
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(j) + len(B), len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + B)
    print(os.path.basename(path), 'tris', sum(st.values()), st, os.path.getsize(path) // 1024, 'KB', 'light', len(b.getvalue()) // 1024, 'KB', flush=True)
write(os.environ.get('CABIN_OUT', os.path.join(OUT, 'cabin.glb')))
