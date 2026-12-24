// The pedals under a trembling thumb: node tests/pedal.js [out.json]. The thumb sees the speed late, moves in jerks and misses, trembles by about 1.5 px, and rolls when it leaves the glass.
// How well it holds a speed, against the two halves the pedal had until 24 December 2026; how long from full gas to full brake; what a press, a flick, a roll do. out.json: traces of the pedal for tuning engine and sound.
const Car = require('../src/car.js'), Touch = require('../src/touch.js'), DT = 1 / 120, MPH = 2.237, flat = { ground: () => 0, surf: () => 0 }, { sin, abs, max, min, sqrt } = Math, bad = [];
const rng = s => { const r = () => (s = s * 48271 % 2147483647) / 2147483647; r.n = () => sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()); return r; }, ease = u => { u = max(0, min(1, u)); return u * u * u * (10 - 15 * u + 6 * u * u); };
const PHONES = { 'iPhone 15, 390 x 844': [390, 844, 34, 172, 102, 60, 72, 14], 'iPhone SE, 320 x 568': [320, 568, 16, 156, 92, 54, 60, 14], 'on its side, 844 x 390': [844, 390, 21, 156, 92, 54, 72, 59] };
const G = ([w, h, b, gas, brk, slip, bw, r]) => ({ mid: w - r - bw - 5, top: h - b - brk - 5, way: Touch.reach(w, h), foot: h, gx: w - r - bw / 2, bx: w - r - bw * 1.5 - 10, low: h - b, gas, brk });
const old = g => { let f = '', T = g.low - g.gas / 2; return { down(x, y) { this.move(x, y); }, move(x, y) { const on = f === 'gas' || f === 'low'; f = x < g.mid + (on ? -5 : f ? 5 : 0) ? 'brake' : y < T + (f === 'gas' ? 7 : f === 'low' ? -7 : 0) ? 'gas' : 'low'; }, up() { f = ''; }, read(dt, car) { const lo = .14 + (13.4 - car.speed) * .3; return { gas: f === 'gas' ? 1 : f === 'low' ? max(0, min(.75, lo)) : 0, brake: +(f === 'brake') }; }, get p() { return f === 'gas' ? 1 : f === 'low' ? .5 : 0; } }; };
const now = g => { const F = new Touch.Foot(); return { down: (x, y, t, v) => F.down(x, y, t, g, v), move: (x, y, t, v) => F.move(x, y, t, v), up: () => F.up(), read: (dt, car) => F.read(dt, car), F, get p() { return F.on === 'gas' ? F.p : 0; } }; };
const start = mph => { const c = new Car(flat); c.reset(0, 0, 0); for (let i = 0; i < 60; i++) c.step({ steer: 0, gas: 0, brake: 1, hand: 0 }, DT); c.v = [0, 0, -mph / MPH]; for (const w of c.wheels) w.l = 0; c.released = false; return c; };
// path: [seconds, dx, dy] corners of the thumb's way from where it lands; null = off the glass
function play(make, g, mph, land, path, secs, tremble = 1, seed = 5) {
  const P = make(g), c = start(mph), r = rng(seed), out = []; let drift = 0, on = false, S = new Touch.Steer(null), ends = path.findIndex(q => q[1] === null); const off = ends < 0 ? 1e9 : path[ends][0];
  for (let f = 0; f < secs * 60; f++) {
    const t = f / 60; drift += r.n() * .1 - drift * .02; let x = land[0], y = land[1]; for (let i = 0; i < path.length && path[i][1] !== null; i++) { const q = path[i], a = i ? path[i - 1] : [0, 0, 0]; const u = q[3] || .1, k = ease((t - q[0]) / u); x += (q[1] - a[1]) * k; y -= (q[2] - a[2]) * k; }
    x += tremble * (drift + .8 * sin(t * 47)); y += tremble * (drift * .8 + 1.1 * sin(t * 53) + .6 * sin(t * 71 + 1)); x = Math.round(x * 3) / 3; y = Math.round(y * 3) / 3;
    if (!on && t < off && t >= 0) { on = true; P.down(x, y, t * 1000, c.speed); } else if (on && t >= off) { on = false; P.up(); } else if (on) P.move(x, y, t * 1000, c.speed);
    const q = P.read(1 / 60, c), i = { ...S.feet(1 / 60, c, q.gas, q.brake, q.gas === 1, 0) }; i.steer = 0; i.hand = 0; i.drift = 0; for (let k = 0; k < 2; k++) { c.save(); c.step(i, DT); } out.push({ t: +(t + 1 / 60).toFixed(4), p: +(P.p || 0).toFixed(4), gas: +i.gas.toFixed(4), brake: +i.brake.toFixed(4), mph: +(c.speed * MPH).toFixed(2), a: +c.accel.toFixed(2), th: c.th, br: c.br, cog: c.cog, rpm: Math.round(c.rpm), shift: c.shift });
  } return out;
}
// a driver who wants a speed: looks at it four times a second, .3 s late, corrects when it is off by more than 1.2 mph
function holds(make, name, g, goal, seed) {
  const P = make(g), c = start(goal), r = rng(seed * 7919), past = []; let y0 = g.low - g.gas * .45, x0 = g.gx, on = true, from = 0, to = 0, tm = 9, wait = 1, n = 0, e2 = 0, m = 0, drift = 0, most = 0, A = 0; P.down(x0, y0, 0, c.speed); let where = 'gas', want = 'gas', sh = 0;
  const T = 60; for (let f = 0; f < T * 60; f++) {
    const t = f / 60; past.push(c.speed); const v = past[max(0, f - 18)], v1 = past[max(0, f - 42)], ahead = v + (v - v1) * 1.2, err = goal / MPH - ahead; tm += 1 / 60; wait += 1 / 60; drift += r.n() * .1 - drift * .02; let y = y0, x = x0;
    if (name === 'old') { if (wait > .35) { const k = err > .55 ? (goal > 29 ? 'full' : 'low') : err < -.55 ? 'off' : where === 'full' ? 'low' : where; if (k !== where) { where = k; wait = 0; n++; if (k === 'off') P.up(); } } y = g.low - g.gas * (where === 'full' ? .75 : .25); }
    else { if (tm > .12 && wait > .4 && abs(err) > .55) { from = to; to += err / 22 * .8 * g.way * (.75 + r() * .5) + r.n() * 1.5; tm = 0; wait = 0; n++; } y = y0 - from - (to - from) * ease(tm / .12); }
    y += drift * .8 + 1.1 * sin(t * 53) + .6 * sin(t * 71 + 1); if (where !== 'off') P.move(x, Math.round(y * 3) / 3, t * 1000 + 1, c.speed); const q = P.read(1 / 60, c); for (let k = 0; k < 2; k++) { c.save(); c.step({ steer: 0, hand: 0, gas: q.gas, brake: q.brake }, DT); }
    if (t > 5) { const d = c.speed * MPH - goal; e2 += d * d; most = max(most, abs(d)); A += c.accel ** 2; m++; if (c.shift !== sh) { sh = c.shift; P.shifts = (P.shifts || 0) + 1; } }
  } return { rms: sqrt(e2 / m), most, n: n / T * 60, a: sqrt(A / m), sh: P.shifts || 0 };
}
if (require.main === module) {
  const g = G(PHONES['iPhone 15, 390 x 844']);
  console.log('place of the pedal -> settles at (mph), most throttle on the way'); console.log([.1, .2, .3, .4, .5, .6, .7, .8, .85, .9, .95].map(p => `${p}: ${p >= .95 ? 'all' : (Touch.pace(p) * MPH).toFixed(0)} / ${Touch.gas(p, -9).toFixed(2)}`).join('   '));
  console.log('\nholding a speed for a minute with a trembling thumb      off by (rms)   at most   corrections/min   push and pull   shifts');
  for (const goal of [10, 15, 25, 35, 45]) for (const [n, mk] of [['old', old], ['now', now]]) { const R = [1, 2, 3, 4, 5].map(s => holds(mk, n, g, goal, s)), a = k => R.reduce((q, e) => q + e[k], 0) / R.length; console.log(`  ${String(goal).padStart(2)} mph ${n}`.padEnd(56), `${a('rms').toFixed(2)} mph`.padStart(9), `${a('most').toFixed(1)}`.padStart(9), a('n').toFixed(1).padStart(13), `${a('a').toFixed(2)} m/s2`.padStart(19), a('sh').toFixed(0).padStart(7)); if (n === 'now' && a('rms') > 1.3) bad.push(`holds ${goal} mph badly`); }
  const traces = {}, show = (name, o, txt) => { traces[name] = o; console.log('  ' + name.padEnd(46), txt); }, at = (o, f) => (o.find(f) || { t: NaN }).t;
  for (const [phone, d] of Object.entries(PHONES)) {
    const g = G(d), mid = [g.gx, g.low - g.gas / 2], low = [g.gx, g.low - 26]; console.log(`\n${phone}: the whole range is ${g.way.toFixed(0)} px`);
    { const o = play(now, g, 0, mid, [], 12); show('press and hold from a stand', o, `15 mph after ${at(o, q => q.mph > 15).toFixed(1)} s, most push ${max(...o.map(q => q.a)).toFixed(1)} m/s2, settles at ${o[o.length - 1].mph.toFixed(1)} mph`); if (abs(o[o.length - 1].mph - 26) > 3) bad.push('a mere press does not settle'); }
    { const o = play(now, g, 0, mid, [[.0, 0, 80, .11]], 4); const full = at(o, q => q.gas === 1); show('flick up from a stand', o, `everything after ${(full * 1000).toFixed(0)} ms, 30 mph after ${at(o, q => q.mph > 30).toFixed(2)} s`); if (!(full < .16)) bad.push('flick'); }
    { const o = play(now, g, 0, mid, [[1, 0, 24, .5], [3, 0, 44, .5], [5, 0, 10, .4]], 9); show('slow slide up, up again, back', o, `at 1, 3, 5, 9 s: ${[59, 179, 299, 535].map(i => o[i].mph.toFixed(0)).join(', ')} mph`); }
    { const o = play(now, g, 25, low, [[.5, 0, -min(90, g.foot - low[1] - 14), .3]], 5); show('lands low on Gas, slides all the way down', o, `pedal ${min(...o.map(q => q.p)).toFixed(2)}, slows by ${(-min(...o.map(q => q.a))).toFixed(1)} m/s2`); if (min(...o.map(q => q.p)) > .04) bad.push('cannot let go fully from low down'); }
    { const o = play(now, g, 30, mid, [[.5, 6, 3, .04], [.54, null]], 1.5); const s = o.filter(q => q.t > .45); show('thumb rolls off when it leaves', o, `highest place of the pedal ${max(...s.map(q => q.p)).toFixed(2)} (was ${o[20].p.toFixed(2)}), brake ${max(...s.map(q => q.brake)).toFixed(2)}`); if (max(...s.map(q => q.p)) > o[20].p + .08 || max(...s.map(q => q.brake)) > 0) bad.push('roll-off spikes'); }
    { const mk = [['old', old], ['now', now]].map(([n, m]) => { const o = play(m, g, 40, [g.gx, g.low - g.gas * .62], [[0, 0, n === 'now' ? 70 : 0, .1], [1, -(g.gx - g.bx), -40, .13]], 3.5), a = at(o, q => q.t > .95 && q.brake > 0) - 1, b = at(o, q => q.t > 1 && q.br > .9) - 1, w = at(o, q => q.t > 1 && q.a < -8) - 1; traces['full gas, slides over to the brake, ' + n] = o; return `${n}: brake touched ${(a * 1000).toFixed(0)}, nine tenths of it ${(b * 1000).toFixed(0)}, slowing by .8 g ${(w * 1000).toFixed(0)} ms`; }); console.log('  full gas at 40 mph, slides over to the brake'.padEnd(48), mk.join('  |  ')); }
    { const o = play(now, g, 30, [g.bx, g.low - g.brk / 2], [], 4); show('press Brake and hold at 30 mph', o, `.2 s: ${(-o[11].a).toFixed(1)}, 1 s: ${(-o[59].a).toFixed(1)} m/s2, stands after ${at(o, q => q.mph < .2).toFixed(2)} s`); }
    { const o = play(now, g, 30, [g.bx, g.low - g.brk / 2], [[0, 0, 60, .12]], 4); show('stab on Brake at 30 mph', o, `nine tenths after ${(at(o, q => q.br > .9) * 1000).toFixed(0)} ms, stands after ${at(o, q => q.mph < .2).toFixed(2)} s`); }
    { const o = play(now, g, 30, [g.bx, g.low - g.brk / 2], [[.3, 0, 20, .2], [1.0, 0, -8, .5]], 4); show('light, firmer, eases off', o, `brake ${[10, 40, 100].map(i => o[i].brake.toFixed(2)).join(' > ')}`); }
  }
  if (process.argv[2]) { for (const k in traces) traces[k] = traces[k].map(({ t, p, gas, brake, mph }) => ({ t, p, gas, brake, mph })); require('fs').writeFileSync(process.argv[2], JSON.stringify(traces)); console.log('\ntraces: ' + process.argv[2]); }
  console.log(bad.length ? '\nFAIL ' + bad.join('; ') : '\nok   the pedals'); process.exit(bad.length ? 1 : 0);
}
module.exports = { play, now, old, G, PHONES };
