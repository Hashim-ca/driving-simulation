// Sound, all synthesised with Web Audio: no samples, nothing downloaded.
//   Sound.start(muted)      call from a tap; the only place an AudioContext is made
//   Sound.update(dt, {car, input, P, state, cam})   every frame, also in the menu (it builds the sound bank there, silently)
//   Sound.play(name, strength)   'hit' (m/s), 'kerb', 'thump' (0..1), 'horn', 'pickup', 'dropoff', 'confirm', 'tap', 'late', 'tick' (1 on, 0 off), 'chime' (1 doors open, 0 closed, {x, z})
//   Sound.mute(bool), Sound.pause(bool)
//   Sound.stats()           {voices, max, bank, ms, state} for checking
// Inputs from the car: the signals listed at the top of car.js. Optional, used when present: input.horn (held), Animals.debug.
//
// How it is put together
//   bank    short buffers worked out in JS a few milliseconds per frame (loops and one-shots)
//   voices  Loop = one looping buffer or oscillator that starts when audible and stops when silent; shot() = one-off
//   buses   car / world / ui -> compressor -> limiter -> soft clip. The world bus is muffled in the driver's-eye camera.
// Sources: walk signal timing (10 ticks a second during Walk, 0.15 s tone each second otherwise) is from the 2007 SF accessible
// signals agreement. Engine, horn and tyres: data/out_real_sound.md.
//
// The player's flat six is built like the real one: source, pipes, air box.
//   source   six loops worked out here (four speeds under load, two with the throttle shut), left channel the left bank, right channel the right one, all running in step at one crank angle so that they
//            can be faded into one another without cancelling. Firing order 1-6-2-4-3-5: the banks take turns, each fires every 240 degrees
//   pipes    one short echo for each bank (pipes()). It does not move with the revs, so the harmonics run through its resonances. The banks reach the ear not quite alike and not quite together:
//            that gives the orders 1.5, 4.5 and 7.5 between those of an even six (3, 6, 9), the growl from 1,500 to 5,000 rpm. Towards the red line the two paths grow alike and the growl gives way
//   air box  hears both banks as one: only 3, 6 and 9 are left, and it opens with load and revs. That is the howl
//   load     sharper pulses, a saturating stage, a filter that opens and at low revs leans on its edge (the growl under half a pedal); 23 dB between coasting and full gas in town, 18 at the red line
//   shifts   as hard as car.hard says: light ones only slide over; in hard ones the drive is gone for 70 ms, then comes back with a knock from the pipes. The limiter and the launch control take the spark away in between
// Which bangs, slides and knocks there are is worked out in car.js; here they are only made heard. The walls of the street answer with their own delay, one on each side, measured from the car.
// Phones play little below 400 Hz, so all has its body between 400 and 2000 Hz; the low orders are there for headphones.
// Horn: two fanfares, 405 and 505 Hz. Tyres: a hum that climbs with the speed, a whisper from .6 g, a quiet singing from two thirds of the slip where they hold best, a howl from each axle that really slides, rubber dragging at parking speed.
// Buses are hybrids and trolleybuses, sirens come from the two fire stations next to the map, no foghorn on a clear day.
// Assumed: pipe and air box resonances, turbo and gear pitch, which other vehicles are electric, bell pitches.
const Sound = {}; if (typeof window === 'undefined') self.window = self; window.Sound = Sound; // this file also runs as a worker, which renders the sound bank
{
  const SR = 32000, TAU = 6.283185307, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, mix = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  let sd = 90210; const rn = () => { sd ^= sd << 13; sd ^= sd >>> 17; sd ^= sd << 5; return sd / 2147483648; }, r01 = () => rn() * .5 + .5; // white noise -1..1, and 0..1

  // ============================================================ sound bank
  // small filter for rendering: returns a function sample -> sample
  const bq = (type, f, q = .707, sr = SR) => {
    const w = TAU * Math.min(f, sr * .48) / sr, c = Math.cos(w), al = Math.sin(w) / 2 / q, a0 = 1 + al, a1 = -2 * c / a0, a2 = (1 - al) / a0; let b0, b1, b2;
    if (type === 'lp') { b1 = (1 - c) / a0; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + c) / a0; b0 = b2 = -b1 / 2; } else { b0 = al / a0; b1 = 0; b2 = -b0; }
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; return y1 = y; };
  };
  const len = (s, sr = SR) => new Float32Array(Math.round(s * sr));
  const peak = (a, p = .9) => { let m = 1e-9; for (const v of a) if (Math.abs(v) > m) m = Math.abs(v); for (let i = 0; i < a.length; i++) a[i] *= p / m; return a; };
  const rms = (a, r) => { let s = 0; for (const v of a) s += v * v; const k = r / Math.sqrt(s / a.length + 1e-12); for (let i = 0; i < a.length; i++) a[i] *= k; return a; };
  const rms2 = (A, r) => { let s = 0; for (const a of A) for (const v of a) s += v * v; const k = r / Math.sqrt(s / A.length / A[0].length); for (const a of A) for (let i = 0; i < a.length; i++) a[i] *= k; };
  const seam = (a, n) => { const L = a.length - n, o = a.slice(0, L); for (let i = 0; i < n; i++) { const t = i / n; o[i] = a[i] * Math.sqrt(t) + a[L + i] * Math.sqrt(1 - t); } return o; }; // crossfade the tail into the head: a loop with no click
  const fade = (a, n = 200) => { for (let i = 0; i < n; i++) a[a.length - 1 - i] *= i / n; return a; };
  // add a decaying sine at time t: the building block for anything that is struck
  const ding = (a, t, f, tau, g, f2 = f, wrap = false, sr = SR) => { let p = r01() * .3, i0 = Math.round(t * sr); const n = Math.min(Math.round(tau * 7 * sr), wrap ? a.length : a.length - i0), k = Math.exp(-1 / (tau * sr)), at = Math.max(8, sr * .0006); let e = g; for (let i = 0; i < n; i++) { a[(i0 + i) % a.length] += Math.sin(p) * e * (i < at ? i / at : 1); e *= k; p += TAU * (f2 + (f - f2) * Math.exp(-i / (tau * sr) * 1.5)) / sr; } };
  const puff = (a, t, type, f, q, tau, g, att = .001, wrap = false) => { const F = bq(type, f, q), i0 = Math.round(t * SR), n = Math.min(Math.round(tau * 7 * SR), wrap ? a.length : a.length - i0), k = Math.exp(-1 / (tau * SR)), at = Math.max(1, att * SR); let e = g; for (let i = 0; i < n; i++) { const v = F(rn()) * (i < at ? i / at : e); if (i >= at) e *= k; a[(i0 + i) % a.length] += (i < at ? g : 1) * v; } };

  // name, revs, turns of the cam in the loop, thrust or drag, fall and rise of a pulse (ms), how unlike the cylinders are, how unlike one firing is to the next, breath, right bank late by (ms), sample rate
  const SIX = [['on0', 850, 29, 1, 1.5, .24, .20, .14, .5, 1.0, 16000], ['on1', 2000, 26, 1, 1.0, .14, .14, .06, .28, .75, 24000], ['on2', 4200, 53, 1, .62, .085, .10, .045, .22, .40, SR], ['on3', 6900, 89, 1, .42, .050, .06, .035, .18, .13, SR], ['off0', 1700, 23, 0, 1.9, .6, .20, .09, .5, .85, 24000], ['off1', 4600, 53, 0, .95, .30, .14, .05, .35, .42, SR]], cyc = (rpm, sr) => Math.round(sr * 120 / rpm);
  const BANK = {
    // The flat six at one engine speed: the puffs of gas as they leave the valves. Firing order 1-6-2-4-3-5, so the banks take turns and each fires every 240 degrees. Left channel: mostly
    // the left bank, right channel: mostly the right one. The same crank angle sits at the start of every loop.
    ...Object.fromEntries(SIX.map(([n, rpm, turns, on, fall, rise, uneven, rough, breath, late, sr]) => [n, function* () {
      const P = cyc(rpm, sr), L = P * turns, a = [new Float32Array(L), new Float32Array(L)], G = [.6, -.5, -.2, .9, -1, .3], D = [0, .7, -.3, .5, .9, -.6], N = Math.ceil(sr * fall * .009), E = new Float32Array(N), kr = sr * rise / 1000, kf = sr * fall / 1000; let hp = 0;
      for (let i = 0; i < N; i++) E[i] = (1 - Math.exp(-i / kr)) * Math.exp(-i / kf) - .16 * (i / kf / 3) * Math.exp(1 - i / kf / 3); // a sharp front, a long back, then a little suction
      for (let k = 0; k < turns * 6; k++) { const m = k % 6, b = m & 1, weak = !on && r01() < .08 ? .6 : 1, g = (1 + G[m] * uneven) * (1 + rn() * rough * 1.6) * weak, at = (k * P / 6 + (D[m] * .16 + (b ? late : 0) + rn() * rough * .9) * sr / 1000 + L) % L, i0 = Math.floor(at), fr = at - i0, X = a[b], Y = a[1 - b]; let nz = 0;
        for (let i = 1; i < N; i++) { nz += (rn() - nz) * .7; const e = E[i] + (E[i - 1] - E[i]) * fr, v = g * (e + nz * breath * Math.max(0, e)), j = (i0 + i) % L; X[j] += v; Y[j] += v * .26; } if (k % 60 === 59) yield; }
      for (const X of a) { let m = 0; for (const v of X) m += v; m /= L; for (let i = 0; i < L; i++) X[i] -= m; } rms2(a, .2); a[0].sr = sr; return a; }])),
    // The motor in the gearbox spins the engine up: a rising whirr with its gears in it, and the first breaths that do not burn yet, three a turn. Cold it takes a third of a second, warm half of that
    ...Object.fromEntries([['crank0', .30], ['crank1', .16]].map(([n, T]) => [n, function* () { const a = len(T + .05), N = a.length; let p = 0, q = 0; const F = bq('bp', 1500, 1.4), H = bq('bp', 620, 1.2); for (let i = 0; i < N; i++) { const t = i / SR, u = 1 - Math.exp(-t / T * 3), e = Math.min(1, t / .012, (T + .05 - t) / .05), r = 1000 * u / 60; p += TAU * r * 16 / SR; q += r * 3 / SR; const c = Math.pow(Math.max(0, Math.sin(TAU * q)), 3), n = rn();
      a[i] = e * (.30 * Math.sin(p) + .22 * Math.sin(p * 2.01) + .12 * Math.sin(p * 4.03) + .10 * Math.sin(p * 6.1) + F(n) * (.10 + .30 * c) + H(n) * .9 * c); } yield; return [peak(a, .8)]; }])),
    // The first charges burn, into pipes full of air: two that come uneven, then the bark that all six give together. Left and right bank not quite alike
    *fire() { const ch = [0, 1].map(c => { const a = len(.62), k = c ? 1.07 : 1; ding(a, .001, 142 * k, .016, .5, 118); ding(a, .001, 420 * k, .012, .45, 380); puff(a, .001, 'bp', 900, .8, .010, .5); ding(a, .034, 128, .022, .8, 100); ding(a, .034, 330 * k, .018, .7, 290); puff(a, .034, 'bp', 1300, .7, .012, .8);
      for (const [t, g] of [[.062, 1], [.083, .82], [.106, .9], [.127, .62], [.149, .55], [.171, .42], [.193, .34], [.216, .25], [.241, .20]]) { ding(a, t, 98 * k, .026, .8 * g, 82); ding(a, t, 236 * k, .020, g, 205); ding(a, t, 480 * k, .014, .9 * g, 445); ding(a, t, 925 * k, .008, .55 * g, 880); puff(a, t, 'bp', 760, .7, .014, .9 * g, .0008); puff(a, t, 'bp', 2100, .8, .006, .5 * g, .0005); } return a; }); yield; let m = 0; for (const a of ch) { fade(a, 1500); for (const v of a) m = Math.max(m, Math.abs(v)); } for (const a of ch) for (let i = 0; i < a.length; i++) a[i] *= .9 / m; return ch; },
    // fuel that lights late, in the pipe: a dull one, a sharp one, and a run of small ones
    *pop() { const a = len(.24); ding(a, 0, 128, .020, .8, 90); ding(a, 0, 300, .018, 1, 250); ding(a, 0, 610, .010, .7, 560); puff(a, 0, 'bp', 820, .8, .013, 1.1); puff(a, .006, 'bp', 2300, .9, .006, .3); ding(a, .031, 280, .02, .28); yield; return [peak(fade(a))]; },
    *crack() { const a = len(.30); ding(a, 0, 230, .016, .8, 190); ding(a, 0, 480, .012, 1, 430); ding(a, 0, 940, .007, .7); puff(a, 0, 'bp', 1500, .6, .009, 1.5, .0004); puff(a, .001, 'hp', 3200, .7, .004, .5, .0003); puff(a, .024, 'bp', 900, .8, .020, .35); puff(a, .058, 'bp', 700, .8, .035, .16); yield; return [peak(fade(a))]; },
    // the boost let go when the throttle shuts: a short sigh that sinks and flutters a little
    *sigh() { const a = len(.55); let l = 0, b = 0; for (let i = 0; i < a.length; i++) { const t = i / SR, f = 1300 + 3300 * Math.exp(-t / .12), w = TAU * f / SR, e = Math.min(1, t / .008) * Math.exp(-t / .13) * (1 - .35 * Math.exp(-t / .2) * (.5 + .5 * Math.sin(TAU * 31 * t))) * Math.min(1, (.55 - t) / .05); l += w * b; b += w * (rn() - l - b * .9); a[i] = b * e; } yield; return [peak(a, .8)]; },
    ...Object.fromEntries([0, 1].map(v => ['gurgle' + v, function* () { const a = len(.5); let t = .004; while (t < .36) { const g = (.4 + r01() * .6) * (1 - t * 1.7), f = 210 + r01() * 170; ding(a, t, f, .014, g, f * .86); ding(a, t, f * 2.1, .008, g * .5); puff(a, t, 'bp', 700 + r01() * 500, .8, .008, g * .7); t += .022 + Math.pow(r01(), 1.6) * .085; } yield; return [peak(fade(a))]; }])),
    // six separate channels of pink-ish noise from one source: tyres, wind, freeway and every passing car take their hiss from here
    *noise() { const ch = []; for (let c = 0; c < 6; c++) { const a = len(4.2); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < a.length; i++) { const w = rn(); b0 = .99765 * b0 + w * .0990460; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; a[i] = b0 + b1 + b2 + w * .1848; } ch.push(rms(seam(a, 6400), .2)); yield; } return ch; },
    // four-cylinder petrol engine at 1500 rpm (50 firings a second)
    *ice() { const N = 96, P = SR / 50, a = new Float32Array(N * P), cyl = [1, .84, .95, .88]; for (let k = 0; k < N; k++) { const t = (k + rn() * .012 + 1) / 50 % (N / 50), g = cyl[k % 4] * (1 + rn() * .08); ding(a, t, 88, .010, g, 88, true); ding(a, t, 176, .008, g * .7, 170, true); ding(a, t, 345, .006, g * .42, 330, true); ding(a, t, 640, .004, g * .2, 600, true); puff(a, t, 'bp', 900, .7, .005, g * .5, .001, true); puff(a, t + .004, 'bp', 3300, 1.2, .0016, .3, .0005, true); if (k % 24 === 23) yield; } return [rms(a, .2)]; },
    // six-cylinder truck diesel at 1000 rpm: lower, with combustion knock
    *diesel() { const N = 100, a = new Float32Array(N * SR / 50); for (let k = 0; k < N; k++) { const t = (k + rn() * .02 + 1) / 50 % (N / 50), g = 1 + (k % 6 === 0 ? .25 : 0) + rn() * .12, kn = .35 + r01() * .5; ding(a, t, 62, .014, g, 58, true); ding(a, t, 124, .010, g * .8, 118, true); ding(a, t, 255, .007, g * .5, 240, true); ding(a, t + .002, 1150, .0022, kn * .55, 1150, true); ding(a, t + .002, 1870, .0017, kn * .42, 1870, true); ding(a, t + .0024, 2700, .0012, kn * .25, 2700, true); puff(a, t, 'bp', 520, .6, .008, g * .5, .001, true); if (k % 20 === 19) yield; } const f = bq('bp', 1500, .4); for (let i = 0; i < a.length; i++) a[i] += f(rn()) * .22; return [rms(a, .2)]; },
    // traction hum for robotaxis, trolleybuses and trains; 100 Hz base so the rate sets the pitch
    *ev() { const a = len(2), O = [[1, .28], [2, .5], [3, .5], [6, .5], [6.5, .16], [9, .14], [12, .2], [18, .07]]; for (let i = 0; i < a.length; i++) { const t = i / SR; let v = 0; for (const [o, g] of O) v += Math.sin(TAU * 100 * o * t + o) * g * (1 + .22 * Math.sin(TAU * (o % 4 + 1) * .5 * t)); a[i] = v; if (!(i & 4095)) yield; } return [rms(a, .2)]; },
    // steel wheels on rail at about 10 m/s
    *rail() { const a = len(4.2), A = bq('bp', 95, .8), B = bq('bp', 420, .7), C = bq('bp', 1500, 1.1), D = bq('bp', 780, 9); let m = 0; for (let i = 0; i < a.length; i++) { const n = rn(), t = i / SR; m += (rn() - m) * .0009; const w = 1 + .25 * Math.sin(TAU * 4.75 * t) + .18 * Math.sin(TAU * 5.25 * t + 1) + m * 9; a[i] = (A(n) * 2.4 + B(n) * 1.1 + C(n) * .42 + D(n) * .7) * w; if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // flange squeal on curves: a few pure tones that catch and let go
    *flange() { const a = len(4.4), T = [[1385, .5], [2470, .7], [3820, 1], [5130, .35]].map(([f, g]) => ({ f, g, p: 0, e: 0, on: 0, n: 0, w: 0 })), N = bq('bp', 3300, 1.4); for (let i = 0; i < a.length; i++) { let v = N(rn()) * .16; for (const s of T) { if (s.n-- <= 0) { s.n = SR * (.12 + r01() * .5); s.on = r01() < .62 ? .4 + r01() * .6 : .04; } s.e += (s.on - s.e) * .0011; s.w += (rn() - s.w) * .002; s.p += TAU * s.f * (1 + s.w * .10 + s.e * .006) / SR; v += (Math.sin(s.p) + .25 * Math.sin(2 * s.p)) * s.e * s.g; } a[i] = v; if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // a tyre that slides: rubber catching and letting go some hundred times a second. Low and full, its pitch never still, half of it breath
    *squeal() { const a = len(3.6), N = bq('bp', 1150, .7), B = bq('bp', 560, 1.2), L = bq('lp', 3400), H = [1, .52, .30, .17, .09, .05, .03, .02], V = [812, 893].map(f => ({ f, p: 0, s: 0, q: 0, e: .5, c: .5 })); for (let i = 0; i < a.length; i++) { const n = rn(); let v = N(n) * .85 + B(n) * .7; for (const s of V) { s.s += (rn() - s.s) * .0006; s.q += (rn() - s.q) * .03; if (!(i % 1900)) s.c = .35 + r01() * .65; s.e += (s.c - s.e) * .0016; s.p += TAU * s.f * (1 + s.s * 1.9 + s.q * .22) / SR; let h = 0; for (let k = 0; k < 8; k++) h += Math.sin(s.p * (k + 1) + k * .7) * H[k]; v += h * s.e * .62; } a[i] = L(v); if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // rubber dragged round on the spot, wheels turned far: a dry groan in small jerks
    *rub() { const a = len(2.6); let t = 0; while (t < 2.55) { const f = 240 + r01() * 190, g = .35 + r01() * .65; ding(a, t, f, .007, g, f * .9, true); ding(a, t, f * 2.3, .004, g * .4, f * 2.3, true); puff(a, t, 'bp', 900 + r01() * 700, 1, .006, g * .8, .002, true); t += .011 + Math.pow(r01(), 2) * .05; } yield; const N = bq('bp', 760, .8); for (let i = 0; i < a.length; i++) a[i] += N(rn()) * .25; return [rms(seam(a, 4800), .2)]; },
    // unit pavers under the wheels at 10 m/s, a joint every 20 cm
    *setts() { const a = len(2); for (let k = 0; k < 100; k++) { const t = k / 50 + rn() * .0012 + .002, g = .6 + r01() * .4; ding(a, t, 165, .006, g, 140, true); ding(a, t, 420, .004, g * .5, 400, true); puff(a, t, 'bp', 900, .8, .004, g * .6, .0008, true); } yield; return [rms(a, .2)]; },
    // Electric fanfare horns: a membrane that strikes its stop once a turn drives a small trumpet, so the third and fourth partial are as strong as the first, and it is bright up to 5 kHz.
    // The pair stands a major third apart, but not exactly: the low one's fifth partial and the high one's fourth rub at 5 Hz. 'horn' is other people's, both in one
    ...Object.fromEntries([['horn1', [405]], ['horn2', [505]], ['horn', [418, 512]]].map(([n, T]) => [n, function* () { const a = len(1), H = [.42, .72, 1, .86, .60, .44, .30, .21, .15, .10, .06, .04];
      for (const f of T) for (let k = 0; k < 12 && f * (k + 1) < 6200; k++) { const g = H[k] * (1 + rn() * .15), p = k * .9 + rn() * .4, w = (k + 1) * .035; for (let i = 0; i < SR; i++) { const t = i / SR; a[i] += g * (1 + .05 * Math.sin(TAU * 7 * t + k)) * Math.sin(TAU * f * (k + 1) * t + p + w * Math.sin(TAU * 3 * t + f) + w * .4 * Math.sin(TAU * 11 * t)); } }
      yield; const N = bq('bp', 2300, .8); for (let i = 0; i < SR; i++) a[i] += N(rn()) * .10; return [rms(a, .25)]; }])),
    // walk indication: ten sharp ticks a second, strongest at 880 Hz. Locator: one short tone a second.
    *walk() { const a = len(1); for (let k = 0; k < 10; k++) { ding(a, k / 10, 880, .006, 1); ding(a, k / 10, 1760, .004, .5); ding(a, k / 10, 2690, .003, .4); puff(a, k / 10, 'bp', 3000, .8, .0015, .8, .0003); } yield; return [peak(a, .8)]; },
    *locate() { const a = len(1); for (let i = 0; i < SR * .1; i++) { const t = i / SR; a[i] = (Math.sin(TAU * 880 * t) + .3 * Math.sin(TAU * 1760 * t)) * Math.min(1, t / .004, (.1 - t) / .03); } yield; return [peak(a, .6)]; },
    // people talking, heard as murmur only: gliding vowels, no consonants, no words
    *murmur() {
      const a = len(8.4), VW = [[640, 1190], [430, 1900], [310, 2200], [560, 900], [340, 780], [500, 1500]];
      for (let k = 0; k < 6; k++) { const f0 = [112, 128, 196, 215, 104, 178][k]; let p = 0, e = 0, sib = 0, S3 = bq('bp', 3400 + k * 150, 1.6),  te = 0, n = 0, A = VW[k], B = A, f1 = A[0], f2 = A[1], y1 = 0, y2 = 0, z1 = 0, z2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0, g = f0, tg = f0, L = 0, phrase = 1 + k * 2;
        for (let i = 0; i < a.length; i++) {
          if (n-- <= 0) { if (phrase-- <= 0) { n = SR * (.3 + r01() * 1.1); te = 0; phrase = 4 + r01() * 9; } else { n = SR * (.11 + r01() * .15); te = .5 + r01() * .5; if (r01() < .4) sib = SR * (.04 + r01() * .05); B = VW[Math.floor(r01() * 6)]; tg = f0 * (.86 + r01() * .34 - (phrase < 2 ? .1 : 0)); } }
          if (!(i & 63)) { f1 += (B[0] - f1) * .05; f2 += (B[1] - f2) * .05; g += (tg - g) * .04; const r1 = Math.exp(-Math.PI * 90 / SR), r2 = Math.exp(-Math.PI * 140 / SR); c1 = 2 * r1 * Math.cos(TAU * f1 / SR); d1 = r1 * r1; c2 = 2 * r2 * Math.cos(TAU * f2 / SR); d2 = r2 * r2; }
          const left = n / SR; e += ((left < .045 ? te * .08 : te) - e) * .0019; p += g / SR; if (p > 1) p -= 1; const x = ((p < .6 ? p * p * (.6 - p) * 11 : 0) - .15 + rn() * .015) * e; L += (x - L) * .5; const u = L + c1 * y1 - d1 * y2; y2 = y1; y1 = u; const w = L + c2 * z1 - d2 * z2; z2 = z1; z1 = w; a[i] += u * .05 + w * .034 + S3(sib-- > 0 ? rn() * .09 : 0); if (!(i & 4095)) yield;
        } }
      const F = bq('lp', 3000, .5), G = bq('hp', 160); for (let i = 0; i < a.length; i++) a[i] = G(F(a[i])); return [rms(seam(a, 6400), .2)];
    },
    // the city a few blocks away: low rumble, and now and then a car on another street
    *city() { const sr = 16000, ch = []; for (let c = 0; c < 2; c++) { const a = len(13.2, sr), A = bq('lp', 170, .7, sr), B = bq('bp', 330, .6, sr), W = bq('bp', 620, .5, sr), ev = [[.6, 3.2, .8], [4.4, 2.6, .5], [6.7, 3.8, 1], [10.1, 2.4, .6]].map(([t, d, g], k) => [t, d, g * (k % 2 === c ? 1 : .45)]); let s = 0; for (let i = 0; i < a.length; i++) { const n = rn(), t = i / sr; s += (rn() - s) * .0003; let e = 0; for (const [t0, d, g] of ev) if (t > t0 && t < t0 + d) { const h = Math.sin(Math.PI * (t - t0) / d); e += h * h * h * g; } a[i] = (A(n) * .8 + B(n) * .55) * (1 + s * 11) + W(n) * e * .5; if (!(i & 4095)) yield; } ch.push(rms(seam(a, 4800), .2)); } ch[0].sr = sr; return ch; },
    // small waves against pilings and rock: slaps, wash, and bubbles
    *lap() { const a = len(11), S = bq('bp', 420, .5), H = bq('bp', 2100, .6); for (let i = 0; i < a.length; i++) { const t = i / SR, n = rn(), w = .5 + .5 * Math.sin(TAU * t / 3.67 + Math.sin(TAU * t / 11) * 1.3); a[i] = S(n) * (.10 + .22 * w * w) + H(n) * .05 * w * w; if (!(i & 4095)) yield; } for (let k = 0; k < 17; k++) { const t = (k + r01() * .7) * .62 % 10.4, g = .35 + r01() * .65; puff(a, t, 'bp', 360 + r01() * 380, .9, .07 + r01() * .09, g, .018, true); puff(a, t + .02, 'bp', 1500 + r01() * 1500, .7, .05, g * .3, .02, true); for (let b = 0; b < 7; b++) { const f = 380 + r01() * 900; ding(a, (t + .03 + r01() * .45) % 10.5, f, .012 + r01() * .02, .16 * g * r01(), f * 1.5, true); } if (k % 6 === 5) yield; } return [rms(seam(a, 9600), .2)]; },

    // ---------- one-shots
    *thump() { const a = len(.32); ding(a, 0, 78, .038, 1, 60); ding(a, 0, 165, .022, .55, 140); ding(a, .003, 310, .012, .3, 280); puff(a, 0, 'bp', 420, .8, .012, .7); yield; return [peak(fade(a))]; },
    *kerb() { const a = len(.45); ding(a, 0, 96, .05, 1, 66); ding(a, 0, 205, .03, .75, 180); ding(a, .002, 455, .014, .45, 430); ding(a, .002, 820, .009, .2); puff(a, 0, 'bp', 700, .7, .016, 1.2); puff(a, .012, 'bp', 2100, .8, .010, .35); ding(a, .05, 88, .04, .3, 70); yield; return [peak(fade(a))]; },
    *joint() { const a = len(.09); ding(a, 0, 150, .010, .8, 130); puff(a, 0, 'bp', 640, .8, .008, .8); yield; return [peak(fade(a))]; },
    // a tyre over a rail or an iron cover: short, hard, a little ring
    *clink() { const a = len(.16); ding(a, 0, 165, .010, .8, 140); ding(a, 0, 640, .012, .6); ding(a, 0, 1130, .016, .45); ding(a, 0, 1720, .012, .25); puff(a, 0, 'bp', 1300, .8, .004, .8, .0004); yield; return [peak(fade(a))]; },
    *bump() { const a = len(.5); ding(a, 0, 110, .05, 1, 62); ding(a, 0, 230, .03, .7, 200); ding(a, 0, 415, .022, .35, 380); puff(a, 0, 'bp', 850, .6, .022, 1); for (let k = 0; k < 7; k++) { const t = .01 + r01() * .11; puff(a, t, 'bp', 500 + r01() * 1700, 3, .006, .5 * r01()); } yield; return [peak(fade(a))]; },
    *crunch() { const a = len(.95); ding(a, 0, 105, .075, 1, 50); ding(a, 0, 215, .05, .8, 170); puff(a, 0, 'lp', 420, .7, .06, 1.2); puff(a, 0, 'bp', 1500, .5, .05, 1.1); for (let k = 0; k < 46; k++) { const t = Math.pow(r01(), 1.8) * .30, g = .5 * (1 - t * 2.4) * r01(); ding(a, t, 260 + Math.pow(r01(), 2) * 2600, .006 + r01() * .02, g); puff(a, t, 'bp', 900 + r01() * 2600, 1.6, .005, g * 1.6); } for (let k = 0; k < 9; k++) puff(a, .25 + r01() * .5, 'bp', 1800 + r01() * 2400, 4, .006, .16 * r01()); yield; return [peak(fade(a))]; },
    *crash() { const a = len(1.9); ding(a, 0, 98, .12, 1.1, 42); ding(a, 0, 190, .07, .9, 150); puff(a, 0, 'lp', 520, .7, .09, 1.6); puff(a, 0, 'bp', 1300, .4, .10, 1.6); yield; for (let k = 0; k < 100; k++) { const t = Math.pow(r01(), 1.7) * .5, g = .62 * (1 - t * 1.6) * r01(); ding(a, t, 220 + Math.pow(r01(), 2) * 3000, .008 + r01() * .035, g); puff(a, t, 'bp', 800 + r01() * 3200, 1.4, .007, g * 1.8); } yield; for (let k = 0; k < 75; k++) { const t = .06 + Math.pow(r01(), 1.6) * 1.4; ding(a, t, 3200 + r01() * 5200, .008 + r01() * .02, .16 * r01() * (1.6 - t)); } for (let k = 0; k < 16; k++) puff(a, .3 + r01() * 1.2, 'bp', 1300 + r01() * 2600, 4, .007, .2 * r01()); return [peak(fade(a, 1600))]; },
    ...Object.fromEntries([0, 1, 2, 3].map(v => ['step' + v, function* () { const a = len(.2), t = .075 + v * .008; ding(a, 0, 190 + v * 14, .009, .7, 160); puff(a, 0, 'bp', 1250 + v * 260, 1.1, .006, 1); puff(a, t, 'bp', 2100 + v * 200, .8, .013, .42, .006); ding(a, t, 240, .006, .2); yield; return [peak(fade(a))]; }])),
    *air() { const a = len(1.1), F = bq('hp', 1900), G = bq('bp', 4600, .7); for (let i = 0; i < a.length; i++) { const t = i / SR, e = Math.min(1, t / .006) * (Math.exp(-t / .16) + .30 * Math.exp(-t / .5)) * Math.min(1, (1.1 - t) / .1); a[i] = (F(rn()) * .4 + G(rn())) * e; } ding(a, 0, 310, .012, .35); puff(a, .72, 'bp', 1300, 1, .012, .25); yield; return [peak(a, .8)]; },
    *gong() { const a = len(2.2); for (const [r, t, g] of [[1, .62, 1], [1.003, .5, .6], [2.01, .38, .55], [2.76, .26, .5], [3.98, .15, .32], [5.4, .08, .25], [7.1, .04, .2]]) ding(a, 0, 905 * r, t * .6, g); puff(a, 0, 'bp', 3400, .8, .003, .7, .0003); yield; return [peak(fade(a, 3000), .85)]; },
    *clack() { const a = len(.25); ding(a, 0, 130, .022, 1, 110); ding(a, 0, 540, .012, .6); ding(a, 0, 1260, .010, .4); ding(a, 0, 2350, .007, .22); puff(a, 0, 'bp', 1100, .7, .010, .9); yield; return [peak(fade(a))]; },
    // western gull: nasal calls that jump up and fall away
    ...Object.fromEntries([['gull0', [[0, .62], [.72, .40], [1.18, .30], [1.52, .27], [1.83, .25], [2.13, .24]]], ['gull1', [[0, .5], [.75, .55]]], ['gull2', [[0, .13], [.2, .12], [.39, .13], [.60, .11]]]].map(([n, C]) => [n, function* () { const a = len(C[C.length - 1][0] + .8), H = bq('hp', 500), R = bq('bp', 2300, .9); for (const [t0, d] of C) { let p = 0; const f = 1 + rn() * .05, hi = n === 'gull2' ? 1180 : 1420, N = Math.round(d * SR), i0 = Math.round(t0 * SR); for (let i = 0; i < N; i++) { const u = i / N, F = f * (u < .16 ? lerp(720, hi, u / .16) : lerp(hi, 760, Math.pow((u - .16) / .84, 1.4))); p += TAU * F * (1 + .008 * Math.sin(TAU * 27 * i / SR)) / SR; const e = Math.min(1, u / .08, (1 - u) / .22), x = Math.sin(p) + .75 * Math.sin(2 * p + .4) + .5 * Math.sin(3 * p) + .22 * Math.sin(4 * p); a[i0 + i] = x * e * (1 - .22 * (.5 + .5 * Math.sin(TAU * 74 * i / SR))); } yield; } for (let i = 0; i < a.length; i++) { const v = H(a[i]); a[i] = v * .35 + R(v) * .9; } return [peak(a, .8)]; }])),
    // a flock of pigeons taking off, and a sea lion
    *flap() { const a = len(2.1); for (let b = 0; b < 9; b++) { const t0 = Math.pow(r01(), 1.5) * .5, f = 7.5 + r01() * 2.5, g = .4 + r01() * .6; for (let k = 0; k < 11; k++) { const t = t0 + k / f; if (t > 1.8) break; puff(a, t, 'bp', 1100 + r01() * 900, .9, .009, g * Math.exp(-k * .22) * (k < 4 ? 1 : .6), .002); puff(a, t + .03, 'bp', 500, .8, .012, g * .4 * Math.exp(-k * .22), .006); } if (b % 3 === 2) yield; } return [peak(fade(a, 1500), .8)]; },
    *bark() { const a = len(2.4); for (let c = 0; c < 5; c++) { let p = 0; const i0 = Math.round(c * .43 * SR), N = Math.round((.2 + r01() * .04) * SR), F = bq('bp', 720, 1.3), G = bq('bp', 1500, 1.5), f = 1 + rn() * .05; for (let i = 0; i < N; i++) { const u = i / N, q = f * (u < .3 ? lerp(250, 345, u / .3) : lerp(345, 230, (u - .3) / .7)); p += q / SR; if (p > 1) p -= 1; const x = (p * 2 - 1) * (1 + .35 * rn()); a[i0 + i] = (F(x) + G(x) * .6 + x * .1) * Math.pow(Math.sin(Math.PI * u), .6); } yield; } return [peak(a, .8)]; },
    // park birds: sparrow chirps, and a finch's quick warble
    ...Object.fromEntries([0, 1, 2].map(v => ['chirp' + v, function* () { const C = [[0], [0, .24], [0, .17, .39]][v], a = len(.65); for (const t0 of C) { let p = 0; const N = SR * (.075 + v * .008), f = 1 + rn() * .06, i0 = Math.round(t0 * SR); for (let i = 0; i < N; i++) { const u = i / N, F = f * (u < .25 ? lerp(3000, 5400, u * 4) : u < .6 ? lerp(5400, 3300, (u - .25) / .35) : lerp(3300, 4300, (u - .6) / .4)); p += TAU * F / SR; a[i0 + i] = (Math.sin(p) + .25 * Math.sin(2 * p)) * Math.pow(Math.sin(Math.PI * u), .7); } } yield; return [peak(a, .7)]; }])),
    *finch() { const a = len(2.5); let t = 0, p = 0; while (t < 2.2) { const d = .05 + r01() * .09, f1 = 2300 + r01() * 2300, f2 = f1 * (.72 + r01() * .7), N = d * SR, i0 = Math.round(t * SR), g = .5 + r01() * .5; for (let i = 0; i < N; i++) { const u = i / N; p += TAU * lerp(f1, f2, u) * (1 + .03 * Math.sin(TAU * 38 * i / SR)) / SR; a[i0 + i] = (Math.sin(p) + .15 * Math.sin(2 * p)) * Math.sin(Math.PI * u) * g; } t += d + .012 + r01() * .03; } yield; return [peak(a, .7)]; },
    // an emergency siren many blocks off: a slow wail, softened by distance
    *siren() { const sr = 16000, a = len(17, sr), F = bq('lp', 1500, .7, sr); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, c = t % 4.6 / 4.6, u = c < .42 ? Math.pow(c / .42, .7) : Math.pow(1 - (c - .42) / .58, 1.5); p += TAU * lerp(560, 1380, u) / sr; const e = Math.pow(Math.sin(Math.PI * t / 17), 1.4) * (.8 + .2 * Math.sin(TAU * .37 * t)); a[i] = F(Math.sin(p) + .33 * Math.sin(3 * p) + .12 * Math.sin(5 * p)) * e; if (!(i & 4095)) yield; } a.sr = sr; return [peak(a, .7)]; },
    // car door: latch, swing, thud
    *door() { const a = len(1.15); puff(a, 0, 'bp', 2300, 1.5, .006, .5); ding(a, .004, 620, .010, .3); puff(a, .05, 'bp', 1500, 1.5, .006, .25); const t = .74; ding(a, t, 92, .055, 1, 70); ding(a, t, 178, .03, .7, 160); ding(a, t, 390, .013, .3); puff(a, t, 'bp', 600, .7, .018, .8); puff(a, t + .012, 'bp', 2100, 1.4, .006, .35); yield; return [peak(fade(a))]; },
    ...Object.fromEntries([['c_pickup', [[0, 659.3], [.13, 880]]], ['c_drop', [[0, 880], [.11, 1108.7], [.22, 1318.5]]], ['c_ok', [[0, 987.8]]], ['c_late', [[0, 587.3], [.16, 493.9]]]].map(([n, N]) => [n, function* () { const a = len(N[N.length - 1][0] + 1); for (const [t, f] of N) { ding(a, t, f, .16, 1); ding(a, t, f * 2, .09, .3); ding(a, t, f * 3.99, .03, .16); } yield; return [peak(fade(a, 1500), .7)]; }])),
    // the robotaxi's doors: two soft notes, up when they open, down when they close
    ...Object.fromEntries([['chime0', [[0, 784], [.19, 587.3]]], ['chime1', [[0, 587.3], [.19, 784]]]].map(([n, N]) => [n, function* () { const a = len(1); for (const [t, f] of N) { ding(a, t, f, .13, 1); ding(a, t, f * 2, .06, .16); ding(a, t, f * 3, .03, .05); } yield; return [peak(fade(a, 1500), .6)]; }])),
    *tick() { const a = len(.05); puff(a, 0, 'bp', 2600, 1.2, .0022, 1, .0003); ding(a, 0, 1900, .003, .35); ding(a, .002, 760, .006, .4); yield; return [peak(fade(a), .6)]; },
    *c_tap() { const a = len(.08); ding(a, 0, 1500, .007, 1); ding(a, 0, 620, .008, .5); yield; return [peak(fade(a), .6)]; }
  };
  const raw = {}, B = {}; let job = null, todo = Object.keys(BANK); // most needed first, as written above
  let W = null, heard = 0; // the worker: null not asked yet, false not to be had
  function hire() { // render the bank on another processor core, so that no frame waits for it
    try { W = new Worker('audio.js'); W.onerror = e => { if (e.preventDefault) e.preventDefault(); W = false; }; W.onmessage = e => { const { name, a, sr } = e.data, i = todo.indexOf(name); if (i < 0) return; if (sr) a[0].sr = sr; raw[name] = a; todo.splice(i, 1); heard = performance.now(); if (!todo.length && W) { W.terminate(); W = false; } }; } catch { W = false; }
  }
  function build(ms) { // render the bank for up to ms milliseconds, unless the worker does it
    if (!todo.length) return true; if (ms < 1e5) { if (W === null) { hire(); heard = performance.now(); } if (W && performance.now() - heard > 15000) { W.terminate(); W = false; } if (W) return false; } else if (W) { W.terminate(); W = false; }
    const t0 = performance.now(); while (todo.length && performance.now() - t0 < ms) { job = job || BANK[todo[0]](); const r = job.next(); if (r.done) { raw[todo.shift()] = r.value; job = null; } } return !todo.length;
  }
  function buf(name) { // Float32Arrays become AudioBuffers once there is a context
    if (B[name]) return B[name]; const d = raw[name]; if (!d || !A) return null; const b = A.createBuffer(d.length, d[0].length, d[0].sr || SR); d.forEach((c, i) => b.getChannelData(i).set(c)); raw[name] = null; return B[name] = b;
  }

  // ============================================================ graph
  let A = null, N = null, now = 0, muted = false, held = false, live = 0, liveMax = 0, force = false, bad = 0, T = 0; const MAXV = 24;
  const par = (p, v) => { p.value = v; return { p, v }; };
  const set = (o, v, tc = .05) => { if (v !== v || Math.abs(v) > 1e6 || Math.abs(v - o.v) <= Math.abs(o.v) * .004 + 1e-6) return; o.v = v; o.p.setTargetAtTime(v, now, tc); };
  const gain = (v, to) => { const g = A.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to) => { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  const panner = to => { if (A.createStereoPanner) { const p = A.createStereoPanner(); p.connect(to); return { n: p, pan: par(p.pan, 0) }; } return { n: gain(1, to), pan: null }; };

  // a voice that loops: buffer name, or a function that makes an oscillator
  class Loop {
    constructor(what, to) { this.what = what; this.out = gain(0, to); this.g = par(this.out.gain, 0); this.src = null; this.quiet = 0; }
    set(v, rate = 1, tc = .05) {
      if (v < 2e-4) { set(this.g, 0, tc); if (this.src && (this.quiet = this.quiet || now) && now - this.quiet > .5 + tc * 5) this.stop(); if (!this.src) return; } else { this.quiet = 0; if (!this.src) this.go(rate); set(this.g, v, tc); }
      if (this.r) set(this.r, rate, .04);
    }
    go(rate) {
      if (typeof this.what === 'function') { this.src = this.what(); this.r = par(this.src.frequency, rate); this.src.connect(this.out); this.src.start(); } else { const b = buf(this.what); if (!b) return; const s = this.src = A.createBufferSource(); s.buffer = b; s.loop = true; this.r = par(s.playbackRate, rate); s.connect(this.out); s.start(0, Math.random() * b.duration * (this.sync ? 0 : 1)); }
      live++;
    }
    stop() { if (!this.src) return; try { this.src.stop(); } catch { } this.src.disconnect(); this.src = null; this.r = null; live--; }
    swap(name) { if (name !== this.what) { this.stop(); this.g.p.cancelScheduledValues(now); this.g = par(this.out.gain, 0); this.what = name; } }
  }
  // the engine's loops: all of them run all the time at the same crank angle, only their shares change. They count as one voice
  class Six {
    constructor() { this.mix = gain(1); this.v = SIX.map(q => { const g = gain(0, this.mix); return { n: q[0], k: cyc(q[1], q[10]) / q[10] / 120, g, w: par(g.gain, 0), s: null }; }); this.on = false; this.rpm = 0; }
    run(rpm) {
      if (!this.on) { if (this.v.some(q => !buf(q.n))) return false; const t = now + .04; for (const q of this.v) { const s = q.s = A.createBufferSource(); s.buffer = buf(q.n); s.loop = true; s.playbackRate.value = rpm * q.k; s.connect(q.g); s.start(t, 0); } this.on = true; this.rpm = rpm; live++; }
      if (Math.abs(rpm - this.rpm) > this.rpm * .0015) { this.rpm = rpm; for (const q of this.v) q.s.playbackRate.setTargetAtTime(rpm * q.k, now, .022); } return true;
    }
    stop() { if (!this.on) return; for (const q of this.v) { try { q.s.stop(); } catch { } q.s.disconnect(); q.s = null; } this.on = false; live--; }
  }
  // What the exhaust makes of a puff, as an echo of a fiftieth of a second, one channel for each bank: the resonances of silencer and tailpipe one after the other, and the open end, which sends every puff back
  // upside down. They stand still while the revs run through them, and the two pipes are not alike: that is what keeps the note alive on the way up.
  const PIPE = [[95, 1.5, .5], [165, 2, -.30], [240, 2, .6], [345, 2.4, -.22], [480, 2.4, 1], [700, 2.6, .4], [930, 2.2, .8], [1350, 2.2, .25], [1900, 1.8, 1.2], [3000, 1.8, 1.0]]; // Hz, sharpness, how much is added
  function pipes() {
    const sr = A.sampleRate, L = 1024, ir = A.createBuffer(2, L, sr);
    for (const c of [0, 1]) { const d = ir.getChannelData(c), F = PIPE.map(([f, q, g], k) => [bq('bp', f * (c ? 1.05 + .03 * (k % 3) : 1), q, sr), g * (c && k % 2 ? .7 : 1)]), hp = bq('hp', 62, .7, sr), lp = bq('lp', 5200, .6, sr), T = Math.round(sr * (c ? .0043 : .0059)), e = new Float32Array(L);
      for (let i = 0; i < L; i++) { let v = lp(hp(i ? 0 : 1)); for (const [f, g] of F) v += g * f(v); e[i] = v; d[i] = (v - (i >= T ? .24 * e[i - T] : 0)) * Math.min(1, (L - i) / 300); } }
    const v = A.createConvolver(); v.normalize = false; v.buffer = ir; return v;
  }
  // a one-off. o: g gain, rate, pan, lp (Hz), rev (0..1), at (s from now), bus, dur, keep (never dropped for voice count)
  function shot(name, o = {}) {
    const b = buf(name); if (!b || !N || (live >= MAXV - (o.keep ? 0 : 4)) || !(o.g > 1e-4)) return null;
    const s = A.createBufferSource(), t = now + (o.at || 0), g = gain(o.g), P = panner(o.bus || N.world); s.buffer = b; s.playbackRate.value = o.rate || 1; if (P.pan) P.n.pan.value = clamp(o.pan || 0, -1, 1);
    let tail = s; if (o.lp) { const f = filt('lowpass', o.lp, .5); s.connect(f); tail = f; } tail.connect(g); g.connect(P.n); let r = null; if (o.rev) { r = gain(o.rev, N.rev); g.connect(r); }
    if (o.dur) { s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + .012); g.gain.setValueAtTime(o.g, t + o.dur); g.gain.setTargetAtTime(0, t + o.dur, .018); }
    s.start(t); if (o.dur) s.stop(t + o.dur + .15); live++; s.onended = () => { live--; s.disconnect(); g.disconnect(); P.n.disconnect(); if (tail !== s) tail.disconnect(); if (r) r.disconnect(); }; return s;
  }

  function graph() {
    const n = N = {}, D = A.destination;
    n.master = gain(muted ? 0 : 1, D); n.mg = par(n.master.gain, muted ? 0 : 1);
    // soft clip: straight up to .7, then bends to .97 and never past it
    const clip = A.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); } clip.curve = cv; clip.connect(n.master);
    const dyn = (th, kn, ra, at, re, to) => { const c = A.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; c.connect(to); return c; };
    n.lim = dyn(-7, 2, 20, .002, .14, gain(.5 * .735, clip)); // .5 because the clip curve spans +-2; the rest takes back the node's built-in make-up gain
    n.comp = dyn(-19, 12, 2, .015, .22, gain(.80, n.lim));
    n.sum = filt('highpass', 36, .6, n.comp);
    n.ui = gain(.5, n.sum); n.car = gain(1, n.sum);
    n.wlp = filt('lowpass', 18000, .4, null); n.wg = gain(1, n.sum); n.wlp.connect(n.wg); n.world = gain(1.7, n.wlp); n.wf = par(n.wlp.frequency, 18000); n.wl = par(n.wg.gain, 1);
    // street reverb: a few slaps between facades about 25 m apart, then a short diffuse tail
    const sr = A.sampleRate, L = Math.round(sr * .6), ir = A.createBuffer(2, L, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const t = i / sr; lp += (rn() - lp) * lerp(.55, .12, Math.min(1, t / .5)); d[i] = lp * Math.exp(-t / .17) * Math.min(1, t / .03) * .5; } [[.031, .5], [.047, .4], [.074, .55], [.098, .3], [.149, .34], [.222, .2]].forEach(([t, g], k) => { const i0 = Math.round((t + c * .0061 * (k % 2 ? 1 : -1)) * sr); for (let i = 0; i < sr * .004; i++) d[i0 + i] += g * rn() * Math.exp(-i / sr / .0012); }); }
    const cvl = A.createConvolver(); cvl.normalize = true; cvl.buffer = ir; n.rev = gain(1, cvl); const rg = gain(.5, n.wlp); cvl.connect(rg); n.rg = par(rg.gain, .5);

    // shared noise
    const sp = n.split = A.createChannelSplitter(6), mg = n.st = A.createChannelMerger(2), mg2 = n.st2 = A.createChannelMerger(2); sp.connect(mg, 0, 0); sp.connect(mg, 1, 1); sp.connect(mg2, 2, 0); sp.connect(mg2, 4, 1); n.noise = new Loop('noise', sp); n.noise.out.channelCount = 6; n.noise.out.channelCountMode = 'explicit'; n.noise.out.channelInterpretation = 'discrete';
    const band = (type, f, q, from, to) => { const b = filt(type, f, q), g = gain(0, to); from.connect(b); b.connect(g); return { f: par(b.frequency, f), g: par(g.gain, 0), b }; };
    // player's car
    const osc = parts => { const im = new Float32Array(64), re = new Float32Array(64); for (const [k, v] of parts) im[k] = v; const w = A.createPeriodicWave(re, im, { disableNormalization: true }); return () => { const o = A.createOscillator(); o.setPeriodicWave(w); return o; }; };
    n.six = new Six(); { // loops -> drive -> saturation -> tone -> loudness -> car, and from there to the street's walls and its reverb
      const ex = n.exO = gain(0, n.car), er = gain(.15, n.rev), tone = filt('lowpass', 1400, .6, ex), post = gain(1, tone), sh = A.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1); c[i] = (Math.tanh(x * 3 + .25) - Math.tanh(.25)) * .8; } sh.curve = c; sh.connect(post); const pre = gain(.33, sh), cv = n.pipe = pipes(); cv.connect(pre); n.six.mix.connect(cv); ex.connect(er);
      n.exV = par(ex.gain, 0); n.exF = par(tone.frequency, 1400); n.exR = par(tone.Q, .6); n.exP = par(pre.gain, .33); n.exQ = par(post.gain, 1);
      // the air box hears both banks as one, so the half orders drop out and the plain chord of a six is left
      const io = gain(0, n.car), form = filt('bandpass', 420, 1.5, io), edge = filt('bandpass', 1150, 1.3, io), one = gain(1), ir_ = gain(.10, n.rev); one.channelCount = 1; one.channelCountMode = 'explicit'; n.six.mix.connect(one); one.connect(form); one.connect(edge); io.connect(ir_); n.inV = par(io.gain, 0); n.inF = par(form.frequency, 420);
      n.wall = [-1, 1].map(s => { const d = A.createDelay(.25), l = filt('lowpass', 2600, .4), g = gain(0), p = panner(n.car); d.delayTime.value = .06; if (p.pan) p.n.pan.value = .85 * s; ex.connect(d); io.connect(d); d.connect(l); l.connect(g); g.connect(p.n); (n.walls = n.walls || []).push(d); return { t: par(d.delayTime, .06), g: par(g.gain, 0), d: 99 }; }); }
    n.turbo = new Loop(osc([[1, .5], [2, .08]]), n.car); n.motor = new Loop(osc([[1, .5], [2, .26], [3, .07], [4, .10]]), n.car); n.spool = band('bandpass', 2600, 1.2, n.st2, n.car);
    n.roar = band('bandpass', 210, .55, n.st, n.car); n.roarQ = par(n.roar.b.Q, .55); n.hiss = band('bandpass', 950, .6, n.st, n.car); n.wind = band('bandpass', 420, .4, n.st2, n.car); n.hum = band('bandpass', 400, 6, n.st2, n.car);
    n.whis = band('bandpass', 1250, 1.1, n.st, n.car); n.gear = new Loop(osc([[1, .5], [2, .30], [3, .12], [5, .05]]), n.car); n.rub = new Loop('rub', n.car); n.setts = new Loop('setts', n.car);
    const sq = [0, 1].map(() => panner(n.car)); n.sqP = sq.map(q => q.pan); n.squeal = new Loop('squeal', sq[0].n); n.squeal2 = new Loop('squeal', sq[1].n); n.horn = [1, 2].map(k => { const p = panner(n.car); if (p.pan) p.n.pan.value = k * .4 - .6; return new Loop('horn' + k, p.n); }); const hs = gain(4.5, n.rev); for (const h of n.horn) { h.out.connect(hs); for (const d of n.walls) h.out.connect(d); } const ss = gain(.2, n.rev); n.squeal.out.connect(ss); n.squeal2.out.connect(ss);
    // passing vehicles
    n.slots = [2, 3, 4, 5, 2].map(ch => { const p = panner(n.world), air = filt('lowpass', 9000, .5, p.n), m = gain(1, air), send = gain(.16, n.rev); air.connect(send); const f = filt('bandpass', 900, .5), g = gain(0, m); sp.connect(f, ch); f.connect(g); return { car: null, next: null, p, air: par(air.frequency, 9000), eng: new Loop('ice', m), tf: par(f.frequency, 900), tg: par(g.gain, 0), t: 0, d: 0, dop: 1, occ: 0, rpm: 750, v: 0 }; });
    // train
    { const p = panner(n.world), air = filt('lowpass', 9000, .5, p.n), m = gain(1, air), send = gain(.2, n.rev); air.connect(send); n.train = { p, air: par(air.frequency, 9000), roll: new Loop('rail', m), hum: new Loop('ev', m), fl: new Loop('flange', m), car: null, dop: 1, d: 0, occ: 0, yaw: 0 }; }
    // ambience
    n.city = new Loop('city', n.world); n.fwP = panner(n.world); n.fwy = band('lowpass', 520, .4, n.st, n.fwP.n); { const h = filt('highpass', 95, .5, n.fwP.n); n.fwy.b.disconnect(); const g = gain(0, h); n.fwy.b.connect(g); n.fwy.g = par(g.gain, 0); }
    n.sea = band('bandpass', 380, .35, n.st2, n.world); n.lapP = panner(n.world); n.lap = new Loop('lap', n.lapP.n); n.murP = panner(n.world); n.mur = new Loop('murmur', n.murP.n);
    n.sigP = panner(n.world); n.walk = new Loop('walk', n.sigP.n); n.loc = new Loop('locate', n.sigP.n); n.walk.sync = n.loc.sync = true; const sg = gain(.12, n.rev); n.sigP.n.connect(sg);
    n.t = { lion: 6, gull: 4, bird: 1.5, siren: 45 + Math.random() * 60, pick: 0 };
  }

  const city = () => typeof City !== 'undefined' ? City : null, sim = () => typeof Sim !== 'undefined' ? Sim : null; // top-level consts are not on window
  // ============================================================ the listener
  const E = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, inside: 0, front: 0 };
  function place(x, z) { const dx = x - E.x, dz = z - E.z, d = Math.hypot(dx, dz) || 1e-3, near = Math.min(1, d / 5); return { d, pan: (dx * E.rx + dz * E.rz) / d * .88 * near, back: (dx * E.fx + dz * E.fz) / d < 0 ? 1 : 0 }; }
  const airF = (d, back, occ) => clamp(15000 / (1 + d / 28) * (back ? .72 : 1) * (1 - .86 * occ), 320, 15000); // distance, facing away and buildings in between all take the top off
  function blocked(x, z) { // is there a building wall between the listener and x,z?
    const C = city(); if (!C || !C.near) return 0; const ax = E.x, az = E.z, dx = x - ax, dz = z - az, d = Math.hypot(dx, dz); if (d < 8 || d > 130) return 0; let hit = 0;
    for (let s = 12; s < d + 11 && !hit; s += 24) { const t = Math.min(1, s / d); C.near(ax + dx * t, az + dz * t, w => { if (hit) return; const ex = w[2] - w[0], ez = w[3] - w[1], q = dx * ez - dz * ex; if (Math.abs(q) < 1e-6) return; const u = ((w[0] - ax) * ez - (w[1] - az) * ex) / q, v = ((w[0] - ax) * dz - (w[1] - az) * dx) / q; if (u > .03 && u < .97 && v >= 0 && v <= 1) hit = 1; }); } return hit;
  }
  const along = (c, L) => { const sx = -Math.sin(c.yaw), sz = -Math.cos(c.yaw), t = clamp((E.x - c.x) * sx + (E.z - c.z) * sz, -L, L); return [c.x + sx * t, c.z + sz * t]; }; // nearest point on a long vehicle
  const doppler = (o, d, dt) => { const v = o.d && dt > 0 ? clamp((d - o.d) / dt, -45, 45) : 0; o.d = d; o.vr = (o.vr || 0) + (v - (o.vr || 0)) * Math.min(1, dt * 9); return o.dop = 343 / (343 + o.vr); };

  let shore = null; // [x, z] every few metres along the water's edge
  function shoreline() { shore = []; const S = city() && City.d && City.d.shore; if (!S) return; for (const l of S) for (let i = 0; i + 3 < l.length; i += 2) { const a = l[i] / 100, b = l[i + 1] / 100, c = l[i + 2] / 100, e = l[i + 3] / 100, n = Math.min(60, Math.ceil(Math.hypot(c - a, e - b) / 12)); for (let k = 0; k < n; k++) { const q = [a + (c - a) * k / n, b + (e - b) * k / n], p = shore[shore.length - 1]; if (!p || Math.hypot(p[0] - q[0], p[1] - q[1]) > 6) shore.push(q); } } }
  const sea = { d: 999, x: 545, z: 0, i: 0, bd: 1e9, bi: 0 };
  function nearestSea() { if (!shore) shoreline(); if (!shore.length) { sea.x = 545; sea.z = E.z; sea.d = Math.abs(545 - E.x); if (E.x > 545) sea.d = 0; return; } const n = Math.min(120, shore.length); for (let k = 0; k < n; k++) { const q = shore[sea.i], d = Math.hypot(q[0] - E.x, q[1] - E.z); if (d < sea.bd) { sea.bd = d; sea.bi = sea.i; } if (++sea.i >= shore.length) { sea.i = 0; sea.d = sea.bd; sea.x = shore[sea.bi][0]; sea.z = shore[sea.bi][1]; sea.bd = 1e9; } } }

  // ============================================================ per frame
  const ON = SIX.slice(0, 4).map(q => q[1]), OFF = SIX.slice(4).map(q => q[1]);
  function facade(x, z, dx, dz) { // metres from the car to the first wall in this direction, 99 if there is none within 40
    const C = city(); let best = 99; for (const s of [8, 26]) { if (best < 99) break; C.near(x + dx * s, z + dz * s, w => { const ex = w[2] - w[0], ez = w[3] - w[1], q = dx * ez - dz * ex; if (Math.abs(q) < 1e-6) return; const t = ((w[0] - x) * ez - (w[1] - z) * ex) / q, k = ((w[0] - x) * dz - (w[1] - z) * dx) / q; if (t > 1 && t < best && t < 40 && k >= 0 && k <= 1) best = t; }); } return best;
  }
  // where there is paint on the road, kept as one bit per half metre. Read from the map while it is still in memory (it is let go once loading is over)
  let lie = null; function survey() {
    const C = city(), d = C && C.d; if (lie || !d || !d.mk || !d.play) return; const [x0, x1, z0, z1] = d.play, w = Math.ceil((x1 - x0) * 2) + 8, h = Math.ceil((z1 - z0) * 2) + 8, bit = new Uint8Array(w * h + 7 >> 3); lie = { x0, z0, w, h, bit };
    const put = (x, z) => { const i = Math.round((x - x0) * 2) + Math.round((z - z0) * 2) * w; if (x > x0 && x < x1 && z > z0 && z < z1) bit[i >> 3] |= 1 << (i & 7); }, M = d.mk;
    for (let i = 0; i + 8 < M.length; i += 9) { const p = k => M[i + k] / 100, ax = p(1), az = p(2), bx = p(3), bz = p(4), dx = p(7) - ax, dz = p(8) - az, n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2) + 1, m = Math.ceil(Math.hypot(dx, dz) * 2) + 1; if (n * m > 4000) continue; for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) put(ax + (bx - ax) * a / n + dx * b / m, az + (bz - az) * a / n + dz * b / m); }
  }
  function paint(x, z, yaw, v) { // is a front or rear wheel on paint?
    if (!lie || v < .3) return 0; const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b] of FOUR) { const i = Math.round((x + a * c + b * s - lie.x0) * 2) + Math.round((z - a * s + b * c - lie.z0) * 2) * lie.w; if (i >= 0 && i < lie.w * lie.h && lie.bit[i >> 3] >> (i & 7) & 1) return 1; } return 0;
  }
  const FOUR = [[-.8, -1.5], [.8, -1.5], [-.8, .9], [.8, .9]];
  const HORN = .23, me = { v: 0, a: 0, x: 0, z: 0, gust: 0, gt: 0, jolt: [1, 1, 1, 1], rest: [0, 0, 0, 0], on: [0, 0, 0, 0] };
  function player(dt, car, input, state) {
    const W = city(), n = N, sp = car ? car.speed : 0, v = Math.abs(sp), on = state === 'drive', px = car ? car.p[0] : 0, pz = car ? car.p[2] : 0, yaw = car ? car.yaw : 0, jump = Math.hypot(px - me.x, pz - me.z) > 4; me.x = px; me.z = pz; if (jump) { me.v = v; me.jolt.fill(1); }
    const da = (v - me.v) / Math.max(dt, .004); me.a += (da - me.a) * Math.min(1, dt * 7); me.v = v; const acc = car && isFinite(car.accel) && car.accel !== null ? car.accel * (sp < 0 ? -1 : 1) : me.a, gas = input ? input.gas || 0 : 0, brk = car && car.braking !== undefined ? +car.braking : input && sp > .6 ? input.brake || 0 : 0, back = car && car.reversing !== undefined ? !!car.reversing : sp < -.3 || (sp < .3 && input && input.brake > 0);
    const tin = E.inside ? .8 : 1;
    { // engine: car.js works out the revs, the gear, the load and the boost
      const drv = on || state === 'over', first = drv && !me.was; me.was = drv; const runs = !car || car.run === undefined || car.run > 0; if (first || me.in === undefined) { me.fires = car && car.fires; me.cranks = car && car.cranks; me.stops = car && car.stops; me.in = 0; } me.in = Math.min(1, me.in + dt * 5); /* sound that comes later than the car: the engine is simply there */ me.start = Math.min(9, (me.start === undefined ? 9 : me.start) + dt);
      // The start. The motor spins it up, it fires, barks into the pipes, and the revs shoot up as far as the foot was quick; then it settles, or takes the load at once
      if (drv && car && car.cranks !== me.cranks) { me.cranks = car.cranks; if (car.crank > 0) shot(car.cold > .5 ? 'crank0' : 'crank1', { g: .17 * tin, bus: n.car, rev: .15, keep: 1 }); }
      if (drv && car && car.fires !== me.fires) { me.fires = car.fires; me.start = 0; me.hot = 1; if (!(car.lit > .2)) /* not one that is over: the sound was off */ shot('fire', { g: (.46 + .30 * (car.quick || 0) + .18 * car.cold) * (E.inside ? .7 : 1), rate: .95 + .08 * (car.quick || 0) + Math.random() * .04, bus: n.car, rev: .45, keep: 1 }); }
      // It goes out: a last breath, then the hot pipes shrink and tick, quicker at first, slower and slower
      if (car && car.stops !== me.stops) { me.stops = car.stops; me.tink = 1.1; if (drv && car.out < .3) shot('pop', { g: .035 * tin, rate: .62, bus: n.car, rev: .2 }); }
      if (drv && car && !runs && car.out < 60 && me.hot && (me.tink -= dt) < 0) { me.tink = (.22 + car.out * .055) * (.35 + Math.random() * 1.5); shot('tick', { g: (.028 + .040 * Math.random()) * Math.exp(-car.out / 28) * (E.inside ? .35 : 1), rate: 1.5 + Math.random() * 1.3, pan: rn() * .5, bus: n.car, rev: .1 }); }

      const bark = car && car.flare ? clamp((car.flare - 250) / 1300, 0, 1) * (me.start < 1.2 ? 1 : 0) : 0;
      const ld0 = me.lq || 0, shifted = drv && car && car.shift !== me.sh && me.sh !== undefined, down = car && car.cog < me.cg; const hard = car && car.hard !== undefined ? car.hard : ld0; if (shifted && v > 2) { if (down) { me.blip = .17; me.blow = clamp(Math.max(hard, brk ? .35 + .5 * (car.br || 0) : 0, .15), 0, 1); } else if (hard > .25) me.snap = .16; } /* a light shift slides over without a sound of its own; a hard one takes the spark away, a downshift gets its burst of gas */ me.blip = Math.max(0, (me.blip || 0) - dt); me.snap = Math.max(0, (me.snap || 0) - dt);
      const n0 = car && car.rpm !== undefined ? car.rpm : 780, blip = me.blip > 0 ? Math.sin(Math.PI * me.blip / .17) * me.blow : 0; me.wob = (me.wob || 0) + dt; const hunt = Math.sin(me.wob * 5.3) * .6 + Math.sin(me.wob * 2.1 + 1) + Math.sin(me.wob * 9.7) * .3; // never quite steady
      const rpm = Math.max(runs ? 700 : 60, n0) + blip * (300 + n0 * .09) + hunt * (n0 < 950 ? 13 : n0 * .0016), ld = car ? runs ? Math.max(car.load || 0, bark * .85, blip * .85, .10 * (car.cold || 0)) : 0 : 0, T_ = me.wob * 13 % 1, cut = me.snap > .09 || (car && car.limit && T_ < .42) || (car && car.launch > .9 && T_ * 1.7 % 1 < .3) ? 1 : 0, /* the clutches change hands; the limiter and the launch control take the spark away in between */ hi = mix(rpm, 1000, 7000);
      me.lq = (me.lq || 0) + (ld - (me.lq || 0)) * Math.min(1, dt * 16); const lq = me.lq, idle = 1 - mix(rpm, 950, 1500), pull = Math.max(Math.pow(lq, .6), idle * .8); // idling is a light load, not a closed throttle on the move
      if (!runs && car.out > 1 && !car.crank) { set(n.exV, 0, .02); set(n.inV, 0, .02); n.six.stop(); /* out: nothing to work out either */ } else if (drv && n.six.run(rpm)) {
        const sharp = rpm * (.72 + .56 * Math.pow(lq, .7)); /* the same revs pushed harder: steeper pulses, so the loop of a faster engine joins in */ const share = (list, k0, amt, at) => { let i = 0; while (i < list.length - 2 && at > list[i + 1]) i++; const x = clamp(Math.log(at / list[i]) / Math.log(list[i + 1] / list[i]), 0, 1); for (let k = 0; k < list.length; k++) set(n.six.v[k0 + k].w, amt * (k === i ? 1 - x : k === i + 1 ? x : 0), .025); };
        share(ON, 0, pull, sharp); share(OFF, 4, (1 - pull) * (.34 + .36 * mix(rpm, 1500, 4500)), rpm);
        // loudness climbs all the way to the red line, and with the pedal: that is what makes one want to pull through
        const re = mix(rpm, 750, 7300), after = cut || me.snap <= 0 ? 0 : me.snap / .09, vol = Math.pow(10, (-21 + (4.5 + 3 * (car && car.cold || 0)) * idle + 2.5 * (1 - mix(rpm, 1500, 3200)) * mix(lq, 0, .08) * (1 - .8 * lq) * (1 - idle) + 6.5 * re + Math.pow(lq, .65) * (10 + 2.5 * re)) / 20) * (runs ? 1 : .8 * mix(n0, 120, 560)) * me.in * (cut ? .14 : 1 + .30 * after * lq) * (E.inside ? .70 : 1); set(n.exV, vol, cut ? .007 : after ? .012 : .04);
        const dr = .13 + lq * (.33 + .30 * hi); set(n.exP, dr, .04); set(n.exQ, .30 / Math.pow(dr, .72), .04); // the harder it works the more it overdrives, at about the same loudness
        set(n.exF, (E.inside ? .40 : E.front ? .6 : 1) * (cut ? .35 : 1) * (1000 + 1700 * hi + Math.pow(lq, .7) * (900 + 7600 * hi)), cut ? .01 : .04); set(n.exR, .6 + 8 * Math.pow(lq, .8) * (1 - .8 * hi), .06); // the filter leans on its edge at low revs under load: that is the dry growl of the first half of the pedal
        const howl = (Math.pow(mix(rpm, 1800, 6600), 1.2) + .07 * mix(rpm, 1200, 2000)) * Math.pow(lq, 1.2); set(n.inV, me.in * howl * .85 * (E.inside ? 1.15 : 1) * (cut ? .15 : 1), cut ? .008 : .05); set(n.inF, 300 + 430 * mix(rpm, 2300, 7200), .05);
      } else if (!drv) { set(n.exV, 0, .05); set(n.inV, 0, .05); if (n.six.on && (me.halt = (me.halt || 0) + dt) > .6) { me.halt = 0; n.six.stop(); } }
      // the street answers: how far the walls are on each side, one look every few frames
      if (car && W && W.near) { const i = me.look = ((me.look || 0) + 1) % 12; if (i === 0 || i === 6) n.wall[i ? 1 : 0].d = facade(px, pz, i ? Math.cos(yaw) : -Math.cos(yaw), i ? -Math.sin(yaw) : Math.sin(yaw)); for (const q of n.wall) { const near = 1 - mix(q.d, 7, 34); set(q.g, near * (.50 + .20 * near) * (E.inside ? .22 : 1), .25); if (q.d < 40) set(q.t, clamp(q.d * 2 / 343, .012, .24), .35); } me.narrow = 2 - mix(n.wall[0].d, 7, 34) - mix(n.wall[1].d, 7, 34); }
      // turbo: a motor on the shaft spins it up in well under a second, and it coasts down slower than the boost goes
      const bo = drv && car ? car.boost || 0 : 0, was = me.tb || 0, goal = Math.max(bo * (.62 + .38 * hi), drv ? .30 * hi : 0); me.tb = was + (goal - was) * Math.min(1, dt * (goal > was ? 9 : 1.6)); const up = Math.max(clamp((me.tb - was) / Math.max(dt, .004) * .5, 0, 1), drv && car && ld > .5 ? .8 * (car.lag || 0) : 0);
      n.turbo.set(me.tb > .12 ? (.0045 * me.tb * me.tb + .0170 * up) * (1 + .3 * hunt) * (E.inside ? 1.6 : 1) : 0, (480 + me.tb * 1600) * (1 + .004 * hunt), .06); set(n.spool.g, (.020 * bo * bo + .020 * up) * tin, .06); set(n.spool.f, 1300 + me.tb * 2600, .06);
      // gearbox: the motor in it sings with the revs, the gears with the road, clearest when the engine is quiet
      const hy = drv && car && car.hyb && v > .4 ? car.hyb : 0; n.motor.set(Math.abs(hy) > .04 ? (hy > 0 ? .020 : .040) * Math.abs(hy) * (E.inside ? 1.5 : 1) : 0, Math.max(60, rpm / 60 * 16), .05);
      n.gear.set(drv ? mix(v, 1, 9) * (1 - .5 * mix(v, 18, 40)) * (.0022 + .0058 * mix(-(car ? car.accel || 0 : 0), .4, 3)) * (E.inside ? 1.6 : 1) * (1 + .25 * hunt) : 0, Math.max(40, v * 47), .07);
      if (drv && car) {
        if (shifted && v > 2) { if (hard > .1) shot('thump', { g: .012 + .085 * hard, rate: 1.5, bus: n.car }); if (!down && hard > .3) shot(hard > .7 ? 'crack' : 'pop', { g: (.05 + .22 * hi) * hard * tin, at: .062, rate: .9 + Math.random() * .16, pan: rn() * .1, rev: .35, bus: n.car }); }
        if (ld < .2 && me.pulled > .4) { me.pulled = 0; if ((me.bo || 0) > .28) shot('sigh', { g: .095 * me.bo * tin, rate: .92 + Math.random() * .16, bus: n.car, rev: .2 }); } else if (ld > .4) me.pulled = ld;
        if (car.pop !== me.pop) { if (me.pop !== undefined && me.late <= 0) { const o = clamp(car.overrun || 0, 0, 1), z = Math.random(), P = { rate: .74 + Math.random() * .34, pan: rn() * .25, bus: n.car, rev: .35 }; // fuel that lights late in the hot pipes: mostly small and in runs, now and then a real one; they die away with the revs
            if (z < .55) { P.g = (.07 + .13 * o) * tin; shot('gurgle' + (Math.random() * 2 | 0), P); me.late = .16; } else { P.g = (.07 + .24 * o * Math.random()) * tin; shot(z < .88 ? 'pop' : 'crack', P); me.late = .03; } } me.pop = car.pop; } me.late = (me.late || 0) - dt;
        me.bo = Math.max(bo, (me.bo || 0) - dt * 2); }
      if (car) { me.sh = car.shift; me.cg = car.cog; } }
    // The road under the wheels. Its noise lies around 1 kHz and grows with the 1.4th power of the speed; what lies there decides the rest
    const W4 = car && car.wheels, sf = W4 && v > .1 ? W4[0].srf || W4[3].srf || 0 : 0, u = v / 13.4, air = car && car.on === 0 ? .15 : 1, grass = sf === 2, stone = sf === 4, skid = car ? clamp(car.skid || 0, 0, 1) * mix(v, 1, 5) : 0, lay = paint(px, pz, yaw, v);
    set(n.roar.g, (E.inside ? .95 : 1) * air * .20 * Math.pow(u, 1.35) * (grass || stone ? 1.5 : sf ? 1.15 : 1) / (1 + .20 * u), .07); set(n.roar.f, grass ? 120 : E.inside ? 218 : 185 + v * 3, .1); set(n.roarQ, E.inside ? 1.5 : .55, .1); // from the seat one hears the air inside the tyres ring, near 220 Hz at any speed
    set(n.hum.g, tin * air * (grass || stone ? 0 : 1) * (E.inside ? .7 : 1) * .30 * Math.pow(u, 1.2) / (1 + .35 * u), .07); set(n.hum.f, Math.max(60, v * 30), .06); // the tread blocks: one every 33 mm of road, so their hum climbs with the speed
    set(n.hiss.g, tin * air * (E.inside ? .4 : 1) * .145 * Math.pow(u, 1.45) * (grass ? .8 : sf ? .85 : 1) * (lay ? .6 : 1) / (1 + .15 * u), .07); set(n.hiss.f, grass ? 2700 : lay ? 1500 : sf === 3 ? 1250 : sf ? 760 : 930 + v * 5, .05);
    n.setts.set(stone && v > .6 ? tin * air * .20 * Math.pow(clamp(v / 10, 0, 1.6), .8) : 0, Math.max(.1, v / 10), .06);
    me.gt -= dt; if (me.gt < 0) { me.gt = .5 + Math.random() * 1.6; me.gust = Math.random(); }
    set(n.wind.g, tin * .12 * Math.pow(v / 20, 2.3) * (.85 + .3 * me.gust), .15); set(n.wind.f, 330 + v * 16, .2);
    { // What each tyre does: q is its slip against the slip where it holds best, both ways together. From two thirds of that on it sings, quietly and higher the nearer the limit is, so that the thumb knows; past it the tread blocks catch and let go, and it howls: narrow front tyres near 900 Hz,
      // the wide rear ones near 750, lower the harder they are pressed on the road. Each axle is heard from the side that carries the load
      const go = air < 1 ? 0 : mix(v + Math.abs(car && car.over || 0), 2.5, 6), A2 = me.ax = me.ax || [{ s: 0, l: 1, p: 0 }, { s: 0, l: 1, p: 0 }]; let most = 0;
      for (const k of [0, 1]) { let s = 0, l = 0, side = 0; if (W4) for (let i = k * 2; i < k * 2 + 2; i++) { const w = W4[i], c = w.on && w.srf !== 2 ? (.62 * Math.pow(mix(Math.abs(w.a || 0) / (w.best || .11), .55, 1.1), 2) + .38 * mix(w.q || 0, 1.15, 2.6)) * (w.srf === 5 ? .5 : w.srf === 4 ? .6 : 1) : 0, f = (w.load || 0) / 5000; s = Math.max(s, c * Math.min(1.15, .35 + .65 * f)); l += c * f; side += c * f * Math.sign(w.x); }
        const a = A2[k]; s *= go; a.s += (s - a.s) * Math.min(1, dt * (s > a.s ? 12 : 6)); if (l > .02) { a.l += (clamp(l, .5, 2.2) - a.l) * Math.min(1, dt * 8); a.p += (clamp(side / l, -1, 1) * .35 - a.p) * Math.min(1, dt * 6); } most = Math.max(most, a.s);
        (k ? n.squeal2 : n.squeal).set(Math.pow(a.s, 1.25) * (k ? .36 : .30) * (lay ? .5 : 1) * tin, ((k ? .86 : 1.03) + .10 * a.s + v * .002 + (k ? .004 * (car && car.over || 0) : 0) - .05 * (a.l - 1)) * (lay ? 1.2 : 1), .05); if (n.sqP[k]) set(n.sqP[k], a.p, .1); }
      const gee = car ? Math.min(1.3, Math.abs(car.gLat || 0)) : 0, wh = me.wh = (me.wh || 0) + (Math.pow(mix(gee, .62, 1.02), 1.5) * mix(v, 4, 8) * (grass ? 0 : 1) - (me.wh || 0)) * Math.min(1, dt * 8);
      // under hard braking the control lets the wheels go and catches them again some ten times a second: a chirping scrub
      const abs = car ? Math.max(car.abs || 0, brk > .7 && skid > .3 ? .6 : 0) * mix(v, 2, 7) : 0, beat = abs ? .55 + .45 * Math.sin((me.beat = (me.beat || 0) + dt * 68)) : 0;
      set(n.whis.g, tin * (.085 * wh + .12 * most + .10 * abs * beat + (grass ? skid * .18 : 0)), .02); set(n.whis.f, grass ? 900 : abs > .3 ? 1500 : 1050 + v * 12, .1);
      const st = car ? car.steer || 0 : 0, sr = Math.abs(st - (me.st || 0)) / Math.max(dt, .004); me.st = st; me.tw = (me.tw || 0) + (Math.min(1, sr / 1.6) - (me.tw || 0)) * Math.min(1, dt * 10); // at walking pace the wheels are turned against the road
      n.rub.set(grass || v > 5 ? 0 : tin * (1 - mix(v, 2.6, 5)) * (.055 * me.tw * (1 - .6 * mix(v, .5, 3)) + .040 * mix(Math.abs(st), .20, .5) * mix(v, .15, .9)), .75 + .25 * mix(v, 0, 3) + .15 * me.tw, .06); }
    { // The horn: the membranes need some thirty milliseconds to get going, a little flat and one after the other, and ring out as fast. A tap stays short and soft at the edges; held, the pair stands full in the street
      const want = on && input && input.horn; me.toot = want ? (me.toot || 0) + dt : me.toot > 0 && me.toot < .085 ? me.toot + dt : 0; const down = me.toot > 0; // even the shortest tap is a proper beep
      for (const k of [0, 1]) { const h = n.horn[k]; if (down && !me.horn) { h.stop(); h.go(1); if (h.src) { const t = now + k * .009, p = h.out.gain, r = h.src.playbackRate; p.cancelScheduledValues(now); p.setValueAtTime(0, t); p.setTargetAtTime(HORN * .7, t, .009); p.setTargetAtTime(HORN * (E.inside ? .6 : 1), t + .03, .035); h.g.v = HORN; r.setValueAtTime(.952 + k * .012, t); r.setTargetAtTime(1, t, .020); } } else if (!down && me.horn && h.src) { const p = h.out.gain, r = h.src.playbackRate; p.cancelScheduledValues(now); p.setTargetAtTime(0, now, .022); r.setTargetAtTime(.972, now, .05); h.g.v = 0; } else if (!down) h.set(0); } me.horn = down; }
    // Every wheel knocks for itself, on its own side: iron and rails clink, slabs and patches thud, a kerb hits through to the body
    if (W4) for (let k = 0; k < 4; k++) { const w = W4[k], j = w.jolt || 0, was = me.jolt[k], from = me.on[k], step = (from === 1 || from === 2) !== (w.srf === 1 || w.srf === 2); me.jolt[k] = j; me.rest[k] -= dt; if (j < was + .05 || me.rest[k] > 0 || !on || v < .5) { if (j <= was) me.on[k] = w.srf; continue; }
      me.rest[k] = .06; me.on[k] = w.srf; const pan = Math.sign(w.x) * .35, hard = clamp((w.load || 3000) / 4000, .5, 1.5), o = { g: 0, rate: (w.front ? 1.08 : .94) * (.95 + Math.random() * .1), pan, bus: n.car };
      if (step) { o.g = (.10 + .42 * j) * tin * (w.srf === 1 ? 1 : .6); shot('kerb', o); } else { o.g = (.03 + .19 * j) * hard; if (o.g > .05) shot('thump', o); if (w.srf === 5 || from === 5) shot('clink', { g: (.03 + .13 * j) * tin, rate: o.rate, pan, bus: n.car }); else if (w.srf === 3) shot('joint', { g: (.03 + .12 * j) * tin, rate: o.rate, pan, bus: n.car }); } }
  }

  // vehicles: which are electric is a guess by colour index
  const HEAVY = { bus: 1, coach: 1, garbage: 1, boxtruck: 1, stepvan: 1 }, kind = c => (Sim.AUTO || {})[c.type] || c.type === 'cart' || (c.type === 'sedan' && c.col % 3 === 0) ? 'ev' : c.type === 'bus' ? 'ev' /* hybrid and trolley buses: whine and hiss */ : c.type === 'stepvan' ? (c.col % 2 ? 'ev' : 'diesel') : HEAVY[c.type] ? 'diesel' : 'ice';
  const mem = new WeakMap(), memo = c => { let m = mem.get(c); if (!m) mem.set(c, m = { v: c.v, a: 0, wait: 0, stuck: 0, honk: 0, gong: 0, last: 0, x: c.x, z: c.z }); return m; };
  function traffic(dt, P, turn) {
    const S = sim(), n = N; if (!S || !S.cars) return; n.t.pick -= dt;
    let best = null, bd = 1e9;
    for (const c of S.cars) { const m = memo(c); m.a += (clamp((c.v - m.v) / Math.max(dt, .004), -8, 8) - m.a) * Math.min(1, dt * 5); const was = m.v; m.v = c.v; const d = Math.hypot(c.x - E.x, c.z - E.z); m.d = d;
      if (c.type === 'lrv') { if (d < bd) { bd = d; best = c; } if (d < 140) bell(c, m, dt, P); continue; }
      if (c.bike) continue; // riders make no engine sound and do not honk
      if (d > 70) { m.moved = Math.max(m.moved || 0, c.v); continue; }
      if (HEAVY[c.type] && c.type !== 'stepvan') { if (c.v > 3) m.roll = 1; if (m.roll && c.v < .25) { m.roll = 0; const o = place(...along(c, 5)); shot('air', { g: .24 * 7 / Math.max(7, o.d), pan: o.pan, lp: airF(o.d, o.back, blocked(c.x, c.z)), rev: .3, keep: 1 }); } }
      honk(c, m, dt, P);
    }
    // give the five channels to the five loudest vehicles
    if (n.t.pick < 0) {
      n.t.pick = .16; const score = c => (HEAVY[c.type] ? 2.2 : 1) * (.35 + Math.min(c.v, 14) * .1) / (4 + memo(c).d), L = S.cars.filter(c => c.type !== 'lrv' && !c.bike && memo(c).d < 95).sort((a, b) => score(b) - score(a)), keep = L.slice(0, 7), top = L.slice(0, 5);
      for (const s of n.slots) if (s.car && memo(s.car).d > 105) s.car = null; const used = n.slots.map(s => s.t > 0 ? s.next : s.car);
      for (const c of top) if (!used.includes(c)) { const s = n.slots.find(s => !s.car && s.t <= 0) || n.slots.find(s => s.t <= 0 && !keep.includes(s.car)); if (s) { s.next = c; s.t = s.car ? .16 : .001; used.push(c); } }
    }
    n.slots.forEach((s, i) => {
      if (s.t > 0 && (s.t -= dt) <= 0) { s.t = 0; s.car = s.next; s.d = 0; s.vr = 0; s.type = null; s.occ = 0; }
      const c = s.car; if (!c || s.t > 0) { s.eng.set(0, 1, .03); set(s.tg, 0, .03); return; }
      if (s.type !== c.type) { s.type = c.type; s.eng.swap(kind(c)); s.k = kind(c); s.d = 0; s.rpm = 750; } // re-entering cars change body
      const m = memo(c), [x, z] = c.type === 'bus' ? along(c, 5.6) : [c.x, c.z], o = place(x, z), dd = Math.hypot(o.d, E.y - c.y - .5); if (s.d && Math.abs(dd - s.d) > 6) s.d = 0; const dop = doppler(s, dd, dt); if (turn % 10 === i) s.occT = blocked(x, z); s.occ += ((s.occT || 0) - s.occ) * Math.min(1, dt * 4);
      const near = 5 / Math.max(5, dd) * (1 - mix(dd, 65, 98)) * (1 - .62 * s.occ), v = c.v, push = clamp(m.a / 1.8, 0, 1), bus = !!HEAVY[c.type], big = c.type === 'pickup' || c.type === 'van'; if (s.p.pan) set(s.p.pan, o.pan, .05); set(s.air, airF(dd, o.back, s.occ), .1);
      let rate, g; if (s.k === 'ev') { rate = Math.max(.12, v * (bus ? .20 : .23)); g = (bus ? .042 : .026) * mix(v, .2, 3) * (.45 + push); if (bus) g += .008; } else { const R = bus ? [[2.6, 620], [6, 270], [10, 170], [99, 115]] : [[4.2, 480], [7.6, 290], [11.5, 205], [99, 150]], want = Math.max(bus ? 620 : 720, v * R.find(r => v < r[0])[1] * (1 + push * .15)); s.rpm += (want - s.rpm) * Math.min(1, dt * 5); rate = s.rpm / (bus ? 1000 : 1500) * (big ? .86 : 1); g = (bus ? .16 : big ? .085 : .062) * (.42 + .5 * push + .35 * mix(v, 0, 12)); }
      s.eng.set(g * near * 1.7, rate * dop, .05); const u = v / 11; set(s.tg, near * (bus ? .46 : .33) * Math.pow(u, 1.5), .05); set(s.tf, (bus ? 700 : 940) * dop * (1 + v * .008), .05);
    });
    train(dt, best, turn);
  }
  function train(dt, c, turn) {
    const s = N.train; if (c !== s.car) { s.car = c; s.d = 0; s.vr = 0; s.yaw = c ? c.yaw : 0; s.sq = 0; } if (!c || memo(c).d > 170) { s.roll.set(0); s.hum.set(0); s.fl.set(0); return; }
    const m = memo(c), [x, z] = along(c, 10.5), o = place(x, z), dd = Math.hypot(o.d, E.y - c.y - 1); if (s.d && Math.abs(dd - s.d) > 6) s.d = 0; const dop = doppler(s, dd, dt); if (turn % 10 === 6) s.occT = blocked(x, z); s.occ += ((s.occT || 0) - s.occ) * Math.min(1, dt * 4);
    const near = 7 / Math.max(7, dd) * (1 - mix(dd, 110, 170)) * (1 - .6 * s.occ), v = c.v, u = v / 9; if (s.p.pan) set(s.p.pan, o.pan * .85, .06); set(s.air, airF(dd, o.back, s.occ), .1);
    let dy = c.yaw - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw = c.yaw; const curve = dt > 0 && Math.abs(dy) < .3 ? Math.abs(dy) / dt / Math.max(v, 1) : 0; s.sq = (s.sq || 0) + (mix(curve, .004, .02) * mix(v, 1.5, 4) - (s.sq || 0)) * Math.min(1, dt * 3);
    // wheels past a crossing or switch: 4th and King, one clack per axle
    s.roll.set(near * .36 * Math.pow(u, 1.2), (.62 + .38 * u) * dop, .06); s.hum.set(near * (.02 * mix(v, .1, 1) + .12 * mix(Math.abs(m.a), .15, 1.6)) + near * .008, Math.max(.35, v * .42) * dop, .06); s.fl.set(near * .36 * s.sq, (.96 + v * .004) * dop, .08);
    if (dd < 95 && v > .5 && Math.abs(c.x + 278.5) < 24 && Math.abs(c.z - 248.5) < 24) { const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), ew = Math.abs(hx) > .7, X = ew ? [-282, -275] : [245, 252], p = ew ? c.x : c.z, h = ew ? hx : hz, w = m.x1 !== undefined && m.ew === ew ? m.x1 : p; for (const a of [-9.4, -7.5, -.9, .9, 7.5, 9.4]) for (const r of X) { const was = w + a * h - r, is = p + a * h - r; if (was * is < 0 && Math.abs(is - was) < 2) shot('clack', { g: near * .22 * (.5 + u * .5), rate: .92 + Math.random() * .1, pan: o.pan, lp: airF(dd, o.back, s.occ), rev: .15 }); } m.x1 = p; m.ew = ew; } else m.x1 = undefined;
  }
  function bell(c, m, dt, P) { // two strokes on leaving a stop, more if the player is in the way
    if (m.last > 0) m.last = Math.max(0, m.last - dt); if (c.v < .05) m.still = 1; let go = 0; if (m.still && c.v > .35) { m.still = 0; go = 2; }
    const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), dx = P.x - c.x, dz = P.z - c.z, al = dx * hx + dz * hz, la = Math.abs(dx * hz - dz * hx); if (al > 6 && al < 42 && la < 2.6 && !m.last) { m.last = 2.4; go = 3; } if (!go) return;
    const o = place(c.x + hx * 11, c.z + hz * 11), g = .34 * 9 / Math.max(9, o.d) * (1 - mix(o.d, 90, 140)), oc = blocked(c.x + hx * 11, c.z + hz * 11); for (let k = 0; k < go; k++) shot('gong', { g: g * (1 - .5 * oc) * (k ? .85 : 1), at: k * .42, pan: o.pan, lp: airF(o.d, 0, oc), rev: .35, keep: 1 });
  }
  function honk(c, m, dt, P) { // a driver who was hit, or kept waiting behind the player at a green light
    m.honk -= dt; if (c.wait > 1.9 && !m.was && m.honk < 0) { m.honk = 6; toot(c, .5, .55); } m.was = c.wait > 0; const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), dx = P.x - c.x, dz = P.z - c.z, al = dx * hx + dz * hz, la = Math.abs(dx * hz - dz * hx);
    if (c.v < .15 && al > 0 && al < 11 && la < 2 && Math.abs(P.speed) < .5) { let red = 0; if (city() && City.signals && Sim.light && c.L) for (const s of City.signals) if (Math.abs(s.x - c.x) + Math.abs(s.z - c.z) < 42 && Sim.light(s, (c.link && c.link.ax) || c.L.ax) !== 'g') red = 1; m.stuck = red ? 0 : m.stuck + dt; } else m.stuck = 0; if (m.stuck > 5 && m.honk < 0) { m.honk = 9 + Math.random() * 11; m.stuck = 1; toot(c, .22, 0); if (Math.random() < .4) toot(c, .4, .38); }
  }
  function toot(c, dur, at) { const o = place(c.x, c.z), r = ({ bus: .74, van: .86, pickup: .84, suv: .95, sedan: 1.04, hatch: 1.12 }[c.type] || 1) * (1 + (c.col % 5 - 2) * .012); shot('horn', { g: .30 * 6 / Math.max(6, o.d), rate: r, dur, at, pan: o.pan, lp: airF(o.d, o.back, blocked(c.x, c.z)), rev: .4, keep: 1 }); }

  const walkT = {}, walking = (s, ax, t) => t > .4 && (Sim.walkLeft ? Sim.walkLeft(s, ax) > 15 : t < 9); // Walk ends while there is still time to finish crossing
  function street(dt, P, state) { // signals, people, birds, water, weather
    const n = N, W = city(), S = sim();
    // nearest signal: rapid ticks for the first seconds of green, a locator tone otherwise
    let bs = null, bd = 40; if (W && W.signals && S && S.light) for (let i = 0; i < W.signals.length; i++) { const s = W.signals[i]; for (const ax of ['x', 'z']) { const k = i * 2 + (ax === 'x' ? 0 : 1), g = S.light(s, ax) === 'g', w = walkT[k]; walkT[k] = g ? (w === undefined ? 99 : w + dt) : 0; } if (s.t === 2) continue; const d = Math.hypot(s.x - E.x, s.z - E.z); if (d < bd) { bd = d; bs = i; } }
    let gw = 0, gl = 0; if (bs !== null) { const s = W.signals[bs], hx = 12, hz = s.z === 250 ? 22 : 12, x = s.x + Math.sign(E.x - s.x || 1) * hx, z = s.z + Math.sign(E.z - s.z || 1) * hz, o = place(x, z), g = Math.pow(4 / Math.max(4, o.d), 1.2) * (1 - mix(o.d, 24, 34)), a = walkT[bs * 2], b = walkT[bs * 2 + 1]; const w = walking(s, 'x', a) || walking(s, 'z', b); gw = w ? g * .16 : 0; gl = g * .075; if (n.sigP.pan) set(n.sigP.pan, o.pan, .08); } n.walk.set(gw, 1, .02); n.loc.set(gl, 1, .05);
    // people: footsteps of the nearest three, and a murmur where several are together
    let sum = 0, mx = 0, mz = 0, cnt = 0; const nearP = []; if (S && S.peds) for (const q of S.peds) { if (!q.on) continue; const d = Math.hypot(q.x - E.x, q.z - E.z); if (d > 45) continue; const w = 1 / (1 + d * d / 60); sum += w; mx += q.x * w; mz += q.z * w; if (d < 32) cnt++; if (d < 17 && (q.st === 'walk' || q.dodge > 0)) nearP.push([d, q]); }
    const mur = cnt > 1 ? Math.min(1, sum) * mix(cnt, 1, 5) * .036 : 0; if (sum && n.murP.pan) set(n.murP.pan, place(mx / sum, mz / sum).pan * .7, .4); n.mur.set(mur, 1, .5);
    nearP.sort((a, b) => a[0] - b[0]); for (let i = 0; i < Math.min(3, nearP.length); i++) { const [d, q] = nearP[i], run = q.dodge > 0; q.stepT = (q.stepT === undefined ? Math.random() : q.stepT) + dt * (run ? 3.1 : 1.85 * (q.k || 1)); if (q.stepT > 1) { q.stepT %= 1; const o = place(q.x, q.z); shot('step' + Math.floor(Math.random() * 4), { g: (run ? .16 : .085) * 3 / Math.max(3, d), rate: .88 + (q.i % 5) * .06 + Math.random() * .05, pan: o.pan, rev: .12 }); } }
    // water's edge
    nearestSea(); const sd = sea.d, so = place(sea.x, sea.z); if (n.lapP.pan) set(n.lapP.pan, so.pan * .7, .3); n.lap.set(sd < 85 ? .085 * Math.pow(10 / Math.max(10, sd), 1.1) * (1 - mix(sd, 55, 85)) : 0, 1, .4);
    const open = 1 - mix(sd, 25, 260); set(n.sea.g, open * (.036 + .055 * me.gust), .9); set(n.sea.f, 260 + 330 * me.gust, .9); set(n.rg, lerp(.5, .16, open), 1);
    const Z = typeof Animals !== 'undefined' && Animals.debug, call = (name, x, z, y, g, ref) => { const d = Math.hypot(x - E.x, z - E.z, (y || 0) - E.y), o = place(x, z); shot(name, { g: g * ref / Math.max(ref, d), rate: .92 + Math.random() * .16, pan: o.pan, lp: airF(d * .7, 0, 0), rev: .3 }); };
    n.t.gull -= dt; if (n.t.gull < 0) { const near = 1 - mix(sd, 40, 520), real = Z && Z.gulls ? Z.gulls.filter(q => q.st !== 'new' && Math.hypot(q.x - E.x, q.z - E.z) < 90) : []; n.t.gull = near > 0 ? lerp(34, 6, near) * (.5 + Math.random()) : 8; const name = 'gull' + Math.floor(Math.random() * 3); if (real.length) { const q = real[Math.floor(Math.random() * real.length)]; call(name, q.x, q.z, q.y, .10, 22); } else if (near > .02) { const d = 18 + Math.random() * 70 + sd * .5, to = Math.atan2(sea.z - E.z, sea.x - E.x) + rn() * (sd < 60 ? 3 : .9); call(name, E.x + Math.cos(to) * d, E.z + Math.sin(to) * d, E.y, .09, 25); } }
    if (Z && Z.flocks) for (const f of Z.flocks) { if (f.up && !f.was && Math.hypot(f.x - E.x, f.z - E.z) < 60) call('flap', f.x, f.z, E.y, .22, 7); f.was = f.up; }
    n.t.lion -= dt; if (n.t.lion < 0) { n.t.lion = 9 + Math.random() * 20; const q = Z && Z.seals && Z.seals.find(q => q.lion && q.st === 'up'); if (q) call('bark', q.x, q.z, E.y, .16, 14); }
    // birds: busy in South Park, sparse elsewhere
    n.t.bird -= dt; if (n.t.bird < 0) { const dx = Math.max(5 - E.x, 0, E.x - 270), dz = Math.max(-182 - E.z, 0, E.z + 138), pk = Math.hypot(dx, dz), inP = 1 - mix(pk, 0, 45); n.t.bird = lerp(16, 2, inP) * (.4 + Math.random() * 1.2); const a = Math.random() * TAU, d = 7 + Math.random() * 22 + Math.min(pk, 45) * .6, o = place(E.x + Math.cos(a) * d, E.z + Math.sin(a) * d); shot(inP > .3 && Math.random() < .22 ? 'finch' : 'chirp' + Math.floor(Math.random() * 3), { g: .052 * 9 / Math.max(9, d), rate: .9 + Math.random() * .25, pan: o.pan, lp: airF(d, 0, 0), rev: .15 }); }
    // the city further off, and the elevated freeway north of Bryant
    n.city.set(.036, 1, .8); const fd = Math.max(0, E.z + 345), fw = place(E.x, -365), near = 55 / (55 + fd); set(n.fwy.g, .30 * near * near + .012, .5); set(n.fwy.f, lerp(380, 1100, near), .5); if (n.fwP.pan) set(n.fwP.pan, fw.pan * .55, .3);
    if (state !== 'drive') return;
    n.t.siren -= dt; if (n.t.siren < 0) { n.t.siren = 130 + Math.random() * 190; const q = Math.random() < .5 ? [-320, 35] : [1140, -469], o = place(q[0], q[1]); /* from Fire Station 8 on Bluxome or Station 35 on the Embarcadero */ shot('siren', { g: .035 + Math.random() * .03, pan: o.pan * .8, rate: .96 + Math.random() * .08, lp: 1300, rev: .5 }); }
  }

  let turn = 0, cost = 0, seen = 0, lastT = 0, stall = 0;
  Sound.update = (dt, o) => {
    if (!lie) survey();
    if (!A) { build(o && o.state === 'menu' ? 5 : 3); return; } // before the first touch: get the bank ready, make no sound
    build(3); if (!N || muted || (A.state !== 'running' && !force)) return;
    const t0 = performance.now(); now = A.currentTime; if (now === lastT) { if ((stall += dt) < .5) return; } else stall = 0; lastT = now; dt = clamp(dt || .016, .001, .1);
    try {
      if (o.cam) { const c = o.cam.getPosition(), f = o.cam.forward, l = Math.hypot(f.x, f.z) || 1; E.x = c.x; E.y = c.y; E.z = c.z; E.fx = f.x / l; E.fz = f.z / l; E.rx = -E.fz; E.rz = E.fx; if (o.car) { const k = o.car, dx = c.x - k.p[0], dz = c.z - k.p[2]; E.inside = Math.hypot(dx, c.y - k.p[1], dz) < 1.5 ? 1 : 0; E.front = !E.inside && -dx * Math.sin(k.yaw || 0) - dz * Math.cos(k.yaw || 0) > 1.5 ? 1 : 0; } }
      set(N.wf, E.inside ? 1500 : 18000, .08); set(N.wl, E.inside ? .5 : 1, .08); N.noise.set(1, 1, .3); turn++;
      player(dt, o.car, o.input, o.state); traffic(dt, o.P || { x: 0, z: 0, speed: 0 }, turn); street(dt, o.P, o.state); bad = 0;
    } catch (e) { if (++bad === 1) console.warn('Sound: ' + (e.stack || e)); if (bad > 30) { muted = true; N.master.gain.value = 0; } }
    liveMax = Math.max(liveMax, live); const ms = performance.now() - t0; cost += (ms - cost) * .03; seen = Math.max(seen, ms);
  };

  // ============================================================ controls
  const wake = () => { if (!A || force || muted || held) return; if (stall > 1.2 && A.state === 'running') { stall = 0; A.suspend().then(() => A.resume()).catch(() => { }); return; } if (A.state !== 'running') { const p = A.resume(); if (p) p.catch(() => { }); } }; // also clears iOS 'interrupted' on the next touch
  Sound.start = (m, ctx) => { // ctx: an OfflineAudioContext, for tests only
    muted = !!m; if (A) { Sound.mute(muted); return; }
    try { const K = window.AudioContext || window.webkitAudioContext; if (!ctx && !K) return; force = !!ctx; A = ctx || new K(); if (force) build(1e6); graph(); if (!force) { for (const e of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(e, wake, { passive: true }); A.onstatechange = () => { if (A.state !== 'running') stall = 0; if (A.state === 'suspended') wake(); }; /* stopping takes a moment: whoever comes back, or turns the sound on again, before it is done would sit in silence */ } if (muted) { if (!force && A.suspend) A.suspend().catch(() => { }); } else wake(); } catch (e) { console.warn('Sound off: ' + e); A = null; N = null; todo = []; }
  };
  Sound.mute = m => { muted = !!m; if (!N) return; now = A.currentTime; N.master.gain.cancelScheduledValues(now); N.master.gain.setTargetAtTime(muted ? 0 : 1, now, .03); if (force) return; if (muted) setTimeout(() => { if (muted && A) A.suspend().catch(() => { }); }, 250); else wake(); };
  Sound.running = () => !!A && A.state === 'running';
  Sound.pause = p => { held = !!p; if (!A || force) return; if (held) A.suspend().catch(() => { }); else wake(); };
  Sound.play = (name, s, at) => {
    if (!N || muted || (A.state !== 'running' && !force)) return; now = A.currentTime; const r = () => .93 + Math.random() * .14, C = N.car, U = N.ui;
    try { switch (name) {
      case 'hit': { const v = clamp(s === undefined ? 4 : s, .5, 22), n = v < 3.2 ? 'bump' : v < 8 ? 'crunch' : 'crash', g = v < 3.2 ? lerp(.3, .75, mix(v, 1.2, 3.2)) : v < 8 ? lerp(.8, 1.6, mix(v, 3.2, 8)) : lerp(1.7, 2.8, mix(v, 8, 18)); shot(n, { g, rate: r(), pan: rn() * .15, rev: .25, bus: C, keep: 1 }); break; }
      case 'kerb': { const k = s === undefined ? .5 : clamp(s, 0, 1); shot('kerb', { g: .16 + .6 * k, rate: r(), pan: rn() * .2, bus: C, keep: 1 }); break; }
      case 'thump': { const k = s === undefined ? .4 : clamp(s, 0, 1); shot('thump', { g: .06 + .5 * k, rate: r(), pan: rn() * .2, bus: C }); break; }
      case 'horn': for (const k of [1, 2]) shot('horn' + k, { g: HORN, dur: s > 0 ? Math.min(3, s) : .38, rev: .5, pan: k * .4 - .6, bus: C, keep: 1 }); break;
      case 'pickup': shot('door', { g: .5, bus: C, keep: 1 }); shot('c_pickup', { g: .42, at: .95, bus: U, keep: 1 }); break;
      case 'dropoff': shot('door', { g: .5, bus: C, keep: 1 }); shot('c_drop', { g: .42, at: .12, bus: U, keep: 1 }); break;
      case 'late': shot('c_late', { g: .3, bus: U, keep: 1 }); break;
      case 'chime': { if (!at) break; const o = place(at.x, at.z); if (o.d < 45) shot('chime' + (s ? 1 : 0), { g: .11 * 5 / Math.max(5, o.d) * (1 - mix(o.d, 25, 45)), pan: o.pan, lp: airF(o.d, o.back, blocked(at.x, at.z)), rev: .15 }); break; }
      case 'tick': shot('tick', { g: s ? .085 : .06, rate: s ? 1.06 : .84, bus: C }); break; // the relay of the indicators
      case 'tap': shot('c_tap', { g: .3, bus: U, keep: 1 }); break;
      default: shot('c_ok', { g: .28, bus: U, keep: 1 });
    } } catch (e) { console.warn('Sound: ' + e); }
  };
  Sound.stats = () => ({ voices: live, max: liveMax, bank: Object.keys(BANK).length - todo.length + '/' + Object.keys(BANK).length, ms: +cost.toFixed(3), worst: +seen.toFixed(2), state: A ? A.state : 'none', sea: Math.round(sea.d) });
  if (typeof document === 'undefined') for (const name of todo) { const g = BANK[name](); let r; do r = g.next(); while (!r.done); const a = r.value; postMessage({ name, a, sr: a[0].sr }, a.map(c => c.buffer)); } // as a worker
  Sound._nodes = () => N; // tests
  Sound._bank = () => { build(1e6); return raw; }; // tests: the rendered buffers
}
