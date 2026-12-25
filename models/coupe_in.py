"""What lies behind the panels of the player's car, seen only once something is broken -> cars/coupe_in.glb. Our own design, like the car (coupe.py).
Usage: python3 coupe_in.py      CARS_OUT picks the folder.

In front: a light metal beam on two crash boxes with foam before it, three coolers (the outer two stand in the corners), the frame of the bonnet's lock, inner wings with the tops of the
springs, a tub for luggage, lamp buckets, hoses and looms. Behind: beam, silencer, the end of the engine with its two fans, hoses. At the doors: pillars with hinges and lock, a bar
against side impact. Everything is kept two centimetres inside the skin (tuck). Nodes: 'inner' stays on the car, the others go with the part they are named after (wreck.js: read)."""
import os, math
import numpy as np
import cars
from cars import Mesh, lin, dim, cbox, lathe, tube, extrude, both, rot, shift, bake, write, rnd
from coupe import Shell, _frame, _sheet
K = Shell(); INSIDE = .020
ECOAT, BODY, ALU, FOAM, BLACK_, RUBBER = lin('#3b3f40'), lin('#15171b'), lin('#a4a8ac'), lin('#46484a'), lin('#16181a'), lin('#1a1b1c')
CORE, FIN, STEEL_, HOT, ORANGE, COPPER = lin('#2a2c2e'), lin('#8f9498'), lin('#7d7a75'), lin('#6a5f55'), lin('#c8641c'), lin('#b9bdc0')
def tuck(P, by=INSIDE):
    """Points that would come through the skin are drawn in along its normal"""
    Q = np.asarray(P, float).reshape(-1, 3).copy()
    for _ in range(4): f = K.F(Q); i = f > -by; Q[i] -= K.N(Q[i]) * (f[i] + by)[:, None] * 1.02
    return Q.reshape(np.shape(P))
def cooler(m, c, w, h, yaw, tilt=0.):
    """A flat cooler: tanks at both ends, a core of fins between, a frame round it"""
    xf = lambda P: rot('h', yaw, c)(rot('x', tilt, c)(np.asarray(P, float) + np.array(c, float))); p = 'inner'; n = 13
    cbox(m, p, (0, 0, 0), (w, .034, h), CORE, .002, xf)
    for i in range(n): z = -h / 2 + (i + .5) * h / n; cbox(m, p, (0, .001, z), (w * .97, .040, h / n * .34), FIN, 0, xf)
    for s in (-1, 1): cbox(m, p, (s * (w / 2 + .014), 0, 0), (.030, .052, h + .02), BLACK_, .006, xf); cbox(m, p, (0, 0, s * (h / 2 + .008)), (w, .046, .012), ALU, .002, xf)
def hose(m, P, r=.017, col=RUBBER, n=8): tube(m, 'inner', cars.spl(P, 9), r, col, n, False)
def front(m):
    p = 'inner'; x = np.linspace(0, .66, 9); f = 2.045 - .30 * (x / .66) ** 2.4 * .55
    def bar(h0, h1, a, b, col, part=p):          # a beam that follows the nose: faces before, above, below
        A = np.stack([x, f + a, 0 * x + h0], 1); B = np.stack([x, f + a, 0 * x + h1], 1); C = np.stack([x, f + b, 0 * x + h1], 1); D = np.stack([x, f + b, 0 * x + h0], 1)
        for P, Q, o in ((A, B, (0, 1., 0)), (B, C, (0, 0, 1.)), (D, A, (0, 0, -1.)), (C, D, (0, -1., 0))): _sheet(m, part, np.stack([P, Q], 1), col, out=o)
        m.quads(part, [[A[-1], B[-1], C[-1], D[-1]], [D[-1], C[-1], B[-1], A[-1]]], col, 0)
    bar(.385, .485, -.060, -.115, ALU); bar(.408, .462, -.056, -.062, dim(ALU, .55)); bar(.395, .475, .0, -.056, FOAM)      # the beam with a groove, foam before it
    cbox(m, p, (.43, 1.79, .435), (.085, .26, .095), dim(ALU, .8), .006); [cbox(m, p, (.43, 1.79 + d, .435), (.093, .012, .103), dim(ALU, .55), 0) for d in (-.08, -.02, .04)]      # crash box with its beads
    cbox(m, p, (.43, 1.34, .425), (.075, .66, .115), ECOAT, .006); cbox(m, p, (.43, 1.655, .435), (.13, .014, .15), ECOAT, 0)
    cooler(m, (.70, 1.76, .312), .24, .20, -34, 6)
    hose(m, [(.60, 1.70, .39), (.55, 1.62, .42), (.50, 1.50, .36), (.47, 1.2, .30)]); hose(m, [(.62, 1.68, .23), (.56, 1.60, .22), (.52, 1.45, .24), (.49, 1.2, .25)])
    # inner wing, top of the spring, tub
    ff = np.linspace(.95, 1.86, 9); zt = np.interp(ff, [.95, 1.3, 1.6, 1.86], [.770, .735, .640, .560]); xi = np.interp(ff, [.95, 1.3, 1.86], [.60, .52, .47]); _sheet(m, p, np.stack([np.stack([xi, ff, zt], 1), np.stack([xi - .015, ff, 0 * ff + .30], 1)], 1), ECOAT, out=(1., 0, 0), two=True)
    xo = np.interp(ff, [.95, 1.3, 1.6, 1.86], [.700, .700, .66, .62]); _sheet(m, p, np.stack([np.stack([xi, ff, zt], 1), np.stack([xo, ff, zt - .012], 1)], 1), dim(ECOAT, .9), out=(0, 0, 1.), two=True)      # the rail the wing is bolted to
    for a in (1.05, 1.22, 1.45, 1.62): lathe(m, p, [(0, .009), (.007, .008), (.007, 0)], 6, ALU, _frame((float(np.interp(a, ff, xo)) - .03, a, float(np.interp(a, ff, zt)) - .004), (0, 0, 1.), (0, 1., 0)), 0)
    top = _frame((.555, K.FA, .60), (0, 0, 1.), (0, 1., 0)); lathe(m, p, [(-.10, .105), (.02, .098), (.055, .080), (.060, .045), (.066, .040), (.070, .020), (.070, 0)], 22, [ECOAT, ECOAT, ECOAT, dim(ECOAT, .6), STEEL_, STEEL_], top, 40)
    for i in range(3): t = i * 2.094 + .4; lathe(m, p, [(.058, .010), (.070, .009), (.070, 0)], 6, ALU, lambda P, t=t: top(np.asarray(P) + [0, .062 * math.cos(t), .062 * math.sin(t)]), 0)
    tf = np.linspace(1.03, 1.74, 6); tw = np.interp(tf, [1.03, 1.74], [.47, .37]); td = np.interp(tf, [1.03, 1.12, 1.6, 1.74], [.50, .30, .30, .44]); th = np.interp(tf, [1.03, 1.3, 1.74], [.735, .690, .585])
    _sheet(m, p, np.stack([np.stack([0 * tf, tf, td], 1), np.stack([tw - .04, tf, td], 1), np.stack([tw, tf, td + .05], 1), np.stack([tw + .01, tf, th], 1), np.stack([tw + .05, tf, th + .004], 1)], 1), BLACK_, out=(0, 0, 1.), two=True)
    for a, s in ((1.03, 1), (1.74, -1)): t_ = float(np.interp(a, tf, tw)); m.quads(p, [q for q in ([(0, a, .30), (t_, a, .30), (t_ + .01, a, float(np.interp(a, tf, th))), (0, a, float(np.interp(a, tf, th)))],) for q in (q, q[::-1])], BLACK_, 0)
    # the frame of the lock across the front, bucket and loom of the lamp, bulkhead
    xl = np.linspace(0, .50, 6); fl = 1.985 - .10 * (xl / .5) ** 2; L = np.stack([xl, fl, .592 - .03 * (xl / .5) ** 2], 1); _sheet(m, p, np.stack([L, L - [0, .055, 0]], 1), ECOAT, out=(0, 0, 1.), two=True); _sheet(m, p, np.stack([L, L - [0, .004, .055]], 1), ECOAT, out=(0, 1., 0), two=True); cbox(m, p, (0, 1.955, .600), (.075, .05, .022), STEEL_, .003); tube(m, p, [(-.012, 1.945, .612), (0, 1.946, .628), (.012, 1.947, .612)], .0035, COPPER, 5, False)
    X, H, _ = K.eye; Af = np.array([.17, 1., .23]); Af /= np.linalg.norm(Af); O = K.front([(X, H)])[0] - Af * .10; c = _frame(O, Af); lathe(m, p, [(.02, .104), (-.05, .098), (-.085, .070), (-.090, .030), (-.090, 0)], 26, [BLACK_, dim(BLACK_, .8), dim(BLACK_, .7), dim(BLACK_, .7)], c, 40); lathe(m, p, [(-.090, 0), (-.090, .030), (-.085, .070), (-.05, .098), (.02, .104)], 26, BLACK_, c, 40); cbox(m, p, (-.074, .02, .01), (.020, .036, .022), lin('#54575a'), .002, c)
    hose(m, [c(np.array([[-.07, .02, .01]]))[0], (.60, 1.90, .57), (.56, 1.80, .52), (.50, 1.72, .50)], .0065, RUBBER, 5); hose(m, [c(np.array([[-.07, .03, .0]]))[0], (.62, 1.86, .50), (.54, 1.82, .46), (.46, 1.88, .47)], .004, ORANGE, 5)
    m.quads(p, [q for q in ([(0, .955, .22), (.70, .955, .22), (.70, .955, .80), (0, .955, .80)],) for q in (q, q[::-1])], dim(ECOAT, .8), 0)
def once_front(m):
    cooler(m, (0, 1.885, .245), .80, .135, 0, 14); hose(m, [(-.40, 1.86, .28), (-.47, 1.74, .33), (-.48, 1.5, .30)]); hose(m, [(.40, 1.86, .28), (.48, 1.74, .34), (.50, 1.5, .33)])
    lathe(m, 'inner', [(-.02, .036), (.012, .040), (.020, .030), (.022, 0)], 16, [BLACK_, STEEL_, BLACK_], _frame((-.22, 1.90, .53), (0, 1., -.2)), 40); hose(m, [(-.62, 1.60, .55), (-.30, 1.80, .555), (.25, 1.82, .55), (.60, 1.62, .55)], .007, RUBBER, 5); hose(m, [(.30, 1.80, .52), (.18, 1.86, .50), (-.05, 1.88, .53), (-.25, 1.84, .51)], .009, ORANGE, 6)
def rear(m):
    p = 'inner'; x = np.linspace(0, .66, 8); f = -2.075 + .10 * (x / .66) ** 2.2; A = lambda d, h: np.stack([x, f + d, 0 * x + h], 1)
    for P, Q, o in ((A(0, .545), A(0, .615), (0, -1., 0)), (A(0, .615), A(.05, .615), (0, 0, 1.)), (A(.05, .545), A(0, .545), (0, 0, -1.))): _sheet(m, p, np.stack([P, Q], 1), ALU, out=o, two=True)
    cbox(m, p, (.44, -1.90, .58), (.08, .24, .09), ECOAT, .005)
    ff = np.linspace(-1.60, -2.06, 5); _sheet(m, p, np.stack([np.stack([0 * ff + .60, ff, np.interp(ff, [-2.06, -1.6], [.70, .74])], 1), np.stack([0 * ff + .60, ff, 0 * ff + .36], 1)], 1), ECOAT, out=(1., 0, 0), two=True)
    xx = np.linspace(0, .70, 5); _sheet(m, p, np.stack([np.stack([xx, 0 * xx - 2.055, 0 * xx + .775], 1), np.stack([xx, 0 * xx - 2.055, 0 * xx + .60], 1)], 1), ECOAT, out=(0, -1., 0), two=True)
    lathe(m, p, [(-.05, .052), (.10, .055), (.105, .045), (.02, .043)], 18, HOT, _frame((.338, -1.93, .452), (0, -1., 0)), 40)      # pipe to the outlet
    # fan under the lid
    c = _frame((.20, -1.70, .690), (0, 0, 1.), (0, 1., 0)); lathe(m, p, [(-.05, .135), (.012, .140), (.018, .130), (-.03, .128)], 30, BLACK_, c, 40); lathe(m, p, [(-.03, .038), (.002, .036), (.006, 0)], 16, dim(BLACK_, 1.3), c, 30)
    for i in range(7): t = i * 2 * math.pi / 7; r0, r1 = .036, .124; m.quads(p, [q for q in (c(np.array([(-.004, r0 * math.cos(t), r0 * math.sin(t)), (-.004, r1 * math.cos(t + .10), r1 * math.sin(t + .10)), (-.026, r1 * math.cos(t + .45), r1 * math.sin(t + .45)), (-.022, r0 * math.cos(t + .8), r0 * math.sin(t + .8))])),) for q in (q, q[::-1])], dim(BLACK_, 1.5), 0)
    # pillar at the door: hinges in front, lock behind
    for fp, s in ((.615, 1), (-.590, -1)): m.quads(p, [q for q in ([(.60, fp, .24), (.785, fp, .24), (.785, fp, .80), (.66, fp, .84)],) for q in (q, q[::-1])], BODY, 0)
    for h in (.38, .66): cbox(m, p, (.765, .600, h), (.030, .050, .055), STEEL_, .004); lathe(m, p, [(-.035, .008), (.035, .008)], 8, ALU, _frame((.778, .580, h), (0, 0, 1.), (0, 1., 0)), 0)
    tube(m, p, [(.735, .610, .56), (.755, .570, .55), (.745, .540, .57)], .012, RUBBER, 7, False); cbox(m, p, (.765, -.575, .60), (.030, .020, .045), COPPER, .003)
def once_rear(m):
    p = 'inner'; lathe(m, p, [(-.42, 0), (-.42, .085), (-.40, .098), (.40, .098), (.42, .085), (.42, 0)], 26, [STEEL_, STEEL_, STEEL_, STEEL_, STEEL_], _frame((0, -1.90, .415), (1., .001, 0)), 30); [cbox(m, p, (x, -1.90, .415), (.022, .204, .204), dim(STEEL_, .7), .06) for x in (-.24, .24)]
    W = [(-.70, -1.500, .24), (.70, -1.500, .24), (.62, -1.500, .80), (.40, -1.500, .93), (-.40, -1.500, .93), (-.62, -1.500, .80)]; Q = [[W[i] for i in a] for a in ((0, 1, 2, 5), (5, 2, 3, 4))]; m.quads(p, Q + [q[::-1] for q in Q], dim(ECOAT, .8), 0)      # the wall to the cabin
    cbox(m, p, (0, -1.64, .47), (.62, .30, .24), dim(ALU, .55), .02); [cbox(m, p, (s * .22, -1.64, .60), (.16, .26, .05), dim(BLACK_, 1.4), .015) for s in (-1, 1)]; lathe(m, p, [(-.16, .045), (.16, .045)], 14, dim(ALU, .8), _frame((0, -1.76, .655), (1., 0, 0)), 40)
    hose(m, [(-.16, -1.76, .655), (-.30, -1.80, .64), (-.40, -1.72, .56), (-.42, -1.60, .50)], .030, RUBBER, 9); hose(m, [(.16, -1.76, .655), (.30, -1.82, .64), (.42, -1.74, .56)], .030, RUBBER, 9); hose(m, [(.05, -1.60, .62), (.20, -1.86, .60), (.45, -1.95, .60)], .010, ORANGE, 6)
def under(m):
    """The frame on the underside of the bonnet, and a mat"""
    g = 'bonnet'; line = lambda P, w: (lambda C: np.stack([C[:, 0] + [w / 2, 0], C[:, 0] - [w / 2, 0]], 1))(np.asarray(P)[:, None])
    for P, w in (([(.36, 1.15), (.40, 1.35), (.38, 1.60), (.30, 1.86)], .045), ([(.05, 1.15), (.12, 1.45), (.20, 1.70), (.24, 1.88)], .040)):
        P = cars.spl(P, 9); t = np.gradient(P, axis=0); n = np.stack([-t[:, 1], t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]; R = [K.top(P + n * w * s) for s in (-.8, -.4, .4, .8)]; d = (.006, .022, .022, .006); S = np.stack([q - [0, 0, 1.] * np.array(z)[None, None] for q, z in zip([r[None] for r in R], d)], 0)[:, 0].transpose(1, 0, 2); _sheet(m, g, S, BODY, out=(0, 0, -1.))
def main():
    m = Mesh()
    for one, two in ((front, once_front), (rear, once_rear)): h = Mesh(); one(h); both(m, h); two(m)
    h = Mesh(); under(h); both(m, h)
    for P, N, C in m.p['inner'] + m.p['bonnet']: assert np.isfinite(P).all() and np.isfinite(N).all(), P.mean((0, 1))
    m.p['inner'] = [(tuck(P), N, C) for P, N, C in m.p['inner']]
    bake(m, .72, rays=40, reach=.22, skip=())
    for L in m.p.values():
        for i, (P, N, C) in enumerate(L): C = C.copy(); C[..., 3] = 51 / 255; L[i] = (P, N, C)
    write(m, os.path.join(cars.OUT, 'coupe_in.glb'), order=('inner', 'bonnet'), step=1024)
if __name__ == '__main__': main()
