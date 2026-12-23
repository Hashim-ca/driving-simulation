"""Listening with numbers: levels per shot, clicks at cuts, mono, phone speaker, and pictures."""
import numpy as np, os
from scipy.signal import butter, sosfilt, spectrogram
SR = 48000; f1 = lambda x, k, f, o=2: sosfilt(butter(o, f, k, fs=SR, output='sos'), x, axis=-1); dB = lambda v: 20 * np.log10(np.maximum(v, 1e-9))
def run(out, y, S, cuts, rows, M, loud, db):
    os.makedirs(out, exist_ok=True); N = y.shape[1]; cut = lambda x, i: x[:, int(cuts[i] * SR):int((cuts[i + 1] if i + 1 < len(cuts) else N / SR) * SR)]
    phone = lambda x: f1(f1(((x[0] + x[1]) / 2)[None], 'highpass', 320, 4), 'lowpass', 9000)
    # a click is a jump that the sound around it does not explain: the largest second difference near the cut against its usual size in the quarter second around
    d2 = np.abs(np.diff(S['car'] + S['city'], 2, axis=1)).max(0); print('shot      kind   from  dist | mix LUFS crest | music   car  city | car-music | mono loss | phone: car-music | step at cut (car and city)')
    for i, r in enumerate(rows + [['card', '-', cuts[-1], 0, 0, 0]]):
        s = cut(y, i); L = [loud(cut(S[k], i), False) for k in ('mus', 'car', 'city')]; p = [dB(phone(cut(S[k], i)).std()) for k in ('mus', 'car')]; c = int(cuts[i] * SR); e = d2[max(0, c - 480):c + 480].max() / np.percentile(d2[max(0, c - 9600):c + 9600], 99.5) if i else 0
        m = (s[0] + s[1]) / 2; print(f'{r[0]:9s} {r[1]:6s} {r[2]:4.1f} {r[3]:5.1f} | {loud(s, False):7.1f} {dB(np.abs(s).max()) - dB(np.sqrt((s**2).mean())):6.1f} | {L[0]:6.1f} {L[1]:6.1f} {L[2]:6.1f} | {L[1]-L[0]:6.1f} | {loud(np.stack([m, m]), False) - loud(s, False):6.1f} | {p[1]-p[0]:6.1f} | {e:5.1f}')
    print('correlation', np.corrcoef(y)[0, 1].round(2), ' below 120 Hz', np.corrcoef(f1(y, 'lowpass', 120, 4))[0, 1].round(3), ' dc', y.mean(1).round(6), ' samples at full scale', int((np.abs(y) >= .999).sum()))
    g = S['stems']; a, b = int(M['lift'] * SR), int(M['drift'] * SR) if M['drift'] > M['lift'] else N; t = sum(g.values())[:, a:b]; print('lift, share by ear:', {k: round(loud(v[:, a:b]) - loud(t), 1) for k, v in g.items()}); print('lift, through a phone:', {k: round(float(dB(phone(v[:, a:b]).std()) - dB(phone(t).std())), 1) for k, v in g.items()})
    bands = [(25, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]; print('octaves dB:', {f'{l}-{h}': round(float(dB(f1(y[:, a:b], 'bandpass', [l, h]).std())), 1) for l, h in bands})
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; plt.rcParams.update({'font.size': 8, 'axes.spines.top': False, 'axes.spines.right': False})
    fig, ax = plt.subplots(4, 1, figsize=(17, 13), sharex=True, gridspec_kw={'height_ratios': [3, 3, 2, 1.6]}, constrained_layout=True); mx = (y[0] + y[1]) / 2
    for k, (x, nm) in enumerate(((mx, 'finished'), (S['car'].mean(0), 'car alone'))): f, t, Z = spectrogram(x, SR, nperseg=4096, noverlap=3072); q = f > 25; ax[k].pcolormesh(t, f[q], 10 * np.log10(Z[q] + 1e-13), vmin=-105, vmax=-35, cmap='magma', shading='auto', rasterized=True); ax[k].set_yscale('log'); ax[k].set_ylim(28, 18000); ax[k].set_ylabel(nm + ', Hz')
    h = int(.05 * SR); n = N // h; tm = (np.arange(n) + .5) * .05
    for k, c in (('mus', '#3b6fb5'), ('car', '#d1602b'), ('city', '#7a8a55')): ax[2].plot(tm, dB(np.sqrt((S[k][:, :n * h] ** 2).mean(0).reshape(n, h).mean(1))), color=c, lw=1.2, label={'mus': 'music', 'car': 'car', 'city': 'city'}[k])
    ax[2].set_ylim(-60, -5); ax[2].legend(loc='lower right', ncol=3, frameon=False); ax[2].set_ylabel('level before master, dB'); ax[3].fill_between(np.arange(N // 96) / 500, y[:, :N // 96 * 96].min(0).reshape(-1, 96).min(1), y[:, :N // 96 * 96].max(0).reshape(-1, 96).max(1), color='#444'); ax[3].set_ylim(-1, 1); ax[3].set_ylabel('finished, wave'); ax[3].set_xlabel('seconds')
    for q in ax:
        for i, c in enumerate(cuts): q.axvline(c, color='#19b5c9', lw=.7)
    for i, r in enumerate(rows): ax[0].text(cuts[i] + .05, 13500, r[0], color='w', fontsize=7)
    ax[0].set_xlim(0, N / SR); fig.savefig(f'{out}/overview.png', dpi=85); plt.close(fig)
