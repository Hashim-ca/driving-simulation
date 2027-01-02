// Pace: what this phone can do, and what it gets for it. main.js tells how long every picture took; here it is decided how many points the picture has, how far off vehicles and people
// keep their detail, how far shadows reach. No page, no engine, no clock of its own in here: node tests/pace.js plays it through with made-up phones.
//
//   const p = Pace.make({ dpr, most, small, kept, now })   kept: what p.keep() gave on the last visit, or null
//   p.frame(ms, script, busy)       once a picture: milliseconds since the last one, those the script took, true in a turn, a slide or just after a knock
//   p.chip(ms)                      now and then: how long the chip really took for a picture, from the first command until it was through (main.js, clock)
//   p.saver(true)                   the screen shows 30 pictures a second, not 60; p.saver(24): 24
//   p.ratio, p.work                 points of the screen to one of the page; step of WORK
//   p.pause(s)                      the next seconds do not count (map open, page hidden)
//   p.keep()                        a string for the next visit once something has changed for good, else null
//
// One ladder: every rung costs more than the one below. A visit begins where the last one held, or a little above the middle, and climbs within seconds as long as pictures come at 60.
// Down: four seconds in a row under 54 pictures a second, or a dozen with three late ones or more each, take one rung; two seconds under 27 take two. The three longest pictures of a second do not count, so a hitch changes nothing.
// Every step is a trial. One down that brings nothing is taken back: then the screen itself is held at 30 to save the battery, or the script is the brake and rungs that spare it come first.
// One up that costs pictures is taken back within a second, and that rung waits: one minute, then two, four, up to ten. So a warm phone goes down in steps, comes back when it has cooled, and nothing swings.
// In a turn, a slide or a crash nothing changes, unless it runs under 27 pictures a second.
// A phone that saves its battery shows 30 pictures a second whatever they cost. Then every picture has twice the time, and the limits are those of 30: it is as sharp as the chip can do in that time.
// Whether it is one is told by the page, which counted the beat of the screen while the game loaded (p.saver), or found out: both chip and script have time left, fewer points bring nothing, or there are none left to give.
// What held is kept apart for 60 and for 30: a day with an empty battery does not make the next one blurred. A low rung is believed for twenty minutes only; a phone cools.
//
// The rate of the pictures alone is a poor witness: a browser that holds an embedded page at 30 until it is touched, a hiccup while loading, a phone call: all of it looks like a weak chip. On an iPhone that needs
// 9 ms for a picture of two points to one the ladder stood at one and a half. So the chip is asked itself. Once it has answered: (1) nothing goes down while the chip has time left, whatever the rate says;
// (2) what each rung would cost is worked out from what this one costs (COST, measured on an iPhone) and the right one is taken at once, up or down, as a trial like every other.
// But the chip's word is good only one way. One with little to do runs slower to save power: it takes 9 ms for three quarters of a point as well as for two. Under the limit means there is room, always; how much, nobody
// knows before it has been tried. So below two points to one it climbs every two seconds, and above that it tries the next rung even if the sum says no. Under one and a half it goes only after five bad seconds there.
// And one that saves the battery is slowed so far that it is busy for 31 of 33 ms and is never late. So whether pictures come in time decides, and the chip's word only tells how far to go.
// Some phones hold a page at 24 (a hot one that saves its battery, Safari 27): 42 ms is no whole number of beats of 60 or of 30, so whoever sees it again and again knows. The limits of 30 are stretched to it.
// A chip that is late works on two pictures at once, and its answer holds the wait for the one before. Then the time between two pictures is what one costs: the smaller of the two counts.
const Pace = {}; if (typeof window !== 'undefined') window.Pace = Pace;
{
  // reach: how far detail goes, 1 = finest models of cars to about 20 m, the middle ones to 58; shade: metres of shadow; far: the view ends early and fewer people are out; smoke: puffs
  Pace.WORK = [{ reach: .85, shade: 40, far: true, smoke: .45 }, { reach: 1, shade: 40, far: false, smoke: .7 }, { reach: 1.35, shade: 0, far: false, smoke: 1 }, { reach: 1.65, shade: 0, far: false, smoke: 1 }, { reach: 2, shade: 0, far: false, smoke: 1 }];
  const CHIP = [[1, 0], [1.25, 0], [1.5, 0], [1.5, 1], [1.5, 2], [1.75, 2], [2, 2], [2.25, 2], [2.5, 2], [2.5, 3], [3, 3], [3, 4]]; // the usual ladder: the graphics chip is what has too much to do
  const SCRIPT = [[1, 0], [1.5, 0], [2, 0], [2, 1], [2, 2], [2.5, 2], [2.5, 3], [3, 3], [3, 4]]; // the script is the brake: points cost little
  const AT60 = [17.3, 18.6, 37, 50, 22], AT30 = [35, 38, 50, 68, 42], DAYS = 2.6e8, COOL = 1.2e6, LONG = 600; // milliseconds a picture: good, slow, bad, awful; late is one over the last
  const COST = r => .42 + .22 * r + .045 * r * r, ROOM60 = 13.5, ROOM30 = 30; // a picture of r points to one against one of two; milliseconds the chip may take: the rest is for what comes over it, and for a warmer hour
  const same = (a, b) => Math.abs(a - b) < .01;

  Pace.make = ({ dpr = 1, most = 3, small = true, kept = null, now = 0 }) => {
    const top = Math.min(dpr, most), fits = L => { // a ladder for this screen: no more points than it has
      const o = []; for (const [r, w] of L) { const q = Math.min(r, top), l = o[o.length - 1]; if (!l || !same(l[0], q) || l[1] !== w) o.push([q, w]); } return o;
    };
    const ladders = [fits(CHIP), fits(SCRIPT)];
    let L = ladders[0], i, script = 0, changed = false;
    let sum = 0, n = 0, late = 0, worst = [0, 0, 0], rest = 2, good = 0, slow = 0, bad = 0, held = 0, rough = 0, calm = 0, climbing = true, trial = null, sat = 0;
    const wait = new Map(); // rung (as text) -> [not before this many seconds of driving, how long the next wait is]
    let time = 0, asked = 0, spent = 0, heard = false, deep = 0, toil = 0, severe = 0, half = false, hold24 = false, odd = 0, even = 0, slim = [0, 0], still = 0, quick = 0, [GOOD, SLOW, BAD, AWFUL, LATE] = AT60; // half: the screen is held at 30
    const name = k => L[k].join(' ');
    const at = (r, w) => { let b = 0; for (let k = 0; k < L.length; k++) if (L[k][0] <= r + .01 && L[k][1] <= w) b = k; return b; };
    const later = (k, first) => { const w = wait.get(name(k)), s = w ? Math.min(LONG, w[1] * 2) : first; wait.set(name(k), [time + s, s]); };

    const p = { ratio: 1, work: 2, moves: 0, downs: 0, path: [] }; // path: the last changes, for the gauge
    const go = (k, how) => { i = k; p.ratio = L[k][0]; p.work = L[k][1]; p.moves++; p.path.push(`${p.ratio} at ${Math.round(time)} s`); if (p.path.length > 7) p.path.shift(); good = slow = bad = rough = severe = 0; rest = .7; trial = how; asked = spent = 0; };
    let notes = null; try { notes = kept && JSON.parse(kept); } catch { notes = null; } if (!notes || typeof notes !== 'object') notes = {};
    const start = () => at(small ? 2.5 : 1.6, 2), note = k => { const o = notes[k]; if (!o || now - o.t > DAYS || !(o.r > 0) || !(o.w >= 0)) return null; const T = ladders[0], low = T.findIndex(q => q[0] >= o.r - .01 && q[1] >= o.w), mid = start(); return low >= 0 && low < mid && now - o.t > COOL ? null : o; };
    const old = note('at60');
    if (old && old.s) { script = 1; L = ladders[1]; }
    i = old ? Math.max(at(old.r, old.w), script ? 1 : start() - 3) : start(); /* never from the very bottom: whoever is there climbs for a minute */ p.ratio = L[i][0]; p.work = L[i][1]; p.known = !!old; p.top = L.length - 1;
    if (!old && small && i) trial = { from: i - 2 < 0 ? 0 : i - 2, was: 0, up: true, n: 0, first: true }; // a first visit begins with a step up on trial

    p.pause = s => { sum = n = sat = late = severe = 0; slim.fill(0); worst.fill(0); rest = Math.max(rest, s); };
    p.keep = () => { if (!changed) return null; changed = false; notes[half ? 'at30' : 'at60'] = { t: Math.round(p.now || now), r: L[i][0], w: L[i][1], s: script }; return JSON.stringify(notes); };
    p.saver = on => { // from here on by the limits of 30, or again by those of 60
      const w24 = on === 24; on = !!on; if (on === half && w24 === hold24) return; if (on && half) { hold24 = w24; [GOOD, SLOW, BAD, AWFUL, LATE] = AT30.map(m => m * (w24 ? 1.25 : 1)); good = slow = bad = rough = 0; trial = null; wait.clear(); climbing = true; return; }
      half = on; hold24 = w24; [GOOD, SLOW, BAD, AWFUL, LATE] = on ? AT30.map(m => m * (w24 ? 1.25 : 1)) : AT60; still = quick = 0; hold = 0; wait.clear(); climbing = true; if (on && script) { const [r, w] = L[i]; script = 0; L = ladders[0]; i = at(r, w); }
      const o = note(on ? 'at30' : 'at60'), k = Math.max(i, o ? at(o.r, o.w) : start()); if (k !== i) go(k, { from: i, was: 0, up: true, n: 0, first: true }); else { trial = null; p.ratio = L[i][0]; p.work = L[i][1]; } changed = true;
    };
    p.half = () => half; p.beat = () => hold24 ? 24 : half ? 30 : 60;
    // the chip's own time, the middle of the last three answers: one that fell into a hiccup says nothing
    const told = [0, 0, 0]; p.chip = ms => { if (!(ms > 0) || ms > 400) return; heard = true; told[asked++ % 3] = ms; spent = asked > 2 ? Math.max(Math.min(told[0], told[1]), Math.min(Math.max(told[0], told[1]), told[2])) : 0; };
    p.spent = () => spent;
    p.ask = () => asked < 3 || spent >= room() || i < at(2, 2) ? .5 : 2; // seconds until the chip should be asked again
    const room = () => half ? hold24 ? ROOM30 * 1.25 : ROOM30 : ROOM60, fitting = (spent = p.spent()) => { let b = 0; for (let k = 0; k < L.length; k++) if (spent * COST(L[k][0]) / COST(L[i][0]) * (1 + .03 * (L[k][1] - L[i][1])) <= room() && L[k][0] * L[k][0] <= 2.6 * L[i][0] * L[i][0]) b = k; return b; };
    p.rung = () => i;

    p.frame = (ms, js = 0, busy = false) => {
      if (ms > 1000) { p.pause(1); return; }
      time += ms / 1000; if (rest > 0) { rest -= ms / 1000; return; }
      sum += ms; n++; sat += js; if (ms > 39 && ms < 44.5) slim[0]++; else if (ms > 30 && ms < 36.5) slim[1]++; if (ms > LATE) late++; if (ms > worst[0]) { worst[2] = worst[1]; worst[1] = worst[0]; worst[0] = ms; } else if (ms > worst[1]) { worst[2] = worst[1]; worst[1] = ms; } else if (ms > worst[2]) worst[2] = ms;
      if (sum < 1000 || n < 5) return;
      odd = slim[0] > n * .75 ? odd + 1 : 0; even = slim[1] > n * .75 ? even + 1 : 0; slim[0] = slim[1] = 0; const step = odd > 1 && !hold24 ? 24 : even > 1 && hold24 ? true : 0; if (step) { sum = n = sat = late = 0; worst.fill(0); p.saver(step); return; }
      const mean = (sum - worst[0] - worst[1] - worst[2]) / (n - 3), work = sat / n, l = late; sum = n = sat = late = 0; worst.fill(0); second(mean, work, busy, l);
    };

    function second(mean, js, busy, late) { // once a second: the average picture, what the script took of it, how many came late
      calm = busy ? 0 : calm + 1;
      toil = js > (half ? 22 : 11) ? Math.max(0, toil) + 1 : js < (half ? 12 : 7) ? Math.min(0, toil) - 1 : 0; // seconds in a row in which the script was the brake, or below nothing: in which it was not. One crash is no slow script
      if (script && heard && toil < -9 && !trial) { const [q, w] = L[i]; script = 0; L = ladders[0]; i = Math.max(at(q, w), at(q, 2)); go(i, null); changed = true; return; }
      if (half) { quick = mean < 24 ? quick + 1 : 0; if (quick > 1) { p.saver(false); return; } } // plugged in: 60 again
      else {
        still = mean > 32 && mean < 35 ? still + 1 : 0;
        // A cap can start after loading. With time to spare the chip vetoes every step down, so there will be no trial to tell us.
        // Seconds in a turn are no witness: a chip that misses every other beat there shows 33 ms as well, and would be held at 30 on the straight after it.
        if (still > 2 && calm > 2 && !trial && (i === 0 || L[i - 1][0] < 1.5 - .01 || even > 2 && spent && spent < room() && toil < -2)) { p.saver(true); return; }
      }
      // A short fence clears bad each second. Count sustained heavy work separately while even 20 pictures a second is out of reach.
      const spare = spent && spent < room() * 1.12;
      severe = spare && p.ratio >= 2 && p.work > 1 && !half && !busy && mean > AWFUL && toil > 0 ? severe + 1 : 0;
      if (heard && !spent && mean < AWFUL) return; // the chip has been asked and not answered yet: two seconds
      if (trial) {
        const t = trial;
        if (t.up) {
          if (busy && mean <= BAD) return; // after the turn
          if (mean > SLOW && (!(spent && spent < room()) || script && js > (half ? 22 : 11))) { // too much. The first seconds of a drive are no fair trial: that rung may be tried again soon. And if it is no better below, it was not that
            const k = i; go(t.from, { from: k, was: mean }); later(k, t.first ? 20 : 60); p.downs++; changed = true; return;
          }
          if (++t.n > 2) { trial = null; changed = true; if (climbing && mean < GOOD) good = 2; }
          return;
        }
        trial = null;
        if (busy && mean <= BAD) { trial = t; return; }
        if (mean > SLOW && mean > t.was * .9) { // fewer points brought nothing
          if (heard ? toil > 3 : js > (half ? 22 : 11) || t.was > BAD && js > 8) { if (!script) { const [r] = L[t.from]; script = 1; L = ladders[1]; go(Math.min(at(Math.max(2, r), 1), L.length - 1), null); changed = true; return; } }
          else { go(t.from, null); held = held ? Math.min(LONG, held * 4) : 60; hold = time + held; if (!half && mean > 32 && mean < 35 && t.was > 32 && t.was < 35) p.saver(true); return; } // held at 30 by the battery saver: the sharp picture costs no smoothness then
        } else changed = true;
      }
      good = mean < GOOD ? good + 1 : 0; slow = mean > SLOW && mean <= BAD ? slow + 1 : 0; bad = mean > AWFUL ? bad + 2 : mean > BAD ? bad + 1 : 0; rough = late > 2 && mean < BAD ? rough + 1 : Math.max(0, rough - 1); // rough: three or more late pictures a second, again and again
      if (heard && !script && (toil > 3 || severe > 1) && slow + bad > 1) { const [q] = L[i]; script = 1; L = ladders[1]; p.downs++; go(Math.min(at(Math.max(2, q), 1), L.length - 1), null); changed = true; return; } // the script is the brake, second after second: what spares it comes first
      if (spare && (bad > 1 || slow > 3 || rough > 11)) { bad = slow = rough = 0; return; } // slow, but not the chip: fewer points would bring nothing
      if (heard) { // too much for it: at once to what it can do, but not under one and a half points for a few heavy seconds
        const floor = at(1.5, 0), press = bad > (busy ? 7 : 2) || (slow > 3 || rough > 11) && calm; deep = i <= floor && bad ? deep + 1 : 0;
        if (press && spent && i > floor) { const from = i, k = Math.min(i - 1, Math.max(fitting(Math.min(spent, mean)), L.findIndex(q => q[0] >= L[i][0] * .76), floor)); /* not more than a quarter of the sharpness at once: that is hardly seen */ later(i, 30); p.downs++; go(k, { from, was: mean }); return; }
        if (deep > 5 && i > 0) { const from = i; deep = 0; later(i, 20); p.downs++; go(i - 1, { from, was: mean }); return; }
        if (!spent || good < 2 || calm < 2) return;
        if (spent >= room() && !half) return;
        if (spent >= room()) { const k = i + 1, w = wait.get(name(k < L.length ? k : i)); if (k < L.length && good > (i < at(2, 2) ? 4 : 11) && (!w || w[0] <= time)) go(k, { from: i, was: mean, up: true, n: 0 }); return; } // busy all the time and still never late: that is how a chip runs that saves power
        const low = at(2, 2), k = i < low ? Math.min(low, Math.max(i + 1, fitting())) : fitting() > i ? fitting() : good > 11 && i + 1 < L.length ? i + 1 : i, w = wait.get(name(k));
        if (k > i && (i < low && !script || !w || w[0] <= time)) go(k, { from: i, was: mean, up: true, n: 0 });
        return;
      }
      if (bad > 1 && i > 0) { // hardly playable: at once, two rungs, also in a turn
        const from = i; later(i, 60); climbing = false; p.downs++; go(Math.max(0, i - 2), { from, was: mean }); return;
      }
      if ((slow > 3 || rough > 11) && calm && time > hold && i > 0 && L[i - 1][0] >= 1.5 - .01) {
        const from = i; later(i, 60); climbing = false; p.downs++; go(i - 1, { from, was: mean }); return;
      }
      const next = i + 1 < L.length && (wait.get(name(i + 1)) || [0])[0] <= time, need = climbing ? 3 : 12;
      if (!next || good < need || calm < 2 || js > (half ? 22 : 11) && good < 60) return;
      go(i + 1, { from: i, was: mean, up: true, n: 0 }); // one rung up
    }
    let hold = 0; // no step down for a phone held at 30 before this
    return p;
  };
}
