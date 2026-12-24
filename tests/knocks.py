# Figures and pictures of the contacts rendered by tests/knocks.js: python3 tests/knocks.py /tmp/knocks [picture.png]
# loud: loudest 50 ms, dB(A); phone: the same through a small speaker that plays little below 400 Hz; rise: from the contact to half the peak; bright: centroid of the first 120 ms; -20: when 99 % of the energy is over
import numpy as np, json, sys
from scipy.io import wavfile
from scipy.signal import spectrogram
P = sys.argv[1].replace('.wav', ''); SR, a = wavfile.read(P + '.wav', mmap=True); J = json.load(open(P + '.json'))
def cut(i, n): return a[i:i + n].astype(np.float32) / 32768
def A(f): f2 = f * f; return 12194**2 * f2 * f2 / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2) + 1e-30) * 1.2589
def filt(x, H): f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(np.fft.rfft(x) * H(f), len(x))
def small(f): s = 1j * f / 420; H = s * s / (s * s + s + 1); return H * (1 + .35 * np.exp(-(np.log2(np.maximum(f, 1) / 3000))**2 / .6)) / (1 + (f / 14000)**4)
def loud(x, w=.05): n = int(w * SR); c = np.cumsum(np.concatenate([[0], x * x])); return 10 * np.log10(((c[n:] - c[:-n]) / n).max() + 1e-12)
print(f'{"case":48s} view   peak  loud phone  rise  bright   -20')
for c in J:
    i = int(c['t'] * SR); n = int((c['d'] - .2) * SR); y = cut(i, n); x = y.mean(1); pk = np.abs(y).max(); e = np.abs(x[:SR]); m0 = e.max(); r = np.argmax(e > m0 * .5) / SR * 1000
    h = x[:int(.12 * SR)]; X = np.abs(np.fft.rfft(h * np.hanning(len(h) * 2)[len(h):]))**2; f = np.fft.rfftfreq(len(h), 1 / SR); k = f > 60; E = np.cumsum((filt(x, A))**2); d = np.argmax(E > .99 * E[-1]) / SR * 1000
    print(f"{c['name'][:48]:48s} {c['view']:4s} {20*np.log10(pk+1e-9):6.1f} {loud(filt(x, A)):5.1f} {loud(filt(filt(x, small), A)):5.1f} {r:5.1f} {(f*X)[k].sum()/X[k].sum():7.0f} {d:5.0f}")
if len(sys.argv) > 2:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    n = len(J); C = 6; fig, ax = plt.subplots(-(-n // C), C, figsize=(27, 3.3 * -(-n // C))); ax = ax.ravel(); [q.axis('off') for q in ax[n:]]
    for q, c in zip(ax, J):
        i = int((c['t'] - .1) * SR); x = cut(i, int(min(c['d'], 2.4) * SR)).mean(1); f, t, S = spectrogram(x, SR, nperseg=1024, noverlap=640); q.pcolormesh(t - .1, f / 1000, 10 * np.log10(S + 1e-14), vmin=-105, vmax=-40, cmap='magma', shading='auto'); q.set_yscale('symlog', linthresh=.5); q.set_ylim(.04, 14); q.set_title(f"{c['name'][:44]} ({c['view']})", fontsize=9); b = q.twinx(); b.plot(np.arange(len(x)) / SR - .1, x, 'c', lw=.4); b.set_ylim(-1.05, 5); b.set_yticks([])
    plt.tight_layout(); plt.savefig(sys.argv[2], dpi=55)
