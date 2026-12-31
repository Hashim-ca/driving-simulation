#!/usr/bin/env python3
"""Makes media/sound/*.mp3 from real recordings: cuts, takes the background out, brings each to the loudness of the synthesized sound it replaces (src/audio.js), so that the mix stays as it is.

    pip install numpy scipy;  needs ffmpeg and node
    python3 scripts/sound/make.py            all of them, sources are fetched once into node_modules/.cache/sound
    python3 scripts/sound/make.py gull0      one

Sources, authors and terms: THIRD_PARTY.md. A recipe: name, source on freesound.org (number_owner), begin and end in seconds, options:
  loop     length of a loop, seconds: the piece must be longer by `join`, over which its end is blended into its beginning. The file carries a tenth of a second more of it at both ends, because browsers disagree
           about the first milliseconds of an mp3; src/audio.js (LOOP) cuts the loop out of the middle      pitch   played faster or slower, to lie where the synthesized one lies
  whole    loudness of all of it, not of the loudest moment      clicks   (before, after) seconds around each of many clicks
  even     takes out the slow swelling and fading (a quarter of a second and more): how loud it is, the game says
  hp, lp   filters, Hz      quiet  (begin, end) of a stretch with nothing but background: its spectrum is taken off      fade  (in, out) seconds
"""
import os, subprocess, sys, tempfile, urllib.request
import numpy as np
from scipy import signal
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); SR = 32000; CACHE = os.path.join(ROOT, 'node_modules', '.cache', 'sound'); OUT = os.path.join(ROOT, 'media', 'sound')
RECIPES = [
    ('gull0', '738675_3902754', 23.30, 25.72, dict(hp=700, quiet=(65.0, 65.45), fade=(.02, .15))),   # two short calls and a long one
    ('gull1', '738675_3902754', 18.52, 19.72, dict(hp=700, quiet=(65.0, 65.45), fade=(.02, .12))),   # one long call
    ('gull2', '738675_3902754', 88.16, 90.62, dict(hp=700, quiet=(65.0, 65.45), fade=(.02, .10))),   # a run of short ones
    ('chirp0', '404663_7707368', 8.44, 8.70, dict(hp=1800, quiet=(8.95, 9.25), fade=(.005, .05))),   # house sparrows
    ('chirp1', '404663_7707368', 10.80, 11.06, dict(hp=1800, quiet=(8.95, 9.25), fade=(.005, .05))),
    ('chirp2', '404663_7707368', 14.68, 14.96, dict(hp=1800, quiet=(8.95, 9.25), fade=(.005, .05))),
    ('bark', '274299_5062315', 41.55, 44.35, dict(hp=220, lp=6000, quiet=(231.6, 232.6), fade=(.06, .30))),   # sea lions at Pier 39, San Francisco
    ('gong', '448366_456', 1.484, 2.08, dict(hp=350, quiet=(7.5, 8.5), fade=(.003, .16))),   # the bell of a tram
    ('horn', '505322_7236652', 2.36, 2.96, dict(hp=300, loop=.5, join=.08, tones=1)),   # the horn of a parked car, 420 and 510 Hz
    ('squeal', '71739_995351', 7.45, 10.65, dict(hp=520, quiet=(15.4, 16.3), pitch=.90, even=1, loop=3., join=.4)),   # one long slide of a front-wheel-drive saloon on asphalt; its engine lies below the filter
    ('flap', '104954_161750', .06, 2.16, dict(hp=180, fade=(.01, .5))),   # pigeons taking off
    ('siren', '635734_612689', 69.60, 86.60, dict(hp=420, lp=2400, quiet=(67.6, 69.4), fade=(3., 5.), whole=1, kbps=32)),   # a fire engine passes one block away, with its air horn
    ('tick', '240128_2527354', 9., 33., dict(clicks=(.02, .045), hp=350, fade=(.001, .015))),   # the relay of the indicators: the mean of some forty clicks of one kind, which leaves nothing of the rest
    ('rail', '655704_2558531', 7.60, 11.90, dict(hp=65, lp=4200, quiet=(1.0, 4.0), even=1, loop=3.6, join=.45)),   # light rail steel wheels rolling on rail; quiet subtracts the crossing bell
    ('flange', '702682_3655844', 22.60, 27.10, dict(hp=1200, lp=6200, quiet=(2.0, 5.0), even=1, loop=3.8, join=.45)),   # tram wheel flange squealing on a curve
    ('city', '325506_5600514', 2.00, 11.20, dict(hp=55, lp=3600, even=1, loop=8.0, join=1.0, kbps=32)),   # distant downtown traffic bed, smooth loop
    ('step0', '640531_4897512', 1.33, 1.53, dict(hp=180, fade=(.002, .04))),   # four single footsteps on concrete
    ('step1', '640531_4897512', 3.99, 4.19, dict(hp=180, fade=(.002, .04))),
    ('step2', '640531_4897512', 5.85, 6.05, dict(hp=180, fade=(.002, .04))),
    ('step3', '640531_4897512', 21.91, 22.11, dict(hp=180, fade=(.002, .04))),
    ('lap', '838025_11519060', 1.80, 10.80, dict(hp=140, lp=4200, loop=8.0, join=1.0, kbps=32)),   # small bay waves lapping against a concrete pier
    ('setts', '591078_6411813', 1.20, 4.30, dict(hp=90, lp=3600, even=1, loop=2.6, join=.35)),   # tyres rolling over stone setts
    ('door', '842580_13307919', .17, .54, dict(hp=45, fade=(.002, .06))),   # a car door closing
    ('locate', '865865_7413715', 1.75, 2.85, dict(hp=650, lp=4500, quiet=(1.0, 1.6), loop=1.0, join=.08)),   # accessible pedestrian signal 880 Hz 1 Hz locator tone
    ('murmur', '580050_2061858', 1.00, 10.20, dict(hp=200, lp=3800, even=1, loop=8.0, join=1.0, kbps=32)),   # distant crowd murmur near busy corners
    ('ice', '401552_5820033', .10, 3.00, dict(hp=45, lp=4200, pitch=1.8, even=1, loop=1.2, join=.18, tones=1)),   # four-cylinder petrol car engine idle, pitched to 1500 rpm base
    ('diesel', '128160_1372389', 1.00, 5.20, dict(hp=40, lp=4200, pitch=1.45, even=1, loop=2.0, join=.25, tones=1)),   # diesel truck engine idling, pitched to 1000 rpm base
    ('bus', '733370_12024110', .20, 4.80, dict(hp=40, lp=4200, pitch=1.2, even=1, loop=3.0, join=.35, tones=1)),   # Orion VII hybrid city bus engine idling
    ('walk', '865865_7413715', 1.79, 1.87, dict(hp=650, lp=4500, quiet=(1.0, 1.6), fade=(.002, .02), repeat=10, loop=1.0, join=0)),   # 10 Hz rapid-tick walk signal built from a single recorded 880 Hz APS pulse
    ('horn1', '349922_2866779', 1.48, 1.98, dict(hp=300, pitch=1.025, loop=.36, join=.06, tones=1)),   # fanfare horn low note (405 Hz)
    ('horn2', '349922_2866779', 2.50, 3.00, dict(hp=350, pitch=1.278, loop=.32, join=.05, tones=1)),   # fanfare horn high note (505 Hz)
    ('ev', '794230_15503341', 2.50, 5.10, dict(hp=140, lp=4500, even=1, loop=2.0, join=.25, tones=1)),   # EV traction and low-speed pedestrian warning (AVAS) chord
    ('rain', '443424_5637638', 1.00, 8.00, dict(hp=550, lp=5200, even=1, loop=6.0, join=.8, kbps=32)),   # steady street rain ambience
    ('clink0', '452520_612689', 37.25, 37.45, dict(hp=180, fade=(.002, .04))),   # cars passing over a loose iron manhole cover
    ('clink1', '452520_612689', 35.25, 35.45, dict(hp=180, fade=(.002, .04))),
    ('clink2', '452520_612689', 33.00, 33.20, dict(hp=180, fade=(.002, .04))),
    ('joint0', '697981_10586310', 28.25, 28.39, dict(hp=90, fade=(.002, .03))),   # tyres crossing concrete expansion joints
    ('joint1', '697981_10586310', .04, .18, dict(hp=90, fade=(.002, .03))),
    ('joint2', '697981_10586310', 63.50, 63.64, dict(hp=90, fade=(.002, .03))),
    ('splash', '563021_10713160', .26, .74, dict(hp=220, fade=(.003, .10))),   # wheel splashing through a wet puddle
]

def source(key):
    f = os.path.join(CACHE, key + '.mp3'); n = int(key.split('_')[0])
    if not os.path.exists(f):
        os.makedirs(CACHE, exist_ok=True); r = urllib.request.Request(f'https://cdn.freesound.org/previews/{n // 1000}/{key}-hq.mp3', headers={'User-Agent': 'SoMaDrive (github.com/Hashim-ca/driving-simulation)'})
        with urllib.request.urlopen(r, timeout=300) as u: data = u.read()
        open(f, 'wb').write(data)
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)

def cleaned(x, noise):  # takes the steady background off, band by band; what is left of it lies 20 dB lower
    W, H = 1024, 256; f, t, X = signal.stft(x, SR, nperseg=W, noverlap=W - H); _, _, N = signal.stft(noise, SR, nperseg=W, noverlap=W - H); p = (np.abs(N) ** 2).mean(1, keepdims=True)
    g = np.clip(1 - 2.5 * p / (np.abs(X) ** 2 + 1e-15), .01, 1) ** .5; g = signal.convolve2d(g, np.ones((3, 3)) / 9, mode='same', boundary='symm'); return signal.istft(X * g, SR, nperseg=W, noverlap=W - H)[1][:len(x)]

def looped(y, L, J, tones):  # J seconds of the end blended into the beginning; for tones the start is moved until both lie in step
    n, j = int(round(L * SR)), int(J * SR); best = 0
    if tones: best = max(range(0, len(y) - n - j), key=lambda i: np.dot(y[i:i + j], y[i + n:i + n + j]) / np.sqrt(np.dot(y[i:i + j], y[i:i + j]) * np.dot(y[i + n:i + n + j], y[i + n:i + n + j])))
    y = y[best:best + n + j]; t = np.arange(j) / j; o = y[:n].copy(); o[:j] = y[:j] * (t if tones else np.sqrt(t)) + y[n:] * (1 - t if tones else np.sqrt(1 - t)); return o

def clicked(y, before, after):  # finds the clicks, takes every other one (on and off sound different), lays them over each other to the sample
    e = np.convolve(np.abs(signal.sosfiltfilt(signal.butter(4, 1500, 'highpass', fs=SR, output='sos'), y)), np.ones(96) / 96, 'same'); at, _ = signal.find_peaks(e, height=np.median(np.sort(e)[-SR // 4:]), distance=int(.2 * SR)); d = np.diff(at) / SR
    a, b = int(before * SR), int(after * SR); L = [y[i - a - 64:i + b + 64] for i, g in zip(at[1:], d) if g < .29 and i > a + 64 and i + b + 64 < len(y)]; m = L[0][64:-64]
    for _ in range(4): m = np.mean([l[k:k + a + b] for l in L for k in [int(np.argmax(np.correlate(l, m, 'valid')))]], axis=0)
    print(f'{len(L)} clicks'); return m

def loud(x, sr=SR, whole=False):  # A-weighted, the loudest 60 ms, or all of it
    f = np.fft.rfftfreq(len(x), 1 / sr) + 1e-9; a = 1.2589 * 12194 ** 2 * f ** 4 / ((f ** 2 + 20.6 ** 2) * np.sqrt((f ** 2 + 107.7 ** 2) * (f ** 2 + 737.9 ** 2)) * (f ** 2 + 12194 ** 2)); y = np.fft.irfft(np.fft.rfft(x) * a, len(x)); n = len(y) - 1 if whole else min(len(y), int(.06 * sr)); c = np.cumsum(np.r_[0, y ** 2]); return np.sqrt((c[n:] - c[:-n]).max() / n)

def main():
    want = [r for r in RECIPES if len(sys.argv) < 2 or r[0] in sys.argv[1:]]; os.makedirs(OUT, exist_ok=True); total = 0
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['node', os.path.join(ROOT, 'scripts/sound/bank.cjs'), tmp] + [r[0] for r in want], check=True)
        for name, key, t0, t1, o in want:
            x = source(key); cut = lambda a, b: x[int(a * SR):int(b * SR)]; pad = .05; y = np.r_[np.zeros(int(pad * SR)), cut(t0, t1), np.zeros(int(pad * SR))]; n = cut(*o['quiet']) if 'quiet' in o else None
            for kind, k in (('highpass', 'hp'), ('lowpass', 'lp')):
                if k in o: s = signal.butter(4, o[k], kind, fs=SR, output='sos'); y = signal.sosfiltfilt(s, y); n = signal.sosfiltfilt(s, n) if n is not None else None
            if n is not None: y = cleaned(y, n)
            y = y[int(pad * SR):int(pad * SR) + int((t1 - t0) * SR)]
            if 'pitch' in o: y = signal.resample(y, int(len(y) / o['pitch']))
            if 'even' in o: e = np.sqrt(signal.fftconvolve(np.pad(y, SR, mode='reflect') ** 2, np.hanning(SR // 4) / np.hanning(SR // 4).sum(), 'same'))[SR:-SR]; y *= e.mean() / e
            if 'clicks' in o: y = clicked(y, *o['clicks'])
            if 'repeat' in o: a, b = (int(v * SR) for v in o['fade']); y[:a] *= np.linspace(0, 1, a); y[-b:] *= np.linspace(1, 0, b) ** 2; step = int(round(o['loop'] * SR / o['repeat'])); z = np.zeros(int(round(o['loop'] * SR))); [z.__setitem__(slice(k * step, k * step + min(len(y), step)), y[:min(len(y), step)]) for k in range(o['repeat'])]; y = z
            elif 'loop' in o: y = looped(y, o['loop'], o['join'], 'tones' in o)
            else: a, b = (int(v * SR) for v in o['fade']); y[:a] *= np.linspace(0, 1, a); y[-b:] *= np.linspace(1, 0, b) ** 2
            f = next(f for f in os.listdir(tmp) if f.startswith(name + '.')); sr = int(f.split('.')[1]); synth = np.fromfile(os.path.join(tmp, f), np.float32).astype(float); w = 'loop' in o or 'whole' in o; y *= loud(synth, sr, w) / loud(y, SR, w); top = np.abs(y).max()
            if top > .98: y *= .98 / top
            if 'loop' in o: y = np.r_[y[-SR // 10:], y, y[:SR * 3 // 20]]
            file = os.path.join(OUT, name + '.mp3'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', f"{o.get('kbps', 64)}k", file], input=y.astype(np.float32).tobytes(), check=True)
            size = os.path.getsize(file); total += size; print(f'{name:8} {len(y) / SR:5.2f} s  {size / 1024:5.1f} KB  peak {np.abs(y).max():.2f} (synthesized {np.abs(synth).max():.2f})  held down by {max(0, 20 * np.log10(top / .98)):.1f} dB')
    print(f'{total / 1024:.0f} KB')

if __name__ == '__main__': main()
