"""Cars of the years 1985 to 2012, the other half of every San Francisco kerb: python3 cars.py oldsedan oldhatch oldsuv oldpickup oldvan oldestate
Own designs with the proportions, lamps, bumpers and wheels of their time; no maker's marks and no copy of one certain model.

The bodies come from the same builder as the modern traffic (MBody and Draw in cars.py). What is different: each model carries parts that not every car shows, and says in the alpha of its
points which panel or part they belong to. The shader (src/wear.js) reads that for each car: a door in another colour, a wheel without its cover, a bumper that hangs, a ladder on the roof.
So one mesh and two draws (all lacquered, dull and lit parts together, then glass) give a whole street of different cars.
  paint          255 less the number of the panel (PANEL)
  dull parts     51 plain, or 44 to 58 for a part that comes and goes (PART)
  other colours  0, or 1 for what sits in the front bumper
"""
import math, os
import numpy as np, shapely
from shapely.geometry import Polygon
import cars
from cars import (Mesh, MBody, Draw, PAINT, BLACK, TYRE, CLAD, SEAM, INK, HOUSE, GUN, PLATE, LINER, MIRX, lin, dim, rot, shift, both, cbox, blob, lathe, tube, extrude, rnd, spl, circle, Reg, patch, mwheel, mmirror,
                  mplate, mcabin, av_liner, wiper, soup, bake, write, shut, _ss)

PANEL = dict(bonnet=1, boot=2, front=4, rear=5, wingL=6, wingR=7, doorFL=8, doorFR=9, doorRL=10, doorRR=11)
PART = dict(hub=44, boot=45, bag=46, rack=47, load=48, ticket=49, front=50, stickers=52, cover=53, leaves=54, camper=55, jack=56, notice=57, crumbs=58)
G, M = 'gloss', 'matte'
LENS, DULL, AMBER, REDL, REDD, CLEAR = lin('#c3cacd'), lin('#8b9195'), lin('#c9720f'), lin('#8e1512'), lin('#5c0c0d'), lin('#cfd2cf')
CHROME, PLASTIC, GREY, STEEL, HUBCAP, PANE = lin('#b4b8bb'), lin('#26282a'), lin('#55585a'), lin('#4c4f52'), lin('#a4a8ab'), lin('#20272b', 5 / 255)
RES = dict(nr=2, tol=.0032, mx=.42, nb=.36, nA=22, sg=.38, dh=.24, nT=9, rl=(0, .42), nc=9, bs=.05, bp=.03, ang=24.)

# The profile of each body: knots as in cars.py, (name, centre line (f, h), edge line (f, h), cut, rho, crown, bulge)
OLD = dict(
    # a family saloon of about 1998: three boxes with their corners rubbed round
    oldsedan=dict(ax=(1.385, -1.285), r=.314, w=.200, xw=0.757, k=.625, rock=.200, tum=.36, curv=.12, arch=.040, flare=.008, under=(.05, .16), edge=.020, dome=(.010, .55), seat=(.44, .02), dash=.80, sx=.36, trimcol=lin('#8d8273'), plates=(.470, .800),
        prof=[('fb', (2.15, .205), (1.95, .205), 0, .30, .4, 0), ('fl', (2.285, .270), (2.015, .270), .05, .30, .4, 0), ('fm', (2.345, .470), (2.050, .470), .08, .30, .38, .004), ('fe', (2.325, .575), (2.040, .570), .04, .28, .38, 0), ('fn', (2.240, .725), (2.000, .712), .05, .26, .42, .006), ('hm', (1.70, .868), (1.65, .828), .36, .10, .5, .008), ('cw', (1.02, .955), (.92, .912), .08, .06, .6, .006),
              ('wt', (.22, 1.352), (.14, 1.292), .22, .08, .6, .006), ('rm', (-.36, 1.420), (-.38, 1.358), .40, .08, .6, .004), ('rr', (-1.02, 1.372), (-1.00, 1.310), .24, .08, .6, .006), ('rg', (-1.63, 1.040), (-1.52, .985), .10, .09, .6, 0), ('dk', (-2.265, 1.000), (-2.055, .940), .045, .18, .45, 0),
              ('ds', (-2.310, .945), (-2.080, .890), .03, .24, .42, 0), ('tb', (-2.325, .735), (-2.095, .735), .04, .28, .40, 0), ('rs', (-2.335, .625), (-2.10, .620), .02, .28, .40, 0), ('rb', (-2.390, .560), (-2.115, .560), .06, .30, .40, .003), ('rd', (-2.350, .330), (-2.080, .330), .05, .30, .4, 0), ('re', (-2.20, .220), (-1.98, .220), 0, .30, .4, 0)],
        W=[(2.34, .800), (2.02, .848), (1.385, .876), (.6, .884), (-.5, .884), (-1.285, .880), (-2.05, .848), (-2.36, .800)], sh=[(2.3, .690), (2.0, .735), (1.4, .790), (.9, .815), (0, .835), (-1.0, .860), (-2.35, .870)], belt=[(2.3, .735), (2.0, .775), (1.4, .860), (.9, .915), (0, .940), (-1.0, .962), (-1.6, .975), (-2.2, .945)],
        ku=[(2.3, .44), (.9, .52), (-1.4, .56), (-2.2, .60)], qtr=(-1.36, -1.12), pil=[(-.22, .075, .02), (-1.02, .040, .16)], doors=(.85, -.25, -1.10), han=(-.13, -1.00), hh=.790, mir=(.70, .945), sill=.055, sillh=.075, strip=(.530, .575), bump=(.600, .640), hood=.86, lid='boot', hub='seven'),
    # a small five-door of about 2006, tall for its length
    oldhatch=dict(ax=(1.235, -1.300), r=.303, w=.190, xw=0.737, k=.640, rock=.195, tum=.33, curv=.11, arch=.036, flare=.010, under=(.05, .16), edge=.022, dome=(.010, .55), spoil=1, seat=(.50, .02), dash=.80, sx=.35, trimcol=lin('#5f6163'), plates=(.450, .790),
        prof=[('fb', (1.85, .200), (1.665, .200), 0, .32, .4, 0), ('fl', (1.975, .270), (1.725, .270), .06, .32, .4, 0), ('fm', (2.020, .480), (1.755, .480), .10, .32, .38, .005), ('fn', (1.905, .770), (1.695, .752), .08, .28, .42, .010), ('hm', (1.44, .930), (1.40, .888), .28, .10, .5, .008), ('cw', (.99, 1.010), (.89, .962), .08, .06, .6, .006),
              ('wt', (.18, 1.430), (.11, 1.368), .24, .08, .6, .008), ('rm', (-.36, 1.485), (-.38, 1.420), .36, .08, .6, .003), ('rr', (-1.42, 1.428), (-1.39, 1.360), .18, .09, .6, .003), ('sp', (-1.700, 1.388), (-1.560, 1.322), .018, .11, .6, 0), ('su', (-1.665, 1.350), (-1.565, 1.298), .018, .11, .6, 0), ('rg', (-1.900, 1.000), (-1.735, .990), .05, .20, .5, .010),
              ('tb', (-1.955, .840), (-1.765, .840), .05, .28, .42, 0), ('rs', (-1.972, .640), (-1.775, .635), .02, .28, .4, 0), ('rb', (-2.040, .570), (-1.795, .570), .06, .30, .4, .004), ('rd', (-2.000, .330), (-1.760, .330), .05, .30, .4, 0), ('re', (-1.87, .220), (-1.67, .220), 0, .30, .4, 0)],
        W=[(2.0, .775), (1.72, .822), (1.235, .848), (.5, .852), (-.5, .853), (-1.30, .854), (-1.75, .826), (-2.04, .780)], sh=[(2.0, .720), (1.7, .770), (1.2, .830), (.8, .855), (0, .880), (-1.0, .915), (-2.0, .940)], belt=[(2.0, .775), (1.7, .825), (1.25, .905), (.85, .962), (0, .985), (-1.0, 1.010), (-1.6, 1.025), (-2.0, 1.010)],
        ku=[(2.0, .44), (.9, .50), (-1.3, .56), (-2.0, .60)], qtr=(-1.62, -1.40), pil=[(-.20, .080, .02), (-1.00, .085, .06)], doors=(.82, -.23, -1.05), han=(-.11, -.93), hh=.835, mir=(.68, .990), sill=.055, sillh=.075, bump=(.655, .650), hood=.84, lid='hatch', hub='nine'),
    # a compact four-wheel-drive wagon of about 2004, the kind that is on every block
    oldsuv=dict(ax=(1.290, -1.330), r=.342, w=.215, xw=0.767, k=.625, rock=.265, tum=.24, curv=.10, arch=.042, flare=.012, clad=.050, under=(.04, .12), edge=.018, dome=(.012, .55), spoil=1, rails=1, seat=(.64, .02), dash=.86, sx=.37, trimcol=lin('#7b766c'), plates=(.560, .890),
        prof=[('fb', (2.03, .275), (1.870, .275), 0, .26, .4, 0), ('fl', (2.145, .350), (1.925, .350), .05, .26, .38, 0), ('fm', (2.180, .590), (1.945, .590), .06, .26, .36, .003), ('fe', (2.150, .700), (1.930, .690), .04, .24, .36, 0), ('fn', (2.085, .930), (1.895, .912), .05, .22, .36, .006), ('hm', (1.62, 1.035), (1.57, .995), .28, .09, .5, .006), ('cw', (1.10, 1.090), (1.01, 1.042), .08, .06, .6, .004),
              ('wt', (.40, 1.580), (.33, 1.520), .20, .08, .6, .006), ('rm', (-.25, 1.655), (-.28, 1.590), .32, .08, .6, .003), ('rr', (-1.70, 1.622), (-1.67, 1.555), .16, .08, .6, .002), ('sp', (-1.985, 1.588), (-1.860, 1.522), .018, .10, .6, 0), ('su', (-1.950, 1.552), (-1.862, 1.500), .018, .10, .6, 0), ('rg', (-2.120, 1.095), (-1.965, 1.085), .04, .18, .5, .008),
              ('tb', (-2.165, .930), (-1.985, .930), .04, .24, .42, 0), ('rs', (-2.175, .735), (-1.990, .730), .02, .24, .4, 0), ('rb', (-2.255, .660), (-2.010, .660), .05, .26, .4, .003), ('rd', (-2.225, .420), (-1.985, .420), .05, .26, .4, 0), ('re', (-2.09, .300), (-1.90, .300), 0, .26, .4, 0)],
        W=[(2.18, .815), (1.92, .860), (1.29, .884), (.6, .888), (-.5, .888), (-1.33, .888), (-1.95, .862), (-2.25, .820)], sh=[(2.15, .850), (1.9, .885), (1.3, .930), (.9, .945), (0, .955), (-1.0, .970), (-2.2, .975)], belt=[(2.15, .905), (1.9, .950), (1.35, 1.010), (.95, 1.040), (0, 1.060), (-1.0, 1.080), (-1.8, 1.092), (-2.2, 1.090)],
        ku=[(2.1, .40), (.9, .44), (-1.3, .48), (-2.2, .50)], qtr=(-1.86, -1.74), pil=[(-.20, .080, .02), (-1.06, .085, .03)], doors=(.90, -.24, -1.11), han=(-.12, -.98), hh=.930, mir=(.78, 1.070), ms=(.20, .11, .13), sill=.090, sillh=.115, bump=(.725, .745), hood=.86, lid='hatch', alloy=1),
    # a compact pickup of about 1994 with one row of seats
    oldpickup=dict(ax=(1.590, -1.300), r=.335, w=.205, xw=0.737, k=.590, rock=.360, tum=.27, curv=.08, arch=.050, flare=.004, under=(.03, .08), edge=.014, dome=(.010, .58), bed=1, dend='rr', cabend=-.52, seat=(.66, .10), rear=None, dash=.90, sx=.36, trimcol=lin('#5a5148'), plates=(.520, .515), pr=-2.560, mast=1,
        prof=[('fb', (2.32, .400), (2.180, .400), 0, .18, .32, 0), ('fl', (2.405, .440), (2.225, .440), .02, .18, .30, 0), ('fm', (2.425, .560), (2.240, .560), .03, .18, .28, 0), ('fe', (2.395, .640), (2.225, .635), .015, .17, .28, 0), ('fs', (2.310, .655), (2.180, .650), .010, .16, .28, 0), ('fn', (2.295, .925), (2.165, .905), .035, .16, .28, .003), ('hm', (1.90, .995), (1.85, .962), .16, .08, .5, .004), ('cw', (1.10, 1.062), (1.00, 1.020), .07, .06, .6, .003),
              ('wt', (.52, 1.530), (.44, 1.474), .14, .07, .6, .004), ('rm', (.08, 1.598), (.05, 1.540), .24, .08, .6, .002), ('rr', (-.47, 1.572), (-.45, 1.512), .05, .08, .6, .003), ('rg', (-.570, 1.110), (-.545, 1.075), .03, .07, .3, .003), ('bf', (-.640, 1.052), (-.640, 1.026), .02, .05, .3, 0), ('dk', (-2.445, 1.052), (-2.375, 1.026), .02, .05, .3, 0),
              ('tb', (-2.470, .880), (-2.395, .880), .02, .08, .26, 0), ('rb', (-2.465, .620), (-2.385, .620), .01, .08, .26, 0), ('rd', (-2.565, .590), (-2.395, .590), .015, .12, .26, 0), ('re', (-2.535, .425), (-2.33, .425), 0, .12, .26, 0)],
        W=[(2.42, .800), (2.15, .832), (1.59, .848), (.6, .850), (-1.30, .850), (-2.45, .840)], sh=[(2.4, .830), (2.1, .858), (1.6, .880), (1.0, .895), (0, .905), (-2.4, .915)], belt=[(2.4, .890), (2.1, .930), (1.6, .975), (1.05, 1.005), (0, 1.020), (-2.4, 1.024)],
        ku=[(2.3, .30), (1.0, .34), (-1.3, .36), (-2.4, .36)], qtr=(-.40, -.38), pil=[], doors=(1.02, -.10, None), han=(.02,), hh=.880, mir=(.84, 1.030), ms=(.17, .10, .13), mcol=PLASTIC, sill=.060, sillh=.085, strip=(.600, .640), bump=(.650, None), hood=.88, lid='gate', hub='dish'),
    # a full-size van of about 1990: works by day, and some have been a home
    oldvan=dict(ax=(1.830, -1.640), r=.362, w=.220, xw=0.862, k=.590, rock=.365, tum=.110, curv=.080, arch=.050, flare=.004, under=(.02, .05), edge=.016, dome=(.006, .5), van=1, dend='rr', cabend=.60, dtop=1.70, rail=.10, seat=(.80, .92), rear=None, dash=1.55, sx=.44, trimcol=lin('#6a5f52'), plates=(.520, .520), pr=-2.770,
        prof=[('fb', (2.53, .380), (2.370, .380), 0, .18, .34, 0), ('fl', (2.615, .425), (2.420, .425), .02, .18, .32, 0), ('fm', (2.635, .560), (2.435, .560), .03, .18, .30, 0), ('fe', (2.605, .640), (2.420, .635), .015, .17, .30, 0), ('fs', (2.520, .655), (2.375, .650), .010, .16, .30, 0), ('fn', (2.490, 1.035), (2.350, 1.012), .045, .16, .30, .004), ('hm', (2.28, 1.110), (2.21, 1.075), .12, .09, .5, .004), ('cw', (1.80, 1.190), (1.69, 1.145), .08, .06, .6, .004),
              ('wt', (1.14, 1.905), (1.03, 1.838), .16, .10, .6, .008), ('rm', (.72, 2.030), (.67, 1.938), .26, .13, .6, .004), ('rt', (-.6, 2.062), (-.6, 1.965), .4, .14, .6, 0), ('rr', (-2.47, 2.035), (-2.44, 1.940), .07, .14, .5, 0), ('tb', (-2.620, 1.880), (-2.555, 1.850), .07, .10, .36, .004), ('rb', (-2.660, .660), (-2.590, .660), .02, .10, .34, 0), ('rc', (-2.665, .640), (-2.592, .640), .01, .12, .34, 0), ('rd', (-2.765, .615), (-2.60, .615), .015, .14, .34, 0), ('re', (-2.735, .420), (-2.53, .420), 0, .14, .34, 0)],
        W=[(2.62, .900), (2.35, .950), (1.83, .985), (.9, 1.000), (-1.8, 1.000), (-2.6, .985)], sh=[(2.6, .860), (2.3, .930), (1.8, 1.000), (1.2, 1.030), (0, 1.035), (-2.6, 1.035)], belt=[(2.6, .960), (2.3, 1.040), (1.85, 1.120), (1.4, 1.150), (0, 1.155), (-2.6, 1.155)],
        ku=[(2.5, .26), (1.8, .20), (1.0, .13), (-2.6, .12)], qtr=(.64, .64), pil=[], doors=(1.66, .58, None), han=(.72,), hh=.960, mir=(1.50, 1.170), ms=(.20, .12, .22), mcol=PLASTIC, sill=.070, sillh=.095, bump=(.650, None), hood=.86, lid='doors', hub='dish'),
    # a boxy estate of about 1988, drawn with a ruler
    oldestate=dict(ax=(1.420, -1.350), r=.312, w=.190, xw=0.727, k=.610, rock=.225, tum=.31, curv=.06, arch=.042, flare=.004, under=(.03, .08), edge=.012, dome=(.012, .60), spoil=1, rails=1, seat=(.46, .04), dash=.82, sx=.35, trimcol=lin('#6d5a45'), plates=(.500, .810), mast=1,
        prof=[('fb', (2.27, .290), (2.120, .290), 0, .16, .34, 0), ('fl', (2.365, .330), (2.185, .330), .02, .16, .32, 0), ('fm', (2.390, .480), (2.200, .480), .025, .16, .30, 0), ('fe', (2.360, .555), (2.185, .550), .012, .15, .30, 0), ('fs', (2.262, .570), (2.135, .565), .008, .14, .30, 0), ('fn', (2.235, .800), (2.110, .782), .022, .13, .30, 0), ('hm', (1.86, .872), (1.81, .845), .14, .07, .5, .002), ('cw', (1.05, .935), (.96, .902), .06, .05, .6, .002),
              ('wt', (.38, 1.350), (.31, 1.302), .10, .06, .6, .002), ('rm', (-.12, 1.432), (-.15, 1.382), .24, .07, .6, .002), ('rr', (-1.98, 1.412), (-1.95, 1.360), .10, .07, .6, .001), ('sp', (-2.090, 1.395), (-2.010, 1.345), .012, .08, .6, 0), ('su', (-2.082, 1.368), (-2.012, 1.322), .012, .08, .6, 0), ('rg', (-2.255, .955), (-2.150, .948), .025, .13, .4, .002),
              ('tb', (-2.285, .800), (-2.170, .800), .025, .15, .34, 0), ('rs', (-2.290, .590), (-2.175, .588), .010, .15, .32, 0), ('rb', (-2.410, .570), (-2.225, .565), .012, .16, .32, 0), ('rd', (-2.405, .405), (-2.215, .405), .02, .16, .32, 0), ('re', (-2.30, .300), (-2.13, .300), 0, .16, .32, 0)],
        W=[(2.38, .800), (2.1, .826), (1.42, .842), (.6, .846), (-.5, .846), (-1.35, .845), (-2.1, .834), (-2.40, .815)], sh=[(2.3, .710), (2.0, .735), (1.4, .765), (.9, .780), (0, .790), (-1.0, .800), (-2.3, .805)], belt=[(2.3, .770), (2.0, .805), (1.4, .850), (1.0, .888), (0, .902), (-1.0, .914), (-2.2, .922)],
        ku=[(2.2, .30), (.9, .34), (-1.3, .36), (-2.2, .38)], qtr=(-1.96, -1.88), pil=[(-.20, .065, .02), (-1.04, .060, .03)], doors=(.90, -.23, -1.08), han=(-.12, -.96), hh=.745, mir=(.76, .912), ms=(.17, .10, .115), mcol=PLASTIC, sill=.050, sillh=.070, strip=(.505, .550), bump=(.565, .585), hood=.90, lid='hatch', hub='dish'))

# ---------------------------------------------------------------- lamps, grilles, tails
def lamp(d, h0, h1, v0, v1, amber=.0, wrap=.16, lens=LENS, flutes=6):
    """A headlamp of glass with flutes in a dark frame, an amber lamp round the corner. h, v: height and share of the half width."""
    F, S, E = d.F, d.S, d.E; end = .995; va = v1 if amber else end
    F(0, [(h0 - .010, v0 - .012), (h1 + .008, v0 - .012), (h1 + .008, end), (h0 - .010, end)], G, HOUSE, .004, depth=.004, wall=INK)
    F(0, [(h0, v0), (h1, v0), (h1, va - .008), (h0, va - .008)], G, lens, .010, depth=.010, wall=HOUSE)
    hm, dh = (h0 + h1) / 2, (h1 - h0) / 2; w = (va - v0) / flutes
    for i in range(flutes): F(2, [(h0 + .008, v0 + w * (i + .22)), (h1 - .008, v0 + w * (i + .22)), (h1 - .008, v0 + w * (i + .52)), (h0 + .008, v0 + w * (i + .52))], G, dim(DULL, .8 if i % 2 else 1.05), 0, depth=.010)
    m = v0 + (va - v0) * .42; F(1, [(hm - dh * .62, m - .075), (hm + dh * .62, m - .075), (hm + dh * .62, m + .075), (hm - dh * .62, m + .075)], G, dim(DULL, .62), .012, depth=.012); F(1, [(hm - .010, m - .018), (hm + .010, m - .018), (hm + .010, m + .018), (hm - .010, m + .018)], 'lamps', lin('#ffffff'), 0, depth=.010)
    a, z = E(d.fas(h1)), E(d.fas(h0)); col = AMBER if amber else dim(lens, .8)
    if amber: F(0, [(h0, v1 + .010), (h1, v1 + .010), (h1, end), (h0, end)], G, AMBER, .004, depth=.006, wall=HOUSE)
    if wrap: S(0, [a + [.004, .004], (a[0] - wrap, a[1] + .004), (z[0] - wrap * .82, z[1] - .004), z + [.004, -.004]], G, HOUSE); S(1, [a + [.004, -.006], (a[0] - wrap + .014, a[1] - .006), (z[0] - wrap * .82 + .014, z[1] + .008), z + [.004, .008]], G, col)
def grille(d, h0, h1, v, bars=4, frame=None, upright=False, depth=.030):
    if frame is not None: d.F(0, [(h0 - .012, 0), (h1 + .012, 0), (h1 + .012, v + .016), (h0 - .012, v + .016)], G, frame, .010, False, depth=-.004)
    d.F(0, [(h0, 0), (h1, 0), (h1, v), (h0, v)], M, dim(BLACK, .8), .008, False, depth=depth, wall=PLASTIC)
    if upright:
        for i in range(bars): x = v * (i + .5) / bars; d.F(1, [(h0 + .004, x - .007), (h1 - .004, x - .007), (h1 - .004, x + .007), (h0 + .004, x + .007)], G, GREY, 0, depth=.008)
    else:
        for i in range(bars): h = h0 + (h1 - h0) * (i + 1) / (bars + 1); d.F(1, [(h - .0055, 0), (h + .0055, 0), (h + .0055, v - .004), (h - .0055, v - .004)], G, GREY, 0, False, depth=.010)
def tail(d, h0, h1, v0, wrap=.18, bands=(), rise=0.):
    """A tail lamp: one red glass with bands of other colours in it, (from, to, colour) as shares of its height from below."""
    T, S, E = d.T, d.S, d.E; T(0, [(h1, v0), (h1, .998), (h0, .998), (h0, v0)], G, REDL, .006, depth=.004, wall=REDD)
    a, z = E(d.tail(h1)), E(d.tail(h0)); wrap and S(0, [z - [.004, 0], a - [.004, 0], (a[0] + wrap, a[1] + rise), (z[0] + wrap * .86, z[1] + rise)], G, REDL)
    for t0, t1, col in bands:
        p, q = h0 + (h1 - h0) * t0, h0 + (h1 - h0) * t1; T(1, [(q, v0 + .012), (q, .985), (p, .985), (p, v0 + .012)], G, col, .003, depth=.003)
        if wrap and col is not CLEAR: x, y = E(d.tail(q)), E(d.tail(p)); S(1, [y - [.004, 0], x - [.004, 0], (x[0] + wrap * .9, x[1] + rise), (y[0] + wrap * .82, y[1] + rise)], G, col)
    p, q = h0 + (h1 - h0) * .55, h0 + (h1 - h0) * .92; T(1, [(q, v0 + .03), (q, .95), (p, .95), (p, v0 + .03)], 'brake', lin('#a01a14'), .004, depth=.003) if not bands or bands[-1][1] < .6 else None
def f_oldsedan(d):
    F, T = d.F, d.T; lamp(d, .600, .705, .520, .860, 1, .17); grille(d, .628, .700, .430, 3, CHROME)
    F(0, [(.290, 0), (.375, 0), (.375, .52), (.290, .56)], M, BLACK, .012, False, depth=.030, wall=PLASTIC); F(1, [(.325, 0), (.335, 0), (.335, .53), (.325, .53)], G, GREY, 0, False, depth=.012); F(1, [(.300, .700), (.365, .690), (.365, .820), (.300, .830)], G, LENS, .015, depth=.012, wall=PLASTIC)
    tail(d, .735, .930, .560, .20, ((.05, .30, AMBER), (.34, .56, CLEAR))); T(0, [(.880, 0), (.880, .270), (.720, .285), (.720, 0)], G, PAINT, .015, False, depth=.014); T(1, [(.905, 0), (.905, .40), (.890, .40), (.890, 0)], G, CHROME, .002, False)
def f_oldhatch(d):
    F, T = d.F, d.T; lamp(d, .640, .800, .560, .985, 0, .26, LENS, 5); grille(d, .665, .735, .430, 2)
    F(0, [(.260, 0), (.400, 0), (.400, .50), (.260, .58)], M, BLACK, .015, False, depth=.030, wall=PLASTIC); [F(1, [(h, 0), (h + .010, 0), (h + .010, .52), (h, .53)], G, GREY, 0, False, depth=.012) for h in (.305, .350)]; F(1, [(.290, .720), (.370, .700), (.370, .830), (.290, .840)], G, LENS, .020, depth=.012, wall=PLASTIC)
    tail(d, .800, 1.150, .800, .13, ((.06, .24, CLEAR), (.28, .46, AMBER)), .01); T(0, [(.880, 0), (.880, .280), (.700, .300), (.700, 0)], G, PAINT, .020, False, depth=.016)
def f_oldsuv(d):
    F, T = d.F, d.T; lamp(d, .765, .895, .580, .880, 1, .15, LENS, 5); grille(d, .775, .885, .500, 2, CHROME, depth=.035)
    F(0, [(.27, 0), (.470, 0), (.470, .58), (.500, .72), (.500, 1.0), (.27, 1.0)], M, PLASTIC, .010, False); F(1, [(.360, 0), (.440, 0), (.440, .48), (.360, .50)], M, BLACK, .012, False, depth=.03, wall=PLASTIC); F(1, [(.375, .70), (.455, .70), (.455, .82), (.375, .82)], G, LENS, .020, depth=.012, wall=BLACK)
    tail(d, .960, 1.400, .840, .12, ((.05, .22, CLEAR), (.26, .44, AMBER)), .0); T(0, [(.985, 0), (.985, .290), (.795, .310), (.795, 0)], G, PAINT, .020, False, depth=.016); T(0, [(.29, 0), (.560, 0), (.560, 1.0), (.29, 1.0)], M, PLASTIC, .010, False); T(1, [(.600, .74), (.650, .74), (.650, .90), (.600, .90)], G, REDL, .004)
    d.S(0, [(d.Fa + d.b.R - .05, .500), (4, .500), (4, .02), (d.Fa + d.b.R - .05, .02)], M, PLASTIC); d.S(0, [(d.Ra - d.b.R + .05, .560), (-4, .560), (-4, .02), (d.Ra - d.b.R + .05, .02)], M, PLASTIC)
def bar(d, h0, h1, back, col, part=M, rear=False):
    """A bumper that is a beam of its own across nose or tail and round the corners as far as the wheel."""
    b = d.b; (d.T if rear else d.F)(0, [(h0, 0), (h1, 0), (h1, 1.0), (h0, 1.0)], part, col, 0, False)
    d.S(0, [(4 * (-1 if rear else 1), h0), (4 * (-1 if rear else 1), h1), (back, h1), (back, h0)], part, col)
def f_oldpickup(d):
    F, T, b = d.F, d.T, d.b; lamp(d, .700, .860, .620, .840, 1, .09, LENS, 5); grille(d, .690, .872, .560, 4, dim(GREY, .8)); bar(d, .400, .648, d.Fa + b.R + .02, CHROME, G)
    F(1, [(.455, .60), (.500, .60), (.500, .76), (.455, .76)], G, AMBER, .004, depth=.004); F(1, [(.535, 0), (.550, 0), (.550, 1), (.535, 1)], M, PLASTIC, 0, False)
    T(0, [(.985, .845), (.985, 1), (.680, 1), (.680, .845)], G, REDL, 0, depth=.004, wall=REDD); T(1, [(.790, .860), (.790, .99), (.740, .99), (.740, .860)], G, CLEAR, .003, depth=.003); T(1, [(.730, .860), (.730, .99), (.690, .99), (.690, .860)], G, AMBER, .003, depth=.003); a, z = d.E(d.tail(.985)), d.E(d.tail(.680)); d.S(0, [z - [.01, 0], a - [.01, 0], a + [.050, 0], z + [.050, 0]], G, REDL)
    d.Pl(1, [(d.U('dk', 0), .825), (d.tail(.665), .825)], mir=True); d.Pl(1, [(d.tail(.665), -.825), (d.tail(.665), .825)]); T(1, [(.950, 0), (.950, .10), (.905, .10), (.905, 0)], M, BLACK, .006, False, depth=.010); T(1, [(.880, 0), (.880, .72), (.720, .72), (.720, 0)], G, PAINT, .02, False, depth=.006)
    d.P(0, [(d.U('rb', .006), -1), (d.U('rb', .006), 1), (d.U('re'), 1), (d.U('re'), -1)], G, CHROME, 0); d.S(0, [(-2.30, .600), (-4, .600), (-4, .1), (-2.30, .1)], G, CHROME)
def f_oldvan(d):
    F, b = d.F, d.b; T_ = d.tail = lambda h: b.uh(h, 'tb', 're', 1); T = d.T; lamp(d, .760, .930, .660, .860, 1, .08, LENS, 5); grille(d, .745, .955, .600, 5, CHROME); bar(d, .400, .648, d.Fa + b.R + .02, CHROME, G); F(1, [(.690, .64), (.728, .64), (.728, .98), (.690, .98)], G, AMBER, .004)
    F(1, [(.535, 0), (.550, 0), (.550, 1), (.535, 1)], M, PLASTIC, 0, False)
    T(0, [(1.18, .895), (1.18, 1), (.76, 1), (.76, .895)], G, REDL, 0, depth=-.004); T(1, [(.98, .905), (.98, .99), (.90, .99), (.90, .905)], G, CLEAR, .003, depth=-.005); T(1, [(.88, .905), (.88, .99), (.79, .99), (.79, .905)], G, AMBER, .003, depth=-.005); a, z = d.E(T_(1.18)), d.E(T_(.76)); d.S(0, [z - [.01, 0], a - [.01, 0], a + [.035, 0], z + [.035, 0]], G, REDL)
    for e, k in ((.020, INK), (0, PANE)): d.P(1 if e else 0, [(T_(1.66 + e), .08 - e), (T_(1.66 + e), .74 + e), (T_(1.18 - e), .76 + e), (T_(1.18 - e), .08 - e)], G, k, .03, True)
    d.Pl(1, [(d.U('tb', -.05), .872), (T_(.675), .872)], mir=True); d.Pl(1, [(T_(.675), -.872), (T_(.675), .872)]); d.Pl(1, [(d.U('tb', -.05), -.872), (d.U('tb', -.05), .872)]); d.Pl(1, [(d.U('tb', -.05), 0), (T_(.675), 0)], .009)
    d.P(0, [(d.U('rb', .006), -1), (d.U('rb', .006), 1), (d.U('re'), 1), (d.U('re'), -1)], G, CHROME, 0); d.S(0, [(-2.52, .625), (-4, .625), (-4, .1), (-2.52, .1)], G, CHROME); [T(1, [(h, .855), (h, .885), (h - .08, .885), (h - .08, .855)], M, PLASTIC, 0, depth=-.01) for h in (1.72, .86)]; d.P(1, [(T_(1.02), .035), (T_(1.02), .080), (T_(.92), .080), (T_(.92), .035)], M, BLACK, .006)
    # sides: a sliding door, a rail for it, one long window in front of the rear wheel on some of them is left out: these are panels
    si = d.rk + d.c['sillh']; d.Sl(1, [(.50, si), (.50, 1.78), (-.72, 1.78), (-.72, si)], where=1); d.S(1, [(-.74, 1.080), (-.74, 1.100), (-2.10, 1.100), (-2.10, 1.080)], M, PLASTIC, .004, where=1); d.Sl(1, [(.9, 1.845), (-2.50, 1.845)], .010); d.Sl(1, [(1.40, .800), (-2.52, .800)], .004, col=PAINT * [.45, .45, .46, 1])
def f_oldestate(d):
    F, T, b = d.F, d.T, d.b; lamp(d, .610, .755, .590, .850, 1, .13, LENS, 6); grille(d, .612, .750, .555, 7, CHROME, upright=False); bar(d, .325, .562, d.Fa + b.R + .02, PLASTIC); bar(d, .335, .580, d.Ra - b.R - .02, PLASTIC, rear=True)
    F(1, [(.475, 0), (.490, 0), (.490, 1), (.475, 1)], G, CHROME, 0, False); T(1, [(.500, 0), (.515, 0), (.515, 1), (.500, 1)], G, CHROME, 0, False); d.S(1, [(4, .475), (4, .490), (d.Fa + b.R + .02, .490), (d.Fa + b.R + .02, .475)], G, CHROME); d.S(1, [(-4, .500), (-4, .515), (d.Ra - b.R - .02, .515), (d.Ra - b.R - .02, .500)], G, CHROME)
    F(1, [(.370, .10), (.420, .10), (.420, .60), (.370, .60)], M, BLACK, 0, depth=.012); tail(d, .625, .905, .775, .10, ((.03, .27, CLEAR), (.31, .55, AMBER))); T(0, [(.895, 0), (.895, .300), (.735, .300), (.735, 0)], G, PAINT, .004, False, depth=.012); T(1, [(.650, 0), (.650, .70), (.620, .70), (.620, 0)], G, GREY, .002, False)
FACE = dict(oldsedan=f_oldsedan, oldhatch=f_oldhatch, oldsuv=f_oldsuv, oldpickup=f_oldpickup, oldvan=f_oldvan, oldestate=f_oldestate)

# ---------------------------------------------------------------- wheels: painted steel, and a cover that may be gone
def cover(r, w, q, k, kind):
    """The wheel's cover, a pressed disc of silver plastic in front of the steel wheel."""
    m = Mesh(); part = f'm{PART["hub"]}'; R = r * k; X = w / 2 + .002; n = (9, 18, 22)[q]; dish = .010; ns = dict(seven=7, nine=9, dish=0)[kind]
    fn = lambda P: (lambda e: np.stack([X - dish * (1 - e * e) + 0, P[:, 0], P[:, 1]], 1))(np.clip(np.hypot(P[:, 0], P[:, 1]) / R, 0, 1)); regs = [Reg(circle((0, 0), R, n), part, HUBCAP)]; pol = lambda L: [(R * e * math.sin(a), R * e * math.cos(a)) for e, a in L]
    if q:
        for i in range(ns):
            a, p = i * 2 * math.pi / ns, 2 * math.pi / ns; regs.append(Reg(rnd(pol([(.46, a + p * .34), (.88, a + p * .20), (.88, a + p * .80), (.46, a + p * .66)]), .012, q - 1), part, lin('#17181a')))
        if kind == 'dish': regs += [Reg(circle((0, 0), R * .74, n), part, dim(HUBCAP, .62)), Reg(circle((0, 0), R * .70, n), part, HUBCAP), Reg(circle((0, 0), R * .36, n), part, dim(HUBCAP, .9))]
        regs.append(Reg(circle((0, 0), R * .20, 8), part, dim(HUBCAP, .7)))
    patch(m, fn, regs, [], [], seg=.12 if q == 2 else .3, bseg=.02); return m
def wheels(m, c, q):
    """Four wheels; the steel ones carry a cover."""
    r, w, k = c['r'], c['w'], c['k']; W = mwheel(r, w, q, 'rough' if c.get('alloy') else 'steel', k, HUBCAP if c.get('alloy') else STEEL, GUN, G, M); C = None if c.get('alloy') else cover(r, w, q, k + .012, c['hub'])
    for f in c['ax']:
        for X in (W, C):
            if X: m.merge(X, shift((c['xw'], f, r))); m.merge(X, lambda p, f=f: p * np.array([-1, 1, 1.]) + np.array([-c['xw'], f, r]), True)

# ---------------------------------------------------------------- the body
def old(name, q):
    c = dict(OLD[name]); c['res'] = RES if q == 2 else {}; hi = q == 2; amp, hv0 = c['dome']; r = c['r']; van, bed, spoil = c.get('van'), c.get('bed'), c.get('spoil')
    def bump(b, u, v):      # the bonnet's raised middle
        w = hv0 + .12 * np.clip((u - b.uk['fn']) / (b.uk['cw'] - b.uk['fn']), 0, 1); k = amp * (1 - _ss((np.abs(v) - w) / .06)) * _ss((u - b.uk['fn'] - .04) / .25) * (1 - _ss((u - b.uk['cw'] + .18) / .15)); return np.stack([np.zeros_like(u), k], 1)
    b = MBody(c, q, bump); d = Draw(b, c, q); U, D, E, S, P, Pl, Sl, Fa, Ra, rk = d.U, d.D, d.E, d.S, d.P, d.Pl, d.Sl, d.Fa, d.Ra, d.rk; ha = r + .012; rho = lambda u: float(b.rho(u)); GL = 'glass' if q else G
    if not hi and q == 0: door_quads(d, c)
    if c.get('clad'): [S(0, circle((a, ha), b.R + c['clad'], (9, 16, 24)[q]), M, PLASTIC, depth=-.004) for a in c['ax']]
    S(0, [(Fa - b.R + .02, rk + c['sill']), (Fa - b.R, .05), (Ra + b.R, .05), (Ra + b.R - .02, rk + c['sill'])], M, PLASTIC)
    if c.get('strip'):      # the rubbing strip along the doors
        h0, h1 = c['strip']; e = b.R + .03
        for x0, x1 in ((Fa - e, Ra + e),) if bed else ((Fa - e, Ra + e), (Fa + 1.0, Fa + e), (Ra - e, Ra - 1.2)): S(1, [(x0, h0), (x0, h1), (x1, h1), (x1, h0)], M, PLASTIC, 0, depth=-.007)
    # --- glass
    ws0, ws1 = U('cw', .035), U('wt', .0)
    def pane(a, z, d_, k=5): e = [(u, 1 - rho(u) * .92 - d_) for u in np.linspace(a, z, (2, 3, k)[q])]; return e + [(u, -v) for u, v in e[::-1]]
    P(1, [(ws0 - .055, -.80), (ws0 - .055, .80), (ws0 + .03, .86), (ws0 + .03, -.86)], M, BLACK, .01); P(1, pane(ws0 - .012, ws1 + .020, .012), G, INK, .03); P(0, pane(ws0 + .010, ws1 - .008, .036), GL, PANE, .035)
    if spoil: rw0, rw1 = U('su', .03), U('rg', -.04)
    elif van: rw0 = rw1 = 0
    elif bed: rw0, rw1 = U('rr', .10), U('rg', -.07)
    else: rw0, rw1 = U('rr', .05), U('rg', -.05)
    if not van: e_ = .05 if spoil or bed else .03; P(1, pane(rw0 - .018, rw1 + .018, e_), G, INK, .04); P(0, pane(rw0, rw1, e_ + .030), GL, PANE, .045); shut(b.pregs[-1]) if hi else None
    if spoil: P(1, [(U('sp', -.030), -.13), (U('sp', -.030), .13), (U('sp', -.016), .13), (U('sp', -.016), -.13)], d.BR, REDL, 0)
    elif not bed and not van: P(1, [(rw1 - .055, -.15), (rw1 - .055, .15), (rw1 - .030, .15), (rw1 - .030, -.15)], d.BR, REDL, 0)
    # --- side windows, each with its own rubber, a bright or black line under them
    k = (b.U >= U('cw')) & (b.U <= U(c.get('dend', 'sp' if spoil else 'rg'))); X = b.F[k][::(120 if hi else 300)][:, 2:]; X = np.concatenate([X, b.F[k][-1:, 2:]]); A = Polygon(np.concatenate([X, [[X[-1, 0], .3], [X[0, 0], .3]]])).buffer(0)
    x = np.linspace(X[-1, 0] - .1, X[0, 0] + .1, 12); above = Polygon(np.concatenate([np.stack([x, b.belt(x) + .016], 1), [[x[-1], 3], [x[0], 3]]])); f0, f1 = c['qtr']; hb, ht = float(b.belt(f0)), X[:, 1].max(); lim = Polygon([(f0 - (f1 - f0) * .3, hb - .3 * (ht - hb)), (f1 + (f1 - f0) * .3, ht + .3 * (ht - hb)), (4, ht + .5), (4, 0)])
    if c.get('dtop'): lim = lim.intersection(shapely.box(-4, 0, 4, c['dtop']))
    g = A.buffer(-c.get('rail', .048)).intersection(above).intersection(lim).buffer(-.018).buffer(.018, quad_segs=2 if hi else 1).simplify((.02, .008, .0015)[q]); S(0, np.array(g.exterior.coords)[:-1], G, INK if q else PANE)
    a, z = g.bounds[2], g.bounds[0]; S(1, [(a, float(b.belt(a)) + .002), (a, float(b.belt(a)) + .016), *[(x_, float(b.belt(x_)) + .016) for x_ in np.linspace(a, z, 5)[1:-1]], (z, float(b.belt(z)) + .016), (z, float(b.belt(z)) + .002), *[(x_, float(b.belt(x_)) + .002) for x_ in np.linspace(z, a, 5)[1:-1]]], G, CHROME if name in ('oldsedan', 'oldestate') else PLASTIC)
    H = g.buffer(-.013 if q else -.012); cut = [(9, 0)] + [v for p, w, s_ in c['pil'] for v in ((p + w / 2, s_), (p - w / 2, s_))] + [(-9, 0)]; panes = []
    for i in range(0, len(cut), 2):
        (a, sa), (z, sz) = cut[i], cut[i + 1]; t = lambda p, s_, h: p + s_ * (h - hb); y = H.intersection(Polygon([(t(z, sz, 0), 0), (t(a, sa, 0), 0), (t(a, sa, 3), 3), (t(z, sz, 3), 3)]))
        if not y.is_empty: panes.append(np.array(y.exterior.coords)[:-1]); S(1, panes[-1], GL, PANE); shut(b.sregs[-1][1]) if i and hi else None
    def meet(p):        # a shut line that ends at the window: on to the rubber
        o = np.array(g.exterior.interpolate(g.exterior.project(shapely.Point(*p))).coords[0]); l = np.linalg.norm(o - p); l > .004 and Sl(1, [tuple(p), tuple(o + (o - p) / l * .006)], .008)
    # --- shut lines. They also part the panels from one another (panels())
    d1, d2, d3 = c['doors']; bh = lambda f: float(b.belt(f)); si = rk + c['sillh']; R2 = b.R + .055; ang = [t for t in np.linspace(1.35, .10, 7) if d3 is not None and ha + R2 * math.sin(t) > si + .03 and Ra + R2 * math.cos(t) > d3 - .005]; w = .008
    da = [(d1 - .030, bh(d1) + .012), (d1 + .012, bh(d1) - .06), (d1 + .022, bh(d1) - .22), (d1 + .018, si + .12), (d1 - .002, si)]; Sl(1, spl(da, 7 if hi else 4), w); Sl(1, [(d1 - .030, bh(d1) + .012), tuple(E(U('cw', .02)) + [-.02, .004])], w); Pl(1, [(U('cw', .02) - .02, .995), (U('cw', -.03), c['hood'] + .035)], w, mir=True); meet((d1 - .030, bh(d1) + .012))
    top = c['dtop'] + .045 if van else bh(d2) + .014; Sl(1, [(d2, top), (d2 - .004, (bh(d2) + si) / 2), (d2, si)] if not van else [(1.10, top), (d2, top), (d2, si)], w)
    if van: meet((1.10, top))
    if bed: Sl(1, [(d2, bh(d2) + .014), (d2 + .004, 1.46), (-.02, 1.485), (.40, 1.45)], .006)
    if d3 is not None: dc = [(d3 - .008, bh(d3) + .014), (d3 - .010, bh(d3) - .06)] + [(Ra + R2 * math.cos(t), ha + R2 * math.sin(t)) for t in ang]; dc.append((dc[-1][0] + .02, si)); Sl(1, dc if hi else dc[::2] + dc[-1:], w)
    Sl(1, [(x_, si) for x_ in np.linspace(d1 - .002, dc[-1][0] if d3 is not None else d2, 5 if hi else 3)], w)
    hw = c['hood']; hv = [(U('cw', -.03), hw + .04), (U('hm', 0), hw + .03), (U('fn', .16), hw + .01), (U('fn', .05), hw - .03), (U('fn', .025), hw - .14), (U('fn', .022), 0)]; hv = [tuple(p) for p in spl(hv[:-1], 9 if hi else 5)] + hv[-1:]; Pl(1, hv + [(u, -v) for u, v in hv[-2::-1]], w); Pl(1, [(U('cw', -.03), -hw - .04), (U('cw', -.03), hw + .04)], w)
    fb_, rb_ = c['bump']; Sl(1, [(Fa + b.R * math.cos(math.asin(min(1, (fb_ - ha) / b.R))) * .98, fb_), tuple(E(d.fas(fb_)) + [.01, 0])], w); Pl(1, [(d.fas(fb_), -1), (d.fas(fb_), 1)], w)
    if rb_: Sl(1, [(Ra - b.R * math.cos(math.asin(min(1, (rb_ - ha) / b.R))) * .98, rb_), tuple(E(d.tail(rb_)) - [.01, 0])], w); Pl(1, [(d.tail(rb_), -1), (d.tail(rb_), 1)], w)
    if c['lid'] == 'boot': lv = [(U('rg', -.02), .90), (U('rg', .10), .90), (U('dk', -.03), .86), (d.tail(.925), .54), (d.tail(.660), .53)]; Pl(1, lv, w, mir=True); Pl(1, [(U('rg', -.02), -.90), (U('rg', -.02), .90)], w); Pl(1, [(d.tail(.660), -.53), (d.tail(.660), .53)], w)
    if c['lid'] == 'hatch': lv = [(U('su', .015), .93), (rw1 + .05, .90), (d.tail(c['bump'][1] + .16), .775), (d.tail(c['bump'][1] + .03), .765)]; Pl(1, lv, w, mir=True); Pl(1, [(U('su', .015), -.93), (U('su', .015), .93)], w); Pl(1, [(d.tail(c['bump'][1] + .03), -.765), (d.tail(c['bump'][1] + .03), .765)], w)
    for f in c['han']:      # handles to put the fingers behind
        h = c['hh']; col = PLASTIC if c.get('mcol') is not None or name == 'oldhatch' else PAINT; S(1, [(f + .085, h - .020), (f + .085, h + .022), (f - .085, h + .022), (f - .085, h - .020)], M, dim(BLACK, .8), .010, depth=.010); S(1, [(f + .080, h + .002), (f + .080, h + .020), (f - .080, h + .020), (f - .080, h + .002)], G if col is PAINT else M, col, .006, depth=-.006)
    [Sl(2, [(Ra + e * .065 + .001, bh(Ra) - .17), (Ra + e * .065, bh(Ra) - .035), (Ra, bh(Ra) - .034)], .005, 1) or Sl(2, [(Ra + e * .065, bh(Ra) - .168), (Ra, bh(Ra) - .169)], .005, 1) for e in (1, -1)]
    FACE[name](d)
    if bed: P(0, [(U('bf', .05), -.885), (U('bf', .05), .885), (U('dk', -.06), .885), (U('dk', -.06), -.885)], M, PLASTIC, .01, depth=.42, dirn=(0, 0, -1), wall=dim(PLASTIC, 1.2)); Pl(1, [(U('rg', .035), -1), (U('rg', .035), 1)], .020, col=cars.GAP); Sl(1, [(-.612, 1.20), (-.612, .36)], .014, col=cars.GAP)
    m = b.build(vcols=(.32, .64) if q else (.5,), xin=c['xw'] - c['w'] / 2 - .04)
    if q: panels(m, d, c)
    else: cbox(m, M, (0, (Fa + Ra) / 2, rk + .02), (1.16, Fa - Ra + .8, .14), BLACK, 0)
    # --- fittings
    mmirror(m, b, *c['mir'], q, c.get('ms', (.18, .10, .105)), c.get('mcol', PAINT), PLASTIC)
    fh, rh = c['plates']; pf = max(D(d.fas(fh + e))[0] for e in (-.076, 0, .076)); pr = min(D(d.tail(rh + e))[0] for e in (-.076, 0, .076)) if c.get('pr') is None else c['pr']; kp = Mesh(); mplate(kp, pf + .004, fh, 1, min(q, 1), ''); mplate(m, pr + .004, rh, -1, min(q, 1), '')
    for part, L in kp.p.items(): m.p.setdefault('n1' if part == G else f'm{PART["front"]}', []).extend(L)
    if hi: av_liner(m, b, U('cw', .02), U('rr', .10) if van or bed else U('rg', -.02), bh(0) - .02, dim(lin('#8a8478'), .5)); mcabin(m, b, c, q)
    elif q: cars.LEAN[0] = 1; av_liner(m, b, U('cw', .02), U('rr', .10) if van or bed else U('rg', -.02), bh(0) - .02, dim(lin('#8a8478'), .5)); mcabin(m, b, c, q); cars.LEAN[0] = 0
    if q:
        wiper(m, b, ws0 - .012, .58, ws0 + .014, -.14); wiper(m, b, ws0 - .012, -.16, ws0 + .014, -.80); cbox(m, M, (0, (Fa + Ra) / 2, rk + .05), (1.10, Fa - Ra + .5, .10), BLACK, 0); cbox(m, M, (0, D(U('fm'))[0] - .17, c['bump'][0] - .11), (1.36, .08, .15), dim(GREY, .5), 0); cbox(m, M, (0, D(U('fm'))[0] - .24, rk + .22), (1.24, .04, .36), dim(BLACK, .6), 0)
        tube(m, M, [(-.52, Ra - b.R - .1, rk + .02), (-.52, D(U('rd'))[0] + .02, rk + .02)], .024, dim(GREY, .45), 6 if hi else 4)
        if hi and name in ('oldpickup', 'oldvan', 'oldestate'): [cbox(m, M, (s * (c['xw']), a - r - .055, r * .62), (c['w'] * .9, .008, .22), BLACK, 0) for s in (-1, 1) for a in (Ra,)]
        if c.get('mast', 0): e = E(U('cw', -.12)); tube(m, M, [(e[0] * 0 + b.at(*e) - .06, e[0], e[1]), (b.at(*e) - .06, e[0] - .10, e[1] + .72)], .003 if hi else .004, GREY, 3, False)
    if c.get('rails') and q: kk = Mesh(); fs = np.linspace(.0, U and (-1.52 if name != 'oldestate' else -1.80), 5 if hi else 3); er = lambda f: float(np.interp(-f, -b.F[b.U < U('sp'), 2], b.F[b.U < U('sp'), 3])); tube(kk, M, [(b.at(f, er(f)) - .055, f, er(f) + (.055 if 0 < i < len(fs) - 1 else .015)) for i, f in enumerate(fs)], .013, PLASTIC if name == 'oldsuv' else CHROME, 5 if hi else 3, False); both(m, kk)
    if bed and not q: cbox(m, M, (0, -1.54, 1.02), (1.42, 1.66, .01), dim(PLASTIC, .6), 0)
    if van and q: cbox(m, M, (0, .56, 1.15), (1.80, .03, 1.45), lin('#6b6458'), 0)
    wheels(m, c, q); base = m; opt = Mesh()
    if not os.environ.get('PLAIN'): options(opt, d, c, q, panes)
    return base, opt

def door_quads(d, c):
    """The far model has no shut lines; its doors, bonnet and lid are four-cornered fields of paint that know their number."""
    d1, d2, d3 = c['doors']; b = d.b; si = d.rk + c['sillh']; bh = lambda f: float(b.belt(f)); pid = lambda n: PAINT * [1, 1, 1, (255 - PANEL[n]) / 255]; d3 = d3 if d3 is not None else d2
    for s, e in ((1, 'R'), (-1, 'L')):
        d.S(0, [(d1, si), (d1, bh(d1)), (d2, bh(d2)), (d2, si)], G, pid('doorF' + e), where=s)
        if d3 < d2: d.S(0, [(d2, si), (d2, bh(d2)), (d3, bh(d3)), (d3 + .16, si)], G, pid('doorR' + e), where=s)
        d.S(0, [(d1 + .02, bh(d1) - .02), (d1 + .02, si), (d.Fa - b.R, si), (d.Fa - b.R * .9, b.r + b.R * .55), (d.Fa, b.r + b.R + .03), (d.Fa + b.R + .02, c['bump'][0] + .03), (d.Fa + b.R + .02, bh(d.Fa + b.R) - .03)], G, pid('wing' + e), where=s)
    hw = c['hood']; U = d.U; d.P(0, [(U('cw', -.03), -hw), (U('cw', -.03), hw), (U('fn', .04), hw - .06), (U('fn', .04), .06 - hw)], G, pid('bonnet'))
def panels(m, d, c):
    """Paint is cut into panels by the shut lines: triangles that hang together are one panel, and where its middle lies says which."""
    P, N, C = soup(m, G); pure = (np.abs(C - 1) < 1e-6).all((1, 2)); I = np.flatnonzero(pure); X = P[I]; _, v = np.unique(np.round(X.reshape(-1, 3) * 5000).astype(np.int64), axis=0, return_inverse=True); v = v.reshape(-1, 3); from_ = np.arange(v.max() + 1)
    def root(a):
        while from_[a] != a: from_[a] = from_[from_[a]]; a = from_[a]
        return a
    for a, b_, e in v: r0 = root(a); from_[root(b_)] = r0; from_[root(e)] = r0
    g = np.array([root(a) for a in v[:, 0]]); ar = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1) / 2; d1, d2, d3 = c['doors']; d3 = d3 if d3 is not None else -99; found = {}
    for k in np.unique(g):
        s = g == k; A = ar[s].sum(); o = (X[s].mean(1) * ar[s][:, None]).sum(0) / A; lo, hi = X[s].reshape(-1, 3).min(0), X[s].reshape(-1, 3).max(0); side = 'R' if o[0] > 0 else 'L'; n = None
        if A < .02: continue
        if abs(o[0]) > .5 and hi[0] * lo[0] > 0:
            if lo[1] > d2 - .06 and hi[1] < d1 + .10: n = 'doorF' + side
            elif d3 > -90 and lo[1] > d3 - .30 and hi[1] < d2 + .06: n = 'doorR' + side
            elif lo[1] > d1 - .20 and lo[2] < d.b.r + d.b.R: n = 'wing' + side
        elif lo[1] > .2 and lo[2] > c['bump'][0] - .03 and o[1] > .9: n = 'bonnet' if hi[2] > .8 and A > .4 else None
        elif lo[1] > .8 and hi[2] < c['bump'][0] + .03: n = 'front'
        elif hi[1] < -1.2 and c['bump'][1] and hi[2] < c['bump'][1] + .03: n = 'rear'
        elif hi[1] < -1.2 and c['bump'][1]: n = 'boot'
        if n: found[n] = round(found.get(n, 0) + float(A), 2); C[I[s], :, 3] = (255 - PANEL[n]) / 255      # a rubbing strip parts a door in two
    print('  panels', found); m.p[G] = [(P, N, C)]; b = d.b
    # lamps, slots and grilles that sit in the front bumper leave with it
    for part, to in ((G, 'n1'), (M, f'm{PART["front"]}')):
        P, N, C = soup(m, part); o = P.mean(1); k = (C[:, 0, 3] < .5) & (o[:, 1] > d.Fa + b.R + .01) & (o[:, 2] < c['bump'][0]) & (np.abs(N[:, :, 2]).min(1) < .95); m.p[part] = [(P[~k], N[~k], C[~k])]; m.p[to] = [(P[k], N[k], C[k])]

# ---------------------------------------------------------------- what not every car has
def options(m, d, c, q, panes):
    b, U, D, E = d.b, d.U, d.D, d.E; van, bed = c.get('van'), c.get('bed'); hi = q == 2; part = lambda n: f'm{PART[n]}'; name = [n for n in OLD if OLD[n]['prof'] is c['prof']][0]; rng = np.random.default_rng(len(name) * 7 + 3)
    # a rack on the roof and what is on it
    f0, f1 = dict(oldsedan=(.02, -.85), oldhatch=(.0, -1.15), oldsuv=(.05, -1.45), oldpickup=(-.62, -2.36), oldvan=(.75, -2.25), oldestate=(.05, -1.75))[name]; roof = lambda f: float(np.interp(-f, -b.F[(b.U > U('wt')) & (b.U < U('rr', .001)), 0], b.F[(b.U > U('wt')) & (b.U < U('rr', .001)), 1])); K = part('rack'); L = part('load')
    if bed:             # a frame of steel tube over the bed, with planks and a ladder on it
        top = 1.66; x = .80
        for f in (f0 - .06, f1): tube(m, K, [(-x, f, 1.04), (-x, f, top), (x, f, top), (x, f, 1.04)], .022, PLASTIC, 5 if hi else 3, False)
        [tube(m, K, [(s * x, f0 - .06, top), (s * x, f1, top)], .020, PLASTIC, 5 if hi else 3, False) for s in (-1, 1)]; top += .03; long = (f0 + .55, f1 - .25)
    else:
        n = 3 if van else 2; top = roof((f0 + f1) / 2) + .10; x = E(U('rm'))[0] * 0 + b.at(E(U('rm'))[0], E(U('rm'))[1]) - .04
        for f in np.linspace(f0, f1, n): h = roof(f) + .075; cbox(m, K, (0, f, h), (2 * x, .035, .022), PLASTIC, 0); [cbox(m, K, (s * (x - .02), f, h - .05), (.035, .05, .11), PLASTIC, 0) for s in (-1, 1)]
        long = (f0 + .35, f1 - .30); top = roof(f0) + .10
    if van or bed:      # ladder: two rails and rungs; two planks beside it
        for s in (0, .36): cbox(m, L, (-.62 + s, sum(long) / 2, top + .045), (.030, long[0] - long[1], .075), lin('#a8752c') if van else lin('#8f9498'), 0)
        for f in np.arange(long[1] + .15, long[0], .32 if hi else .64): cbox(m, L, (-.44, f, top + .045), (.36, .028, .028), lin('#a8a49a'), 0)
        [cbox(m, L, (x_, sum(long) / 2 - .1, top + .02 + h), (.14, (long[0] - long[1]) * .92, .038), lin('#9a7a4e'), 0) for x_, h in ((.22, 0), (.38, 0), (.28, .040))]
    elif name in ('oldsuv', 'oldestate'):   # a surfboard, deck down, with its strap
        t = np.linspace(-1, 1, 11 if hi else 7); w = .27 * np.sqrt(np.maximum(0, 1 - np.abs(t) ** 2.6)); y = sum(long) / 2 + .1 + t * 1.20; h = top + .045 + .055 * t ** 4; R = np.stack([np.stack([-w, y, h + .02], 1), np.stack([0 * w, y, h + .060], 1), np.stack([w, y, h + .02], 1), np.stack([0 * w, y, h - .020], 1)], 1) + [.16, 0, 0]
        m.quads(L, [[R[i][j], R[i][(j + 1) % 4], R[i + 1][(j + 1) % 4], R[i + 1][j]] for i in range(len(t) - 1) for j in range(4)], lin('#c9c1a4'), 60); [cbox(m, L, (.16, f, top + .072), (.60, .035, .012), lin('#22324a'), 0) for f in (f0, f1)]
    else: blob(m, L, (.12, (f0 + f1) / 2, top + .17), (.78, 1.35, .36), lin('#1c1e20'), .32, 12 if hi else 8, 6 if hi else 4)
    if name == 'oldsedan': tarp(m, d, c, q)
    if name == 'oldvan': camper(m, b, q)
    if not q: return
    # a paper under the wiper
    u = U('cw', .16); Q = np.array([b.on(u + a, v, .012) for a, v in ((0, -.52), (0, -.40), (.20, -.38), (.20, -.50))]); m.quads(part('ticket'), [Q[::-1]], lin('#d9d6c4'), 0); Q2 = np.array([b.on(u + a, v, .014) for a, v in ((.02, -.51), (.02, -.41), (.05, -.408), (.05, -.508))]); m.quads(part('ticket'), [Q2[::-1]], lin('#2c5a86'), 0)
    # plastic over the window behind the driver, held with tape
    j = 1 if len(panes) > 1 else 0; poly = Polygon(panes[j]).buffer(.020, join_style='mitre'); k = Mesh(); kb = part('bag'); pts = [(f, h) for f in np.linspace(poly.bounds[0], poly.bounds[2], 7) for h in np.linspace(poly.bounds[1], poly.bounds[3], 5) if poly.buffer(-.04).contains(shapely.Point(f, h))]
    wob = lambda p: b.side(p) + np.stack([.010 + .007 * np.sin(p[:, 0] * 31 + p[:, 1] * 13) * np.sin(p[:, 1] * 27 - p[:, 0] * 9), 0 * p[:, 0], 0 * p[:, 0]], 1); ring = np.array(poly.exterior.coords)[:-1]; inner = np.array(poly.buffer(-.030, join_style='mitre').exterior.coords)[:-1]
    patch(k, wob, [Reg(ring, kb, lin('#5f7f9c')), Reg(inner, kb, lin('#aeb4b4'))], [], pts if hi else [], seg=.10 if hi else .4, bseg=.03); m.merge(k, MIRX, True)
    # crumbs of the window that went, on the road below it: green in the mass, white where they catch the light
    f_, x_ = (poly.bounds[0] + poly.bounds[2]) / 2, b.at(0, .6); GL_ = [lin(h) for h in ('#a9c4bd', '#c6d6d0', '#7f9f97', '#dfe8e4')]; T4, CG = [], []
    for i in range(70 if hi else 0):
        o = np.array([-(x_ + .10 + abs(rng.normal(0, .20))), f_ + rng.normal(0, .30), .008 + rng.uniform(0, .006)]); l = rng.uniform(.006, .015); an = rng.uniform(0, 6.28); T4.append([o + [l * math.cos(an + k_), l * math.sin(an + k_), rng.uniform(0, .008)] for k_ in (0, 2.1, 4.2)]); CG.append(GL_[i % 4])
    if T4: m.tris(part('crumbs'), np.array(T4), np.array(CG), 0)
    # the city's notice that it will be towed: a bright sheet inside the windscreen, one more on the window behind the driver's
    for u0, v0, v1, l in ((.24, .30, .56, .30),):
        Q = np.array([b.on(U('cw', a), v, .034) for a, v in ((u0, v0), (u0, v1), (u0 + l, v1 - .02), (u0 + l, v0 - .02))]); m.quads(part('notice'), [Q[::-1]], lin('#e8641e'), 0)
        for i in range(4): a = u0 + .05 + i * .058; Q = np.array([b.on(U('cw', a + e), v, .037) for e, v in ((0, v0 + .02), (0, v1 - .03), (.030 if i == 3 else .018, v1 - .03), (.030 if i == 3 else .018, v0 + .02))]); m.quads(part('notice'), [Q[::-1]], lin('#1b1714'), 0)
    # a wheel off: the bare brake disc on its hub, and a jack under the sill
    r_, xw = c['r'], c['xw']; jk = part('jack')
    for f in c['ax']:
        s = 1 if f > 0 else -1; hub = lambda p, f=f: p * np.array([-1, 1, 1.]) + np.array([-(xw - .03), f, r_ + .05]); k = Mesh(); lathe(k, jk, [(-.02, r_ * .50), (.0, r_ * .50), (.004, r_ * .24), (.050, r_ * .22), (.055, 0)], 18 if hi else 8, [dim(GUN, .8), lin('#8b8178'), lin('#6e4b36'), lin('#6e4b36')], None, 30); m.merge(k, hub, True)
        y, X_ = f - s * (b.R + .16), -(b.at(0, .5) - .16); h_ = d.rk + .035
        for e in (-1, 1): tube(m, jk, [(X_, y, .03), (X_, y + e * .13, h_ * .52), (X_, y, h_)], .012, lin('#3f4245'), 4, False)
        cbox(m, jk, (X_, y, .015), (.10, .16, .03), lin('#3f4245'), 0); cbox(m, jk, (X_, y, h_), (.07, .10, .03), lin('#3f4245'), 0); tube(m, jk, [(X_, y - .14, h_ * .52), (X_, y + .14, h_ * .52), (X_ - .30, y + .14 + .05, h_ * .45)], .007, lin('#74777a'), 4, False)
    # stickers on the tail: a permit, a round one, two lines of something once believed in
    hs = (c['bump'][1] or .60) + .055; T = d.tail
    for x0, x1, h0, h1, col in ((.50, .60, -.02, .05, '#c8a92b'), (-.62, -.50, .02, .10, '#2e6a4f'), (-.46, -.20, .0, .055, '#d5d2c6'), (.24, .44, .015, .065, '#8d2f2a')):
        if van or bed: h0, h1 = h0 + .32 - (.14 if bed else 0), h1 + .32 - (.14 if bed else 0)
        Q = np.array([b.on(T(hs + a), v, .003) for a, v in ((h0, x0), (h0, x1), (h1, x1), (h1, x0))]); n_ = np.cross(Q[1] - Q[0], Q[2] - Q[0])[1]; m.quads(part('stickers'), [Q if n_ < 0 else Q[::-1]], lin(col), 0)
        if hi:                                                      # what is printed on it: bars as wide as words, a sun over two waves, a number and its rule
            ink = lin('#f1ede2') if col in ('#2e6a4f', '#8d2f2a') else lin('#23272b')
            for a0, a1, b0, b1 in {'#c8a92b': ((.10, .90, .08, .24), (.18, .52, .36, .84), (.60, .82, .36, .84)), '#2e6a4f': ((.36, .64, .58, .86), (.12, .60, .34, .46), (.40, .88, .14, .26)), '#d5d2c6': ((.05, .30, .56, .82), (.35, .47, .56, .82), (.52, .93, .56, .82), (.05, .42, .18, .42), (.48, .78, .18, .42)), '#8d2f2a': ((.08, .44, .30, .72), (.52, .60, .30, .72), (.66, .92, .30, .72))}[col]:
                q = np.array([b.on(T(hs + h0 + (h1 - h0) * v), x0 + (x1 - x0) * u, .0055) for u, v in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))]); z_ = np.cross(q[1] - q[0], q[2] - q[0])[1]; m.quads(part('stickers'), [q if z_ < 0 else q[::-1]], ink, 0)
    # a boot on the front wheel at the street side
    r, X, f = c['r'], -(c['xw'] + c['w'] / 2), d.Fa; Y = lin('#c98f0c'); kb = part('boot'); lathe(m, kb, [(-.045, r * .52), (-.050, r * .50), (-.055, 0)], 12 if hi else 7, Y, lambda p: p * np.array([1, 1, 1.]) + np.array([X, f, r]), 30)
    m.p[kb] = [(P_[:, ::-1], -N_[:, ::-1], C_) if 0 else (P_, N_, C_) for P_, N_, C_ in m.p[kb]]; tube(m, kb, [(X - .03, f + .02, r), (X - .03, f + r * .75, r * .62), (X - .02, f + r * 1.06, r * .55), (X + .16, f + r * 1.08, r * .55)], .030, Y, 5 if hi else 3); tube(m, kb, [(X - .03, f - .02, r), (X - .03, f - r * .80, r * .60), (X - .02, f - r * 1.08, r * .52), (X + .16, f - r * 1.10, r * .52)], .030, Y, 5 if hi else 3); cbox(m, kb, (X - .075, f, r), (.05, .15, .10), dim(Y, .55), .01)
    # leaves blown against the wheels
    if hi:
        COL = [lin(h) for h in ('#7a5a2c', '#5b4325', '#93702f', '#4a3a24', '#6d4a26')]; T3, CC = [], []
        for a in c['ax']:
            for s in (-1, 1):
                for i in range(16): z = rng.normal(0, .16); y = a + rng.choice([-1, 1]) * (r * .62 + abs(rng.normal(0, .14))); x_ = s * (c['xw'] + z * .8); an = rng.uniform(0, 6.28); l = rng.uniform(.020, .038); o = np.array([x_, y, .012 + rng.uniform(0, .02)]); u_, v_ = np.array([math.cos(an), math.sin(an), rng.uniform(-.2, .2)]) * l, np.array([-math.sin(an), math.cos(an), rng.uniform(-.2, .2)]) * l * .6; T3 += [[o - u_, o - v_, o + u_], [o - u_, o + u_, o + v_]]; CC += [COL[i % 5]] * 2
        T3 = np.array(T3); n_ = np.cross(T3[:, 1] - T3[:, 0], T3[:, 2] - T3[:, 0])[:, 2] < 0; T3[n_] = T3[n_][:, ::-1]; m.tris(part('leaves'), T3, np.array(CC), 0)
def camper(m, b, q):
    """A van to live in: windows cut into the sides with curtains behind them, a hatch and a small sun panel on the roof."""
    K = f'm{PART["camper"]}'; k = Mesh(); X = lambda f, h, o: (float(b.at(f, h)) + o, f, h)
    def sheet(f0, f1, h0, h1, o, col): k.quads(K, [[X(f0, h0, o), X(f1, h0, o), X(f1, h1, o), X(f0, h1, o)][::-1 if f1 < f0 else 1]], col, 0)
    for f0, f1, cols in ((.10, -.62, ('#6b5a48', '#8b7a62')), (-.82, -1.95, ('#76604c', '#927f66'))):
        sheet(f0, f1, 1.17, 1.63, .008, INK); sheet(f0 - .035, f1 + .035, 1.205, 1.595, .010, lin('#171c20')); n = 6 if q == 2 else 2; w = (f0 - f1 - .09) / n
        for i in range(n):
            if i == n // 2: continue
            a = f0 - .045 - w * i; sheet(a, a - w * .96, 1.21, 1.59, .012, lin(cols[i % 2]))
    both(m, k); top = 2.06; cbox(m, K, (.10, -.35, top + .05), (.52, .52, .11), lin('#c8c6bd'), .03 if q == 2 else 0); cbox(m, K, (0, -1.55, top + .045), (1.30, .78, .035), lin('#10151f'), 0); cbox(m, K, (0, -1.55, top + .036), (1.34, .82, .030), lin('#9a9ea0'), 0)
def extras(name, q):
    """The same for a modern shape: racks, and a ladder on the delivery van."""
    m = Mesh(); hi = q == 2; K, L = f'm{PART["rack"]}', f'm{PART["load"]}'
    if name == 'van':
        top = 2.505
        for f in (.55, -.75, -2.05): cbox(m, K, (0, f, top + .105), (1.62, .045, .030), PLASTIC, 0); [cbox(m, K, (s * .79, f, top + .01), (.035, .06, .20), PLASTIC, 0) for s in (-1, 1)]
        for s in (0, .38): cbox(m, L, (-.62 + s, -.80, top + .16), (.030, 3.2, .080), lin('#a8672a'), 0)
        for f in np.arange(-2.25, .75, .32 if hi else .64): cbox(m, L, (-.43, f, top + .16), (.38, .030, .030), lin('#a8a49a'), 0)
        tube(m, L, [(.45, .60, top + .17), (.45, -2.2, top + .17)], .055, lin('#cfd0cc'), 8 if hi else 4)
    elif name == 'pickup':
        x, top = .90, 1.93
        for f in (-1.05, -2.62): tube(m, K, [(-x, f, 1.28), (-x, f, top), (x, f, top), (x, f, 1.28)], .024, PLASTIC, 5 if hi else 3, False)
        [tube(m, K, [(s * x, -.55, top), (s * x, -2.75, top)], .022, PLASTIC, 5 if hi else 3, False) for s in (-1, 1)]; [cbox(m, L, (h, -1.5, top + .045), (.14, 2.7, .040), lin('#9a7a4e'), 0) for h in (-.3, -.12, .10)]
    elif name in ('suv', 'boxy', 'cross'):
        top, x, f0, f1, w = dict(suv=(1.705, .62, -.25, -1.25, .74), boxy=(1.86, .66, -.1, -1.2, .80), cross=(1.615, .58, -.30, -1.05, .70))[name]
        for f in (f0, f1): cbox(m, K, (0, f, top + .050), (2 * x, .060, .022), PLASTIC, 0); [cbox(m, K, (s * (x - .02), f, top + .005), (.06, .08, .09), PLASTIC, 0) for s in (-1, 1)]
        blob(m, L, (.06, (f0 + f1) / 2 - .05, top + .235), (w, 1.55, .34), lin('#17191b'), .34, 12 if hi else 8, 6 if hi else 4)
    return m
def tarp(m, d, c, q):
    """A cover of grey cloth over the whole car, down to the middle of the wheels."""
    b = d.b; st = b.stations(.02, .34 if q == 2 else .7); T = b.tab(st); K = f'm{PART["cover"]}'; R = []
    for i, (df, dh, ef, eh) in enumerate(T):
        if dh < .50: continue
        w = b.at(ef, min(eh, float(b.belt(ef)))); t = i * 1.7; low = .235 + .025 * math.sin(t); nose = abs(ef) > 1.9
        R.append([(0, df, dh + .035), (w * .55, df * .985 + ef * .015, dh + .030), (b.at(ef, eh) + .015, ef, eh + .030), (w + .045 + .012 * math.sin(t * 2), ef, min(eh, float(b.belt(ef)) - .05)), (w + .060 + .020 * math.sin(t * 3), ef, .58), (w + .050 + .030 * math.sin(t * 5), ef, low)])
    R = np.array(R); f = R[:, :, 1]; Q = [[R[i][j], R[i][j + 1], R[i + 1][j + 1], R[i + 1][j]] for i in range(len(R) - 1) for j in range(5)]
    for e, s in ((0, 1), (-1, -1)): A = R[e].copy(); B = A.copy(); B[:, 2] = np.minimum(B[:, 2], .30); B[:, 1] += s * .05; Q += [[A[j], B[j], B[j + 1], A[j + 1]][::1 if s > 0 else -1] for j in range(3)]
    k = Mesh(); k.quads(K, [z[::-1] for z in Q], lin('#6e7274'), 60); P, N, C = k.p[K][0]
    if N[:, :, 0].sum() < 0: k.p[K] = [(P[:, ::-1], -N[:, ::-1], C)]
    both(m, k)

def join(m, q):
    """All parts but the glass as one, each point marked with what it is. Paint keeps its panel number a pane its 5 (wear.js: wrPane) and black glass its 3 (look.js: LKHARD). Until 26 December 2026 the 5 was wiped off here:
    every window of a car more than 13 m away was then dull black plastic to the shader, and the low sun lay on all of it as one white sheet with the leaves' shade jumping about in it."""
    o = Mesh(); code = dict(matte=51, wheels=51, lamps=26, brake=26, n1=1)
    for k, L in m.p.items():
        if k == 'glass': o.p[k] = L; continue
        a = code.get(k, int(k[1:]) if k[0] == 'm' and k[1:].isdigit() else 0)
        for P, N, C in L:
            C = C.copy(); C[..., 3] = np.where((C[..., 3] > .5) | (a == 0) & (np.abs(C[..., 3] * 255 - 4) < 1.5), C[..., 3], a / 255); o.p.setdefault(G, []).append((P, N, C))
    return o
def make(name):
    for q, e in ((2, ''), (1, '_mid'), (0, '_lo')):
        if str(q) not in os.environ.get('QS', '210'): continue
        m, opt = old(name, q); bake(m, .6, rays=40, even=True); opt.p and bake(opt, .35, rays=16, even=True)
        for k, L in opt.p.items(): m.p.setdefault(k, []).extend(L)
        write(join(m, q), f'{cars.OUT}/{name}{e}.glb')
