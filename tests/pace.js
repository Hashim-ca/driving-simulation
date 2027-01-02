// What a phone gets for what it can do, and how often that changes: src/pace.js against made-up phones. Run: node tests/pace.js [-v]
'use strict';
const fs = require('fs'), path = require('path');
const Pace = new Function(fs.readFileSync(path.join(__dirname, '../src/pace.js'), 'utf8') + '; return Pace;')();

// chip(points, work, seconds), script(work, seconds): milliseconds for a picture. The screen shows 60 a second, or 30 to save the battery.
function drive(phone, seconds, kept = null, busy = () => false) {
  const beat = t => phone.beat ? 1000 / phone.beat(t) : (typeof phone.saver === 'function' ? phone.saver(t) : phone.saver) ? 1000 / 30 : 1000 / 60, p = Pace.make({ dpr: phone.dpr || 3, most: 3, small: true, kept, now: 1.7e12 }), log = [[0, p.ratio, p.work]];
  let now = 0, seed = 5, slow = 0, store = kept, inTurn = 0;
  if (phone.told) p.saver(true); // the page has counted the beat of the screen while it loaded
  let ask = 1, speed = 1; // governed: a chip with little to do runs slower to save power, down to a third, so that it is busy for some nine milliseconds of sixteen whatever it draws
  while (now < seconds * 1000) {
    const t = now / 1000, step = beat(t), dice = (seed = seed * 16807 % 2147483647) / 2147483647, js = (phone.script || (() => 4))(p.work, t), chip = phone.chip(p.ratio, p.work, t) * (phone.load ? phone.load(t) : 1) / speed, ms = Math.max(js, chip * (.93 + .14 * dice)) + (phone.hitch ? phone.hitch(t) : 0);
    const took = Math.max(1, Math.ceil(ms / step - .02)) * step; if (took > step * 1.5) slow++;
    if (phone.asked && t >= ask && !(phone.mute && phone.mute(t))) { p.chip(chip * (.95 + .1 * dice) * (phone.queue && ms > step ? 1.9 : 1) + 2 + (dice > .93 ? 30 : 0)); ask = t + p.ask(); } // the chip itself is asked: two milliseconds of way there and back, and now and then a hiccup
    if (phone.governed) speed += (Math.max(.34, Math.min(1, chip * speed / ((phone.fill || .52) * step))) - speed) * Math.min(1, took / 400);
    now += took; const at = now / 1000, b = busy(at); p.now = 1.7e12 + now; p.frame(took, js, b);
    const l = log[log.length - 1]; if (l[1] !== p.ratio || l[2] !== p.work) { log.push([at, p.ratio, p.work]); if (b) inTurn++; }
    store = p.keep() || store;
  }
  return { log, slow, beat: p.beat(), kept: store, inTurn, at: t => log.filter(q => q[0] <= t).pop() };
}
const points = (full, fixed = 2) => (r, w) => fixed + full * (r / 3) ** 2 * (1 + .06 * (w - 2)); // fixed: what does not depend on the points
const late = (a, b, from, to, end = 1e9) => (r, w, t) => { const k = Math.max(0, Math.min(1, (t - from) / (to - from))) * (t > end ? Math.max(0, 1 - (t - end) / 30) : 1); return points(a + (b - a) * k)(r, w); };
let wrong = 0;
const say = (name, a, ok, more = '') => { if (!ok) wrong++; console.log(`${ok ? 'ok   ' : 'WRONG'}  ${name.padEnd(44)} ${a.log.map(([t, r, w]) => `${r.toFixed(2)}/${w} at ${t.toFixed(0)} s`).join(', ')}; ${a.log.length - 1} changes, ${a.slow} slow pictures${more}`); };
const has = (a, t, r, w) => { const q = a.at(t); return q[1] >= r - .01 && q[2] >= w; };

{ const a = drive({ chip: points(6) }, 300), b = drive({ chip: points(6) }, 60, a.kept); say('fast: everything within half a minute', a, has(a, 30, 3, 4) && a.slow === 0 && a.log.length <= 5, `; next visit from ${b.log[0].slice(1).join('/')}`); if (!has(b, 0, 3, 4) || b.log.length > 1) { wrong++; console.log('WRONG  the next visit of a fast phone begins with everything'); } }
{ const a = drive({ chip: points(17, 3) }, 600); say('middling: all points are too much', a, has(a, 40, 2.25, 2) && a.log.length <= 14 && a.slow < 500); }
{ const a = drive({ chip: points(27, 4) }, 600), b = drive({ chip: points(27, 4) }, 60, a.kept); say('weak: two points just go', a, a.at(60)[1] >= 1.75 && a.at(60)[1] <= 2.01 && a.log.length <= 16 && a.slow < 1000, `; next visit from ${b.log[0].slice(1).join('/')}`); }
{ const a = drive({ chip: points(90, 6) }, 300); say('very weak', a, a.at(30)[1] <= 1.5 && a.at(30)[1] >= 1 && a.log.length <= 12); }
{ const a = drive({ chip: points(6), script: w => 13 + w * 4 }, 300); say('slow script: the points stay', a, a.at(60)[1] >= 2 && a.at(60)[2] <= 1 && a.log.length <= 14); }
{ const a = drive({ chip: points(6), saver: true }, 600); say('saves its battery: 30 a second, and sharp', a, a.at(20)[1] >= 2 && a.at(599)[1] >= 2 && a.log.length <= 12 && a.slow === 0); }
{ const low = JSON.stringify({ at60: { t: 1.7e12 - 6e5, r: 1, w: 0, s: 1 } }), a = drive({ chip: points(20, 3), saver: true, told: true }, 300, low), b = drive({ chip: points(20, 3), saver: true, told: true }, 60, a.kept); say('  the same, a slower chip, a low note', a, a.at(1)[1] >= 2.5 && has(a, 60, 3, 2) && a.log.length <= 6, `; next visit from ${b.log[0].slice(1).join('/')}, after a second ${b.at(1).slice(1).join('/')}`); if (!has(b, 5, 3, 2)) { wrong++; console.log('WRONG  the next visit begins lower'); } }
{ const a = drive({ chip: points(20, 3), saver: true, told: true, hitch: t => t % 1.1 < .05 ? 30 : 0 }, 300); say('  the same, a picture late every second', a, a.log.every(q => q[1] >= 2) && a.log.length <= 10); }
{ const a = drive({ chip: points(52, 3), saver: true, told: true }, 300); say('  the same, a chip too weak for all points', a, a.at(60)[1] >= 1.75 && a.log.length <= 14 && a.slow < 600); }
{ const a = drive({ chip: points(8), saver: t => t < 100 }, 300); say('  plugged in after 100 s', a, a.at(99)[1] >= 2.5 && has(a, 250, 3, 4) && a.log.length <= 12 && a.slow < 20); }
{ const a = drive({ chip: points(8), saver: t => t > 100 }, 300); say('  battery saver on after 100 s', a, a.log.every(q => q[1] >= 2) && has(a, 250, 3, 3) && a.log.length <= 14); }
{ const p = Pace.make({ dpr: 3, kept: JSON.stringify({ at60: { t: 0, r: 1, w: 0, s: 0 } }), now: 3e6 }), ok = p.ratio === 2.5; if (!ok) wrong++; console.log(`${ok ? 'ok   ' : 'WRONG'}  a low note from an hour ago is passed over`); }
{ const a = drive({ chip: late(7, 21, 60, 240) }, 900); say('warms up from the first to the fourth minute', a, has(a, 50, 3, 4) && a.at(400)[1] >= 1.75 && a.at(899)[1] <= 2.75 && a.log.length <= 24 && a.slow < 1500); }
{ const a = drive({ chip: late(7, 21, 60, 120, 300) }, 1500); say('warms up, then cools: it all comes back', a, a.at(290)[1] < 2.9 && has(a, 1400, 3, 4) && a.log.length <= 34); }
{ const a = drive({ chip: points(7), hitch: t => t > 100 && t < 100.02 ? 400 : 0 }, 200), b = drive({ chip: points(7) }, 200); say('one hiccup of 0.4 s', a, a.log.length === b.log.length && has(a, 101, 3, 4)); }
{ const a = drive({ chip: points(7), hitch: t => t % 4 < .02 ? 90 : 0 }, 300); say('a hitch every four seconds', a, has(a, 40, 3, 4) && a.log.length <= 5); }
{ const turn = t => t % 10 > 5, a = drive({ chip: late(7, 21, 60, 120) }, 600, null, turn); say('turns half of the time', a, a.inTurn === 0 && a.at(300)[1] <= 2.75 && a.slow < 2000, `, ${a.inTurn} in a turn`); }
{ const a = drive({ chip: points(6), dpr: 2 }, 100); say('a screen of two points', a, has(a, 30, 2, 4) && a.log.every(q => q[1] <= 2)); }
// ---------- the same phones, but the chip is asked
{ const a = drive({ asked: 1, chip: points(6) }, 300); say('asked: fast', a, has(a, 12, 3, 4) && a.slow === 0 && a.log.length <= 5); }
{ const a = drive({ asked: 1, chip: points(17, 3) }, 600); say('asked: all points are too much', a, has(a, 10, 2, 2) && a.log.length <= 12 && a.slow < 200); }
{ const a = drive({ asked: 1, chip: points(27, 4) }, 600); say('asked: weak', a, a.at(20)[1] >= 1.5 && a.at(20)[1] <= 2.01 && a.log.length <= 14 && a.slow < 500); }
{ const a = drive({ asked: 1, chip: points(9, 3), saver: t => t < 6 }, 300); say('asked: a page held at 30 until it is touched', a, a.log.every(q => q[1] >= 2.5) && has(a, 25, 3, 3) && a.log.length <= 8); }
{ const a = drive({ asked: 1, chip: points(9, 3), hitch: t => t > 1 && t < 6 && t % .3 < .05 ? 60 : t % 7 < .03 ? 80 : 0 }, 300); say('asked: hiccups at the start and later', a, a.log.every(q => q[1] >= 2.5) && has(a, 40, 3, 3) && a.log.length <= 8); }
{ const a = drive({ asked: 1, chip: points(9, 3) }, 300, JSON.stringify({ at60: { t: 1.7e12 - 6e4, r: 1.5, w: 0, s: 0 } })); say('asked: a low note from a minute ago is mended', a, has(a, 20, 2.5, 3) && has(a, 60, 3, 3) && a.slow === 0); }
{ const a = drive({ asked: 1, chip: points(14, 5), saver: true }, 300); say('asked: battery saver', a, has(a, 30, 3, 3) && a.slow === 0); }
{ const a = drive({ asked: 1, chip: late(8, 34, 60, 120, 300) }, 900); say('asked: gets hot, then cools', a, a.at(200)[1] <= 2.01 && a.at(200)[1] >= 1.5 && has(a, 420, 3, 3) && a.log.length <= 24 && a.slow < 1200); }
// ---------- an iPhone as measured: 6.5 ms for two points to one at full speed, and a chip that slows down when it has little to do: 9 ms at three quarters of a point as well as at two
const iphone = k => r => 6.5 * k * (.42 + .22 * r + .045 * r * r), base = { asked: 1, governed: 1, script: () => 4 };
// Same counts and nearest ranks as the seat report, in an assumed order. Work and gaps stand in for main.js's slightly different clocks.
{
  const gaps = [41, ...Array(14).fill(40), ...Array(57).fill(64), ...Array(10).fill(70), 83];
  const work = [...Array(78).fill(16), 22, 22, 22, 22, 34];
  for (const name of ['sustained', 'brief', 'turn', 'battery saver', 'light work', 'low resolution']) {
    const seconds = name === 'brief' ? 1 : name === 'turn' || name === 'low resolution' ? 3 : 5;
    const low = name === 'low resolution';
    const p = Pace.make({ dpr: 3, kept: JSON.stringify({ at60: { t: 0, r: low ? 1.75 : 3, w: low ? 2 : 4, s: 0 } }) });
    if (name === 'battery saver') p.saver(true);
    for (let j = 0; j < 100; j++) p.frame(20, 4);
    for (let j = 0; j < 3; j++) p.chip(10);
    let elapsed = 0, first = 0, ask = 0;
    for (let j = 0; j < gaps.length; j++) {
      const k = j * 17 % gaps.length, heavy = elapsed < seconds * 1000, ms = heavy ? gaps[k] : 17;
      if (elapsed >= ask) { ask = elapsed + p.ask() * 1000; p.chip(10); }
      p.frame(ms, heavy && name !== 'light work' ? work[k] : 4, name === 'turn');
      elapsed += ms;
      if (p.moves && !first) first = elapsed;
    }
    const ok = name === 'sustained' ? elapsed === 5032 && p.moves === 1 && first > 1000 && first < 2200 && p.ratio === 2 && p.work === 1 && p.rung() === 3 : !first;
    if (!ok) wrong++;
    console.log(`${ok ? 'ok   ' : 'WRONG'}  seat: ${name}, first change ${first} ms, ${p.ratio}/${p.work} after ${elapsed} ms`);
  }
}
// A cap after loading, with enough time for the whole picture even at the faster beat.
for (const hz of [60, 120]) {
  const kept = JSON.stringify({ at60: { t: 1.7e12, r: 2, w: 2, s: 0 } });
  const a = drive({ asked: 1, chip: iphone(hz === 60 ? 1 : .75), beat: t => t < 1 ? 60 : t < 40 ? 30 : hz }, 80, kept);
  say('held at 30, then ' + hz + ': sharp during the hold', a, has(a, 20, 3, 4) && JSON.parse(a.kept).at30?.r === 3 && a.beat === 60 && a.slow === 0 && a.log.length <= 3);
}
for (const script of [false, true]) {
  const a = drive({ asked: 1, chip: script ? () => 8 : points(26), script: () => script ? 20 : 4 }, 10, JSON.stringify({ at60: { t: 1.7e12, r: 2.5, w: 2, s: 0 } }));
  say('missing every other beat: slow ' + (script ? 'script' : 'chip'), a, a.at(10)[1] === 2 && a.beat === 60 && !JSON.parse(a.kept || '{}').at30);
}
{ const a = drive({ ...base, chip: iphone(1) }, 300); say('iPhone', a, a.log.every(q => q[1] >= 2) && has(a, 30, 3, 3) && a.log.length <= 8 && a.slow < 60); }
{ const a = drive({ ...base, chip: iphone(1), load: t => t < 6 ? 5 : 1 }, 300); say('iPhone: six heavy seconds at the start', a, a.log.every(q => q[1] >= 1.5) && has(a, 14, 2, 2) && has(a, 60, 2.5, 3)); }
{ const a = drive({ ...base, chip: iphone(1), hitch: t => t > 40 && t < 44 ? 45 : 0 }, 300, null, t => t > 40 && t < 45); say('iPhone: a crash that takes four seconds', a, a.log.every(q => q[1] >= 1.5) && has(a, 52, 2, 2) && has(a, 100, 2.5, 3)); }
{ const a = drive({ ...base, chip: iphone(1), load: t => t > 40 && t < 50 ? 6 : 1 }, 300); say('iPhone: ten seconds of something else', a, a.log.every(q => q[1] >= 1.5) && has(a, 58, 2, 2) && has(a, 120, 2.5, 3)); }
{ const a = drive({ ...base, chip: iphone(1) }, 300, JSON.stringify({ at60: { t: 1.7e12 - 6e4, r: .75, w: 0, s: 0 } })); say('iPhone: a note of three quarters', a, has(a, 8, 2, 2) && has(a, 60, 2.5, 3)); }
{ const a = drive({ ...base, chip: iphone(1.6) }, 300); say('iPhone, hot', a, a.at(60)[1] >= 1.75 && a.log.every(q => q[1] >= 1.5) && a.log.length <= 14 && a.slow < 500); }
{ const a = drive({ ...base, chip: iphone(1.6), saver: true }, 300); say('iPhone, hot, battery saver', a, has(a, 30, 2.5, 2) && a.slow < 60); }
{ const a = drive({ ...base, chip: iphone(1), script: w => 13 + w * 4 }, 300); say('iPhone: a script that is slow for good', a, a.at(60)[1] >= 2 && a.at(60)[2] <= 1 && a.log.length <= 16); }
// A weak chip that needs more than one beat in a turn: 33 ms there is no battery saver, and the straight after it must come at 60 again. A real cap is still found between the turns.
for (const [name, turn] of [['5 of 10', t => t % 10 > 5], ['3 of 8', t => t % 8 > 5], ['6 of 20', t => t % 20 > 14]]) {
  const a = drive({ ...base, chip: iphone(2.2), load: t => turn(t) ? 1.6 : 1 }, 300, null, turn);
  say(`iPhone, weak: heavy turns, ${name} s`, a, a.beat === 60 && a.inTurn === 0 && a.at(299)[1] >= 1.5 && a.log.length <= 6, `, ${a.inTurn} in a turn`);
  const b = drive({ asked: 1, chip: iphone(1), beat: t => t < 1 ? 60 : 30 }, 120, JSON.stringify({ at60: { t: 1.7e12, r: 2, w: 2, s: 0 } }), turn);
  say(`  a real cap at 30, turns ${name} s`, b, b.beat === 30 && has(b, 60, 2.5, 2) && b.slow === 0);
}
// a page held at 24, from the start and only later; and a heavy place at 30: from all points to what fits, by small steps
{ const hot = { ...base, chip: iphone(1.6), fill: .75, beat: () => 24 }, a = drive(hot, 200), b = drive({ ...hot, beat: t => t < 40 ? 30 : 24 }, 300), c = drive({ ...hot, beat: t => t < 60 ? 24 : 30 }, 300); for (const [n, q] of [['from the start', a], ['after 40 s', b], ['30 again after 60 s', c]]) say('iPhone held at 24: ' + n, q, q.log.every(v => v[1] >= 2) && has(q, 130, 3, 3) && q.log.length <= 9); }
{ const a = drive({ ...base, saver: true, told: true, fill: .9, queue: 1, chip: (r, w, t) => iphone(t > 32 ? 4.2 : 2)(r) }, 200); const f = a.log.map((v, k) => k ? v[1] / a.log[k - 1][1] : 1); say('iPhone, battery saver: a heavy place', a, f.every(v => v > .745) && a.at(60)[1] >= 1.75 && a.log.every(v => v[1] >= 1.75) && a.log.length <= 14); }
// saving its battery it keeps the chip so slow that it is busy for 31 of 33 ms; two heavy seconds in which the script takes long as well are not a slow script
const saver = { ...base, chip: iphone(1), saver: true, told: true, fill: .9 };
{ const a = drive(saver, 300); say('iPhone, battery saver', a, has(a, 30, 3, 3) && a.log.every(q => q[1] >= 2) && a.log.length <= 8 && a.slow < 60); }
{ const a = drive({ ...saver, mute: t => t > 22 && t < 25.5, script: (w, t) => t > 22 && t < 25.5 ? 27 : 7, hitch: t => t > 22 && t < 25.5 ? 70 : 0 }, 300); say('iPhone, battery saver: heavy seconds', a, a.log.every(q => q[1] >= 2.5) && has(a, 45, 3, 3) && a.log.length <= 14); }
{ const a = drive({ ...saver, mute: t => t > 22 && t < 25.5, script: (w, t) => t > 22 && t < 25.5 ? 27 : 7, hitch: t => t > 22 && t < 25.5 ? 70 : t % 9 < .04 ? 60 : 0 }, 300); say('iPhone, battery saver: heavy seconds, hitches', a, a.log.every(q => q[1] >= 2.5) && has(a, 45, 3, 3) && a.log.length <= 14); }
{ const p = Pace.make({ dpr: 3, kept: '{"rubbish', now: 0 }), q = Pace.make({ dpr: 3, kept: JSON.stringify({ at60: { t: 0, r: 1, w: 0, s: 0 } }), now: 9e8 }); const ok = p.ratio === 2.5 && q.ratio === 2.5; if (!ok) wrong++; console.log(`${ok ? 'ok   ' : 'WRONG'}  rubbish or an old note from the last visit is passed over`); }
process.exit(wrong ? 1 : 0);
