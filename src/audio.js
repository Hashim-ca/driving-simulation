// Sound, synthesised with Web Audio. A few recordings of real things take the place of their synthesised twins once the drive is under way: see REAL. Nothing waits for them.
//   Sound.start(muted)      call from a tap; the only place an AudioContext is made
//   Sound.update(dt, {car, input, P, state, cam})   every frame, also in the menu (it builds the sound bank there, silently)
//   Sound.play(name, strength)   'kerb', 'thump' (0..1), 'horn', 'confirm', 'tap', 'warn', 'tick' (1 on, 0 off), 'soon' and 'there' (guidance), 'chime' (1 doors open, 0 closed, {x, z})
//                                'land' (0..1, {x, z}: two feet come down), 'hey' (0..1, {x, z, i}: a startled voice; only if Sound.voices is on)
//   Knocks and scrapes need no call: update() reads car.knocks and Sim.cries, and gives the traffic Sim.onHorn, Sim.onAlarm, Sim.onSkid
//   Sound.mute(bool), Sound.pause(bool)
//   Sound.stats()           {voices, max, bank, real, ms, state} for checking
// Inputs from the car: the signals listed at the top of car.js. Optional, used when present: input.horn (held), Animals.debug.
//
// How it is put together
//   bank    short buffers worked out in JS a few milliseconds per frame (loops and one-shots)
//   voices  Loop = one looping buffer or oscillator that starts when audible and stops when silent; shot() = one-off
//   contacts   a dozen strips with a source plugged in, waiting; see knock(), contacts(). Bus of their own, past the compressor; the rest steps back for a moment
//   buses   car / world / ui -> compressor -> limiter -> soft clip. The world is muffled in the driver's-eye camera.
//   world   three groups, because the player's engine comes first: 'bed' (city, freeway, water, people, walk signals, birds, sirens), 'traf' (other vehicles, the train) and 'world' (what carries a message: horns, bells,
//           alarms, somebody's skid). Each has its level in LEVEL and its own way into the echo, so that the echo goes down with it. Bed and traffic step back further while the engine works: see room(). Measured with tests/mix.js
// Sources: walk signal timing (10 ticks a second during Walk, 0.15 s tone each second otherwise) is from the 2007 SF accessible
// signals agreement. Engine, horn and tyres: data/out_real_sound.md.
//
// The player's flat six is built like the real one: source, pipes, air box.
//   source   six loops worked out here (four speeds under load, two with the throttle shut), left channel the left bank, right channel the right one, all running in step at one crank angle so that they
//            can be faded into one another without cancelling. Firing order 1-6-2-4-3-5: the banks take turns, each fires every 240 degrees
//   pipes    one short echo for each bank (pipes()). It does not move with the revs, so the harmonics run through its resonances. The banks reach the ear not quite alike and not quite together:
//            that gives the orders 1.5, 4.5 and 7.5 between those of an even six (3, 6, 9), the growl from 1,500 to 5,000 rpm. Towards the red line the two paths grow alike and the growl gives way
//   air box  hears both banks as one: only 3, 6 and 9 are left, and it opens with load and revs. That is the howl
//   gas      the hiss of the gas and the ticking of the metal, above 2 kHz where a real engine is more noise than note: noise let through a gate that the pulses themselves turn (n.airG); with the fuel cut it streams. It never repeats
//   unrest   nothing stands still: revs, loudness, brightness and road wander by dice (drift()), the asphalt changes with the place (grain())
//   load     sharper pulses, a saturating stage, a filter that opens and at low revs leans on its edge (the growl under half a pedal); some 19 dB between coasting and full gas in town, 14 at the red line; the noise of tyres and wind lies below that, see player()
//   shifts   as hard as car.hard says: light ones only slide over; in hard ones the drive is gone for 70 ms, then comes back with a knock from the pipes. The limiter and the launch control take the spark away in between
// Which bangs, slides and knocks there are is worked out in car.js; here they are only made heard. The walls of the street answer with their own delay, one on each side, measured from the car,
// and throw the sound to and fro between them; together with n.rev that gives 7 dB of direct sound over echo and 1.2 s of dying away in a street 22 m wide, next to nothing by the open water. data/out_real3_sound.md
// Phones play little below 400 Hz, so all has its body between 400 and 2000 Hz; the low orders are there for headphones.
// Horn: two fanfares, 405 and 505 Hz. Tyres: a hum that climbs with the speed, a whisper from .6 g, a quiet singing from two thirds of the slip where they hold best, a howl from each axle that really slides, rubber dragging at parking speed.
// Buses are hybrids (none of them carries poles), sirens come from the two fire stations next to the map, foghorns in fog only, from the piers of the Bay Bridge: see weather().
// Assumed: pipe and air box resonances, turbo and gear pitch, which other vehicles are electric, bell pitches.
const Sound = {}; if (typeof window === 'undefined') self.window = self; window.Sound = Sound; // this file also runs as a worker, which renders the sound bank
{
  const SR = 32000, TAU = 6.283185307, SPEED = 339.7 /* of sound, m/s, at 14 degrees */, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, mix = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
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
  const puff = (a, t, type, f, q, tau, g, att = .001, wrap = false, sr = SR) => { const F = bq(type, f, q, sr), i0 = Math.round(t * sr), n = Math.min(Math.round(tau * 7 * sr), wrap ? a.length : a.length - i0), k = Math.exp(-1 / (tau * sr)), at = Math.max(1, att * sr); let e = g; for (let i = 0; i < n; i++) { const v = F(rn()) * (i < at ? i / at : e); if (i >= at) e *= k; a[(i0 + i) % a.length] += (i < at ? g : 1) * v; } };

  const blast = (a, t, T, g, breath) => { const i0 = Math.round(t * SR), n = Math.min(Math.round(T * 9 * SR), a.length - i0); let l = 0; for (let i = 0; i < n; i++) { const u = i / SR / T, e = Math.exp(-u); l += (rn() - l) * .6; a[i0 + i] += g * ((1 - u) * e * Math.min(1, (i + 1) / 3) + l * breath * 1.5 * Math.exp(-u * .45)); } };
  const piped = (a, c) => { const F = PIPE.map(([f, q, k]) => [bq('bp', f * (c ? 1.07 : 1), q), k]), lp = bq('lp', 6500, .6), hp = bq('hp', 70), D = Math.round(SR * (c ? .0043 : .0059)), T = Math.round(SR * .0131); for (let i = 0; i < a.length; i++) { const x = lp(hp(a[i])); let v = x * .8; for (const [f, k] of F) v += k * f(x); a[i] = v - (i >= D ? .50 * a[i - D] : 0) + (i >= T ? .22 * a[i - T] : 0); /* to and fro in the pipe, and between silencer and engine */ } return peak(fade(a, 1200)); };

  // Contacts are worked out at 24 kHz. T is how long the push lasts: a soft or slow one of 4 ms wakes nothing above some 400 Hz, a hard one of half a millisecond wakes everything.
  // N is how many swings a mode lives: 4 wet wood, 5 plastic, 11 a car door with its felt, 30 a rim in its tyre, 75 a steel post
  const S2 = 24000, L2 = s => len(s, S2), many = (name, n, f) => Object.fromEntries(Array.from({ length: n }, (_, v) => [name + v, () => f(v)])), rate2 = a => (a.sr = S2, a);
  const push = (f, T) => 1 / (1 + Math.pow(1.5 * f * T, 3)), done = (a, n = 480, k = 0) => { peak(fade(a, n), 1); if (k) { const m = .9 / Math.tanh(k); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k) * m; } return [rate2(a)]; }; // k: how far the loud ones are bent, as the ear and every microphone bend them
  const ring = (a, t, f, N, g, T) => { if (f > S2 * .45) return; const i0 = Math.round(t * S2), tau = N / f, n = Math.min(Math.round(tau * 6 * S2), a.length - i0), k = Math.exp(-1 / (tau * S2)), w = TAU * f / S2, c = 2 * k * Math.cos(w), d = k * k, at = Math.max(4, T * .5 * S2), p = r01() * .5, A = g * push(f, T); let y2 = A * Math.sin(p - w) / k, y1 = A * Math.sin(p); for (let i = 0; i < n; i++) { a[i0 + i] += i < at ? y1 * i / at : y1; const y = c * y1 - d * y2; y2 = y1; y1 = y; } };
  const burst = (a, t, f, q, tau, g, T) => { const F = bq('bp', f, q, S2), i0 = Math.round(t * S2), n = Math.min(Math.round(tau * 6 * S2), a.length - i0), k = Math.exp(-1 / (tau * S2)), at = Math.max(3, T * .5 * S2); let e = g * 1.6 * push(f, T); for (let i = 0; i < n; i++) { a[i0 + i] += F(rn()) * (i < at ? e * i / at : e); if (i >= at) e *= k; } };
  const panel = (a, t, lo, hi, n, N, slope, g, T) => { const r = Math.log(hi / lo); for (let k = 0; k < n; k++) { const f = lo * Math.exp(r * (k + r01()) / n); ring(a, t, f, N * (.6 + r01() * .9), g * 2.6 / Math.sqrt(n) * (.3 + r01()) * Math.pow(lo / f, slope), T); } for (let k = 0; k < 5; k++) { const f = lo * Math.exp(r * (k + .5) / 5); burst(a, t, f, 1.1, N * .6 / f, g * .5 * Math.pow(lo / f, slope * .8), T); } };
  const fold = (a, t, n, spread, g) => { for (let k = 0; k < n; k++) { const u = t - Math.log(1 - r01() * .985) * spread, h = g * Math.min(1, .15 * Math.pow(r01() + .004, -.62)) * Math.exp(-(u - t) / spread * .25), f = 340 * Math.pow(16, r01()); if (u > a.length / S2 - .06) continue; ring(a, u, f, 3.5 + r01() * 4.5, h, .0005); ring(a, u, f * (1.35 + r01() * .5), 3.5 + r01() * 3.5, h * .6, .0005); burst(a, u, f * 1.6, 1.2, .0022 + r01() * .004, h * .9, .0003); } };

  // one drop on the car, added to a loop that runs round. c: 0 on the roof, 1 on the glass
  const dice = s => (s = s * 30269311 % 2147483647, () => { s = s * 16807 % 2147483647; return s / 2147483647; });
  const tap = (a, i0, sr, r, c, g) => { const n = a.length, f0 = c ? 1100 * Math.pow(3, r()) : 300 * Math.pow(3.4, r()), T = c ? .0022 + .0020 * r() : .0060 + .0060 * r(); for (const [f, k, t] of [[f0, 1, T], [f0 * 1.63, .55, T * .7], [f0 * 2.7, c ? .30 : .16, T * .4]]) { if (f > sr * .45) continue; const w = TAU * f / sr, m = Math.min(n, Math.round(t * 7 * sr)), p = r() * .6; for (let i = 0; i < m; i++) a[(i0 + i) % n] += g * k * Math.sin(w * i + p) * Math.min(1, i / (c ? 4 : 9)) * Math.exp(-i / sr / t); } };

  // name, revs, turns of the cam in the loop, thrust or drag, fall and rise of a pulse (ms), how unlike the cylinders are, how unlike one firing is to the next, breath, right bank late by (ms), sample rate
  const SIX = [['on0', 850, 37, 1, 1.5, .24, .20, .15, .55, 1.0, 24000], ['on1', 2000, 47, 1, 1.0, .15, .14, .07, .30, .75, 24000], ['on2', 4200, 83, 1, .62, .10, .10, .055, .25, .40, SR], ['on3', 6900, 89, 1, .42, .070, .07, .045, .22, .13, SR], ['off0', 1700, 31, 0, 1.9, .6, .20, .17, 1.5, .85, 24000], ['off1', 4600, 53, 0, .95, .30, .14, .09, .6, .42, SR]], cyc = (rpm, sr) => Math.round(sr * 120 / rpm);
  const BANK = {
    // The flat six at one engine speed: the puffs of gas as they leave the valves. Firing order 1-6-2-4-3-5, so the banks take turns and each fires every 240 degrees. Left channel: mostly
    // the left bank, right channel: mostly the right one. The same crank angle sits at the start of every loop.
    ...Object.fromEntries(SIX.map(([n, rpm, turns, on, fall, rise, uneven, rough, breath, late, sr]) => [n, function* () {
      const P = cyc(rpm, sr), L = P * turns, a = [new Float32Array(L), new Float32Array(L)], G = [.6, -.5, -.2, .9, -1, .3], D = [0, .7, -.3, .5, .9, -.6], N = Math.ceil(sr * fall * .009), E = new Float32Array(N), kr = sr * rise / 1000, kf = sr * fall / 1000; let hp = 0;
      for (let i = 0; i < N; i++) E[i] = (1 - Math.exp(-i / kr)) * Math.exp(-i / kf) - .16 * (i / kf / 3) * Math.exp(1 - i / kf / 3); // a sharp front, a long back, then a little suction
      for (let k = 0; k < turns * 6; k++) { const m = k % 6, b = m & 1, weak = !on && r01() < .08 ? .6 : 1, g = (1 + G[m] * uneven) * (1 + rn() * rough * 1.6) * weak, at = (k * P / 6 + (D[m] * .16 + (b ? late : 0) + rn() * rough * .9) * sr / 1000 + L) % L, i0 = Math.floor(at), fr = at - i0, X = a[b], Y = a[1 - b]; let nz = 0;
        for (let i = 1; i < N; i++) { nz += (rn() - nz) * .7; const e = E[i] + (E[i - 1] - E[i]) * fr, v = g * (e + nz * breath * Math.max(0, e)), j = (i0 + i) % L; X[j] += v; Y[j] += v * .42; } /* the tailpipes are a step apart and the ear stands some way behind: each hears both */ 
        // what one hears of the metal: an injector shuts, a valve comes down on its seat. Always there, drowned as soon as there is gas to hear
        const u = at / sr, c = rpm < 1800 ? .13 : .05; puff(X, u + .0021 + r01() * .0003, 'bp', 5200 + 1700 * D[m], 2.2, .0006, c * (.6 + r01() * .8), .0001, true, sr); puff(X, (u + .0074 * 850 / rpm + r01() * .0006), 'bp', 3300 + 600 * G[m], 2.6, .0009, c * (.3 + r01() * .5), .0002, true, sr);
        if (k % 60 === 59) yield; }
      for (const X of a) { let m = 0; for (const v of X) m += v; m /= L; for (let i = 0; i < L; i++) X[i] -= m; } rms2(a, .2); a[0].sr = sr; return a; }])),
    // The motor in the gearbox spins the engine up: a rising whirr with its gears in it, and the first breaths that do not burn yet, three a turn. Cold it takes a third of a second, warm half of that
    ...Object.fromEntries([['crank0', .30], ['crank1', .16]].map(([n, T]) => [n, function* () { const a = len(T + .05), N = a.length; let p = 0, q = 0; const F = bq('bp', 1500, 1.4), H = bq('bp', 620, 1.2); for (let i = 0; i < N; i++) { const t = i / SR, u = 1 - Math.exp(-t / T * 3), e = Math.min(1, t / .012, (T + .05 - t) / .05), r = 1000 * u / 60; p += TAU * r * 16 / SR; q += r * 3 / SR; const c = Math.pow(Math.max(0, Math.sin(TAU * q)), 3), n = rn();
      a[i] = e * (.30 * Math.sin(p) + .22 * Math.sin(p * 2.01) + .12 * Math.sin(p * 4.03) + .10 * Math.sin(p * 6.1) + F(n) * (.10 + .30 * c) + H(n) * .9 * c); } yield; return [peak(a, .8)]; }])),
    // The first charges burn, into pipes full of air: two that come uneven, then the bark that all six give together. Left and right bank not quite alike
    *fire() { const ch = [0, 1].map(c => { const a = len(.62), k = c ? 1.07 : 1; ding(a, .001, 142 * k, .016, .5, 118); ding(a, .001, 420 * k, .012, .45, 380); puff(a, .001, 'bp', 900, .8, .010, .5); ding(a, .034, 128, .022, .8, 100); ding(a, .034, 330 * k, .018, .7, 290); puff(a, .034, 'bp', 1300, .7, .012, .8);
      for (const [t, g] of [[.062, 1], [.083, .82], [.106, .9], [.127, .62], [.149, .55], [.171, .42], [.193, .34], [.216, .25], [.241, .20]]) { ding(a, t, 98 * k, .026, .8 * g, 82); ding(a, t, 236 * k, .020, g, 205); ding(a, t, 480 * k, .014, .9 * g, 445); ding(a, t, 925 * k, .008, .55 * g, 880); puff(a, t, 'bp', 760, .7, .014, .9 * g, .0008); puff(a, t, 'bp', 2100, .8, .006, .5 * g, .0005); } return a; }); yield; let m = 0; for (const a of ch) { fade(a, 1500); for (const v of a) m = Math.max(m, Math.abs(v)); } for (const a of ch) for (let i = 0; i < a.length; i++) a[i] *= .9 / m; return ch; },
    // Fuel that lights late, in the pipe. Every bang is one charge: a blast of a millisecond or two and the hiss behind it, sent through the same pipes as the engine's own puffs (blast()), so that it belongs to them.
    // pop: a dull one; crack: a sharp one, with one or two smaller on its heels
    ...many('pop', 3, function* (v) { const a = len(.26); blast(a, .002, .0021 + .0004 * v, 1, .5); if (v) blast(a, .031 + .017 * v, .0017, .30, .5); yield; return [piped(a, v & 1)]; }),
    ...many('crack', 3, function* (v) { const a = len(.32); blast(a, .002, .0009 + .0002 * v, 1, 1); blast(a, .014 + .011 * v, .0013, .42, .8); if (v !== 1) blast(a, .058 + .02 * v, .0018, .22, .6); yield; return [piped(a, v & 1)]; }),
    // the boost let go when the throttle shuts: a short sigh that sinks and flutters a little
    *sigh() { const a = len(.55); let l = 0, b = 0; for (let i = 0; i < a.length; i++) { const t = i / SR, f = 1300 + 3300 * Math.exp(-t / .12), w = TAU * f / SR, e = Math.min(1, t / .008) * Math.exp(-t / .13) * (1 - .35 * Math.exp(-t / .2) * (.5 + .5 * Math.sin(TAU * 31 * t))) * Math.min(1, (.55 - t) / .05); l += w * b; b += w * (rn() - l - b * .9); a[i] = b * e; } yield; return [peak(a, .8)]; },
    // a run of small ones: they come with the strokes of the engine, but not at each of them, and no two alike
    ...many('gurgle', 3, function* (v) { const a = len(.56), beat = .0068 + .0012 * v; let t = .003; while (t < .42) { blast(a, t + r01() * .0012, .0011 + r01() * .0014, Math.min(1, .16 * Math.exp(1.0 * (rn() + rn() + rn()))) * (1 - t * 1.6), .7); t += beat * (1 + Math.floor(Math.pow(r01(), 1.7) * 9)); } yield; return [piped(a, v & 1)]; }),
    // four separate channels of pink-ish noise from one source, two of the road and two of the air: tyres, wind, freeway and every passing car take their hiss from here
    *noise() { const ch = []; for (let c = 0; c < 4; c++) { const a = len(5.9); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < a.length; i++) { const w = rn(); b0 = .99765 * b0 + w * .0990460; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; a[i] = b0 + b1 + b2 + w * .1848; }
      // asphalt is not even: a tyre strikes one stone after the other. Many small knocks and a few strong ones, on the channels the wheels listen to
      if (c < 2) for (let k = 0; k < 7400; k++) { const i0 = Math.floor(r01() * (a.length - 90)), g = 1.5 * Math.min(4, .5 * Math.pow(r01() + .004, -.5)) * (r01() < .5 ? -1 : 1), w = TAU * (700 + r01() * 1700) / SR; for (let i = 0; i < 80; i++) a[i0 + i] += g * Math.sin(w * i) * Math.exp(-i / 17); }
      ch.push(rms(seam(a, 6400), .2)); yield; } return ch; },
    // four-cylinder petrol engine at 1500 rpm (50 firings a second)
    *ice() { const N = 96, P = SR / 50, a = new Float32Array(N * P), cyl = [1, .84, .95, .88]; for (let k = 0; k < N; k++) { const t = (k + rn() * .012 + 1) / 50 % (N / 50), g = cyl[k % 4] * (1 + rn() * .08); ding(a, t, 88, .010, g, 88, true); ding(a, t, 176, .008, g * .7, 170, true); ding(a, t, 345, .006, g * .42, 330, true); ding(a, t, 640, .004, g * .2, 600, true); puff(a, t, 'bp', 900, .7, .005, g * .5, .001, true); puff(a, t + .004, 'bp', 3300, 1.2, .0016, .3, .0005, true); if (k % 24 === 23) yield; } return [rms(a, .2)]; },
    // six-cylinder truck diesel at 1000 rpm: lower, with combustion knock
    *diesel() { const N = 100, a = new Float32Array(N * SR / 50); for (let k = 0; k < N; k++) { const t = (k + rn() * .02 + 1) / 50 % (N / 50), g = 1 + (k % 6 === 0 ? .25 : 0) + rn() * .12, kn = .35 + r01() * .5; ding(a, t, 62, .014, g, 58, true); ding(a, t, 124, .010, g * .8, 118, true); ding(a, t, 255, .007, g * .5, 240, true); ding(a, t + .002, 1150, .0022, kn * .55, 1150, true); ding(a, t + .002, 1870, .0017, kn * .42, 1870, true); ding(a, t + .0024, 2700, .0012, kn * .25, 2700, true); puff(a, t, 'bp', 520, .6, .008, g * .5, .001, true); if (k % 20 === 19) yield; } const f = bq('bp', 1500, .4); for (let i = 0; i < a.length; i++) a[i] += f(rn()) * .22; return [rms(a, .2)]; },
    // traction hum for robotaxis and trains; 100 Hz base so the rate sets the pitch
    *ev() { const a = len(2), O = [[1, .28], [2, .5], [3, .5], [6, .5], [6.5, .16], [9, .14], [12, .2], [18, .07]]; for (let i = 0; i < a.length; i++) { const t = i / SR; let v = 0; for (const [o, g] of O) v += Math.sin(TAU * 100 * o * t + o) * g * (1 + .22 * Math.sin(TAU * (o % 4 + 1) * .5 * t)); a[i] = v; if (!(i & 4095)) yield; } return [rms(a, .2)]; },
    // a hybrid city bus: the diesel turns steadily somewhere behind, the fan on the roof blows over it, the drive motors sing above. Hardly anything of it depends on the speed
    *bus() { const a = len(3.4), W = bq('bp', 640, .45), V = bq('bp', 2600, .6), O = [[412, .30], [823, .20], [1236, .11], [2060, .05]]; let z = 0; for (let k = 0; k < 187; k++) { const t = k / 55 + rn() * .0010 + .001, g = (k % 6 ? 1 : 1.2) + rn() * .16; ding(a, t, 58, .015, g * .55, 56, true); ding(a, t, 118, .010, g * .5, 112, true); ding(a, t, 250, .006, g * .30, 240, true); puff(a, t, 'bp', 1500, .8, .0022, g * .22, .0004, true); } yield;
      for (let i = 0; i < a.length; i++) { const t = i / SR, n = rn(); z += (rn() - z) * .0006; let v = (W(n) * 1.5 + V(n) * .5) * (1 + z * 9); for (const [f, g] of O) v += Math.sin(TAU * f * t + z * 30) * g * .55 * (1 + z * 14); a[i] += v; if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // steel wheels on rail at about 10 m/s
    *rail() { const a = len(4.2), A = bq('bp', 95, .8), B = bq('bp', 420, .7), C = bq('bp', 1500, 1.1), D = bq('bp', 780, 9); let m = 0; for (let i = 0; i < a.length; i++) { const n = rn(), t = i / SR; m += (rn() - m) * .0009; const w = 1 + .25 * Math.sin(TAU * 4.75 * t) + .18 * Math.sin(TAU * 5.25 * t + 1) + m * 9; a[i] = (A(n) * 2.4 + B(n) * 1.1 + C(n) * .42 + D(n) * .7) * w; if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // flange squeal on curves: a few pure tones that catch and let go
    *flange() { const a = len(4.6), T = [[1385, .5], [2470, .7], [3820, 1], [5130, .35]].map(([f, g]) => ({ f, g, p: 0, e: 0, on: 0, n: 0, w: 0, r: 0 })), N = bq('bp', 3600, .7), M = bq('bp', 1500, .8); let z = 0; for (let i = 0; i < a.length; i++) { const x = rn(); z += (rn() - z) * .0012; let v = N(x) * (.34 + z * 6) + M(x) * .12; for (const s of T) { if (s.n-- <= 0) { s.n = SR * (.05 + r01() * r01() * .7); s.on = r01() < .6 ? .25 + r01() * .75 : .03; } s.e += (s.on - s.e) * (s.on > s.e ? .0016 : .0005); s.w += (rn() - s.w) * .002; s.r += (x - s.r) * .02; s.p += TAU * s.f * (1 + s.w * .10 + s.r * .05 + s.e * .006) / SR; v += (Math.sin(s.p) + .3 * Math.sin(2 * s.p) + .12 * Math.sin(3 * s.p)) * s.e * s.g * (.8 + s.r * 2.5) * .8; } a[i] = v; if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // a tyre that slides: rubber catching and letting go some hundred times a second. Low and full, its pitch never still, half of it breath
    *squeal() { const a = len(3.6), N = bq('bp', 1150, .7), B = bq('bp', 560, 1.2), L = bq('lp', 3400), H = [1, .52, .30, .17, .09, .05, .03, .02], V = [812, 893].map(f => ({ f, p: 0, s: 0, q: 0, e: .5, c: .5 })); for (let i = 0; i < a.length; i++) { const n = rn(); let v = N(n) * .85 + B(n) * .7; for (const s of V) { s.s += (rn() - s.s) * .0006; s.q += (rn() - s.q) * .03; if (!(i % 1900)) s.c = .35 + r01() * .65; s.e += (s.c - s.e) * .0016; s.p += TAU * s.f * (1 + s.s * 1.9 + s.q * .22) / SR; let h = 0; for (let k = 0; k < 8; k++) h += Math.sin(s.p * (k + 1) + k * .7) * H[k]; v += h * s.e * .62; } a[i] = L(v); if (!(i & 4095)) yield; } return [rms(seam(a, 6400), .2)]; },
    // rubber dragged round on the spot, wheels turned far: a dry groan in small jerks
    *rub() { const a = len(2.6); let t = 0; while (t < 2.55) { const f = 240 + r01() * 190, g = .35 + r01() * .65; ding(a, t, f, .007, g, f * .9, true); ding(a, t, f * 2.3, .004, g * .4, f * 2.3, true); puff(a, t, 'bp', 900 + r01() * 700, 1, .006, g * .8, .002, true); t += .011 + Math.pow(r01(), 2) * .05; } yield; const N = bq('bp', 760, .8); for (let i = 0; i < a.length; i++) a[i] += N(rn()) * .25; return [rms(seam(a, 4800), .2)]; },
    // unit pavers under the wheels at 10 m/s, a joint every 20 cm
    *setts() { const a = len(2.6); for (let k = 0; k < 130; k++) { const t = k / 50 + rn() * .0022 + .003, g = .3 + r01() * .7, f = 1 + rn() * .22; ding(a, t, 165 * f, .005, g, 140 * f, true); ding(a, t, 420 * f, .003, g * .5, 400 * f, true); puff(a, t, 'bp', 900 * f, .8, .004, g * .8, .0008, true); if (k % 50 === 49) yield; } return [rms(a, .2)]; },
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
      const SR = 16000, a = len(8.4, SR), VW = [[640, 1190], [430, 1900], [310, 2200], [560, 900], [340, 780], [500, 1500]];
      for (let k = 0; k < 6; k++) { const f0 = [112, 128, 196, 215, 104, 178][k]; let p = 0, e = 0, sib = 0, S3 = bq('bp', 3400 + k * 150, 1.6, SR), was = 0, te = 0, n = 0, A = VW[k], B = A, f1 = A[0], f2 = A[1], y1 = 0, y2 = 0, z1 = 0, z2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0, g = f0, tg = f0, L = 0, phrase = 1 + k * 2;
        for (let i = 0; i < a.length; i++) {
          if (n-- <= 0) { if (phrase-- <= 0) { n = SR * (.3 + r01() * 1.1); te = 0; phrase = 4 + r01() * 9; } else { n = SR * (.11 + r01() * .15); te = .5 + r01() * .5; if (r01() < .4) sib = SR * (.04 + r01() * .05); B = VW[Math.floor(r01() * 6)]; tg = f0 * (.86 + r01() * .34 - (phrase < 2 ? .1 : 0)); } }
          if (!(i & 31)) { f1 += (B[0] - f1) * .05; f2 += (B[1] - f2) * .05; g += (tg - g) * .04; const r1 = Math.exp(-Math.PI * 90 / SR), r2 = Math.exp(-Math.PI * 140 / SR); c1 = 2 * r1 * Math.cos(TAU * f1 / SR); d1 = r1 * r1; c2 = 2 * r2 * Math.cos(TAU * f2 / SR); d2 = r2 * r2; }
          const left = n / SR; e += ((left < .045 ? te * .08 : te) - e) * .0038; p += g / SR; if (p > 1) p -= 1; const flow = p < .6 ? p * p * (.6 - p) * 11 : 0, x = ((flow - was) * 3.4 + rn() * .02) * e; was = flow; L += (x - L) * .8; const u = L + c1 * y1 - d1 * y2; y2 = y1; y1 = u; const w = L + c2 * z1 - d2 * z2; z2 = z1; z1 = w; a[i] += u * .05 + w * .046 + S3(sib-- > 0 ? rn() * .13 : 0); if (!(i & 4095)) yield;
        } }
      const F = bq('lp', 4300, .5, SR), G = bq('hp', 160, .707, SR); for (let i = 0; i < a.length; i++) a[i] = G(F(a[i])); a.sr = SR; const o = rms(seam(a, 3200), .2); o.sr = SR; return [o];
    },
    // the city a few blocks away: every engine and tyre between here and the hills as one. It falls by 6 dB an octave, by 8 above 1 kHz, as town noise does. What swells and sinks in it is made while it plays: street()
    *city() { const sr = 16000, ch = []; for (let c = 0; c < 2; c++) { const a = len(9.3 + .15, sr), H = bq('hp', 55, .6, sr), B = bq('bp', 210, .5, sr); let s = 0, l = 0, m = 0; for (let i = 0; i < a.length; i++) { const n = rn(); s += (rn() - s) * .0004; l += (n - l) * .10; m += (l - m) * .62; a[i] = (H(m) * 1.3 + B(n) * .16) * (1 + clamp(s * 9, -.4, .5)); if (!(i & 4095)) yield; } ch.push(rms(seam(a, 2400), .2)); } ch[0].sr = sr; return ch; },
    // small waves against pilings and rock: slaps, wash, and bubbles
    *lap() { const SR = 16000, a = len(11, SR), S = bq('bp', 420, .5, SR), H = bq('bp', 2100, .6, SR); for (let i = 0; i < a.length; i++) { const t = i / SR, n = rn(), w = .5 + .5 * Math.sin(TAU * t / 3.67 + Math.sin(TAU * t / 11) * 1.3); a[i] = S(n) * (.10 + .22 * w * w) + H(n) * .05 * w * w; if (!(i & 4095)) yield; } for (let k = 0; k < 17; k++) { const t = (k + r01() * .7) * .62 % 10.4, g = .35 + r01() * .65; puff(a, t, 'bp', 360 + r01() * 380, .9, .07 + r01() * .09, g, .018, true, SR); puff(a, t + .02, 'bp', 1500 + r01() * 1500, .7, .05, g * .3, .02, true, SR); for (let b = 0; b < 7; b++) { const f = 380 + r01() * 900; ding(a, (t + .03 + r01() * .45) % 10.5, f, .012 + r01() * .02, .16 * g * r01(), f * 1.5, true, SR); } if (k % 6 === 5) yield; } const o = rms(seam(a, 4800), .2); o.sr = SR; return [o]; },
    *rain() { const sr = 16000, a = len(6.5, sr), H = bq('hp', 550, .6, sr), L = bq('lp', 5600, .5, sr); for (let i = 0; i < a.length; i++) { a[i] = L(H(rn())) * .6; if (!(i & 4095)) yield; } for (let k = 0; k < 140; k++) puff(a, r01() * 6.2, 'bp', 1400 + r01() * 3200, 1.2, .003 + r01() * .004, .18 + r01() * .35, .0004, true, sr); const o = rms(seam(a, 3200), .2); o.sr = sr; return [o]; },
    *splash() { const a = len(.48); puff(a, 0, 'bp', 1200, .6, .065, 1, .004); puff(a, .015, 'bp', 2800, .7, .09, .65, .008); ding(a, 0, 190, .025, .4, 120); yield; return [peak(fade(a, 1200), .85)]; },

    // ---------- one-shots
    // a wheel drops or strikes: the tyre slaps, the air in it answers (215 Hz), the strut and the shell take the rest
    ...many('thump', 3, function* (v) { const a = len(.30), f = [1, .93, 1.08][v]; ding(a, 0, 76 * f, .034, 1, 58); ding(a, 0, 158 * f, .020, .6, 136); ding(a, .001, 215 * f, .016, .42); ding(a, .002, 318 * f, .010, .34, 290); ding(a, .003, 520 * f, .006, .20); puff(a, 0, 'bp', 430 * f, .8, .011, .75); puff(a, .001, 'bp', 1150 * f, .7, .006, .34); for (let k = 0; k < 2; k++) puff(a, .018 + r01() * .05, 'bp', 900 + r01() * 900, 1.2, .005, .10 * r01()); yield; return [peak(fade(a))]; }),
    *kerb() { const a = len(.45); ding(a, 0, 96, .05, 1, 66); ding(a, 0, 205, .03, .75, 180); ding(a, .002, 455, .014, .45, 430); ding(a, .002, 820, .009, .2); puff(a, 0, 'bp', 700, .7, .016, 1.2); puff(a, .012, 'bp', 2100, .8, .010, .35); ding(a, .05, 88, .04, .3, 70); yield; return [peak(fade(a))]; },
    ...many('joint', 3, function* (v) { const a = len(.10), f = [1, .9, 1.12][v]; ding(a, 0, 148 * f, .009, .8, 128); ding(a, 0, 222 * f, .010, .3); puff(a, 0, 'bp', 640 * f, .8, .007, .8); puff(a, .0015 + .001 * v, 'bp', 1600 * f, .8, .004, .3); yield; return [peak(fade(a))]; }),
    // a tyre over a rail or an iron cover: short, hard, a little ring
    ...many('clink', 3, function* (v) { const a = len(.16), f = [1, 1.09, .92][v]; ding(a, 0, 165 * f, .010, .8, 140); for (const [q, t, g] of [[640, .010, .55], [1130, .013, .42], [1720, .010, .26], [2790, .006, .16]]) ding(a, r01() * .0006, q * f * (1 + rn() * .04), t, g * (.6 + r01() * .8)); puff(a, 0, 'bp', 1300 * f, .8, .004, .9, .0004); puff(a, .003 + r01() * .004, 'bp', 2600, 1, .003, .25); yield; return [peak(fade(a))]; }),
    // ---------- contacts (24 kHz). How they are built and from which figures: data/out_feel_bang.md
    // a bumper against something at walking pace: a big soft shell of plastic over foam. Hollow, low, over in a tenth of a second; then a clip or two
    ...many('knock', 4, function* (v) { const a = L2(.30), s = [1, .92, 1.07, .97][v]; for (const [f, g] of [[112, .22], [183, .4], [262, .7], [356, 1], [470, 1.1], [632, 1], [850, .8], [1150, .55], [1560, .35]]) ring(a, 0, f * s * (1 + rn() * .07), 2.8 + r01() * 1.6, g * (.75 + r01() * .5), .0007); burst(a, 0, 290 * s, 2.4, .016, .5, .002); burst(a, .0005, 940 * s, .8, .005, .6, .0006); for (let k = 0; k < 2 + v % 2; k++) ring(a, .016 + r01() * .075, 1250 + r01() * 1300, 9, .14 * (.5 + r01()), .0004); yield; return done(a, 480, 2.8); }),
    // the car around it: the shell of the body, and the air in the cabin at its measured resonances (72.6 to 196 Hz, with their measured damping). Bent hard, so that a small speaker has overtones to play
    ...many('body', 2, function* (v) { const a = L2(.5); ring(a, 0, 37, 1.6, .8, .010); ring(a, 0, 64 - v * 4, 2.6, 1, .008); for (const [f, n, g] of [[72.6, 3.6, .8], [136.4, 5.7, .5], [141.8, 9.4, .5], [159.5, 8, .42], [176.9, 8.4, .4], [188.7, 11.4, .32], [196.1, 11.4, .28]]) ring(a, 0, f * (1 - v * .03), n, g * (.7 + r01() * .6), .004); done(a); const O = bq('hp', 58, .7, S2); for (let i = 0; i < a.length; i++) { const x = O(a[i]); a[i] = Math.tanh(x * 3.6 + .4) - .38; } yield; return done(a); }),
    // a door or a wing: thin steel with felt behind it. Many modes, none of them alone, high ones gone first; the middle of the panel snaps in and out again
    ...many('sheet', 4, function* (v) { const a = L2(.46), s = [1, 1.09, .9, .96][v]; panel(a, 0, 180 * s, 6400, 56, 12, .08, 1.7, .0004); yield; ding(a, .001, 172 * s, .026, .7, 122 * s, false, S2); ding(a, .034 + r01() * .02, 128 * s, .035, .42, 158 * s, false, S2); panel(a, .007 + r01() * .006, 420, 4800, 18, 9, .1, .8, .0004); burst(a, 0, 1500, .5, .005, .8, .0005); for (let k = 0; k < 4; k++) burst(a, .03 + r01() * .16, 900 + r01() * 1900, 3, .004, .16 * r01(), .0005); yield; return done(a, 480, 2.4); }),
    // things that fold: a run of small snaps within the tenth of a second that a collision lasts, few strong and many weak ones (a power law), then the last ones, one at a time
    // Things that fold. A box of sheet steel gives way in steps: it holds, buckles, holds again, each step a hand's breadth deep, no two alike, the hardest in the middle. Laid out over a tenth of a second;
    // knock() plays it slower and so lower the longer the car takes to stop. Each step: a dull blow, and a handful of small snaps where paint and spot welds give; then the last ones, one at a time
    ...many('crush', 4, function* (v) { const a = L2(.55), n = 5 + v % 3; let t = .002; for (let k = 0; k < n; k++) { const h = (.38 + .62 * Math.sin(Math.PI * .85 * (k + .5) / n)) * (.5 + r01() * .7), f = 150 + r01() * 210; ring(a, t, f, 1.9 + r01(), h * 1.1, .0022); ring(a, t, f * (1.9 + r01() * .7), 2.2 + r01() * 1.5, h * .75, .0012); burst(a, t, 620 + r01() * 700, .8, .006 + r01() * .006, h * 1.0, .0009); fold(a, t, 9, .006, h * .8); t += .10 / n * (.45 + r01() * 1.1); } yield; fold(a, .11, 8, .09, .22); for (let k = 0; k < 2; k++) { const u = .16 + r01() * .22; ring(a, u, 260 + r01() * 240, 2.5, .10 * (.4 + r01()), .0016); } yield; return done(a, 700, 1.8); }),
    // the big one: more push than detail. The whole front goes at once
    // the big one: the whole front goes at once, a roar of torn steel for as long as it is pushed together, and nothing after it
    ...many('wreck', 2, function* (v) { const a = L2(.62), B = [[230, .7, 1.1], [610, .6, 1], [1500, .5, .8], [3600, .5, .26]].map(([f, q, g]) => [bq('bp', f * (1 - .07 * v), q, S2), g]); let z = 0, w = 0; for (let i = 0; i < a.length; i++) { const t = i / S2, n = rn(); if (!(i % 190)) w = .35 + r01() * r01() * 1.5; z += (w - z) * .03; const e = Math.min(1, t / .0025) * (t < .085 ? 1 : Math.exp(-(t - .085) / .042)) * z; let x = 0; for (const [F, g] of B) x += F(n) * g; a[i] = x * e; } yield; ring(a, 0, 96 - v * 7, 2, .5, .004); ring(a, 0, 171, 2.4, .5, .003); panel(a, 0, 260, 5200, 26, 5, .2, .8, .0006); yield; return done(a, 700, 1.5); }),
    // the push itself: a ton and a half stopped in a tenth of a second. Felt more than heard, bent a little so that something of it reaches a small speaker
    ...many('thud', 2, function* (v) { const a = L2(.55), s = v ? .92 : 1; for (const [f, n, g] of [[58, 1.5, .5], [92, 1.8, 1], [126, 2, .95], [163, 2.1, .7], [214, 2.2, .35]]) ring(a, 0, f * s, n, g, .010); ring(a, .055 + .02 * v, 88 * s, 1.4, .35, .008); yield; const low = bq('hp', 48, .8, S2); for (let i = 0; i < a.length; i++) a[i] = low(Math.tanh(a[i] * 1.6 + .22) - .218); /* below that no small speaker follows, it would only press the rest down */ return done(a, 900); }),
    // a bumper cover, a grille, a lamp housing: hard plastic splits, bright and dry, some of it a moment later
    ...many('split', 3, function* (v) { const a = L2(.22); for (let k = 0; k < 16; k++) { const u = k < 3 ? .0005 + k * .0016 * r01() : -Math.log(1 - r01() * .98) * .022, g = (k < 3 ? .9 : .5 * Math.pow(r01() + .03, 1.4)) * Math.exp(-u / .05); burst(a, u, 1700 + r01() * 3600, 1, .0014 + r01() * .0018, g, .00025); ring(a, u, 900 + r01() * 1500, 2.6 + r01() * 2, g * .55, .0004); } yield; return done(a, 400, 1.4); }),
    // side windows chattering in their rubber
    ...many('glass', 3, function* (v) { const a = L2(.42), F = []; for (let k = 0; k < 9; k++) F.push([430 * Math.pow(1.33, k) * (1 + rn() * .09), Math.pow(.95, k)]); let t = .002, g = 1; for (let k = 0; k < 9 && t < .33; k++) { for (const [f, w] of F) if (r01() < .7) ring(a, t, f, 15, w * g * (.4 + r01() * .6), .0005); burst(a, t, 3600, .9, .0025, .5 * g, .0003); t += .013 + r01() * .026; g *= .70 + r01() * .12; } yield; return done(a, 480, 1.6); }),
    // a shop window, a hundred kilos of it: it gives, booms, and buzzes in its frame
    ...many('pane', 2, function* (v) { const a = L2(.9); panel(a, 0, 128, 2400, 40, 9, .05, 1.4, .0011); ding(a, 0, 118 - v * 11, .050, .4, 108 - v * 11, false, S2); yield; let t = .03; while (t < .42) { const g = .34 * Math.exp(-t / .13) * (.4 + r01()); ring(a, t, 860 + r01() * 240, 7, g, .0005); ring(a, t, 2150 + r01() * 500, 9, g * .6, .0004); t += .011 + r01() * .012; } yield; return done(a, 480, 2); }),
    // a lamp post: a steel tube 20 cm wide with a 5 mm wall. It rings as an oval, a clover, and so on (335, 950, 1820, 2940 Hz), each twice, a hair apart, and swings below that
    ...many('post', 2, function* (v) { const a = L2(.70), s = v ? .91 : 1; for (const [f, g, n] of [[335, .9, 20], [905, .6, 24], [1690, .4, 28], [2790, .22, 30]]) for (const k of [1, 1.007]) ring(a, 0, f * s * k * (1 + rn() * .006), n, g * (k > 1 ? .55 : 1), .0007); for (const [f, g] of [[71, .9], [122, 1], [186, .8], [268, .6]]) ring(a, 0, f * s, 11, g, .002); burst(a, 0, 1700, .6, .004, .9, .0004); yield; return done(a); }),
    // a street tree: wet wood and bark, which give no note back; the leaves answer
    ...many('trunk', 2, function* (v) { const a = L2(.5), s = v ? 1.12 : 1; for (const [f, g] of [[96, .3], [152, .5], [233, .8], [347, 1], [521, .9], [764, .7], [1090, .4]]) ring(a, 0, f * s, 3.8, g, .0008); burst(a, 0, 620, .7, .009, .8, .001); for (let k = 0; k < 12; k++) burst(a, r01() * .05, 1400 + r01() * 1600, 1.5, .002, .22 * r01(), .0004); yield; const F = bq('bp', 4700, .6, S2); for (let i = 0; i < a.length; i++) { const t = i / S2; a[i] += F(rn()) * .13 * Math.min(1, Math.max(0, t - .02) / .06) * Math.exp(-t / .13) * (.6 + .4 * Math.sin(t * 61 + v)); } return done(a, 480, 1.6); }),
    // what comes down out of the crown afterwards: twigs, dry leaves, for a second and more
    ...many('twigs', 2, function* (v) { const a = L2(1.12), F = bq('bp', 4300, .6, S2); let z = 0; for (let k = 0; k < 90; k++) { const u = .01 + 1.0 * Math.pow(r01(), 1.5); burst(a, u, 1500 + r01() * 3600, 1.6, .0016 + r01() * .003, .75 * Math.pow(r01(), 3) * (1 - u * .6), .0004); if (k === 44) yield; } for (let i = 0; i < a.length; i++) { const t = i / S2; if (!(i % 300)) z += (r01() - z) * .5; a[i] += F(rn()) * .16 * z * Math.min(1, t / .06) * Math.exp(-t / .45); } yield; return done(a, 1200); }),
    // railings and fences: thin tubes and bars that strike each other until they are still
    ...many('rails', 2, function* (v) { const a = L2(.95), F = [410, 590, 880, 1270, 1730, 2480, 3350].map(f => f * (v ? .93 : 1) * (1 + rn() * .04)); let t = 0, g = 1; for (let k = 0; k < 9 && t < .6; k++) { for (const f of F) if (!k || r01() < .5) ring(a, t, f * (1 + rn() * .004), 34 * Math.sqrt(f / 410), g * (.3 + r01() * .7), .0004); burst(a, t, 2100, .7, .003, g * .6, .0003); t += .03 + r01() * .07; g *= .62 + r01() * .14; } yield; ring(a, 0, 96, 5, .8, .003); ring(a, 0, 163, 5, .7, .003); return done(a, 480, 1.8); }),
    // brick, stucco and concrete: a dead thud without a note, and grit
    ...many('grit', 2, function* (v) { const a = L2(.32); for (const [f, g] of [[88, .7], [141, .8], [213, .7], [318, .45]]) ring(a, 0, f * (1 - .06 * v), 1.6, g, .0025); burst(a, 0, 480, .7, .007, .7, .0012); for (let k = 0; k < 70; k++) { const t = -Math.log(1 - r01() * .985) * .045; burst(a, t, 1900 + r01() * 5200, 1.6, .0012 + r01() * .002, .6 * Math.min(1, .16 * Math.pow(r01() + .01, -.55)), .0002); } burst(a, 0, 3200, .5, .03, .15, .001); yield; return done(a); }),
    // a wheel against a kerb: the thud of the tyre, the air in it (225 Hz), and the ping of the rim through the rubber (its modes: 335 to 1,305 Hz)
    ...many('rim', 3, function* (v) { const a = L2(.5), s = [1, .96, 1.05][v]; ding(a, 0, 104, .034, 1, 72, false, S2); ring(a, 0, 168 * s, 4, .8, .003); ring(a, 0, 225 * s, 9, .55, .002); for (const [f, g] of [[334.8, .55], [342, .4], [427, .45], [715, .7], [723, .45], [825, .62], [1305, .55], [1311, .33], [2130, .25]]) ring(a, .001, f * s, 27 * Math.sqrt(f / 335), g, .0005); burst(a, 0, 760, .7, .010, .9, .001); burst(a, .008, 2300, .8, .005, .28, .0005); ring(a, .052 + v * .006, 92, 3, .25, .004); yield; return done(a, 480, 2); }),
    // inside: the belt locks, the trim shivers, and what lies in the console hops until it lies still
    ...many('cabin', 4, function* (v) { const a = L2(.60), tb = .012 + v * .004; for (const [t, g] of [[tb, .8], [tb + .021, .5]]) { burst(a, t, 2700, 1.3, .0018, g, .0002); ring(a, t, 1480, 6, g * .5, .0003); ring(a, t, 690, 4, g * .5, .0004); } let t = .02; while (t < .30) { const g = Math.exp(-t / .085) * (.3 + r01() * .5); burst(a, t, 520 + r01() * 900, 3.5, .004, g, .0006); t += .012 + r01() * .017; } yield; let d = .062 + v * .012, u = .035 + v * .01, g = .62; const f = [2050, 1240, 3100, 1650][v], n = [9, 5, 16, 6][v]; for (let k = 0; k < 9 && u < .52; k++) { ring(a, u, f * (1 + rn() * .02), n, g, .0003); ring(a, u, f * 1.63, n, g * .5, .0003); burst(a, u, f * .5, 1.5, .003, g * .6, .0004); u += d; d *= .74; g *= .72; } yield; return done(a); }),
    // the body comes to rest: seams and rubber let go in small steps
    ...many('creak', 3, function* (v) { const a = L2(.66); let t = .03, f = 34 + v * 13; const end = .45 + v * .08; while (t < end) { const u = t / end, g = Math.sin(Math.PI * u) * (.5 + r01() * .5); const way = 1 + .16 * Math.sin(u * 5 + v) + rn() * .05; ring(a, t, (410 + v * 90) * way, 2, g * .4, .0008); ring(a, t, (930 + v * 130) * way, 3, g, .0005); ring(a, t, (1880 - v * 120) * way, 3.5, g * .8, .0003); burst(a, t, 1300, 1, .002, g * .3, .0005); t += (1 + rn() * .22) / (f * (.75 + .7 * Math.sin(Math.PI * u))); } yield; return done(a); }),
    *cool() { const a = L2(.07); ring(a, 0, 3150, 14, 1, .0002); ring(a, 0, 4720, 12, .6, .0002); ring(a, 0, 1390, 7, .5, .0003); yield; return done(a); },
    // Three ways to slide along something, as loops. rasp: the grain of a wall, as it passes at 10 m/s, with a joint every 20 cm; its rate goes with the speed, the body it shakes stays the same
    *rasp() { const a = L2(2.3), H = bq('hp', 260, .6, S2); let f = 0, c = 0; for (let i = 0; i < a.length; i++) { const n = rn(); f += (n - f) * .22; if (r01() < .055) c += (r01() < .5 ? -1 : 1) * Math.min(3.2, .42 * Math.pow(r01() + 1e-3, -.45)); c *= .72; const j = (i / S2 * 50) % 1, e = 1 + 1.1 * Math.exp(-j * 9) ; a[i] = 2.4 * Math.tanh(H((f * 1.1 + c) * e) / 2.4); if (!(i & 4095)) yield; } return [rms(seam(a, 4800), .2)].map(rate2); },
    // shriek: steel on steel takes hold and lets go. The notes belong to the metal, not to the speed; they come and go, and rub against each other
    *shriek() { const a = L2(2.7), T = [[742, .8], [1165, 1], [1730, .75], [2390, .55], [3340, .34], [4480, .2]].map(([f, g]) => ({ f, g, p: 0, e: 0, on: 0, n: 0, w: 0, q: 0 })), N = bq('bp', 1500, .5, S2); for (let i = 0; i < a.length; i++) { const x = rn(); let v = N(x) * .8; for (const s of T) { if (s.n-- <= 0) { s.n = S2 * (.03 + r01() * r01() * .32); s.on = r01() < .55 ? .35 + r01() * .65 : .03; } s.e += (s.on - s.e) * .004; s.w += (rn() - s.w) * .003; s.q += (x - s.q) * .05; s.p += TAU * s.f * (1 + s.w * .35 + s.q * .22 + s.e * .012) / S2; v += (Math.sin(s.p) + .4 * Math.sin(2 * s.p + 1) + .2 * Math.sin(3 * s.p)) * s.e * s.g * (.75 + x * .5); } a[i] = v; if (!(i & 4095)) yield; } return [rms(seam(a, 4800), .2)].map(rate2); },
    // groan: a plastic corner dragged along paint: it catches and slips a hundred times a second, never evenly
    *groan() { const a = L2(2.3); let t = 0, f = 120, z = 0; while (t < 2.28) { z += (rn() - z) * .12; f = 128 * (1 + z * 1.6); const g = .35 + r01() * .65; ring(a, t, 415, 2.6, g, .0011); ring(a, t, 760 * (1 + rn() * .03), 3.6, g * .9, .0008); ring(a, t, 1480 * (1 + rn() * .05), 4, g * .55, .0005); ring(a, t, 2650, 3.5, g * .22, .0003); t += (1 + rn() * .25) / Math.max(60, f); } yield; const B = bq('bp', 1100, .6, S2); for (let i = 0; i < a.length; i++) a[i] += B(rn()) * .35; return [rms(seam(a, 4800), .2)].map(rate2); },
    // a voice, startled, not hurt: "hey", "whoa", "oh". A buzz through four resonances that glide, breath in front and in it
    ...Object.fromEntries([['hey0', 158, .34, [[0, 560, 1780, 2500], [.35, 520, 1880, 2550], [1, 370, 2130, 2700]], 1], ['hey1', 246, .30, [[0, 640, 2020, 2850], [.35, 590, 2130, 2900], [1, 420, 2420, 3050]], 1], ['hey2', 142, .40, [[0, 330, 720, 2300], [.25, 470, 850, 2350], [.6, 610, 1010, 2400], [1, 480, 860, 2400]], 0]].map(([n, f0, d, V, h]) => [n, function* () {
      const a = L2(d + .22), y = new Float64Array(10), C = new Float64Array(10), BW = [90, 120, 180, 260, 350], t0 = h ? .06 : .015, hi = f0 > 200; let p = 0, br = 0, jit = 0, was = 0;
      for (let i = 0; i < a.length; i++) { const t = i / S2, u = clamp((t - t0) / d, 0, 1);
        if (!(i & 31)) { let k = 0; while (k < V.length - 2 && u > V[k + 1][0]) k++; const A = V[k], B = V[k + 1], w = clamp((u - A[0]) / (B[0] - A[0]), 0, 1); for (let m = 0; m < 5; m++) { const f = m < 3 ? lerp(A[m + 1], B[m + 1], w) : (m > 3 ? 4500 : 3500) * (hi ? 1.13 : 1), r = Math.exp(-Math.PI * BW[m] / S2); C[m * 2] = 2 * r * Math.cos(TAU * f / S2); C[m * 2 + 1] = r * r; } }
        jit += (rn() - jit) * .004; p += f0 * (1 + .42 * Math.sin(Math.PI * Math.pow(u, .62)) - .16 * u) * (1 + jit * .5) / S2; if (p >= 1) p -= 1;
        const flow = p < .44 ? .5 - .5 * Math.cos(Math.PI * p / .44) : p < .60 ? Math.cos(Math.PI / 2 * (p - .44) / .16) : 0, e = Math.min(1, Math.max(0, t - t0) / .018) * Math.min(1, Math.max(0, t0 + d + .05 - t) / .11) * (1 - .35 * u); br += (rn() - br) * .8; // the folds open slowly and shut at once
        let v = (flow - was) * e * 6 + br * (.03 * e * (.3 + flow) + (h ? .16 : .02) * Math.min(1, t / .02) * Math.max(0, 1 - Math.max(0, t - t0) / .04)); was = flow; for (let m = 0; m < 5; m++) { const j = m * 2; v = v * (1 - C[j] + C[j + 1]) + C[j] * y[j] - C[j + 1] * y[j + 1]; y[j + 1] = y[j]; y[j] = v; } a[i] = v; }
      yield; return done(a, 400); }])),
    ...Object.fromEntries([0, 1, 2, 3].map(v => ['step' + v, function* () { const a = len(.2), t = .075 + v * .008; ding(a, 0, 190 + v * 14, .009, .7, 160); puff(a, 0, 'bp', 1250 + v * 260, 1.1, .006, 1); puff(a, t, 'bp', 2100 + v * 200, .8, .013, .42, .006); ding(a, t, 240, .006, .2); yield; return [peak(fade(a))]; }])),
    ...many('air', 2, function* (v) { const a = len(1.1), F = bq('hp', 1900 - 300 * v), G = bq('bp', 4600 - 900 * v, .7), T = .13 + .07 * v, c = .72 - .14 * v; let w = 0; for (let i = 0; i < a.length; i++) { const t = i / SR, e = Math.min(1, t / .006) * (Math.exp(-t / T) + .30 * Math.exp(-t / .5)) * Math.min(1, (1.1 - t) / .1); w += (rn() - w) * .004; a[i] = (F(rn()) * .4 + G(rn())) * e * (1 + w * 3); } ding(a, 0, 310, .012, .35); puff(a, c, 'bp', 1300, 1, .012, .25); yield; return [peak(a, .8)]; }),
    *gong() { const a = len(2.2); for (const [r, t, g] of [[1, .62, .6], [1.004, .5, .4], [2.58, .42, 1], [2.59, .36, .55], [4.7, .20, .5], [6.95, .09, .3], [9.5, .04, .2]]) ding(a, 0, 655 * r, t * .6, g); puff(a, 0, 'bp', 3400, .8, .003, .7, .0003); yield; return [peak(fade(a, 3000), .85)]; },
    ...many('clack', 3, function* (v) { const a = len(.25), f = [1, .94, 1.07][v]; ding(a, 0, 130 * f, .022, 1, 110); ding(a, 0, 540 * f, .012, .6); ding(a, 0, 1260 * f, .010, .4); ding(a, 0, 2350 * f, .007, .22); puff(a, 0, 'bp', 1100, .7, .010, .9); puff(a, .004 + .003 * v, 'bp', 2700, .9, .005, .3); yield; return [peak(fade(a))]; }),
    // western gull: nasal calls that jump up and fall away
    ...Object.fromEntries([['gull0', [[0, .62], [.72, .40], [1.18, .30], [1.52, .27], [1.83, .25], [2.13, .24]]], ['gull1', [[0, .5], [.75, .55]]], ['gull2', [[0, .13], [.2, .12], [.39, .13], [.60, .11]]]].map(([n, C]) => [n, function* () { const a = len(C[C.length - 1][0] + .8), H = bq('hp', 500), R = bq('bp', 2300, .9); for (const [t0, d] of C) { let p = 0, z = 0, y = 0; const f = 1 + rn() * .05, hi = n === 'gull2' ? 1180 : 1420, N = Math.round(d * SR), i0 = Math.round(t0 * SR); for (let i = 0; i < N; i++) { const u = i / N, F = f * (u < .16 ? lerp(720, hi, u / .16) : lerp(hi, 760, Math.pow((u - .16) / .84, 1.4))); z += (rn() - z) * .05; y += (rn() - y) * .003; p += TAU * F * (1 + .008 * Math.sin(TAU * 27 * i / SR) + y * .35 + z * .05) / SR; const e = Math.min(1, u / .08, (1 - u) / .22), x = Math.sin(p) + .75 * Math.sin(2 * p + .4) + .5 * Math.sin(3 * p) + .22 * Math.sin(4 * p); a[i0 + i] = x * e * (1 - .30 * (.5 + .5 * Math.sin(TAU * (74 + y * 300) * i / SR))) * (1 + z * 1.6) + rn() * e * .10; } yield; } for (let i = 0; i < a.length; i++) { const v = H(a[i]); a[i] = v * .35 + R(v) * .9; } return [peak(a, .8)]; }])),
    // a flock of pigeons taking off, and a sea lion
    *flap() { const a = len(2.1); for (let b = 0; b < 9; b++) { const t0 = Math.pow(r01(), 1.5) * .5, f = 7.5 + r01() * 2.5, g = .4 + r01() * .6; for (let k = 0; k < 11; k++) { const t = t0 + k / f; if (t > 1.8) break; puff(a, t, 'bp', 1100 + r01() * 900, .9, .009, g * Math.exp(-k * .22) * (k < 4 ? 1 : .6), .002); puff(a, t + .03, 'bp', 500, .8, .012, g * .4 * Math.exp(-k * .22), .006); } if (b % 3 === 2) yield; } return [peak(fade(a, 1500), .8)]; },
    *bark() { const a = len(2.4); for (let c = 0; c < 5; c++) { let p = 0; const i0 = Math.round(c * .43 * SR), N = Math.round((.2 + r01() * .04) * SR), F = bq('bp', 720, 1.3), G = bq('bp', 1500, 1.5), f = 1 + rn() * .05; for (let i = 0; i < N; i++) { const u = i / N, q = f * (u < .3 ? lerp(250, 345, u / .3) : lerp(345, 230, (u - .3) / .7)); p += q / SR; if (p > 1) p -= 1; const x = (p * 2 - 1) * (1 + .35 * rn()); a[i0 + i] = (F(x) + G(x) * .6 + x * .1) * Math.pow(Math.sin(Math.PI * u), .6); } yield; } return [peak(a, .8)]; },
    // park birds: sparrow chirps, and a finch's quick warble
    ...Object.fromEntries([0, 1, 2].map(v => ['chirp' + v, function* () { const C = [[0], [0, .24], [0, .17, .39]][v], a = len(.65); for (const t0 of C) { let p = 0; const N = SR * (.075 + v * .008), f = 1 + rn() * .06, i0 = Math.round(t0 * SR); for (let i = 0; i < N; i++) { const u = i / N, F = f * (u < .25 ? lerp(3000, 5400, u * 4) : u < .6 ? lerp(5400, 3300, (u - .25) / .35) : lerp(3300, 4300, (u - .6) / .4)); p += TAU * F / SR; a[i0 + i] = (Math.sin(p) + .25 * Math.sin(2 * p)) * Math.pow(Math.sin(Math.PI * u), .7); } } yield; return [peak(a, .7)]; }])),
    *finch() { const a = len(2.5); let t = 0, p = 0; while (t < 2.2) { const d = .05 + r01() * .09, f1 = 2300 + r01() * 2300, f2 = f1 * (.72 + r01() * .7), N = d * SR, i0 = Math.round(t * SR), g = .5 + r01() * .5; for (let i = 0; i < N; i++) { const u = i / N; p += TAU * lerp(f1, f2, u) * (1 + .03 * Math.sin(TAU * 38 * i / SR)) / SR; a[i0 + i] = (Math.sin(p) + .15 * Math.sin(2 * p)) * Math.sin(Math.PI * u) * g; } t += d + .012 + r01() * .03; } yield; return [peak(a, .7)]; },
    // an emergency siren many blocks off: a slow wail, softened by distance
    *siren() { const sr = 10000, a = len(17, sr), F = bq('lp', 1700, .7, sr); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, c = t % 4.92 / 4.92, u = c < .42 ? Math.pow(c / .42, .7) : Math.pow(1 - (c - .42) / .58, 1.5); p += TAU * lerp(800, 1650, u) / sr; const e = Math.pow(Math.sin(Math.PI * t / 17), 1.4) * (.8 + .2 * Math.sin(TAU * .37 * t)); a[i] = F(Math.sin(p) + .33 * Math.sin(3 * p)) * e; if (!(i & 4095)) yield; } a.sr = sr; return [peak(a, .7)]; },
    // the robotaxi's doors: two soft notes, up when they open, down when they close
    ...Object.fromEntries([['chime0', [[0, 784], [.19, 587.3]]], ['chime1', [[0, 587.3], [.19, 784]]]].map(([n, N]) => [n, function* () { const a = len(1); for (const [t, f] of N) { ding(a, t, f, .13, 1); ding(a, t, f * 2, .06, .16); ding(a, t, f * 3, .03, .05); } yield; return [peak(fade(a, 1500), .6)]; }])),
    *door() { const a = len(.35); ding(a, 0, 82, .032, 1, 56); ding(a, 0, 175, .016, .65, 140); puff(a, .002, 'bp', 950, 1.1, .010, .7); ding(a, .014, 420, .008, .35); yield; return [peak(fade(a, 400), .75)]; },
    *tick() { const a = len(.05); puff(a, 0, 'bp', 2600, 1.2, .0022, 1, .0003); ding(a, 0, 1900, .003, .35); ding(a, .002, 760, .006, .4); yield; return [peak(fade(a), .6)]; },
    *c_tap() { const a = len(.08); ding(a, 0, 1500, .007, 1); ding(a, 0, 620, .008, .5); yield; return [peak(fade(a), .6)]; },
    // ---------- a car that breaks (24 kHz; damage.js says when). At the end of the list: they are needed last, and the ones above keep their random numbers
    // a side window: hardened glass is wound up like a spring and goes all at once, a dull crack with a hiss in it, then a handful of crumbs on sill and road, fewer and fewer
    ...many('crumbs', 2, function* (v) { const a = L2(1.25); burst(a, 0, 1150, .5, .010, 1.2, .0004); burst(a, 0, 5200, .5, .030, 1, .0004); ring(a, 0, 205 - v * 18, 3, .6, .001); yield;
      for (let k = 0; k < 260; k++) { const t = .012 - Math.log(1 - r01() * .985) * (.16 + .04 * v); if (t > 1.15) continue; const f = 3300 + r01() * 6400; ring(a, t, f, 7 + r01() * 14, (.05 + .30 * Math.pow(r01(), 4)) * Math.exp(-t * 1.1), .0002); if (k % 3 === 0) burst(a, t, f * .7, 1.5, .0012, .10 * r01(), .0002); if (k % 64 === 63) yield; } return done(a, 480, 1.8); }),
    // the pieces of a lamp or a grille: hard plastic, no ring to it, hopping to a stop
    ...many('bits', 2, function* (v) { const a = L2(1.0); for (let k = 0; k < 7; k++) { let t = .02 + r01() * .16, gap = .10 + r01() * .09, g = .5 + r01() * .5; const f = 850 + r01() * 1900; while (t < .92 && gap > .012) { burst(a, t, f, 2.2, .0022, g, .0003); ring(a, t, f * 1.32, 5, g * .6, .0003); ring(a, t, f * .47, 4, g * .35, .0006); t += gap; gap *= .62 + r01() * .12; g *= .66; } if (k & 1) yield; } return done(a, 480, 1.2); }),
    // One landing of something that came off: a bumper cover or a door lining (hollow, soft), a sheet of steel, something small and hard. When and how often they land is for damage.js to say: see fallen()
    ...many('flop', 3, function* (v) { const a = L2(.20), how = [1, .86, 1.18][v]; for (const [f, w] of [[148, .5], [236, .8], [361, .9], [520, .9], [790, .7], [1240, .4]]) ring(a, 0, f * how * (1 + rn() * .10), 1.8 + r01(), w * (.4 + r01() * .7), .001); burst(a, 0, 1400, .7, .006, .7, .0006); burst(a, .012 + r01() * .02, 1000 + r01() * 900, 1, .005, .3, .0008); yield; return done(a, 480, 1.4); }),
    ...many('plate', 2, function* (v) { const a = L2(.42); panel(a, 0, 210 - 25 * v, 4600, 26, 10, .12, 1.3, .0005); panel(a, .019 + .012 * v, 380, 3600, 12, 8, .15, .5, .0005); yield; return done(a, 480, 1.6); }),
    ...many('plink', 3, function* (v) { const a = L2(.09), f = [1500, 2300, 1050][v]; burst(a, 0, f, 2, .0022, 1, .0003); ring(a, 0, f * 1.32, 4.5, .6, .0003); ring(a, 0, f * .47, 3.5, .4, .0006); burst(a, .008 + r01() * .02, f * 1.4, 2, .002, .35, .0003); yield; return done(a, 200, 1.1); }),
    // ---------- weather. With dice of their own, so that all the others keep theirs
    // Light rain on the car, heard from the seat: some ninety small drops a second. Left channel the roof, thin steel with a lining under it, dull; right channel the glass, drier and brighter.
    // No drop in it stands out, or one would know it when it comes round. Those that do stand out are dropped one by one: drop, and weather()
    *patter() { const sr = 16000, L = Math.round(7.3 * sr), r = dice(41), ch = [0, 1].map(c => { const a = new Float32Array(L); for (let k = 0; k < 660; k++) tap(a, Math.floor(r() * L), sr, r, c, .40 + .45 * r() * r()); return a; }); yield; rms2(ch, .2); ch[0].sr = sr; return ch; },
    ...many('drop', 4, function* (v) { const sr = 16000, a = len(.14, sr), r = dice(53 + v); tap(a, 0, sr, r, v & 1, 1); if (v > 1) tap(a, Math.round((.018 + .012 * r()) * sr), sr, r, v & 1, .28); yield; peak(fade(a, 300), .8); a.sr = sr; return [a]; }),
    // a horn on a pier a kilometre off: one plain note that swells and sinks, and what comes back over the water after it. No edge, no second note, nothing above 1 kHz: a car's horn has all three
    *foghorn() { const sr = 8000, a = len(3.2, sr), o = len(3.2, sr), lp = bq('lp', 900, .6, sr); for (let i = 0; i < sr * 1.15; i++) { const t = i / sr, e = mix(t, 0, .16) * mix(1.15 - t, 0, .20), w = TAU * 320 * (t - .0016 * Math.exp(-t / .1)); a[i] = lp(Math.sin(w) + .42 * Math.sin(2 * w + .6) + .14 * Math.sin(3 * w + 1.1)) * e * e * (3 - 2 * e); } yield;
      for (const [t, g] of [[0, 1], [.37, .22], [.61, .17], [.94, .12], [1.38, .07], [1.9, .04]]) { const d = Math.round(t * sr); for (let i = d; i < o.length; i++) o[i] += g * a[i - d]; } peak(fade(o, 1600), .8); o.sr = sr; return [o]; },
    // the wiper: a rubber lip drawn over wet glass, half a second, and the soft fall when it turns over
    *wipe() { const sr = 16000, a = len(.62, sr), r = dice(67), A = bq('bp', 620, .8, sr), C = bq('bp', 1500, .9, sr), T = bq('bp', 210, 1.2, sr); let z = 0; for (let i = 0; i < a.length; i++) { const t = i / sr, n = r() * 2 - 1, u = clamp(t / .5, 0, 1); z += ((r() * 2 - 1) - z) * .004; a[i] = (A(n) + C(n) * (.25 + .35 * u)) * Math.pow(Math.sin(Math.PI * u), .8) * (1 + z * 5) + T(n) * .9 * (t > .47 ? Math.min(1, (t - .47) / .012) * Math.exp(-(t - .47) / .028) : 0); } yield; peak(fade(a, 400), .8); a.sr = sr; return [a]; },
    // a tyre lets go: the crack of the wall, the thud of the car coming down on the rim, and two bars of air leaving through a slit
    *blowout() { const a = L2(1.1), N1 = bq('bp', 2400, .5, S2), N2 = bq('hp', 900, .6, S2); burst(a, 0, 420, .5, .014, 2.2, .0004); burst(a, 0, 1900, .5, .008, 1.4, .0003); ding(a, 0, 88, .05, 1, 58, false, S2); yield; for (let i = 0; i < a.length; i++) { const t = i / S2; a[i] += (N1(rn()) * .5 + N2(rn()) * .22) * Math.exp(-t / .17) * Math.min(1, t / .004); } ding(a, .11, 104, .035, .55, 76, false, S2); burst(a, .11, 760, .8, .010, .4, .001); return done(a, 1200, 1.5); },
    // without air: the loose wall is folded under the rim and slaps the road once a turn
    ...many('slap', 3, function* (v) { const a = L2(.16), f = [1, .93, 1.08][v]; ding(a, 0, 122 * f, .020, 1, 92, false, S2); burst(a, 0, 480 * f, .8, .011, .9, .0014); burst(a, .006, 1500, .7, .010, .28, .004); burst(a, .030 + v * .004, 900, .9, .008, .25, .002); yield; return done(a, 300); }),
    // the bare rim: aluminium ground away on stone. Many short bites, over the notes of the wheel
    *grind() { const a = L2(1.9), T = [[715, 1], [1305, .95], [2130, .8], [3260, .5]], H = bq('hp', 420, .6, S2), F = bq('lp', 5200, .6, S2); for (let k = 0; k < 420; k++) { const t = r01() * 1.86, g = .10 + .90 * Math.pow(r01(), 4); burst(a, t, 1100 + 2600 * r01() * r01(), 1.1, .004, g * .8, .0006); if (k % 2 === 0) { const [f, w] = T[Math.floor(r01() * 4)]; ring(a, t, f * (1 + rn() * .015), 22, g * w, .0008); } if (k % 60 === 59) yield; } for (let i = 0; i < a.length; i++) a[i] = 1.6 * Math.tanh(F(H(a[i] + rn() * .012)) / 1.6); return [rms(seam(a, 2400), .2)].map(rate2); },
    // a bearing without oil: a hard double knock from deep in the engine, eight to a loop
    *rod() { const a = L2(1); for (let k = 0; k < 8; k++) { const t = k / 8 + .004 + r01() * .003, g = .75 + r01() * .25; ding(a, t, 212, .010, g, 176, true, S2); for (const [f, w] of [[690, .7], [1240, .5], [2180, .28]]) ding(a, t, f * (1 + rn() * .02), .006, g * w, f, true, S2); ding(a, t + .019, 640, .005, g * .35, 610, true, S2); } yield; return [rate2(peak(a, .9))]; },
    // a loose cover taps against what it hung on
    ...many('rattle', 3, function* (v) { const a = L2(.17); for (let k = 0; k < 2 + v % 2; k++) { const t = k * (.030 + v * .006), g = 1 - k * .35; ring(a, t, 330 + v * 45, 4, g, .0008); ring(a, t, 790 + v * 90, 5, g * .7, .0005); burst(a, t, 1700, 1, .003, g * .5, .0004); } yield; return done(a, 300); }),
    *drip() { const a = L2(.12); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / S2, f = 720 + 900 * Math.min(1, t / .030); p += TAU * f / S2; a[i] = Math.sin(p) * Math.exp(-t / .014) * Math.min(1, t / .001); } burst(a, 0, 2600, 1, .002, .2, .0002); yield; return done(a, 200); }
  };
  const raw = {}, B = {}; let job = null, todo = Object.keys(BANK); // most needed first, as written above
  const SELF = typeof document !== 'undefined' && document.currentScript && document.currentScript.src || 'audio.js'; // its own address: on the site every file lies in a folder of its own
  let W = null, heard = 0; // the worker: null not asked yet, false not to be had
  function hire() { // render the bank on another processor core, so that no frame waits for it
    try { W = new Worker(SELF); W.onerror = e => { if (e.preventDefault) e.preventDefault(); W = false; }; W.onmessage = e => { const { name, a, sr } = e.data, i = todo.indexOf(name); if (i < 0) return; if (sr) a[0].sr = sr; raw[name] = a; todo.splice(i, 1); heard = performance.now(); if (!todo.length && W) { W.terminate(); W = false; } }; } catch { W = false; }
  }
  function build(ms) { // render the bank for up to ms milliseconds, unless the worker does it
    if (!todo.length) return true; if (ms < 1e5) { if (W === null) { hire(); heard = performance.now(); } if (W && performance.now() - heard > 15000) { W.terminate(); W = false; } if (W) return false; } else if (W) { W.terminate(); W = false; }
    const t0 = performance.now(); while (todo.length && performance.now() - t0 < ms) { job = job || BANK[todo[0]](); const r = job.next(); if (r.done) { raw[todo.shift()] = r.value; job = null; } } return !todo.length;
  }
  function buf(name) { // Float32Arrays become AudioBuffers once there is a context
    if (B[name]) return B[name]; const d = raw[name]; if (!d || !A) return null; const b = A.createBuffer(d.length, d[0].length, d[0].sr || SR); d.forEach((c, i) => b.getChannelData(i).set(c)); raw[name] = null; return B[name] = b;
  }

  // Recordings (media/sound, made by scripts/sound/make.py, where each is brought to the loudness of the sound whose name it bears; authors and terms: THIRD_PARTY.md). Fetched one after the other, some seconds
  // after the start, unpacked by the browser beside the picture. Until one is there, and wherever it does not come, the synthesised one plays; what is playing at that moment plays on
  const REAL = ['tick', 'chirp0', 'chirp1', 'chirp2', 'gull0', 'gull1', 'gull2', 'bark', 'gong', 'horn', 'squeal', 'flap', 'siren', 'rail', 'flange', 'city', 'step0', 'step1', 'step2', 'step3', 'lap', 'setts', 'door', 'locate', 'murmur', 'ice', 'diesel', 'bus', 'walk', 'horn1', 'horn2', 'ev', 'rain', 'clink0', 'clink1', 'clink2', 'joint0', 'joint1', 'joint2', 'splash'], LOOP = { horn: .5, squeal: 3, rail: 3.6, flange: 3.8, city: 8, lap: 8, setts: 2.6, locate: 1, murmur: 8, ice: 1.2, diesel: 2, bus: 3, walk: 1, horn1: .36, horn2: .32, ev: 2, rain: 6 }, /* seconds */ got = []; let next = 0, rest = 6, busy = false;
  const unpack = d => new Promise((yes, no) => { const p = A.decodeAudioData(d, yes, no); if (p && p.then) p.then(yes, no); }); // Safari long knew only the first form
  // a loop comes with more of itself at both ends, for the browsers do not agree where an mp3 begins: exactly one round is cut out of the middle
  const round = (b, L) => { const n = Math.round(L * b.sampleRate), o = A.createBuffer(1, n, b.sampleRate); o.getChannelData(0).set(b.getChannelData(0).subarray(Math.round(.08 * b.sampleRate)).subarray(0, n)); return o; };
  // the browser may leave up to a twentieth of a second of nothing at the beginning: a click has to come with its lamp
  const prompt = b => { const d = b.getChannelData(0), end = Math.min(d.length - 2, b.sampleRate * .1); let i = 0; while (i < end && Math.abs(d[i]) < .02) i++; if (i >= end) return b; i = Math.max(0, i - Math.round(b.sampleRate * .001)); const o = A.createBuffer(1, d.length - i, b.sampleRate); o.getChannelData(0).set(d.subarray(i)); return o; };
  const thin = b => { const d = b.getChannelData(0), n = d.length >> 2, o = A.createBuffer(1, n, b.sampleRate / 4), e = o.getChannelData(0); for (let i = 0, j = 0; i < n; i++, j += 4) e[i] = (d[j] + d[j + 1] + d[j + 2] + d[j + 3]) * .25; return o; }; // seventeen seconds with nothing above 2.4 kHz: a quarter of the memory will do
  function recordings(dt) {
    if (busy || force || next >= REAL.length || todo.length || (rest -= dt) > 0 || typeof fetch === 'undefined' || (navigator.connection && navigator.connection.saveData)) return;
    if (cost > 2 && rest > -3) return; // wait for a calm frame before kicking off another decode
    const name = REAL[next++]; busy = true; rest = 1.2; const done = () => { busy = false; };
    fetch(`media/sound/${name}.mp3`, { priority: 'low' }).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(unpack).then(b => { B[name] = LOOP[name] ? (name === 'city' || name === 'lap' || name === 'murmur' || name === 'rain' ? thin(round(b, LOOP[name])) : round(b, LOOP[name])) : name === 'siren' ? thin(b) : prompt(b); raw[name] = null; got.push(name); }).then(done, done);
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
    const b = buf(name); if (!b || !N || (live >= MAXV - (o.keep ? 0 : 4)) || !(o.g > 1e-4)) return null; if (o.bus === N.bed && now - H.t < 2.5 && H.e > 2.5) return null; // a crash has right of way: no steps and no birds while its pieces come down
    const s = A.createBufferSource(), t = now + (o.at || 0), g = gain(o.g), to = o.bus || N.world, P = panner(to); s.buffer = b; s.playbackRate.value = o.rate || 1; if (P.pan) P.n.pan.value = clamp(o.pan || 0, -1, 1);
    let tail = s; if (o.lp) { const f = filt('lowpass', o.lp, -3); s.connect(f); tail = f; } tail.connect(g); g.connect(P.n); let r = null; if (o.rev) { r = gain(o.rev, to.rv || N.rev); g.connect(r); }
    if (o.dur) { s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + .012); g.gain.setValueAtTime(o.g, t + o.dur); g.gain.setTargetAtTime(0, t + o.dur, .018); }
    s.start(t); if (o.dur) s.stop(t + o.dur + .15); live++; s.onended = () => { live--; s.disconnect(); g.disconnect(); P.n.disconnect(); if (tail !== s) tail.disconnect(); if (r) r.disconnect(); }; return s;
  }

  // How loud the groups of the world are, against how they stand beside each other in a real street, and by how many dB they step back at full gas
  const LEVEL = { bed: [.25, 7], traf: [.35, 6], world: [.80, 0] };
  // The sound engine's parts and wires, some thirty of them a step: all in one go it held up the picture for a fifth of a second just as the first thumb came down. N is there when all is
  function* graph() {
    const n = {}, D = A.destination;
    yield;
    n.master = gain(muted ? 0 : 1, D); n.mg = par(n.master.gain, muted ? 0 : 1);
    // soft clip: straight up to .64, then bends to .86 and never past it: with what a converter adds between two samples that stays 1 dB under full scale
    yield;
    const clip = A.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .64 ? a : .64 + .22 * Math.tanh((a - .64) / .22)); } clip.curve = cv; clip.connect(n.master);
    yield;
    const dyn = (th, kn, ra, at, re, to) => { const c = A.createDynamicsCompressor(); c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; c.connect(to); return c; };
    yield;
    n.lim = dyn(-7, 2, 20, .002, .14, gain(.5 * .735, clip)); // .5 because the clip curve spans +-2; the rest takes back the node's built-in make-up gain
    yield;
    n.comp = dyn(-19, 12, 2, .015, .22, gain(.80, n.lim));
    yield;
    n.sum = filt('highpass', 36, .6, n.comp);
    yield;
    n.ui = gain(.5, n.sum); n.carD = gain(1, n.sum); n.cd = par(n.carD.gain, 1); n.car = gain(1, n.carD); /* carD: dips for a moment after a hit */ hitGraph(n);
    yield;
    n.wlp = filt('highshelf', 1000, 1, null); /* glass and steel keep out some 6 dB of the lows and over 30 above 1 kHz */ n.wg = gain(1, n.sum); n.wlp.connect(n.wg); n.wf = par(n.wlp.gain, 0); n.wl = par(n.wg.gain, 1);
    // street reverb: a few slaps between facades about 25 m apart, then a short diffuse tail
    yield;
    const sr = A.sampleRate, makeIR = (seconds, decay) => { const L = Math.round(sr * seconds), b = A.createBuffer(2, L, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const t = i / sr; lp += (rn() - lp) * lerp(.55, .12, Math.min(1, t / .5)); d[i] = lp * Math.exp(-t / decay) * Math.min(1, t / .03, (L - i) / sr / .08) * .5; } } return b; }, ir = makeIR(.38, .26); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); [[.031, .5], [.047, .4], [.074, .55], [.098, .3], [.149, .34], [.222, .2]].forEach(([t, g], k) => { const i0 = Math.round((t + c * .0061 * (k % 2 ? 1 : -1)) * sr); for (let i = 0; i < sr * .004; i++) d[i0 + i] += g * rn() * Math.exp(-i / sr / .0012); }); }
    yield;
    const cvl = A.createConvolver(), cvw = A.createConvolver(); cvl.normalize = true; cvw.normalize = true; cvl.buffer = ir; cvw.buffer = makeIR(1.2, .55); n.rev = gain(1, cvl); const rg = gain(.5, n.wlp), rgw = gain(0, n.wlp); cvl.connect(rg); n.rev.connect(cvw); cvw.connect(rgw); n.rg = par(rg.gain, .5); n.rgw = par(rgw.gain, 0);
    yield;
    n.lev = {}; for (const k in LEVEL) { const v = LEVEL[k][0], b = n[k] = gain(1.7 * v, n.wlp), e = b.rv = gain(v, n.rev); n.lev[k] = [par(b.gain, 1.7 * v), par(e.gain, v)]; } // the engine's own echo comes back through n.wlp too, so the groups are turned down here and not there

    // shared noise
    yield;
    const sp = n.split = A.createChannelSplitter(4), mg = n.st = A.createChannelMerger(2), mg2 = n.st2 = A.createChannelMerger(2); sp.connect(mg, 0, 0); sp.connect(mg, 1, 1); sp.connect(mg2, 2, 0); sp.connect(mg2, 3, 1); n.noise = new Loop('noise', sp); n.noise.out.channelCount = 4; n.noise.out.channelCountMode = 'explicit'; n.noise.out.channelInterpretation = 'discrete';
    yield;
    const band = (type, f, q, from, to) => { const b = filt(type, f, q), g = gain(0, to); from.connect(b); b.connect(g); return { f: par(b.frequency, f), g: par(g.gain, 0), b }; };
    // player's car
    yield;
    const osc = parts => { const im = new Float32Array(64), re = new Float32Array(64); for (const [k, v] of parts) im[k] = v; const w = A.createPeriodicWave(re, im, { disableNormalization: true }); return () => { const o = A.createOscillator(); o.setPeriodicWave(w); return o; }; };
    yield;
    n.six = new Six(); { // loops -> drive -> saturation -> tone -> loudness -> car, and from there to the street's walls and its reverb
      const ex = n.exO = gain(0, n.car), er = gain(.15, n.rev), tone = filt('lowpass', 1400, .6, ex), post = gain(1, tone), sh = A.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1); c[i] = (Math.tanh(x * 3 + .25) - Math.tanh(.25)) * .8; } sh.curve = c; sh.connect(post); const pre = gain(.33, sh), cv = n.pipe = pipes(); cv.connect(pre); n.six.mix.connect(cv); ex.connect(er);
      // The gas itself, and the metal around it: a hiss that comes in puffs. Noise that never repeats, let through by the pulses of the loops, which turn the gate by themselves; and the ticks of the injectors out of the loops
      const flow = filt('bandpass', 3200, .45, null), air = gain(0, ex), gate = gain(0, flow), puffs = gain(1, gate.gain), tick = gain(0, flow); flow.connect(air); n.st.connect(gate); n.six.mix.connect(puffs); n.six.mix.connect(tick); n.airG = par(air.gain, 0); n.airF = par(flow.frequency, 3200); n.airT = par(tick.gain, 0); n.airP = par(puffs.gain, 1); n.airS = par(gate.gain, 0);
      n.exV = par(ex.gain, 0); n.exE = par(er.gain, .15); n.exF = par(tone.frequency, 1400); n.exR = par(tone.Q, .6); n.exP = par(pre.gain, .33); n.exQ = par(post.gain, 1);
      // the air box hears both banks as one, so the half orders drop out and the plain chord of a six is left
      const io = gain(0, n.car), form = filt('bandpass', 420, 1.5, io), edge = filt('bandpass', 1150, 1.3, io), one = gain(1), ir_ = gain(.10, n.rev), rough = gain(1.4, n.rev); /* no front is smooth: each throw also scatters */ one.channelCount = 1; one.channelCountMode = 'explicit'; n.six.mix.connect(one); one.connect(form); one.connect(edge); io.connect(ir_); n.inV = par(io.gain, 0); n.inF = par(form.frequency, 420);
      n.wall = [-1, 1].map(s => { const d = A.createDelay(.26), l = filt('lowpass', s < 0 ? 2900 : 2300, .4), g = gain(0), p = panner(n.car); d.delayTime.value = .06; if (p.pan) p.n.pan.value = .85 * s; ex.connect(d); io.connect(d); d.connect(l); l.connect(g); g.connect(p.n); g.connect(rough); if (n.walls) { const [o] = n.walls, a = gain(1.95, o), b = gain(1.95, d); g.connect(a); n.wallL.connect(b); } else n.wallL = g; /* what one side sends back goes on to the other, and so on, weaker each time */ (n.walls = n.walls || []).push(d); return { t: par(d.delayTime, .06), g: par(g.gain, 0), d: 99, at: 99, mute: 0, off: s < 0 ? 0 : .003 }; }); /* off: no two house fronts are alike, and nobody hears both at the very same moment */ }
    yield;
    n.turbo = new Loop(osc([[1, .5], [2, .08]]), n.car); n.motor = new Loop(osc([[1, .5], [2, .26], [3, .07], [4, .10]]), n.car); n.spool = band('bandpass', 2600, 1.2, n.st2, n.car);
    yield;
    n.leak = band('bandpass', 3300, .45, n.st2, n.hit); n.roar = band('bandpass', 210, .55, n.st, n.car); n.roarQ = par(n.roar.b.Q, .55); n.hiss = band('bandpass', 950, .6, n.st, n.car); n.wind = band('bandpass', 420, .4, n.st2, n.car); n.hum = band('bandpass', 400, 3.4, n.st2, n.car);
    yield;
    n.whis = band('bandpass', 1250, 1.1, n.st, n.car); n.gear = new Loop(osc([[1, .5], [2, .30], [3, .12], [5, .05]]), n.car); n.rub = new Loop('rub', n.car); n.setts = new Loop('setts', n.car);
    yield;
    const sq = [0, 1].map(() => panner(n.car)); n.sqP = sq.map(q => q.pan); n.squeal = new Loop('squeal', sq[0].n); n.squeal2 = new Loop('squeal', sq[1].n); n.horn = [1, 2].map(k => { const p = panner(n.car); if (p.pan) p.n.pan.value = k * .4 - .6; return new Loop('horn' + k, p.n); }); const hs = gain(4.5, n.rev); for (const h of n.horn) { h.out.connect(hs); for (const d of n.walls) h.out.connect(d); } const ss = gain(.2, n.rev); n.squeal.out.connect(ss); n.squeal2.out.connect(ss);
    yield;
    { const e = gain(.35, n.rev), w = gain(.30); n.hx.connect(e); n.hx.connect(w); for (const d of n.walls) w.connect(d); } // a bang comes back from the houses, from each side after its own time
    // the horn of somebody's alarm, and somebody else's locked wheels
    yield;
    { const v = (what, g) => { const p = panner(n.world), air = filt('lowpass', 9000, -3, p.n), send = gain(g, n.world.rv); air.connect(send); return { p, air: par(air.frequency, 9000), l: new Loop(what, air), who: null, k: 0 }; }; n.alarm = v('horn', .4); n.skid = v('squeal', .25); }
    // passing vehicles
    yield;
    n.slots = [0, 1, 2, 3, 0].map(ch => { const p = panner(n.traf), air = filt('lowpass', 9000, -3, p.n), m = air, send = gain(.16, n.traf.rv); air.connect(send); const f = filt('bandpass', 900, .5), g = gain(0, m); sp.connect(f, ch); f.connect(g); return { even: ch > 1 ? 1.13 : 1, /* the plain channels are a decibel weaker than the stony ones */ car: null, next: null, p, air: par(air.frequency, 9000), eng: new Loop('ice', m), tf: par(f.frequency, 900), tg: par(g.gain, 0), w: 0, t: 0, d: 0, dop: 1, occ: 0, rpm: 750, v: 0 }; });
    // train
    yield;
    { const p = panner(n.traf), air = filt('lowpass', 9000, -3, p.n), m = air, send = gain(.2, n.traf.rv); air.connect(send); n.train = { p, air: par(air.frequency, 9000), roll: new Loop('rail', m), hum: new Loop('ev', m), fl: new Loop('flange', m), car: null, dop: 1, d: 0, occ: 0, yaw: 0 }; }
    // ambience
    yield;
    n.city = new Loop('city', n.bed); n.fwP = panner(n.bed); n.fwy = band('lowpass', 520, .4, n.st, n.fwP.n); { const h = filt('highpass', 95, .5, n.fwP.n); n.fwy.b.disconnect(); const g = gain(0, h); n.fwy.b.connect(g); n.fwy.g = par(g.gain, 0); }
    yield;
    n.sea = band('bandpass', 380, .35, n.st2, n.bed); n.lapP = panner(n.bed); n.lap = new Loop('lap', n.lapP.n); n.murP = panner(n.bed); n.mur = new Loop('murmur', n.murP.n); { const f = filt('highshelf', 2500, 1, n.bed); n.rainF = par(f.gain, 0); n.rain = new Loop('rain', f); } n.rainIn = band('bandpass', 2400, .9, n.st2, n.car);
    { const roof = gain(0, n.car), glass = gain(0, n.car), q = A.createChannelSplitter(2); q.connect(roof, 0); q.connect(glass, 1); n.pat = new Loop('patter', q); n.roof = par(roof.gain, 0); n.glass = par(glass.gain, 0); }
    yield;
    n.sigP = panner(n.bed); n.walk = new Loop('walk', n.sigP.n); n.loc = new Loop('locate', n.sigP.n); n.walk.sync = n.loc.sync = true; const sg = gain(.12, n.bed.rv); n.sigP.n.connect(sg);
    yield;
    n.t = { lion: 6, gull: 4, bird: 1.5, siren: 45 + Math.random() * 60, pick: 0, drop: 0 };
    n.master.gain.value = muted ? 0 : 1; n.mg.v = n.master.gain.value; N = n;
  }

  const city = () => typeof City !== 'undefined' ? City : null, sim = () => typeof Sim !== 'undefined' ? Sim : null; // top-level consts are not on window
  // ============================================================ the listener
  const E = { x: 0, y: 0, z: 0, fx: 0, fz: -1, rx: 1, rz: 0, inside: 0, front: 0 };
  const PL = { d: 0, pan: 0, back: 0 }, AL = [0, 0];
  function place(x, z) { const dx = x - E.x, dz = z - E.z, d = Math.hypot(dx, dz) || 1e-3, near = Math.min(1, d / 5); PL.d = d; PL.pan = (dx * E.rx + dz * E.rz) / d * .88 * near; PL.back = (dx * E.fx + dz * E.fz) / d < 0 ? 1 : 0; return PL; }
  // The air keeps the top: 99 dB a kilometre at 8 kHz, 28 at 4, 9 at 2 (ISO 9613-1, 14 degrees, 70 %). A plain low-pass whose loss at 8 kHz is just that comes within a decibel of it up to 100 m.
  // Facing away and buildings in between take more
  const airF = (d, back, occ) => clamp(8000 / Math.pow(Math.pow(10, .0099 * Math.max(d, 1)) - 1, .25) * (back ? .8 : 1) * (1 - .86 * occ), 320, 16000);
  function blocked(x, z) { // is there a building wall between the listener and x,z?
    const C = city(); if (!C || !C.near) return 0; const ax = E.x, az = E.z, dx = x - ax, dz = z - az, d = Math.hypot(dx, dz); if (d < 8 || d > 130) return 0; let hit = 0;
    for (let s = 12; s < d + 11 && !hit; s += 24) { const t = Math.min(1, s / d); C.near(ax + dx * t, az + dz * t, w => { if (hit) return; const ex = w[2] - w[0], ez = w[3] - w[1], q = dx * ez - dz * ex; if (Math.abs(q) < 1e-6) return; const u = ((w[0] - ax) * ez - (w[1] - az) * ex) / q, v = ((w[0] - ax) * dz - (w[1] - az) * dx) / q; if (u > .03 && u < .97 && v >= 0 && v <= 1) hit = 1; }); } return hit;
  }
  const along = (c, L) => { const sx = -Math.sin(c.yaw), sz = -Math.cos(c.yaw), t = clamp((E.x - c.x) * sx + (E.z - c.z) * sz, -L, L); AL[0] = c.x + sx * t; AL[1] = c.z + sz * t; return AL; }; // nearest point on a long vehicle
  const doppler = (o, d, dt) => { const v = o.d && dt > 0 ? clamp((d - o.d) / dt, -45, 45) : 0; o.d = d; o.vr = (o.vr || 0) + (v - (o.vr || 0)) * Math.min(1, dt * 9); return o.dop = SPEED / (SPEED + o.vr); };

  let shore = null; // [x, z] every few metres along the water's edge
  function shoreline() { shore = []; const S = city() && City.d && City.d.shore; if (!S) return; for (const l of S) for (let i = 0; i + 3 < l.length; i += 2) { const a = l[i] / 100, b = l[i + 1] / 100, c = l[i + 2] / 100, e = l[i + 3] / 100, n = Math.min(60, Math.ceil(Math.hypot(c - a, e - b) / 12)); for (let k = 0; k < n; k++) { const q = [a + (c - a) * k / n, b + (e - b) * k / n], p = shore[shore.length - 1]; if (!p || Math.hypot(p[0] - q[0], p[1] - q[1]) > 6) shore.push(q); } } }
  const sea = { d: 999, x: 545, z: 0, i: 0, bd: 1e9, bi: 0 };
  function nearestSea() { if (!shore) shoreline(); if (!shore.length) { sea.x = 545; sea.z = E.z; sea.d = Math.abs(545 - E.x); if (E.x > 545) sea.d = 0; return; } const n = Math.min(120, shore.length); for (let k = 0; k < n; k++) { const q = shore[sea.i], d = Math.hypot(q[0] - E.x, q[1] - E.z); if (d < sea.bd) { sea.bd = d; sea.bi = sea.i; } if (++sea.i >= shore.length) { sea.i = 0; sea.d = sea.bd; sea.x = shore[sea.bi][0]; sea.z = shore[sea.bi][1]; sea.bd = 1e9; } } }

  // ============================================================ contacts
  // car.knocks (see car.js) says what was struck, where, how hard, and how fast the car slides along it. Each knock is put together from layers that lie ready: the shell of the bumper, the body, sheet metal,
  // folding, glass, what is loose inside, and what the struck thing answers. Which ones, how loud and how bright follow from the strength, the side of the car and the material.
  // Nothing is made at the moment of a hit: a dozen strips stand ready, each with its source already plugged in (they are replaced afterwards, one a frame).
  const HITS = { knock: 4, body: 2, sheet: 4, crush: 4, wreck: 2, thud: 2, split: 3, flop: 3, plate: 2, plink: 3, glass: 3, pane: 2, post: 2, trunk: 2, twigs: 2, rails: 2, grit: 2, rim: 3, cabin: 4, creak: 3 }, NAMES = Object.fromEntries(Object.entries(HITS).map(([k, n]) => [k, Array.from({ length: n }, (_, i) => k + i)])), lastOf = Object.fromEntries(Object.keys(HITS).map(k => [k, 0])), READY = [...Object.values(NAMES).flat(), 'cool', 'rasp', 'shriek', 'groan'];
  const pick = k => { const n = HITS[k]; return NAMES[k][lastOf[k] = (lastOf[k] + 1 + Math.floor(Math.random() * (n - 1))) % n]; }; // never the same one twice in a row
  const H = { n: 0, car: null, e: 0, t: -9, kerb: -9, stun: 0, hold: 0, ready: 0, c1: 0, c2: 0, hiss: 0, tick: 0, ticks: 0, pan: 0, sp: 0, sl: 0, city: 1, boil: 0, even: 1, lean: 1, leanT: 0 };
  function hitGraph(n) {
    n.hit = gain(1, n.lim); /* past the compressor, which would press the engine down a second time */ n.hx = gain(1); // hx: what goes to the walls and into the echo
    n.strips = Array.from({ length: 16 }, () => { const p = panner(n.hit), f = filt('lowpass', 9000, .5), g = gain(0, p.n), q = { s: null, f, g, p, end: 0, used: false }; f.connect(g); g.connect(n.hx); q.done = () => { q.used = true; }; plug(q); return q; });
    // scraping: surface -> what the body makes of it (two resonances that stay where they are) -> brightness, which goes with speed and pressure
    const p = n.scP = panner(n.hit), lp = filt('lowpass', 3000, .5), m = gain(1, lp), thin = gain(.35, m), a = filt('bandpass', 430, 1.1, m), b = filt('bandpass', 1280, 1.3, m), ga = gain(1.5, a), gb = gain(1.6, b), e = gain(.6, n.hx); n.scIn = gain(1); for (const x of [thin, ga, gb]) n.scIn.connect(x); lp.connect(p.n); lp.connect(e);
    n.scF = par(lp.frequency, 3000); n.rasp = new Loop('rasp', n.scIn); n.groan = new Loop('groan', lp); n.shriek = new Loop('shriek', lp);
    n.drP = panner(n.hit); { const f = filt('lowpass', 2100, .6, n.drP.n); n.drag = new Loop('rasp', f); n.dragS = new Loop('shriek', filt('lowpass', 5200, .5, n.drP.n)); } n.rim = new Loop('grind', n.car); n.rod = new Loop('rod', filt('lowpass', 2600, .6, n.car));
  }
  function plug(q) { if (q.s) { q.s.onended = null; q.s.disconnect(); } const s = q.s = A.createBufferSource(); s.connect(q.f); s.onended = q.done; q.used = false; q.end = 0; }
  function lay(name, g, lp, rate, pan, at) { // one layer. It starts with the next block of 128 samples, or `at` seconds later
    if (g < .004) return; const b = B[name]; if (!b) return; let q = null; for (const x of N.strips) if (!x.used && !x.end) { q = x; break; } if (!q) return; const t = now + at;
    q.end = t + b.duration / rate; q.s.buffer = b; q.s.playbackRate.setValueAtTime(rate, now); q.f.frequency.cancelScheduledValues(0); q.f.frequency.setValueAtTime(lp, now); q.g.gain.cancelScheduledValues(0); q.g.gain.setValueAtTime(g, now); if (q.p.pan) { q.p.n.pan.cancelScheduledValues(0); q.p.n.pan.setValueAtTime(pan, now); } q.s.start(t);
  }
  const side = (x, z, w) => { const dx = x - E.x, dz = z - E.z; return clamp((dx * E.rx + dz * E.rz) / Math.max(1, Math.hypot(dx, dz)), -1, 1) * w; };
  function knock(r) {
    const e = Math.min(22, Math.max(r.dv || 0, .55 * (r.v || 0))), w = r.what, kerb = w === 'kerb'; if (kerb) H.kerb = now; if (e < .06) return; const since = now - H.t; if (since < .10 && e < H.e * .8) return; // what comes on the heels of a harder one is part of it
    H.e = since < .5 ? Math.max(e, H.e * .5) : e; H.t = now;
    const In = E.inside, bum = r.side === 'front' || r.side === 'rear', pan = side(r.x, r.z, In ? .75 : .8), A_ = (e < 3.6 ? .255 * Math.pow(e / .22, .42) : .825 * Math.pow(Math.min(e, 18) / 3.6, .90)) * /* the ceiling of a phone is low: so the small ones are kept small, and from 25 mph on a crash grows longer and lower rather than louder */ (.94 + Math.random() * .12) * (In ? .92 : 1), hard = mix(e, .2, 6);
    // How deep it goes and how long it takes: from damage.js if the record says so, else by its rule: beyond b0 every metre of crush takes b1 more speed (docs/damage.md).
    const q = r.who, across = q && q.yaw !== undefined && Math.abs(r.nx * Math.sin(q.yaw) + r.nz * Math.cos(q.yaw)) < .6 ? 1 : 0, /* its flank */ v = Math.max(r.v || 0, e * .9) * (q ? .62 : 1), deep = r.give || Math.max(0, v - (bum ? 2.2 : 1.2)) / 26 * (w === 'pole' || w === 'tree' ? 1.6 : 1), last = .8 * (r.pulse || .09 + .05 * Math.min(1.1, deep)) /* after some four fifths of the push the metal is folded and springs back (PULSE in car.js) */, slow = clamp(.10 / last, .55, 1.35), fierce = mix(e, 2, 16);
    const lp = (In ? 800 + 1000 * hard : 3200 + 9000 * Math.sqrt(hard)) * (w === 'edge' ? .5 : 1), m = (k, a, f, rate, at) => lay(pick(k), A_ * a, Math.min(11500, f), rate * (.93 + Math.random() * .14), pan, at);
    // first of all the first touch: plastic on whatever it is, and above walking pace it splits
    if (kerb) m('rim', .95, lp * 1.3, 1, 0); else m('knock', (bum ? 1 : .5) * (1 + .7 * (1 - mix(e, .2, 1.6))) * (1 - .55 * mix(e, 3, 9)), lp, bum ? 1 : 1.12, 0);
    if (bum && !kerb && v > 2.4) m('split', .55 * mix(v, 2, 7), lp * 1.4, 1, .001 + .004 * Math.random());
    // the push goes through the whole car: the seat hears it first of all
    if (!kerb && e > .5) lay(pick('thud'), Math.min(.80, .072 * Math.pow(e, .92)) * (In ? 1.5 : 1), 900, .92 + .12 * Math.random() + .16 * (1 - fierce), 0, 0);
    m('body', (In ? .42 : .12) * (kerb ? .7 : 1), 2600, 1.04 - .10 * hard, 0);
    // what the thing answers
    if (w === 'pole') m('post', .95 * mix(e, .15, 1.2), lp * 1.4, 1, 0); else if (w === 'rail') m('rails', .60, lp * 1.3, 1, 0); else if (w === 'tree') { m('trunk', 1.05, lp, 1, 0); if (e > 1.2) m('twigs', .42 * mix(e, .8, 7), In ? 2200 : 9000, 1, .05); } else if (w === 'glass') m('pane', .75, lp, 1, 0); else if (w === 'wall') { m('grit', .75 * mix(e, .3, 3), lp * 1.2, 1, .002); if (e > 4) m('grit', .16 * mix(e, 4, 12) * (In ? .5 : 1), In ? 1800 : 7000, .62, last * .9); } /* dust and crumbs of plaster come down after it */
    else if (w === 'car') { m(across ? 'sheet' : 'knock', across ? .85 : .6, lp, across ? .92 : .88, .005 + .008 * Math.random()); if (across && e > 1) m('glass', .42 * mix(e, .8, 5), lp, .94, .016); } /* the other one is a hollow body too: its bumper, or the thin skin of its door */
    else if (w === 'van' || w === 'truck') m('sheet', .9, lp, w === 'van' ? .74 : .58, .007); else if (w === 'train') { m('post', .6, lp, .52, 0); m('sheet', .7, lp, .6, .004); }
    if (e > .3 && (!bum || kerb || w !== 'wall')) m('sheet', bum || kerb ? .40 * mix(e, 1.4, 5) : 1.05 * mix(e, .25, 1), lp, (bum ? 1 : 1.10) - .10 * hard, .001); // our own flank is one big tin
    // it folds, step by step, for as long as it takes; the other one at its own pace
    if (deep > .015 && !kerb) { m('crush', 1.6 * (w === 'tree' ? .6 : 1) * Math.pow(mix(deep, 0, .45), .4), lp, slow, .002); if (q || deep > .35) m('crush', (q ? .60 : .55 * mix(deep, .3, .8)) * Math.pow(mix(deep, 0, .4), .4), lp * .8, slow * (q ? .86 : .78), q ? last * (.35 + .25 * Math.random()) : last * .45); }
    const soft = w === 'tree' ? .45 : w === 'pole' ? .6 : 1; if (e > 5 && !kerb) m('wreck', 1.05 * soft * mix(e, 3.5, 13), lp * 1.1, slow * 1.05, 0);
    if (fierce > .45 && !kerb) { m('wreck', .50 * soft * fierce, lp * .45, .62, last * .30); m('crush', .30 * fierce, lp * .6, .60, last * .75); } // the faster, the longer it goes on, and the lower: engine, floor and frame come after the sheet
    if (e > .7) m('glass', (bum ? .16 : .42) * mix(e, .6, 4), In ? 2600 : lp, 1, .012 + .02 * Math.random()); // the windows shiver in their rubber
    if (In) lay(pick('cabin'), .05 + .22 * mix(e, .1, 4), 7000, .95 + Math.random() * .1, pan * .4, .004 + .06 * mix(e, 2, 8)); // what lay about in the car flies once the car has slowed, not before
    // for a moment the ear, and everybody's attention, are taken. The engine steps back, the city further, and it comes back slower
    const st = mix(e, 1.6, 8.5) * (kerb ? .4 : 1); if (st > H.stun) { H.stun = st; H.hold = .05 + .50 * st * st; }
    if (kerb) return; if (e > 2.6) { H.c1 = .50 + Math.random() * .2; H.c2 = e > 4 ? H.c1 + .55 + Math.random() * .4 : 0; H.pan = pan; } if (e > 6.5) { H.tick = 1.6 + Math.random(); H.ticks = 9; if (r.side === 'front') H.hiss = 6.5; }
  }
  // how much of the sound of sliding is grain, steel, plastic
  const RUB = { wall: [1, .10, .28], kerb: [.85, .5, .5], tree: [.9, .1, .1], glass: [.25, .1, .2], pole: [.6, .75, .75], rail: [.5, .75, .75], train: [.5, .75, .75], car: [.5, .22, .5], van: [.5, .22, .5], truck: [.5, .22, .5] };
  function contacts(dt, car, state) {
    const n = N; if (H.ready < READY.length && buf(READY[H.ready])) H.ready++; // hand the finished sounds to the sound engine one a frame, long before they are needed
    for (const q of n.strips) if (q.used || (q.end && now > q.end + .3)) { plug(q); break; }
    const K = car && car.knocks; if (car && car !== H.car) { H.car = car; H.n = K ? car.knock : 0; }
    let rough = 0, metal = 0, plast = 0, sl = 0, pan = 0, w = 0; if (K) {
      if (car.knock < H.n) H.n = car.knock; if (car.knock - H.n > 8) H.n = car.knock - 8; for (; H.n < car.knock; H.n++) if (state !== 'menu') knock(K[H.n % 8]);
      for (let i = 0; i < 8; i++) { const r = K[i], q = RUB[r.what], v = Math.abs(r.slide); if (!r.on || !q || v < .15 || r.dur < .03 || state === 'menu') continue;
        // friction noise grows with the .6th to 1.1th power of the speed, and with the root of the pressure
        const press = (.30 + .70 * Math.sqrt(mix(r.press, .05, 4))) * mix(r.press, 0, .08) * mix(v, .15, .9), g = Math.pow(v / 8, .62) * press, bum = r.side === 'front' || r.side === 'rear';
        rough += g * q[0]; metal += g * q[bum ? 1 : 2]; plast += press * Math.pow(v / 8, .5) * (r.what === 'glass' ? .9 : bum ? .75 : .35) * (1 - .5 * mix(v, 6, 16)); if (g > w) { w = g; sl = v; pan = side(r.x, r.z, .8); } } }
    const on = w > 0, tc = on ? .025 : .035, In = E.inside; if (on) { H.sl = sl; if (n.scP.pan) set(n.scP.pan, pan, .04); set(n.scF, (In ? 900 : 1800) + (In ? 1700 : 7000) * Math.pow(mix(sl, 0, 16), .7), .04); } if (on) { if ((H.leanT -= dt) < 0) { H.leanT = .03 + Math.random() * .16; H.lean = .55 + Math.random() * .75; } H.even += (H.lean - H.even) * Math.min(1, dt * 22); } /* no wall is even: the car leans on it now more, now less */ const v = H.sl; H.sp = on ? Math.min(1, w) : 0;
    n.rasp.set(Math.min(1.05, rough) * .74 * H.even, clamp(Math.pow(clamp(v, .1, 22) / 10, .72), .10, 1.7), tc); n.shriek.set(Math.min(1.3, metal) * .66 * H.even * mix(v, .5, 4), .90 + .16 * mix(v, 1, 14), tc); n.groan.set(Math.min(1.2, plast) * 1.05, .72 + .55 * mix(v, .2, 9), tc);
    // the moment after
    if (H.hold > 0) H.hold -= dt; else H.stun *= Math.exp(-dt / (.20 + .40 * H.stun)); if (H.stun < .003) H.stun = 0; const s = H.stun; set(n.cd, Math.pow(10, -(11 * s + 3 * H.sp * (1 - s)) / 20), H.hold > 0 ? .012 : .06); H.city = 1 - .68 * s;
    const still = car && Math.abs(car.speed) < 4; if (H.c1 > 0 && (H.c1 -= dt) <= 0 && still) lay(pick('creak'), .055 * (In ? 1.2 : 1), 4200, .92 + Math.random() * .2, H.pan * .5, 0); if (H.c2 > 0 && (H.c2 -= dt) <= 0 && still) lay(pick('creak'), .035 * (In ? 1.2 : 1), 3400, .80 + Math.random() * .15, H.pan * .3, 0);
    if (H.ticks > 0 && (H.tick -= dt) <= 0) { H.ticks--; H.tick = .35 + Math.pow(Math.random(), 1.6) * 1.9 + (9 - H.ticks) * .12; if (still) lay('cool', .030 * (.5 + Math.random() * .5), In ? 2500 : 9000, .86 + Math.random() * .3, .1, 0); }
    // coolant: as much hiss as smoke.js shows steam at the bumper; without it, by the clock
    const steam = typeof Smoke !== 'undefined' ? Math.max(Smoke.steam || 0, Smoke.boil || 0) /* boil: from the damage of the car, steam: without it */ : undefined; let hs = 0; if (steam !== undefined) hs = steam; else if (H.hiss > 0) { H.hiss = still ? H.hiss - dt : 0; const t = 6.5 - H.hiss; hs = mix(t, .3, 1.3) * Math.exp(-Math.max(0, t - 1.3) / 2.1) * mix(H.hiss, 0, .5); }
    if (hs > .02 && !H.boil) H.boil = now; else if (hs <= .02) H.boil = 0; const gush = hs > .004 ? .30 + .70 * Math.exp(-(now - H.boil) / 4) : 0; // it bursts out, then less and less presses behind it; it spits when little is left
    set(n.leak.g, hs > .004 ? .56 * Math.sqrt(hs) * gush * (In ? .30 : 1) * (.92 + .06 * me.o[1] + .20 * (1 - gush) * me.o[2]) : 0, .05); set(n.leak.f, 2300 + 1900 * gush * hs + 250 * me.o[1], .06);
  }

  // ============================================================ a car that breaks
  // debris.js hands over whatever Damage.on tells, with its place: hear(). What goes on for longer (a flat tyre, a rim on the road, something dragged, a loose cover, a sick engine, an open
  // window) is read off the damage of the player's car once a picture: ailing(). The first blow itself is made above, from car.knocks: here comes only what breaks and falls after it.
  const K_ = { drag: 0, dragV: 0, steel: 0, dragX: 0, dragZ: 0, late: {}, turn: [0, 0, 0, 0], rattle: 0, drip: 2, miss: -1, cut: 0 };
  const spaced = (k, s) => { if (now - (K_.late[k] ?? -9) < s) return false; K_.late[k] = now; return true; };
  const lastPick = {}, pickOf = (name, n) => name + (lastPick[name] = ((lastPick[name] || 0) + 1 + Math.floor(Math.random() * (n - 1 || 1))) % n);
  function hear(kind, D, e, x, z) {
    if (!awake()) return; now = A.currentTime; const o = place(x, z), far = 6 / Math.max(6, o.d); if (o.d > 90) return;
    const In = E.inside && o.d < 4, tin = In ? .72 : E.inside ? .45 : 1, lp = Math.min(In ? (K_.open ? 9000 : 2600) : 15000, airF(o.d, o.back, 0)), P = (g, more) => ({ g: g * far * tin, pan: o.pan, lp, bus: N.hit, rev: .22, at: o.d / SPEED, rate: .94 + Math.random() * .12, keep: 1, ...more });
    if (kind === 'glass' && e.pane > 0 && spaced('glass', .08)) shot(pickOf('crumbs', 2), P(.62, { keep: 1, at: o.d / SPEED + .012 + .035 * Math.random() }));
    else if (kind === 'glass' && spaced('screen', .3)) shot(pickOf('clack', 3), P(.20 * Math.min(1, .4 + e.much), { rate: 1.7 })); // the windscreen gives one dull crack, it does not fall
    else if (kind === 'drop') { const n = Damage.PARTS[e.part] || ''; if (/^(lamp|mirror)/.test(n) && spaced(n, .1)) { const at = o.d / SPEED + .010 + .040 * Math.random(); shot(pickOf('bits', 2), P(.26, { at, rate: .9 + Math.random() * .3 })); if (spaced('lens', .03)) shot(pickOf('split', 3), P(.24, { at, rate: 1.25 + Math.random() * .3 })); } } // a lamp bursts a moment after the bumper; the part itself is heard where and when it lands: fallen()
    else if (kind === 'burst') { if (e.much > .2 && spaced('burst', .1)) shot('blowout', P(.80, { keep: 1 })); else if (spaced('strip', .15)) shot(pickOf('slap', 3), P(.30, { rate: .8 })); }
    else if (kind === 'crunch' && e.what === 'part' && spaced('over', .1)) { shot(pickOf('clack', 3), P(.30)); shot(pickOf('bits', 2), P(.12)); } // a wheel over something that lay there
    else if (kind === 'drag') { K_.drag = .30; K_.dragV = Math.abs(e.slide); K_.steel = Damage.PARTS[e.part] === 'exhaust' ? 1 : 0; K_.dragX = x; K_.dragZ = z; } // other people's; the player's own is read off its state
  }
  // What came off flies, lands, hops, slides and lies still as damage.js reckons it. A fall that turns round between two pictures is a landing, as loud as it was fast; what slides scrapes for as long as it slides
  const FELL = { id: new Int32Array(24), vy: new Float32Array(24), wait: new Float32Array(24) };
  function fallen(dt) {
    const L = typeof Damage !== 'undefined' && Damage.loose; if (!L) return; let best = 0;
    for (let i = 0; i < L.length && i < 24; i++) {
      const o = L[i]; if (FELL.id[i] !== o.id) { FELL.id[i] = o.id; FELL.vy[i] = o.v[1]; FELL.wait[i] = 0; } if (!o.on || o.rest) { FELL.vy[i] = 0; continue; }
      const vy = o.v[1], blow = vy - (FELL.vy[i] - 9.81 * dt); FELL.vy[i] = vy; FELL.wait[i] -= dt; const x = o.p[0], z = o.p[2]; if (Math.hypot(x - E.x, z - E.z) > 60) continue; const n = Damage.PARTS[o.part] || '', small = o.m < 3, steel = /^(door|bonnet|lid|wing|exhaust|plate)/.test(n), v = Math.hypot(o.v[0], o.v[2]);
      if (blow > .7 && FELL.wait[i] <= 0) { FELL.wait[i] = .045; const p = place(x, z); shot(pickOf(small ? 'plink' : steel ? 'plate' : 'flop', small || !steel ? 3 : 2), { g: Math.min(.7, (small ? .15 : .21) * Math.pow(blow, .8) * Math.pow(o.m / (small ? 2 : 5), .25)) * 6 / Math.max(6, p.d) * (E.inside ? .5 : 1), rate: (n.startsWith('plate') ? 1.5 : 1) * (.88 + Math.random() * .24), pan: p.pan, lp: Math.min(E.inside ? 2600 : 13000, airF(p.d, p.back, 0)), bus: N.hit, rev: .25, at: p.d / SPEED, keep: 1 }); }
      const slip = v > .5 && Math.abs(vy) < .6 ? v * Math.min(1, o.m / 4) : 0; if (slip > best) { best = slip; if (K_.drag < .05) { K_.drag = .05; K_.dragV = v * (small ? .5 : 1); K_.steel = steel ? 1 : 0; K_.dragX = x; K_.dragZ = z; } }
    }
  }
  function ailing(dt, car, state) {
    const n = N, D = car && car.D, on = !!D && !D.whole && state !== 'menu', In = E.inside ? .75 : 1, v = car ? Math.abs(car.speed) : 0; if (typeof Debris !== 'undefined' && Debris.hear !== hear) Debris.hear = hear;
    if (state !== 'menu') fallen(dt);
    // what hangs down and is dragged: plastic hums and scrapes low, steel sings
    if (on && v > .5) { const Q = Damage.P, tail = D.part[Q.exhaust] === 2; if (tail || D.part[Q.bumperF] === 2 || D.part[Q.bumperR] === 2) { K_.drag = .1; K_.dragV = v; K_.steel = tail ? 1 : 0; const f = D.part[Q.bumperF] === 2 && !tail ? 2 : -2; K_.dragX = car.p[0] - Math.sin(car.yaw) * f; K_.dragZ = car.p[2] - Math.cos(car.yaw) * f; } }
    K_.drag -= dt; const d = K_.drag > 0 ? mix(K_.dragV, .5, 14) : 0; let near = 0; if (d) { const o = place(K_.dragX, K_.dragZ); near = 6 / Math.max(6, o.d); if (n.drP.pan) set(n.drP.pan, o.pan, .05); }
    n.drag.set(d ? near * In * (K_.steel ? .10 : .30) * Math.pow(d, .6) : 0, .55 + .5 * d, .05); n.dragS.set(d && K_.steel ? near * In * .26 * Math.pow(d, .7) : 0, .9 + .3 * d, .05);
    if (!on) { n.rim.set(0, 1, .05); n.rod.set(0, 1, .05); K_.miss = -1; K_.open = 0; return; }
    let rim = 0; for (let i = 0; i < 4; i++) {
      const w = car.wheels[i], b = D.wheel[i], t = Math.floor(w.spin / TAU * (v > 9 ? .5 : 1)); if (t === K_.turn[i]) { if (b.shred >= 1 && w.on) rim = 1; continue; } K_.turn[i] = t; if (b.shred >= 1 && w.on) rim = 1;
      if (b.air < .35 && b.shred < 1 && w.on && v > .5) shot(pickOf('slap', 3), { g: .30 * (1 - b.air / .35) * (.35 + .65 * mix(v, 1, 9)) * In * (w.front ? 1 : .8), rate: .86 + .02 * v + Math.random() * .06, pan: Math.sign(w.x) * .4, bus: n.car, lp: E.inside ? 1500 : 6000 }); // once a turn, fast ones every other time: more would only be noise
    }
    n.rim.set(rim ? .34 * In * Math.pow(mix(v, .4, 14), .6) : 0, .62 + .5 * mix(v, 0, 16), .04);
    // what has come loose taps at every bump
    let loose = 0; for (let i = 0; i < D.part.length; i++) if (D.part[i] === 1 || D.part[i] === 2) loose += D.part[i]; let hop = 0; for (const w of car.wheels) hop = Math.max(hop, w.jolt || 0); K_.rattle -= dt * (1 + 5 * hop + v * .10);
    if (loose && v > 1 && K_.rattle < 0) { K_.rattle = .25 + Math.random() * 1.5; shot(pickOf('rattle', 3), { g: Math.min(.22, .06 + .02 * loose) * (.5 + hop) * In, rate: .85 + Math.random() * .35, pan: rn() * .5, bus: n.car, lp: 5200 }); }
    // the engine: a beat left out (player() cuts it, see K_.cut) with a soft bang in the pipe, and bearings that knock
    if (car.misfires !== undefined) { if (K_.miss >= 0 && car.misfires > K_.miss) { K_.cut = .055; if (Math.random() < .35) shot(pickOf('pop', 3), { g: .10 * In, rate: .6 + Math.random() * .2, at: .05, bus: n.car, rev: .2 }); } K_.miss = car.misfires; }
    const kn = car.run ? D.engine.knock || 0 : 0; n.rod.set(kn > .03 ? .26 * Math.sqrt(kn) * In : 0, clamp((car.rpm || 780) / 960, .7, 3.2), .06);
    // water drips from the front once the car stands and all is quiet
    if (v < .5 && D.leak.water > 0 && D.engine.water > .02 && (K_.drip -= dt) < 0) { K_.drip = .25 + Math.random() * .9; shot('drip', { g: .030 * In, rate: .8 + Math.random() * .5, pan: rn() * .2, bus: n.car }); }
    K_.open = (D.glass[1] >= 1 ? .5 : 0) + (D.glass[2] >= 1 ? 1 : 0) + (D.glass[3] >= 1 ? 1 : 0); // open windows: the wind is in the car
  }

  // Others, at their place. Sim calls these, if they are there: a horn ('tap', 'two', 'long', 'panic', 'chirp'), an alarm (horn in pulses while Sim.t - who.since runs), locked wheels (0..1, 0 at the end)
  const TOOT = { tap: .18, long: .9, panic: .9 }, awake = () => N && !muted && (A.state === 'running' || force);
  function onHorn(c, kind) {
    if (!awake() || Math.hypot(c.x - E.x, c.z - E.z) > 110) return; now = A.currentTime; if (kind === 'two') { toot(c, .15, 0); toot(c, .20, .27); return; } if (kind !== 'chirp') { toot(c, (TOOT[kind] || .3) * (.92 + Math.random() * .16), 0); return; }
    const o = place(c.x, c.z), oc = blocked(c.x, c.z), g = .16 * 6 / Math.max(6, o.d) * (1 - .55 * oc), lp = airF(o.d, o.back, oc); shot('horn2', { g, rate: 1.32, dur: .09, at: o.d / SPEED, pan: o.pan, lp, rev: .3, keep: 1 }); shot('horn2', { g, rate: 1.58, dur: .11, at: .13 + o.d / SPEED, pan: o.pan, lp, rev: .3, keep: 1 });
  }
  // A pushed car runs into the next one, a kerb or a post: the same layers as the player's own knocks, at its place, later and duller with the distance. One at a time
  let bumped = 0; function onBump(x, z, e, what) {
    if (!awake()) return; now = A.currentTime; const o = place(x, z); if (o.d > 90 || now - bumped < .09) return; bumped = now; const at = o.d / SPEED, oc = blocked(x, z), g = .62 * Math.pow(Math.min(e, 9), .5) * 5 / Math.max(5, o.d) * (1 - .55 * oc) * (E.inside ? .7 : 1), lp = Math.min(airF(o.d, o.back, oc), 2600 + 1500 * e), p = o.pan;
    if (what === 'kerb') { lay(pick('rim'), g * .8, lp, .95, p, at); return; } lay(pick('knock'), g * .8, lp, .9, p, at); if (e > .8) lay(pick(what === 'pole' ? 'post' : 'sheet'), g * .7 * mix(e, .8, 4), lp, .92, p, at + .002); if (e > 2.2) lay(pick('crush'), g * .6 * mix(e, 2, 6), lp, 1.04, p, at + .004); if (e > 2.8) lay(pick('glass'), g * .3, lp, 1, p, at + .02);
  }
  function onAlarm(s, on) { if (N) { const a = N.alarm; if (on) a.who = s; else if (a.who === s) a.who = null; } }
  function onSkid(c, k) { if (N) { const q = N.skid; if (q.who === c || (k > 0 && (!q.who || k > q.k * 1.3))) { q.who = k > 0 ? c : null; q.k = k; } } }
  function others(dt) {
    const S = sim(); if (!S) return; if (S.onHorn !== onHorn) { S.onHorn = onHorn; S.onAlarm = onAlarm; S.onSkid = onSkid; S.onBump = onBump; }
    for (let i = 0; i < 2; i++) { const v = i ? N.skid : N.alarm, c = v.who; if (!c) { v.l.set(0, 1, .02); v.occ = 0; continue; } const o = place(c.x, c.z); if (turn % 10 === 7 + i) v.occT = blocked(c.x, c.z); v.occ = (v.occ || 0) + ((v.occT || 0) - (v.occ || 0)) * Math.min(1, dt * 4); const near = 6 / Math.max(6, o.d) * (1 - mix(o.d, 80, 120)) * (1 - .6 * v.occ); if (v.p.pan) set(v.p.pan, o.pan, .05); set(v.air, airF(o.d, o.back, v.occ), .1);
      if (i) v.l.set(near * .26 * Math.min(1, v.k), .93 + .10 * v.k, .03); else v.l.set(((S.t || 0) - (c.since || 0)) % .9 < .45 ? near * .20 : 0, 1.09, .012); }
    if (S.cries && S.cry !== undefined) { if (H.cry === undefined || S.cry < H.cry || S.cry - H.cry > 4) H.cry = S.cry; for (; H.cry < S.cry; H.cry++) { const q = S.cries[H.cry % 4]; if (q) Sound.play(q.kind === 'land' ? 'land' : 'hey', q.g === undefined ? 1 : q.g, q); } }
  }

  // ============================================================ per frame
  const AIR = 4.2, PUFF = .175 /* rms of the loops of the shut throttle, both banks as one */, drift = (k, T, dt) => { const o = me.o, a = Math.min(1, dt / T); o[k] = clamp(o[k] * (1 - a) + Math.sqrt(a * 2) * rn() * 1.22, -2.4, 2.4); }; // a value that wanders about 0, one wide, and forgets itself after T seconds
  const ON = SIX.slice(0, 4).map(q => q[1]), OFF = SIX.slice(4).map(q => q[1]);
  function facade(x, z, dx, dz) { // metres from the car to the first wall in this direction, 99 if there is none within 40
    const C = city(); let best = 99; for (const s of [8, 26]) { if (best < 99) break; C.near(x + dx * s, z + dz * s, w => { const ex = w[2] - w[0], ez = w[3] - w[1], q = dx * ez - dz * ex; if (Math.abs(q) < 1e-6) return; const t = ((w[0] - x) * ez - (w[1] - z) * ex) / q, k = ((w[0] - x) * dz - (w[1] - z) * dx) / q; if (t > 1 && t < best && t < 40 && k >= 0 && k <= 1) best = t; }); } return best;
  }
  // where there is paint on the road, kept as one bit per half metre. Read from the map while it is still in memory (it is let go once loading is over)
  // the ramps to the bridge run over Bryant Street: points along their middle, for the sound that is caught beneath
  let decks = [], under = 0; const roofed = () => { let m = 99; for (const q of decks) m = Math.min(m, Math.hypot(q[0] - E.x, q[1] - E.z) - q[2]); return 1 - mix(m, 0, 9); };
  let lie = null; function survey() {
    const C = city(), d = C && C.d; if (lie || !d || !d.mk || !d.play) return; const [x0, x1, z0, z1] = d.play, w = Math.ceil((x1 - x0) * 2) + 8, h = Math.ceil((z1 - z0) * 2) + 8, bit = new Uint8Array(w * h + 7 >> 3); lie = { x0, z0, w, h, bit };
    for (const F of d.fwy || []) for (let i = 3; i + 1 < F.length; i += 2) { const x = F[i] / 100, z = F[i + 1] / 100; if (x > 370 && x < x1 && z > z0 - 12) decks.push([x, z, F[1] / 200]); }
    const put = (x, z) => { const i = Math.round((x - x0) * 2) + Math.round((z - z0) * 2) * w; if (x > x0 && x < x1 && z > z0 && z < z1) bit[i >> 3] |= 1 << (i & 7); }, M = d.mk;
    for (let i = 0; i + 8 < M.length; i += 9) { const p = k => M[i + k] / 100, ax = p(1), az = p(2), bx = p(3), bz = p(4), dx = p(7) - ax, dz = p(8) - az, n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2) + 1, m = Math.ceil(Math.hypot(dx, dz) * 2) + 1; if (n * m > 4000) continue; for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) put(ax + (bx - ax) * a / n + dx * b / m, az + (bz - az) * a / n + dz * b / m); }
  }
  function paint(x, z, yaw, v) { // is a front or rear wheel on paint?
    if (!lie || v < .3) return 0; const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b] of FOUR) { const i = Math.round((x + a * c + b * s - lie.x0) * 2) + Math.round((z - a * s + b * c - lie.z0) * 2) * lie.w; if (i >= 0 && i < lie.w * lie.h && lie.bit[i >> 3] >> (i & 7) & 1) return 1; } return 0;
  }
  const dot = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; }, grain = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j; return lerp(lerp(dot(i, j), dot(i + 1, j), a), lerp(dot(i, j + 1), dot(i + 1, j + 1), a), b); }; // -1..1, fixed to the ground
  const FOUR = [[-.8, -1.5], [.8, -1.5], [-.8, .9], [.8, .9]];
  const ROOF = .0080, GLASS = .0053, DROP = .030, WIPE = .016, HORN_FAR = .022; // rain on the car, the wiper, the horns in the fog
  const HORN = .23, me = { v: 0, a: 0, x: 0, z: 0, gust: 0, gt: 0, o: [0, 0, 0, 0], far: [0, 1, 2].map(k => ({ t: -k * 3, d: 5, g: .6 })), jolt: [1, 1, 1, 1], rest: [0, 0, 0, 0], on: [0, 0, 0, 0] };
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
      if (car && car.stops !== me.stops) { me.stops = car.stops; me.tink = 1.1; if (drv && car.out < .3) shot(pickOf('pop', 3), { g: .035 * tin, rate: .62, bus: n.car, rev: .2 }); }
      if (drv && car && !runs && car.out < 60 && me.hot && (me.tink -= dt) < 0) { me.tink = (.22 + car.out * .055) * (.35 + Math.random() * 1.5); shot('tick', { g: (.028 + .040 * Math.random()) * Math.exp(-car.out / 28) * (E.inside ? .35 : 1), rate: 1.5 + Math.random() * 1.3, pan: rn() * .5, bus: n.car, rev: .1 }); }

      const bark = car && car.flare ? clamp((car.flare - 250) / 1300, 0, 1) * (me.start < 1.2 ? 1 : 0) : 0;
      const ld0 = me.lq || 0, shifted = drv && car && car.shift !== me.sh && me.sh !== undefined, down = car && car.cog < me.cg; const hard = car && car.hard !== undefined ? car.hard : ld0; if (shifted && v > 2) { if (down) { me.blip = .17; me.blow = clamp(Math.max(hard, brk ? .35 + .5 * (car.br || 0) : 0, .15), 0, 1); } else if (hard > .25) me.snap = .16; } /* a light shift slides over without a sound of its own; a hard one takes the spark away, a downshift gets its burst of gas */ me.blip = Math.max(0, (me.blip || 0) - dt); me.snap = Math.max(0, (me.snap || 0) - dt);
      const n0 = car && car.rpm !== undefined ? car.rpm : 780, blip = me.blip > 0 ? Math.sin(Math.PI * me.blip / .17) * me.blow : 0; me.wob = (me.wob || 0) + dt; drift(0, .55, dt); drift(1, .10, dt); drift(2, .22, dt); const slow = me.o[0], quick = me.o[1], hunt = slow + .5 * quick; // never quite steady: three wanderers of their own, slow, quick and between; no two seconds alike
      const rpm = Math.max(runs ? 700 : 60, n0) + blip * (300 + n0 * .09) + (n0 < 950 ? 9 * slow + 6 * quick : n0 * (.0022 * slow + .0011 * quick)), ld = car ? runs ? Math.max(car.load || 0, bark * .85, blip * .85, .10 * (car.cold || 0)) : 0 : 0, T_ = me.wob * 13 % 1, cut = me.snap > .09 || (car && car.limit && T_ < .42) || (car && car.launch > .9 && T_ * 1.7 % 1 < .3) || (K_.cut -= dt) > 0 ? 1 : 0, /* the clutches change hands; the limiter and the launch control take the spark away in between */ hi = mix(rpm, 1000, 7000);
      me.lq = (me.lq || 0) + (ld - (me.lq || 0)) * Math.min(1, dt * 16); const lq = me.lq, idle = 1 - mix(rpm, 950, 1500), pull = Math.max(Math.pow(lq, .6), idle * .8); // idling is a light load, not a closed throttle on the move
      if (!runs && car.out > 1 && !car.crank) { set(n.exV, 0, .02); set(n.inV, 0, .02); n.six.stop(); /* out: nothing to work out either */ } else if (drv && n.six.run(rpm)) {
        const sharp = rpm * (.72 + .56 * Math.pow(lq, .7)) * (1 + .06 * me.o[2]); /* the same revs pushed harder: steeper pulses, so the loop of a faster engine joins in */ const share = (list, k0, amt, at) => { let i = 0; while (i < list.length - 2 && at > list[i + 1]) i++; const x = clamp(Math.log(at / list[i]) / Math.log(list[i + 1] / list[i]), 0, 1); for (let k = 0; k < list.length; k++) set(n.six.v[k0 + k].w, amt * (k === i ? 1 - x : k === i + 1 ? x : 0), .025); };
        const off = (1 - pull) * (.34 + .36 * mix(rpm, 1500, 4500)); share(ON, 0, pull, sharp); share(OFF, 4, off, rpm);
        // Foot off above idling speed the fuel is cut: nothing burns, the engine only pumps air, and its hiss streams instead of coming in puffs. As much hiss as before: what the puffs lose the stream gets. .15 left for the valves is assumed. data/out_engine_overrun.md
        const puffs = 1 - .85 * (1 - mix(lq, 0, .05)) * (1 - idle); set(n.airP, puffs, .05); set(n.airS, PUFF * off * Math.sqrt(1 - puffs * puffs), .05);
        // loudness climbs all the way to the red line, and with the pedal: that is what makes one want to pull through
        const re = mix(rpm, 750, 7300), after = cut || me.snap <= 0 ? 0 : me.snap / .09, vol = Math.pow(10, (-21 + (4.5 + 3 * (car && car.cold || 0)) * idle + 2.5 * (1 - mix(rpm, 1500, 3200)) * mix(lq, 0, .08) * (1 - .8 * lq) * (1 - idle) + 6.5 * re + Math.pow(lq, .65) * (10 + 2.5 * re) + 6 * (1 - idle) * (1 - mix(lq, 0, .7)) /* the flaps of the sport exhaust stand open at a light foot too */ + 2 * (car && car.vividly || 0) * (1 - idle) * (1 - .7 * lq)) / 20) * (runs ? 1 : .8 * mix(n0, 120, 560)) * me.in * (1 + .045 * slow + .05 * quick) * (cut ? .14 : 1 + .30 * after * lq) * (E.inside ? .70 : 1); set(n.exV, vol, cut ? .007 : after ? .012 : .04);
        set(n.airG, AIR * (.38 + .47 * idle + .64 * Math.pow(lq, .5)) * (E.inside ? (.19 + .12 * lq) * (1 - .65 * idle) : (E.front ? .7 : 1) * (1 - .58 * idle)), .05); set(n.airF, 2500 + 1300 * hi + 500 * lq, .06); set(n.airT, .10 + .3 * idle, .1);
        const dr = .13 + lq * (.33 + .30 * hi); set(n.exP, dr, .04); set(n.exQ, .30 / Math.pow(dr, .72), .04); // the harder it works the more it overdrives, at about the same loudness
        set(n.exF, (E.inside ? .40 : E.front ? .6 : 1) * (cut ? .35 : 1) * (620 + 380 * idle + 900 * hi + Math.pow(lq, .7) * (1900 + 7800 * hi)), cut ? .01 : .04); set(n.exR, .6 + 8 * Math.pow(lq, .8) * (1 - .8 * hi), .06); // the filter leans on its edge at low revs under load: that is the dry growl of the first half of the pedal
        const howl = (Math.pow(mix(rpm, 1800, 6600), 1.2) + .07 * mix(rpm, 1200, 2000)) * Math.pow(lq, 1.2); set(n.inV, me.in * howl * .85 * (E.inside ? 1.15 : 1) * (cut ? .15 : 1), cut ? .008 : .05); set(n.inF, 300 + 430 * mix(rpm, 2300, 7200), .05);
      } else if (!drv) { set(n.exV, 0, .05); set(n.inV, 0, .05); if (n.six.on && (me.halt = (me.halt || 0) + dt) > .6) { me.halt = 0; n.six.stop(); } }
      // the street answers: how far the walls are on each side, one look every few frames
      if (car && W && W.near) { const i = me.look = ((me.look || 0) + 1) % 12; if (i === 0 || i === 6) n.wall[i ? 1 : 0].d = facade(px, pz, i ? Math.cos(yaw) : -Math.cos(yaw), i ? -Math.sin(yaw) : Math.sin(yaw)); const r = E.inside ? 6 : clamp(Math.hypot(E.x - px, E.z - pz), 3, 12), late = d => clamp((Math.hypot(2 * d, r) - r) / SPEED, .006, .24); /* the wall is a mirror: the echo comes from as far behind it as the car stands before it, and it is late only by what that way is longer than the straight one */ for (const q of n.wall) { // the next house stands further back: this echo dies, and the new one begins from there. A delay that slid across would bend its pitch and whistle
          if (q.mute > 0) { if ((q.mute -= dt) <= 0) { q.at = q.d; q.t.v = q.off + late(q.d); q.t.p.cancelScheduledValues(now); q.t.p.setValueAtTime(q.t.v, now); } } else if (Math.abs(q.d - q.at) > .8 && (q.d < 40 || q.at < 40)) q.mute = .12; else if (q.d < 40) set(q.t, q.off + late(q.d), .35);
          set(q.g, q.mute <= 0 && q.at < 40 ? Math.min(.42, .905 * r / Math.hypot(2 * q.at, r)) /* 18 % of the sound stays in the front */ * (1 - mix(q.at, 28, 40)) * (E.inside ? .3 : 1) : 0, q.mute > 0 ? .02 : .12); } me.narrow = 2 - mix(n.wall[0].d, 7, 34) - mix(n.wall[1].d, 7, 34); }
      // turbo: a motor on the shaft spins it up in well under a second, and it coasts down slower than the boost goes
      const bo = drv && car ? car.boost || 0 : 0, was = me.tb || 0, goal = Math.max(bo * (.62 + .38 * hi), drv ? .30 * hi : 0); me.tb = was + (goal - was) * Math.min(1, dt * (goal > was ? 9 : 1.6)); const up = Math.max(clamp((me.tb - was) / Math.max(dt, .004) * .5, 0, 1), drv && car && ld > .5 ? .8 * (car.lag || 0) : 0);
      n.turbo.set(me.tb > .12 ? (.0045 * me.tb * me.tb + .0170 * up) * (1 + .3 * hunt) * (E.inside ? 1.1 : 1) : 0, (480 + me.tb * 1600) * (1 + .004 * hunt), .06); set(n.spool.g, (.020 * bo * bo + .020 * up) * tin, .06); set(n.spool.f, 1300 + me.tb * 2600, .06);
      // gearbox: the motor in it sings with the revs, the gears with the road, clearest when the engine is quiet
      const hy = drv && car && car.hyb && v > .4 ? car.hyb : 0; n.motor.set(Math.abs(hy) > .04 ? (hy > 0 ? .013 : .017) * Math.abs(hy) * (E.inside ? .85 : 1) : 0, Math.max(60, rpm / 60 * 16), .05);
      n.gear.set(drv ? mix(v, 1, 9) * (1 - .5 * mix(v, 18, 40)) * (.0012 + .0028 * mix(-(car ? car.accel || 0 : 0), .4, 3)) * (E.inside ? 1.1 : 1) * (1 + .25 * hunt) : 0, Math.max(40, v * 47), .07);
      if (drv && car) {
        if (shifted && v > 2) { if (hard > .1) shot(pickOf('thump', 3), { g: .012 + .085 * hard, rate: 1.5, bus: n.car }); if (!down && hard > .3) shot(pickOf(hard > .7 ? 'crack' : 'pop', 3), { g: (.05 + .22 * hi) * hard * tin, at: .062, rate: .9 + Math.random() * .16, pan: rn() * .1, rev: .35, bus: n.car }); }
        if (ld < .2 && me.pulled > .4) { me.pulled = 0; if ((me.bo || 0) > .28) shot('sigh', { g: .095 * me.bo * tin, rate: .92 + Math.random() * .16, bus: n.car, rev: .2 }); } else if (ld > .4) me.pulled = ld;
        if (car.pop !== me.pop) { if (me.pop !== undefined && me.late <= 0) { const o = clamp(car.overrun || 0, 0, 1), z = Math.random(), P = { rate: .74 + Math.random() * .34, pan: rn() * .25, bus: n.car, rev: .35 }; // fuel that lights late in the hot pipes: mostly small and in runs, now and then a real one; they die away with the revs
            if (z < .5) { P.g = (.14 + .30 * o) * tin * (.6 + .8 * Math.random()); shot(pickOf('gurgle', 3), P); me.late = .10 + .2 * Math.random(); } else { P.g = Math.min(.62, (.12 + .24 * o) * Math.exp(.8 * (rn() + rn()))) * tin; shot(pickOf(z < .82 ? 'pop' : 'crack', 3), P); me.late = .02 + .06 * Math.random(); } } me.pop = car.pop; } me.late = (me.late || 0) - dt;
        me.bo = Math.max(bo, (me.bo || 0) - dt * 2); }
      if (car) { me.sh = car.shift; me.cg = car.cog; } }
    // The road under the wheels. Its noise lies around 1 kHz and grows with the 1.4th power of the speed; what lies there decides the rest
    const W4 = car && car.wheels, sf = W4 && v > .1 ? W4[0].srf || W4[3].srf || 0 : 0, u = v / 13.4, air = car && car.on === 0 ? .15 : 1, grass = sf === 2, stone = sf === 4, skid = car ? clamp(car.skid || 0, 0, 1) * mix(v, 1, 5) : 0, lay = paint(px, pz, yaw, v);
    // No two metres of a street are alike: patches of old and new asphalt some ten metres long, and what lies between them. It belongs to the place: who comes by again hears it again
    const patch = v > .2 ? grain(px / 9, pz / 9) : 0, small = v > .2 ? grain(px / 1.7 + 31, pz / 1.7) : 0, coarse = 1 + .26 * patch + .16 * small;
    // All of it lies well below the engine, as for a driver with the exhaust open and an ear for it: some 8 dB less than a microphone would find (data/out_sound_mix_phys.md), and up to 5 dB less again while the engine works.
    // It gives way within a sixth of a second and comes back slowly, so that a shift or a trembling thumb does not make it breathe. How it grows with speed and ground stays the same
    const work = on ? Math.pow(me.lq || 0, .6) : 0; me.bow = (me.bow || 0) + (work - (me.bow || 0)) * Math.min(1, dt * (work > (me.bow || 0) ? 6 : 1.6)); const low = .40 * (1 - .44 * me.bow);
    set(n.roar.g, low * (E.inside ? .95 : .14) * air * .20 * Math.pow(u, 1.35) * (grass || stone ? 1.5 : sf ? 1.15 : 1) * coarse / (1 + .20 * u), .05); set(n.roar.f, grass ? 120 : E.inside ? 218 : 185 + v * 3, .1); set(n.roarQ, E.inside ? 1.5 : .55, .1); // from the seat one hears the air inside the tyres ring, near 220 Hz at any speed
    set(n.hum.g, low * .85 * tin * air * (grass || stone ? 0 : 1) * (E.inside ? .7 : 1) * .30 * Math.pow(u, 1.2) / (1 + .35 * u), .07); set(n.hum.f, Math.max(60, v * 30), .06); // the tread blocks: one every 33 mm of road, so their hum climbs with the speed
    // Water escaping from the tread adds a bright hiss. Each axle passes through the same wet patch a moment apart.
    const mapped = car && car.w && typeof car.w.wet === 'function';
    const water = mapped && W4 && W4.length === 4 ? ((W4[0].wet || 0) + (W4[1].wet || 0) + (W4[2].wet || 0) + (W4[3].wet || 0)) * .25 : 0;
    const speed = mix(v, 1, 9), spray = water * speed;
    const wet = !mapped && typeof Weather !== 'undefined' ? clamp(Weather.wet || (Weather.name === 'fog' ? .22 : 0), 0, 1) : 0;
    // Outside on asphalt the extra sound is mostly above 1 kHz (data/out_wettyres.md). Keep the seat and other surfaces separate.
    const asphalt = !E.inside && !sf && !lay, film = mapped ? spray : wet * speed;
    const lift = asphalt ? .95 * film : .65 * wet + 1.65 * spray, bright = asphalt ? 2.1 * film : .55 * wet + .74 * spray;
    set(n.hiss.g, low * tin * air * (E.inside ? .4 : 1) * .145 * Math.pow(u, 1.75) * (grass ? .8 : sf ? .85 : 1) * (lay ? .6 : 1) * (2 - coarse) * (1 + lift) / (1 + .15 * u), sky.tc); set(n.hiss.f, (grass ? 2700 : lay ? 1500 : sf === 3 ? 1250 : sf ? 760 : 930 + v * 5) * (1 - .22 * patch) * (1 + bright), sky.tc);
    n.setts.set(stone && v > .6 ? tin * air * .14 * (1 - .3 * me.bow) * Math.pow(clamp(v / 10, 0, 1.6), .8) : 0, Math.max(.1, v / 10), .06);
    me.gt -= dt; if (me.gt < 0) { me.gt = .5 + Math.random() * 1.6; me.gust = Math.random(); }
    // Flow through missing glass starts below the sealed cabin's wind threshold. Add its power on the same noise band, with slower growth above 80 km/h (data/out_cabinwind.md).
    let wind = Math.pow(v / 20, 2.6) * mix(v, 11, 21);
    if (E.inside && K_.open) {
      const rush = 4.1 * Math.min(1.6, K_.open) * (1 + .26 * Math.sin(now * 71)) * (v / 20) * Math.pow(Math.min(1, v / (80 / 3.6)), 1.4);
      wind = Math.sqrt(wind * wind + rush * rush);
    }
    set(n.wind.g, low * tin * .125 * wind * (1 + .16 * me.o[2] + .10 * me.o[1]), K_.open ? .03 : .15);
    set(n.wind.f, (330 + v * 16) * (1 + .10 * me.o[0] + .05 * me.o[2]), .08);
    { // What each tyre does: q is its slip against the slip where it holds best, both ways together. From two thirds of that on it sings, quietly and higher the nearer the limit is, so that the thumb knows; past it the tread blocks catch and let go, and it howls: narrow front tyres near 900 Hz,
      // the wide rear ones near 750, lower the harder they are pressed on the road. Each axle is heard from the side that carries the load
      const go = air < 1 ? 0 : mix(v + Math.abs(car && car.over || 0), 2.5, 6), A2 = me.ax = me.ax || [{ s: 0, l: 1, p: 0 }, { s: 0, l: 1, p: 0 }]; let most = 0;
      for (const k of [0, 1]) { let s = 0, l = 0, side = 0; if (W4) for (let i = k * 2; i < k * 2 + 2; i++) { const w = W4[i], c = w.on && w.srf !== 2 ? (.62 * Math.pow(mix(Math.abs(w.a || 0) / (w.best || .11), .55, 1.1), 2) + .38 * mix(w.q || 0, 1.15, 2.6)) * (w.srf === 5 ? .5 : w.srf === 4 ? .6 : 1) : 0, f = (w.load || 0) / 5000; s = Math.max(s, c * Math.min(1.15, .35 + .65 * f)); l += c * f; side += c * f * Math.sign(w.x); }
        const a = A2[k]; s *= go; a.s += (s - a.s) * Math.min(1, dt * (s > a.s ? 12 : 6)); if (l > .02) { a.l += (clamp(l, .5, 2.2) - a.l) * Math.min(1, dt * 8); a.p += (clamp(side / l, -1, 1) * .35 - a.p) * Math.min(1, dt * 6); } most = Math.max(most, a.s);
        (k ? n.squeal2 : n.squeal).set(Math.pow(a.s, 1.25) * (k ? .36 : .30) * (lay ? .5 : 1) * tin, ((k ? .86 : 1.03) + .10 * a.s + v * .002 + (k ? .004 * (car && car.over || 0) : 0) - .05 * (a.l - 1)) * (lay ? 1.2 : 1), .05); if (n.sqP[k]) set(n.sqP[k], a.p, .1); }
      const gee = car ? Math.min(1.3, Math.abs(car.gLat || 0)) : 0, wh = me.wh = (me.wh || 0) + (Math.pow(mix(gee, .62, 1.02), 1.5) * mix(v, 4, 8) * (grass ? 0 : 1) - (me.wh || 0)) * Math.min(1, dt * 8);
      // under hard braking the control lets the wheels go and catches them again some ten times a second: a chirping scrub
      const abs = car ? Math.max(car.abs || 0, .45 * (car.plow || 0) /* stability control works the brakes in strokes too */, brk > .7 && skid > .3 ? .6 : 0) * mix(v, 2, 7) : 0, beat = abs ? .55 + .45 * Math.sin((me.beat = (me.beat || 0) + dt * 68)) : 0;
      set(n.whis.g, tin * (.055 * wh + .12 * most + .10 * abs * beat + (grass ? skid * .18 : 0)), .02); set(n.whis.f, grass ? 900 : abs > .3 ? 1500 : 1050 + v * 12, .1);
      const st = car ? car.steer || 0 : 0, sr = Math.abs(st - (me.st || 0)) / Math.max(dt, .004); me.st = st; me.tw = (me.tw || 0) + (Math.min(1, sr / 1.6) - (me.tw || 0)) * Math.min(1, dt * 10); // at walking pace the wheels are turned against the road
      n.rub.set(grass || v > 5 ? 0 : tin * (1 - mix(v, 2.6, 5)) * (.055 * me.tw * (1 - .6 * mix(v, .5, 3)) + .040 * mix(Math.abs(st), .20, .5) * mix(v, .15, .9)), .75 + .25 * mix(v, 0, 3) + .15 * me.tw, .06); }
    { // The horn: the membranes need some thirty milliseconds to get going, a little flat and one after the other, and ring out as fast. A tap stays short and soft at the edges; held, the pair stands full in the street
      const want = on && input && input.horn; me.toot = want ? (me.toot || 0) + dt : me.toot > 0 && me.toot < .085 ? me.toot + dt : 0; const down = me.toot > 0; // even the shortest tap is a proper beep
      for (const k of [0, 1]) { const h = n.horn[k]; if (down && !me.horn) { h.stop(); h.go(1); if (h.src) { const t = now + k * .009, p = h.out.gain, r = h.src.playbackRate; p.cancelScheduledValues(now); p.setValueAtTime(0, t); p.setTargetAtTime(HORN * .7, t, .009); p.setTargetAtTime(HORN * (E.inside ? .6 : 1), t + .03, .035); h.g.v = HORN; r.setValueAtTime(.952 + k * .012, t); r.setTargetAtTime(1, t, .020); } } else if (!down && me.horn && h.src) { const p = h.out.gain, r = h.src.playbackRate; p.cancelScheduledValues(now); p.setTargetAtTime(0, now, .022); r.setTargetAtTime(.972, now, .05); h.g.v = 0; } else if (!down) h.set(0); } me.horn = down; }
    // Every wheel knocks for itself, on its own side: iron and rails clink, slabs and patches thud, a kerb hits through to the body
    if (W4) for (let k = 0; k < 4; k++) { const w = W4[k], j = w.jolt || 0, was = me.jolt[k], from = me.on[k], step = (from === 1 || from === 2) !== (w.srf === 1 || w.srf === 2); me.jolt[k] = j; me.rest[k] -= dt; if (j < was + .05 || me.rest[k] > 0 || !on || v < .5) { if (j <= was) me.on[k] = w.srf; continue; }
      me.rest[k] = .06; me.on[k] = w.srf; const pan = Math.sign(w.x) * .35, hard = clamp((w.load || 3000) / 4000, .5, 1.5), o = { g: 0, rate: (w.front ? 1.08 : .94) * (.95 + Math.random() * .1), pan, bus: n.car };
      if (step) { if (now - H.kerb > .12) { o.g = (.10 + .42 * j) * tin * (w.srf === 1 ? 1 : .6); shot('kerb', o); if (j > .3) shot(pick('rim'), { g: .55 * mix(j, .25, 1) * tin, rate: o.rate, pan, bus: n.car, rev: .1 }); } } else if (w.srf === 6 || from === 6) { // a pothole: the tyre drops and strikes the far rim, deep in the body, and hard enough the wheel rings
        o.g = (.10 + .30 * j) * hard * mix(v, 1, 6); o.rate *= .80; shot(pickOf('thump', 3), o); if (j > .45 && v > 4) shot(pick('rim'), { g: .26 * mix(j, .35, 1) * tin, rate: o.rate * 1.1, pan, bus: n.car, rev: .08 }); if (typeof Weather !== 'undefined' && Weather.wet > .05 && v > 2) shot('splash', { g: (.14 + .28 * mix(v, 2, 16)) * Weather.wet * tin, rate: .88 + .02 * Math.min(v, 14) + Math.random() * .1, pan, bus: n.car, rev: .15 });
      } else { o.g = (.03 + .19 * j) * hard; if (o.g > .05) shot(pickOf('thump', 3), o); if (w.srf === 5 || from === 5) shot(pickOf('clink', 3), { g: (.03 + .13 * j) * tin, rate: o.rate, pan, bus: n.car }); else if (w.srf === 3) shot(pickOf('joint', 3), { g: (.03 + .12 * j) * tin, rate: o.rate, pan, bus: n.car }); } }
  }

  // vehicles: which are electric is a guess by colour index
  const HEAVY = { bus: 1, coach: 1, garbage: 1, boxtruck: 1, stepvan: 1 }, kind = c => (Sim.AUTO || {})[c.type] || c.type === 'cart' || (c.type === 'sedan' && c.col % 3 === 0) ? 'ev' : c.type === 'bus' ? 'bus' : c.type === 'stepvan' ? (c.col % 2 ? 'ev' : 'diesel') : HEAVY[c.type] ? 'diesel' : 'ice';
  const TOP_C = new Array(5), TOP_S = new Float64Array(5), USED = new Array(5), R_BUS = [[2.6, 620], [6, 270], [10, 170], [99, 115]], R_CAR = [[4.2, 480], [7.6, 290], [11.5, 205], [99, 150]];
  const mem = new WeakMap(), memo = c => { let m = mem.get(c); if (!m) mem.set(c, m = { v: c.v, a: 0, wait: 0, stuck: 0, honk: 0, gong: 0, last: 0, x: c.x, z: c.z }); return m; };
  function traffic(dt, P, turn, field) {
    const S = sim(), n = N; if (!S || !S.cars) return; n.t.pick -= dt;
    let best = null, bd = 1e9;
    for (const c of S.cars) { const m = memo(c); m.a += (clamp((c.v - m.v) / Math.max(dt, .004), -8, 8) - m.a) * Math.min(1, dt * 5); const was = m.v; m.v = c.v; const d = Math.hypot(c.x - E.x, c.z - E.z); m.d = d;
      if (c.type === 'lrv') { if (d < bd) { bd = d; best = c; } if (d < 140) bell(c, m, dt, P); continue; }
      if (c.bike) continue; // riders make no engine sound and do not honk
      if (d > 70) { m.moved = Math.max(m.moved || 0, c.v); continue; }
      if (HEAVY[c.type] && c.type !== 'stepvan') { if (c.v > 3) m.roll = 1; if (m.roll && c.v < .25) { m.roll = 0; const o = place(...along(c, 5)); shot(pickOf('air', 2), { bus: N.traf, rate: .92 + Math.random() * .16, g: .24 * 7 / Math.max(7, o.d), at: o.d / SPEED, pan: o.pan, lp: airF(o.d, o.back, blocked(c.x, c.z)), rev: .3, keep: 1 }); } }
      honk(c, m, dt, P);
    }
    // Give cars already heard a 10% edge so near ties do not keep fading in and out.
    if (n.t.pick < 0) {
      n.t.pick = .16; let tn = 0;
      for (let i = 0; i < 5; i++) { const s = n.slots[i]; if (s.car && memo(s.car).d > 105) s.car = null; USED[i] = s.t > 0 ? s.next : s.car; }
      for (const c of S.cars) {
        if (c.type === 'lrv' || c.bike) continue; const d = memo(c).d; if (d >= 95) continue;
        const sc = (USED.includes(c) ? 1.1 : 1) * (HEAVY[c.type] ? 2.2 : 1) * (.35 + Math.min(c.v, 14) * .1) / (4 + d);
        if (tn < 5 || sc > TOP_S[tn - 1]) { let k = tn < 5 ? tn++ : 4; while (k > 0 && sc > TOP_S[k - 1]) { TOP_S[k] = TOP_S[k - 1]; TOP_C[k] = TOP_C[k - 1]; k--; } TOP_S[k] = sc; TOP_C[k] = c; }
      }
      for (let j = 0; j < tn; j++) {
        const c = TOP_C[j]; if (USED.includes(c)) continue;
        let pick = null;
        for (let i = 0; i < 5; i++) { const s = n.slots[i]; if (!s.car && s.t <= 0) { pick = s; break; } }
        if (!pick) for (let i = 0; i < 5; i++) { const s = n.slots[i]; if (s.t > 0) continue; let kept = false; for (let k = 0; k < tn; k++) if (TOP_C[k] === s.car) { kept = true; break; } if (!kept) { pick = s; break; } }
        if (pick) { pick.next = c; pick.t = pick.car ? .16 : .001; for (let i = 0; i < 5; i++) if (n.slots[i] === pick) { USED[i] = c; break; } }
      }
    }
    for (let i = 0; i < 5; i++) {
      const s = n.slots[i];
      if (s.t > 0 && (s.t -= dt) <= 0) { s.t = 0; s.car = s.next; s.d = 0; s.vr = 0; s.type = null; s.occ = 0; }
      const c = s.car; if (!c || s.t > 0) { s.eng.set(0, 1, .03); set(s.tg, 0, .03); continue; }
      if (s.type !== c.type) { s.type = c.type; s.eng.swap(kind(c)); s.k = kind(c); s.d = 0; s.rpm = 750; } // re-entering cars change body
      const m = memo(c); let x = c.x, z = c.z; if (c.type === 'bus') { const q = along(c, 5.6); x = q[0]; z = q[1]; }
      const o = place(x, z), dd = Math.hypot(o.d, E.y - c.y - .5); if (s.d && Math.abs(dd - s.d) > 6) s.d = 0; const dop = doppler(s, dd, dt); if (turn % 10 === i) s.occT = blocked(x, z); s.occ += ((s.occT || 0) - s.occ) * Math.min(1, dt * 4);
      const near = 5 / Math.max(5, dd) * (1 - mix(dd, 65, 98)) * (1 - .62 * s.occ), v = c.v, push = clamp(m.a / 1.8, 0, 1), bus = !!HEAVY[c.type], big = c.type === 'pickup' || c.type === 'van'; if (s.p.pan) set(s.p.pan, o.pan, .05); set(s.air, airF(dd, o.back, s.occ), .1);
      let rate, g; s.w += -s.w * Math.min(1, dt / .9) + Math.sqrt(Math.min(1, dt / .9) * 2) * rn() * 1.22; /* no engine turns quite evenly */ if (s.k === 'bus') { rate = .80 + .024 * v + .08 * push; g = .030 + .15 * mix(v, 0, 8) + .10 * push; } else if (s.k === 'ev') { rate = Math.max(.12, v * .23); g = .0035 * mix(v, .2, 3) * (1 - .6 * mix(v, 6, 12)) * (.6 + push); } else { const R = bus ? R_BUS : R_CAR; let rk = R[3][1]; for (let k = 0; k < 4; k++) if (v < R[k][0]) { rk = R[k][1]; break; } const want = Math.max(bus ? 620 : 720, v * rk * (1 + push * .15)); s.rpm += (want - s.rpm) * Math.min(1, dt * 5); rate = s.rpm / (bus ? 1000 : 1500) * (big ? .86 : 1); g = (bus ? .30 : big ? .10 : .075) * (1.25 + .5 * push); } if (s.k !== 'ev') { rate *= 1 + .009 * (1 - .6 * mix(v, 1, 7)) * clamp(s.w, -2.4, 2.4); g *= 1 + .07 * clamp(s.w, -2.4, 2.4); } /* a motor is tied to its wheels, a petrol engine at a light to nothing */
      // The moving tyre hiss follows the two rear tracks that throw spray (smoke.js).
      // Keep the engine, panning and Doppler shift. The extra gain and brightness are estimates.
      let spray = 0;
      if (v > 3 && dd < 90) {
        let film = typeof Weather !== 'undefined' && Weather.wet ? .60 : 0;
        if (typeof field === 'function') {
          const a = Math.sin(c.yaw), b = Math.cos(c.yaw), rear = (S.TYPES[c.type] || 4.6) * .32, half = bus ? 1.04 : .83;
          const X = c.x + a * rear, Z = c.z + b * rear;
          film = .5 * (field(X - b * half, Z + a * half) + field(X + b * half, Z - a * half));
        }
        spray = film * mix(v, 3, 12) * (1 - mix(dd, 50, 90));
      }
      s.eng.set(g * near * 1.7, rate * dop, .05); const u = v / 11; set(s.tg, s.even * near * (bus ? .85 : .30) * Math.pow(u, 1.95) * (1 + .49 * (1 - Math.pow(1 - spray, 1.6))) /* deep water is hardly louder than a film */, sky.tc); /* 38 log10 of the speed, with the engine the curve of the US road administration (docs/sound.md) */ set(s.tf, (bus ? 700 : 940) * dop * (1 + v * .008) * (1 + .90 * spray), sky.tc);
    }
    train(dt, best, turn);
  }
  function train(dt, c, turn) {
    const s = N.train; if (c !== s.car) { s.car = c; s.d = 0; s.vr = 0; s.yaw = c ? c.yaw : 0; s.sq = 0; } if (!c || memo(c).d > 170) { s.roll.set(0); s.hum.set(0); s.fl.set(0); return; }
    const m = memo(c), [x, z] = along(c, 10.5), o = place(x, z), dd = Math.hypot(o.d, E.y - c.y - 1); if (s.d && Math.abs(dd - s.d) > 6) s.d = 0; const dop = doppler(s, dd, dt); if (turn % 10 === 6) s.occT = blocked(x, z); s.occ += ((s.occT || 0) - s.occ) * Math.min(1, dt * 4);
    const near = 7 / Math.max(7, dd) * (1 - mix(dd, 110, 170)) * (1 - .6 * s.occ), v = c.v, u = v / 9; if (s.p.pan) set(s.p.pan, o.pan * .85, .06); set(s.air, airF(dd, o.back, s.occ), .1);
    let dy = c.yaw - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); s.yaw = c.yaw; const curve = dt > 0 && Math.abs(dy) < .3 ? Math.abs(dy) / dt / Math.max(v, 1) : 0; s.sq = (s.sq || 0) + (mix(curve, .004, .02) * mix(v, 1.5, 4) - (s.sq || 0)) * Math.min(1, dt * 3);
    // wheels past a crossing or switch: 4th and King, one clack per axle
    s.roll.set(near * .36 * Math.pow(u, 1.2), (.62 + .38 * u) * dop, .06); s.hum.set(near * (.02 * mix(v, .1, 1) + .12 * mix(Math.abs(m.a), .15, 1.6)) + near * .008, Math.max(.35, v * .42) * dop, .06); s.fl.set(near * .36 * s.sq, (.96 + v * .004) * dop, .08);
    if (dd < 95 && v > .5 && Math.abs(c.x + 278.5) < 24 && Math.abs(c.z - 248.5) < 24) { const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), ew = Math.abs(hx) > .7, X = ew ? [-282, -275] : [245, 252], p = ew ? c.x : c.z, h = ew ? hx : hz, w = m.x1 !== undefined && m.ew === ew ? m.x1 : p; for (const a of [-9.4, -7.5, -.9, .9, 7.5, 9.4]) for (const r of X) { const was = w + a * h - r, is = p + a * h - r; if (was * is < 0 && Math.abs(is - was) < 2) shot(pickOf('clack', 3), { bus: N.traf, g: near * .22 * (.5 + u * .5), at: dd / SPEED, rate: .92 + Math.random() * .1, pan: o.pan, lp: airF(dd, o.back, s.occ), rev: .15 }); } m.x1 = p; m.ew = ew; } else m.x1 = undefined;
  }
  function bell(c, m, dt, P) { // two strokes on leaving a stop, more if the player is in the way
    if (m.last > 0) m.last = Math.max(0, m.last - dt); if (c.v < .05) m.still = 1; let go = 0; if (m.still && c.v > .35) { m.still = 0; go = 2; }
    const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), dx = P.x - c.x, dz = P.z - c.z, al = dx * hx + dz * hz, la = Math.abs(dx * hz - dz * hx); if (al > 6 && al < 42 && la < 2.6 && !m.last) { m.last = 2.4; go = 3; } if (!go) return;
    const o = place(c.x + hx * 11, c.z + hz * 11), g = .34 * 9 / Math.max(9, o.d) * (1 - mix(o.d, 90, 140)), oc = blocked(c.x + hx * 11, c.z + hz * 11); for (let k = 0; k < go; k++) shot('gong', { g: g * (1 - .5 * oc) * (k ? .85 : 1), at: k * .42 + o.d / SPEED, pan: o.pan, lp: airF(o.d, 0, oc), rev: .35, keep: 1 });
  }
  function honk(c, m, dt, P) { // a driver kept waiting behind the player at a green light. Those who were struck: Sim.onHorn
    m.honk -= dt; if (c.hush > 0) { m.stuck = 0; return; } const hx = -Math.sin(c.yaw), hz = -Math.cos(c.yaw), dx = P.x - c.x, dz = P.z - c.z, al = dx * hx + dz * hz, la = Math.abs(dx * hz - dz * hx);
    if (c.v < .15 && al > 0 && al < 11 && la < 2 && Math.abs(P.speed) < .5) { let red = 0; if (city() && City.signals && Sim.light && c.L) for (const s of City.signals) if (Math.abs(s.x - c.x) + Math.abs(s.z - c.z) < 42 && Sim.light(s, (c.link && c.link.ax) || c.L.ax) !== 'g') red = 1; m.stuck = red ? 0 : m.stuck + dt; } else m.stuck = 0; if (m.stuck > 5 && m.honk < 0) { m.honk = 9 + Math.random() * 11; m.stuck = 1; toot(c, .22, 0); if (Math.random() < .4) toot(c, .4, .38); }
  }
  function toot(c, dur, at) { const o = place(c.x, c.z), oc = blocked(c.x, c.z), r = ({ bus: .74, van: .86, pickup: .84, suv: .95, sedan: 1.04, hatch: 1.12 }[c.type] || 1) * (1 + (c.col % 5 - 2) * .012); shot('horn', { g: .60 * 6 / Math.max(6, o.d) * (1 - .55 * oc), rate: r, dur, at: at + o.d / SPEED, pan: o.pan, lp: airF(o.d, o.back, oc), rev: .4, keep: 1 }); }

  // Rain, fog and night. What a change of weather does to a sound takes two seconds: sky.tc is the time constant for all that hangs on it
  const sky = { name: null, at: -9, on: -9, tc: .05, rain: 0, fog: 0, night: 0 };
  function outlook() {
    const W = typeof Weather !== 'undefined' ? Weather : null, name = W ? W.name : 'clear'; if (name !== sky.name) { if (sky.name !== null) sky.at = now; sky.name = name; sky.rain = name === 'rain' || name === 'wetnight' ? 1 : 0; sky.fog = name === 'fog' ? 1 : 0; /* in the morning one sees 1500 m: no horn sounds in mist */ sky.night = name === 'night' || name === 'wetnight' ? 1 : 0; if (sky.fog) for (const h of PIERS) h.t = h.first; }
    sky.tc = now - sky.at < 2.5 ? .6 : .05;
  }
  // The fog signals of the Bay Bridge nearest to South Beach. Places and patterns: Coast Guard Light List VI, 2022, nos. 4420 and 4425 [published; the pattern read off the order of the remarks]:
  // pier A one blast of a second every 30 s, pier B two with 1.5 s between them. Pitch and level are ASSUMED: 320 Hz; a maker gives 120 dB at 1 m for a horn of half a mile, which leaves some 55 dB here in the open
  const PIERS = [{ x: 1386, z: -404, every: 30, blasts: [0], rate: 1, first: 8, t: 8 }, { x: 2086, z: -460, every: 30.4, blasts: [0, 2.5], rate: .84, first: 21, t: 21 }];
  function weather(dt, P, state, open) { // open: 1 by the water, 0 behind the houses
    const n = N, v = P && P.speed || 0, slow = now - sky.at < 2.5, wave = Math.sin(now * .23) * .6 + Math.sin(now * .087 + 1) * .4; // it comes in waves, and at no time with quite the same voice
    n.rain.set(sky.rain * .038 * (1 - .7 * under) * (1 + .16 * wave), 1 + .03 * Math.sin(now * .061 + 2), slow ? .8 : .35); if (sky.rain) set(n.rainF, n.rain.src && n.rain.src.buffer.sampleRate < 15000 ? 8 : 0, .1); // the recording is dull, the synthesised one is not
    // From the seat: drops on roof and glass over a little hiss. The roof hears the same whatever the speed; into the windscreen one drives, and there are more and harder ones. Under a deck it stops
    const wet = sky.rain * E.inside * (1 - mix(under, .15, .75)), fast = mix(v, 2, 13.4) + .5 * mix(v, 13.4, 27), tc = slow ? .8 : .2; if (wet) sky.on = now;
    // Signed flux from cabin.js. Assume sound power follows normal impact energy per second, with the existing mix ceiling (data/out_rainimpact.md).
    const flux = Math.max(0, 1 + v * (.47 / 5.5));
    set(n.rainIn.g, wet * .0105 * (1 + 1.5 * fast) * (1 + .12 * wave), tc); if (wet) set(n.rainIn.f, 2200 + Math.max(0, v) * 28, .15);
    n.pat.set(now - sky.on < 4 ? 1 : 0, 1 + .025 * Math.sin(now * .071), .1); set(n.roof, wet * ROOF * (1 - .12 * wave), tc); set(n.glass, wet * GLASS * Math.min(4.6, flux * Math.sqrt(flux)), tc);
    if (state !== 'drive') return;
    if (wet > .3 && !slow && (n.t.drop -= dt) < 0) {
      const hits = .65 + .35 * Math.min(flux, 4); // keep roof arrivals independent of glass, cap the number of voices
      n.t.drop = .05 - Math.log(1 - Math.random() * .98) * .85 / hits;
      const glass = Math.random() < 1 - .65 / hits ? 1 : 0;
      shot('drop' + (glass + 2 * Math.floor(Math.random() * 2)), { g: DROP * wet * (glass ? .7 : 1) * (.35 + .65 * Math.random()), rate: .82 + Math.random() * .4, pan: rn() * .6, bus: n.car, keep: 1 });
    }
    if (typeof Cabin !== 'undefined' && Cabin.wipes !== me.wipes) { if (me.wipes !== undefined && E.inside) for (const k of [0, 1]) /* up, and .7 s later back */ shot('wipe', { g: WIPE * (k ? .75 : 1), at: k * .7, rate: (k ? .88 : .94) + Math.random() * .05, pan: k ? .1 : -.1, bus: n.car }); me.wipes = Cabin.wipes; }
    if (sky.fog) for (const h of PIERS) if ((h.t -= dt) < 0) { h.t += h.every; const o = place(h.x, h.z), g = HORN_FAR * 1180 / Math.max(900, o.d) * lerp(.6, 1, open) * (E.inside ? .6 : 1); for (const b of h.blasts) shot('foghorn', { bus: n.bed, g, at: b + .05, rate: h.rate, pan: o.pan * .7, lp: lerp(700, 1400, open), rev: .6, keep: 1 }); }
  }

  const walkT = {}, walking = (s, ax, t) => t > .4 && (Sim.walkLeft ? Sim.walkLeft(s, ax) > 15 : t < 9); // Walk ends while there is still time to finish crossing
  function street(dt, P, state) { // signals, people, birds, water, weather
    const n = N, W = city(), S = sim();
    // nearest signal: rapid ticks for the first seconds of green, a locator tone otherwise
    let bs = null, bd = 40; if (W && W.signals && S && S.light) for (let i = 0; i < W.signals.length; i++) { const s = W.signals[i]; for (const ax of ['x', 'z']) { const k = i * 2 + (ax === 'x' ? 0 : 1), g = S.light(s, ax) === 'g', w = walkT[k]; walkT[k] = g ? (w === undefined ? 99 : w + dt) : 0; } if (s.t === 2) continue; const d = Math.hypot(s.x - E.x, s.z - E.z); if (d < bd) { bd = d; bs = i; } }
    let gw = 0, gl = 0; if (bs !== null) { const s = W.signals[bs], hx = 12, hz = s.z === 250 ? 22 : 12, x = s.x + Math.sign(E.x - s.x || 1) * hx, z = s.z + Math.sign(E.z - s.z || 1) * hz, o = place(x, z), g = Math.pow(4 / Math.max(4, o.d), 1.2) * (1 - mix(o.d, 24, 34)), a = walkT[bs * 2], b = walkT[bs * 2 + 1]; const w = walking(s, 'x', a) || walking(s, 'z', b); gw = w ? g * .16 : 0; gl = g * .075; if (n.sigP.pan) set(n.sigP.pan, o.pan, .08); } n.walk.set(gw, 1, .02); n.loc.set(gl, 1, .05);
    // people: footsteps of the nearest three, and a murmur where several are together
    let sum = 0, mx = 0, mz = 0, cnt = 0, d0 = 1e9, d1 = 1e9, d2 = 1e9, p0 = null, p1 = null, p2 = null; if (S && S.peds) for (const q of S.peds) { if (!q.on) continue; const d = Math.hypot(q.x - E.x, q.z - E.z); if (d > 45) continue; const w = 1 / (1 + d * d / 60); sum += w; mx += q.x * w; mz += q.z * w; if (d < 32) cnt++; if (d < 17 && (q.st === 'walk' || q.dodge > 0)) { if (d < d0) { d2 = d1; p2 = p1; d1 = d0; p1 = p0; d0 = d; p0 = q; } else if (d < d1) { d2 = d1; p2 = p1; d1 = d; p1 = q; } else if (d < d2) { d2 = d; p2 = q; } } }
    const mur = cnt > 1 ? Math.min(1, sum) * mix(cnt, 1, 5) * .036 : 0; if (sum && n.murP.pan) set(n.murP.pan, place(mx / sum, mz / sum).pan * .7, .4); n.mur.set(mur, 1, .5);
    for (let i = 0; i < 3; i++) { const q = i === 0 ? p0 : i === 1 ? p1 : p2, d = i === 0 ? d0 : i === 1 ? d1 : d2; if (!q) break; const run = q.dodge > 0; q.stepT = (q.stepT === undefined ? Math.random() : q.stepT) + dt * (run ? 3.1 : 1.85 * (q.k || 1)); if (q.stepT > 1) { q.stepT %= 1; const o = place(q.x, q.z); shot('step' + Math.floor(Math.random() * 4), { bus: n.bed, g: (run ? .16 : .085) * 3 / Math.max(3, d), rate: .88 + (q.i % 5) * .06 + Math.random() * .05, pan: o.pan, rev: .12 }); } }
    // water's edge
    if ((turn & 3) === 0 || !shore) nearestSea(); const sd = sea.d, so = place(sea.x, sea.z); if (n.lapP.pan) set(n.lapP.pan, so.pan * .7, .3); n.lap.set(sd < 85 ? .085 * Math.pow(10 / Math.max(10, sd), 1.1) * (1 - mix(sd, 55, 85)) : 0, 1, .4);
    const open = 1 - mix(sd, 25, 260); set(n.sea.g, open * (.036 + .055 * me.gust), .9); set(n.sea.f, 260 + 330 * me.gust, .9); if (turn % 15 === 9) under = roofed(); const wall = Math.min(n.wall[0].d || 99, n.wall[1].d || 99), wide = clamp((wall - 7) / 12, 0, 1); set(n.rg, lerp(.5, .16, open) * (1 + .8 * under), .5); set(n.rgw, .22 * wide * (1 - open) * (1 + .8 * under), .5); set(n.exE, (.20 + .34 * (me.narrow || 0)) * (1 + under), .5); /* the more house there is on both sides, the more comes back from everywhere */
    const Z = typeof Animals !== 'undefined' && Animals.debug, call = (name, x, z, y, g, ref) => { const d = Math.hypot(x - E.x, z - E.z, (y || 0) - E.y), o = place(x, z); shot(name, { bus: n.bed, g: g * ref / Math.max(ref, d), rate: .92 + Math.random() * .16, pan: o.pan, lp: airF(d * .7, 0, 0), rev: .3 }); };
    n.t.gull -= dt; if (n.t.gull < 0) { const near = 1 - mix(sd, 40, 520), real = Z && Z.gulls ? Z.gulls.filter(q => q.st !== 'new' && Math.hypot(q.x - E.x, q.z - E.z) < 90) : []; n.t.gull = near > 0 ? lerp(34, 6, near) * (.5 + Math.random()) * (sky.night ? 3 : 1) /* a few call in the dark too */ : 8; const name = 'gull' + Math.floor(Math.random() * 3); if (real.length) { const q = real[Math.floor(Math.random() * real.length)]; call(name, q.x, q.z, q.y, .10, 22); } else if (near > .02) { const d = 18 + Math.random() * 70 + sd * .5, to = Math.atan2(sea.z - E.z, sea.x - E.x) + rn() * (sd < 60 ? 3 : .9); call(name, E.x + Math.cos(to) * d, E.z + Math.sin(to) * d, E.y, .09, 25); } }
    if (Z && Z.flocks) for (const f of Z.flocks) { if (f.up && !f.was && Math.hypot(f.x - E.x, f.z - E.z) < 60) call('flap', f.x, f.z, E.y, .22, 7); f.was = f.up; }
    n.t.lion -= dt; if (n.t.lion < 0) { n.t.lion = 9 + Math.random() * 20; const q = Z && Z.seals && Z.seals.find(q => q.lion && q.st === 'up'); if (q) call('bark', q.x, q.z, E.y, .16, 14); }
    // birds: busy in South Park, sparse elsewhere
    n.t.bird -= dt; if (n.t.bird < 0) { const dx = Math.max(5 - E.x, 0, E.x - 270), dz = Math.max(-182 - E.z, 0, E.z + 138), pk = Math.hypot(dx, dz), inP = 1 - mix(pk, 0, 45); n.t.bird = lerp(16, 2, inP) * (.4 + Math.random() * 1.2); const a = Math.random() * TAU, d = 7 + Math.random() * 22 + Math.min(pk, 45) * .6, o = place(E.x + Math.cos(a) * d, E.z + Math.sin(a) * d); /* small birds are silent after dark, and sit out the rain */ if (!sky.night && (!sky.rain || Math.random() < .33)) shot(inP > .3 && Math.random() < .22 ? 'finch' : 'chirp' + Math.floor(Math.random() * 3), { bus: n.bed, g: .052 * 9 / Math.max(9, d), rate: .9 + Math.random() * .25, pan: o.pan, lp: airF(d, 0, 0), rev: .15 }); }
    // the city further off, and the elevated freeway north of Bryant
    { const W = me.far; for (const w of W) if ((w.t += dt) > w.d) { w.t = -Math.random() * 5; w.d = 3.5 + Math.random() * 6; w.g = .25 + 1.1 * Math.random() * Math.random(); } /* somebody drives by two streets away */ let far = .8; for (const w of W) if (w.t > 0) { const h = Math.sin(Math.PI * w.t / w.d); far += w.g * h * h * h; } n.city.set(.031 * far, .97 + .03 * me.o[0] * .3, .3); } const fd = Math.max(0, E.z + 345), fw = place(E.x, -365), near = 55 / (55 + fd); set(n.fwy.g, .30 * near * near + .012, .5); set(n.fwy.f, lerp(380, 1100, near), .5); if (n.fwP.pan) set(n.fwP.pan, fw.pan * .55, .3);
    weather(dt, P, state, open);
    if (state !== 'drive') return;
    n.t.siren -= dt; if (n.t.siren < 0) { n.t.siren = 130 + Math.random() * 190; const q = Math.random() < .5 ? [-320, 35] : [1140, -469], o = place(q[0], q[1]); /* from Fire Station 8 on Bluxome or Station 35 on the Embarcadero */ shot('siren', { bus: n.bed, g: .035 + Math.random() * .03, pan: o.pan * .8, rate: .96 + Math.random() * .08, lp: 1300, rev: .5 }); }
  }

  // The world makes room for the engine: not at all while it is out, a little when it idles, most at full gas or high revs. Down within half a second, under the rising engine, and back over some four seconds,
  // so that lifting and pressing again does not pump
  let work = 0; function room(dt, car, state) {
    const on = car && state !== 'menu' && !(car.run === 0), want = on ? .3 + .7 * Math.max(Math.pow(clamp(car.load || 0, 0, 1), .6), .8 * mix(car.rpm || 0, 1500, 5000)) : 0; work += (want - work) * (1 - Math.exp(-dt / (want > work ? .35 : 1.8)));
    for (const k in LEVEL) { const [v, dB] = LEVEL[k], g = v * Math.pow(10, -dB * work / 20) * (k === 'bed' ? H.city : 1), q = N.lev[k]; set(q[0], 1.7 * g, .06); set(q[1], g, .06); }
  }

  let making = null, turn = 0, cost = 0, seen = 0, lastT = 0, stall = 0;
  Sound.update = (dt, o) => {
    if (!lie) survey();
    if (!A) { build(o && o.state === 'menu' ? 5 : 3); return; } // before the first touch: get the bank ready, make no sound
    if (making && !N) { try { const t = performance.now(); while (!making.next().done && performance.now() - t < 1.5); } catch (e) { console.warn('Sound off: ' + e); A = making = null; todo = []; } return; } making = null; /* a step or two a picture */
    build(3); if (!N || muted || (A.state !== 'running' && !force)) return;
    const t0 = performance.now(); now = A.currentTime; if (now === lastT) { if ((stall += dt) < .5) return; } else stall = 0; lastT = now; dt = clamp(dt || .016, .001, .1);
    try {
      if (o.cam) { const c = o.cam.getPosition(), f = o.cam.forward, l = Math.hypot(f.x, f.z) || 1; E.x = c.x; E.y = c.y; E.z = c.z; E.fx = f.x / l; E.fz = f.z / l; E.rx = -E.fz; E.rz = E.fx; if (o.car) { const k = o.car, dx = c.x - k.p[0], dz = c.z - k.p[2]; E.inside = Math.hypot(dx, c.y - k.p[1], dz) < 1.5 ? 1 : 0; E.front = !E.inside && -dx * Math.sin(k.yaw || 0) - dz * Math.cos(k.yaw || 0) > 1.5 ? 1 : 0; } }
      set(N.wf, E.inside ? -29 * (1 - .5 * Math.min(1, K_.open || 0)) : 0, .08); N.noise.set(1, 1 + .015 * clamp(me.o[0], -2, 2), .3); /* never at quite the same speed, or one hears the same second and a half of asphalt come round */ turn++; contacts(dt, o.car, o.state); ailing(dt, o.car, o.state); set(N.wl, E.inside ? .5 : 1, .08); outlook();
      player(dt, o.car, o.input, o.state); traffic(dt, o.P || { x: 0, z: 0, speed: 0 }, turn, o.car?.w?.wet); others(dt); street(dt, o.P, o.state); room(dt, o.car, o.state); if (o.state === 'drive') recordings(dt); bad = 0;
    } catch (e) { if (++bad === 1) console.warn('Sound: ' + (e.stack || e)); if (bad > 30) { muted = true; N.master.gain.value = 0; } }
    liveMax = Math.max(liveMax, live); const ms = performance.now() - t0; cost += (ms - cost) * .03; seen = Math.max(seen, ms);
  };

  // ============================================================ controls
  const wake = () => { if (!A || force || muted || held) return; if (stall > 1.2 && A.state === 'running') { stall = 0; A.suspend().then(() => A.resume()).catch(() => { }); return; } if (A.state !== 'running') { const p = A.resume(); if (p) p.catch(() => { }); } }; // also clears iOS 'interrupted' on the next touch
  Sound.start = (m, ctx) => { // ctx: an OfflineAudioContext, for tests only
    muted = !!m; if (A) { Sound.mute(muted); return; }
    try { const K = window.AudioContext || window.webkitAudioContext; if (!ctx && !K) return; force = !!ctx; A = ctx || new K(); if (force) build(1e6); making = graph(); if (force) while (!making.next().done); else making.next(); if (!force) { for (const e of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(e, wake, { passive: true }); A.onstatechange = () => { if (A.state !== 'running') stall = 0; if (A.state === 'suspended') wake(); }; /* stopping takes a moment: whoever comes back, or turns the sound on again, before it is done would sit in silence */ } if (muted) { if (!force && A.suspend) A.suspend().catch(() => { }); } else wake(); } catch (e) { console.warn('Sound off: ' + e); A = null; N = null; todo = []; }
  };
  Sound.mute = m => { muted = !!m; if (!N) { if (A && !force) muted ? setTimeout(() => { if (muted && A) A.suspend().catch(() => { }); }, 250) : wake(); return; } now = A.currentTime; N.master.gain.cancelScheduledValues(now); N.master.gain.setTargetAtTime(muted ? 0 : 1, now, .03); if (force) return; if (muted) setTimeout(() => { if (muted && A) A.suspend().catch(() => { }); }, 250); else wake(); };
  Sound.voices = false; // startled voices of passers-by: built, but silent until somebody has listened to them and found them real
  Sound.running = () => !!A && A.state === 'running';
  Sound.pause = p => { held = !!p; if (!A || force) return; if (held) A.suspend().catch(() => { }); else wake(); };
  // a soft round note: a sine with a little of its octave, that swells within 12 ms and dies away over t seconds
  const tone = (bus, f, at, g, t) => {
    const e = A.createGain(), from = now + .01 + at;
    e.gain.value = 0; e.gain.setValueAtTime(0, from); e.gain.linearRampToValueAtTime(g, from + .012); e.gain.setTargetAtTime(0, from + .012, t / 6); e.connect(bus);
    for (const [k, v] of [[1, 1], [2, .16]]) { const o = A.createOscillator(), q = A.createGain(); o.frequency.value = f * k; q.gain.value = v; o.connect(q); q.connect(e); o.start(from); o.stop(from + t + .02); }
  };
  Sound.play = (name, s, at) => {
    if (!N || muted || (A.state !== 'running' && !force)) return; now = A.currentTime; const r = () => .93 + Math.random() * .14, C = N.car, U = N.ui;
    try { switch (name) {
      case 'hit': break; // told by car.knocks
      case 'land': { if (!at) break; const o = place(at.x, at.z), g = .75 * (s === undefined ? 1 : s) * 3 / Math.max(3, o.d), lp = airF(o.d, o.back, 0); if (o.d > 40) break; for (const t of [0, .055]) shot('step' + Math.floor(Math.random() * 4), { g: g * (t ? .7 : 1), at: t, rate: .72 + Math.random() * .10, pan: o.pan, lp, rev: .15 }); break; } // two feet come down
      case 'hey': { if (!at || !Sound.voices) break; const o = place(at.x, at.z); if (o.d < 45) shot('hey' + (at.i === undefined ? Math.floor(Math.random() * 3) : at.i % 3), { g: .26 * (s === undefined ? 1 : s) * 4 / Math.max(4, o.d), rate: .95 + Math.random() * .1, pan: o.pan, lp: Math.min(6500, airF(o.d, o.back, blocked(at.x, at.z))), rev: .3 }); break; }
      case 'kerb': { const k = s === undefined ? .5 : clamp(s, 0, 1); shot('kerb', { g: .16 + .6 * k, rate: r(), pan: rn() * .2, bus: C, keep: 1 }); break; }
      case 'thump': { const k = s === undefined ? .4 : clamp(s, 0, 1); shot(pickOf('thump', 3), { g: .06 + .5 * k, rate: r(), pan: rn() * .2, bus: C }); break; }
      case 'post': { const k = s === undefined ? .4 : clamp(s, 0, 1); shot(pickOf('flop', 3), { g: .10 + .34 * k, rate: 1.25 * r(), pan: rn() * .5, bus: C }); break; } // a plastic post slaps against the bumper
      case 'horn': for (const k of [1, 2]) shot('horn' + k, { g: HORN, dur: s > 0 ? Math.min(3, s) : .38, rev: .5, pan: k * .4 - .6, bus: C, keep: 1 }); break;
      case 'chime': { if (!at) break; const o = place(at.x, at.z), oc = blocked(at.x, at.z), lp = airF(o.d, o.back, oc), far = 5 / Math.max(5, o.d) * (1 - mix(o.d, 25, 45)) * (1 - .55 * oc); if (o.d < 45) { shot('chime' + (s ? 1 : 0), { bus: N.traf, g: .11 * far, at: o.d / SPEED, pan: o.pan, lp, rev: .15 }); if (!s) shot('door', { bus: N.traf, g: .22 * far, at: o.d / SPEED + .36, rate: r(), pan: o.pan, lp, rev: .18 }); } break; }
      case 'door': { const o = at ? place(at.x, at.z) : { d: 2, pan: 0, back: 0 }, oc = at ? blocked(at.x, at.z) : 0; if (o.d < 45) shot('door', { bus: at ? N.traf : C, g: (s === undefined ? .24 : clamp(s, 0, 1) * .35) * 5 / Math.max(5, o.d) * (1 - .55 * oc), at: at ? o.d / SPEED : 0, rate: r(), pan: o.pan, lp: at ? airF(o.d, o.back, oc) : 9000, rev: .18 }); break; }
      case 'tick': shot('tick', { g: s ? .085 : .06, rate: s ? 1.06 : .84, bus: C, keep: 1 }); break; // the relay of the indicators
      case 'warn': for (const k of [0, 1]) shot('c_tap', { g: .34, bus: U, keep: 1, at: k * .13, rate: 1.12 }); break; // the car brakes for somebody
      case 'tap': shot('c_tap', { g: .3, bus: U, keep: 1 }); break;
      case 'soon': tone(U, 587, 0, .085, .5); break; // a turn comes up: one soft note, as cars have it
      case 'there': tone(U, 523, 0, .075, .5); tone(U, 784, .17, .075, .9); break;
      default: shot('c_ok', { g: .28, bus: U, keep: 1 });
    } } catch (e) { console.warn('Sound: ' + e); }
  };
  Sound.stats = () => ({ voices: live, max: liveMax, bank: Object.keys(BANK).length - todo.length + '/' + Object.keys(BANK).length, real: got.length + '/' + REAL.length, ms: +cost.toFixed(3), worst: +seen.toFixed(2), state: A ? A.state : 'none', sea: Math.round(sea.d) });
  if (typeof document === 'undefined') for (const name of todo) { const g = BANK[name](); let r; do r = g.next(); while (!r.done); const a = r.value; postMessage({ name, a, sr: a[0].sr }, a.map(c => c.buffer)); } // as a worker
  Sound._nodes = () => N; Sound._pick = pick; // tests
  Sound._bank = () => { build(1e6); return raw; }; // tests: the rendered buffers
}
