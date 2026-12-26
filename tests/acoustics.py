# Holds every sound of the game against the law it has to obey. Sources of the laws and what they mean: docs/sound.md
#   node tests/acoustics.js /tmp/a && python3 tests/acoustics.py /tmp/a [/tmp/before] [--pictures]
# One line for each law: what was measured, what it should be, the error in units of the tolerance's edge, a verdict.
import json, os, sys, numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, resample_poly, spectrogram, hilbert, butter, sosfiltfilt
SR, C, OCT = 48000, 339.7, np.array([63, 125, 250, 500, 1000, 2000, 4000, 8000.])   # speed of sound at 14 deg C
db = lambda p: 10 * np.log10(np.maximum(p, 1e-20))
def A(f): q = np.asarray(f, float)**2; return 1.2589 * 12194**2 * q * q / ((q + 20.6**2) * np.sqrt((q + 107.7**2) * (q + 737.9**2)) * (q + 12194**2) + 1e-30)
def small(f): s = 1j * np.asarray(f, float) / 420; H = s * s / (s * s + s + 1); return np.abs(H * (1 + .35 * np.exp(-(np.log2(np.maximum(f, 1) / 3000))**2 / .6)) / (1 + (np.asarray(f) / 14000)**4))  # the speaker of a phone, about: 12 dB an octave below 420 Hz
def filt(x, H): n = len(x) + SR // 2; f = np.fft.rfftfreq(n, 1 / SR); return np.fft.irfft(np.fft.rfft(x, n) * H(f), n)[:len(x)]
def psd(x, n=16384):
    w = np.hanning(n); P = 0; k = 0
    for i in range(0, max(1, len(x) - n + 1), n // 2): y = x[i:i + n]; y = np.pad(y, (0, n - len(y))); P = P + np.abs(np.fft.rfft(y * w))**2; k += 1
    return np.fft.rfftfreq(n, 1 / SR), P / k / (w**2).sum() / n * 2    # sums up to the mean square
def pw(x, lo=20, hi=2e4, weight=A): f, P = psd(x, min(16384, len(x))); k = (f > lo) & (f < hi); return db((P * (weight(f)**2 if weight else 1))[k].sum())
def octaves(x, B=OCT, frac=1, weight=None): f, P = psd(x); P = P * (weight(f)**2 if weight else 1); r = 2**(.5 / frac); return np.array([db(P[(f >= b / r) & (f < b * r)].sum()) for b in B])
def fast(x, tau=.125, weight=A): y = filt(x, weight)**2 if weight else x * x; a = np.exp(-1 / (tau * SR)); return db(lfilter([1 - a], [1, -a], y))
def slope(x, y): return np.polyfit(np.log10(x), y, 1)[0]
def absorb(f, T=14, rh=70, pa=101.325):   # ISO 9613-1, dB per metre
    T += 273.15; T0, T1 = 293.15, 273.16; ps = 10**(-6.8346 * (T1 / T)**1.261 + 4.6151); h = rh * ps * 101.325 / pa; pr = pa / 101.325
    fo = pr * (24 + 4.04e4 * h * (.02 + h) / (.391 + h)); fn = pr * (T / T0)**-.5 * (9 + 280 * h * np.exp(-4.17 * ((T / T0)**(-1 / 3) - 1))); f = np.asarray(f, float)
    return 8.686 * f * f * (1.84e-11 / pr * (T / T0)**.5 + (T / T0)**-2.5 * (.01275 * np.exp(-2239.1 / T) / (fo + f * f / fo) + .1068 * np.exp(-3352 / T) / (fn + f * f / fn)))
def cnossos(v):   # sound power of a car at v m/s in octave bands 63 Hz to 8 kHz: (rolling, engine)
    k = v * 3.6; AR = np.array([79.7, 85.7, 84.5, 90.2, 97.3, 93.9, 84.1, 74.3]); BR = np.array([30, 41.5, 38.9, 25.7, 32.5, 37.2, 39, 40]); AP = np.array([94.5, 89.2, 88, 85.9, 84.2, 86.9, 83.3, 76.1]); BP = np.array([-1.3, 7.2, 7.7, 8, 8, 8, 8, 8]); return AR + BR * np.log10(k / 70), AP + BP * (k - 70) / 70
def tnm(kind, mph): a, b, c = dict(car=(41.740808, 1.148546, 50.128316), medium=(33.918713, 20.591046, 68.002978), bus=(23.479530, 38.006238, 68.002978))[kind]; return db(mph**(a / 10) * 10**(b / 10) + 10**(c / 10))  # dB(A) at 15 m, FHWA
def lines(x, fr, O, wide=.012, floor=1.2):
    n = len(x); w = np.hanning(n); P = np.abs(np.fft.rfft(x * w))**2 / (w.sum() / 2)**2 / 1.5 / 2; f = np.fft.rfftfreq(n, 1 / SR); r = []
    for o in O: b = max(floor, fr * o * wide); r.append(db(P[(f > fr * o - b) & (f < fr * o + b)].sum()))
    return np.array(r)
def fund(x, f0, span=.03):   # the frequency near f0 whose first harmonics hold most
    n = len(x) * 4; P = np.abs(np.fft.rfft(x * np.hanning(len(x)), n)); f = np.fft.rfftfreq(n, 1 / SR); k = (f > f0 * (1 - span)) & (f < f0 * (1 + span)); return f[k][np.argmax(P[k])]
def repeats(x, lo, hi, band=(300, 6000)):   # likeness of the wave with itself after lo to hi seconds, and when: 1 = the same again
    y = sosfiltfilt(butter(4, band, 'band', fs=SR, output='sos'), x)[::3]; n = len(y); Y = np.fft.rfft(y, 2 * n); a = np.fft.irfft(np.abs(Y)**2)[:n]; e = np.cumsum(y * y); i = np.arange(n); num = a; d = np.sqrt(e[n - 1 - i] * (e[-1] - np.concatenate([[0], e])[i]) + 1e-20); r = num / d; s = SR // 3; k = slice(int(lo * s), int(hi * s)); j = np.argmax(np.abs(r[k])); return abs(r[k][j]), j / s + lo
def rt(x, lo=-5, hi=-25): e = np.cumsum((x**2)[::-1])[::-1]; L = db(e / e[0]); a, b = np.argmax(L < lo), np.argmax(L < hi); return (b - a) / SR * 60 / (lo - hi) if b > a else 0
def drop(x, d=20, w=.01, at=None): n = int(w * SR); c = np.cumsum(np.concatenate([[0], x * x])); L = db((c[n:] - c[:-n]) / n); i = np.argmax(L); k = np.nonzero(L > L[i] - d)[0]; return (k[-1] + n / 2) / SR - at if at is not None else (k[-1] - i) / SR   # at: counted from this moment, else from the loudest
def top50(x, weight=A): y = filt(x, weight) if weight else x; n = int(.05 * SR); c = np.cumsum(np.concatenate([[0], y * y])); return db(((c[n:] - c[:-n]) / n).max())
def truepeak(a): return max(20 * np.log10(np.abs(resample_poly(a[i:i + SR * 4, c], 4, 1)).max() + 1e-9) for c in (0, 1) for i in range(0, len(a), SR * 4))
def load(d, k): return np.fromfile(f'{d}/{k}.f32', '<f4').reshape(-1, 2).astype(float), json.load(open(f'{d}/{k}.json'))
def cut(x, a, b): return x[int(a * SR):int(b * SR)]

TRAFFIC = {125: 6.6, 250: 3.2, 500: .4, 1000: 0, 2000: -5.2, 4000: -15.6}   # traffic noise of EN 1793-3 without its A-weighting, 300 m of air behind it
def note(x, f0, wide=.06):   # the mean frequency of one note over the whole cut, from its phase: finer than any spectrum
    y = hilbert(sosfiltfilt(butter(3, (f0 * (1 - wide), f0 * (1 + wide)), 'band', fs=SR, output='sos'), x)); n = len(y) // 8; y = y[n:-n]; d = y[1:] * np.conj(y[:-1]); return np.angle(d.sum()) * SR / 2 / np.pi
def images(W, r, rho2=.82, N=40): n = np.arange(1, N); return -db((2 * rho2**n * r * r / (r * r + (2 * W * n)**2)).sum())   # direct sound over all mirror images between two fronts W to each side, heard r behind
def sabine(W, H=12, front=.18, ground=.05): return .161 * 2 * W * H / (2 * H * front + 2 * W * ground + 2 * W)   # a street as a room whose ceiling swallows all

def measure(d):
    R = []; X = {}; CV = {}; have = lambda k: os.path.exists(f'{d}/{k}.f32')
    def row(who, law, want, v, lo, hi, unit='', src=''): R.append((who, law, want, float(v), lo, hi, unit, None, src))
    def curve(key, who, law, x, want, got, lim, unit='dB', src='', free=True):   # point by point. free: only the shape counts, because the game's loudness has no zero of its own
        want, got = np.asarray(want, float), np.asarray(got, float); e = got - want; e = e - (e.mean() if free else 0); k = np.argmax(np.abs(e)); CV[key] = dict(x=list(map(float, x)), want=(want + (np.mean(got - want) if free else 0)).tolist(), got=got.tolist(), who=who, law=law); R.append((who, law, f'rms under {lim} {unit}', float(np.sqrt((e**2).mean())), 0, lim, unit, f'{e[k]:+.1f} at {x[k]:g}', src))
    if have('idle'):
        a, _ = load(d, 'idle'); m = a.mean(1); s = cut(m, 2, 27); seg = [fund(cut(m, t, t + 1.5), 40, .05) for t in np.arange(2, 25, 1.5)]
        row('own engine, idle', '3rd order = 3 rpm / 60', '40.0 Hz at 800 rpm', np.mean(seg), 39.6, 40.4, 'Hz', 'order'); row('own engine, idle', 'revs hunt', '.2 to 1.5 %', np.std(seg) / np.mean(seg) * 100, .2, 1.5, '%', 'own'); q = repeats(s, 1.5, 20); row('own engine, idle', 'no loop comes round (likeness)', 'under .3', q[0], 0, .3, '', 'own'); X['idle dBA'] = pw(s)
    if have('grid'):
        a, j = load(d, 'grid'); m = a.mean(1); O = np.arange(.5, 40.5, .5); G = {}
        for i, (r, l) in enumerate(j['Q']): s = cut(m, 2 + i * 2.5 + .5, 4.5 + i * 2.5 - .05); fr = max(np.linspace(r * .99, r * 1.01, 41), key=lambda q: lines(s, q / 60, [3, 6, 9]).max()) / 60; f, P = psd(s, 32768); G[r, l] = (fr, lines(s, fr, O), pw(s), s, f, P)
        rs = [1500, 2500, 3500, 4500, 5500, 6500, 7200]; f3 = [note(G[r, 1][3], r / 20, .08) for r in rs]; e = (np.array(f3) / (np.array(rs) / 20) - 1) * 100; CV['order3'] = dict(x=rs, want=[r / 20 for r in rs], got=f3, who='own engine', law='3rd order'); R.append(('own engine, full load, 1,500 to 7,200 rpm', 'firing note f = 3 rpm / 60', 'rms under 1 %', float(np.sqrt((e**2).mean())), 0, 1, '%', f'{e[np.argmax(np.abs(e))]:+.2f} % at {rs[int(np.argmax(np.abs(e)))]}', 'order'))
        main = O % 3 == 0; half = O % 3 == 1.5; other = ~(main | half); share = lambda r, l, k: db((10**(G[r, l][1][k & (O < 25)] / 10)).sum()) - db((10**(G[r, l][1][O < 25] / 10)).sum()); CV['orders'] = {str(r): (O.tolist(), G[r, 1][1].tolist(), G[r, 0][1].tolist()) for r in (2500, 4500, 7200)}
        def clear(r, l): fr, _, _, _, f, P = G[r, l]; n = 0; return sum(1 for o in np.arange(.5, 12.5, .5) if P[np.abs(f - o * fr) < 2.5].max(initial=0) > 4 * np.median(P[np.abs(f - o * fr) < fr * .45]))   # orders 6 dB or more over the floor
        q = [clear(r, 1) / max(1, clear(r, 0)) for r in (1500, 2500)]; X['orders 6 dB over the floor, full / off'] = [(r, clear(r, 1), clear(r, 0)) for r in (1500, 2500, 4500)]; row('own engine, 1,500 to 3,000 rpm', 'more orders clear the noise at full load than on the overrun (6 dB, up to the 12th)', '1.3 to 1.8 times', np.mean(q), 1.3, 1.8, 'x', 'sonodyno')
        for r in (2500, 4500): row(f'own engine, full load, {r} rpm', 'half orders 1.5, 4.5, 7.5 of unlike headers', '-12 to -2 dB of all orders', share(r, 1, half), -12, -2, 'dB', 'osu')
        up = lambda r: [db(G[r, l][5][(G[r, l][4] > a) & (G[r, l][4] < b)].sum()) for a, b in ((1000, 5000), (60, 400)) for l in (1, 0)]
        for r in (2500, 4500): u = up(r); row(f'own engine, {r} rpm', 'load lifts the top most: 1-5 kHz against 60-400 Hz', '3 to 15 dB more', u[0] - u[1] - u[2] + u[3], 3, 15, 'dB', 'sonodyno')
        CV['load'] = [db(G[2500, 1][5][(G[2500, 1][4] > a) & (G[2500, 1][4] < b)].sum()) - db(G[2500, 0][5][(G[2500, 0][4] > a) & (G[2500, 0][4] < b)].sum()) for a, b in ((60, 400), (400, 1000), (1000, 5000))]
        row('own engine, full load, 2,500 to 7,200 rpm', 'level grows with 30 to 50 log10(rpm)', '30 to 50', slope(rs[1:], [G[r, 1][2] for r in rs[1:]]), 30, 50, 'dB/dec', 'priede'); CV['engine level'] = dict(x=rs, got=[G[r, 1][2] for r in rs], off=[G[r, 0][2] for r in rs]); X['engine loose orders'] = {r: round(share(r, 1, other), 1) for r in (2500, 4500, 7200)}; X['full over off dB'] = {r: round(G[r, 1][2] - G[r, 0][2], 1) for r in rs}
    if have('sweep'):
        a, j = load(d, 'sweep'); m = a.mean(1); T = np.array(j['rows']); ts = np.arange(3, 9.6, .25); er = [(fund(cut(m, t - .06, t + .06), np.interp(t, T[:, 0], T[:, 1]) / 20, .06) / (np.interp(t, T[:, 0], T[:, 1]) / 20) - 1) * 100 for t in ts]
        R.append(('own engine, pulled from 1,000 to 7,400 rpm', 'firing note follows the revs', 'rms under 1.5 %', float(np.sqrt(np.mean(np.square(er)))), 0, 1.5, '%', f'{er[int(np.argmax(np.abs(er)))]:+.1f} % at {ts[int(np.argmax(np.abs(er)))] - 2:.1f} s', 'order'))
    if have('roll'):
        a, j = load(d, 'roll'); m = a.mean(1); V = np.array(j['V']); s = [cut(m, i * 4.2 + 1, i * 4.2 + 4.1) for i in range(7)]; L = [pw(x) for x in s]; w = 20 * np.log10(A(OCT)); want = [db((10**((cnossos(v)[0] + w) / 10)).sum()) for v in V]
        curve('own tyres', 'own tyres, 20 to 70 mph', 'level against speed: CNOSSOS rolling noise, category 1, A-weighted', (V * 2.237).round()[1:], want[1:], L[1:], 1.5, 'dB', 'cnossos')
        curve('own tyres octaves', 'own tyres, 30 mph, from behind', 'octaves 125 Hz to 4 kHz: CNOSSOS rolling noise', OCT[1:7], cnossos(13.41)[0][1:7], octaves(s[2])[1:7], 4, 'dB', 'cnossos'); X['own tyres repeat (likeness, s)'] = repeats(cut(m, 8.6, 25), 1.5, 12)
    if have('wind'):
        a, j = load(d, 'wind'); m = a.mean(1); V = np.array(j['V']); L = [pw(cut(m, i * 4.2 + 1.2, i * 4.2 + 4.1)) for i in range(7)]; curve('wind', 'own wind, 40 to 80 mph', 'level against speed: U^6, that is 60 log10(v)', (V * 2.237).round()[2:], 60 * np.log10(V[2:]), L[2:], 2, 'dB', 'wind')
    car30 = None
    if have('pass'):
        a, j = load(d, 'pass'); m = a.mean(1); y = {}
        for t, c, v, T in j['Q']: s = cut(m, T - 4.4, T + 4.4); y[t, c, v] = (s, fast(s).max())
        car = {v: y['sedan', 1, v][1] for v in (4.5, 8.94, 13.41, 17.9)}; car30 = car[13.41]; curve('passing', 'passing car, 10 to 40 mph, at 7.5 m', 'level against speed: FHWA TNM, automobiles', [10, 20, 30, 40], [tnm('car', q) for q in (10, 20, 30, 40)], list(car.values()), 1.5, 'dB', 'tnm')
        k = y['bus', 1, 8.94][1] - car[8.94]; w = 80 + 25 * np.log10(20 / 50) - tnm('car', 20); row('passing hybrid bus, 20 mph', 'over a car at that speed: 80 + 25 log10(v / 50) at 15 m', f'{w:.1f} dB (+-4)', k, w - 4, w + 4, 'dB', 'staiano'); w = tnm('medium', 30) - tnm('car', 30); row('passing lorry, 30 mph', 'over a car at that speed: TNM, medium truck', f'{w:.1f} dB (+-3)', y['boxtruck', 1, 13.41][1] - car30, w - 3, w + 3, 'dB', 'tnm')
        row('electric car, 10 mph', 'against petrol', '-8 to -2 dB', y['sedan', 3, 4.5][1] - car[4.5], -8, -2, 'dB', 'nhtsa'); row('electric car, 30 mph', 'against petrol: tyres alone', '-1.5 to 0.5 dB', y['sedan', 3, 13.41][1] - car30, -1.5, .5, 'dB', 'fa2025')
        s, _ = y['sedan', 1, 13.41]; F = fast(s, .06); t = np.arange(len(F)) / SR - 4.4 - .05; pt = np.arange(-2.5, 2.51, .25); g = np.array([F[int((q + 4.45) * SR) - 1200:int((q + 4.45) * SR) + 1200].mean() for q in pt]); curve('passby', 'passing car, 30 mph, second by second', 'point source: -10 log10(1 + (v t / d)^2)', pt, -10 * np.log10(1 + (pt * 13.41 / 7.58)**2), g, 1.5, 'dB', 'geometry')
        r, p = cnossos(13.41); curve('passing octaves', 'passing car, 30 mph', 'octaves 125 Hz to 4 kHz: CNOSSOS rolling and engine', OCT[1:7], db(10**(r / 10) + 10**(p / 10))[1:7], octaves(cut(s, 4.1, 4.7))[1:7], 3, 'dB', 'cnossos')
    if have('idler') and car30 is not None: a, _ = load(d, 'idler'); s = cut(a.mean(1), 2, 24); q = repeats(s, 1.5, 16, (60, 3000)); row('waiting car, engine idling', 'no loop comes round (likeness)', 'under .4', q[0], 0, .4, '', 'own'); row('waiting car, engine idling', 'against the same car at 30 mph', '-13 (TNM) to -21 dB (NHTSA)', pw(s) - car30, -22, -12, 'dB', 'nhtsa')
    if have('dop'):
        a, j = load(d, 'dop'); m = a.mean(1); v = j['v']; tt = np.arange(.6, 7.41, .4); tt = tt[np.abs(tt - 4) > .3]; vr = lambda t: v * v * (t - 4) / np.hypot((t - 4) * v, 5.1); got = [note(cut(m, t - .2, t + .2), j['f'] * C / (C + vr(t)), .05) for t in tt]; want = j['f'] * C / (C + vr(tt)); e = (np.array(got) / want - 1) * 100; CV['doppler'] = dict(x=(tt - 4).tolist(), want=want.tolist(), got=got); R.append(('passing car, 30 mph', "Doppler: f' = f c / (c + v_r), c = 339.7 m/s", 'rms under .5 %', float(np.sqrt((e**2).mean())), 0, .5, '%', f'{e[np.argmax(np.abs(e))]:+.2f} % at {tt[np.argmax(np.abs(e))] - 4:+.1f} s', 'geometry'))
    if have('far'):
        a, j = load(d, 'far'); m = a.mean(1); o = np.array([octaves(cut(m, i * 5 + 1.2, i * 5 + 4.9)) for i in range(4)]); D = np.hypot(j['X'], 1.1); k = slice(3, 8); want = np.array([-20 * np.log10(q / D[0]) - (q - D[0]) * absorb(OCT[k]) for q in D[1:]]); fade = 0; got = (o[1:] - o[0])[:, k]; e = got - want; i = np.unravel_index(np.argmax(np.abs(e)), e.shape); R.append(('car heard from 15, 30, 60 m', '20 log10(d) and ISO 9613-1 at 14 deg C, 70 %, octaves 500 Hz to 8 kHz', 'rms under 1.5 dB', float(np.sqrt((e**2).mean())), 0, 1.5, 'dB', f'{e[i]:+.1f} at {j["X"][i[0] + 1]} m, {OCT[k][i[1]]:g} Hz', 'iso')); CV['far'] = dict(x=D.tolist(), hz=OCT[k].tolist(), want=np.vstack([0 * want[0], want]).tolist(), got=np.vstack([0 * got[0], got]).tolist())
    if have('toot'):
        a, j = load(d, 'toot'); m = a.mean(1); on = []; lv = []
        for x, T in zip(j['X'], j['T']): s = cut(m, T, T + .9); e = np.abs(hilbert(s)); on.append(np.argmax(e > e.max() * .3) / SR * 1000); lv.append(fast(s).max())
        curve('delay', "somebody's horn, 7.5 to 102 m", 'arrives after d / c', j['X'], np.array(j['X']) / C * 1000, on, 25, 'ms', 'geometry', False)
        if car30 is not None: row("somebody's horn at 7.5 m", 'over a car at 30 mph (R28: 87 to 112 dB(A) at 7 m)', '18 to 43 dB', lv[0] - car30, 18, 43, 'dB', 'r28')
    for k, W, r in (('echo7', 7, 6), ('echo', 11, 6), ('echo15', 15, 6)):
        if have(k):
            a, j = load(d, k); y = sosfiltfilt(butter(3, (250, 3000), 'band', fs=SR, output='sos'), a, axis=0)[int((j['at'] - .004) * SR):int(4.9 * SR)]; e = (y * y).sum(1); i = int(.012 * SR); w = (np.hypot(2 * W, r) - r) / C * 1000; sm = np.convolve(e, np.ones(96) / 96, 'same'); k0 = int((.004 + max(.010, w / 1000 - .025)) * SR); k1 = int((.004 + w / 1000 + .025) * SR); th = sm[k0:k1].max() * .35; got = (k0 + np.argmax(sm[k0:k1] > th)) / SR * 1000 - 4
            row(f'street {2 * W} m wide', 'first echo: (sqrt(4 D^2 + r^2) - r) / c, 6 m behind the car', f'{w:.0f} ms (+-5)', got, w - 5, w + 5, 'ms', 'geometry'); w = images(W, r); row(f'street {2 * W} m wide', 'direct sound over all mirror images, 18 % lost at each front', f'{w:.1f} dB (+-2)', db(e[:i].sum()) - db(e[i:].sum()), w - 2, w + 2, 'dB', 'odeon'); w = sabine(W); row(f'street {2 * W} m wide', 'time to die away by 60 dB: Sabine with the sky as an open window, fronts 12 m', f'{w:.1f} s, .8 to 2', rt(np.sqrt(e[i:])), .8, 2, 's', 'odeon')
    if have('echo99'): a, j = load(d, 'echo99'); e = (cut(a, j['at'] - .004, 4.9)**2).sum(1); X['open place: direct over echo dB'] = db(e[:576].sum()) - db(e[576:].sum())
    if have('horn'):
        a, j = load(d, 'horn'); s = cut(a.mean(1), 1.4, 2.9); f = [fund(s, 405, .03), fund(s, 505, .03)]; row('own horn', 'fanfare pair a major third apart', '1.25 (+-.02)', f[1] / f[0], 1.23, 1.27, '', 'horn'); row('own horn', 'R28: 1.8 to 3.55 kHz louder than all above', 'over 0 dB', pw(s, 1800, 3550) - pw(s, 3550, 20000), 0, 40, 'dB', 'r28'); e = np.abs(hilbert(cut(a.mean(1), .9, 1.6))); e = np.convolve(e, np.ones(480) / 480, 'same'); row('own horn', 'R28: speaks within .2 s', 'under 200 ms', (np.argmax(e > e[24000:].mean() * .8) - np.argmax(e > e[24000:].mean() * .1)) / SR * 1000, 5, 200, 'ms', 'r28')
    if have('signal'):
        a, j = load(d, 'signal'); m = a.mean(1); s = cut(m, 9.5, 14.5); e = np.convolve(s * s, np.ones(240) / 240, 'same')[::48]; F = np.abs(np.fft.rfft((e - e.mean()) * np.hanning(len(e)), 65536)); f = np.fft.rfftfreq(65536, 1e-3); k = (f > 4) & (f < 15); row('walk signal, Walk', 'ticks a second', '8 to 10', f[k][np.argmax(F[k])], 7.95, 10.05, '/s', 'mutcd'); ff, P = psd(s); k = ff > 200; row('walk signal, Walk', 'strongest note', '880 Hz', ff[k][np.argmax(P[k])], 860, 900, 'Hz', 'mutcd')
        s = cut(m, 2, 7); e = fast(s, .004, None); on = e > e.max() - 20; k = np.flatnonzero(np.diff(on.astype(int)) == 1); row('walk signal, waiting', 'one tone each second', '1 s', np.median(np.diff(k[np.concatenate([[True], np.diff(k) > 9600])])) / SR if len(k) > 1 else 0, .98, 1.02, 's', 'mutcd'); row('walk signal, waiting', 'length of the tone', 'at most .15 s', on.mean(), .02, .15, 's', 'mutcd')
    if have('bell'):
        a, j = load(d, 'bell'); s = cut(a.mean(1), 1.04, 1.40); n = 1 << 17; P = np.abs(np.fft.rfft(s * np.hanning(len(s)), n)); f = np.fft.rfftfreq(n, 1 / SR); pk = [i for i in range(700, len(f) // 3) if P[i] == P[max(0, i - 200):i + 201].max() and P[i] > P.max() * .03][:4]; q = f[pk] / f[pk[0]]; X['bell partials'] = f[pk].round().tolist(), q.round(2).tolist(); w = [1, 2.6, 4.8, 7.0][:len(q)]; e = np.abs(q / w[:len(q)] - 1) * 100; R.append(('tram bell', 'partials of a cup-shaped bell: 1 : 2.4-2.8 : 4.2-5.4 : 6.4-7.6', 'within 12 %', float(e.max()), 0, 12, '%', ' '.join(f'{z:.2f}' for z in q), 'bell'))
    if have('tram') and car30 is not None: a, _ = load(d, 'tram'); w = 82 + 20 * np.log10(20 / 50) - 10 * np.log10((23 + np.pi * 15) / 9 * .5) - tnm('car', 20); row('tram passing, 20 mph', 'over a car at that speed: FTA 82 dB(A) SEL at 50 mph, 20 log10(v)', f'{w:.0f} dB (+-4)', fast(a.mean(1)).max() - car[8.94], w - 4, w + 4, 'dB', 'fta')
    if have('bed'):
        a, _ = load(d, 'bed'); m = a.mean(1); s = cut(m, 3, 60); curve('city', 'the city far off', 'octaves 125 Hz to 4 kHz: traffic noise of EN 1793-3 behind 300 m of air', list(TRAFFIC), list(TRAFFIC.values()), octaves(s)[1:7], 3, 'dB', 'en1793'); e = fast(s, 1)[SR:]; X['city L10-L90'] = np.percentile(e, 90) - np.percentile(e, 10); q = repeats(s, 2, 40, (80, 2000)); row('the city far off', 'no loop comes round (likeness)', 'under .3', q[0], 0, .3, '', 'own')
        if car30 is not None: X['city against a car passing at 30 mph, dB(A)'] = pw(s) - car30
    if have('cabin'):
        a, j = load(d, 'cabin'); m = a.mean(1); o, i = [octaves(cut(m, t, t + 5.5), OCT[1:7]) for t in (2, 10)]; X['cabin keeps out dB, octaves 125 to 4k'] = (o - i).round(1).tolist(); row('cabin, windows shut', 'keeps out above 1 kHz', 'over 30 dB', (o - i)[4:].mean(), 30, 45, 'dB', 'howard'); row('cabin, windows shut', 'keeps out at 125 Hz', 'moderate: 5 to 15 dB', (o - i)[0], 5, 15, 'dB', 'howard')
    if have('squeal'):
        a, j = load(d, 'squeal'); m = a.mean(1)
        for who, t, lo, hi in (('front tyres sliding', 5, 830, 1100), ('rear tyres sliding', 12, 700, 980)): f, P = psd(cut(m, t, t + 1.6)); k = (f > 500) & (f < 2000); row(who, 'note of the squeal on dry road', f'{lo} to {hi} Hz', f[k][np.argmax(np.convolve(P, np.ones(9) / 9, 'same')[k])], lo, hi, 'Hz', 'squeal')
    for k, who in (('crash', 'outside'), ('crashSeat', 'from the seat')):
        if have(k):
            a, j = load(d, k); m = a.mean(1); q = []; CV[k] = {}
            for v0 in sorted({c[1] for c in j['T']}):   # the mean of all blows at one speed: a single one may be longer or shorter
                S = [cut(m, c[0] - .02, c[0] + 2.4)[:116000] for c in j['T'] if c[1] == v0]; Y = [filt(s, A) for s in S]; y = np.sqrt(np.mean(np.square(Y), 0)); q.append((v0, np.mean([top50(s) for s in S]), np.mean([top50(s, lambda f: A(f) * small(f)) for s in S]), drop(y, 10, at=.02), drop(y, 20, at=.02))); one = [drop(z, 10, at=.02) for z in Y]; X[f'{k} {v0} mph'] = 'loud %.1f, phone %.1f dB(A), 10 dB down after %.3f s, 20 dB after %.3f s' % q[-1][1:] + f'; single blows {min(one):.3f} to {max(one):.3f} s'
                E = db(np.mean([10**(fast(s, .008)[::240] / 10) for s in S], 0)); CV[k][str(v0)] = (E - E.max()).round(2).tolist()
            row(f'crash into a wall, {who}, 30 mph', 'the blow itself (pulse 105 ms): 10 dB down', '.08 to .2 s after the touch', q[2][3], .08, .20, 's', 'crash'); row(f'crash into a wall, {who}', '45 mph lasts longer than 15 (20 dB down)', '1.2 to 4 times', q[3][4] / max(.01, q[1][4]), 1.2, 4, 'x', 'own'); row(f'crash into a wall, {who}', 'true peak, four times oversampled', 'under -1 dBFS', truepeak(a), -9, -1, 'dBTP', 'peak')
    for k in ('drive', 'driveSeat'):   # node tests/listen.js <folder>/drive.wav, and with "cabin" driveSeat.wav
        if os.path.exists(f'{d}/{k}.wav'): a = wavfile.read(f'{d}/{k}.wav')[1] / 32768; row('a drive of 50 s, ' + ('from the seat' if 'S' in k else 'from behind'), 'true peak, four times oversampled', 'under -1 dBFS', truepeak(a), -30, -1, 'dBTP', 'peak'); m = a.mean(1); X[k] = f'crest {20 * np.log10(np.abs(a).max()) - db((m * m).mean()):.1f} dB, {pw(m):.1f} dB(A), through a phone {pw(m, weight=lambda f: A(f) * small(f)):.1f}, samples at the ceiling {(np.abs(a) > .999).sum()}'
    J = json.load(open(d + '/bank.json')) if os.path.exists(d + '/bank.json') else {}
    def bank(k): q = J[k]; x = np.fromfile(f'{d}/bank/{k}.f32', '<f4')[:q['n']].astype(float); return resample_poly(x, SR // 1000, q['sr'] // 1000) if q['sr'] % 1000 == 0 else x
    if J: X['20 dB down after, s'] = {k: round(drop(filt(bank(k), A), 20), 3) for k in ('knock0', 'sheet0', 'split0', 'crumbs0', 'pane0', 'post0', 'trunk0', 'thump0', 'rim0', 'crush0', 'wreck0')}
    measure.curves = CV; return R, X

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if __name__ == '__main__':
    old, oldX, oldC = {}, {}, {}
    if len(args) > 1: r, oldX = measure(args[1]); oldC = measure.curves; old = {q[:2]: q for q in r}
    R, X = measure(args[0]); CV = measure.curves; ok = lambda q: q[4] - 1e-9 <= q[3] <= q[5] + 1e-9; f = lambda v: f'{v:.2g}' if abs(v) < 1 else f'{v:.3g}' if abs(v) < 1000 else f'{v:.0f}'; cell = lambda q: f'{f(q[3])} {q[6]}' + (f' (most {q[7]})' if q[7] and q[6] != '%' or q[7] else '')
    def err(q): v, lo, hi, w = q[3], q[4], q[5], q[2]; return f(v) if w.startswith(('rms', 'within')) else f'{v - (lo + hi) / 2:+.2g}' if '(+-' in w or w[0].isdigit() and ' to ' not in w and 'times' not in w else 'inside' if ok(q) else f'{v - (lo if v < lo else hi):+.2g}'
    print('| Sound | Law | Target |' + (' Live | |' if old else '') + (' Now' if old else ' Measured') + ' | | Error now | Source |\n|---|---|---|' + ('---|---|' if old else '') + '---|---|---|---|')
    for q in R: o = old.get(q[:2]); print(f'| {q[0]} | {q[1]} | {q[2]} |' + (f' {cell(o)} | {"ok" if ok(o) else "OUT"} |' if o else ' | |' if old else '') + f' {cell(q)} | {"ok" if ok(q) else "OUT"} | {err(q)} | {q[8]} |')
    print(f'\n{len(R)} laws, {sum(not ok(q) for q in R)} not kept' + (f'; before {sum(not ok(q) for q in old.values())} of {len(old)}' if old else ''))
    if '--more' in sys.argv:
        for k in X: print(' ', k, '|', X[k], *(['| before', oldX.get(k)] if old else []))
    json.dump(dict(now=CV, before=oldC), open(args[0] + '/curves.json', 'w'), default=float)
