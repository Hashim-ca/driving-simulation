// What the damage card says, held to what is really broken: node tests/hurt.js [list]   (part of npm test)
// Real blows on the real car (damage.js, car.js), then a drive: no line without its cause, the right side, the worst first, nothing for a scratch.
const Damage = global.Damage = require('../src/damage.js'), Car = require('../src/car.js'), Hurt = require('../src/hurt.js'), { abs, sin, cos, PI } = Math, MPH = 2.237, DT = 1 / 120, M = Damage.shape('coupe').m, list = process.argv[2] === 'list';
let bad = 0; const ok = (what, good, say = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, say); };
const FLAT = { ground: () => 0, surf: () => 0 }, NOSE = { x: 0, y: .5, z: -2.28, nx: 0, ny: 0, nz: 1, what: 'wall', slide: 0 }, TAIL = { ...NOSE, z: 2.28, nz: -1 }, side = (x, z) => ({ ...NOSE, x, z, nx: -Math.sign(x), nz: 0, what: 'pole' });
const make = (break_, sec = 0, gas = .3) => { const c = new Car(FLAT); c.D = Damage.make('coupe'); c.reset(0, 0, 0); c.v = [0, 0, -9]; break_(c.D); for (let i = 0; i < sec * 120; i++) c.step({ steer: 0, gas, brake: 0 }, DT); return c; };
const hit = (mph, e) => D => { const v = mph / MPH; D.hit({ ...NOSE, ...e, v, energy: .5 * M * v * v }); };
const read = c => Hurt.read(c.D, c), T = c => read(c).lines.map(l => l.text), show = (n, c) => { if (list) console.log('   ', n + ':', T(c).join(' | ') || '-'); return T(c); }, has = (L, r) => L.some(t => r.test(t));

ok('a whole car: nothing', T(make(() => { })).length === 0);
ok('a mere scratch: nothing', T(make(D => D.rub({ ...side(.95, 0), v: 2, energy: 0, slide: 2 }, 1, 1), 1)).length === 0);
{ const L = show('4 mph into a wall', make(hit(4), 1)); ok('4 mph into a wall: nothing about the driving', !has(L, /pull|grip|power|mph|engine/i), L.join(' | ')); }

// every corner, its own tire and its own side; the pull as the car really runs with the hands off (askew is what the driver holds against)
for (let i = 0; i < 4; i++) {
  const c = make(D => D.kerb(i, 30 / MPH), 6), L = show('kerb at 30 mph, wheel ' + i, c), name = ['Front left', 'Front right', 'Rear left', 'Rear right'][i];
  ok(`${name}: burst on a kerb`, L[0].startsWith(name + ' tire flat') && !has(L, new RegExp(['Front right|Rear', 'Front left|Rear', 'Rear right|Front', 'Rear left|Front'][i] + '.* tire')), L.join(' | '));
  if (i < 2) { const D = c.D, free = new Car(FLAT); free.D = D; free.reset(0, 0, 0); free.v = [0, 0, -9]; for (let k = 0; k < 360; k++) { free.askew = 0; free.step({ steer: 0, gas: .3, brake: 0 }, DT); } const way = free.yaw > 0 ? 'left' : 'right'; ok('  it pulls the way it says', has(L, new RegExp('pulls ' + way)), `${(free.yaw * 57.3).toFixed(1)} deg in 3 s without a hand`); }
}
ok('two in front', T(make(D => { D.kerb(0, 30 / MPH); D.kerb(1, 30 / MPH); }, 6))[0] === 'Both front tires flat, little grip'); ok('two on the left', T(make(D => { D.kerb(0, 30 / MPH); D.kerb(2, 30 / MPH); }, 6))[0] === 'Both left tires flat, little grip');
ok('two on the right', T(make(D => { D.kerb(1, 30 / MPH); D.kerb(3, 30 / MPH); }, 6))[0] === 'Both right tires flat, little grip'); ok('across', T(make(D => { D.kerb(0, 30 / MPH); D.kerb(3, 30 / MPH); }, 6))[0] === 'Two tires flat, little grip'); ok('all', T(make(D => { for (let i = 0; i < 4; i++) D.kerb(i, 30 / MPH); }, 6))[0] === 'All four tires flat, little grip');
{ const c = make(D => D.kerb(1, 16 / MPH), 0), early = show('kerb at 16 mph, at once', c); for (let i = 0; i < 120 * 6; i++) c.step({ gas: .3 }, DT); const mid = show('  six seconds later', c); for (let i = 0; i < 120 * 200 && c.D.wheel[1].air > .2; i++) c.step({ gas: .3 }, DT); const end = show('  when it is empty', c); ok('a slow leak is told first as one, then as a flat', !has(early, /flat/) && has(mid, /losing air|flat/) && has(end, /^Front right tire flat/), end.join(' | ')); }

{ const c = make(hit(30), 3), L = show('30 mph into a wall', c); ok('30 mph head on: it limps, and says the speed it really reaches', /mph at most/.test(L[0]), L.join(' | ')); for (let i = 0; i < 120 * 25; i++) c.step({ gas: 1, steer: Math.max(-1, Math.min(1, -c.yaw * 3)) }, DT); const top = +(T(c).join().match(/(\d+) mph/) || [])[1]; ok('  the speed', c.speed * MPH < top + 2.5 && c.speed * MPH > top - 8, `${(c.speed * MPH).toFixed(1)} of ${top} mph`); }
for (const [x, way] of [[-.7, 'left'], [.7, 'right']]) { const c = make(hit(20, { what: 'pole', x }), 1), h = read(c); show('20 mph, a post at the ' + way + ' corner', c); { const free = new Car(FLAT); free.D = c.D; free.reset(0, 0, 0); free.v = [0, 0, -6]; for (let k = 0; k < 240; k++) { free.askew = 0; free.step({ steer: 0, gas: .3, brake: 0 }, DT); } ok('  bent steering pulls the way it says', has(T(c), new RegExp('bent, pulls ' + (free.yaw > 0 ? 'left' : 'right'))), (free.yaw * 57.3).toFixed(1) + ' deg'); }
  ok(`a post at the ${way} corner: the radiator of that side`, h.water[x < 0 ? 0 : 1] > 0 && !h.water[x < 0 ? 1 : 0], h.lines.map(l => l.text).join(' | ')); }
{ const c = make(hit(30, TAIL), 1), L = show('30 mph, tail first', c); ok('tail first: engine and oil, nothing about the nose', has(L, /Engine|Oil/) && !has(L, /Front|Radiator|Limping|headlight/), L.join(' | ')); for (let i = 0; i < 120 * 400 && !c.D.engine.dead; i++) c.step({ gas: .6, steer: .2 }, DT); ok('  and at last the engine', T(c)[0] === 'Engine dead, no power' && c.D.engine.dead, show('  driven on', c).join(' | ')); }
{ const c = make(hit(22, { what: 'pole', x: .7 }), 1); let hot = ''; for (let i = 0; i < 120 * 400 && !/over|boil/.test(hot = T(c).find(t => /overheating|boiling/.test(t)) || ''); i++) c.step({ gas: .6, steer: .2 }, DT); ok('without water it overheats, and says so then', /overheating/.test(hot) && c.D.engine.heat > .55, hot); }
{ const c = make(D => { hit(9, TAIL)(D); }, 1), L = show('9 mph, tail first', c); ok('only looks: one or more such lines, none about the driving', L.length > 0 && !has(L, /pull|grip|power|mph|engine/i), L.join(' | ')); }

{ // any blow at all: every line has its cause, three at most, no key twice, the order by weight; and with something wrong in the drive no line about looks
  let seed = 5, n = 0; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, F = {}, faults = {}, no = k => { faults[k] = (faults[k] || 0) + 1; }, S = ['Front left', 'Front right', 'Rear left', 'Rear right'];
  for (let k = 0; k < 1500; k++) {
    const c = make(D => { for (let j = 0; j < 1 + (k & 1); j++) { const a = rnd() * 2 * PI, mph = rnd() * 45; if (k % 5 === 0) D.kerb(rnd() * 4 | 0, mph / MPH, 0); else hit(mph, { x: sin(a) * .95, z: -cos(a) * 2.28, nx: -sin(a), nz: cos(a), what: ['pole', 'car', 'wall'][k % 3] })(D); } }, .6 + (k % 7 === 0 ? 8 : 0)), h = read(c), D = c.D, E = D.engine, P = n => D.part[Damage.P[n]];
    if (h.lines.length > 3) no('more than three'); if (new Set(h.lines.map(l => l.key)).size !== h.lines.length) no('twice'); n += h.lines.length;
    for (const { text } of h.lines) {
      F[text.replace(/\d+/, 'N')] = (F[text.replace(/\d+/, 'N')] || 0) + 1; const i = S.findIndex(s => text.startsWith(s + ' tire') || text.startsWith(s + ' wheel')), w = D.wheel[i];
      if (/tire (flat|gone)/.test(text) && !(w.air < .3 || w.shred > .5) || /losing/.test(text) && !(w.air < .97 && D.leak.air[i] > 0) || /wheel bent/.test(text) && !(w.rim > .3) || /pushed back/.test(text) && !(abs(w.back) > .1)) no(text);
      if (/pulls (left|right)/.test(text) && !(text.endsWith('left') ? c.askew < -.005 : c.askew > .005)) no(text); if (/at most/.test(text) && !(D.limp > 0 && c.top < 90)) no(text);
      if (/Radiator/.test(text) && !(D.leak.water > 0) || /[Oo]il/.test(text) && !(D.leak.oil > 0) || /misfiring/.test(text) && !(E.miss > .06) || /dead/.test(text) && !E.dead || /less power/.test(text) && !(E.power < .97 || E.miss > 0)) no(text);
      if (/Rear wing/.test(text) && P('spoiler') < 2 || /Front bumper/.test(text) && P('bumperF') < 2 || /Windshield/.test(text) && !(D.glass[0] > 0)) no(text);
    }
    if (h.lines.some(l => /cracked|smashed|hanging$|broken|drives fine|(door|mirror|Exhaust|Rear bumper) gone/.test(l.text)) && (h.wheel.includes(2) || h.engine || E.dead || c.top < 90)) no('looks beside something worse');
  }
  ok('1500 crashes: every line has its cause', !Object.keys(faults).length, `${n} lines ${JSON.stringify(faults)}`); if (list) for (const [t, k] of Object.entries(F).sort((a, b) => b[1] - a[1])) console.log('   ', String(k).padStart(5), t);
}
{ const D = Damage.make('coupe'); hit(25, { what: 'pole', x: -.6 })(D); const all = Hurt.outline(D), deep = Hurt.outline(D, 2); ok('the outline is one closed line, the deep place is drawn on it', /^M[-\d L]+Z$/.test(all) && /^M/.test(deep) && !/NaN/.test(all + deep + Hurt.outline(D, 1)) && Hurt.outline(Damage.make('coupe'), 1) === ''); }
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
