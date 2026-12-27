"""The player's car: a wide, rear-engined coupe from a tuner's shop that does not exist -> cars/coupe.glb. Our own design.
Usage: python3 coupe.py      (or: python3 cars.py coupe). CARS_OUT picks the folder. After a change of the glass run cabin.py too.

Author frame as in cars.py: x right, f forward, h up; axles at Shell.FA and Shell.RA, as in src/car.js.
Round are the eyes, each lit as an eclipse, a crescent round a dark disc, and the two pipes. The tail is one line: a thin light from haunch to haunch on a dark sheet, over a
clean painted bar and one dark field that holds pipes, plate and the reversing lamps.
Over the slim shell sit four wide arches, separate pieces with an edge, a shadow line and an open end, so that from behind the whole tread of the tyres shows.
"""
import os, math
import numpy as np, shapely
from shapely.geometry import Polygon
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.ndimage import gaussian_filter1d
import cars                             # brings in bpy and with it mathutils
from mathutils.geometry import delaunay_2d_cdt
from cars import Mesh, Reg, MIRX, PAINT, GLASS, BLACK, GAP, TYRE, DISC, LAMP, DRL, RED, REDHI, REDLO, AMBER, LINER, lin, dim, rot, shift, both, cbox, blob, lathe, tube, torus, extrude, dens, rnd, spl, circle, line, inset, plate, person, bake, write
def _ss(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- the skin
# The skin is one implicit surface: smooth height fields for bonnet and wings, sides, nose, tail and cabin,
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
def ahead(f): return np.asarray(f, float) + .095 * _ss((np.asarray(f, float) - 1.38) / .72)      # where a line drawn at f lies on the car: the overhang in front is 9.5 cm longer than first drawn (total length 4.54 m)
_AT = np.linspace(-3, 4, 7001); _AH = ahead(_AT)
def _drawn(f): return np.interp(f, _AH, _AT)
class Shell:
    L, FA, RA, FR, RR = 2.20, 1.2605, -1.1895, .341, .362      # half length, axles, tyre radii (src/car.js)
    def __init__(s):
        c = _crv
        # flank of the slim shell: half width at the shoulder line (at the doors it must stay outside .765: the panels inside reach to .757), height of that line, how it leans in above, how it tucks in below
        s.wm = c((2.3, .800), (1.75, .850), (1.26, .866), (.75, .830), (.25, .808), (-.25, .810), (-.70, .854), (-1.19, .905), (-1.65, .885), (-2.0, .850), (-2.3, .815), g=.13)
        s.hs = c((2.3, .560), (1.6, .610), (1.26, .640), (.6, .690), (-.2, .725), (-.8, .752), (-1.4, .745), (-1.9, .690), (-2.3, .665), g=.2)
        s.up = c((2.3, .10), (1.26, .16), (.5, .20), (-.3, .22), (-1.19, .14), (-1.7, .16), (-2.3, .20)); s.up2 = c((2.3, .9), (1.26, 1.3), (.4, 1.4), (-.5, 1.5), (-1.19, 1.5), (-1.8, 2.0), (-2.3, 2.6))
        s.dn = c((2.3, .02), (1.26, .02), (.75, .070), (.2, .090), (-.3, .090), (-.68, .060), (-1.19, .012), (-1.8, .10), (-2.3, .22))
        s.ks = c((2.3, .10), (1.26, .08), (.7, .052), (0, .046), (-.6, .050), (-1.19, .035), (-1.8, .05), (-2.3, .08))
        s.hl = c((1.0, .455), (.6, .462), (0, .492), (-.5, .535), (-.9, .570))                # height of the line in the door: it climbs to the hip
        # top skin of bonnet, wings, haunches and deck: centre height, crest height, crest position, width of the valley
        s.tc = c((2.35, .430), (2.05, .512), (1.7, .604), (1.4, .684), (1.15, .755), (.95, .805), (.6, .845), (-.5, .855), (-1.2, .845), (-1.7, .800), (-1.90, .798), (-2.04, .820), (-2.16, .856), (-2.25, .880), (-2.35, .900), g=.05)
        s.hc = c((2.35, .500), (2.10, .585), (1.85, .695), (1.60, .806), (1.35, .860), (1.12, .858), (.8, .824), (.3, .826), (-.3, .850), (-.8, .908), (-1.19, .950), (-1.5, .934), (-1.80, .884), (-2.00, .852), (-2.14, .852), (-2.25, .874), (-2.35, .895), g=.07)
        s.xc = c((2.3, .66), (1.7, .690), (1.26, .700), (.5, .72), (-.3, .745), (-1.19, .760), (-1.8, .700), (-2.3, .56)); s.dr = c((2.3, .10), (1.26, .12), (.3, .10), (-.5, .09), (-1.19, .12), (-1.8, .13), (-2.3, .10))
        s.kt = c((2.3, .09), (1.26, .14), (.4, .11), (-.3, .11), (-1.19, .18), (-1.8, .11), (-2.10, .035), (-2.3, .022))
        # nose and tail in side view (h, f) at the middle, and their curve in plan
        s.nf = c((.05, 2.030), (.14, 2.095), (.25, 2.132), (.36, 2.138), (.46, 2.112), (.54, 2.056), (.62, 1.968), (.72, 1.83), (.88, 1.60), g=.030)
        s.tf = c((.05, -1.98), (.20, -2.03), (.30, -2.065), (.40, -2.110), (.46, -2.146), (.500, -2.178), (.522, -2.204), (.540, -2.212), (.590, -2.218), (.606, -2.212), (.622, -2.190), (.652, -2.178), (.74, -2.176), (.80, -2.190), (.835, -2.222), (.872, -2.266), (.95, -2.270), g=.008)      # from the top: lip, a dark sheet set in, the bumper bar, then away under the car
        # cabin: centre line, crown, half width at h = .88 and tumblehome
        s.rc = c((1.8, .43), (1.42, .655), (1.15, .790), (.85, .938), (.5, 1.090), (.2, 1.202), (-.05, 1.268), (-.27, 1.293), (-.5, 1.286), (-.8, 1.242), (-1.15, 1.150), (-1.5, 1.032), (-1.8, .920), (-2.05, .826), (-2.3, .735), g=.12)
        s.cr = c((1.3, .21), (.8, .20), (.1, .13), (-.4, .10), (-.9, .11), (-1.5, .13), (-2.2, .14)); s.cb = c((1.4, .74), (1.0, .765), (.7, .780), (.4, .782), (0, .775), (-.4, .762), (-.8, .738), (-1.2, .690), (-1.6, .615), (-2.0, .52), (-2.3, .45))
        s.ku = c((1.4, .05), (.9, .035), (.2, .025), (-.5, .03), (-1.0, .06), (-1.6, .10), (-2.2, .10)); s.kr = c((1.0, .08), (.3, .10), (-.3, .115), (-1.0, .10), (-2.0, .09))
        s.arch = ((s.FA, s.FR, .402), (s.RA, s.RR, .419))                                  # centre and radius of the holes in the shell; the arches cover their edges
        s.eye = (.632, .606, .121)                                                          # headlamp tube: x, height at its mouth, radius
    def W(s, f, h):
        t = h - s.hs(f); k = s.ks(f); u, d = _pos(t, k), _pos(-t, k); x = s.wm(f) - s.up(f) * u - s.up2(f) * u * u - s.dn(f) * d
        g = s.hl(f) - h; b = np.maximum(g, 0); x = x + .019 * _ss((f + .80) / .22) * _ss((.80 - f) / .22) * (1 - np.exp(-b / .017)) * np.exp(-b / .20)      # one line in the door: a ledge a finger deep that looks up, so that the sky lies on it; below it the metal runs back towards the sill
        return x - .235 * _ss((-1.42 - f) / .13) * _ss((.512 - h) / .034)                   # behind the rear wheels the tail is slim, so that the tyres stand free
    def T(s, x, f):
        c, H, X = s.tc(f), s.hc(f), s.xc(f); t = x / X; v = np.clip(t, 0, 1); S = v ** 3 * (10 - 15 * v + 6 * v * v); o = np.maximum(t - 1, 0); return c + (H - c) * S - s.dr(f) * 9 * o * o
    def ends(s, x, f, h):
        y = np.minimum(x / .9, 1.3); return f - s.nf(h) + .175 * y ** 2 + .240 * y ** 7, s.tf(h) - f + .085 * y ** 2 + .15 * y ** 6
    def F(s, P):
        x, f, h = np.abs(P[..., 0]), _drawn(P[..., 1]), P[..., 2]; n, t = s.ends(x, f, h); w = s.W(f, h); kb = .10 * (1 - _ss((h - .70) / .12)) + .022
        a = _smax(_smax(_smax(h - s.T(x, f), x - w, s.kt(f)), n, .065), t, kb)                                       # body: top and side, cut off by nose and tail
        X, H, R = s.eye; q = np.hypot(x - X - .05 * _ss((1.9 - f) / .7), h - H - .112 * _ss((2.04 - f) / .62)) - R + .10 * _ss((1.85 - f) / .70); e = _smax(_smax(q, f - 2.012 + .26 * (h - H) + .20 * (x - X), .022), 1.20 - f, .10); a = _smin(a, e, .085)      # a tube along each front wing, cut off square: the lamp sits in its mouth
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
        t1 = np.clip((u - a) / s.OF, 0, math.pi / 2); t2 = np.clip((u - c) / s.OF, 0, math.pi / 2); th = t1 + t2; O = np.stack([np.where(u < a, u, np.where(u > d, s.IX - (u - d), s.IX)), np.where(u < b, s.IF, np.where(u > c, -s.IF, s.IF - (u - b))), h], 1); D = np.stack([np.sin(th), np.cos(th), 0 * th], 1); P = s.cast(O, D, 0, .75); i = np.flatnonzero((h > .77) & (u > b + 3.0))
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
        p = np.asarray(p, float); x, f = p[:, 0], p[:, 1]; T = s.T(np.abs(x), _drawn(f)); z = np.full(len(p), .42); lip = f < -1.60; todo = lip.copy()
        for d in (.075, .060, .048, .038, .030, .023, .017, .012, .008): i = np.flatnonzero(todo); ok = s.F(np.stack([x[i], f[i], T[i] - d], 1)) < 0; z[i] = T[i] - d; todo[i[ok]] = False          # start inside the lip, not in the bumper below it
        return s.cast(np.stack([x, f, z], 1), [[0, 0, 1.]], 0, 1.1)
    def to_top(s, P): return P[:, :2]
    # plain views: (x,h) from the front or rear, (f,h) from the side, (x,f) from above -> points on the skin
    def front(s, q): q = np.asarray(q, float); return s.cast(np.stack([q[:, 0], np.full(len(q), 1.3), q[:, 1]], 1), [[0, 1., 0]], 0, 1.35)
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
        P = sk.ring(np.array([(u, h) for u in U for h in H])); nz = np.where((np.abs(sk.F(P)) < 1e-3) & (P[:, 2] < sk.T(np.abs(P[:, 0]), _drawn(P[:, 1])) + .010), sk.N(P)[:, 2], 1); nz = np.where((np.abs(P[:, 1]) < 1.0) & (P[:, 2] < .64), 0, nz).reshape(len(U), -1); hs = []          # the ledge in the door looks up too, but the seam is not there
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
CALIPER, STEEL, LIP = lin('#ee7424'), lin('#8b9096'), lin('#c3c7cb')
GLINT = lin('#0a0b0d'); BARK = lin('#4f565c')
def _rail(P, r, n=6): """Open path with rounded corners"""; q = rnd(P, [0] + [r] * (len(P) - 2) + [0], n); return q
def _frame(c, A, up=(0, 0, 1)):
    """Points given as (along the axis, to the side, up) -> the car's frame: axis A through c"""
    A = np.array(A, float); A /= np.linalg.norm(A); U = np.cross(up, A); U /= np.linalg.norm(U); V = np.cross(A, U); B = np.stack([A, U, V]); return lambda P: np.asarray(P, float) @ B + np.array(c, float)
def _sheet(m, part, P, col, out=None, two=False, closed=False):
    """A smooth sheet P[i, j] with normals of its own surface; out: a direction or a point field it looks along"""
    P = np.asarray(P, float); d = lambda ax: (np.roll(P, -1, ax) - np.roll(P, 1, ax)) if closed and ax == 0 else np.gradient(P, axis=ax); N = np.cross(d(0), d(1)); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    if out is not None and (N * (out(P) if callable(out) else np.asarray(out, float))).sum() < 0: N = -N
    i, j = (np.arange(P.shape[0] - (0 if closed else 1)), np.arange(P.shape[1] - 1)); I, J = [q.ravel() for q in np.meshgrid(i, j, indexing='ij')]; I2 = (I + 1) % P.shape[0]; Q = np.stack([P[I, J], P[I2, J], P[I2, J + 1], P[I, J + 1]], 1); M = np.stack([N[I, J], N[I2, J], N[I2, J + 1], N[I, J + 1]], 1)
    fl = (np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]) * M.mean(1)).sum(1) < 0; Q[fl], M[fl] = Q[fl][:, ::-1], M[fl][:, ::-1]
    c = np.asarray(col, float); c = c if c.ndim == 1 else np.stack([c[I, J], c[I2, J], c[I2, J + 1], c[I, J + 1]], 1)
    if c.ndim > 1: c[fl] = c[fl][:, ::-1]
    for t in ((0, 1, 2), (0, 2, 3)):
        C = c if c.ndim == 1 else c[:, t]; m.add(part, Q[:, t], M[:, t], C)
        if two: m.add(part, Q[:, t][:, ::-1], -M[:, t][:, ::-1], C if c.ndim == 1 else C[:, ::-1])

# ---------------------------------------------------------------- wheels
WX = (.815, .791)      # middle of the tyres: track 1,630 and 1,582 mm. main.js cuts the wheels out at these places (HUBX)
CANDY, NIGHT, IRON = np.array([1, 1, 1, 1.]), lin('#0b0b0c'), lin('#b7babd')      # candy: lacquer over metal in the colour the game gives the rims; night: gloss black
def rim(r, w, deep, disc, n=42, part='wheels'):
    """A concave aero rim: the face starts at a slim black lip and falls to the hub like a bowl. Five broad leaves in candy, each with a fold down its middle and black edges, and leaning
    windows between them through which the clamp shows. The tyre: w wide at its bulge, a flat tread with round shoulders, a low wall. Grooves, sipes and marks are drawn by the shader (look.js: LKTYRE),
    which also presses the foot flat on the road"""
    m = Mesh(); hw = w / 2; k = .772; R = r * k; ty = TYRE; lipc = NIGHT
    half = [(.0, 0.), (.52, .0004), (.74, .0016), (.845, .0046), (.905, .0100), (.950, .0195), (.982, .0340), (1.0, .0520)]      # share of the half width, how far below the crown: tread, shoulder, upper wall
    low = [(1.0, .845), (.985, .812), (.955, .795), (.952, .786)]                                                        # the wall down to the ridge that guards the rim: share of the radius
    out = [(u * hw, r - d) for u, d in half] + [(u * hw, r * q) for u, q in low]; back = [out[i] for i in (9, 7, 6, 4, 2)]; prof = [(-x, q) for x, q in back] + out      # the side that nobody sees is plainer
    lathe(m, part, prof, 64, ty, smooth=60)
    f0 = hw - .014; lathe(m, part, [(hw - .010, R + .007), (hw + .001, R + .004), (hw + .002, R - .004), (hw - .006, R - .013), (f0 - .004, R - .016)], n, [lipc, lipc, lipc, lipc], smooth=30); lathe(m, part, [(f0 - .004, R - .016), (f0 - .020, R - .022), (-hw + .03, R - .026)], n, [CANDY, dim(NIGHT, .8)], smooth=30)
    lathe(m, part, [(-hw + .03, R - .026), (-hw + .03, 0)], 20, dim(BLACK, .5), smooth=0); lathe(m, part, [(-hw + .02, 0), (-hw + .010, r * .812)], 20, BLACK, smooth=0)
    xd = f0 - deep - .012; D = r * disc; lathe(m, part, [(xd - .036, D), (xd - .022, D), (xd - .014, D), (xd, D), (xd, D * .58), (xd + .003, D * .56), (xd + .006, D * .48), (xd + .006, 0)], 40, [IRON, dim(IRON, .3), IRON, IRON, dim(IRON, .8), dim(BLACK, 1.2), dim(BLACK, 1.2)], smooth=25)
    m.tris(part, [[(xd + .0008, D * q * math.sin(t) + .0056 * math.sin(b), D * q * math.cos(t) + .0056 * math.cos(b)) for b in (0, 2.09, 4.19)] for j, q in enumerate((.66, .77, .88)) for t in (i * 2 * math.pi / 16 + j * .13 for i in range(16))], dim(IRON, .10), 0)
    Rb = R - .017; bowl = lambda q: f0 - .006 - (deep - .030) * np.clip((1 - q) / .84, 0, 1) ** 1.15; P3 = lambda q, a, dx=0.: np.stack([bowl(q) - dx, q * Rb * np.sin(a), q * Rb * np.cos(a)], -1)
    for i in range(5):
        q = np.linspace(.15, 1.0, 9); a = i * 2 * math.pi / 5 + .42 * q ** 1.4; half = np.interp(q, [.15, .38, .62, .90, 1.0], [.628, .462, .385, .425, .628]); u = np.array([0, .4, .78, .7801, 1.]); fold = np.interp(q, [.15, .4, .9, 1.0], [.0, .021, .025, .0])
        for e in (-1, 1):
            S_ = np.stack([P3(q, a + e * half * t, fold * t ** .8) for t in u], 1); _sheet(m, part, S_[:, :3], CANDY, out=(1., 0, 0)); _sheet(m, part, S_[:, 3:], NIGHT, out=(1., 0, 0)); ed = S_[:, -1]; bk = ed - np.stack([np.interp(q, [.15, .4, .9, 1.], [.004, .020, .016, .004]), 0 * q, 0 * q], 1); o_ = np.stack([0 * q, e * np.cos(a + e * half), -e * np.sin(a + e * half)], -1); _sheet(m, part, np.stack([ed, bk], 1), NIGHT, out=np.stack([o_, o_], 1))
    x0 = float(bowl(np.array(.17))); c1 = CANDY; lathe(m, part, [(x0 - .030, Rb * .20), (x0 - .002, Rb * .195), (x0 + .003, Rb * .180), (x0 + .003, Rb * .125), (x0 + .010, Rb * .115), (x0 + .010, Rb * .020), (x0 + .009, 0)], 32, [dim(c1, .6), c1, c1, NIGHT, NIGHT, NIGHT], smooth=35)
    for i in range(5): t = i * 2 * math.pi / 5 + .3; lathe(m, part, [(0, .0075), (.007, .0065), (.007, 0)], 6, dim(LIP, .7), shift((x0 + .002, Rb * .153 * math.sin(t), Rb * .153 * math.cos(t))))
    return m, xd
def coupe_caliper(r, disc, a0, xd):
    """Clamp over the disc edge; it does not turn with the wheel (part 'caliper')."""
    m = Mesh(); D = r * disc; A = np.linspace(a0 - .54, a0 + .54, 8); ring_ = lambda q: [(q * math.sin(t), q * math.cos(t)) for t in A]
    P = rnd(ring_(D * 1.10) + ring_(D * .66)[::-1], .012, 2); extrude(m, 'caliper', P, xd - .057, xd + .010, CALIPER, 25); P = rnd(ring_(D * 1.0) + ring_(D * .78)[::-1], .014, 2); extrude(m, 'caliper', P, xd + .008, xd + .018, CALIPER, 25); return m

# ---------------------------------------------------------------- lamps: an eclipse
def eclipse(m, xf, R, side, front):
    """A round lamp of radius R: bezel, crescent (thick above and outside), dark disc with a ring round it. In xf's frame the axis is x; side: which way is outside"""
    g = 'gloss'; n = 40; lathe(m, g, [(-.050, R * 1.0), (-.010, R), (-.002, R * .985), (-.002, R * .955), (-.012, R * .945)], n, [INK, INK, SATIN, INK], xf, 40); lathe(m, g, [(-.012, R * .945), (-.034, R * .78), (-.036, R * .70), (-.060, R * .56), (-.064, 0)] if front else [(-.012, R * .945), (-.030, R * .60), (-.034, 0)], n, [lin('#4a4f55'), lin('#1c1f23'), lin('#33373c'), INK] if front else [dim(INK, 1.6), INK], xf, 30)      # in front: a bowl in two steps of satin metal, the lens sits deep in it
    t = np.linspace(0, 2 * np.pi, n + 1); o = np.stack([R * .925 * np.cos(t), R * .925 * np.sin(t)], 1); d = np.array([-side * .62, -.78]) * R * .092; r1 = R * .842; i_ = d + np.stack([r1 * np.cos(t), r1 * np.sin(t)], 1); th = np.linalg.norm(o - i_, axis=1); i_ = np.where((th < R * .035)[:, None], o * (1 - .035 / .925), i_)      # nowhere thinner than a hand-drawn line
    x1, x0 = -.004, -.026; q = lambda a, xa, b, xb: np.stack([np.column_stack([np.full(n, xa), a[:-1]]), np.column_stack([np.full(n, xa), a[1:]]), np.column_stack([np.full(n, xb), b[1:]]), np.column_stack([np.full(n, xb), b[:-1]])], 1); P = lambda Q: xf(Q.reshape(-1, 3)).reshape(-1, 4, 3); hot, cold = (DRL, LAMP) if front else (REDHI, RED)
    A = xf(np.array([[1., 0, 0], [0, 0, 0]])); A = A[0] - A[1]
    def face(part, Q, c, want=None):
        Q = P(Q); fz = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); s_ = fz @ A if want is None else (fz * want(Q.mean(1))).sum(1); Q[s_ < 0] = Q[s_ < 0][:, ::-1]; m.quads(part, Q, c, 40)
    c0 = xf(np.zeros((1, 3)))[0]; face('lamps', q(o, x1, i_, x1), hot); face('lamps', q(i_, x1, i_, x0), cold, lambda C: c0 - C)
    if front:
        c_ = lambda P_: xf(np.asarray(P_, float) + [0, d[0], d[1]]); lathe(m, g, [(-.064, R * .52), (-.034, R * .50), (-.031, R * .455), (-.036, R * .43)], 32, [SATIN, STEEL, INK], c_, 40)
        lathe(m, g, [(-.036, R * .43), (-.020, R * .33), (-.011, R * .18), (-.008, 0)], 28, [lin('#0d1218'), lin('#1b2530'), lin('#31404f')], c_, 80); lathe(m, 'lamps', [(-.0155, R * .315), (-.0135, R * .285)], 28, lin('#dfe9f2'), c_, 0); lathe(m, 'glass', [(-.003, R * .95), (.004, R * .80), (.010, R * .50), (.012, 0)], 22, np.array([.5, .5, .5, 1.]), xf, 80)      # the cover: clear (alpha 1, look.js), so that the sky lies on it
    else:
        c_ = lambda P_: xf(np.asarray(P_, float) + [0, d[0], d[1]]); lathe(m, 'brake', [(-.026, R * .60), (-.008, R * .585), (-.006, R * .57), (-.006, R * .34), (-.012, R * .32)], 36, [REDLO, REDHI, REDHI, REDLO], c_, 30); lathe(m, g, [(-.012, R * .32), (-.004, R * .28), (-.002, 0)], 24, INK, c_, 60)

# ---------------------------------------------------------------- arches
def arch(m, k, a, z, R0, th0, th1, RJ, XL, slot, deep, inner, p=2.3, q=1.55, nt=54, nv=13, roll=(0, 0, .03)):
    """A wide arch round the wheel at (a, z), opening R0: from th0 to th1 degrees (0 = ahead, 90 = above). RJ, XL: outer radius and width of its edge by angle.
    slot: by angle, how far its outer edge stands off the body (an open mouth for the air); deep: cols; inner: x where the well ends. roll: over how many degrees each end turns in, and by how much"""
    th = np.linspace(th0, th1, nt)
    for e, g, at in ((0, 1, th0), (1, -1, th1)):      # closer cuts where an end turns in
        if roll[e]: w = 1 - np.sin(np.linspace(0, np.pi / 2, 7)); th = np.unique(np.concatenate([th[np.abs(th - at) > roll[e]], at + g * roll[e] * w]))
    turn = sum(roll[2] * (1 - np.sqrt(np.clip(1 - np.clip(1 - np.abs(th - at) / max(roll[e], 1e-6), 0, 1) ** 2, 0, 1))) for e, at in ((0, th0), (1, th1)) if roll[e]) if roll[0] or roll[1] else 0 * th
    t = np.radians(th); rj = RJ(th); xl = XL(th) - turn; so = slot(th) - np.minimum(turn, slot(th) * .8); c, s = np.cos(t), np.sin(t); J = k.side(np.stack([a + rj * c, z + rj * s], 1)); xj = J[:, 0] + .005 + so
    ph = np.linspace(0, np.pi / 2, nv); v = np.sin(ph) ** (2 / p); S = np.cos(ph) ** (2 / q); r = R0 + .010 + (rj - R0 - .010)[:, None] * v[None]; x = xj[:, None] + (xl - xj)[:, None] * S[None]
    P = np.stack([x, a + r * c[:, None], z + r * s[:, None]], -1); _sheet(m, 'gloss', P, PAINT, out=lambda P: P - np.array([.45, a, z - .1]))
    # its lip: a rolled edge, then the dark well
    rho = .010; E0 = P[:, 0]; b = np.array([0, .6, 1.15, np.pi / 2]); L = np.stack([np.stack([xl - rho * (1 - np.cos(w)) - 0 * t, a + (R0 + rho - rho * np.sin(w)) * c, z + (R0 + rho - rho * np.sin(w)) * s], -1) for w in b], 1); L = np.concatenate([L, L[:, -1:] - [.010, 0, 0]], 1); _sheet(m, 'gloss', L, PAINT, out=lambda Q: np.stack([np.full(Q.shape[:2], .3), -(Q[..., 1] - a), -(Q[..., 2] - z)], -1))
    B = L[:, -1]; C = np.column_stack([B[:, 0] - .004, a + (R0 + .012) * c, z + (R0 + .012) * s]); D = C.copy(); D[:, 0] = inner; m_ = Mesh(); _sheet(m, 'matte', np.stack([B, C, D], 1), dim(BLACK, .8), out=lambda Q: np.stack([0 * Q[..., 0], a - Q[..., 1], z - Q[..., 2]], -1))
    tt = np.radians(np.linspace(-35, 215, 40)); W = np.column_stack([np.full(40, inner), a + (R0 + .012) * np.cos(tt), z + (R0 + .012) * np.sin(tt)]); m.tris('matte', [[(inner, a, z), W[j], W[j + 1]] for j in range(39)], dim(BLACK, .5), 0)
    for lo, hi in ((-35, th0), (th1, 215)):                       # the well goes on below the arch, in the shell
        w = np.radians(np.linspace(lo, hi, 8)); q0 = k.side(np.stack([a + (R0 + .012) * np.cos(w), z + (R0 + .012) * np.sin(w)], 1)); q0[:, 0] = np.where(a < 0, np.minimum(q0[:, 0], .640), q0[:, 0]); q1 = q0.copy(); q0[:, 0] += .004; q1[:, 0] = np.minimum(inner, q0[:, 0] - .002); _sheet(m, 'matte', np.stack([q0, q1], 1), dim(BLACK, .8), out=lambda Q: np.stack([0 * Q[..., 0], a - Q[..., 1], z - Q[..., 2]], -1))
    # outer edge down to the body: a shadow line, or a mouth where it stands off
    e = P[:, -1]; g = e.copy(); g[:, 0] = J[:, 0] - .004; e2 = e + np.stack([0 * c, -.006 * c, -.006 * s], 1); _sheet(m, 'gloss', np.stack([e, e - [.007, 0, 0]], 1), PAINT, out=lambda Q: np.stack([0 * Q[..., 0], Q[..., 1] - a, Q[..., 2] - z], -1)); _sheet(m, 'matte', np.stack([e2 - [.006, 0, 0], g - np.stack([0 * c, .012 * c, .012 * s], 1)], 1), GAP, out=lambda Q: np.stack([0 * Q[..., 0], Q[..., 1] - a, Q[..., 2] - z], -1))
    # open ends: a frame as thick as the sheet, and dark behind it
    for i, sg in ((0, -1), (-1, 1)):
        E, n = P[i], np.array([0, -sg * s[i], sg * c[i]]) * 1.; G = E.copy(); G[:, 0] = np.minimum(E[:, 0] - .001, np.maximum(J[i, 0] - .02, inner)); d = E - np.array([J[i, 0] - .02, *(np.array([a, z]) + (R0 + .10) * np.array([c[i], s[i]]))]); d /= np.maximum(np.linalg.norm(d, axis=1)[:, None], 1e-6); F = E - d * .012
        _sheet(m, 'gloss', np.stack([E, F], 1), PAINT, out=n); F2 = F - n * .004; G2 = G - n * deep; _sheet(m, 'gloss', np.stack([F, F - n * .05], 1), dim(INK, .8), out=lambda Q: -np.broadcast_to(d[:, None], Q.shape)); _sheet(m, 'matte', np.stack([F - n * .045, G - n * .045], 1), dim(MESH, .7), out=n)
    return P
def lightline(s, hf, v1, hs=.046):
    """The tail lamp, a unit of its own let into the dark sheet: a satin frame, a stepped housing, single blocks of brake light standing in it, over them one thin guide of light that turns
    round at each haunch and comes back underneath, and a clear cover flush with the body. The guide burns by day, the blocks when the driver brakes. The blocks keep to the cells of the shader (look.js: 31 to a metre)"""
    k, SE, m = s.k, s.k.SE, s.m; tap = lambda v: 1 - .42 * _ss((v - v1 + .30) / .30); H = lambda x: float(hf(x)); V = lambda dh, b=0., n=90: [(SE - x, H(x) + dh * float(tap(x))) for x in np.linspace(0, v1 - b, n)]; mid = lambda y: (SE + .3, H(0) + y)
    def shape(o):      # its outline, o outside the opening, with round ends
        a, b = V(-hs / 2 - o), V(hs / 2 + o); c, rr = (np.array(a[-1]) + b[-1]) / 2, (b[-1][1] - a[-1][1]) / 2; w = np.linspace(0, np.pi, 13)[1:-1]; return np.array([mid(-hs / 2 - o)] + a + [(c[0] - rr * math.sin(q), c[1] - rr * math.cos(q)) for q in w] + b[::-1] + [mid(hs / 2 + o)])
    s.R.append(Reg(shape(.005), 'gloss', lin('#34383d'), depth=-.0012, wall=lin('#0c0d0f')))      # the frame
    s.R.append(Reg(shape(0), 'matte', lin('#0b0506'), depth=.040, wall=lin('#0d0809')))
    P, N = s.path('ring', V(-hs * .02, .006), smooth=False); i = _thin(P, N, .06, 4, False); s.bar('gloss', P[i], N[i], hs * .92, .012, -.028, lin('#12090a'), lin('#1a0d0e'))      # a step in the housing
    top, low = V(hs * .30, .012), V(-hs * .36, .012)[::-1]; e0, e1 = np.array(top[-1]), np.array(low[0]); c, w = (e0 + e1) / 2, np.linspace(0, np.pi, 9)[1:-1]; rr = (e0[1] - e1[1]) / 2; bend = [(c[0] - rr * math.sin(q), c[1] + rr * math.cos(q)) for q in w]; back = [p for p in low if p[0] < SE - v1 + .06]
    P, N = s.path('ring', top + bend + back, smooth=False); i = _thin(P, N, .05, 4, False); s.bar('lamps', P[i], N[i], .0088, .010, .0004, DUSK, dim(DUSK, .5))
    p = np.array(V(-hs * .06, .024, 400)); P, N = s.path('ring', p, smooth=False); x = P[:, 0]; l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); at = lambda q: np.stack([np.interp(q, l, P[:, j]) for j in range(3)], -1); nt_ = lambda q: np.stack([np.interp(q, l, N[:, j]) for j in range(3)], -1)
    n = int(.74 * 31); cells = [np.interp(j / 31, x, l) for j in range(n + 1)]; step = cells[-1] - cells[-2]; rest = max(1, round((l[-1] - cells[-1]) / step)); cells += list(np.linspace(cells[-1], l[-1], rest + 1)[1:]); g, h_, ch = .0030, .0200, .0030
    for a, b in zip(cells, cells[1:]):
        a, b = a + g * (a > 0), b - g; q = np.array([a, a + ch, b - ch, b]); C, M = at(q), nt_(q); M /= np.linalg.norm(M, axis=1)[:, None]; T = np.gradient(C, axis=0); B = np.cross(M, T); B /= np.linalg.norm(B, axis=1)[:, None]; hh = h_ * float(tap(np.interp((a + b) / 2, l, SE - p[:len(l), 0]))) / 2
        F = np.stack([C + B * o - M * d for o, d in ((-hh, .024), (-hh, .0130), (-hh + ch, .0100), (hh - ch, .0100), (hh, .0130), (hh, .024))], 1); D = np.array([.003, 0, 0, .003])[:, None, None] * M[:, None]; F = F - D; face = np.stack([F[:-1, :-1], F[1:, :-1], F[1:, 1:], F[:-1, 1:]], 2); Q = face.reshape(-1, 4, 3); hot = np.zeros(face.shape[:2], bool); hot[1, 2] = True
        nq = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); fl = (nq * (Q.mean(1) - (C.mean(0) - M.mean(0) * .03))).sum(1) < 0; Q[fl] = Q[fl][:, ::-1]; m.quads('brake', Q, np.where(hot.reshape(-1)[:, None], REDHI[None], (REDHI * [.86, 1, 1, 1])[None]), 0)
        for e, sg in ((0, -1), (-1, 1)): m.quads('brake', [[F[e, 1], F[e, 4], F[e, 5], F[e, 0]][::-sg]], REDLO, 0)
    U = np.linspace(0, v1, 60); U = np.concatenate([U, v1 + hs * .29 * np.sin(np.linspace(0, np.pi / 2, 6))[1:]]); L = []; tp = lambda x: float(tap(min(x, v1))) * math.sqrt(max(0, 1 - (max(0, x - v1) / (hs * .291)) ** 2))
    for o in np.linspace(-.5, .5, 4): P = k.ring(np.array([(SE - x, H(x) + o * hs * tp(x)) for x in U])); L.append(P - k.N(P) * .0012)
    L = np.stack(L, 1); _sheet(m, 'glass', L, np.array([.5, .5, .5, 1.]), out=lambda Q: k.N(Q.reshape(-1, 3)).reshape(Q.shape))      # the cover
def pipes(s, xq, hq, rq, out, col):
    """Two pipes as wide as a hand, set into the body: a raised collar, a dark gap, the rolled lip with a breath of straw and violet where the heat was, and soot inside"""
    k, m, g, mt, SE = s.k, s.m, 'gloss', 'matte', s.k.SE; s.reg('ring', [(SE - a, h) for a, h in circle((xq, hq), rq + .013, 44)], None, MESH, 0); y = min(float(k.rear([(xq, hq + e)])[0, 1]) for e in (-rq, 0, rq)); pp = _frame((xq, y - out, hq), (0, -1, .02)); cc = _frame((xq, y - .004, hq), (0, -1, 0)); R = rq + .015; print('pipe outlets, model frame: x +-%.3f y %.3f z %.3f, radius %.3f, blowing along (0, .02, 1)' % (xq, hq, out - y, rq - .01))
    lathe(m, g, [(-.14, R + .003), (-.003, R + .003), (.0015, R + .001), (.0025, R - .003), (.0005, R - .006), (-.05, R - .007)], 48, [col, col, col, dim(col, .8), dim(INK, .7)], cc, 40); lathe(m, mt, [(-.05, R - .007), (-.12, R - .007), (-.12, rq * .8)], 32, dim(BLACK, .4), cc, 0)
    lathe(m, g, [(-.16, rq * .97), (-.030, rq - .001), (-.012, rq), (-.0025, rq), (.0010, rq - .0010), (.0025, rq - .0032), (.0022, rq - .0055), (-.0010, rq - .0075), (-.0060, rq - .0085)], 52, [lin('#5c5a66'), lin('#8f8574'), STEEL, lin('#a5a9ad'), lin('#b4b8bb'), lin('#a5a9ad'), lin('#857f78'), lin('#6a635b')], pp, 50)
    lathe(m, mt, [(-.006, rq - .0085), (-.022, rq - .010), (-.045, rq - .012), (-.072, rq - .013), (-.105, rq - .014), (-.16, rq - .016), (-.20, rq - .020), (-.20, 0)], 40, [lin('#4a4238'), lin('#37302a'), lin('#2a2522'), lin('#201d1b'), lin('#161413'), lin('#0c0b0b'), dim(BLACK, .25)], pp, 50)
DUSK = np.array([.58, .012, .010, 1.])      # the shader burns this red low (look.js): the tail light by day. REDHI is the brake
SAT = lin('#101215'); NET = lin('#0b0c0e')
def tail(s, k):
    """A dark sheet from haunch to haunch with the light floating on it, a clean painted bar, and one dark field below with pipes, plate and air"""
    g, mt, SE = 'gloss', 'matte', s.k.SE; R_ = lambda P, *a, **q: s.reg('ring', [(SE - a_, h) for a_, h in P], *a, **q)
    R_([(-.3, .632), (.800, .632), (1.000, .668), (1.085, .722), (.985, .780), (.800, .812), (-.3, .822)], g, dim(INK, .55), [0, .10, .06, .03, .08, .1, 0], depth=.018, wall=INK); lightline(s, lambda x: .752 - .018 * _ss((x - .45) / .6), 1.010)
    R_([(.640, .05), (1.60, .05), (1.60, .545), (1.10, .535), (.760, .530), (.655, .530), (.640, .500)], mt, SAT, 0)                                  # the slim flank behind the wheel belongs to the dark lower part
    R_([(-.3, .362), (.548, .362), (.600, .402), (.606, .500), (.560, .534), (-.3, .534)], mt, SAT, [0, .05, .05, .05, .05, 0], depth=.022, wall=dim(SAT, 1.5))
    for a_ in (.300, .705): P = k.ring(np.array([(SE - a_, .563)])); lathe(s.m, g, [(-.002, .0098), (.0006, .0096), (.0010, .0086), (.0010, 0)], 16, [GAP, dim(PAINT, .8), PAINT], _frame(P[0], k.N(P)[0]), 30)      # parking sensors, flush
    s.gap('ring', [(SE - a_, h) for a_, h in ((.205, .5475), (.205, .5790), (.262, .5790), (.262, .5475), (.205, .5475))], .0022, smooth=False)      # the cover over the towing eye
    R_([(.075, .690), (.255, .690), (.255, .7015), (.075, .7015)], g, lin('#1f2428'), .004, depth=.022)      # the reversing lamp: a flush bar in the dark sheet, under the light, clear of the sticker on the left (src/stickers.js)
    R_([(-.3, .372), (.176, .372), (.176, .526), (-.3, .526)], mt, SAT, [0, .02, .02, 0], depth=.075, dirn=(0, 1, 0), wall=INK); pipes(s, .338, .456, .078, .016, SATIN)
def coupe(quick=False):
    k = Shell(); s = Draw(k); g, mt = 'gloss', 'matte'; SE = k.SE; m = s.m; v_ = lambda P: [(SE - a, h) for a, h in P]
    bot = _crv((0, .118), (1.3, .122), (SE - 1.9, .128), (SE - 1.38, .140), (SE - 1.18, .215), (SE - 1.0, .285), (SE - .80, .335), (SE - .62, .350), (SE, .350), g=.03)
    R_ = lambda P, *a, **q: s.reg('ring', P, *a, **q)
    # ---------- front
    X, H, _ = k.eye; Af = np.array([.17, 1., .23]); Af /= np.linalg.norm(Af); O = k.front([(X, H)])[0]; RL = .108
    tilt = _frame(O, Af); q = tilt(np.column_stack([np.zeros(56), *(RL * np.stack([np.cos(np.linspace(0, 2 * np.pi, 57)[:-1]), np.sin(np.linspace(0, 2 * np.pi, 57)[:-1])]))])); s.reg('front', q[:, [0, 2]], g, INK, 0, depth=.074, dirn=-Af, wall=INK, on='rt'); eclipse(m, _frame(O - Af * .004, Af), RL * .985, -1, True)
    R_([(-.3, .168), (.505, .168), (.560, .290), (.520, .318), (-.3, .318)], mt, MESH, [0, .02, .03, .02, 0], depth=.120, wall=CARBON)
    for h in (.218, .268): P, N = s.path('ring', [(0, h), (.522 + (h - .2) * .45, h)], smooth=False); s.bar(mt, P, N, .006, .04, -.030, CARBON, ends=False)
    R_([(.690, .190), (.985, .205), (.985, .395), (.900, .440), (.735, .420)], mt, MESH, [.02, .03, .03, .03, .03], depth=.095, wall=CARBON)
    for u in (.790, .885): P, N = s.path('ring', [(u, .195), (u + .012, .432)], smooth=False); s.bar(g, P, N, .006, .055, -.020, CARBON)
    R_([(-.3, .05), (-.3, .150), (.62, .150), (1.16, .156), (1.62, .172), (1.62, .05)], g, CARBON, 0)
    s.gap('top', [(x, float(ahead(f))) for x, f in ((0, 1.955), (.20, 1.940), (.35, 1.86), (.43, 1.72), (.470, 1.50), (.530, 1.30), (.620, 1.12))], .0044, depth=.007)
    s.reg('top', [(.145, 1.680), (.275, 1.645), (.355, 1.340), (.245, 1.340)], mt, MESH, [.02, .03, .02, .02], depth=.045, wall=INK)      # the air from the cooler leaves through the bonnet
    for i in range(4): f0 = 1.618 - i * .070; P, N = s.path('top', [(.168 + i * .026, f0), (.300 + i * .0186, f0 - .010)], smooth=False); s.bar(g, P, N, .030, .006, .000, CARBON)
    s.gap('ring', [(.668, .4715), (.95, .4715), (1.27, .4700)], .0044, smooth=False, depth=.007)      # nose and wing part under the lamp
    for a_ in (.300, .640): P = k.ring(np.array([(a_, .372)])); lathe(m, g, [(-.002, .0098), (.0006, .0096), (.0010, .0086), (.0010, 0)], 16, [GAP, dim(PAINT, .8), PAINT], _frame(P[0], k.N(P)[0]), 30)
    # ---------- flank
    skirt = lambda f: .185 + .035 * _ss((.2 - f) / .9)
    Xs_ = np.linspace(.93, -.86, 14); s.reg('side', [(x, .06) for x in (-.86, .93)] + [(x, float(skirt(x))) for x in Xs_], g, CARBON, 0)
    d1 = [(.575, float(skirt(.57)) + .012), (.600, .34), (.625, .55), (.634, .72), (.632, .800), (.622, .858)]; d2 = [(-.545, float(skirt(-.54)) + .012), (-.565, .34), (-.590, .55), (-.600, .74), (-.640, .85), (-.700, .912)]
    for q in (d1, d2): s.gap('side', q, .0046, on='rt', depth=.008)
    s.gap('side', [(x, float(skirt(x)) + .012) for x in np.linspace(.575, -.545, 12)], .0046, depth=.008)
    s.gap('ring', [(SE - 1.130, .632), (SE - 1.20, .628), (SE - 1.36, .622)], .0044, smooth=False, depth=.007)      # bumper and haunch part under the end of the lamp
    h0 = .742; s.reg('side', [(-.33, h0 - .012), (-.33, h0 + .010), (-.545, h0 + .018), (-.545, h0 - .004)], mt, GAP, .010); s.reg('side', [(-.334, h0 - .0085), (-.334, h0 + .0065), (-.541, h0 + .0145), (-.541, h0 - .0005)], g, PAINT, .008)
    # ---------- glasshouse
    zt = lambda f: float(np.interp(f, *ZT)); fs = np.linspace(1.04, -1.45, 70)
    lo = lambda f: float(np.interp(f, [-1.40, -.9, -.3, .7], [.985, .936, .890, .866]))
    roofl = []                                              # upper edge of the side windows: where the roof turns over
    for f in fs: h = np.linspace(lo(f) + .025, 1.29, 120); p = k.side(np.stack([np.full(120, f), h], 1)); n = k.N(p); i = int(np.argmax((n[:, 2] > .60 + .06 * _ss((f + .10) / .20)) | (p[:, 0] < .22))); roofl.append(h[i] if i else lo(f) + .03)
    roofl = gaussian_filter1d(np.array(roofl), 2); ZT = (fs[::-1], roofl[::-1])
    band = [(f, zt(f) - .004) for f in np.linspace(.96, -1.10, 32)] + [(-1.36, lo(-1.36) + .012)] + [(f, lo(f)) for f in np.linspace(-1.36, 1.02, 17)]
    P, N = s.path('side', [(f, lo(f) + .006) for f in np.linspace(.93, -1.035, 60)], smooth=False); i = _thin(P, N, .09, 4, False); s.bar(g, P[i], N[i], .0085, .006, .0035, lin('#5b6066'), lin('#1a1c1f'))      # a strip of dark satin metal along the foot of the windows
    # windscreen and the black band that ties it to the side windows
    xe = lambda f, d=0.: float(np.interp(f, *XE)) - d; F = np.linspace(1.13, -1.75, 80); Xs = []
    for f in F: x = np.linspace(.2, .85, 120); p = k.top(np.stack([x, np.full(120, f)], 1)); n = k.N(p); i = int(np.argmax(np.abs(n[:, 0]) > .52 + .10 * _ss((f + .02) / .20))); Xs.append(x[i])
    XE = (F[::-1], gaussian_filter1d(np.array(Xs), 2)[::-1])
    s.reg('top', [(-.3, 1.115), (.0, 1.115), (.30, 1.090), (.54, 1.025), (.712, .915), (.60, .10), (.50, -.10), (.40, -.135), (-.3, -.150)], g, INK, 0)
    s.reg('side', band, g, INK, 0, on='t')
    fb = np.linspace(1.00, .02, 20); xb = k.side(np.stack([fb, [lo(f) for f in fb]], 1))[:, 0]; s.reg('top', [(.35, 1.02), (.62, 1.00)] + list(zip(xb, fb)) + [(xe(.02) + .035, -.02), (xe(-.1) - .02, -.125), (.35, -.135)], g, INK, 0)      # the pillars belong to the glass: one dark visor
    s.reg('top', [(-.3, 1.065), (0, 1.065), (.30, 1.042), (.53, .978), (.672, .875)] + [(xe(f, .012), f) for f in np.linspace(.76, -.02, 10)] + [(.44, -.085), (-.3, -.105)], 'glass', GLASS, [0, 0, .1, .06, .05] + [0] * 9 + [.05, .05, 0], depth=.003)
    dl = [(f, zt(f) - .011) for f in np.linspace(.70, -.664, 18)] + [(-.690, lo(-.70) + .016)] + [(f, lo(f) + .016) for f in np.linspace(-.66, .70, 9)]; s.reg('side', dl, 'glass', GLASS, [.02] + [0] * 16 + [.02, .02] + [0] * 8 + [.03], on='t', depth=.003)
    s.reg('side', [(f, zt(f) - .014) for f in np.linspace(-.700, -.93, 6)] + [(-1.00, lo(-1.0) + .016), (-.726, lo(-.72) + .016)], 'glass', GLASS, .012, on='t', depth=.003)
    # a dark sheet: roof panel, rear window and the cover over the engine in one shape that narrows to the tail, with nothing on it
    rw = lambda d, a, b, n=10: [(xe(f, d), f) for f in np.linspace(a, b, n)]; sp = lambda f: float(np.interp(f, [-2.0, -1.5, -1.0, -.2], [.085, .072, .056, .050]))
    s.reg('top', [(-.3, -.16), (.40, -.145)] + [(xe(f, sp(f)), f) for f in np.linspace(-.17, -1.86, 24)] + [(.27, -1.915), (-.3, -1.920)], g, INK, [0, .03] + [0] * 23 + [.02, .03, 0], depth=.0015, wall=GAP)
    s.gap('top', [(0, -.905), (.30, -.900), (xe(-.88, .058), -.88)], .0046, on='t', smooth=False, depth=.006); s.gap('top', [(0, -.185), (xe(-.185, .06), -.180)], .0046, on='t', smooth=False, depth=.006)
    s.reg('top', [(-.3, -.940), (0, -.940), (.34, -.930)] + rw(.085, -.965, -1.52, 8) + [(-.3, -1.535)], 'glass', GLASS, [0, 0, .04] + [0] * 7 + [.02, 0], depth=.003)
    s.reg('top', [(xs_, f) for xs_, f in ((.330, -1.640), (.360, -1.640), (.360, -1.890), (.330, -1.890))], mt, GAP, .012, on='t', depth=.012)      # the slot in which the neck of the wing slides
    for x0_, x1_ in ((.3245, .3655),): P, N = s.path('top', rnd([(x0_, -1.634), (x1_, -1.634), (x1_, -1.896), (x0_, -1.896)], .010, 4), smooth=False); s.bar(mt, np.concatenate([P, P[:1]]), np.concatenate([N, N[:1]]), .0065, .003, .0018, SATIN, ends=False)      # and a frame round it
    # ---------- tail
    tail(s, k)
    # ---------- cut both charts
    for a, z, r in k.arch: s.R.append(Reg(circle((k.IX + math.pi / 2 * k.OF + k.IF - a, z), r, 56), None, None))
    dr, dt = s.outline(lambda u: bot(u)); s.seam_top = dt
    fl = np.linspace(-.520, .585, 28); door = [k.to_ring(np.stack([0 * fl + .8, fl, k.hl(fl) - d], 1)) for d in (-.004, .005, .016, .034, .075)]      # the mesh follows the line in the door, from gap to gap
    s.cut(k.ring, dr, s.R, lines=door, a=9.2, small=.012); val = []                                               # guide lines along the valley between cabin and haunch, so that the tight curve there is meshed cleanly
    for f in np.arange(.50, -1.70, -.045): x = np.linspace(.50, .84, 90); z = k.N(k.top(np.stack([x, np.full(90, f)], 1)))[:, 0]; val.append((x[int(np.argmax(np.diff(z) * -1))], f))
    val = np.array(val); val[:, 0] = gaussian_filter1d(val[:, 0], 1.5, mode='nearest'); s.val = val
    s.cut(k.top, dt, s.T, lines=[val + np.stack([c * .8 * k.ku(val[:, 1]), 0 * val[:, 1]], 1) for c in (-.9, -.45, 0, .45, 1)], a=9.0, small=.012)
    U = np.linspace(0, SE, 900); P = k.ring(np.stack([U, s.hs(U)], 1)); N = k.N(P); B = np.cross(N, np.gradient(P, axis=0)); B /= np.linalg.norm(B, axis=1)[:, None]; i = _thin(P, N, .10, 5, False); A, C, N = (P - N * .0015 + B * .007)[i], (P - N * .0015 - B * .007)[i], N[i]; eye = k.front([(X, H)])[0]; far = np.linalg.norm(P[i] - eye, axis=1) > RL + .012; ok_ = far[:-1] & far[1:]
    for t in ((A[:-1], C[:-1], C[1:]), (A[:-1], C[1:], A[1:])): s.m.add(g, np.stack(t, 1)[ok_], np.stack([N[:-1], N[:-1] if t[1] is not C[1:] else N[1:], N[1:]], 1)[ok_], PAINT)
    # ---------- arches
    ip = lambda *P: (lambda th: PchipInterpolator([p[0] for p in P], [p[1] for p in P])(th))
    arch(m, k, k.FA, k.FR, .371, -14, 196, ip((-14, .440), (10, .470), (40, .505), (68, .496), (90, .486), (112, .494), (140, .540), (170, .560), (196, .560)), ip((-14, .905), (20, .928), (60, .946), (120, .948), (170, .938), (196, .928)), lambda t: .040 * _ss((t - 128) / 30), 0, .52, roll=(5, 6, .022))
    arch(m, k, k.RA, k.RR, .394, -20, 166, ip((-20, .470), (5, .550), (35, .620), (62, .590), (90, .562), (115, .580), (140, .650), (170, .740)), ip((-20, .915), (15, .935), (60, .950), (110, .952), (170, .940)), lambda t: .022 * _ss((48 - t) / 30) + .010 * _ss((t - 134) / 24), 0, .56, nt=60, nv=14, roll=(5, 9, .040))
    # mirrors: a slim wing on a blade
    M = Mesh(); K = np.array([(.772, .505, .868, .150, .020), (.800, .500, .876, .140, .020), (.835, .492, .894, .128, .026), (.866, .486, .918, .124, .046), (.895, .482, .934, .126, .064), (.940, .478, .942, .126, .070), (.985, .472, .943, .112, .062), (1.006, .468, .942, .084, .044), (1.014, .465, .941, .040, .020)]); T = np.linspace(0, 1, 26); K = PchipInterpolator(np.linspace(0, 1, len(K)), K)(T); t = np.linspace(0, 2 * np.pi, 25)[:-1]; e = lambda v, p: np.sign(v) * np.abs(v) ** p
    Rg = np.stack([np.column_stack([np.full(24, x), f + cw / 2 * e(np.cos(t), .72) * np.where(np.cos(t) < 0, .86, 1.06), h + ch / 2 * e(np.sin(t), .80)]) for x, f, h, cw, ch in K]); Q = np.stack([Rg[:-1], np.roll(Rg, -1, 1)[:-1], np.roll(Rg, -1, 1)[1:], Rg[1:]], 2).reshape(-1, 4, 3); ctr = np.repeat(((K[1:, :3] + K[:-1, :3]) / 2), 24, 0); fl = (np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]) * (Q.mean(1) - ctr)).sum(1) < 0; Q[fl] = Q[fl][:, ::-1]; M.quads(g, Q, np.where((Q.mean(1)[:, 0] < .850)[:, None], INK[None], PAINT[None]), 60)
    c = np.array((.938, .478, .942)); y = c[1] - .0560; q = rnd([(c[0] - .056, c[2] - .024), (c[0] + .050, c[2] - .022), (c[0] + .054, c[2] + .023), (c[0] - .050, c[2] + .026)], .016, 4); ct = q.mean(0); M.tris(g, [[(ct[0], y, ct[1]), (p[0], y, p[1]), (n_[0], y, n_[1])] for p, n_ in zip(q, np.roll(q, -1, 0))], lin('#74838f'), 0)
    extrude(M, 'lamps', [(c[1] + .052, c[2] - .002), (c[1] + .0665, c[2] - .002), (c[1] + .0665, c[2] + .002), (c[1] + .052, c[2] + .002)], c[0] - .03, c[0] + .040, AMBER, 0); s.m.merge(M)
    _sheet(m, mt, np.array([[[x, -1.600, h] for h in (.436, .560)] for x in (.555, .700, .860)]), dim(BLACK, .4), out=(0, -1., 0), two=True)      # closes the slit between the wheel well and the step of the flank
    # ---------- floor and diffuser
    U = np.linspace(0, SE, 260); P = k.ring(np.stack([U, bot(U)], 1)); P[:, 2] += .001; P[0, 0] = P[-1, 0] = 0
    for a, z, r in k.arch: q = np.sqrt(r ** 2 - (z - .125) ** 2); w = np.abs(P[:, 1] - a) < q; P[w, 0] = .50
    P = P[P[:, 1] > -1.62]; P = P[:np.argmin(P[:, 1]) + 1]; C = P * [0, 1, 1]; Qf = np.stack([C[:-1], P[:-1], P[1:], C[1:]], 1); m.quads(mt, np.concatenate([Qf, Qf[:, ::-1] + [0, 0, .003]]), dim(BLACK, .7), 0)
    X_ = np.linspace(0, .596, 11); fe = -2.142 + .030 * (X_ / .596) ** 2 + .085 * (X_ / .596) ** 6; hu = .366; top = np.stack([np.stack([X_, fe + .20, 0 * X_ + hu - .012], 1), np.stack([X_, fe + .02, 0 * X_ + hu], 1), np.stack([X_, fe, 0 * X_ + hu - .004], 1)], 1); _sheet(m, mt, top, SAT, out=(0, 0, 1.)); lo = top[:, 2] - [0, 0, .014]; _sheet(m, mt, np.stack([top[:, 2], lo], 1), dim(SAT, 1.6), out=(0, -1., 0)); _sheet(m, mt, np.stack([lo, np.stack([X_, 0 * X_ - 1.95, 0 * X_ + .268], 1), np.stack([X_, 0 * X_ - 1.48, 0 * X_ + .127], 1)], 1), dim(SAT, .7), out=(0, -.3, -1.))      # a ramp that ends in one long clean edge; nothing hangs out behind it
    U = np.linspace(SE - 1.62, SE - .60, 26); hi = k.ring(np.stack([U, bot(U)], 1)) + [0, 0, .004]; lo = np.stack([np.minimum(.500, hi[:, 0] - .060), hi[:, 1], np.interp(hi[:, 1], [-2.115, -1.95, -1.60, -1.50], [.352, .268, .150, .129])], 1); _sheet(m, mt, np.stack([lo, hi], 1), dim(SAT, .7), out=(0, 0, -1.), two=True)      # closes the side between ramp and flank
    # the edge of the tail: a thin satin blade let into the lip from haunch to haunch
    X_ = np.linspace(0, .775, 27); L = []
    for x in X_: f_ = np.linspace(-2.05, -2.32, 109); z = k.top(np.stack([np.full(109, x), f_], 1))[:, 2]; ok = np.abs(k.F(np.stack([np.full(109, x), f_, z], 1))) < 1e-3; n_ = k.N(np.stack([np.full(109, x), f_, z], 1))[:, 2]; ok &= n_ > .72; i = int(np.flatnonzero(ok)[-1]) if ok.any() else 0; L.append((f_[i], z[i]))
    L = np.array(L); g_ = X_ < .64; f_, h_ = [np.polyval(np.polyfit(X_[g_] ** 2, L[g_, j], 3), X_ ** 2) for j in (0, 1)]; fo = 1 - _ss((X_ - .40) / .34); wide = X_ <= .741; X_, f_, h_, fo = X_[wide], f_[wide], h_[wide], fo[wide]      # an even curve through the edge as found: nothing waves
    sk_ = lambda df: k.top(np.stack([X_, f_ + df], 1)); e_ = f_ - .002 - .026 * fo; top_ = h_ - .002 + .008 * fo; t_ = .0008 + .0072 * fo; at_ = lambda f__, h__: np.stack([X_, f__, h__], 1)
    wd = .12 + .88 * fo; B_ = sk_(.060 * wd) + [0, 0, .0012]; M_ = sk_(.028 * wd); M_[:, 2] = np.maximum(M_[:, 2] + .0020, h_ * .5 + top_ * .5); F_ = at_(e_ + .006, top_); E_ = at_(e_, top_ - t_ * .30); E2 = at_(e_, top_ - t_ * .75); G_ = at_(e_ + .005 * wd, top_ - t_); I_ = at_(f_ + .034 * wd, h_ - .030 * wd)
    _sheet(m, mt, np.stack([B_, M_, F_], 1), SAT, out=(0, 0, 1.)); _sheet(m, mt, np.stack([F_, E_, E2, G_], 1), dim(SAT, 1.9), out=(0, -1., 0)); _sheet(m, mt, np.stack([G_, I_], 1), dim(SAT, .8), out=(0, -.3, -1.)); m.quads(mt, np.stack([B_[:-1], B_[1:], B_[1:] - [0, 0, .004], B_[:-1] - [0, 0, .004]], 1), dim(SAT, .6), 40)
    # splitter: a flat blade that follows the nose, and two dive planes a side
    def blade(U, h, reach, t, col, curl=0., up=0.):
        P = k.ring(np.stack([U, h], 1)); N = k.N(P); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1)[:, None]; A = P - N * .02; B = P + N * reach[:, None] * .75 + np.array([0, 0, 1.]) * curl * .35 * np.ones((len(U), 1)); C = P + N * reach[:, None] + np.stack([0 * U, 0 * U, curl * np.ones(len(U))], 1); T = np.array([0, 0, t]); S = lambda *L: np.stack(L, 1)
        _sheet(m, mt, S(A, B, C), col, out=(0, 0, 1.)); _sheet(m, mt, S(A - T, B - T, C - T), col, out=(0, 0, -1.)); m.quads(mt, np.concatenate([np.stack([C[:-1], (C - T)[:-1], (C - T)[1:], C[1:]], 1)]), col, 40); m.quads(mt, np.concatenate([np.stack([C[1:], (C - T)[1:], (C - T)[:-1], C[:-1]], 1)]), col, 40)
        for i in (0, -1): Q = [A[i], C[i], C[i] - T, A[i] - T]; m.quads(mt, [Q, Q[::-1]], col, 0)
    U = np.linspace(0, 1.36, 30); blade(U, 0 * U + .122, .070 + .012 * _ss((U - .5) / .4) - .055 * _ss((U - 1.12) / .24), .014, CARBON)
    for h, L in ((.300, .072), (.420, .058)): U = np.linspace(.955, 1.175, 12); w = (U - U[0]) / (U[-1] - U[0]); blade(U, h + .062 * w ** 1.3, L * (.35 + .65 * np.sin(np.clip(w * 1.25, 0, 1) * np.pi / 2)), .005, CARBON, .018)
    # sill blade with an upright flap before the rear wheel
    fs_ = np.linspace(.850, -.740, 14); xs_ = k.side(np.stack([fs_, 0 * fs_ + .165], 1))[:, 0]; xo = .895 + .022 * _ss((.3 - fs_) / 1.0); P = lambda h: np.stack([np.stack([xs_ - .02, fs_, 0 * fs_ + h], 1), np.stack([xo, fs_, 0 * fs_ + h], 1)], 1); _sheet(m, mt, P(.150), CARBON, out=(0, 0, 1.)); _sheet(m, mt, P(.136), CARBON, out=(0, 0, -1.)); m.quads(mt, [[(xo[i], fs_[i], .136), (xo[i], fs_[i], .150), (xo[i + 1], fs_[i + 1], .150), (xo[i + 1], fs_[i + 1], .136)] for i in range(13)], CARBON, 40)
    extrude(m, mt, rnd([(-.500, .148), (-.735, .148), (-.735, .275), (-.690, .285), (-.600, .190)], [0, 0, .01, .01, .05], 3), .908, .915, CARBON, 0)
    wing(m, k)
    details(s)
    k2 = Mesh(); both(k2, m); s.m = m = k2; loose(m, k); os.environ['PLATES'] = '1'; P_ = Mesh(); cars.mplate(P_, 0, 0, -1, 2, '0SFA000'); del os.environ['PLATES']; y_ = float(k.ring(np.array([[SE, .450]]))[0, 1]) + .024; m.merge(P_, lambda P: rot('x', 8)(P) + np.array([0, y_ - .006, .441]))
    for x_ in (-.070, .070): cbox(m, g, (x_, y_ + .006, .5300), (.046, .022, .010), INK, .003); m.quads('lamps', [[(x_ - .017, y_ - .002, .5248), (x_ + .017, y_ - .002, .5248), (x_ + .017, y_ + .014, .5248), (x_ - .017, y_ + .014, .5248)][::-1]], lin('#cfd4d6'), 0)      # what lights the plate at night
    if not quick: coupe_cabin(s, m)
    for a, x, r, w, ds, ca in ((k.FA, WX[0], k.FR, .255, .60, -1.25), (k.RA, WX[1], k.RR, .315, .55, 1.25)):
        W, xd = rim(r, w, (.070, .086)[r == k.RR], ds)
        W.p = {q: [(P, N, np.concatenate([C[..., :3], np.where(C[..., 3:] > .5, 1, np.where(np.abs(C[..., :3] / np.maximum(NIGHT[:3], 1e-9) - 1).max(-1, keepdims=True) < .3, 0, 51 / 255))], -1)) for P, N, C in L] for q, L in W.p.items()}      # alpha tells the shader: 1 the rim's colour, 0 black lacquer, .2 rubber, iron and bare metal
        W2 = Mesh(); W2.merge(W); W2.merge(coupe_caliper(r, ds, ca, xd)); both(m, (lambda o: (o.merge(W2, shift((x, a, r))), o)[1])(Mesh()))
    return m
def details(s):
    """On both sides: pins that hold the bonnet, a lashing eye in the sill"""
    k, m = s.k, s.m
    for x, f in ((.345, float(ahead(1.790))),): P = k.top([(x, f)])[0]; lathe(m, 'gloss', [(-.002, .021), (.003, .020), (.003, .009), (.012, .008), (.012, 0)], 14, [SATIN, SATIN, STEEL, STEEL], _frame(P, k.N(P[None])[0], (0, 1, 0)), 40)
def loose(m, k):
    """What there is only one of: the wiper"""
    T = np.linspace(0, 1, 9); P = k.top(np.stack([-.50 + .74 * T, 1.020 - .055 * np.sin(np.pi * T) + .035 * T], 1)); N = k.N(P); tube(m, 'matte', P + N * .012, .0055, BLACK, 4, False); tube(m, 'matte', [P[0] + N[0] * .004 + [.02, .045, 0], P[2] + N[2] * .028, P[5] + N[5] * .020], [.010, .008, .005], BLACK, 5, False)
def dust(m):
    """A dry film of road dust low on the paint, thicker behind the wheels, in clouds: the paint gives way to the colour of the road (alpha below 1), never by much. The shader starts to see it at .9 (look.js: lkPaint), so more than a sixth would stand out as a brown patch with an edge."""
    rg = np.random.default_rng(5); K = rg.normal(size=(9, 3)) * [5, 5, 9]; ph = rg.uniform(0, 6.28, 9)
    for i, (P, N, C) in enumerate(m.p['gloss']):
        paint = C[..., 3] > .99; x, f, h = np.abs(P[..., 0]), P[..., 1], P[..., 2]; n = np.mean(np.sin(P @ K.T + ph), -1) * 1.4 + .5; near = np.maximum.reduce([np.exp(-((f - a + .55) / .30) ** 2) for a in (Shell.FA, Shell.RA)])
        k = paint * _ss((.33 + .16 * near + .04 * np.clip(n, 0, 1) - h) / .30) * (.75 + .25 * np.clip(n, 0, 1)) * (np.abs(f) < 2.05); C = C.copy(); C[..., 3] = np.where(paint, 1 - .155 * k, C[..., 3]); C[..., :3] *= 1 - k[..., None] * (1 - np.array([.80, .72, .62])); m.p['gloss'][i] = (P, N, C)
def wing(m, k):
    """A big wing, one slim blade with a gentle bow, hung from above on two necks that slide in and out of the deck; small plain side plates. It moves in the game (main.js: spoiler):
    'neck' goes up and down, 'blade' with it and about the pins at the ends of the necks. Drawn here as it stands at speed; the lamp in its rear edge is marked by its alpha (look.js)."""
    g, nk = 'blade', 'neck'; W = .930; h1, bow, c0, c1, f1 = 1.180, .080, .285, .195, -1.985; X = np.linspace(0, W, 17); q = X / W; h0 = h1 - bow * q ** 2.2; f0 = f1 - .045 * q ** 2; ch = c0 + (c1 - c0) * q ** 1.6
    def foil(sc, th, camb, aoa, f_, h_, col, nn=11):
        t = (1 - np.cos(np.linspace(0, np.pi, nn))) / 2; y = 5 * th * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1015 * t ** 4); cm = -camb * 4 * t * (1 - t); up = np.stack([t, cm + y], 1)[::-1]; lo = np.stack([t, cm - y], 1)[1:]; Q = np.concatenate([up, lo]); a = math.radians(aoa); Q = np.stack([-(Q[:, 0] * math.cos(a) + Q[:, 1] * -math.sin(a)), Q[:, 0] * math.sin(a) + Q[:, 1] * math.cos(a)], 1)
        P = np.stack([np.column_stack([np.full(len(Q), x), f + Q[:, 0] * c, h + Q[:, 1] * c]) for x, f, h, c in zip(X, f_, h_, sc)]); ce = P.mean(1, keepdims=True); _sheet(m, g, P, col, out=lambda P_: P_ - ce); return P
    P = foil(ch, .070, .060, 9, f0, h0, CARBON); _sheet(m, g, P[:, [0, -1]], CARBON, out=(0, -1., 0))
    T = P[:, 0]; i = X <= .27; m.quads('third', [[a + [0, -.003, .001], b + [0, -.003, .001], b + [0, .004, -.013], a + [0, .004, -.013]] for a, b in zip(T[i][:-1], T[i][1:])], REDHI, 0); m.quads('third', [[a + [0, .004, -.013], b + [0, .004, -.013], b + [0, -.003, .001], a + [0, -.003, .001]] for a, b in zip(T[i][:-1], T[i][1:])], REDLO, 0)      # the third brake lamp, along the wing's rear edge
    E = P[-1]; e0, e1 = E[:, 1].max(), E[:, 1].min(); hh = float(E[:, 2].mean()); extrude(m, g, rnd([(e0 + .004, hh - .018), (e0 - .030, hh + .012), (e1 - .030, hh + .046), (e1 - .040, hh + .010), (e1 + .030, hh - .052), (e0 - .060, hh - .050)], [.012, .02, .008, .012, .03, .03], 4), W - .001, W + .006, CARBON, 20); q_ = rnd([(e0 - .004, hh - .018), (e0 - .032, hh + .005), (e1 - .024, hh + .036), (e1 - .030, hh + .006), (e1 + .034, hh - .044), (e0 - .062, hh - .043)], [.010, .018, .008, .012, .03, .03], 4); extrude(m, g, q_, W + .005, W + .0085, dim(CARBON, 1.5), 20)      # side plates: small, swept back
    xm = .345; fa, ha, ca = [float(np.interp(xm, X, v)) for v in (f0, h0, ch)]; fp, hp = fa - .30 * ca, ha + .30 * ca * math.sin(math.radians(9)) + .016; print('wing pin, model frame: y %.3f z %.3f' % (hp, -fp))
    a = spl([(-1.600, .690), (-1.640, .800), (-1.735, .930), (-1.830, 1.060), (fa + .070, ha + .022), (fa - .008, ha + .046), (fp - .012, hp + .015)], 18); b = spl([(-1.800, .690), (-1.830, .780), (-1.870, .910), (-1.915, 1.020), (fa + .024, ha - .004), (fa - .016, ha + .026), (fp - .012, hp - .012)], 18); extrude(m, nk, np.concatenate([a, b[::-1]]), xm - .007, xm + .007, CARBON, 40)
    lathe(m, nk, [(-.0135, 0), (-.0135, .011), (-.012, .0125), (.012, .0125), (.0135, .011), (.0135, 0)], 18, [SATIN, SATIN, CARBON, SATIN, SATIN], shift((xm, fp, hp)), 30)

# ---------------------------------------------------------------- inside
def coupe_seat(m, c, xf):
    """Sports seat: a hard shell with a one-piece back, side wings, quilted centre and two belt slots."""
    x, f, h = c; p = 'matte'; dk, md, st = lin('#1d1f22'), lin('#33363b'), CALIPER; back = lambda P: xf(rot('x', 19, (x, f - .235, h))(P)); r = lambda P: xf(P)
    wing = lambda X: X * np.stack([1 - .30 * _ss((X[:, 2] - .15) / .75), np.ones(len(X)), np.ones(len(X))], 1) + np.stack([0 * X[:, 0], .55 * np.abs(X[:, 0]) ** 2.4 * (1 - .75 * _ss((X[:, 2] - .1) / .6)), 0 * X[:, 0]], 1)
    blob(m, p, (x, f - .245, h + .375), (.50, .135, .86), dk, .42, 16, 10, back, wing); blob(m, p, (x, f - .222, h + .33), (.27, .125, .60), md, .35, 12, 8, back); blob(m, p, (x, f - .222, h + .70), (.20, .125, .12), md, .45, 10, 6, back)
    seat_ = lambda X: X + np.stack([0 * X[:, 0], 0 * X[:, 0], .55 * np.abs(X[:, 0]) ** 2.6], 1); blob(m, p, (x, f + .02, h - .045), (.51, .56, .15), dk, .42, 14, 6, r, seat_); blob(m, p, (x, f + .03, h - .020), (.29, .50, .13), md, .35, 12, 6, r)
    for s_ in (-1, 1): cbox(m, p, (x + s_ * .055, f - .245, h + .615), (.060, .150, .022), lin('#0a0a0b'), .006, back); tube(m, p, [back(np.array([[x + s_ * .155, f - .150, h + z]]))[0] for z in (.10, .30, .50)], .0035, st, 4, False)
    cbox(m, p, (x, f, h - .165), (.40, .46, .09), BLACK, .02, r)
def coupe_cabin(s, m):
    """Two seats and two small ones, a thin wing of a dash with a curved display, a flat-bottomed wheel. The points the game turns things about stay as they were."""
    k = s.k; mt, g = 'matte', 'gloss'; dk, md, al = lin('#1a1c1f'), lin('#2c2f33'), lin('#8d9196'); two = lambda p, Q, c: m.quads(p, [q for a in Q for q in (a, a[::-1])], c, 0)
    # inside of roof and pillars: the skin again, set in and turned round
    d2 = Draw.__new__(Draw); d2.__dict__.update(s.__dict__); d2.m = Mesh(); E = s.seam_top; no = [Reg(r.poly, 'glass', r.col) for r in s.T if r.part == 'glass']; d2.cut(k.top, E, no, a=14, big=.2, small=.05, keep=lambda c: (c[:, 2] > np.interp(c[:, 1], [-1.4, -.9, -.3, .7], [.985, .936, .890, .866]) + .002) & (c[:, 1] < 1.10) & ((c[:, 1] < .50) | (c[:, 0] > .60)) & (c[:, 1] > -1.60)); both(m, d2.m)
    cbox(m, mt, (0, -.40, .235), (1.50, 2.2, .03), dk, 0)
    # dash: a thin upper wing, a light line, a lower shelf
    top = rnd([(.335, .786), (.350, .764), (.56, .735), (.80, .735), (.80, .822), (.62, .832), (.43, .818)], .012, 3); extrude(m, mt, top, -.735, .735, dk, 40); extrude(m, mt, rnd([(.420, .748), (.440, .690), (.60, .655), (.80, .655), (.80, .75), (.50, .75)], .012, 3), -.735, .735, md, 40)
    for x0, x1 in ((-.735, -.615), (-.12, .735)): two('lamps', [[(x0, .372, .7575), (x1, .372, .7575), (x1, .374, .7545), (x0, .374, .7545)]], lin('#ff9a62'))
    extrude(m, mt, [(.60, .24), (.60, .70), (.80, .70), (.80, .24)], -.735, .735, dk, 0)
    # trims that close the gap from the dash to the foot of the screen and from the doors to the glass
    x_ = np.linspace(0, .70, 15); A = k.top(np.stack([x_, 1.090 - .40 * x_ ** 2.2], 1)) - [0, .002, .004]; B = np.column_stack([x_, np.full(15, .60), np.full(15, .832)]); B[:, 1] = np.minimum(B[:, 1], A[:, 1] - .02); q = Mesh(); q.quads(mt, np.stack([A[:-1], B[:-1], B[1:], A[1:]], 1), dk, 40)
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
        cbox(m, mt, (s_ * .743, .02, .545), (.028, 1.40, .60), dk, .008); cbox(m, mt, (s_ * .743, .78, .480), (.028, .14, .47), dk, 0); cbox(m, mt, (s_ * .725, -.16, .600), (.075, .70, .050), md, .015); cbox(m, mt, (s_ * .748, .10, .745), (.010, .62, .012), al, .003); two('lamps', [[(s_ * .7485, .42, .726), (s_ * .7485, -.30, .726), (s_ * .7485, -.30, .7235), (s_ * .7485, .42, .7235)]], lin('#ff9a62'))
        coupe_seat(m, (s_ * .36, -.42, .400), lambda P: P)
        blob(m, mt, (s_ * .30, -1.02, .50), (.44, .42, .14), dk, .4, 12, 6); blob(m, mt, (s_ * .28, -1.24, .72), (.40, .12, .44), md, .4, 12, 6, rot('x', 20, (0, -1.24, .72)))
    cbox(m, mt, (0, -1.45, .905), (1.02, .34, .02), dk, .01); cbox(m, g, (0, -.02, 1.150), (.215, .022, .046), INK, .010)
    P_ = Mesh(); person(P_, (0, 0, 0), grip=(.185, .535, .345), move=True); hr = lin('#1c1613'); blob(P_, mt, (0, -.080, .790), (.178, .205, .150), hr, .9, 16, 9); cbox(P_, g, (0, .036, .728), (.128, .020, .036), INK, .008); [cbox(P_, g, (e * .073, -.010, .732), (.006, .10, .008), INK, .002) for e in (-1, 1)]; m.merge(P_, lambda P: P * .90 + np.array([-.36, -.43, .420]))
def main():
    quick = 'QUICK' in os.environ; m = coupe(quick)
    if not quick:
        W = Mesh(); W.p['wheels'] = [(P + [0, 0, 9.], N, C) for P, N, C in m.p['wheels']]; bake(W, .75, rays=40, reach=.10, even=True); bake(m, .7, rays=40, reach=.55, skip=('glass', 'wheels', 'caliper', 'lamps', 'brake', 'third', 'needle0', 'needle1', 'needle2')); m.p['wheels'] = [(P - [0, 0, 9.], N, C) for P, N, C in W.p['wheels']]
    dust(m); m.p['blade'] = [(P, N, C * [1, 1, 1, 0] + [0, 0, 0, 51 / 255]) for P, N, C in m.p['blade']]; m.p['blade'].extend((P, N, C * [1, 1, 1, 0] + [0, 0, 0, 26 / 255]) for P, N, C in m.p.pop('third')); os.makedirs(cars.OUT, exist_ok=True)      # the wing in satin: lacquered it was a white bar of sky across the black car
    write(m, os.path.join(cars.OUT, 'coupe.glb'), order=('gloss', 'matte', 'wheels', 'glass', 'lamps', 'brake', 'caliper', 'blade', 'neck', 'steer', 'arm0', 'arm1', 'needle0', 'needle1', 'needle2'), fine=('gloss', 'blade', 'neck'), grain=8192)      # the player's paint is looked at closely: full normals
if __name__ == '__main__': main()      # then: node models/seams.js (thin lines that crawled)
